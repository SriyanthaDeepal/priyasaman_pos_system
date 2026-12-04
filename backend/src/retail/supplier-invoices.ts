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
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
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
  type PostingLine,
} from './posting.js';
import { Prisma } from '../generated/prisma/client.js';

class SupplierInvoiceDto {
  @IsUUID() supplierId: string;
  @IsString() @Length(1, 100) invoiceNumber: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate: string;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) tax?: string;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) discount?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  receiptItemIds: string[];
}

@Injectable()
export class RetailSupplierInvoices {
  constructor(private readonly posting: RetailPosting) {}

  create(identity: RetailIdentity, key: string, input: SupplierInvoiceDto) {
    const { businessId, branchId } = identity;
    const { supplierId, receiptItemIds, invoiceNumber } = input;
    const tax = money(input.tax ?? 0);
    const discount = money(input.discount ?? 0);
    if (
      new Set(receiptItemIds).size !== receiptItemIds.length ||
      !invoiceNumber.trim()
    ) {
      throw new BadRequestException(
        'Invalid invoice number or duplicate receipt item',
      );
    }
    return this.posting.post(
      identity,
      'purchases.manage',
      'SUPPLIER_INVOICE',
      key,
      {
        supplierId,
        invoiceNumber,
        dueDate: input.dueDate,
        receiptItemIds,
        tax: tax.toFixed(),
        discount: discount.toFixed(),
      },
      async (tx, document) => {
        if (
          await tx.supplierInvoice.findFirst({
            where: { businessId, supplierId, invoiceNumber },
          })
        ) {
          throw new ConflictException('Supplier invoice already exists');
        }
        const receipts = await tx.receiptItem.findMany({
          where: {
            businessId,
            id: { in: receiptItemIds },
            receipt: {
              businessId,
              supplierId,
              document: { status: 'POSTED', branchId },
            },
          },
          include: {
            receiptMatch_receiptItemId_list: true,
            purchaseReturnItem_receiptItemId_list: true,
          },
        });
        if (receipts.length !== receiptItemIds.length)
          throw new NotFoundException('Supplier receipt item unavailable');
        const invoiceLines = receipts.map((item) => {
          if (
            item.receiptMatch_receiptItemId_list.length ||
            item.purchaseReturnItem_receiptItemId_list.length
          ) {
            throw new ConflictException(
              'Receipt item has already been invoiced or returned',
            );
          }
          const quantity = item.quantity.minus(item.rejectedQuantity);
          if (quantity.lte(0))
            throw new BadRequestException(
              'Invoice requires an accepted receipt quantity',
            );
          const conversion = item.conversion ?? new Prisma.Decimal(1);
          const baseCost = item.unitCost
            .div(conversion)
            .toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP);
          return {
            item,
            quantity,
            amount: money(baseCost.times(quantity).times(conversion)),
          };
        });
        const subtotal = invoiceLines.reduce(
          (sum, line) => sum.plus(line.amount),
          money(0),
        );
        const total = subtotal.plus(tax).minus(discount);
        if (discount.gt(subtotal) || total.lte(0))
          throw new BadRequestException('Invalid supplier invoice total');
        const invoice = await tx.supplierInvoice.create({
          data: {
            businessId,
            documentId: document.id,
            supplierId,
            invoiceNumber,
            dueDate: new Date(input.dueDate),
            total,
            tax,
            discount,
          },
        });
        for (const { item, quantity, amount } of invoiceLines) {
          const line = await tx.supplierInvoiceItem.create({
            data: {
              businessId,
              invoiceId: invoice.id,
              variantId: item.variantId,
              quantity,
              unitCost: item.unitCost,
              total: amount,
            },
          });
          await tx.receiptMatch.create({
            data: {
              businessId,
              invoiceItemId: line.id,
              receiptItemId: item.id,
              quantity,
              amount,
            },
          });
        }
        const journal: PostingLine[] = [];
        const add = async (
          code: string,
          side: 'debit' | 'credit',
          amount: Prisma.Decimal,
          supplier?: string,
        ) => {
          if (amount.isZero()) return;
          const account = await tx.ledgerAccount.findUniqueOrThrow({
            where: { businessId_code: { businessId, code } },
          });
          journal.push({
            accountId: account.id,
            [side]: amount,
            supplierId: supplier,
          });
        };
        await add('2110', 'debit', subtotal, supplierId);
        await add('1400', 'debit', tax);
        await add('5100', 'credit', discount);
        await add('2100', 'credit', total, supplierId);
        await postJournal(tx, document, 'Supplier invoice', journal);
      },
      (tx, document) =>
        tx.supplierInvoice.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: {
            document: true,
            supplierInvoiceItem_invoiceId_list: {
              include: { receiptMatch_invoiceItemId_list: true },
            },
          },
        }),
    );
  }
}

@Controller('api/v1/purchases/invoices')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailSupplierInvoicesController {
  constructor(private readonly invoices: RetailSupplierInvoices) {}

  @Post()
  create(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: SupplierInvoiceDto,
  ) {
    return this.invoices.create(identity, key, input);
  }
}
