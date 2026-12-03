import { it, expect } from 'vitest';
import { randomUUID as uuid } from 'node:crypto';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('rejects cross-business foreign keys',()=>withTestTransaction(async c=>{
 const f=await fixture(c);
 const b=await f.insert('core.businesss',{code:uuid(),legal_name:'QA',display_name:'QA',currency:'LKR',timezone:'Asia/Colombo'});
 const br=await f.insert('core.branchs',{business_id:b,code:'MAIN',name:'QA'});
 const prod=await f.insert('catalog.products',{business_id:b,name:'QA'});
 const unit=await f.insert('catalog.units',{business_id:b,code:'PCS',name:'QA',precision:0});
 const sku=(await c.query('SELECT sku FROM catalog.variants WHERE id=$1',[f.variant])).rows[0].sku;
 const variant=await f.insert('catalog.variants',{business_id:b,product_id:prod,base_unit_id:unit,sku});
 const stock=await f.insert('inventory.stock_balances',{business_id:f.b,warehouse_id:f.wh,variant_id:f.variant,quantity:100,reserved:0,average_cost:50});
 const customer=await f.insert('customer.customers',{business_id:b,code:uuid(),name:'QA',customer_type:'Credit',credit_limit:0,credit_enabled:false});
 const sale=await f.sale();
 for(const [sql,params] of [
 ['UPDATE core.warehouses SET branch_id=$1 WHERE id=$2',[br,f.wh]],
 ['UPDATE catalog.variants SET product_id=$1 WHERE id=$2',[prod,f.variant]],
 ['UPDATE inventory.stock_balances SET variant_id=$1 WHERE id=$2',[variant,stock]],
 ['UPDATE sales.sales SET customer_id=$1 WHERE id=$2',[customer,sale]]
 ] as const) await expectDatabaseError(c,()=>c.query(sql,[...params]),'23503');
}));