import { it, expect } from 'vitest';
import { randomUUID as uuid } from 'node:crypto';
import { DatabaseService } from '../../src/database/database.service.js';
import { changeStock } from '../../src/database/stock-operations.js';
import { requireTenantPermission } from '../../src/database/tenant-authorization.js';
import { connectTestDatabase } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';

it('checks real Prisma stock operations and tenant permissions in a rolled back transaction',async()=>{
  const c=await connectTestDatabase();
  const db=new DatabaseService();
  const records:[string,string][]=[];
  const rollback=new Error('intentional QA rollback');
  try {
    const f=await fixture(c,(table,id)=>records.push([table,id]));
    const id=await f.insert('inventory.stock_balances',{business_id:f.b,warehouse_id:f.wh,variant_id:f.variant,quantity:10,reserved:0,average_cost:50});
    const membership=await f.insert('auth.memberships',{business_id:f.b,user_id:f.user});
    const role=await f.insert('auth.roles',{business_id:f.b,code:uuid(),name:'QA'});
    const code=uuid();
    const permission=await f.insert('auth.permissions',{code});
    await f.insert('auth.role_permissions',{business_id:f.b,role_id:role,permission_id:permission});
    await f.insert('auth.role_assignments',{business_id:f.b,membership_id:membership,role_id:role,branch_id:f.br});
    await expect(db.transaction(async tx=>{
      const key={businessId:f.b,warehouseId:f.wh,variantId:f.variant};
      const scope={userId:f.user,businessId:f.b,branchId:f.br};
      await requireTenantPermission(tx,scope,code);
      await expect(requireTenantPermission(tx,{...scope,businessId:uuid()},code)).rejects.toThrow('Permission denied');
      await expect(requireTenantPermission(tx,{...scope,branchId:undefined},code)).rejects.toThrow('Permission denied');
      await expect(requireTenantPermission(tx,scope,uuid())).rejects.toThrow('Permission denied');
      expect(await changeStock(tx,key,'3','reserve')).toBe(true);
      expect(await changeStock(tx,key,'8','deduct')).toBe(false);
      expect(await changeStock(tx,key,'7','deduct')).toBe(true);
      expect(await changeStock(tx,key,'2','release')).toBe(true);
      expect(await changeStock(tx,key,'4','add')).toBe(true);
      expect(await changeStock(tx,{...key,businessId:uuid()},'1','deduct')).toBe(false);
      await expect(changeStock(tx,key,'0','add')).rejects.toThrow(RangeError);
      const rows=await tx.$queryRaw<{quantity:string;reserved:string}[]>`SELECT quantity::text,reserved::text FROM inventory.stock_balances WHERE id=${id}::uuid`;
      expect(Number(rows[0].quantity)).toBe(7);
      expect(Number(rows[0].reserved)).toBe(1);
      throw rollback;
    })).rejects.toBe(rollback);
    expect(Number((await c.query('SELECT quantity FROM inventory.stock_balances WHERE id=$1',[id])).rows[0].quantity)).toBe(10);
  } finally {
    try { await db.onModuleDestroy(); } finally {
      try { for(const [table,id] of records.reverse()) await c.query('DELETE FROM '+table+' WHERE id=$1',[id]); } finally { await c.end(); }
    }
  }
});
