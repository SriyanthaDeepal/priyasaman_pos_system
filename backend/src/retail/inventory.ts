import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  Injectable,
  NotFoundException,
  Patch,
  Post,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { Prisma, type BusinessDocument } from '../generated/prisma/client.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { DatabaseService } from '../database/database.service.js';
import { changeStock } from '../database/stock-operations.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import {
  money,
  postJournal,
  RetailPosting,
  weightedAverage,
} from './posting.js';

export async function moveInventory(
  tx: Prisma.TransactionClient,
  document: BusinessDocument,
  warehouseId: string,
  variantId: string,
  quantity: Prisma.Decimal,
  movementType: string,
  incomingCost?: Prisma.Decimal,
  batchId?: string,
) {
  const { businessId, branchId } = document;
  const warehouse = await tx.warehouse.findFirst({
    where: { id: warehouseId, businessId, branchId },
  });
  const variant = await tx.variant.findFirst({
    where: { id: variantId, businessId },
  });
  if (!warehouse || !variant)
    throw new NotFoundException('Warehouse or variant unavailable');
  if (
    !quantity.isFinite() ||
    quantity.isZero() ||
    quantity.decimalPlaces() > 6 ||
    quantity.abs().gte('10000000000000')
  )
    throw new BadRequestException('Invalid movement quantity');
  const where = { warehouseId_variantId: { warehouseId, variantId } };
  const current = await tx.stockBalance.findUnique({ where });
  const key = { businessId, warehouseId, variantId };
  if (
    batchId &&
    !(await tx.stockBatch.findFirst({
      where: { id: batchId, businessId, variantId },
    }))
  ) {
    throw new NotFoundException('Stock batch unavailable');
  }
  let unitCost: Prisma.Decimal;
  const allocations: { batchId?: string; quantity: Prisma.Decimal }[] = [];
  if (quantity.lt(0)) {
    if (
      !current ||
      !(await changeStock(tx, key, quantity.abs().toFixed(), 'deduct'))
    ) {
      throw new ConflictException('Insufficient available stock');
    }
    unitCost = current.averageCost;
    const groups = await tx.stockMovement.groupBy({
      by: ['batchId'],
      where: { ...key, batchId: { not: null } },
      _sum: { quantityDelta: true },
    });
    const byBatch = new Map(
      groups.map((group) => [
        group.batchId,
        group._sum.quantityDelta ?? new Prisma.Decimal(0),
      ]),
    );
    const batches = groups.length
      ? await tx.stockBatch.findMany({
          where: {
            businessId,
            variantId,
            id: {
              in: groups.flatMap((group) =>
                group.batchId ? [group.batchId] : [],
              ),
            },
          },
          orderBy: [
            { expiryDate: { sort: 'asc', nulls: 'last' } },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
        })
      : [];
    const tracked = [...byBatch.values()].reduce(
      (sum, amount) => sum.plus(amount),
      new Prisma.Decimal(0),
    );
    const untracked = current.quantity.minus(tracked);
    if (
      untracked.lt(0) ||
      [...byBatch.values()].some((amount) => amount.lt(0))
    ) {
      throw new ConflictException('Batch balances require reconciliation');
    }
    let remaining = quantity.abs();
    const sale = movementType === 'SALE' || movementType === 'EXCHANGE_SALE';
    for (const batch of batches) {
      if (
        (batchId && batch.id !== batchId) ||
        (sale && batch.expiryDate && batch.expiryDate < document.businessDate)
      )
        continue;
      const allocated = Prisma.Decimal.min(
        remaining,
        byBatch.get(batch.id) ?? 0,
      );
      if (allocated.gt(0))
        allocations.push({ batchId: batch.id, quantity: allocated.negated() });
      remaining = remaining.minus(allocated);
      if (remaining.isZero()) break;
    }
    if (remaining.gt(0)) {
      if (batchId || remaining.gt(untracked))
        throw new ConflictException(
          'Insufficient available stock in eligible batches',
        );
      allocations.push({ quantity: remaining.negated() });
    }
  } else {
    if (
      !incomingCost?.isFinite() ||
      incomingCost.lt(0) ||
      incomingCost.decimalPlaces() > 6 ||
      incomingCost.gte('10000000000000')
    )
      throw new BadRequestException('Invalid incoming unit cost');
    unitCost = incomingCost;
    allocations.push({ batchId, quantity });
    if (current) {
      const averageCost = weightedAverage(
        current.quantity,
        current.averageCost,
        quantity,
        unitCost,
      );
      await tx.stockBalance.update({
        where,
        data: { quantity: { increment: quantity }, averageCost },
      });
    } else {
      await tx.stockBalance.create({
        data: { ...key, quantity, averageCost: unitCost, reserved: 0 },
      });
    }
  }
  let cumulative = new Prisma.Decimal(0);
  let totalCost = money(0);
  for (const allocation of allocations) {
    cumulative = cumulative.plus(allocation.quantity.abs());
    const value = money(unitCost.times(cumulative));
    await tx.stockMovement.create({
      data: {
        ...key,
        documentId: document.id,
        quantityDelta: allocation.quantity,
        batchId: allocation.batchId,
        unitCost,
        totalCost: value.minus(totalCost),
        movementType,
      },
    });
    totalCost = value;
  }
  return { unitCost, totalCost, allocations, quantityBefore: current?.quantity ?? new Prisma.Decimal(0) };
}

class StockQuery {
  @IsUUID() warehouseId: string;
  @IsOptional() @IsUUID() after?: string;
}

class MovementQuery extends StockQuery {
  @IsOptional() @IsUUID() variantId?: string;
}

class AdjustmentDto {
  @IsUUID() warehouseId: string;
  @IsUUID() variantId: string;
  @Matches(/^-?\d{1,13}(\.\d{1,6})?$/) quantity: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) unitCost: string;
  @IsString() @Length(1, 300) reason: string;
  @IsOptional() @IsUUID() batchId?: string;
}

class StockLevelsDto {
  @IsUUID() warehouseId: string;
  @IsUUID() variantId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) reorderLevel: string;
  @IsOptional() @Matches(/^\d{1,13}(\.\d{1,6})?$/) maxStock?: string;
}

@Injectable()
export class RetailInventory {
  constructor(
    private readonly db: DatabaseService,
    private readonly posting: RetailPosting,
  ) {}

  balances(identity: RetailIdentity, warehouseId: string, after?: string) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'inventory.manage');
      return tx.stockBalance.findMany({
        where: {
          businessId,
          warehouseId,
          warehouse: { businessId, branchId },
          id: after ? { gt: after } : undefined,
        },
        orderBy: { id: 'asc' },
        take: 100,
      });
    });
  }

  movements(identity: RetailIdentity, warehouseId: string, after?: string, variantId?: string) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'inventory.manage');
      return tx.stockMovement.findMany({
        where: {
          businessId,
          warehouseId,
          variantId,
          warehouse: { businessId, branchId },
          id: after ? { gt: after } : undefined,
          document: { status: 'POSTED' },
        },
        include: {
          document: {
            select: {
              id: true,
              number: true,
              businessDate: true,
              documentType: true,
            },
          },
        },
        orderBy: { id: 'asc' },
        take: 100,
      });
    });
  }

  levels(identity: RetailIdentity, input: StockLevelsDto) {
    const { businessId, branchId, userId } = identity;
    const { warehouseId, variantId, maxStock, reorderLevel } = input;
    if (maxStock != null && new Prisma.Decimal(maxStock).lt(reorderLevel)) {
      throw new BadRequestException(
        'Maximum stock must be at least the reorder level',
      );
    }
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'inventory.manage');
      const warehouse = await tx.warehouse.findFirst({
        where: { id: warehouseId, businessId, branchId },
      });
      const variant = await tx.variant.findFirst({
        where: { id: variantId, businessId },
      });
      if (!warehouse || !variant)
        throw new NotFoundException('Warehouse or variant unavailable');
      const data = { reorderLevel, maxStock: maxStock ?? null };
      const balance = await tx.stockBalance.upsert({
        where: { warehouseId_variantId: { warehouseId, variantId } },
        create: {
          ...data,
          businessId,
          warehouseId,
          variantId,
          quantity: 0,
          reserved: 0,
          averageCost: 0,
        },
        update: data,
      });
      await tx.auditLog.create({
        data: {
          businessId,
          userId,
          action: 'stock.levels',
          details: { warehouseId, variantId },
        },
      });
      return balance;
    });
  }

  adjust(identity: RetailIdentity, key: string, body: AdjustmentDto) {
    const quantity = new Prisma.Decimal(body.quantity);
    const cost = new Prisma.Decimal(body.unitCost);
    const { warehouseId, variantId, batchId } = body;
    const reason = body.reason.trim();
    if (!reason) throw new BadRequestException('Enter a stock adjustment reason');
    if (quantity.lt(0) && !cost.isZero()) {
      throw new BadRequestException('Deductions use the recorded average cost');
    }
    return this.posting.post(
      identity,
      'inventory.manage',
      'STOCK_ADJUSTMENT',
      key,
      {
        warehouseId,
        variantId,
        reason,
        quantity: quantity.toFixed(),
        unitCost: cost.toFixed(),
        batchId: batchId ?? null,
      },
      async (tx, document) => {
        const { businessId, id: documentId } = document;
        const movement = await moveInventory(
          tx,
          document,
          warehouseId,
          variantId,
          quantity,
          'ADJUSTMENT',
          cost,
          batchId,
        );
        const adjustment = await tx.stockAdjustment.create({
          data: { businessId, documentId, warehouseId, reason },
        });
        await tx.stockAdjustmentItem.create({
          data: {
            businessId,
            adjustmentId: adjustment.id,
            variantId,
            quantity,
          },
        });
        await tx.auditLog.create({
          data: {
            businessId, userId: identity.userId, documentId, action: 'inventory.adjustment',
            details: {
              warehouseId, variantId, reason,
              before: movement.quantityBefore.toFixed(),
              after: movement.quantityBefore.plus(quantity).toFixed(),
            },
          },
        });
        if (!movement.totalCost.isZero()) {
          const inventory = await tx.ledgerAccount.findUniqueOrThrow({
            where: { businessId_code: { businessId, code: '1300' } },
          });
          const difference = await tx.ledgerAccount.findUniqueOrThrow({
            where: {
              businessId_code: {
                businessId,
                code: quantity.gt(0) ? '7100' : '5100',
              },
            },
          });
          await postJournal(tx, document, 'Stock adjustment', [
            {
              accountId: inventory.id,
              [quantity.gt(0) ? 'debit' : 'credit']: movement.totalCost,
            },
            {
              accountId: difference.id,
              [quantity.gt(0) ? 'credit' : 'debit']: movement.totalCost,
            },
          ]);
        }
      },
      async (tx, document) => ({
        id: document.id,
        number: document.number,
        status: document.status,
        movements: await tx.stockMovement.findMany({
          where: { businessId: document.businessId, documentId: document.id },
        }),
      }),
    );
  }
}

@Controller('api/v1/inventory')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailInventoryController {
  constructor(private readonly inventory: RetailInventory) {}

  @Get('balances')
  balances(@Identity() identity: RetailIdentity, @Query() query: StockQuery) {
    return this.inventory.balances(identity, query.warehouseId, query.after);
  }

  @Get('movements')
  movements(@Identity() identity: RetailIdentity, @Query() query: MovementQuery) {
    return this.inventory.movements(identity, query.warehouseId, query.after, query.variantId);
  }

  @Patch('levels')
  levels(@Identity() identity: RetailIdentity, @Body() input: StockLevelsDto) {
    return this.inventory.levels(identity, input);
  }

  @Post('adjustments')
  adjust(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: AdjustmentDto,
  ) {
    return this.inventory.adjust(identity, key, body);
  }
}
