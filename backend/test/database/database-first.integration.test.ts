import { describe, it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';

describe('Database-first additions', () => {
  it('defaults new products and employees to active', async () => {
    await withTestTransaction(async c => {
      const f=await fixture(c);
      expect((await c.query('SELECT active FROM catalog.products WHERE id=$1',[f.prod])).rows[0].active).toBe(true);
      expect((await c.query('SELECT active FROM auth.users WHERE id=$1',[f.user])).rows[0].active).toBe(true);
    });
  });
  it('rejects negative reorder thresholds', async () => {
    await withTestTransaction(async c => {
      const f=await fixture(c);
      await expectDatabaseError(c,()=>f.insert('inventory.stock_balances',{business_id:f.b,warehouse_id:f.wh,variant_id:f.variant,quantity:10,reserved:0,average_cost:1,reorder_level:-1}),'23514');
    });
  });
  it('rejects cross-branch document terminal', async () => {
    await withTestTransaction(async c => {
      const f=await fixture(c);
      const br=await f.insert('core.branchs',{business_id:f.b,code:f.user,name:'Other'});
      const terminal=await f.insert('core.terminals',{business_id:f.b,branch_id:br,code:f.user,name:'Other'});
      const doc=await f.doc('SALE');
      await expectDatabaseError(c,()=>c.query('UPDATE core.business_documents SET terminal_id=$1 WHERE id=$2',[terminal,doc]),'23503');
    });
  });
});
