import { Prisma } from '../generated/prisma/client.js';

export type StockKey = { businessId: string; warehouseId: string; variantId: string };
export type StockOperation = 'deduct' | 'add' | 'reserve' | 'release';

/** Existing balance only; caller must record corresponding movements and costing in the same transaction. */
export async function changeStock(tx: Prisma.TransactionClient, key: StockKey, quantity: string, operation: StockOperation): Promise<boolean> {
  if (!/^\d{1,13}(\.\d{1,6})?$/.test(quantity) || new Prisma.Decimal(quantity).lte(0)) {
    throw new RangeError('Quantity must be positive with at most six decimal places');
  }
  const q = new Prisma.Decimal(quantity);
  const scope = Prisma.sql`business_id = ${key.businessId}::uuid AND warehouse_id = ${key.warehouseId}::uuid AND variant_id = ${key.variantId}::uuid`;
  const changes = {
    deduct: Prisma.sql`quantity = quantity - ${q}`,
    add: Prisma.sql`quantity = quantity + ${q}`,
    reserve: Prisma.sql`reserved = reserved + ${q}`,
    release: Prisma.sql`reserved = reserved - ${q}`,
  };
  const conditions = {
    deduct: Prisma.sql`quantity - reserved >= ${q}`,
    add: Prisma.sql`TRUE`,
    reserve: Prisma.sql`quantity - reserved >= ${q}`,
    release: Prisma.sql`reserved >= ${q}`,
  };
  const count = await tx.$executeRaw(Prisma.sql`UPDATE inventory.stock_balances SET ${changes[operation]} WHERE ${scope} AND ${conditions[operation]}`);
  if (count > 1) throw new Error('Unexpected duplicate stock balance');
  return count === 1;
}
