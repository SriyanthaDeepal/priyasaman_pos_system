import { it, expect } from 'vitest';
import { expectDatabaseError, connectTestDatabase } from './database-test.helper.js';
it('blocks a competing update to a locked business row',async()=>{
 // Both connections roll back; use a committed seed row to avoid persistent fixtures.
 const a=await connectTestDatabase();
 try {
 const b=await connectTestDatabase();
 try {
 await a.query('BEGIN'); await b.query('BEGIN');
 const r=await a.query<{id:string}>("SELECT id FROM core.businesss WHERE code='QA_TEST' FOR UPDATE");
 expect(r.rowCount).toBe(1);
 await b.query("SET LOCAL lock_timeout='250ms'");
 await expectDatabaseError(b,()=>b.query('UPDATE core.businesss SET display_name=display_name WHERE id=$1',[r.rows[0].id]),'55P03');
 await a.query('ROLLBACK');
 expect((await b.query('UPDATE core.businesss SET display_name=display_name WHERE id=$1',[r.rows[0].id])).rowCount).toBe(1);
 } finally {try{await b.query('ROLLBACK')}finally{await b.end()}}
 } finally {try{await a.query('ROLLBACK')}finally{await a.end()}}
});