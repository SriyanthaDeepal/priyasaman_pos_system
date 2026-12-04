import { it, expect } from 'vitest';
import { withTestTransaction, getTestBusiness, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';

it('initializes required retail reference data without duplicates',()=>withTestTransaction(async c=>{
 const {businessId:b,branchId:br}=await getTestBusiness(c);
 const checks: [string,unknown[],number][]=[
 ["SELECT count(*)::int AS n FROM core.warehouses WHERE branch_id=$1 AND code='MAIN'",[br],1],
 ["SELECT count(*)::int AS n FROM catalog.price_lists WHERE business_id=$1 AND name='Retail'",[b],1],
 ["SELECT count(*)::int AS n FROM catalog.categorys WHERE business_id=$1 AND name='Uncategorized'",[b],1],
 ["SELECT count(*)::int AS n FROM catalog.units WHERE business_id=$1 AND code=ANY($2)",[b,['PCS','PKT','BOX','CTN','KG','G','L','ML','M','CM','DOZ']],11],
 ["SELECT count(*)::int AS n FROM auth.roles WHERE business_id=$1 AND code=ANY($2)",[b,['ADMIN','MANAGER','CASHIER']],3],
 ["SELECT count(*)::int AS n FROM core.document_sequences WHERE branch_id=$1",[br],14],
 ["SELECT count(*)::int AS n FROM expense.expense_categorys WHERE business_id=$1",[b],5],
 ["SELECT count(*)::int AS n FROM finance.financial_accounts WHERE business_id=$1 AND branch_id=$2 AND name='Business cash'",[b,br],1],
 ["SELECT count(*)::int AS n FROM accounting.accounting_policys WHERE business_id=$1 AND costing_method='WEIGHTED_AVERAGE' AND reporting_basis='ACCRUAL'",[b],1],
 ["SELECT count(*)::int AS n FROM config.business_settings WHERE business_id=$1 AND language='EN'",[b],1]
 ];
 for(const [sql,args,n] of checks) expect((await c.query<{n:number}>(sql,args)).rows[0].n,sql).toBe(n);
}));
it('rejects maximum stock below reorder level',()=>withTestTransaction(async c=>{
 const f=await fixture(c);
 const id=await f.insert('inventory.stock_balances',{business_id:f.b,warehouse_id:f.wh,variant_id:f.variant,quantity:10,reserved:0,average_cost:100,reorder_level:5,max_stock:20});
 await expectDatabaseError(c,()=>c.query('UPDATE inventory.stock_balances SET max_stock=4 WHERE id=$1',[id]),'23514');
}));
it('rejects a return item from an unrelated sale',()=>withTestTransaction(async c=>{
 const f=await fixture(c);
 const sale=await f.sale(), other=await f.sale();
 const item=await f.insert('sales.sale_items',{business_id:f.b,sale_id:other,variant_id:f.variant,product_unit_id:f.pu,name_snapshot:'QA',quantity:1,conversion:1,unit_price:100,unit_cost:50,discount:0,tax:0,total:100,total_cost:50});
 const ret=await f.insert('returns.sales_returns',{business_id:f.b,document_id:await f.doc('SALES_RETURN'),sale_id:sale,warehouse_id:f.wh,reason:'QA',total:100});
 await expectDatabaseError(c,()=>f.insert('returns.return_items',{business_id:f.b,return_id:ret,sale_item_id:item,quantity:1,refund:100,cost:50,disposition:'RESTOCK'}),'P0001','Return item not from original sale');
}));
