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
import {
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
import { Type } from 'class-transformer';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { money, postJournal, RetailPosting } from './posting.js';

class CustomerPaymentDetails {
  @IsIn(['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE']) method: string;
  @IsOptional() @IsUUID() cashSessionId?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsString() @Length(1, 100) reference?: string;
}

class CustomerPaymentAllocation {
  @IsUUID() saleId: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) amount: string;
}

class CustomerPaymentDto extends CustomerPaymentDetails {
  @IsUUID() saleId: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) amount: string;
}

class CustomerBatchPaymentDto extends CustomerPaymentDetails {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CustomerPaymentAllocation)
  allocations: CustomerPaymentAllocation[];
}

@Injectable()
export class RetailPayments {
  constructor(private readonly posting: RetailPosting) {}

  customerPayment(
    identity: RetailIdentity,
    key: string,
    input: CustomerPaymentDto,
  ) {
    return this.postCustomerPayment(identity, key, input, [input], true);
  }

  customerBatchPayment(
    identity: RetailIdentity,
    key: string,
    input: CustomerBatchPaymentDto,
  ) {
    return this.postCustomerPayment(identity, key, input, input.allocations);
  }

  private postCustomerPayment(
    identity: RetailIdentity,
    key: string,
    input: CustomerPaymentDetails,
    requested: CustomerPaymentAllocation[],
    single = false,
  ) {
    const { businessId, branchId, terminalId, userId } = identity;
    const allocations = requested.map((row) => ({
      saleId: row.saleId.toLowerCase(),
      amount: money(row.amount),
    }));
    if (!allocations.length || allocations.some((row) => row.amount.lte(0)))
      throw new BadRequestException('Each payment allocation must be positive');
    if (
      new Set(allocations.map((row) => row.saleId)).size !== allocations.length
    )
      throw new BadRequestException('Each bill can only be selected once');
    const amount = allocations.reduce(
      (total, row) => total.plus(row.amount),
      money(0),
    );
    return this.posting.post(
      identity,
      'customers.manage',
      'PAYMENT',
      key,
      {
        party: 'customer',
        ...(single
          ? { saleId: requested[0].saleId }
          : {
              allocations: allocations.map((row) => ({
                saleId: row.saleId,
                amount: row.amount.toFixed(),
              })),
            }),
        amount: amount.toFixed(),
        method: input.method,
        cashSessionId: input.cashSessionId ?? null,
        accountId: input.accountId ?? null,
        reference: input.reference ?? null,
      },
      async (tx, document) => {
        const sales = await tx.sale.findMany({
          where: {
            id: { in: allocations.map((row) => row.saleId) },
            businessId,
            document: { businessId, branchId, status: 'POSTED' },
          },
        });
        const customerId = sales[0]?.customerId;
        if (!customerId || sales.length !== allocations.length)
          throw new NotFoundException('Customer credit sale unavailable');
        if (sales.some((sale) => sale.customerId !== customerId))
          throw new BadRequestException('Select bills for the same customer');
        const receivable = await tx.ledgerAccount.findUniqueOrThrow({
          where: { businessId_code: { businessId, code: '1200' } },
        });
        const salesById = new Map(sales.map((sale) => [sale.id, sale]));
        for (const allocation of allocations) {
          const sale = salesById.get(allocation.saleId)!;
          const original = await tx.journalLine.aggregate({
            where: {
              businessId,
              customerId,
              accountId: receivable.id,
              entry: { documentId: sale.documentId, status: 'POSTED' },
            },
            _sum: { debit: true },
          });
          const paid = await tx.customerAllocation.aggregate({
            where: {
              businessId,
              saleId: sale.id,
              paymentLine: { status: 'COMPLETED' },
            },
            _sum: { amount: true },
          });
          const credits = await tx.journalLine.aggregate({
            where: {
              businessId,
              customerId,
              accountId: receivable.id,
              entry: {
                status: 'POSTED',
                document: {
                  salesReturn_documentId_list: {
                    some: { businessId, saleId: sale.id },
                  },
                },
              },
            },
            _sum: { credit: true },
          });
          const outstanding = money(original._sum.debit ?? 0)
            .minus(paid._sum.amount ?? 0)
            .minus(credits._sum.credit ?? 0);
          if (allocation.amount.gt(outstanding))
            throw new ConflictException(
              'Payment exceeds a selected bill’s outstanding balance',
            );
        }
        const accountBalance = await tx.journalLine.aggregate({
          where: {
            businessId,
            customerId,
            accountId: receivable.id,
            entry: { status: 'POSTED' },
          },
          _sum: { debit: true, credit: true },
        });
        const net = money(accountBalance._sum.debit ?? 0).minus(
          accountBalance._sum.credit ?? 0,
        );
        if (amount.gt(net))
          throw new ConflictException(
            'Payment exceeds outstanding receivables',
          );
        const cash = input.method === 'CASH';
        const session =
          cash && input.cashSessionId
            ? await tx.cashSession.findFirst({
                where: {
                  id: input.cashSessionId,
                  businessId,
                  openedBy: userId,
                  status: 'OPEN',
                  register: { businessId, terminalId, branchId, active: true },
                },
                include: { register: true },
              })
            : null;
        const currency = (
          await tx.business.findUniqueOrThrow({ where: { id: businessId } })
        ).currency;
        const accountId = cash ? session?.register.accountId : input.accountId;
        if (
          !accountId ||
          (cash && input.accountId && input.accountId !== accountId)
        ) {
          throw new BadRequestException(
            'Payment account or cash session unavailable',
          );
        }
        const account = await tx.financialAccount.findFirst({
          where: {
            id: accountId,
            businessId,
            currency,
            active: true,
            OR: [{ branchId }, { branchId: null }],
            ledgerAccount: {
              code: { in: cash ? ['1110'] : ['1130', '1140'] },
              active: true,
            },
          },
        });
        if (!account)
          throw new BadRequestException('Unsupported payment account');
        const payment = await tx.payment.create({
          data: {
            businessId,
            documentId: document.id,
            direction: 'IN',
            currency,
            total: amount,
            status: 'COMPLETED',
          },
        });
        const paymentLine = await tx.paymentLine.create({
          data: {
            businessId,
            paymentId: payment.id,
            accountId,
            amount,
            method: input.method,
            reference: input.reference,
            status: 'COMPLETED',
          },
        });
        await tx.customerAllocation.createMany({
          data: allocations.map((allocation) => ({
            businessId,
            saleId: allocation.saleId,
            paymentLineId: paymentLine.id,
            amount: allocation.amount,
          })),
        });
        const [cashJournal] = await postJournal(
          tx,
          document,
          'Customer payment',
          [
            { accountId: account.ledgerAccountId, debit: amount },
            { accountId: receivable.id, credit: amount, customerId },
          ],
        );
        await tx.financialEntry.create({
          data: {
            businessId,
            documentId: document.id,
            accountId,
            journalLineId: cashJournal.id,
            amountDelta: amount,
            sessionId: session?.id,
          },
        });
      },
      (tx, document) =>
        tx.payment.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { paymentLine_paymentId_list: true },
        }),
    );
  }
}

@Controller('api/v1/payments')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailPaymentsController {
  constructor(private readonly payments: RetailPayments) {}

  @Post('customers')
  customerPayment(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: CustomerPaymentDto,
  ) {
    return this.payments.customerPayment(identity, key, body);
  }

  @Post('customers/batch')
  customerBatchPayment(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: CustomerBatchPaymentDto,
  ) {
    return this.payments.customerBatchPayment(identity, key, body);
  }
}
