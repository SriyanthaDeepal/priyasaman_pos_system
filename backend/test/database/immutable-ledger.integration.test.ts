import { it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('protects all three append-only tables',()=>withTestTransaction(async c=>{
 const f=await fixture(c), j=await f.journal();
 await c.query('UPDATE accounting.journal_lines SET credit=5000 WHERE id=$1',[j.credit]);
 await c.query("UPDATE accounting.journal_entrys SET status='POSTED' WHERE id=$1",[j.entry]);
 const audit=await f.insert('system.audit_logs',{business_id:f.b,document_id:j.document,action:'QA',details:JSON.stringify({test:true})});
 const movement=await f.insert('inventory.stock_movements',{business_id:f.b,document_id:j.document,warehouse_id:f.wh,variant_id:f.variant,quantity_delta:-10,unit_cost:50,total_cost:-500,movement_type:'SALE'});
 const financial=await f.insert('finance.financial_entrys',{business_id:f.b,account_id:await f.account(),document_id:j.document,journal_line_id:j.debit,amount_delta:5000});
 for(const [table,id,change] of [['system.audit_logs',audit,"action='changed'"],['inventory.stock_movements',movement,'quantity_delta=-50'],['finance.financial_entrys',financial,'amount_delta=10000']]){
 const read=async()=> (await c.query('SELECT to_jsonb(t) AS data FROM '+table+' t WHERE id=$1',[id])).rows[0].data;
 const before=await read();
 await expectDatabaseError(c,()=>c.query('UPDATE '+table+' SET '+change+' WHERE id=$1',[id]),'P0001','Append-only record');
 await expectDatabaseError(c,()=>c.query('DELETE FROM '+table+' WHERE id=$1',[id]),'P0001','Append-only record');
 expect(await read()).toEqual(before);
 }
}));