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

export async function findReturnSale(
  tx: Prisma.TransactionClient,
  { businessId, branchId }: { businessId: string; branchId: string },
  saleId: string,
) {
  const sale = await tx.sale.findFirst({
    where: {
      id: saleId,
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
  return sale;
}

export function returnPortion(
  sale: Awaited<ReturnType<typeof findReturnSale>>,
  input: ReturnLine,
) {
  const line = sale.saleItem_saleId_list.find((item) => item.id === input.saleItemId);
  if (!line) throw new NotFoundException('Original sale item unavailable');
  const quantity = new Prisma.Decimal(input.quantity);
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
  return { line, quantity, portion };
}

export async function recordReturn(
  tx: Prisma.TransactionClient,
  document: BusinessDocument,
  input: { saleId: string; reason: string; items: ReturnLine[] },
) {
  const { businessId } = document;
  const sale = await findReturnSale(tx, document, input.saleId);
  if (document.documentType === 'SALE_CANCEL') {
    const exchange = await tx.exchange.findFirst({
      where: { businessId, replacementSaleId: sale.id },
      select: { id: true },
    });
    if (exchange) {
      throw new ConflictException('An exchange invoice cannot be voided separately from the original return. Use Return / Refund for replacement items being returned.');
    }
  }
  if (
    document.documentType === 'SALE_CANCEL' &&
    (input.items.length !== sale.saleItem_saleId_list.length ||
      sale.saleItem_saleId_list.some((line) =>
        line.returnItem_saleItemId_list.length ||
        !input.items.some((item) => item.saleItemId === line.id && line.quantity.eq(item.quantity)),
      ))
  ) {
    throw new ConflictException('Cancellation requires the full original bill with no prior returns');
  }
  const items = [];
  let restoredCost = money(0);
  let tax = money(0);
  let total = money(0);
  for (const inputLine of [...input.items].sort((a, b) =>
    a.saleItemId.localeCompare(b.saleItemId),
  )) {
    const { line, quantity, portion } = returnPortion(sale, inputLine);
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
      const batches = sold.length || inputLine.batchId
        ? sold.filter(row => !inputLine.batchId || row.batchId === inputLine.batchId)
        : [{ batchId: null, _sum: { quantityDelta: baseQuantity.negated() } }];
      const prior = sold.length
        ? await tx.stockMovement.groupBy({
          by: ['batchId'],
          where: {
            ...movementScope,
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
        }) : [];
      const returnedByBatch = new Map(prior.map(row => [row.batchId, row._sum.quantityDelta]));
      const expired = new Set((await tx.stockBatch.findMany({
        where: {
          businessId,
          id: { in: batches.flatMap(row => row.batchId ? [row.batchId] : []) },
          expiryDate: { lt: document.businessDate },
        },
        select: { id: true },
      })).map(row => row.id));
      let remaining = baseQuantity;
      for (const batch of batches.sort((a, b) => (a.batchId ?? '').localeCompare(b.batchId ?? ''))) {
        if (batch.batchId && expired.has(batch.batchId)) continue;
        const available = (batch._sum.quantityDelta?.negated() ?? money(0))
          .minus(returnedByBatch.get(batch.batchId) ?? 0);
        const quantityToRestock = Prisma.Decimal.min(remaining, available);
        if (quantityToRestock.lte(0)) continue;
        const movement = await moveInventory(
          tx, document, sale.warehouseId, line.variantId, quantityToRestock,
          'SALE_RETURN', line.unitCost, batch.batchId ?? undefined,
        );
        restoredCost = restoredCost.plus(movement.totalCost);
        remaining = remaining.minus(quantityToRestock);
        if (remaining.isZero()) break;
      }
      if (remaining.gt(0)) {
        throw new ConflictException('Not enough unexpired quantity from the original sale to restock. Review the item condition.');
      }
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

  post(identity: RetailIdentity, key: string, input: ReturnDto, cancel = false) {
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
      cancel ? 'SALE_CANCEL' : 'SALES_RETURN',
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

  @Post('cancel')
  cancel(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: ReturnDto,
  ) {
    return this.returns.post(identity, key, body, true);
  }
}
