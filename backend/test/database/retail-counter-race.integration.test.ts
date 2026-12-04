import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { DatabaseService } from '../../src/database/database.service.js';
import { RetailAuth } from '../../src/retail/auth.js';
import { RetailCash } from '../../src/retail/cash.js';
import { RetailCatalog } from '../../src/retail/catalog.js';
import { RetailCheckout } from '../../src/retail/checkout.js';
import { RetailInventory } from '../../src/retail/inventory.js';
import { RetailPosting } from '../../src/retail/posting.js';

const raceUrl = process.env.RETAIL_CONCURRENCY_DATABASE_URL;

describe.skipIf(!raceUrl)('isolated multi-counter checkout', () => {
  it('sells the last item once and replays concurrent identical requests without posting twice', async () => {
    if (
      !raceUrl ||
      new URL(raceUrl).pathname !== '/priyasaman_financial_test'
    ) {
      throw new Error(
        'The dedicated priyasaman_financial_test database is required',
      );
    }
    const probe = new Client({ connectionString: raceUrl });
    await probe.connect();
    try {
      const { rows } = await probe.query<{ name: string }>(
        'SELECT current_database() AS name',
      );
      if (rows[0].name !== 'priyasaman_financial_test')
        throw new Error('Unexpected database identity');
    } finally {
      await probe.end();
    }
    const oldUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = raceUrl;
    const db = new DatabaseService();
    try {
      const auth = new RetailAuth(db);
      const posting = new RetailPosting(db);
      const cash = new RetailCash(db, posting);
      const inventory = new RetailInventory(db, posting);
      const checkout = new RetailCheckout(posting, db);
      const catalog = new RetailCatalog(db);
      const password = randomUUID();
      const passwordHash = await hash(password, 4);
      const client = db.client;
      const business = await client.business.findUniqueOrThrow({
        where: { code: 'QA_TEST' },
      });
      const businessId = business.id;
      const branch = await client.branch.findFirstOrThrow({
        where: { businessId, code: 'MAIN' },
      });
      const branchId = branch.id;
      const warehouse = await client.warehouse.findFirstOrThrow({
        where: { businessId, branchId, code: 'MAIN' },
      });
      const role = await client.role.findUniqueOrThrow({
        where: { businessId_code: { businessId, code: 'ADMIN' } },
      });
      const ledger = await client.ledgerAccount.findUniqueOrThrow({
        where: { businessId_code: { businessId, code: '1110' } },
      });
      const unit = await client.unit.findFirstOrThrow({
        where: { businessId, code: 'PCS' },
      });
      const priceList = await client.priceList.findFirstOrThrow({
        where: { businessId, name: 'Retail' },
      });
      const today = new Date().toISOString().slice(0, 10);
      const period = await client.accountingPeriod.findFirst({
        where: {
          businessId,
          status: 'OPEN',
          startDate: { lte: new Date(today) },
          endDate: { gte: new Date(today) },
        },
      });
      if (!period)
        await client.accountingPeriod.create({
          data: {
            businessId,
            status: 'OPEN',
            startDate: new Date('2025-01-01'),
            endDate: new Date('2099-12-31'),
          },
        });
      const startCounter = async () => {
        const user = await client.user.create({
          data: {
            username: randomUUID(),
            fullName: 'QA Cashier',
            passwordHash,
          },
        });
        const member = await client.membership.create({
          data: { businessId, userId: user.id },
        });
        await client.roleAssignment.create({
          data: {
            businessId,
            branchId,
            roleId: role.id,
            membershipId: member.id,
          },
        });
        const terminal = await client.terminal.create({
          data: {
            businessId,
            branchId,
            code: randomUUID(),
            name: 'Race counter',
          },
        });
        const account = await client.financialAccount.create({
          data: {
            businessId,
            branchId,
            name: randomUUID(),
            ledgerAccountId: ledger.id,
            currency: business.currency,
            accountType: 'CASH',
          },
        });
        const register = await client.cashRegister.create({
          data: {
            businessId,
            branchId,
            terminalId: terminal.id,
            accountId: account.id,
            name: 'Race register',
          },
        });
        const login = await auth.login(
          { terminalId: terminal.id, username: user.username, password },
          terminal.id,
        );
        const identity = await auth.authenticate(`Bearer ${login.token}`);
        const session = await cash.open(identity, randomUUID(), {
          registerId: register.id,
          openingAmount: '0',
        });
        return { identity, session, account };
      };
      const [first, second] = await Promise.all([
        startCounter(),
        startCounter(),
      ]);
      const product = await catalog.create(first.identity, {
        name: 'Last item test',
        sku: randomUUID(),
        baseUnitId: unit.id,
        priceListId: priceList.id,
        price: '300',
      });
      const [variant] = product.variant_productId_list;
      const [productUnit] = variant.productUnit_variantId_list;
      const replenish = () =>
        inventory.adjust(first.identity, randomUUID(), {
          warehouseId: warehouse.id,
          variantId: variant.id,
          quantity: '1',
          unitCost: '200',
          reason: 'QA last item',
        });
      const submit = (counter: typeof first, key: string) =>
        checkout.checkout(counter.identity, key, {
          warehouseId: warehouse.id,
          cashSessionId: counter.session.id,
          items: [
            {
              productUnitId: productUnit.id,
              quantity: '1',
              expectedPrice: '300',
            },
          ],
          payments: [{ method: 'CASH', amount: '300' }],
        });
      await replenish();
      const attempts = await Promise.allSettled([
        submit(first, randomUUID()),
        submit(second, randomUUID()),
      ]);
      const winners = attempts.flatMap((attempt) =>
        attempt.status === 'fulfilled' ? [attempt.value] : [],
      );
      expect(winners).toHaveLength(1);
      const loser = attempts.find((attempt) => attempt.status === 'rejected');
      expect(loser?.reason).toMatchObject({
        status: 409,
        message: 'Insufficient available stock',
      });
      await replenish();
      const sharedKey = randomUUID();
      const [original, replay] = await Promise.all([
        submit(first, sharedKey),
        submit(first, sharedKey),
      ]);
      expect(original.id).toBe(replay.id);
      expect(original.document.number).not.toBe(winners[0].document.number);
      const balance = await client.stockBalance.findUniqueOrThrow({
        where: {
          warehouseId_variantId: {
            warehouseId: warehouse.id,
            variantId: variant.id,
          },
        },
      });
      expect(balance.quantity.toFixed()).toBe('0');
      expect(
        await client.stockMovement.count({
          where: { businessId, variantId: variant.id, movementType: 'SALE' },
        }),
      ).toBe(2);
      expect(
        await client.financialEntry.count({
          where: {
            businessId,
            accountId: { in: [first.account.id, second.account.id] },
          },
        }),
      ).toBe(2);
    } finally {
      await db.onModuleDestroy();
      if (oldUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = oldUrl;
    }
  }, 60_000);
});
