import { it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('enforces cumulative sales return quantities',()=>withTestTransaction(async c=>{
 const f=await fixture(c), sale=await f.sale();
 const item=await f.insert('sales.sale_items',{business_id:f.b,sale_id:sale,variant_id:f.variant,product_unit_id:f.pu,name_snapshot:'QA',quantity:100,conversion:1,unit_price:100,unit_cost:50,discount:0,tax:0,total:10000,total_cost:5000});
 const header=()=>f.doc('RETURN').then(document_id=>f.insert('returns.sales_returns',{business_id:f.b,document_id,sale_id:sale,warehouse_id:f.wh,reason:'QA',total:0}));
 const a=await header(), b=await header();
 const ret=(quantity:number,return_id=a)=>f.insert('returns.return_items',{business_id:f.b,return_id,sale_item_id:item,quantity,refund:0,cost:0,disposition:'RESTOCK'});
 await ret(40);
 await expectDatabaseError(c,()=>c.query('UPDATE sales.sale_items SET quantity=39 WHERE id=$1',[item]),'P0001','Parent cap below existing allocations or returns');
 await expectDatabaseError(c,()=>ret(61,b),'P0001','Return quantity exceeded');
 await expectDatabaseError(c,()=>ret(0),'23514');
 await expectDatabaseError(c,()=>ret(-1),'23514');
 await ret(60,b);
 expect(Number((await c.query('SELECT sum(quantity) AS total FROM returns.return_items WHERE sale_item_id=$1',[item])).rows[0].total)).toBe(100);
}));