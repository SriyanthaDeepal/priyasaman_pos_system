import { it } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';

it('protects posted sale headers, items and document identity',()=>withTestTransaction(async c=>{
 const f=await fixture(c), sale=await f.sale();
 const doc=(await c.query<{document_id:string}>('SELECT document_id FROM sales.sales WHERE id=$1',[sale])).rows[0].document_id;
 const item=await f.insert('sales.sale_items',{business_id:f.b,sale_id:sale,variant_id:f.variant,product_unit_id:f.pu,name_snapshot:'QA',quantity:1,conversion:1,unit_price:100,unit_cost:50,discount:0,tax:0,total:100,total_cost:50});
 await c.query("UPDATE core.business_documents SET status='POSTED' WHERE id=$1",[doc]);
 await expectDatabaseError(c,()=>c.query("UPDATE core.business_documents SET status='DRAFT' WHERE id=$1",[doc]),'P0001','Posted document is immutable');
 await expectDatabaseError(c,()=>c.query('UPDATE sales.sales SET total=0 WHERE id=$1',[sale]),'P0001','Posted document content is immutable');
 await expectDatabaseError(c,()=>c.query('DELETE FROM sales.sale_items WHERE id=$1',[item]),'P0001','Posted document content is immutable');
}));
it('protects a recorded request payload hash',()=>withTestTransaction(async c=>{
 const f=await fixture(c), doc=await f.doc('SALE');
 await c.query("UPDATE core.business_documents SET payload_hash='original' WHERE id=$1",[doc]);
 await expectDatabaseError(c,()=>c.query("UPDATE core.business_documents SET payload_hash='different' WHERE id=$1",[doc]),'P0001','Request payload hash is immutable');
}));
