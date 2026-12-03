import { it, expect } from 'vitest';
import { withTestTransaction } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
import { randomUUID as uuid } from 'node:crypto';

it('rolls back a financial entry and journal when posting fails',()=>withTestTransaction(async c=>{
  const f=await fixture(c),j=await f.journal(),account=await f.account(),id=uuid();
  await c.query('SAVEPOINT financial_operation');
  try {
    await c.query('INSERT INTO finance.financial_entrys(id,business_id,account_id,document_id,journal_line_id,amount_delta) VALUES($1,$2,$3,$4,$5,5000)',[id,f.b,account,j.document,j.debit]);
    await expect(c.query("UPDATE accounting.journal_entrys SET status='POSTED' WHERE id=$1",[j.entry])).rejects.toMatchObject({code:'P0001',message:'Unbalanced journal'});
  } finally { await c.query('ROLLBACK TO SAVEPOINT financial_operation'); }
  expect((await c.query('SELECT id FROM finance.financial_entrys WHERE id=$1',[id])).rowCount).toBe(0);
  expect((await c.query('SELECT status FROM accounting.journal_entrys WHERE id=$1',[j.entry])).rows[0].status).toBe('DRAFT');
}));
