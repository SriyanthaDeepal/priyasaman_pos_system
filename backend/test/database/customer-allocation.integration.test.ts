import { it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('enforces positive allocations and payment/document caps',()=>withTestTransaction(async c=>{
 const f=await fixture(c), target=await f.sale(), line=await f.payment(10000,'IN'), extra=await f.payment(10000,'IN');
 const allocate=(amount:number,payment_line_id=line)=>f.insert('customer.customer_allocations',{business_id:f.b,sale_id:target,payment_line_id,amount});
 await allocate(4000);
 await expectDatabaseError(c,()=>c.query('UPDATE sales.sales SET total=3999 WHERE id=$1',[target]),'P0001','Parent cap below existing allocations or returns');
 await expectDatabaseError(c,()=>c.query('UPDATE finance.payment_lines SET amount=3999 WHERE id=$1',[line]),'P0001','Parent cap below existing allocations or returns');
 await expectDatabaseError(c,()=>allocate(-1),'23514');
 await expectDatabaseError(c,()=>allocate(7000),'P0001','Payment allocation exceeded');
 await allocate(6000);
 await expectDatabaseError(c,()=>allocate(1,extra),'P0001','Document allocation exceeded');
 expect(Number((await c.query('SELECT sum(amount) AS total FROM customer.customer_allocations WHERE sale_id=$1',[target])).rows[0].total)).toBe(10000);
}));