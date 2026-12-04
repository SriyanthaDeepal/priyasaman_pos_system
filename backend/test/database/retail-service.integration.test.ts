import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { DatabaseService } from '../../src/database/database.service.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { RetailAuth } from '../../src/retail/auth.js';
import { RetailCash } from '../../src/retail/cash.js';
import { RetailCatalog } from '../../src/retail/catalog.js';
import { RetailCheckout } from '../../src/retail/checkout.js';
import { RetailHeldBills } from '../../src/retail/held-bills.js';
import { RetailInventory } from '../../src/retail/inventory.js';
import { RetailPosting } from '../../src/retail/posting.js';
import { RetailPurchases } from '../../src/retail/purchases.js';
import { RetailReturns } from '../../src/retail/returns.js';
import { RetailExchanges } from '../../src/retail/exchanges.js';
import { RetailImports } from '../../src/retail/imports.js';
import { RetailSupplierInvoices } from '../../src/retail/supplier-invoices.js';
import { RetailSupplierPayments } from '../../src/retail/supplier-payments.js';
import { RetailReadModels } from '../../src/retail/read-models.js';
import { RetailAccounting } from '../../src/retail/accounting.js';
import { RetailPurchaseReturns } from '../../src/retail/purchase-returns.js';
import { RetailStockCommands } from '../../src/retail/stock-commands.js';
import { businessDate } from '../../src/retail/posting.js';
import { RetailPayments } from '../../src/retail/payments.js';
import { RetailContacts } from '../../src/retail/contacts.js';
import { RetailExpenses } from '../../src/retail/expenses.js';
import { RetailConfiguration } from '../../src/retail/configuration.js';
import { connectTestDatabase } from './database-test.helper.js';

describe('retail posting services', () => {
  it('posts weighted-average inventory and one cash sale, with a recoverable held bill and balanced journal', async () => {
    const probe = await connectTestDatabase();
    await probe.end();
    const db = new DatabaseService();
    const rollback = new Error('Rollback retail test data');
    const password = randomUUID();
    const passwordHash = await hash(password, 4);
    try {
      await expect(
        db.client.$transaction(
          async (tx) => {
            const run = async <T>(
              work: (client: Prisma.TransactionClient) => Promise<T>,
            ) => work(tx);
            const transactionalDb = new DatabaseService();
            Object.defineProperty(transactionalDb, 'client', { value: tx });
            transactionalDb.transaction = run;
            transactionalDb.retryableTransaction = run;
            const auth = new RetailAuth(transactionalDb);
            const posting = new RetailPosting(transactionalDb);
            const catalog = new RetailCatalog(transactionalDb);
            const inventory = new RetailInventory(transactionalDb, posting);
            const checkout = new RetailCheckout(posting, transactionalDb);
            const cash = new RetailCash(transactionalDb, posting);
            const business = await tx.business.findUniqueOrThrow({
              where: { code: 'QA_TEST' },
            });
            const businessId = business.id;
            const branch = await tx.branch.findFirstOrThrow({
              where: { businessId, code: 'MAIN' },
            });
            const terminal = await tx.terminal.create({
              data: {
                businessId,
                branchId: branch.id,
                name: 'Retail workflow test',
                code: randomUUID(),
              },
            });
            const user = await tx.user.create({
              data: {
                username: randomUUID(),
                fullName: 'Test employee',
                passwordHash,
              },
            });
            const membership = await tx.membership.create({
              data: { businessId, userId: user.id },
            });
            const role = await tx.role.findUniqueOrThrow({
              where: { businessId_code: { businessId, code: 'ADMIN' } },
            });
            await tx.roleAssignment.create({
              data: {
                businessId,
                membershipId: membership.id,
                roleId: role.id,
              },
            });
            const login = await auth.login(
              { username: user.username, terminalId: terminal.id, password },
              'test',
            );
            const identity = await auth.authenticate(`Bearer ${login.token}`);
            expect(identity.userId).toBe(user.id);
            const warehouse = await tx.warehouse.findFirstOrThrow({
              where: { businessId, branchId: branch.id },
            });
            const unit = await tx.unit.findFirstOrThrow({
              where: { businessId, code: 'PCS' },
            });
            const priceList = await tx.priceList.findFirstOrThrow({
              where: { businessId, name: 'Retail' },
            });
            const ledger = await tx.ledgerAccount.findUniqueOrThrow({
              where: { businessId_code: { businessId, code: '1110' } },
            });
            const account = await tx.financialAccount.create({
              data: {
                businessId,
                branchId: branch.id,
                ledgerAccountId: ledger.id,
                accountType: 'CASH',
                name: randomUUID(),
                currency: business.currency,
              },
            });
            const register = await tx.cashRegister.create({
              data: {
                businessId,
                branchId: branch.id,
                terminalId: terminal.id,
                accountId: account.id,
                name: 'Retail test',
              },
            });
            await tx.accountingPeriod.updateMany({
              where: { businessId, status: 'OPEN' },
              data: { status: 'CLOSED' },
            });
            await tx.accountingPeriod.create({
              data: {
                businessId,
                status: 'OPEN',
                startDate: new Date('2025-01-01'),
                endDate: new Date('2099-12-31'),
              },
            });
            const product = await catalog.create(identity, {
              name: 'Retail test product',
              sku: randomUUID(),
              baseUnitId: unit.id,
              priceListId: priceList.id,
              price: '300',
            });
            const [variant] = product.variant_productId_list;
            const [productUnit] = variant.productUnit_variantId_list;
            const adjustment = {
              warehouseId: warehouse.id,
              variantId: variant.id,
              reason: 'QA receipt',
            };
            await inventory.adjust(identity, randomUUID(), {
              ...adjustment,
              quantity: '100',
              unitCost: '200',
            });
            await inventory.adjust(identity, randomUUID(), {
              ...adjustment,
              quantity: '50',
              unitCost: '260',
            });
            const [balance] = (
              await inventory.balances(identity, warehouse.id)
            ).filter((row) => row.variantId === variant.id);
            expect(balance.averageCost.toFixed()).toBe('220');
            const liveCatalog = await checkout.catalog(identity);
            expect(liveCatalog.warehouseId).toBe(warehouse.id);
            const liveItem = liveCatalog.items.find(
              (item) => item.id === productUnit.id,
            );
            expect(liveItem?.name).toBe(product.name);
            expect(liveItem?.price.toFixed()).toBe('300');
            expect(liveItem?.stock.toFixed()).toBe('150');
            const held = await new RetailHeldBills(transactionalDb).create(
              identity,
              {
                items: [
                  {
                    productUnitId: productUnit.id,
                    quantity: '10',
                    price: '300',
                  },
                ],
              },
            );
            expect(
              await new RetailHeldBills(transactionalDb).list(
                identity,
                held.id,
              ),
            ).toHaveLength(1);
            const session = await cash.open(identity, randomUUID(), {
              registerId: register.id,
              openingAmount: '0',
            });
            const key = randomUUID();
            const payload = {
              warehouseId: warehouse.id,
              cashSessionId: session.id,
              heldBillId: held.id,
              items: [
                {
                  productUnitId: productUnit.id,
                  quantity: '10',
                  expectedPrice: '300',
                },
              ],
              payments: [
                { method: 'CASH' as const, amount: '3000', tendered: '5000' },
              ],
            };
            const result = await checkout.checkout(identity, key, payload);
            const fixture = await Test.createTestingModule({
              imports: [AppModule],
            })
              .overrideProvider(DatabaseService)
              .useValue(transactionalDb)
              .compile();
            const app = fixture.createNestApplication();
            try {
              await app.init();
              const http = request(app.getHttpServer());
              await http.get('/api/v1/pos/catalog').expect(401);
              const authorization = `Bearer ${login.token}`;
              await http
                .get('/api/v1/pos/catalog')
                .set('Authorization', authorization)
                .expect(200)
                .expect((response) => {
                  expect(response.body).toMatchObject({
                    warehouseId: warehouse.id,
                    items: expect.arrayContaining([
                      expect.objectContaining({
                        id: productUnit.id,
                        price: '300',
                        stock: '140',
                      }),
                    ]),
                  });
                });
              await http
                .post('/api/v1/pos/checkout')
                .set('Authorization', authorization)
                .set('Idempotency-Key', key)
                .send(payload)
                .expect(201)
                .expect((response) =>
                  expect(response.body).toMatchObject({ id: result.id }),
                );
              await http
                .get(`/api/v1/sales/${result.id}/receipt`)
                .set('Authorization', authorization)
                .expect(200)
                .expect((response) =>
                  expect(response.body).toMatchObject({
                    id: result.id,
                    total: '3000',
                  }),
                );
            } finally {
              await app.close();
            }
            expect((await checkout.checkout(identity, key, payload)).id).toBe(
              result.id,
            );
            await expect(
              checkout.checkout(identity, key, {
                ...payload,
                notes: 'changed',
              }),
            ).rejects.toThrow('Idempotency');
            expect(
              await new RetailHeldBills(transactionalDb).list(
                identity,
                held.id,
              ),
            ).toEqual([]);
            expect(result.saleItem_saleId_list[0].totalCost.toFixed()).toBe(
              '2200',
            );
            expect(
              result.salePayment_saleId_list[0].payment.paymentLine_paymentId_list[0].change?.toFixed(),
            ).toBe('2000');
            const returned = await new RetailReturns(posting).post(
              identity,
              randomUUID(),
              {
                saleId: result.id,
                reason: 'QA return',
                method: 'CASH',
                cashSessionId: session.id,
                items: [
                  {
                    saleItemId: result.saleItem_saleId_list[0].id,
                    quantity: '2',
                    disposition: 'RESTOCK',
                  },
                ],
              },
            );
            expect(returned.total.toFixed()).toBe('600');
            expect(returned.returnItem_returnId_list[0].cost.toFixed()).toBe(
              '440',
            );
            const exchanged = await new RetailExchanges(posting).post(
              identity,
              randomUUID(),
              {
                saleId: result.id,
                reason: 'QA exchange',
                method: 'CASH',
                settlementAmount: '300',
                cashSessionId: session.id,
                items: [
                  {
                    saleItemId: result.saleItem_saleId_list[0].id,
                    quantity: '1',
                    disposition: 'RESTOCK',
                  },
                ],
                replacements: [
                  {
                    productUnitId: productUnit.id,
                    quantity: '2',
                    expectedPrice: '300',
                  },
                ],
              },
            );
            expect(exchanged.difference.toFixed()).toBe('300');
            expect(exchanged.return.saleId).toBe(result.id);
            expect(exchanged.replacementSale.id).not.toBe(result.id);
            const count = await cash.close(identity, randomUUID(), session.id, {
              counted: '2700',
            });
            expect(count.expected.toFixed()).toBe('2700');
            const supplier = await tx.supplier.create({
              data: {
                businessId,
                code: randomUUID(),
                name: 'QA supplier',
                creditLimit: '0',
                paymentTerms: 0,
              },
            });
            const purchases = new RetailPurchases(transactionalDb, posting);
            const order = await purchases.create(identity, randomUUID(), {
              supplierId: supplier.id,
              warehouseId: warehouse.id,
              items: [{ productUnitId: productUnit.id, quantity: '10' }],
            });
            const receipt = await purchases.receive(
              identity,
              randomUUID(),
              order.id,
              {
                items: [
                  {
                    orderItemId: order.purchaseOrderItem_orderId_list[0].id,
                    quantity: '5',
                    rejectedQuantity: '2',
                    unitCost: '220',
                    batchNumber: 'QA-batch',
                    expiryDate: '2099-12-01',
                  },
                ],
              },
            );
            expect(
              receipt.receiptItem_receiptId_list[0].rejectedQuantity.toFixed(),
            ).toBe('2');
            expect(receipt.receiptItem_receiptId_list[0].batchId).toBeTruthy();
            const ending = await tx.stockBalance.findUniqueOrThrow({
              where: {
                warehouseId_variantId: {
                  warehouseId: warehouse.id,
                  variantId: variant.id,
                },
              },
            });
            expect(ending.quantity.toFixed()).toBe('144');
            expect(ending.averageCost.toFixed()).toBe('220');
            const imports = new RetailImports(transactionalDb, catalog);
            const importInput = {
              name: 'Imported product',
              sku: randomUUID(),
              baseUnitId: unit.id,
              priceListId: priceList.id,
              price: '320',
            };
            const invalid = await imports.preview(identity, {
              filename: 'products.csv',
              rows: [importInput, importInput],
            });
            expect(invalid.status).toBe('INVALID');
            const valid = await imports.preview(identity, {
              filename: 'products.xlsx',
              rows: [importInput],
            });
            expect((await imports.commit(identity, valid.id)).status).toBe(
              'COMPLETED',
            );
            expect((await imports.commit(identity, valid.id)).status).toBe(
              'COMPLETED',
            );
            expect(
              await tx.variant.count({
                where: { businessId, sku: importInput.sku },
              }),
            ).toBe(1);
            const invoice = await new RetailSupplierInvoices(posting).create(
              identity,
              randomUUID(),
              {
                supplierId: supplier.id,
                invoiceNumber: randomUUID(),
                dueDate: '2099-01-01',
                tax: '10',
                discount: '10',
                receiptItemIds: receipt.receiptItem_receiptId_list.map(
                  (row) => row.id,
                ),
              },
            );
            expect(invoice.total.toFixed()).toBe('660');
            const bankLedger = await tx.ledgerAccount.findUniqueOrThrow({
              where: { businessId_code: { businessId, code: '1130' } },
            });
            const bank = await tx.financialAccount.create({
              data: {
                businessId,
                branchId: branch.id,
                ledgerAccountId: bankLedger.id,
                accountType: 'BANK',
                name: randomUUID(),
                currency: business.currency,
              },
            });
            const supplierPayments = new RetailSupplierPayments(posting);
            const businessCash = await tx.financialAccount.findFirstOrThrow({
              where: {
                businessId,
                branchId: branch.id,
                ledgerAccount: { code: '1120' },
              },
            });
            const payment = await supplierPayments.post(
              identity,
              randomUUID(),
              {
                invoiceId: invoice.id,
                tenders: [
                  { method: 'CASH', accountId: businessCash.id, amount: '100' },
                  {
                    method: 'CHEQUE',
                    accountId: bank.id,
                    amount: '560',
                    cheque: {
                      number: randomUUID(),
                      bankName: 'QA bank',
                      date: '2026-12-04',
                    },
                  },
                ],
              },
            );
            const [cheque] = payment.paymentLine_paymentId_list.flatMap(
              (line) => line.cheque_paymentLineId_list,
            );
            expect(cheque.status).toBe('PENDING');
            const pendingStatement = await new RetailAccounting(
              transactionalDb,
            ).statement(identity, supplier.id, false);
            expect(pendingStatement.balance.toFixed()).toBe('560');
            const clearance = await supplierPayments.changeCheque(
              identity,
              randomUUID(),
              cheque.id,
            );
            const bounced = await supplierPayments.changeCheque(
              identity,
              randomUUID(),
              cheque.id,
              'QA returned cheque',
            );
            const originalPosting = await tx.journalEntry.findFirstOrThrow({
              where: { documentId: clearance.documentId },
            });
            const reversal = await tx.journalEntry.findFirstOrThrow({
              where: { documentId: bounced.documentId },
            });
            expect(reversal.reversalOfId).toBe(originalPosting.id);
            expect(
              await tx.supplierAllocation.count({
                where: {
                  invoiceId: invoice.id,
                  paymentLine: { method: 'CHEQUE' },
                },
              }),
            ).toBe(0);
            const purchaseReturns = new RetailPurchaseReturns(posting);
            const returnInput = {
              receiptItemId: receipt.receiptItem_receiptId_list[0].id,
              quantity: '1',
              creditNote: {
                number: 'QA-CREDIT',
                line: '1',
                netCredit: '211',
                taxCredit: '9',
              },
            };
            const purchaseReturn = await purchaseReturns.post(
              identity,
              randomUUID(),
              returnInput,
            );
            expect(
              purchaseReturn.purchaseReturnItem_returnId_list[0].amount.toFixed(),
            ).toBe('220');
            const taxCredit = await tx.journalLine.findFirstOrThrow({
              where: {
                entry: { documentId: purchaseReturn.documentId },
                account: { code: '1400' },
              },
            });
            expect(taxCredit.credit.toFixed()).toBe('9');
            await expect(
              purchaseReturns.post(identity, randomUUID(), returnInput),
            ).rejects.toThrow('already applied');
            const statement = await new RetailAccounting(
              transactionalDb,
            ).statement(identity, supplier.id, false);
            expect(statement.balance.toFixed()).toBe('340');
            const countStock = await new RetailStockCommands(posting).count(
              identity,
              randomUUID(),
              {
                warehouseId: warehouse.id,
                variantId: variant.id,
                expected: '143',
                counted: '142',
              },
            );
            expect(
              countStock.stockCountItem_countId_list[0].counted.toFixed(),
            ).toBe('142');
            const customer = await new RetailContacts(transactionalDb).customer(
              identity,
              {
                name: 'QA credit customer',
                code: randomUUID(),
                creditEnabled: true,
                creditLimit: '1000',
              },
            );
            const nextSession = await cash.open(identity, randomUUID(), {
              registerId: register.id,
              openingAmount: '0',
            });
            const configuration = new RetailConfiguration(transactionalDb);
            const coupon = await configuration.coupon(identity, {
              code: randomUUID(),
              name: 'QA fixed discount',
              startsAt: '2025-01-01',
              endsAt: '2099-01-01',
              type: 'FIXED',
              value: '10',
              maxUses: 1,
            });
            const creditSale = await checkout.checkout(identity, randomUUID(), {
              warehouseId: warehouse.id,
              customerId: customer.id,
              cashSessionId: nextSession.id,
              credit: true,
              couponCode: coupon.code,
              invoiceDiscount: '10',
              items: [
                {
                  productUnitId: productUnit.id,
                  quantity: '2',
                  expectedPrice: '300',
                },
              ],
              payments: [
                { method: 'CARD', accountId: bank.id, amount: '100' },
                { method: 'MOBILE', accountId: bank.id, amount: '100' },
              ],
            });
            const accounts = new RetailAccounting(transactionalDb);
            expect(
              (
                await accounts.statement(identity, customer.id, true)
              ).balance.toFixed(),
            ).toBe('380');
            const repaid = await new RetailPayments(posting).customerPayment(
              identity,
              randomUUID(),
              {
                saleId: creditSale.id,
                amount: '380',
                method: 'BANK_TRANSFER',
                accountId: bank.id,
              },
            );
            expect(
              (
                await accounts.statement(identity, customer.id, true)
              ).balance.toFixed(),
            ).toBe('0');
            expect(
              await tx.journalLine.count({
                where: {
                  entry: { documentId: repaid.documentId },
                  account: { accountType: 'REVENUE' },
                },
              }),
            ).toBe(0);
            const expenses = new RetailExpenses(posting);
            const category = await tx.expenseCategory.findFirstOrThrow({
              where: { businessId, name: 'Rent' },
            });
            const expense = await expenses.expense(identity, randomUUID(), {
              categoryId: category.id,
              accountId: bank.id,
              amount: '50',
              description: 'QA expense',
            });
            expect(
              expense.expenseAllocation_expenseId_list[0].amount.toFixed(),
            ).toBe('50');
            const owner = await configuration.owner(identity, 'QA owner');
            const familyMember = await configuration.family(
              identity,
              owner.id,
              { name: 'QA family member' },
            );
            const drawing = await expenses.goodsDrawing(
              identity,
              randomUUID(),
              {
                ownerId: owner.id,
                familyMemberId: familyMember.id,
                warehouseId: warehouse.id,
                variantId: variant.id,
                quantity: '2',
                reason: 'QA drawing',
              },
            );
            expect(drawing.totalCost.toFixed()).toBe('440');
            const date = businessDate(business.timezone, new Date())
              .toISOString()
              .slice(0, 10);
            const report = await new RetailReadModels(transactionalDb).report(
              identity,
              { from: date, to: date },
            );
            expect(report.salesTrend).toEqual(
              expect.arrayContaining([expect.objectContaining({ date })]),
            );
            expect(report.categorySales.length).toBeGreaterThan(0);
            const wrongBranch = await tx.branch.create({
              data: { businessId, code: randomUUID(), name: 'Other branch' },
            });
            const scopedRole = await tx.role.findUniqueOrThrow({
              where: { businessId_code: { businessId, code: 'CASHIER' } },
            });
            const guest = await tx.user.create({
              data: {
                username: randomUUID(),
                fullName: 'Other branch cashier',
                passwordHash,
              },
            });
            const guestMember = await tx.membership.create({
              data: { businessId, userId: guest.id },
            });
            await tx.roleAssignment.create({
              data: {
                businessId,
                roleId: scopedRole.id,
                branchId: wrongBranch.id,
                membershipId: guestMember.id,
              },
            });
            await expect(
              auth.login(
                { username: guest.username, terminalId: terminal.id, password },
                'test',
              ),
            ).rejects.toThrow('Invalid credentials');
            await tx.membership.update({
              where: { id: membership.id },
              data: { active: false },
            });
            await expect(
              auth.authenticate(`Bearer ${login.token}`),
            ).rejects.toThrow('Invalid credentials');
            await tx.membership.update({
              where: { id: membership.id },
              data: { active: true },
            });
            expect(
              await tx.syncOutbox.count({
                where: { businessId, documentId: result.documentId },
              }),
            ).toBe(1);
            await auth.logout(identity);
            await expect(
              auth.authenticate(`Bearer ${login.token}`),
            ).rejects.toThrow('Invalid credentials');
            throw rollback;
          },
          { timeout: 25_000 },
        ),
      ).rejects.toBe(rollback);
    } finally {
      await db.onModuleDestroy();
    }
  });
});
