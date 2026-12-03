import { it, expect } from 'vitest';
import { randomUUID as uuid } from 'node:crypto';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('rejects duplicate business idempotency keys',()=>withTestTransaction(async c=>{
 const f=await fixture(c), key=uuid();
 await f.doc('SALE',key);
 await expectDatabaseError(c,()=>f.doc('SALE',key),'23505');
 expect((await c.query('SELECT id FROM core.business_documents WHERE business_id=$1 AND idempotency_key=$2',[f.b,key])).rowCount).toBe(1);
}));