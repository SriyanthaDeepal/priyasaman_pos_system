import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Query,
  Headers,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { moveInventory } from './inventory.js';
import { ListQuery, setRetailPrice } from './catalog.js';
import { setReceiptWholesalePrice } from './product-pricing-config.js';
import { money, postJournal, RetailPosting } from './posting.js';

const quantityPattern = /^\d{1,13}(\.\d{1,6})?$/;
class OrderItem {
  @IsUUID() productUnitId: string;
  @Matches(quantityPattern) quantity: string;
}

class OrderDto {
  @IsUUID() supplierId: string;
  @IsUUID() warehouseId: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) expectedDate?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderItem)
  items: OrderItem[];
}

class ReceiptItem {
  @IsUUID() orderItemId: string;
  @Matches(quantityPattern) quantity: string;
  @Matches(quantityPattern) rejectedQuantity: string;
  @Matches(quantityPattern) unitCost: string;
  @IsOptional() @IsUUID() priceListId?: string;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) sellingPrice?: string;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) wholesalePrice?: string;
  @IsOptional() @IsString() @Length(1, 80) batchNumber?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expiryDate?: string;
}

class ReceiptDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ReceiptItem)
  items: ReceiptItem[];
}

@Injectable()
export class RetailPurchases {
  constructor(
    private readonly db: DatabaseService,
    private readonly posting: RetailPosting,
  ) {}

  list(identity: RetailIdentity, query: ListQuery = {}) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'purchases.manage');
      const orders = await tx.purchaseOrder.findMany({
        where: { businessId, id: query.after ? { lt: query.after } : undefined, document: { branchId, status: 'POSTED' } },
        include: {
          document: true,
          supplier: { select: { name: true, paymentTerms: true } },
          purchaseOrderItem_orderId_list: {
            include: {
              variant: { select: { sku: true, displayName: true, product: { select: { name: true } } } },
              productUnit: { select: { unit: { select: { code: true, name: true } } } },
              receiptItem_orderItemId_list: {
                where: { receipt: { document: { status: 'POSTED' } } },
                include: {
                  purchaseReturnItem_receiptItemId_list: { where: { return: { document: { status: 'POSTED' } } }, select: { quantity: true, amount: true } },
                  receiptMatch_receiptItemId_list: {
                    include: { invoiceItem: { include: { invoice: { include: {
                      supplierAllocation_invoiceId_list: { include: { paymentLine: { include: { cheque_paymentLineId_list: true } } } },
                      supplierInvoiceItem_invoiceId_list: { select: { receiptMatch_invoiceItemId_list: { select: {
                        receiptItem: { select: { id: true, purchaseReturnItem_receiptItemId_list: { select: { amount: true } } } },
                      } } } },
                    } } } } },
                  },
                },
              },
            },
          },
        },
        orderBy: { id: 'desc' },
        take: 50,
      });
      // Returned cheque allocations are released from the payable balance. Reattach
      // their audit-backed history to the read model only, never to active allocations.
      const invoices = orders.flatMap(order => order.purchaseOrderItem_orderId_list.flatMap(item =>
        item.receiptItem_orderItemId_list.flatMap(receipt => receipt.receiptMatch_receiptItemId_list.map(match => match.invoiceItem.invoice))));
      const invoiceIds = [...new Set(invoices.map(invoice => invoice.id))];
      if (!invoiceIds.length) return orders;
      const logs = await tx.auditLog.findMany({
        where: { businessId, action: 'cheque.allocation.released', document: { businessId, branchId, status: 'POSTED' },
          OR: invoiceIds.map(invoiceId => ({ details: { path: ['invoiceId'], equals: invoiceId } })) },
        select: { details: true },
      });
      const released = logs.flatMap(log => {
        const details = log.details;
        if (!details || typeof details !== 'object' || Array.isArray(details)) return [];
        const { chequeId, allocationId, invoiceId, amount } = details;
        return typeof chequeId === 'string' && typeof allocationId === 'string' && typeof invoiceId === 'string' && typeof amount === 'string'
          ? [{ chequeId, allocationId, invoiceId, amount }] : [];
      });
      const returned = await tx.cheque.findMany({
        where: { businessId, id: { in: released.map(row => row.chequeId) }, status: 'RETURNED',
          paymentLine: { payment: { direction: 'OUT', document: { businessId, branchId, status: 'POSTED' } } } },
        include: { paymentLine: { select: { method: true, status: true, accountId: true } } },
      });
      const byId = new Map(returned.map(cheque => [cheque.id, cheque]));
      for (const invoice of invoices) {
        const history = released.filter(row => row.invoiceId === invoice.id).flatMap(row => {
          const cheque = byId.get(row.chequeId);
          if (!cheque) return [];
          const { paymentLine, ...details } = cheque;
          return [{ id: row.allocationId, amount: row.amount, paymentLine: { ...paymentLine, cheque_paymentLineId_list: [details] } }];
        });
        Object.assign(invoice, { returnedChequeAllocations: [...new Map(history.map(row => [row.id, row])).values()] });
      }
      return orders;
    });
  }

  paymentAccounts(identity: RetailIdentity) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async tx => {
      await requireTenantPermission(tx, identity, 'purchases.manage');
      const { currency } = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { currency: true } });
      const rows = await tx.financialAccount.findMany({
        where: { businessId, currency, active: true, OR: [{ branchId }, { branchId: null }], ledgerAccount: { active: true, code: { in: ['1120', '1130'] } } },
        select: { id: true, name: true, ledgerAccount: { select: { code: true } } }, orderBy: { name: 'asc' },
      });
      return rows.map(row => ({ id: row.id, name: row.name, type: row.ledgerAccount.code === '1120' ? 'cash' : 'bank' }));
    });
  }

  create(identity: RetailIdentity, key: string, input: OrderDto) {
    const { businessId, branchId } = identity;
    const { supplierId, warehouseId } = input;
    if (new Set(input.items.map(item => item.productUnitId)).size !== input.items.length)
      throw new BadRequestException('Duplicate purchase order item');
    return this.posting.post(
      identity,
      'purchases.manage',
      'PURCHASE_ORDER',
      key,
      {
        supplierId,
        warehouseId,
        ...(input.expectedDate ? { expectedDate: input.expectedDate } : {}),
        items: input.items.map(({ productUnitId, quantity }) => ({
          productUnitId,
          quantity,
        })),
      },
      async (tx, document) => {
        const warehouse = await tx.warehouse.findFirst({
          where: { id: warehouseId, businessId, branchId },
        });
        const supplier = await tx.supplier.findFirst({
          where: { id: supplierId, businessId, active: true },
        });
        if (!warehouse || !supplier)
          throw new NotFoundException('Warehouse or supplier unavailable');
        const order = await tx.purchaseOrder.create({
          data: {
            businessId,
            supplierId,
            warehouseId,
            documentId: document.id,
            expectedDate: input.expectedDate ? new Date(input.expectedDate) : undefined,
          },
        });
        for (const item of input.items) {
          const quantity = new Prisma.Decimal(item.quantity);
          if (quantity.lte(0))
            throw new BadRequestException(
              'Requested quantity must be positive',
            );
          const unit = await tx.productUnit.findFirst({
            where: {
              id: item.productUnitId,
              businessId,
              variant: { active: true, product: { active: true } },
            },
          });
          if (!unit) throw new NotFoundException('Product unit unavailable');
          await tx.purchaseOrderItem.create({
            data: {
              businessId,
              orderId: order.id,
              variantId: unit.variantId,
              productUnitId: unit.id,
              quantity,
              conversion: unit.conversion,
            },
          });
        }
      },
      (tx, document) =>
        tx.purchaseOrder.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { document: true, purchaseOrderItem_orderId_list: true },
        }),
    );
  }

  receive(
    identity: RetailIdentity,
    key: string,
    orderId: string,
    input: ReceiptDto,
  ) {
    const { businessId, branchId } = identity;
    if (
      new Set(input.items.map((item) => item.orderItemId)).size !==
      input.items.length
    ) {
      throw new BadRequestException('Duplicate order line');
    }
    return this.posting.post(
      identity,
      'purchases.manage',
      'GOODS_RECEIPT',
      key,
      {
        orderId,
        items: input.items.map(
          ({
            orderItemId,
            quantity,
            rejectedQuantity,
            unitCost,
            sellingPrice,
            wholesalePrice,
            priceListId,
            batchNumber,
            expiryDate,
          }) => ({
            orderItemId,
            quantity,
            rejectedQuantity,
            unitCost,
            sellingPrice: sellingPrice ?? null,
            ...(wholesalePrice != null ? { wholesalePrice } : {}),
            priceListId: priceListId ?? null,
            batchNumber: batchNumber ?? null,
            expiryDate: expiryDate ?? null,
          }),
        ),
      },
      async (tx, document) => {
        const order = await tx.purchaseOrder.findFirst({
          where: {
            id: orderId,
            businessId,
            document: { branchId, status: 'POSTED' },
          },
          include: {
            purchaseOrderItem_orderId_list: {
              include: { receiptItem_orderItemId_list: true },
            },
          },
        });
        if (!order) throw new NotFoundException('Purchase order unavailable');
        const receipt = await tx.goodsReceipt.create({
          data: {
            businessId,
            orderId,
            documentId: document.id,
            warehouseId: order.warehouseId,
            supplierId: order.supplierId,
          },
        });
        let total = money(0);
        const wholesaleUpdates = new Map<string, number>();
        for (const item of [...input.items].sort((a, b) =>
          a.orderItemId.localeCompare(b.orderItemId),
        )) {
          const line = order.purchaseOrderItem_orderId_list.find(
            (row) => row.id === item.orderItemId,
          );
          if (!line)
            throw new NotFoundException('Purchase order line unavailable');
          const quantity = new Prisma.Decimal(item.quantity);
          const rejectedQuantity = new Prisma.Decimal(item.rejectedQuantity);
          const accepted = quantity.minus(rejectedQuantity);
          const prior = line.receiptItem_orderItemId_list.reduce(
            (sum, row) => sum.plus(row.quantity).minus(row.rejectedQuantity),
            money(0),
          );
          if (
            quantity.lte(0) ||
            accepted.lt(0) ||
            quantity.gt(line.quantity.minus(prior))
          ) {
            throw new ConflictException(
              'Receipt exceeds the outstanding order quantity',
            );
          }
          const unitCost = new Prisma.Decimal(item.unitCost);
          const expiryDate = item.expiryDate ? new Date(item.expiryDate) : null;
          if (
            (expiryDate && !item.batchNumber) ||
            (accepted.gt(0) && expiryDate && expiryDate < document.businessDate)
          ) {
            throw new BadRequestException(
              'Accept stock only in a valid unexpired batch',
            );
          }
          let batchId: string | undefined;
          if (item.batchNumber && accepted.gt(0)) {
            const batch = await tx.stockBatch.findFirst({
              where: {
                businessId,
                variantId: line.variantId,
                batchNumber: item.batchNumber,
              },
            });
            if (
              batch &&
              batch.expiryDate?.getTime() !== expiryDate?.getTime()
            ) {
              throw new ConflictException(
                'Batch already exists with another expiry date',
              );
            }
            batchId = (
              batch ??
              (await tx.stockBatch.create({
                data: {
                  businessId,
                  variantId: line.variantId,
                  batchNumber: item.batchNumber,
                  expiryDate,
                },
              }))
            ).id;
          }
          if (item.sellingPrice != null || item.priceListId != null) {
            if (
              accepted.lte(0) ||
              item.sellingPrice == null ||
              !item.priceListId
            ) {
              throw new BadRequestException(
                'Selling price changes require an accepted item and price list',
              );
            }
            await requireTenantPermission(tx, identity, 'products.manage');
            await setRetailPrice(
              tx,
              businessId,
              line.productUnitId,
              item.priceListId,
              item.sellingPrice,
            );
          }
          if (item.wholesalePrice != null) {
            const price = Number(item.wholesalePrice);
            if (accepted.lte(0) || !line.conversion.eq(1)) {
              throw new BadRequestException('Wholesale price changes require accepted stock in the base unit');
            }
            if (wholesaleUpdates.has(line.variantId) && wholesaleUpdates.get(line.variantId) !== price) {
              throw new BadRequestException('Conflicting wholesale prices for the same product variant');
            }
            if (!wholesaleUpdates.has(line.variantId)) {
              await setReceiptWholesalePrice(tx, identity, line.variantId, price);
              wholesaleUpdates.set(line.variantId, price);
            }
          }
          await tx.receiptItem.create({
            data: {
              businessId,
              receiptId: receipt.id,
              orderItemId: line.id,
              variantId: line.variantId,
              quantity,
              rejectedQuantity,
              conversion: line.conversion,
              unitCost,
              sellingPrice: item.sellingPrice,
              batchId,
            },
          });
          if (accepted.gt(0)) {
            const baseCost = unitCost
              .div(line.conversion)
              .toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP);
            const movement = await moveInventory(
              tx,
              document,
              order.warehouseId,
              line.variantId,
              accepted.times(line.conversion),
              'GOODS_RECEIPT',
              baseCost,
              batchId,
            );
            total = total.plus(movement.totalCost);
          }
        }
        if (total.gt(0)) {
          const accounts = await tx.ledgerAccount.findMany({
            where: { businessId, code: { in: ['1300', '2110'] } },
          });
          const inventory = accounts.find((row) => row.code === '1300');
          const clearing = accounts.find((row) => row.code === '2110');
          if (!inventory || !clearing)
            throw new ConflictException(
              'Purchasing ledger accounts are missing',
            );
          await postJournal(tx, document, 'Goods receipt', [
            { accountId: inventory.id, debit: total },
            {
              accountId: clearing.id,
              credit: total,
              supplierId: order.supplierId,
            },
          ]);
        }
      },
      (tx, document) =>
        tx.goodsReceipt.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { document: true, receiptItem_receiptId_list: true },
        }),
    );
  }
}

@Controller('api/v1/purchases/orders')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailPurchasesController {
  constructor(private readonly purchases: RetailPurchases) {}

  @Get()
  list(@Identity() identity: RetailIdentity, @Query() query: ListQuery) {
    return this.purchases.list(identity, query);
  }

  @Post()
  order(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: OrderDto,
  ) {
    return this.purchases.create(identity, key, body);
  }

  @Get('payment-accounts')
  paymentAccounts(@Identity() identity: RetailIdentity) {
    return this.purchases.paymentAccounts(identity);
  }

  @Post(':id/receipts')
  receive(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReceiptDto,
  ) {
    return this.purchases.receive(identity, key, id, body);
  }
}
