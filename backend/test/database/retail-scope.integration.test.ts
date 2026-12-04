import { describe, it } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';

describe('Retail release constraints', () => {
  it('rejects invalid unit conversion and duplicate units', async () => {
    await withTestTransaction(async c => {
      const f = await fixture(c);
      await expectDatabaseError(c, () => c.query('UPDATE catalog.product_units SET conversion=0 WHERE id=$1',[f.pu]), '23514');
      await expectDatabaseError(c, () => f.insert('catalog.product_units',{business_id:f.b,variant_id:f.variant,unit_id:f.unit,conversion:1}), '23505');
    });
  });
  it('rejects negative customer credit limit', async () => {
    await withTestTransaction(async c => {
      const f = await fixture(c);
      await expectDatabaseError(c, () => c.query('UPDATE customer.customers SET credit_limit=-1 WHERE id=$1',[f.customer]), '23514');
    });
  });
  it('rejects a receipt or sale unit belonging to a different variant', async () => {
    await withTestTransaction(async c => {
      const f = await fixture(c);
      const variant = await f.insert('catalog.variants',{business_id:f.b,product_id:f.prod,sku:f.user,base_unit_id:f.unit});
      const sale = await f.sale();
      await expectDatabaseError(c, () => f.insert('sales.sale_items',{business_id:f.b,sale_id:sale,variant_id:variant,product_unit_id:f.pu,name_snapshot:'QA',quantity:1,conversion:1,unit_price:10,unit_cost:5,discount:0,tax:0,total:10,total_cost:5}), '23503');
    });
  });
});
