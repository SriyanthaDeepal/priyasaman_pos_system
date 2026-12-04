import { describe, it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';

describe('Additional database integrity', () => {
 it('rejects payment line overflow and parent reduction', async () => {
  await withTestTransaction(async c => {
   const f=await fixture(c);
   const line=await f.payment(100);
   const p=(await c.query('SELECT payment_id FROM finance.payment_lines WHERE id=$1',[line])).rows[0].payment_id;
   await expectDatabaseError(c,()=>f.insert('finance.payment_lines',{business_id:f.b,payment_id:p,method:'CASH',amount:1,status:'COMPLETED'}),'P0001');
   await expectDatabaseError(c,()=>c.query('UPDATE finance.payments SET total=99 WHERE id=$1',[p]),'P0001');
  });
 });
 it('rejects expired-at-creation sessions and duplicate token hashes', async () => {
  await withTestTransaction(async c => {
   const f=await fixture(c);
   const membership=await f.insert('auth.memberships',{business_id:f.b,user_id:f.user});
   const data={business_id:f.b,membership_id:membership,token_hash:f.user,expires_at:'2099-01-01'};
   await expectDatabaseError(c,()=>f.insert('auth.auth_sessions',{...data,expires_at:'2000-01-01'}),'23514');
   await f.insert('auth.auth_sessions',data);
   await expectDatabaseError(c,()=>f.insert('auth.auth_sessions',data),'23505');
  });
 });
 it('rejects negative image position', async () => {
  await withTestTransaction(async c => {
   const f=await fixture(c);
   const file=await f.insert('system.managed_files',{business_id:f.b,storage_key:f.user,checksum:'QA'});
   await expectDatabaseError(c,()=>f.insert('catalog.product_images',{business_id:f.b,product_id:f.prod,file_id:file,position:-1}),'23514');
  });
 });
 it('has the additional integrity triggers enabled', async () => {
  await withTestTransaction(async c => {
   const r=await c.query("SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='O' AND tgname IN ('refund_parent_cap','match_parent_cap','matched_supplier_guard','sale_counter_guard')");
   expect(r.rows[0].n).toBe(6);
  });
 });
});
