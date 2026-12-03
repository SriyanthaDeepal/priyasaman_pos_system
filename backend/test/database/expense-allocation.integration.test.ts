import { it, expect } from 'vitest';
import { randomUUID as uuid } from 'node:crypto';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('enforces positive allocations and payment/document caps',()=>withTestTransaction(async c=>{
 const f=await fixture(c), target=await f.insert('expense.expenses',{business_id:f.b,document_id:await f.doc('EXPENSE'),category_id:await f.insert('expense.expense_categorys',{business_id:f.b,ledger_account_id:await f.ledger('6000'),name:uuid()}),description:'QA',total:10000,tax:0}), line=await f.payment(10000,'OUT'), extra=await f.payment(10000,'OUT');
 const allocate=(amount:number,payment_line_id=line)=>f.insert('expense.expense_allocations',{business_id:f.b,expense_id:target,payment_line_id,amount});
 await allocate(4000);
 await expectDatabaseError(c,()=>c.query('UPDATE expense.expenses SET total=3999 WHERE id=$1',[target]),'P0001','Parent cap below existing allocations or returns');
 await expectDatabaseError(c,()=>c.query('UPDATE finance.payment_lines SET amount=3999 WHERE id=$1',[line]),'P0001','Parent cap below existing allocations or returns');
 await expectDatabaseError(c,()=>allocate(-1),'23514');
 await expectDatabaseError(c,()=>allocate(7000),'P0001','Payment allocation exceeded');
 await allocate(6000);
 await expectDatabaseError(c,()=>allocate(1,extra),'P0001','Document allocation exceeded');
 expect(Number((await c.query('SELECT sum(amount) AS total FROM expense.expense_allocations WHERE expense_id=$1',[target])).rows[0].total)).toBe(10000);
}));