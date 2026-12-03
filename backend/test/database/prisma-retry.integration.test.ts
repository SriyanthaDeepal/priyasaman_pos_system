import { it, expect } from 'vitest';
import { DatabaseService } from '../../src/database/database.service.js';
import { connectTestDatabase } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';

it('retries a real serializable write conflict through Prisma',async()=>{
  const c=await connectTestDatabase();
  const db=new DatabaseService();
  const records:[string,string][]=[];
  let attempts=0;
  try {
    const f=await fixture(c,(table,id)=>records.push([table,id]));
    const id=await f.insert('inventory.stock_balances',{business_id:f.b,warehouse_id:f.wh,variant_id:f.variant,quantity:10,reserved:0,average_cost:50});
    await db.retryableTransaction(async tx=>{
      attempts++;
      await tx.$queryRaw`SELECT quantity FROM inventory.stock_balances WHERE id=${id}::uuid`;
      if(attempts===1) await c.query('UPDATE inventory.stock_balances SET quantity=quantity+1 WHERE id=$1',[id]);
      await tx.$executeRaw`UPDATE inventory.stock_balances SET quantity=quantity+1 WHERE id=${id}::uuid`;
    });
    expect(attempts).toBe(2);
    expect(Number((await c.query('SELECT quantity FROM inventory.stock_balances WHERE id=$1',[id])).rows[0].quantity)).toBe(12);
  } finally {
    try { await db.onModuleDestroy(); } finally {
      try { for(const [table,id] of records.reverse()) await c.query('DELETE FROM '+table+' WHERE id=$1',[id]); } finally { await c.end(); }
    }
  }
});
