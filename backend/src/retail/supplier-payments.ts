import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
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
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { money, postJournal, RetailPosting } from './posting.js';

class ChequeDto {
  @IsString() @Length(1, 100) number: string;
  @IsOptional() @IsString() @Length(1, 150) bankName?: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) date: string;
}

class SupplierTender {
  @IsIn(['CASH', 'BANK_TRANSFER', 'CHEQUE']) method: string;
  @IsUUID() accountId: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) amount: string;
  @IsOptional() @IsString() @Length(1, 100) reference?: string;
  @IsOptional() @ValidateNested() @Type(() => ChequeDto) cheque?: ChequeDto;
}

class SupplierPaymentDto {
  @IsUUID() invoiceId: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => SupplierTender)
  tenders: SupplierTender[];
}

class ReturnChequeDto {
  @IsString() @Length(1, 300) reason: string;
}

const includePayment = {
  paymentLine_paymentId_list: { include: { cheque_paymentLineId_list: true } },
};

@Injectable()
export class RetailSupplierPayments {
  constructor(private readonly posting: RetailPosting) {}

  post(identity: RetailIdentity, key: string, input: SupplierPaymentDto) {
    const { businessId, branchId } = identity;
    return this.posting.post(
      identity,
      'suppliers.manage',
      'PAYMENT',
      key,
      {
        party: 'supplier',
        invoiceId: input.invoiceId,
        tenders: input.tenders.map((line) => ({
          method: line.method,
          accountId: line.accountId,
          amount: line.amount,
          reference: line.reference ?? null,
          cheque: line.cheque
            ? {
                number: line.cheque.number,
                bankName: line.cheque.bankName ?? null,
                date: line.cheque.date,
              }
            : null,
        })),
      },
      async (tx, document) => {
        const invoice = await tx.supplierInvoice.findFirst({
          where: {
            id: input.invoiceId,
            businessId,
            document: { businessId, branchId, status: 'POSTED' },
          },
          include: { supplierAllocation_invoiceId_list: true },
        });
        if (!invoice)
          throw new NotFoundException('Supplier invoice unavailable');
        const alreadyAllocated =
          invoice.supplierAllocation_invoiceId_list.reduce(
            (sum, line) => sum.plus(line.amount),
            money(0),
          );
        const total = input.tenders.reduce(
          (sum, line) => sum.plus(money(line.amount)),
          money(0),
        );
        const credits = await tx.purchaseReturnItem.aggregate({
          where: {
            businessId,
            receiptItem: {
              receiptMatch_receiptItemId_list: {
                some: { invoiceItem: { invoiceId: invoice.id } },
              },
            },
          },
          _sum: { amount: true },
        });
        if (
          total
            .plus(alreadyAllocated)
            .plus(credits._sum.amount ?? 0)
            .gt(invoice.total)
        )
          throw new ConflictException(
            'Payment exceeds unallocated invoice balance',
          );
        const currency = (
          await tx.business.findUniqueOrThrow({ where: { id: businessId } })
        ).currency;
        const payable = await tx.ledgerAccount.findUniqueOrThrow({
          where: { businessId_code: { businessId, code: '2100' } },
        });
        const payment = await tx.payment.create({
          data: {
            businessId,
            documentId: document.id,
            direction: 'OUT',
            currency,
            total,
            status: input.tenders.some((line) => line.cheque)
              ? 'PENDING'
              : 'COMPLETED',
          },
        });
        const settled = [];
        for (const tender of input.tenders) {
          const pending = tender.method === 'CHEQUE';
          const amount = money(tender.amount);
          if (amount.lte(0) || pending !== Boolean(tender.cheque))
            throw new BadRequestException('Invalid supplier tender');
          const account = await tx.financialAccount.findFirst({
            where: {
              id: tender.accountId,
              businessId,
              currency,
              active: true,
              OR: [{ branchId }, { branchId: null }],
              ledgerAccount: {
                active: true,
                code: tender.method === 'CASH' ? '1120' : '1130',
              },
            },
          });
          if (!account)
            throw new BadRequestException('Invalid supplier payment account');
          const line = await tx.paymentLine.create({
            data: {
              businessId,
              paymentId: payment.id,
              accountId: account.id,
              amount,
              method: tender.method,
              reference: tender.reference,
              status: pending ? 'PENDING' : 'COMPLETED',
            },
          });
          await tx.supplierAllocation.create({
            data: {
              businessId,
              invoiceId: invoice.id,
              paymentLineId: line.id,
              amount,
            },
          });
          if (tender.cheque) {
            const bank = await tx.bankAccount.findFirst({
              where: { businessId, accountId: account.id },
              select: { bankName: true },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            });
            await tx.cheque.create({
              data: {
                businessId,
                paymentLineId: line.id,
                number: tender.cheque.number,
                bankName: bank?.bankName.trim() || tender.cheque.bankName?.trim() || account.name,
                chequeDate: new Date(tender.cheque.date),
                status: 'PENDING',
              },
            });
          } else {
            settled.push({ amount, account });
          }
        }
        if (settled.length) {
          const paid = settled.reduce(
            (sum, line) => sum.plus(line.amount),
            money(0),
          );
          const lines = await postJournal(tx, document, 'Supplier payment', [
            {
              accountId: payable.id,
              debit: paid,
              supplierId: invoice.supplierId,
            },
            ...settled.map((line) => ({
              accountId: line.account.ledgerAccountId,
              credit: line.amount,
            })),
          ]);
          await tx.financialEntry.createMany({
            data: settled.map((line, index) => ({
              businessId,
              documentId: document.id,
              accountId: line.account.id,
              journalLineId: lines[index + 1].id,
              amountDelta: line.amount.negated(),
            })),
          });
        }
      },
      (tx, document) =>
        tx.payment.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: includePayment,
        }),
    );
  }

  changeCheque(
    identity: RetailIdentity,
    key: string,
    chequeId: string,
    returnReason?: string,
  ) {
    const { businessId, branchId, userId } = identity;
    const returning = returnReason !== undefined;
    return this.posting.post(
      identity,
      'suppliers.manage',
      returning ? 'CHEQUE_RETURN' : 'CHEQUE_CLEAR',
      key,
      { chequeId, returnReason: returnReason ?? null },
      async (tx, document) => {
        const cheque = await tx.cheque.findFirst({
          where: {
            id: chequeId,
            businessId,
            paymentLine: {
              method: 'CHEQUE',
              payment: {
                direction: 'OUT',
                document: { businessId, branchId, status: 'POSTED' },
              },
            },
          },
          include: {
            paymentLine: {
              include: {
                account: true,
                supplierAllocation_paymentLineId_list: {
                  include: { invoice: true },
                },
              },
            },
          },
        });
        const line = cheque?.paymentLine;
        const allocation = line?.supplierAllocation_paymentLineId_list[0];
        if (
          !cheque ||
          !line?.account ||
          !allocation ||
          line.supplierAllocation_paymentLineId_list.length !== 1
        ) {
          throw new NotFoundException('Supplier cheque unavailable');
        }
        if (
          cheque.status !== 'PENDING' &&
          !(returning && cheque.status === 'CLEARED')
        ) {
          throw new ConflictException(
            'Cheque state does not allow this operation',
          );
        }
        const bank = line.account;
        const amount = allocation.amount;
        const description = `Cheque clearance ${chequeId}`;
        if (!returning) {
          const payable = await tx.ledgerAccount.findUniqueOrThrow({
            where: { businessId_code: { businessId, code: '2100' } },
          });
          const [, bankLine] = await postJournal(tx, document, description, [
            {
              accountId: payable.id,
              debit: amount,
              supplierId: allocation.invoice.supplierId,
            },
            { accountId: bank.ledgerAccountId, credit: amount },
          ]);
          await tx.financialEntry.create({
            data: {
              businessId,
              documentId: document.id,
              accountId: bank.id,
              journalLineId: bankLine.id,
              amountDelta: amount.negated(),
            },
          });
        }
        if (returning && cheque.status === 'CLEARED') {
          const original = await tx.journalEntry.findFirst({
            where: {
              businessId,
              description,
              status: 'POSTED',
              document: { branchId, documentType: 'CHEQUE_CLEAR' },
            },
            include: { journalLine_entryId_list: true },
          });
          if (!original)
            throw new ConflictException('Original cheque journal unavailable');
          const reversed = await postJournal(
            tx,
            document,
            `Cheque return ${chequeId}`,
            original.journalLine_entryId_list.map((entry) => ({
              accountId: entry.accountId,
              debit: entry.credit,
              credit: entry.debit,
              supplierId: entry.supplierId ?? undefined,
            })),
            original.id,
          );
          const bankLine = reversed.find(
            (entry) =>
              entry.accountId === bank.ledgerAccountId && entry.debit.gt(0),
          );
          if (!bankLine)
            throw new ConflictException('Original bank posting unavailable');
          await tx.financialEntry.create({
            data: {
              businessId,
              documentId: document.id,
              accountId: bank.id,
              journalLineId: bankLine.id,
              amountDelta: amount,
            },
          });
        }
        if (returning) {
          await tx.auditLog.create({
            data: {
              businessId,
              userId,
              documentId: document.id,
              action: 'cheque.allocation.released',
              details: {
                chequeId,
                allocationId: allocation.id,
                invoiceId: allocation.invoiceId,
                amount: amount.toFixed(),
              },
            },
          });
          await tx.supplierAllocation.delete({ where: { id: allocation.id } });
        }
        await tx.cheque.update({
          where: { id: chequeId },
          data: returning
            ? {
                status: 'RETURNED',
                returnedAt: document.createdAt,
                returnReason,
              }
            : { status: 'CLEARED', clearedAt: document.createdAt },
        });
        await tx.paymentLine.update({
          where: { id: line.id },
          data: { status: returning ? 'RETURNED' : 'COMPLETED' },
        });
        const paymentLines = await tx.paymentLine.findMany({
          where: { businessId, paymentId: line.paymentId },
        });
        const status = paymentLines.some((item) => item.status === 'PENDING')
          ? 'PENDING'
          : paymentLines.every((item) => item.status === 'RETURNED')
            ? 'RETURNED'
            : paymentLines.some((item) => item.status === 'RETURNED')
              ? 'PARTIAL'
              : 'COMPLETED';
        await tx.payment.update({
          where: { id: line.paymentId },
          data: { status },
        });
      },
      (tx, document) =>
        Promise.resolve({
          documentId: document.id,
          chequeId,
          status: returning ? 'RETURNED' : 'CLEARED',
        }),
    );
  }
}

@Controller('api/v1')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailSupplierPaymentsController {
  constructor(private readonly payments: RetailSupplierPayments) {}

  @Post('payments/suppliers')
  pay(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: SupplierPaymentDto,
  ) {
    return this.payments.post(identity, key, input);
  }

  @Post('cheques/:id/clear')
  clear(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.payments.changeCheque(identity, key, id);
  }

  @Post('cheques/:id/return')
  returned(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReturnChequeDto,
  ) {
    return this.payments.changeCheque(identity, key, id, input.reason);
  }
}
