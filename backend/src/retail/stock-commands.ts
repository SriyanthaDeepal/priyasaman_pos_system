import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Headers,
  Injectable,
  NotFoundException,
  Post,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { moveInventory } from './inventory.js';
import { money, postJournal, RetailPosting } from './posting.js';

class TransferDto {
  @IsUUID() sourceId: string;
  @IsUUID() destinationId: string;
  @IsUUID() variantId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) quantity: string;
  @IsOptional() @IsString() @Length(1, 300) remarks?: string;
}

class CountDto {
  @IsUUID() warehouseId: string;
  @IsUUID() variantId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) expected: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) counted: string;
}

@Injectable()
export class RetailStockCommands {
  constructor(private readonly posting: RetailPosting) {}

  transfer(identity: RetailIdentity, key: string, input: TransferDto) {
    const { businessId } = identity;
    const { sourceId, destinationId, variantId, remarks } = input;
    const quantity = new Prisma.Decimal(input.quantity);
    if (sourceId === destinationId || quantity.lte(0))
      throw new BadRequestException('Invalid stock transfer');
    return this.posting.post(
      identity,
      'inventory.manage',
      'STOCK_TRANSFER',
      key,
      {
        sourceId,
        destinationId,
        variantId,
        quantity: input.quantity,
        remarks: remarks ?? null,
      },
      async (tx, document) => {
        const outgoing = await moveInventory(
          tx,
          document,
          sourceId,
          variantId,
          quantity.negated(),
          'TRANSFER_OUT',
        );
        for (const allocation of outgoing.allocations) {
          await moveInventory(
            tx,
            document,
            destinationId,
            variantId,
            allocation.quantity.negated(),
            'TRANSFER_IN',
            outgoing.unitCost,
            allocation.batchId,
          );
        }
        const transfer = await tx.stockTransfer.create({
          data: {
            businessId,
            documentId: document.id,
            sourceId,
            destinationId,
          },
        });
        await tx.stockTransferItem.create({
          data: {
            businessId,
            transferId: transfer.id,
            variantId,
            requested: quantity,
            dispatched: quantity,
            received: quantity,
            remarks,
          },
        });
      },
      (tx, document) =>
        tx.stockTransfer.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { stockTransferItem_transferId_list: true, document: true },
        }),
    );
  }

  count(identity: RetailIdentity, key: string, input: CountDto) {
    const { businessId, branchId } = identity;
    const { warehouseId, variantId } = input;
    const expected = new Prisma.Decimal(input.expected);
    const counted = new Prisma.Decimal(input.counted);
    const delta = counted.minus(expected);
    return this.posting.post(
      identity,
      'inventory.manage',
      'STOCK_COUNT',
      key,
      {
        warehouseId,
        variantId,
        expected: input.expected,
        counted: input.counted,
      },
      async (tx, document) => {
        const balance = await tx.stockBalance.findFirst({
          where: {
            businessId,
            warehouseId,
            warehouse: { branchId },
            variantId,
          },
        });
        if (!balance) throw new NotFoundException('Stock balance unavailable');
        if (!balance.quantity.eq(expected))
          throw new ConflictException('Stock changed since the count began');
        const count = await tx.stockCount.create({
          data: { businessId, warehouseId, documentId: document.id },
        });
        await tx.stockCountItem.create({
          data: { businessId, countId: count.id, variantId, expected, counted },
        });
        if (delta.isZero()) return;
        const movement = await moveInventory(
          tx,
          document,
          warehouseId,
          variantId,
          delta,
          'STOCK_COUNT',
          balance.averageCost,
        );
        const value = money(movement.totalCost);
        if (value.isZero()) return;
        const inventory = await tx.ledgerAccount.findUniqueOrThrow({
          where: { businessId_code: { businessId, code: '1300' } },
        });
        const variance = await tx.ledgerAccount.findUniqueOrThrow({
          where: {
            businessId_code: {
              businessId,
              code: delta.gt(0) ? '7100' : '5100',
            },
          },
        });
        await postJournal(tx, document, 'Stock count variance', [
          {
            accountId: inventory.id,
            [delta.gt(0) ? 'debit' : 'credit']: value,
          },
          { accountId: variance.id, [delta.gt(0) ? 'credit' : 'debit']: value },
        ]);
      },
      (tx, document) =>
        tx.stockCount.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { stockCountItem_countId_list: true, document: true },
        }),
    );
  }
}

@Controller('api/v1/inventory')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailStockCommandsController {
  constructor(private readonly stock: RetailStockCommands) {}

  @Post('transfers')
  transfer(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: TransferDto,
  ) {
    return this.stock.transfer(identity, key, input);
  }

  @Post('counts')
  count(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: CountDto,
  ) {
    return this.stock.count(identity, key, input);
  }
}
