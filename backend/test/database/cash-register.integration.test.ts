import { it, expect } from 'vitest';
import { randomUUID as uuid } from 'node:crypto';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('allows one open session per register and validates transfers',()=>withTestTransaction(async c=>{
 const f=await fixture(c), a=await f.account(), b=await f.account();
 const register=async(account_id:string)=>f.insert('finance.cash_registers',{business_id:f.b,branch_id:f.br,terminal_id:await f.insert('core.terminals',{business_id:f.b,branch_id:f.br,code:uuid(),name:'QA'}),account_id,name:uuid()});
 const r=await register(a), r2=await register(b);
 const open=(register_id:string)=>f.insert('finance.cash_sessions',{business_id:f.b,register_id,opened_by:f.user,opened_at:new Date(),opening_amount:10000,status:'OPEN'});
 const s=await open(r);
 await expectDatabaseError(c,()=>open(r),'23505');
 await c.query("UPDATE finance.cash_sessions SET status='CLOSED',closed_at=now() WHERE id=$1",[s]);
 await open(r); await open(r2);
 const transfer=async(amount:number,destination_id=b)=>f.insert('finance.fund_transfers',{business_id:f.b,document_id:await f.doc('TRANSFER'),source_id:a,destination_id,amount});
 await transfer(3000);
 await expectDatabaseError(c,()=>transfer(3000,a),'23514');
 await expectDatabaseError(c,()=>transfer(-1),'23514');
 await expectDatabaseError(c,()=>transfer(0),'23514');
}));