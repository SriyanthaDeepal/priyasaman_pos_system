import { it, expect } from 'vitest';
import { withTestTransaction, expectDatabaseError } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
it('rejects invalid stock and permits valid deduction',()=>withTestTransaction(async c=>{
 const f=await fixture(c);
 const id=await f.insert('inventory.stock_balances',{business_id:f.b,warehouse_id:f.wh,variant_id:f.variant,quantity:100,reserved:0,average_cost:50});
 for(const change of ['quantity=-1','reserved=101','reserved=-1','average_cost=-1']) await expectDatabaseError(c,()=>c.query('UPDATE inventory.stock_balances SET '+change+' WHERE id=$1',[id]),'23514');
 await c.query('UPDATE inventory.stock_balances SET quantity=quantity-20 WHERE id=$1',[id]);
 expect(Number((await c.query('SELECT quantity FROM inventory.stock_balances WHERE id=$1',[id])).rows[0].quantity)).toBe(80);
}));