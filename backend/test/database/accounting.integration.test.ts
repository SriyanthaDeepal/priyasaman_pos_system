import { it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('enforces balanced posting, open periods and immutable journals',()=>withTestTransaction(async c=>{
 const f=await fixture(c), j=await f.journal();
 const post=()=>c.query("UPDATE accounting.journal_entrys SET status='POSTED' WHERE id=$1",[j.entry]);
 await expectDatabaseError(c,post,'P0001','Unbalanced journal');
 await expectDatabaseError(c,()=>c.query('UPDATE accounting.journal_lines SET credit=1 WHERE id=$1',[j.debit]),'23514');
 await c.query('UPDATE accounting.journal_lines SET credit=5000 WHERE id=$1',[j.credit]);
 await c.query("UPDATE accounting.accounting_periods SET status='CLOSED' WHERE id=$1",[j.period]);
 await expectDatabaseError(c,post,'P0001','Accounting period is not open');
 await c.query("UPDATE accounting.accounting_periods SET status='OPEN' WHERE id=$1",[j.period]);
 expect((await post()).rowCount).toBe(1);
 for(const sql of ["UPDATE accounting.journal_entrys SET description='changed' WHERE id=$1","DELETE FROM accounting.journal_entrys WHERE id=$1"]) await expectDatabaseError(c,()=>c.query(sql,[j.entry]),'P0001','Posted journal is immutable');
 for(const sql of ['UPDATE accounting.journal_lines SET debit=6000 WHERE id=$1','DELETE FROM accounting.journal_lines WHERE id=$1']) await expectDatabaseError(c,()=>c.query(sql,[j.debit]),'P0001','Posted journal is immutable');
}));