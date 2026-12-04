import 'dotenv/config';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
if (!process.env.DATABASE_URL || !process.env.SEED_BUSINESS_CODE) throw new Error('Set DATABASE_URL and SEED_BUSINESS_CODE explicitly');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
 await client.query('BEGIN');
 const code=process.env.SEED_BUSINESS_CODE;
 const name=process.env.SEED_BUSINESS_NAME || code;
 await client.query('INSERT INTO "core"."businesss" (id,code,legal_name,display_name,currency,timezone) VALUES ($1,$2,$3,$3,$4,$5) ON CONFLICT (code) DO NOTHING',[randomUUID(),code,name,'LKR','Asia/Colombo']);
 const {rows:[business]}=await client.query('SELECT id FROM "core"."businesss" WHERE code=$1',[code]);
 await client.query('INSERT INTO "core"."branchs" (id,business_id,code,name) VALUES ($1,$2,$3,$4) ON CONFLICT (business_id,code) DO NOTHING',[randomUUID(),business.id,'MAIN','Main branch']);
 for(const [code,name,type] of [['1110','Cash register','ASSET'],['1130','Bank','ASSET'],['1200','Receivables','ASSET'],['1300','Inventory','ASSET'],['2100','Payables','LIABILITY'],['2110','Goods received not invoiced','LIABILITY'],['3100','Capital','EQUITY'],['3200','Drawings','EQUITY'],['4100','Sales','REVENUE'],['5000','Cost of goods sold','EXPENSE'],['6000','Operating expenses','EXPENSE']]) await client.query('INSERT INTO "accounting"."ledger_accounts" (id,business_id,code,name,account_type) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (business_id,code) DO NOTHING',[randomUUID(),business.id,code,name,type]);
 await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[code]);
 const b=business.id;
 const branch=(await client.query('SELECT id FROM core.branchs WHERE business_id=$1 AND code=$2',[b,'MAIN'])).rows[0].id;
 // Identifiers are static trusted definitions; values are parameterized.
 async function ensure(table, values, keys) {
   const cols=Object.keys(values);
   const existing=await client.query('SELECT id FROM '+table+' WHERE '+keys.map((k,i)=>k+' IS NOT DISTINCT FROM 
} catch(e) { await client.query('ROLLBACK'); throw e; } finally { await client.end(); }
+(i+1)).join(' AND '),keys.map(k=>values[k]));
   if(existing.rowCount>1) throw new Error('Ambiguous seed identity: '+table);
   if(existing.rowCount===1) return existing.rows[0].id;
   const id=randomUUID();
   await client.query('INSERT INTO '+table+' (id,'+cols.join(',')+') VALUES ('+['$1',...cols.map((_,i)=>'
} catch(e) { await client.query('ROLLBACK'); throw e; } finally { await client.end(); }
+(i+2))].join(',')+')',[id,...cols.map(k=>values[k])]);
   return id;
 }
 const warehouse=await ensure('core.warehouses',{business_id:b,branch_id:branch,code:'MAIN',name:'Main warehouse'},['branch_id','code']);
 const priceList=await ensure('catalog.price_lists',{business_id:b,name:'Retail'},['business_id','name']);
 await ensure('catalog.categorys',{business_id:b,name:'Uncategorized'},['business_id','name']);
 for(const [code,name,precision] of [['PCS','Piece',0],['PKT','Packet',0],['BOX','Box',0],['CTN','Carton',0],['KG','Kilogram',3],['G','Gram',3],['L','Litre',3],['ML','Millilitre',3],['M','Metre',3],['CM','Centimetre',3],['DOZ','Dozen',0]]) await ensure('catalog.units',{business_id:b,code,name,precision},['business_id','code']);
 for(const [code,name,type] of [['1120','Business cash','ASSET'],['1140','Digital payment clearing','ASSET'],['1150','Cheques receivable','ASSET'],['1400','Recoverable input tax','ASSET'],['2120','Cheques payable','LIABILITY'],['2130','Output tax payable','LIABILITY'],['3300','Retained earnings','EQUITY'],['4110','Sales returns','REVENUE'],['4120','Sales discounts','REVENUE'],['5100','Inventory losses','EXPENSE'],['6100','Payment processing fees','EXPENSE'],['6200','Cash shortages','EXPENSE'],['7100','Other income','REVENUE'],['7110','Cash overages','REVENUE']]) await ensure('accounting.ledger_accounts',{business_id:b,code,name,account_type:type},['business_id','code']);
 const ledger=async code=>(await client.query('SELECT id FROM accounting.ledger_accounts WHERE business_id=$1 AND code=$2',[b,code])).rows[0].id;
 await ensure('finance.financial_accounts',{business_id:b,branch_id:branch,ledger_account_id:await ledger('1120'),name:'Business cash',account_type:'CASH',currency:'LKR'},['business_id','branch_id','name']);
 for(const name of ['Rent','Utilities','Transport','Supplies','Other']) await ensure('expense.expense_categorys',{business_id:b,ledger_account_id:await ledger('6000'),name},['business_id','name']);
 for(const document_type of ['SALE','PURCHASE_ORDER','GOODS_RECEIPT','SUPPLIER_INVOICE','SALES_RETURN','PURCHASE_RETURN','STOCK_ADJUSTMENT','STOCK_TRANSFER','STOCK_COUNT','PAYMENT','EXPENSE','FUND_TRANSFER','OWNER_DRAWING','JOURNAL']) await ensure('core.document_sequences',{business_id:b,branch_id:branch,document_type,next_number:1},['branch_id','document_type']);
 const permissions=['employees.manage','sales.create','sales.read','products.manage','inventory.manage','purchases.manage','suppliers.manage','customers.manage','returns.manage','cash.own','cash.manage','expenses.manage','reports.read','settings.manage'];
 for(const code of permissions) await client.query('INSERT INTO auth.permissions(id,code) VALUES($1,$2) ON CONFLICT(code) DO NOTHING',[randomUUID(),code]);
 for(const [code,name,allowed] of [['ADMIN','Administrator',permissions],['MANAGER','Manager',permissions.filter(p=>!['employees.manage','settings.manage'].includes(p))],['CASHIER','Cashier',['sales.create','sales.read','cash.own']]]) {
   const role=await ensure('auth.roles',{business_id:b,code,name},['business_id','code']);
   for(const p of allowed) {
     const permission=(await client.query('SELECT id FROM auth.permissions WHERE code=$1',[p])).rows[0].id;
     await ensure('auth.role_permissions',{business_id:b,role_id:role,permission_id:permission},['role_id','permission_id']);
   }
 }
 await ensure('config.business_settings',{business_id:b,language:'EN',branding:JSON.stringify({name}),preferences:JSON.stringify({defaultWarehouseId:warehouse,defaultPriceListId:priceList,negativeStock:false,taxEnabled:false,requireCashSession:true})},['business_id']);
 // Do not open accounting periods automatically; operator must confirm dates.
 if(!(await client.query('SELECT 1 FROM accounting.accounting_policys WHERE business_id=$1',[b])).rowCount) await ensure('accounting.accounting_policys',{business_id:b,costing_method:'WEIGHTED_AVERAGE',reporting_basis:'ACCRUAL',effective_from:'2026-01-01'},['business_id','effective_from']);
 await client.query('COMMIT');
} catch(e) { await client.query('ROLLBACK'); throw e; } finally { await client.end(); }
