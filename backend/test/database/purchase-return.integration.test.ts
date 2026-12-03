import { it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('enforces cumulative purchase return quantities',()=>withTestTransaction(async c=>{
 const f=await fixture(c);
 const receipt=await f.insert('purchase.goods_receipts',{business_id:f.b,document_id:await f.doc('RECEIPT'),supplier_id:f.supplier,warehouse_id:f.wh});
 const item=await f.insert('purchase.receipt_items',{business_id:f.b,receipt_id:receipt,variant_id:f.variant,quantity:100,rejected_quantity:0,unit_cost:50});
 const header=()=>f.doc('RETURN').then(document_id=>f.insert('purchase.purchase_returns',{business_id:f.b,document_id,supplier_id:f.supplier,warehouse_id:f.wh}));
 const a=await header(), b=await header();
 const ret=(quantity:number,return_id=a)=>f.insert('purchase.purchase_return_items',{business_id:f.b,return_id,receipt_item_id:item,quantity,amount:0});
 await ret(40);
 await expectDatabaseError(c,()=>c.query('UPDATE purchase.receipt_items SET quantity=39 WHERE id=$1',[item]),'P0001','Parent cap below existing allocations or returns');
 await expectDatabaseError(c,()=>ret(61,b),'P0001','Return quantity exceeded');
 await expectDatabaseError(c,()=>ret(0),'23514');
 await expectDatabaseError(c,()=>ret(-1),'23514');
 await ret(60,b);
 expect(Number((await c.query('SELECT sum(quantity) AS total FROM purchase.purchase_return_items WHERE receipt_item_id=$1',[item])).rows[0].total)).toBe(100);
}));