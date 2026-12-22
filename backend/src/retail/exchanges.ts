import {
  BadRequestException,
  Body,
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
import { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { CartLine, priceRetailCart, saleDetails } from './checkout.js';
import { moveInventory } from './inventory.js';
import { assignedCardTerminal } from './card-terminals.js';
import { assignedMobilePayment } from './mobile-payments.js';
import {
  businessDate,
  money,
  postJournal,
  RetailPosting,
  type PostingLine,
} from './posting.js';
import { findReturnSale, recordReturn, ReturnLine, returnPortion } from './returns.js';

class ExchangeItemsDto {
  @IsUUID() saleId: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ReturnLine)
  items: ReturnLine[];
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CartLine)
  replacements: CartLine[];
}

class ExchangeDto extends ExchangeItemsDto {
  @IsString() @Length(1, 300) reason: string;
  @IsOptional()
  @IsIn(['CASH', 'BANK_TRANSFER', 'DIGITAL', 'CARD', 'CUSTOMER_CREDIT'])
  method?: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) settlementAmount: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() cashSessionId?: string;
  @IsOptional() @IsString() @Length(1, 100) reference?: string;
  @IsOptional() @Matches(/^\d{1,13}(\.\d{1,2})?$/) tendered?: string;
  @IsOptional() @IsUUID() cardTerminalId?: string;
  @IsOptional() @IsIn(['QR', 'TRANSFER']) mobilePaymentType?: 'QR' | 'TRANSFER';
  @IsOptional() @IsString() @Length(1, 500) notes?: string;
}

@Injectable()
export class RetailExchanges {
  constructor(private readonly posting: RetailPosting, private readonly db: DatabaseService) {}

  quote(identity: RetailIdentity, input: ExchangeItemsDto) {
    this.validateReturnItems(input.items);
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'returns.manage');
      const sale = await findReturnSale(tx, identity, input.saleId);
      const { businessId } = identity;
      const business = await tx.business.findUniqueOrThrow({ where: { id: businessId } });
      const settings = await tx.businessSetting.findUnique({ where: { businessId } });
      const now = new Date();
      const { totals } = await priceRetailCart(
        tx, identity, input.replacements, businessDate(business.timezone, now), now, settings?.preferences,
      );
      const returned = input.items.reduce((total, item) => {
        const { line, portion } = returnPortion(sale, item);
        return total.plus(portion(line.total));
      }, money(0));
      return { returned, replacementTotal: totals.total, difference: totals.total.minus(returned),
        cardTerminal: await assignedCardTerminal(tx, identity), mobilePayment: await assignedMobilePayment(tx, identity) };
    });
  }

  private validateReturnItems(items: ReturnLine[]) {
    if (new Set(items.map(item => item.saleItemId)).size !== items.length)
      throw new BadRequestException('Duplicate return item');
  }

  post(identity: RetailIdentity, key: string, input: ExchangeDto) {
    const { businessId, branchId, terminalId, userId } = identity;
    const now = new Date();
    this.validateReturnItems(input.items);
    return this.posting.post(
      identity,
      'returns.manage',
      'EXCHANGE',
      key,
      {
        saleId: input.saleId,
        reason: input.reason,
        method: input.method ?? null,
        accountId: input.accountId ?? null,
        cashSessionId: input.cashSessionId ?? null,
        reference: input.reference ?? null,
        ...(input.tendered !== undefined ? { tendered: input.tendered } : {}),
        ...(input.cardTerminalId ? { cardTerminalId: input.cardTerminalId } : {}),
        ...(input.mobilePaymentType ? { mobilePaymentType: input.mobilePaymentType } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
        amount: input.settlementAmount,
        items: input.items.map(
          ({ saleItemId, quantity, disposition, batchId }) => ({
            saleItemId,
            quantity,
            disposition,
            batchId: batchId ?? null,
          }),
        ),
        replacements: input.replacements.map(
          ({ productUnitId, quantity, expectedPrice, discount }) => ({
            productUnitId,
            quantity,
            expectedPrice,
            discount: discount ?? null,
          }),
        ),
      },
      async (tx, document) => {
        const returned = await recordReturn(tx, document, input);
        const { warehouseId, customerId } = returned.sale;
        const settings = await tx.businessSetting.findUnique({
          where: { businessId },
        });
        const { items, totals } = await priceRetailCart(
          tx,
          identity,
          input.replacements,
          document.businessDate,
          now,
          settings?.preferences,
        );
        const delta = totals.total.minus(returned.total);
        if (
          !delta.abs().eq(input.settlementAmount) ||
          delta.isZero() !== !input.method
        ) {
          throw new BadRequestException(
            'Settlement must match the exchange difference',
          );
        }
        const cash = input.method === 'CASH';
        const credit = input.method === 'CUSTOMER_CREDIT';
        const tendered = input.tendered === undefined ? undefined : money(input.tendered);
        if (tendered !== undefined && (!cash || delta.lte(0) || tendered.lt(delta)))
          throw new BadRequestException('Invalid cash tender for exchange');
        if (input.cardTerminalId) {
          const terminal = await assignedCardTerminal(tx, identity);
          if (delta.lte(0) || input.method !== 'CARD' || !terminal || terminal.mode !== 'STANDALONE' || terminal.id !== input.cardTerminalId || terminal.accountId !== input.accountId)
            throw new BadRequestException('Assigned card terminal or receiving account unavailable. Do not charge again.');
        }
        if (input.mobilePaymentType) {
          const mobile = await assignedMobilePayment(tx, identity);
          if (delta.lte(0) || !['DIGITAL', 'BANK_TRANSFER'].includes(input.method ?? '') || !mobile || mobile.accountId !== input.accountId || (input.mobilePaymentType === 'QR' && (!mobile.qrImage || input.method !== 'DIGITAL')) || (input.mobilePaymentType === 'TRANSFER' && input.method !== 'BANK_TRANSFER'))
            throw new BadRequestException('Assigned mobile payment account unavailable. Do not charge again.');
        }
        const session = input.cashSessionId
          ? await tx.cashSession.findFirst({
              where: {
                id: input.cashSessionId,
                businessId,
                openedBy: userId,
                status: 'OPEN',
                register: { active: true, businessId, branchId, terminalId },
              },
              include: { register: true },
            })
          : null;
        if ((input.cashSessionId || cash) && !session)
          throw new NotFoundException('Cash session unavailable');
        if (credit && (!customerId || delta.gte(0)))
          throw new BadRequestException(
            'Customer credit requires a refund to the original customer',
          );
        if (delta.lt(0) && input.method === 'CARD')
          throw new BadRequestException('Select an approved refund method');
        if (
          delta.lt(0) &&
          !credit &&
          (await tx.journalLine.count({
            where: {
              businessId,
              debit: { gt: 0 },
              entry: { documentId: returned.sale.documentId, status: 'POSTED' },
              account: { code: '1200' },
            },
          }))
        )
          throw new BadRequestException(
            'Use customer credit for a return against a credit sale',
          );
        const currency = (
          await tx.business.findUniqueOrThrow({ where: { id: businessId } })
        ).currency;
        const accountId = cash ? session?.register.accountId : input.accountId;
        const account =
          !delta.isZero() && !credit && accountId
            ? await tx.financialAccount.findFirst({
                where: {
                  id: accountId,
                  businessId,
                  active: true,
                  currency,
                  OR: [{ branchId }, { branchId: null }],
                  ledgerAccount: {
                    active: true,
                    code: { in: cash ? ['1110'] : ['1130', '1140'] },
                  },
                },
              })
            : null;
        if (
          !delta.isZero() &&
          !credit &&
          (!account ||
            (cash && input.accountId && input.accountId !== account.id))
        ) {
          throw new BadRequestException('Invalid exchange settlement account');
        }
        const sale = await tx.sale.create({
          data: {
            ...totals,
            businessId,
            documentId: document.id,
            warehouseId,
            customerId,
            cashierId: userId,
            cashSessionId: session?.id,
            notes: input.notes,
          },
        });
        let cost = money(0);
        for (const { subtotal: _subtotal, ...snapshot } of items.sort((a, b) =>
          a.variantId.localeCompare(b.variantId),
        )) {
          const movement = await moveInventory(
            tx,
            document,
            warehouseId,
            snapshot.variantId,
            snapshot.quantity.times(snapshot.conversion).negated(),
            'EXCHANGE_SALE',
          );
          cost = cost.plus(movement.totalCost);
          await tx.saleItem.create({
            data: {
              ...snapshot,
              businessId,
              saleId: sale.id,
              totalCost: movement.totalCost,
              unitCost: movement.unitCost,
            },
          });
        }
        await tx.exchange.create({
          data: {
            businessId,
            returnId: returned.result.id,
            replacementSaleId: sale.id,
          },
        });
        const journal: PostingLine[] = [];
        const add = async (
          code: string,
          side: 'debit' | 'credit',
          value: Prisma.Decimal,
          customer?: string,
        ) => {
          if (value.isZero()) return;
          const ledger = await tx.ledgerAccount.findUniqueOrThrow({
            where: { businessId_code: { businessId, code } },
          });
          journal.push({
            accountId: ledger.id,
            [side]: value,
            customerId: customer,
          });
        };
        await add('4110', 'debit', returned.total.minus(returned.tax));
        await add('2130', 'debit', returned.tax);
        await add('1300', 'debit', returned.restoredCost);
        await add('5000', 'credit', returned.restoredCost);
        await add('4100', 'credit', totals.total.minus(totals.tax));
        await add('2130', 'credit', totals.tax);
        await add('1300', 'credit', cost);
        await add('5000', 'debit', cost);
        if (credit && customerId)
          await add('1200', 'credit', delta.abs(), customerId);
        if (account)
          journal.push({
            accountId: account.ledgerAccountId,
            [delta.gt(0) ? 'debit' : 'credit']: delta.abs(),
          });
        if (input.method) {
          const payment = await tx.payment.create({
            data: {
              businessId,
              documentId: document.id,
              direction: delta.gt(0) ? 'IN' : 'OUT',
              currency,
              total: delta.abs(),
              status: 'COMPLETED',
            },
          });
          await tx.paymentLine.create({
            data: {
              businessId,
              paymentId: payment.id,
              accountId: account?.id,
              method: input.method,
              amount: delta.abs(),
              reference: input.reference,
              tendered,
              change: tendered?.minus(delta),
              status: 'COMPLETED',
            },
          });
          if (delta.gt(0))
            await tx.salePayment.create({
              data: { businessId, saleId: sale.id, paymentId: payment.id },
            });
          else
            await tx.refund.create({
              data: {
                businessId,
                returnId: returned.result.id,
                paymentId: payment.id,
                amount: delta.abs(),
              },
            });
        }
        if (journal.length) {
          const lines = await postJournal(
            tx,
            document,
            'Retail exchange',
            journal,
          );
          const settlement = lines.at(-1);
          if (account && settlement)
            await tx.financialEntry.create({
              data: {
                businessId,
                documentId: document.id,
                accountId: account.id,
                journalLineId: settlement.id,
                amountDelta: delta,
                sessionId: cash ? session?.id : undefined,
              },
            });
        }
      },
      async (tx, document) => {
        const exchange = await tx.exchange.findFirstOrThrow({
          where: { businessId, return: { documentId: document.id } },
          include: {
            return: {
              include: {
                returnItem_returnId_list: true,
                refund_returnId_list: true,
              },
            },
            replacementSale: { include: saleDetails },
          },
        });
        return {
          ...exchange,
          difference: exchange.replacementSale.total.minus(
            exchange.return.total,
          ),
        };
      },
    );
  }
}

@Controller('api/v1/exchanges')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailExchangesController {
  constructor(private readonly exchanges: RetailExchanges) {}

  @Post('quote')
  quote(@Identity() identity: RetailIdentity, @Body() body: ExchangeItemsDto) {
    return this.exchanges.quote(identity, body);
  }

  @Post()
  create(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: ExchangeDto,
  ) {
    return this.exchanges.post(identity, key, input);
  }
}
