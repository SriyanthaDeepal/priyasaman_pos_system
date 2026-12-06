import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hash } from 'bcrypt';
import { describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { DatabaseService } from '../../src/database/database.service.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { RetailAuth } from '../../src/retail/auth.js';
import { RetailCash } from '../../src/retail/cash.js';
import { RetailDayEnd } from '../../src/retail/day-end.js';
import { RetailReportDetails } from '../../src/retail/report-details.js';
import { RetailCatalog } from '../../src/retail/catalog.js';
import { RetailCheckout } from '../../src/retail/checkout.js';
import { RetailHeldBills } from '../../src/retail/held-bills.js';
import { RetailInventory } from '../../src/retail/inventory.js';
import { money, postJournal, RetailPosting } from '../../src/retail/posting.js';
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
import { RetailAdministration } from '../../src/retail/administration.js';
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
            await expect(auth.login(
              { username: user.username, password, listTerminals: true },
              'test',
            )).rejects.toMatchObject({ response: {
              code: 'TERMINAL_SELECTION_REQUIRED',
              terminals: expect.arrayContaining([expect.objectContaining({ id: terminal.id, name: terminal.name })]),
            } });
            const login = await auth.login(
              { username: user.username, preferredTerminalId: terminal.id, password },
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
              sinhalaName: 'පරීක්ෂණ භාණ්ඩය',
              brand: 'Araliya',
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
            const history = await inventory.movements(identity, warehouse.id, undefined, variant.id);
            expect(history.map(row => row.quantityDelta.toFixed()).sort()).toEqual(['100', '50']);
            expect(history.every(row => row.movementType === 'ADJUSTMENT' && row.document.number)).toBe(true);
            expect(await inventory.movements(identity, warehouse.id, undefined, randomUUID())).toEqual([]);
            const liveCatalog = await checkout.catalog(identity);
            expect(liveCatalog.warehouseId).toBe(warehouse.id);
            const liveItem = liveCatalog.items.find(
              (item) => item.id === productUnit.id,
            );
            expect(liveItem?.name).toBe(product.name);
            expect(liveItem?.brand).toBe('Araliya');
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
              const imageRoot = await mkdtemp(
                join(tmpdir(), 'priyasaman-image-test-'),
              );
              const priorImageRoot = process.env.POS_PRODUCT_IMAGE_DIR;
              process.env.POS_PRODUCT_IMAGE_DIR = imageRoot;
              const imageDirectory = join(imageRoot, businessId);
              try {
                const imagePath = `/api/v1/products/${product.id}/image-files`;
                const png =
                  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iO1sAAAAASUVORK5CYII=';
                await http
                  .post(imagePath)
                  .set('Authorization', authorization)
                  .send({})
                  .expect(400);
                await http
                  .post(imagePath)
                  .set('Authorization', authorization)
                  .field('replace', 'true')
                  .attach('images', Buffer.from(png, 'base64'), 'product.png')
                  .expect(201);
                const image = await tx.productImage.findFirstOrThrow({
                  where: { businessId, productId: product.id },
                });
                const thumbnail = `/api/v1/products/thumbnails/${image.fileId}`;
                await http.get(thumbnail).expect(401);
                await http
                  .get(thumbnail)
                  .set('Authorization', authorization)
                  .expect(200)
                  .expect('Content-Type', 'image/png')
                  .expect((response) =>
                    expect(response.body).toEqual(Buffer.from(png, 'base64')),
                  );
                const displayed = await checkout.catalog(identity);
                expect(
                  displayed.items.find((item) => item.id === productUnit.id)
                    ?.thumbnailId,
                ).toBe(image.fileId);
                await tx.stockBalance.update({
                  where: { id: balance.id },
                  data: { reorderLevel: '140' },
                });
                await http
                  .get('/api/v1/dashboard/alerts')
                  .set('Authorization', authorization)
                  .expect(200)
                  .expect((response) =>
                    expect(response.body.stockAlerts).toContainEqual(
                      expect.objectContaining({ thumbnailId: image.fileId }),
                    ),
                  );
                await http
                  .get(imagePath)
                  .set('Authorization', authorization)
                  .expect(200)
                  .expect((response) => {
                    expect(response.body).toEqual([
                      `data:image/png;base64,${png}`,
                    ]);
                  });
                await http
                  .post(imagePath)
                  .set('Authorization', authorization)
                  .field('replace', 'true')
                  .expect(201);
                await http
                  .get(imagePath)
                  .set('Authorization', authorization)
                  .expect(200)
                  .expect((response) => {
                    expect(response.body).toEqual([]);
                  });
              } finally {
                if (priorImageRoot === undefined)
                  delete process.env.POS_PRODUCT_IMAGE_DIR;
                else process.env.POS_PRODUCT_IMAGE_DIR = priorImageRoot;
                for (const file of await readdir(imageDirectory).catch(
                  () => [],
                ))
                  await unlink(join(imageDirectory, file));
                await rmdir(imageDirectory).catch(() => undefined);
                await rmdir(imageRoot);
              }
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
                        reorderLevel: '140',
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
                .get('/api/v1/sales')
                .query({ search: result.document.number })
                .set('Authorization', authorization)
                .expect(200)
                .expect((response) =>
                  expect(response.body).toMatchObject([
                    {
                      id: result.id,
                      document: { number: result.document.number },
                      total: '3000',
                      saleItem_saleId_list: [{ quantity: '10', unitPrice: '300' }],
                      salePayment_saleId_list: [
                        {
                          payment: {
                            paymentLine_paymentId_list: [
                              { method: 'CASH', amount: '3000' },
                            ],
                          },
                        },
                      ],
                    },
                  ]),
                );
              await http
                .get('/api/v1/dashboard/summary')
                .set('Authorization', authorization)
                .expect(200)
                .expect((response) =>
                  expect(response.body).toMatchObject({
                    transactionCount: 1,
                    saleLineCount: 1,
                    sales: { total: '3000' },
                    grossProfit: '800',
                    salesTrend: [{ transactions: 1, sales: expect.any(String) }],
                    profitTrend: [{ profit: expect.any(String) }],
                    hourlyTrend: [{ transactions: 1, profit: expect.any(String) }],
                  }),
                );
              await http
                .get('/api/v1/dashboard/alerts')
                .set('Authorization', authorization)
                .expect(200)
                .expect((response) =>
                  expect(response.body).toMatchObject({
                    stockAlerts: expect.arrayContaining([
                      expect.objectContaining({
                        productName: product.name,
                        warehouseName: warehouse.name,
                        sku: variant.sku,
                        available: expect.any(String),
                      }),
                    ]),
                  }),
                );
              await http
                .get(`/api/v1/held-bills/${held.id}`)
                .set('Authorization', authorization)
                .expect(404);
              const draftId = randomUUID();
              const heldInput = {
                draftId,
                items: [{ productUnitId: productUnit.id, quantity: '1', price: '300' }],
              };
              for (let retry = 0; retry < 2; retry++) {
                await http.post('/api/v1/held-bills').set('Authorization', authorization)
                  .send(heldInput).expect(201).expect(({ body }) => expect(body.id).toBe(draftId));
              }
              await http.patch(`/api/v1/held-bills/${draftId}`).set('Authorization', authorization)
                .send({ items: [{ ...heldInput.items[0], quantity: '2' }] }).expect(200);
              await http.get('/api/v1/held-bills').set('Authorization', authorization).expect(200)
                .expect(({ body }) => expect(body).toMatchObject([{
                  id: draftId, heldBillItem_heldBillId_list: [{ quantity: '2' }],
                }]));
              await http
                .get('/api/v1/sales/summary')
                .query({ timeFrom: '00:00', timeTo: '23:59' })
                .set('Authorization', authorization)
                .expect(200)
                .expect(({ body }) => {
                  expect(Number(body.netSales)).toBe(3000);
                  expect(Number(body.averageSaleValue)).toBe(3000);
                  expect(body.transactionCount).toBe(1);
                  expect(body.returnCount).toBe(0);
                });
              await http.post(`/api/v1/held-bills/${draftId}/discard`).set('Authorization', authorization)
                .send({}).expect(204);
              await http.get(`/api/v1/held-bills/${draftId}`).set('Authorization', authorization).expect(404);
              await http
                .get(`/api/v1/sales/${result.id}/receipt`)
                .set('Authorization', authorization)
                .expect(200)
                .expect((response) =>
                  expect(response.body).toMatchObject({
                    id: result.id,
                    total: '3000',
                    saleItem_saleId_list: [
                      {
                        productUnit: { unit: { code: unit.code, name: unit.name } },
                        variant: { product: { productTranslation_productId_list: expect.arrayContaining([
                          { language: 'EN', name: 'Retail test product' },
                          { language: 'SI', name: 'පරීක්ෂණ භාණ්ඩය' },
                        ]) } },
                      },
                    ],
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
            const dashboard = new RetailReadModels(transactionalDb);
            const afterReturn = await dashboard.report(identity, {}, true);
            expect(afterReturn.netSales.toFixed()).toBe('2400');
            expect(afterReturn.averageSaleValue.toFixed()).toBe('2400');
            expect(afterReturn.grossProfit.toFixed()).toBe('640');
            expect(afterReturn.salesTrend[0]).toMatchObject({
              transactions: 1,
              sales: expect.any(String),
            });
            expect(Number(afterReturn.salesTrend[0].sales)).toBe(2400);
            expect(afterReturn.hourlyTrend.reduce((sum, row) => sum + Number(row.sales), 0)).toBe(2400);
            expect(afterReturn.salesByOriginalTime).toHaveLength(1);
            expect(Number(afterReturn.salesByOriginalTime[0].sales)).toBe(2400);
            expect(afterReturn.categorySales.reduce((sum, row) => sum + Number(row.sales), 0)).toBe(2400);
            const exchangeService = new RetailExchanges(posting, transactionalDb);
            const exchangeInput = {
                saleId: result.id,
                reason: 'QA exchange',
                method: 'CASH',
                settlementAmount: '300',
                cashSessionId: session.id,
                items: [
                  {
                    saleItemId: result.saleItem_saleId_list[0].id,
                    quantity: '1',
                    disposition: 'RESTOCK' as const,
                  },
                ],
                replacements: [
                  {
                    productUnitId: productUnit.id,
                    quantity: '2',
                    expectedPrice: '300',
                  },
                ],
            };
            const quote = await exchangeService.quote(identity, exchangeInput);
            expect(quote.returned.toFixed()).toBe('300');
            expect(quote.replacementTotal.toFixed()).toBe('600');
            expect(quote.difference.toFixed()).toBe('300');
            const oneReplacement = [{ ...exchangeInput.replacements[0], quantity: '1' }];
            expect((await exchangeService.quote(identity, {
              ...exchangeInput, replacements: oneReplacement,
            })).difference.toFixed()).toBe('0');
            expect((await exchangeService.quote(identity, {
              ...exchangeInput,
              items: [{ ...exchangeInput.items[0], quantity: '2' }],
              replacements: oneReplacement,
            })).difference.toFixed()).toBe('-300');
            const exchanged = await exchangeService.post(identity, randomUUID(), exchangeInput);
            expect(exchanged.difference.toFixed()).toBe('300');
            expect(exchanged.return.saleId).toBe(result.id);
            expect(exchanged.replacementSale.id).not.toBe(result.id);
            const [exchangeReceipt] = await dashboard.sales(identity, {}, exchanged.replacementSale.id);
            const [returnedItem] = exchangeReceipt.exchange_replacementSaleId_list[0].return.returnItem_returnId_list;
            expect(returnedItem.quantity.toFixed()).toBe('1');
            expect(returnedItem.refund.toFixed()).toBe('300');
            expect(returnedItem.saleItem.id).toBe(exchangeInput.items[0].saleItemId);
            const returnsService = new RetailReturns(posting);
            await expect(returnsService.post(identity, randomUUID(), {
              saleId: exchanged.replacementSale.id,
              reason: 'Attempt to void replacement invoice alone',
              method: 'CASH',
              cashSessionId: session.id,
              items: [{
                saleItemId: exchanged.replacementSale.saleItem_saleId_list[0].id,
                quantity: '2',
                disposition: 'RESTOCK',
              }],
            }, true)).rejects.toThrow('An exchange invoice cannot be voided separately');
            const cancellationSale = await checkout.checkout(identity, randomUUID(), {
              warehouseId: warehouse.id,
              cashSessionId: session.id,
              items: [{ productUnitId: productUnit.id, quantity: '1', expectedPrice: '300' }],
              payments: [{ method: 'CASH', amount: '300' }],
            });
            const cancellation = {
              saleId: cancellationSale.id,
              reason: 'Incorrect bill',
              method: 'CASH' as const,
              cashSessionId: session.id,
              items: [{ saleItemId: cancellationSale.saleItem_saleId_list[0].id, quantity: '1', disposition: 'RESTOCK' as const }],
            };
            const cancelKey = randomUUID();
            const cancelled = await returnsService.post(identity, cancelKey, cancellation, true);
            expect(cancelled.document.documentType).toBe('SALE_CANCEL');
            expect(cancelled.total.toFixed()).toBe('300');
            expect((await returnsService.post(identity, cancelKey, cancellation, true)).id).toBe(cancelled.id);
            await expect(returnsService.post(identity, randomUUID(), cancellation, true))
              .rejects.toThrow('Cancellation requires the full original bill');
            const [cancelledSale] = await new RetailReadModels(transactionalDb).sales(identity, {}, cancellationSale.id);
            expect(cancelledSale.salesReturn_saleId_list[0].document.documentType).toBe('SALE_CANCEL');
            const afterCancellation = await dashboard.report(identity, {}, true);
            expect(afterCancellation.netSales.toFixed()).toBe('2700');
            expect(afterCancellation.transactionCount).toBe(2);
            expect(afterCancellation.saleLineCount).toBe(2);
            expect(afterCancellation.averageSaleValue.toFixed()).toBe('1350');
            const salesSummary = await dashboard.salesSummary(identity, {
              from: result.document.businessDate.toISOString().slice(0, 10),
              to: result.document.businessDate.toISOString().slice(0, 10),
            });
            expect(Number(salesSummary.netSales)).toBe(2700);
            expect(Number(salesSummary.averageSaleValue)).toBe(1350);
            expect(salesSummary.transactionCount).toBe(2);
            expect(salesSummary.returnCount).toBe(2);
            const count = await cash.close(identity, randomUUID(), session.id, {
              counted: '2700',
            });
            expect(count.expected.toFixed()).toBe('2700');
            await expect(posting.post(identity, 'expenses.manage', 'EXPENSE', randomUUID(), {},
              async () => { throw new Error('Posting must stop before any write'); },
              async () => undefined,
            )).rejects.toThrow('Open your cash register');
            const nextSession = await cash.open(identity, randomUUID(), {
              registerId: register.id,
              openingAmount: '0',
            });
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
              expectedDate: '2099-01-01',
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
              displayName: '500 g',
              barcode: `TEST-${randomUUID()}`,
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
            const imported = await tx.variant.findUniqueOrThrow({
              where: { businessId_sku: { businessId, sku: importInput.sku } },
            });
            expect(imported.displayName).toBe('500 g');
            const importedCatalog = await checkout.catalog(identity);
            expect(
              importedCatalog.items.find(
                (item) => item.variantId === imported.id,
              )?.name,
            ).toBe('Imported product 500 g');
            const replacementBarcode = `TEST-${randomUUID()}`;
            const updateJob = await imports.preview(identity, {
              filename: 'product-editor.csv',
              rows: [
                {
                  ...importInput,
                  updateVariantId: imported.id,
                  previousBarcode: importInput.barcode,
                  barcode: replacementBarcode,
                  displayName: '750 g',
                },
              ],
            });
            expect(updateJob.status).toBe('VALIDATED');
            await imports.commit(identity, updateJob.id);
            expect(
              await tx.barcode.count({
                where: { businessId, value: importInput.barcode },
              }),
            ).toBe(0);
            expect(
              await tx.barcode.count({
                where: { businessId, value: replacementBarcode },
              }),
            ).toBe(1);
            expect(
              (
                await tx.variant.findUniqueOrThrow({
                  where: { id: imported.id },
                })
              ).displayName,
            ).toBe('750 g');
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
            const loadedPurchase = (await purchases.list(identity)).find(row => row.id === order.id);
            expect(loadedPurchase?.expectedDate?.toISOString()).toBe('2099-01-01T00:00:00.000Z');
            expect(loadedPurchase?.supplier.name).toBe(supplier.name);
            const linkedReceipt = loadedPurchase?.purchaseOrderItem_orderId_list[0].receiptItem_orderItemId_list[0];
            expect(linkedReceipt?.receiptMatch_receiptItemId_list[0].invoiceItem.invoice.id).toBe(invoice.id);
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
            await tx.bankAccount.create({ data: {
              businessId, accountId: bank.id, bankName: 'QA bank', holder: 'QA supplier payment', encryptedNumber: 'fixture', lastFour: '0001',
            } });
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
            expect(cheque.bankName).toBe('QA bank');
            const pendingStatement = await new RetailAccounting(
              transactionalDb,
            ).statement(identity, supplier.id, false);
            expect(pendingStatement.balance.toFixed()).toBe('560');
            const supplierContacts = new RetailContacts(transactionalDb);
            const [supplierOverview] = await supplierContacts.list(identity, { search: supplier.code }, false);
            expect(supplierOverview).toMatchObject({ id: supplier.id, pendingOrders: 1 });
            expect(supplierOverview.totalPurchases.toFixed()).toBe('660');
            expect(supplierOverview.balance.toFixed()).toBe('560');
            expect(await supplierContacts.supplierHistory(identity, supplier.id, {})).toEqual(expect.arrayContaining([
              expect.objectContaining({ kind: 'ORDER', pending: true }),
              expect.objectContaining({ kind: 'INVOICE', total: '660.0000' }),
            ]));
            expect(await supplierContacts.supplierPayments(identity, supplier.id, {})).toEqual(expect.arrayContaining([
              expect.objectContaining({ method: 'CASH', status: 'COMPLETED' }),
              expect.objectContaining({ method: 'CHEQUE', status: 'PENDING' }),
            ]));
            const importSupplierCode = randomUUID();
            expect(await supplierContacts.importSuppliers(identity, [{ code: importSupplierCode, name: 'CSV supplier', contactPerson: 'Purchasing contact' }])).toEqual({ count: 1 });
            expect(await supplierContacts.list(identity, { search: importSupplierCode }, false)).toMatchObject([{ name: 'CSV supplier', contactPerson: 'Purchasing contact' }]);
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
            const configuration = new RetailConfiguration(transactionalDb);
            const newBranch = await configuration.branch(identity, {
              name: 'QA branch',
              phone: '0771234567',
            });
            expect(newBranch.code).toMatch(/^BR-\d{3,}$/);
            const secondBranch = await configuration.branch(identity, { name: 'Second QA branch' });
            expect(Number(secondBranch.code.slice(3))).toBe(Number(newBranch.code.slice(3)) + 1);
            const openingHours = Array.from({ length: 7 }, (_, day) => ({
              open: day < 6,
              start: '08:30',
              end: '19:00',
            }));
            await configuration.updateBranch(identity, newBranch.id, {
              name: 'Updated QA branch',
              address: '119 Main Street',
              hours: openingHours,
            });
            expect(await configuration.branches(identity)).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  id: newBranch.id,
                  code: newBranch.code,
                  name: 'Updated QA branch',
                  phone: '0771234567',
                  address: '119 Main Street',
                  hours: openingHours,
                  terminal_branchId_list: [],
                }),
              ]),
            );
            await configuration.branchLocation(identity, {
              branchId: newBranch.id,
              code: 'A-STOCK',
              name: 'First QA warehouse',
            }, false);
            const billingWarehouse = await configuration.createWarehouse(identity, {
              branchId: newBranch.id,
              code: 'B-STOCK',
              name: 'Second QA warehouse',
              storageType: 'GENERAL',
              address: '19 Main Street',
            });
            await configuration.updateWarehouse(identity, billingWarehouse.id, {
              code: 'B-STOCK',
              name: 'QA billing warehouse',
              phone: '0770000000',
            });
            await configuration.updateBranch(identity, newBranch.id, {
              name: 'Updated QA branch', managerId: membership.id, defaultWarehouseId: billingWarehouse.id,
            });
            const warehouseBranch = (await configuration.branches(identity)).find(branch => branch.id === newBranch.id);
            expect(warehouseBranch?.warehouse).toMatchObject({ id: billingWarehouse.id, name: 'QA billing warehouse' });
            expect(warehouseBranch?.managerId).toBe(membership.id);
            expect(warehouseBranch?.warehouses).toEqual(expect.arrayContaining([expect.objectContaining({
              id: billingWarehouse.id, storageType: 'GENERAL', address: '19 Main Street', phone: '0770000000',
            })]));
            const targetTerminal = await configuration.branchLocation(identity, {
              branchId: newBranch.id, code: 'QA-SWITCH', name: 'QA switch terminal',
            }, true);
            const otherTerminal = await configuration.branchLocation(identity, {
              branchId: newBranch.id, code: 'QA-OTHER', name: 'QA other terminal',
            }, true);
            const administration = new RetailAdministration(transactionalDb);
            const accountant = await administration.employee(identity, {
              fullName: 'QA accountant', username: `qa-${randomUUID()}`, password,
              role: 'ACCOUNTANT', branchId: newBranch.id,
            });
            const accountantRole = await tx.role.findUniqueOrThrow({
              where: { businessId_code: { businessId, code: 'ACCOUNTANT' } },
              include: { rolePermission_roleId_list: { include: { permission: true } } },
            });
            expect(accountant.roleAssignment_membershipId_list[0].role.code).toBe('ACCOUNTANT');
            expect(accountantRole.rolePermission_roleId_list.map(item => item.permission.code).sort())
              .toEqual(['cash.manage', 'expenses.manage', 'reports.read']);
            const employeeUsername = `qa-${randomUUID()}`;
            const employee = await administration.employee(identity, {
              fullName: 'QA cashier', username: employeeUsername, password, role: 'CASHIER',
              branchId: newBranch.id, terminalId: targetTerminal.id, phone: '0771234567',
            });
            await expect(auth.login({ username: employeeUsername, password, terminalId: otherTerminal.id }, 'test')).rejects.toThrow();
            const employeeLogin = await auth.login({ username: employeeUsername, password, terminalId: targetTerminal.id }, 'test');
            expect(employeeLogin.terminalId).toBe(targetTerminal.id);
            await administration.editEmployee(identity, employee.id, {
              fullName: 'Updated QA cashier', username: employeeUsername, role: 'CASHIER',
              branchId: newBranch.id, terminalId: otherTerminal.id, phone: '0779876543', active: true,
            });
            await expect(auth.authenticate(`Bearer ${employeeLogin.token}`)).rejects.toThrow();
            expect((await administration.employees(identity)).find(item => item.id === employee.id)?.profile)
              .toMatchObject({ terminalId: otherTerminal.id, phone: '0779876543' });
            const switchLogin = await auth.login({ username: user.username, password, terminalId: terminal.id }, 'test');
            const switchIdentity = await auth.authenticate(`Bearer ${switchLogin.token}`);
            await expect(auth.switchTerminal(switchIdentity, randomUUID())).rejects.toThrow('Terminal unavailable');
            const switched = await auth.switchTerminal(switchIdentity, targetTerminal.id);
            expect(await auth.authenticate(`Bearer ${switched.token}`)).toMatchObject({
              userId: user.id, businessId, branchId: newBranch.id, terminalId: targetTerminal.id,
            });
            expect(switched.expiresAt).toEqual(switchLogin.expiresAt);
            await expect(auth.authenticate(`Bearer ${switchLogin.token}`)).rejects.toThrow('inactive session');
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
            const customerRecords = new RetailContacts(transactionalDb);
            expect(await customerRecords.list(identity, { search: customer.code }, true)).toMatchObject([
              { id: customer.id, creditEnabled: true },
            ]);
            const [creditHistory] = await customerRecords.history(identity, customer.id, {});
            expect(creditHistory.id).toBe(creditSale.id);
            expect(Number(creditHistory.outstanding)).toBe(380);
            const saleReads = new RetailReadModels(transactionalDb);
            const [unsettledSale] = await saleReads.sales(identity, {}, creditSale.id);
            expect(Number(unsettledSale.outstanding)).toBe(380);
            const creditQuote = await checkout.quote(identity, {
              customerId: customer.id,
              warehouseId: warehouse.id,
              items: [{ productUnitId: productUnit.id, quantity: '1', expectedPrice: '300' }],
            });
            expect(creditQuote.customer?.availableCredit?.toFixed()).toBe('620');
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
            const [settledHistory] = await customerRecords.history(identity, customer.id, {});
            expect(Number(settledHistory.outstanding)).toBe(0);
            const [settledSale] = await saleReads.sales(identity, {}, creditSale.id);
            expect(Number(settledSale.outstanding)).toBe(0);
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
            await customerRecords.customer(identity, { code: customer.code, name: customer.name, creditEnabled: true, creditLimit: '0' }, customer.id);
            const unlimitedQuote = await checkout.quote(identity, {
              customerId: customer.id, warehouseId: warehouse.id,
              items: [{ productUnitId: productUnit.id, quantity: '1', expectedPrice: '300' }],
            });
            expect(unlimitedQuote.customer?.availableCredit).toBeNull();
            const fullyOnCredit = await checkout.checkout(identity, randomUUID(), {
              warehouseId: warehouse.id,
              customerId: customer.id,
              cashSessionId: nextSession.id,
              credit: true,
              items: [{ productUnitId: productUnit.id, quantity: '1', expectedPrice: '300' }],
              payments: [],
            });
            expect(fullyOnCredit.salePayment_saleId_list).toHaveLength(0);
            expect(fullyOnCredit.dueDate).toBeNull();
            const openCredit = (await customerRecords.history(identity, customer.id, {}))
              .find(row => row.id === fullyOnCredit.id);
            expect(Number(openCredit?.outstanding)).toBe(300);
            await returnsService.post(identity, randomUUID(), {
              saleId: fullyOnCredit.id,
              reason: 'Cancel full credit fixture',
              method: 'CUSTOMER_CREDIT',
              items: [{ saleItemId: fullyOnCredit.saleItem_saleId_list[0].id, quantity: '1', disposition: 'RESTOCK' }],
            }, true);
            const batchSales = [] as string[];
            for (let index = 0; index < 2; index++) {
              const batchSale = await checkout.checkout(identity, randomUUID(), {
                warehouseId: warehouse.id,
                customerId: customer.id,
                cashSessionId: nextSession.id,
                credit: true,
                items: [{ productUnitId: productUnit.id, quantity: '1', expectedPrice: '300' }],
                payments: [],
              });
              batchSales.push(batchSale.id);
            }
            const payments = new RetailPayments(posting);
            const batchKey = randomUUID();
            const batchInput = {
              method: 'BANK_TRANSFER',
              accountId: bank.id,
              allocations: batchSales.map(saleId => ({ saleId, amount: '300' })),
            };
            const batch = await payments.customerBatchPayment(identity, batchKey, batchInput);
            expect(batch.total.toFixed()).toBe('600');
            expect(batch.paymentLine_paymentId_list).toHaveLength(1);
            expect((await payments.customerBatchPayment(identity, batchKey, batchInput)).id).toBe(batch.id);
            const batchHistory = await customerRecords.history(identity, customer.id, {});
            expect(batchHistory.filter(row => batchSales.includes(row.id)).map(row => Number(row.outstanding))).toEqual([0, 0]);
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
            const interimKey = randomUUID();
            const interim = await cash.close(identity, interimKey, nextSession.id, { counted: '0' }, false);
            expect(interim.countType).toBe('INTERIM');
            expect((await cash.close(identity, interimKey, nextSession.id, { counted: '0' }, false)).id).toBe(interim.id);
            const deposit = await expenses.transfer(identity, randomUUID(), {
              sourceId: bank.id,
              destinationId: register.accountId,
              cashSessionId: nextSession.id,
              amount: '10',
            });
            const cashDashboard = await cash.dashboard(identity);
            expect(cashDashboard.sessions.find(row => row.id === nextSession.id)).toEqual(
              expect.objectContaining({ closedAt: null, cashCount_sessionId_list: expect.arrayContaining([
                expect.objectContaining({ id: interim.id }),
              ]) }),
            );
            const transferEntries = cashDashboard.entries.filter(row => row.document.id === deposit.documentId);
            expect(transferEntries.map(row => row.amountDelta.toFixed()).sort()).toEqual(['-10', '10']);
            expect(transferEntries.find(row => row.amountDelta.gt(0))?.sessionId).toBe(nextSession.id);
            const drawerExpense = await expenses.expense(identity, randomUUID(), {
              categoryId: category.id,
              accountId: register.accountId,
              cashSessionId: nextSession.id,
              amount: '1',
              description: 'QA drawer expense',
            });
            expect((await cash.dashboard(identity)).entries).toEqual(
              expect.arrayContaining([expect.objectContaining({
                sessionId: nextSession.id,
                document: expect.objectContaining({ id: drawerExpense.documentId }),
              })]),
            );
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
            expect(report.accountBalances).toEqual(expect.arrayContaining([
              expect.objectContaining({ code: '1110', accountType: 'ASSET' }),
            ]));
            const dayEnd = new RetailDayEnd(transactionalDb);
            const preview = await dayEnd.summary(identity, date);
            expect(preview.finalizedAt).toBeNull();
            expect(preview.report).toMatchObject({
              date,
              expenses: '51',
              counters: expect.arrayContaining([
                expect.objectContaining({ id: nextSession.id, stillOpen: true, counted: null }),
              ]),
            });
            await expect(dayEnd.summary(identity, date, true)).rejects.toThrow('Close all register sessions');
            await cash.close(identity, randomUUID(), nextSession.id, { counted: '0', reason: 'QA day-end' });
            const finalized = await dayEnd.summary(identity, date, true);
            expect(finalized.finalizedAt).toBeInstanceOf(Date);
            expect(finalized.report).toMatchObject({
              counters: expect.arrayContaining([
                expect.objectContaining({ id: nextSession.id, stillOpen: false, counted: '0' }),
              ]),
            });
            expect(await dayEnd.summary(identity, date, true)).toEqual(finalized);
            const incomeTaxAccount = await tx.ledgerAccount.create({
              data: { businessId, code: randomUUID(), name: 'Income tax expense', accountType: 'EXPENSE' },
            });
            await posting.post(
              identity, 'settings.manage', 'QA_INCOME_TAX', randomUUID(), {},
              async (client, document) => {
                await postJournal(client, document, 'QA posted income tax', [
                  { accountId: incomeTaxAccount.id, debit: money(25) },
                  { accountId: bankLedger.id, credit: money(25) },
                ]);
              },
              async (_client, document) => document.id,
            );
            const reports = new RetailReportDetails(transactionalDb);
            const sections = ['sales', 'inventory', 'purchases', 'customers', 'suppliers', 'financial', 'audit'] as const;
            for (const section of sections) {
              const detail = await reports.read(identity, { section, period: 'custom', from: date, to: date });
              expect(detail.range).toEqual({ from: date, to: date });
              expect(Object.keys(detail.tables).length).toBeGreaterThan(0);
              if (section === 'financial') {
                const previous = new Date(new Date(date).getTime() - 86_400_000).toISOString().slice(0, 10);
                expect(detail.priorRange).toEqual({ from: previous, to: previous });
                const lines = new Map(detail.tables.profitLoss.map(row => [row.metric, row]));
                expect(lines.get('Income Tax Expense')).toMatchObject({ current: '-25', previous: '0' });
                const preTax = money(String(lines.get('Profit Before Income Tax')?.current));
                expect(lines.get('Net Profit / (Loss)')?.current).toBe(preTax.minus(25).toFixed());
                expect(detail.tables.profitLoss.some(row => row.metric === 'Income tax expense')).toBe(false);
              }
              if (section === 'audit') {
                expect(detail.tables.audit).toEqual(expect.arrayContaining([
                  expect.objectContaining({ action: 'Stock adjustment' }),
                  expect.objectContaining({ action: 'Day end finalized' }),
                  expect.objectContaining({ action: 'Manual discount' }),
                  expect.objectContaining({ action: 'Customer credit changed' }),
                ]));
                expect(detail.tables.audit.every(row => row.action !== 'Supplier payment recorded')).toBe(true);
                const discountAudit = detail.tables.audit.find(row => row.action === 'Manual discount');
                expect(discountAudit?.metadata).toEqual(expect.any(String));
                expect(JSON.parse(String(discountAudit?.metadata))).toMatchObject({ amount: expect.any(String) });
              }
            }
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
