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
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Prisma, type BusinessDocument } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { moveInventory } from './inventory.js';
import {
  money,
  postJournal,
  RetailPosting,
  type PostingLine,
} from './posting.js';

export class ReturnLine {
  @IsUUID() saleItemId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) quantity: string;
  @IsIn(['RESTOCK', 'DAMAGED']) disposition: 'RESTOCK' | 'DAMAGED';
  @IsOptional() @IsUUID() batchId?: string;
}

class ReturnDto {
  @IsUUID() saleId: string;
  @IsString() @Length(1, 300) reason: string;
  @IsIn(['CASH', 'BANK_TRANSFER', 'DIGITAL', 'CUSTOMER_CREDIT'])
  method: 'CASH' | 'BANK_TRANSFER' | 'DIGITAL' | 'CUSTOMER_CREDIT';
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() cashSessionId?: string;
  @IsOptional() @IsString() @Length(1, 100) reference?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ReturnLine)
  items: ReturnLine[];
}

export async function recordReturn(
  tx: Prisma.TransactionClient,
  document: BusinessDocument,
  input: { saleId: string; reason: string; items: ReturnLine[] },
) {
  const { businessId, branchId } = document;
  const sale = await tx.sale.findFirst({
    where: {
      id: input.saleId,
      businessId,
      document: { branchId, status: 'POSTED' },
    },
    include: {
      saleItem_saleId_list: {
        include: { returnItem_saleItemId_list: true },
      },
    },
  });
  if (!sale) throw new NotFoundException('Original sale unavailable');
  const items = [];
  let restoredCost = money(0);
  let tax = money(0);
  let total = money(0);
  for (const inputLine of [...input.items].sort((a, b) =>
    a.saleItemId.localeCompare(b.saleItemId),
  )) {
    const line = sale.saleItem_saleId_list.find(
      (item) => item.id === inputLine.saleItemId,
    );
    if (!line) throw new NotFoundException('Original sale item unavailable');
    const quantity = new Prisma.Decimal(inputLine.quantity);
    const prior = line.returnItem_saleItemId_list.reduce(
      (sum, item) => sum.plus(item.quantity),
      money(0),
    );
    const after = prior.plus(quantity);
    if (quantity.lte(0) || after.gt(line.quantity))
      throw new ConflictException('Return exceeds original quantity');
    const portion = (value: Prisma.Decimal) =>
      money(value.times(after).div(line.quantity)).minus(
        money(value.times(prior).div(line.quantity)),
      );
    const refund = portion(line.total);
    total = total.plus(refund);
    tax = tax.plus(portion(line.tax));
    if (inputLine.disposition === 'RESTOCK') {
      const baseQuantity = quantity.times(line.conversion);
      const movementScope = {
        businessId,
        warehouseId: sale.warehouseId,
        variantId: line.variantId,
      };
      const sold = await tx.stockMovement.groupBy({
        by: ['batchId'],
        where: {
          ...movementScope,
          documentId: sale.documentId,
          movementType: { in: ['SALE', 'EXCHANGE_SALE'] },
        },
        _sum: { quantityDelta: true },
      });
      const batchId = inputLine.batchId ?? null;
      if (sold.length || batchId) {
        const prior = await tx.stockMovement.aggregate({
          where: {
            ...movementScope,
            batchId,
            movementType: 'SALE_RETURN',
            OR: [
              { documentId: document.id },
              {
                document: {
                  salesReturn_documentId_list: {
                    some: { businessId, saleId: sale.id },
                  },
                },
              },
            ],
          },
          _sum: { quantityDelta: true },
        });
        const soldQuantity =
          sold
            .find((row) => row.batchId === batchId)
            ?._sum.quantityDelta?.negated() ?? money(0);
        if (
          soldQuantity.minus(prior._sum.quantityDelta ?? 0).lt(baseQuantity)
        ) {
          throw new ConflictException(
            'Select an original batch with enough quantity to restock',
          );
        }
        if (
          batchId &&
          (await tx.stockBatch.findFirst({
            where: {
              id: batchId,
              businessId,
              expiryDate: { lt: document.businessDate },
            },
          }))
        )
          throw new ConflictException(
            'Expired stock cannot be restocked for sale',
          );
      }
      const movement = await moveInventory(
        tx,
        document,
        sale.warehouseId,
        line.variantId,
        baseQuantity,
        'SALE_RETURN',
        line.unitCost,
        inputLine.batchId ?? undefined,
      );
      restoredCost = restoredCost.plus(movement.totalCost);
    }
    items.push({
      businessId,
      saleItemId: line.id,
      quantity,
      refund,
      cost: portion(line.totalCost),
      disposition: inputLine.disposition,
    });
  }
  const result = await tx.salesReturn.create({
    data: {
      businessId,
      documentId: document.id,
      saleId: sale.id,
      warehouseId: sale.warehouseId,
      reason: input.reason,
      total,
      returnItem_returnId_list: { createMany: { data: items } },
    },
  });
  return { sale, result, total, tax, restoredCost };
}

@Injectable()
export class RetailReturns {
  constructor(private readonly posting: RetailPosting) {}

  post(identity: RetailIdentity, key: string, input: ReturnDto) {
    const { businessId, branchId, terminalId, userId } = identity;
    if (
      new Set(input.items.map((item) => item.saleItemId)).size !==
      input.items.length
    ) {
      throw new BadRequestException('Duplicate return item');
    }
    return this.posting.post(
      identity,
      'returns.manage',
      'SALES_RETURN',
      key,
      {
        saleId: input.saleId,
        reason: input.reason,
        method: input.method,
        accountId: input.accountId ?? null,
        cashSessionId: input.cashSessionId ?? null,
        reference: input.reference ?? null,
        items: input.items.map(
          ({ saleItemId, quantity, disposition, batchId }) => ({
            saleItemId,
            quantity,
            disposition,
            batchId: batchId ?? null,
          }),
        ),
      },
      async (tx, document) => {
        const { sale, result, total, tax, restoredCost } = await recordReturn(
          tx,
          document,
          input,
        );
        const journal: PostingLine[] = [];
        const addLine = async (
          code: string,
          side: 'debit' | 'credit',
          value: Prisma.Decimal,
          customerId?: string,
        ) => {
          if (value.isZero()) return;
          const account = await tx.ledgerAccount.findUniqueOrThrow({
            where: { businessId_code: { businessId, code } },
          });
          journal.push({ accountId: account.id, [side]: value, customerId });
        };
        await addLine('4110', 'debit', total.minus(tax));
        await addLine('2130', 'debit', tax);
        await addLine('1300', 'debit', restoredCost);
        await addLine('5000', 'credit', restoredCost);
        if (total.isZero()) {
          if (journal.length)
            await postJournal(tx, document, 'Retail return', journal);
          return;
        }
        const cash = input.method === 'CASH';
        const credit = input.method === 'CUSTOMER_CREDIT';
        const session =
          cash && input.cashSessionId
            ? await tx.cashSession.findFirst({
                where: {
                  id: input.cashSessionId,
                  businessId,
                  openedBy: userId,
                  status: 'OPEN',
                  register: { active: true, branchId, terminalId },
                },
                include: { register: true },
              })
            : null;
        const currency = (
          await tx.business.findUniqueOrThrow({ where: { id: businessId } })
        ).currency;
        const accountId = cash ? session?.register.accountId : input.accountId;
        const account =
          !credit && accountId
            ? await tx.financialAccount.findFirst({
                where: {
                  id: accountId,
                  businessId,
                  currency,
                  active: true,
                  OR: [{ branchId }, { branchId: null }],
                  ledgerAccount: {
                    active: true,
                    code: { in: cash ? ['1110'] : ['1130', '1140'] },
                  },
                },
              })
            : null;
        if (credit) {
          if (!sale.customerId || input.accountId || input.cashSessionId) {
            throw new BadRequestException(
              'Customer credit requires an original customer account',
            );
          }
          await addLine('1200', 'credit', total, sale.customerId);
        } else {
          if (
            !account ||
            (cash && input.accountId && input.accountId !== account.id)
          ) {
            throw new BadRequestException(
              'Refund account or cash session unavailable',
            );
          }
          const originalCredit = await tx.journalLine.count({
            where: {
              businessId,
              debit: { gt: 0 },
              entry: { documentId: sale.documentId, status: 'POSTED' },
              account: { code: '1200' },
            },
          });
          if (originalCredit)
            throw new ConflictException(
              'Use customer credit for a return against a credit sale',
            );
          journal.push({ accountId: account.ledgerAccountId, credit: total });
        }
        const payment = await tx.payment.create({
          data: {
            businessId,
            documentId: document.id,
            direction: 'OUT',
            currency,
            total,
            status: 'COMPLETED',
          },
        });
        await tx.paymentLine.create({
          data: {
            businessId,
            paymentId: payment.id,
            accountId: account?.id,
            amount: total,
            method: input.method,
            reference: input.reference,
            status: 'COMPLETED',
          },
        });
        await tx.refund.create({
          data: {
            businessId,
            returnId: result.id,
            paymentId: payment.id,
            amount: total,
          },
        });
        const lines = await postJournal(tx, document, 'Retail return', journal);
        const settlement = lines.at(-1);
        if (account && settlement)
          await tx.financialEntry.create({
            data: {
              businessId,
              documentId: document.id,
              accountId: account.id,
              journalLineId: settlement.id,
              amountDelta: total.negated(),
              sessionId: session?.id,
            },
          });
      },
      (tx, document) =>
        tx.salesReturn.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: {
            document: true,
            returnItem_returnId_list: true,
            refund_returnId_list: true,
          },
        }),
    );
  }
}

@Controller('api/v1/returns')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailReturnsController {
  constructor(private readonly returns: RetailReturns) {}

  @Post()
  create(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: ReturnDto,
  ) {
    return this.returns.post(identity, key, body);
  }
}
