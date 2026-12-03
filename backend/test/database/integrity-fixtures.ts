import { randomUUID as uuid } from 'node:crypto';
import type { Client } from 'pg';
import { getTestBusiness } from './database-test.helper.js';

export async function fixture(c: Client, track?: (table: string, id: string) => void) {
  const { businessId: b, branchId: br } = await getTestBusiness(c);
  const insert = async (table: string, fields: Record<string, unknown>) => {
    const id = uuid();
    const data = { id, ...fields };
    const keys = Object.keys(data);
    await c.query('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map((_,i)=>'$'+(i+1)).join(',')+')', Object.values(data));
    track?.(table, id);
    return id;
  };
  const doc = (type: string, key = uuid()) => insert('core.business_documents',{business_id:b,branch_id:br,document_type:type,number:uuid(),business_date:new Date().toISOString().slice(0,10),status:'DRAFT',idempotency_key:key});
  const ledger = async (code: string) => {
    const r=await c.query<{id:string}>('SELECT id FROM accounting.ledger_accounts WHERE business_id=$1 AND code=$2',[b,code]);
    if(r.rowCount!==1) throw new Error('Missing ledger '+code);
    return r.rows[0].id;
  };
  const wh=await insert('core.warehouses',{business_id:b,branch_id:br,code:uuid(),name:'QA'});
  const unit=await insert('catalog.units',{business_id:b,code:uuid(),name:'QA',precision:0});
  const prod=await insert('catalog.products',{business_id:b,name:'QA'});
  const variant=await insert('catalog.variants',{business_id:b,product_id:prod,sku:uuid(),base_unit_id:unit});
  const pu=await insert('catalog.product_units',{business_id:b,variant_id:variant,unit_id:unit,conversion:1});
  const user=await insert('auth.users',{username:uuid(),password_hash:'TEST_ONLY',full_name:'QA'});
  const customer=await insert('customer.customers',{business_id:b,code:uuid(),name:'QA',customer_type:'Credit',credit_limit:50000,credit_enabled:true});
  const supplier=await insert('supplier.suppliers',{business_id:b,code:uuid(),name:'QA',credit_limit:50000,payment_terms:30});
  const account=()=>ledger('1110').then(l=>insert('finance.financial_accounts',{business_id:b,branch_id:br,ledger_account_id:l,name:uuid(),account_type:'CASH',currency:'LKR'}));
  const sale=async()=>insert('sales.sales',{business_id:b,document_id:await doc('SALE'),customer_id:customer,warehouse_id:wh,cashier_id:user,subtotal:10000,discount:0,tax:0,total:10000});
  const payment=async(amount:number,direction='IN')=>insert('finance.payment_lines',{business_id:b,payment_id:await insert('finance.payments',{business_id:b,document_id:await doc('PAYMENT'),direction,currency:'LKR',total:amount,status:'COMPLETED'}),account_id:await account(),method:'CASH',amount,status:'COMPLETED'});
  const journal=async()=>{
    const period=await insert('accounting.accounting_periods',{business_id:b,start_date:'2026-01-01',end_date:'2099-12-31',status:'OPEN'});
    const document=await doc('JOURNAL');
    const entry=await insert('accounting.journal_entrys',{business_id:b,document_id:document,period_id:period,entry_date:'2026-12-03',status:'DRAFT',description:'QA'});
    const debit=await insert('accounting.journal_lines',{business_id:b,entry_id:entry,account_id:await ledger('1110'),debit:5000,credit:0});
    const credit=await insert('accounting.journal_lines',{business_id:b,entry_id:entry,account_id:await ledger('4100'),debit:0,credit:4000});
    return {period,document,entry,debit,credit};
  };
  return {b,br,insert,doc,ledger,wh,unit,prod,variant,pu,user,customer,supplier,account,sale,payment,journal};
}
