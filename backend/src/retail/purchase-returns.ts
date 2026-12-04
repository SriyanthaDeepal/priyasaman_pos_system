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
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Prisma } from '../generated/prisma/client.js';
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

class SupplierCreditNote {
  @IsString() @Length(1, 100) number: string;
  @IsString() @Length(1, 40) line: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) netCredit: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) taxCredit: string;
}

class PurchaseReturnDto {
  @IsUUID() receiptItemId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) quantity: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => SupplierCreditNote)
  creditNote?: SupplierCreditNote;
}

@Injectable()
export class RetailPurchaseReturns {
  constructor(private readonly posting: RetailPosting) {}

  post(identity: RetailIdentity, key: string, input: PurchaseReturnDto) {
    const { businessId, branchId, userId } = identity;
    const quantity = new Prisma.Decimal(input.quantity);
    const note = input.creditNote
      ? {
          number: input.creditNote.number.trim().toUpperCase(),
          line: input.creditNote.line.trim().toUpperCase(),
          netCredit: money(input.creditNote.netCredit).toFixed(),
          taxCredit: money(input.creditNote.taxCredit).toFixed(),
        }
      : null;
    if (
      note &&
      (!note.number ||
        !note.line ||
        money(note.netCredit).plus(note.taxCredit).lte(0))
    ) {
      throw new BadRequestException(
        'Supplier credit note number, line and positive credit are required',
      );
    }
    if (quantity.lte(0))
      throw new BadRequestException('Return quantity must be positive');
    return this.posting.post(
      identity,
      'purchases.manage',
      'PURCHASE_RETURN',
      key,
      {
        receiptItemId: input.receiptItemId,
        quantity: quantity.toFixed(),
        creditNote: note,
      },
      async (tx, document) => {
        const receiptItem = await tx.receiptItem.findFirst({
          where: {
            id: input.receiptItemId,
            businessId,
            receipt: { document: { branchId, status: 'POSTED' } },
          },
          include: {
            receipt: true,
            purchaseReturnItem_receiptItemId_list: true,
            receiptMatch_receiptItemId_list: {
              include: { invoiceItem: { include: { invoice: true } } },
            },
          },
        });
        if (!receiptItem)
          throw new NotFoundException('Receipt item unavailable');
        const alreadyReturned =
          receiptItem.purchaseReturnItem_receiptItemId_list.reduce(
            (sum, item) => sum.plus(item.quantity),
            money(0),
          );
        const accepted = receiptItem.quantity.minus(
          receiptItem.rejectedQuantity,
        );
        if (quantity.plus(alreadyReturned).gt(accepted))
          throw new ConflictException(
            'Return exceeds accepted receipt quantity',
          );
        const { supplierId, warehouseId } = receiptItem.receipt;
        const conversion = receiptItem.conversion ?? new Prisma.Decimal(1);
        const baseCost = receiptItem.unitCost
          .div(conversion)
          .toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP);
        const before = money(baseCost.times(alreadyReturned).times(conversion));
        const after = money(
          baseCost.times(alreadyReturned.plus(quantity)).times(conversion),
        );
        const matches = receiptItem.receiptMatch_receiptItemId_list;
        const invoice = matches[0]?.invoiceItem.invoice;
        if (
          matches.length > 1 ||
          (invoice && !matches[0].quantity.eq(accepted))
        ) {
          throw new ConflictException(
            'This receipt is partially matched or matched to multiple invoices',
          );
        }
        if (!invoice && note)
          throw new BadRequestException(
            'Supplier credit note requires an invoiced receipt',
          );
        if (invoice && !note && (invoice.tax.gt(0) || invoice.discount.gt(0))) {
          throw new ConflictException(
            'Supply the actual supplier credit note for a taxed or discounted invoice',
          );
        }
        const netCredit = note ? money(note.netCredit) : after.minus(before);
        const taxCredit = money(note?.taxCredit ?? 0);
        const credit = netCredit.plus(taxCredit);
        const noteKey = note
          ? JSON.stringify([supplierId, note.number, note.line])
          : null;
        if (
          noteKey &&
          (await tx.auditLog.findFirst({
            where: {
              businessId,
              action: 'purchase-return.credit-note',
              details: { path: ['noteKey'], equals: noteKey },
            },
          }))
        )
          throw new ConflictException(
            'Supplier credit note line was already applied',
          );
        if (invoice) {
          const invoiceReturns = {
            businessId,
            receiptItem: {
              receiptMatch_receiptItemId_list: {
                some: { invoiceItem: { invoiceId: invoice.id } },
              },
            },
          } satisfies Prisma.PurchaseReturnItemWhereInput;
          const priorCredits = await tx.purchaseReturnItem.aggregate({
            where: invoiceReturns,
            _sum: { amount: true },
          });
          const priorTax = await tx.journalLine.aggregate({
            where: {
              businessId,
              account: { code: '1400' },
              entry: {
                status: 'POSTED',
                document: {
                  purchaseReturn_documentId_list: {
                    some: {
                      businessId,
                      purchaseReturnItem_returnId_list: {
                        some: invoiceReturns,
                      },
                    },
                  },
                },
              },
            },
            _sum: { credit: true },
          });
          const priorTaxCredit = money(priorTax._sum.credit ?? 0);
          const cumulativeGross = money(priorCredits._sum.amount ?? 0).plus(
            credit,
          );
          const cumulativeTax = priorTaxCredit.plus(taxCredit);
          if (
            cumulativeTax.gt(invoice.tax) ||
            cumulativeGross
              .minus(cumulativeTax)
              .gt(invoice.total.minus(invoice.tax))
          ) {
            throw new ConflictException(
              'Credit note exceeds the original supplier invoice',
            );
          }
          const allocations = await tx.supplierAllocation.findMany({
            where: { businessId, invoiceId: invoice.id },
            select: { amount: true, paymentLine: { select: { status: true } } },
          });
          if (
            allocations.some(
              (allocation) => allocation.paymentLine.status === 'PENDING',
            ) &&
            allocations
              .reduce(
                (sum, allocation) => sum.plus(allocation.amount),
                cumulativeGross,
              )
              .gt(invoice.total)
          ) {
            throw new ConflictException(
              'Resolve the pending supplier cheque before applying this credit',
            );
          }
          if (note) {
            await tx.auditLog.create({
              data: {
                businessId,
                userId,
                documentId: document.id,
                action: 'purchase-return.credit-note',
                details: {
                  invoiceId: invoice.id,
                  receiptItemId: receiptItem.id,
                  noteKey,
                  ...note,
                },
              },
            });
          }
        }
        const removed = await moveInventory(
          tx,
          document,
          warehouseId,
          receiptItem.variantId,
          quantity.times(conversion).negated(),
          'PURCHASE_RETURN',
          undefined,
          receiptItem.batchId ?? undefined,
        );
        const returned = await tx.purchaseReturn.create({
          data: {
            businessId,
            documentId: document.id,
            supplierId,
            warehouseId,
          },
        });
        await tx.purchaseReturnItem.create({
          data: {
            businessId,
            returnId: returned.id,
            receiptItemId: receiptItem.id,
            quantity,
            amount: credit,
          },
        });
        const journal: PostingLine[] = [];
        const add = async (
          code: string,
          side: 'debit' | 'credit',
          value: Prisma.Decimal,
          supplier?: string,
        ) => {
          if (value.isZero()) return;
          const account = await tx.ledgerAccount.findUniqueOrThrow({
            where: { businessId_code: { businessId, code } },
          });
          journal.push({
            accountId: account.id,
            [side]: value,
            supplierId: supplier,
          });
        };
        const variance = removed.totalCost.minus(netCredit);
        await add(invoice ? '2100' : '2110', 'debit', credit, supplierId);
        await add('1400', 'credit', taxCredit);
        await add('1300', 'credit', removed.totalCost);
        await add('5100', variance.gt(0) ? 'debit' : 'credit', variance.abs());
        if (journal.length)
          await postJournal(tx, document, 'Purchase return', journal);
      },
      async (tx, document) => ({
        ...(await tx.purchaseReturn.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { purchaseReturnItem_returnId_list: true, document: true },
        })),
        creditNote: note,
      }),
    );
  }
}

@Controller('api/v1/purchases/returns')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailPurchaseReturnsController {
  constructor(private readonly returns: RetailPurchaseReturns) {}

  @Post()
  create(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: PurchaseReturnDto,
  ) {
    return this.returns.post(identity, key, input);
  }
}
