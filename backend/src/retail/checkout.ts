import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  Injectable,
  NotFoundException,
  Post,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { DatabaseService } from '../database/database.service.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { assignedCardTerminal } from './card-terminals.js';
import { assignedMobilePayment } from './mobile-payments.js';
import { moveInventory } from './inventory.js';
import { heldScope } from './held-bills.js';
import { ListQuery } from './catalog.js';
import { productThumbnail } from './product-details.js';
import {
  businessDate,
  money,
  postJournal,
  RetailPosting,
  type PostingLine,
} from './posting.js';

const zero = money(0);
const amount = /^\d{1,15}(\.\d{1,4})?$/;

function productLabel(name: string, variant?: string | null) {
  const detail = variant?.trim();
  return detail &&
    detail.toLowerCase() !== 'default' &&
    detail.toLowerCase() !== name.trim().toLowerCase()
    ? `${name} ${detail}`
    : name;
}

export class CartLine {
  @IsUUID() productUnitId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) quantity: string;
  @Matches(amount) expectedPrice: string;
  @IsOptional() @Matches(amount) discount?: string;
}

class Tender {
  @IsIn(['CASH', 'CARD', 'MOBILE']) method: 'CASH' | 'CARD' | 'MOBILE';
  @Matches(amount) amount: string;
  @IsOptional() @Matches(amount) tendered?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() cardTerminalId?: string;
  @IsOptional() @IsIn(['QR', 'TRANSFER']) mobilePaymentType?: 'QR' | 'TRANSFER';
  @IsOptional() @IsString() @Length(1, 100) reference?: string;
}

class QuoteDto {
  @IsUUID() warehouseId: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @Matches(amount) invoiceDiscount?: string;
  @IsOptional() @IsString() @Length(1, 80) couponCode?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CartLine)
  items: CartLine[];
}

class CheckoutDto extends QuoteDto {
  @IsOptional() @IsUUID() cashSessionId?: string;
  @IsOptional() @IsUUID() heldBillId?: string;
  @IsOptional() @IsBoolean() credit?: boolean;
  @IsOptional() @IsString() @Length(1, 500) notes?: string;
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => Tender)
  payments: Tender[];
}

function preference(preferences: Prisma.JsonValue | undefined, key: string) {
  return preferences &&
    typeof preferences === 'object' &&
    !Array.isArray(preferences)
    ? preferences[key]
    : undefined;
}

export async function priceRetailCart(
  tx: Prisma.TransactionClient,
  identity: RetailIdentity,
  lines: CartLine[],
  date: Date,
  now: Date,
  preferences: Prisma.JsonValue | undefined,
  checkExpected = true,
  discounts: { invoiceDiscount?: string; couponCode?: string } = {},
) {
  const { businessId } = identity;
  const priceListId = preference(preferences, 'defaultPriceListId');
  if (typeof priceListId !== 'string')
    throw new ConflictException('Retail price list is not configured');
  const invoiceDiscount = money(discounts.invoiceDiscount ?? 0);
  if (
    invoiceDiscount.gt(0) ||
    lines.some((item) => money(item.discount ?? 0).gt(0))
  ) {
    await requireTenantPermission(tx, identity, 'products.manage');
  }
  const priced = [];
  for (const item of lines) {
    const unit = await tx.productUnit.findFirst({
      where: {
        id: item.productUnitId,
        businessId,
        variant: { active: true, product: { active: true } },
      },
      include: {
        variant: { include: { product: true } },
        unit: { select: { name: true } },
        barcode_productUnitId_list: {
          orderBy: { value: 'asc' },
          take: 1,
        },
      },
    });
    if (!unit) throw new NotFoundException('Product unit unavailable');
    const prices = await tx.productPrice.findMany({
      where: {
        businessId,
        productUnitId: unit.id,
        priceListId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      take: 2,
    });
    if (
      prices.length !== 1 ||
      (checkExpected && !prices[0].amount.eq(item.expectedPrice))
    ) {
      throw new ConflictException('Retail price changed or unavailable');
    }
    const unitPrice = prices[0].amount;
    const quantity = new Prisma.Decimal(item.quantity);
    if (quantity.lte(0))
      throw new BadRequestException('Quantity must be positive');
    const subtotal = money(quantity.times(unitPrice));
    const discount = money(item.discount ?? 0);
    if (discount.gt(subtotal))
      throw new BadRequestException('Discount exceeds item value');
    let rate = zero;
    const categoryId = unit.variant.product.taxCategoryId;
    if (categoryId && preference(preferences, 'taxEnabled') === true) {
      const rates = await tx.taxRate.findMany({
        where: {
          businessId,
          categoryId,
          effectiveFrom: { lte: date },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
        },
        take: 2,
      });
      if (rates.length !== 1 || rates[0].rate.lt(0) || rates[0].rate.gt(100)) {
        throw new ConflictException(
          'Product needs one valid effective tax rate',
        );
      }
      rate = rates[0].rate;
    }
    priced.push({
      productUnitId: unit.id,
      variantId: unit.variantId,
      quantity,
      conversion: unit.conversion,
      nameSnapshot: productLabel(unit.variant.product.name,unit.variant.displayName)+(unit.unitId!==unit.variant.baseUnitId?' · '+unit.unit.name:''),
      barcodeSnapshot: unit.barcode_productUnitId_list[0]?.value,
      unitPrice,
      subtotal,
      discount,
      rate,
    });
  }
  const netBeforeInvoiceDiscount = priced.reduce(
    (sum, line) => sum.plus(line.subtotal).minus(line.discount),
    zero,
  );
  if (invoiceDiscount.gt(netBeforeInvoiceDiscount))
    throw new BadRequestException('Invoice discount exceeds the cart value');
  let couponId: string | undefined;
  let couponDiscount = zero;
  if (discounts.couponCode) {
    const coupons = await tx.coupon.findMany({
      where: {
        businessId,
        code: { equals: discounts.couponCode, mode: 'insensitive' },
        promotion: { businessId, startsAt: { lte: now }, endsAt: { gt: now } },
      },
      include: {
        promotion: true,
        _count: { select: { couponRedemption_couponId_list: true } },
      },
      take: 2,
    });
    const coupon = coupons[0];
    if (
      coupons.length !== 1 ||
      coupon._count.couponRedemption_couponId_list >= coupon.maxUses
    ) {
      throw new ConflictException('Coupon unavailable');
    }
    const available = netBeforeInvoiceDiscount.minus(invoiceDiscount);
    const percent = preference(coupon.promotion.rules, 'percentOff');
    const fixed = preference(coupon.promotion.rules, 'amountOff');
    if (
      typeof percent === 'string' &&
      amount.test(percent) &&
      fixed === undefined &&
      money(percent).lte(100)
    ) {
      couponDiscount = money(available.times(percent).div(100));
    } else if (
      typeof fixed === 'string' &&
      amount.test(fixed) &&
      percent === undefined
    ) {
      couponDiscount = Prisma.Decimal.min(money(fixed), available);
    } else {
      throw new ConflictException('Unsupported coupon rule');
    }
    if (couponDiscount.lte(0))
      throw new ConflictException('Coupon has no value for this cart');
    couponId = coupon.id;
  }
  const headerDiscount = invoiceDiscount.plus(couponDiscount);
  let netSoFar = zero;
  let allocated = zero;
  const items = priced.map(({ rate, ...line }) => {
    netSoFar = netSoFar.plus(line.subtotal).minus(line.discount);
    const cumulative = headerDiscount.isZero()
      ? zero
      : money(headerDiscount.times(netSoFar).div(netBeforeInvoiceDiscount));
    const discount = line.discount.plus(cumulative.minus(allocated));
    allocated = cumulative;
    const taxable = line.subtotal.minus(discount);
    const tax = money(taxable.times(rate).div(100));
    return { ...line, discount, tax, total: taxable.plus(tax) };
  });
  const totals = items.reduce(
    (sum, item) => ({
      subtotal: sum.subtotal.plus(item.subtotal),
      discount: sum.discount.plus(item.discount),
      tax: sum.tax.plus(item.tax),
      total: sum.total.plus(item.total),
    }),
    { subtotal: zero, discount: zero, tax: zero, total: zero },
  );
  return { items, totals, couponId, couponDiscount };
}

@Injectable()
export class RetailCheckout {
  constructor(
    private readonly posting: RetailPosting,
    private readonly db: DatabaseService,
  ) {}

  catalog(identity: RetailIdentity, warehouseId?: string) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.create');
      const settings = await tx.businessSetting.findUnique({
        where: { businessId },
      });
      const priceListId = preference(
        settings?.preferences,
        'defaultPriceListId',
      );
      const defaultWarehouseId = preference(
        settings?.preferences,
        'defaultWarehouseId',
      );
      const branchWarehouseId = preference(
        preference(settings?.preferences, 'defaultWarehouseByBranch'),
        branchId,
      );
      if (typeof priceListId !== 'string')
        throw new ConflictException('Retail price list is not configured');
      const warehouses = await tx.warehouse.findMany({
        where: { businessId, branchId },
        orderBy: { code: 'asc' },
      });
      const warehouse = warehouseId
        ? warehouses.find((row) => row.id === warehouseId)
        : warehouses.find((row) => row.id === branchWarehouseId)
          ?? warehouses.find((row) => row.id === defaultWarehouseId) ?? warehouses[0];
      if (warehouseId && !warehouse) throw new NotFoundException('Warehouse unavailable');
      if (!warehouse)
        throw new ConflictException(
          'No warehouse is configured for this branch',
        );
      const now = new Date();
      const units = await tx.productUnit.findMany({
        where: {
          businessId,
          variant: { active: true, product: { active: true } },
        },
        orderBy: { id: 'asc' },
        include: {
          unit: { select: { code: true, name: true } },
          variant: {
            include: {
              product: {
                include: {
                  category: true,
                  images: productThumbnail,
                  productTranslation_productId_list: true,
                },
              },
              stockBalance_variantId_list: {
                where: { warehouseId: warehouse.id },
              },
            },
          },
          barcode_productUnitId_list: { orderBy: { value: 'asc' } },
          productPrice_productUnitId_list: {
            where: {
              priceListId,
              effectiveFrom: { lte: now },
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
            },
            take: 2,
          },
        },
      });
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
        select: { currency: true },
      });
      const paymentAccounts = await tx.financialAccount.findMany({
        where: {
          businessId,
          currency: business.currency,
          active: true,
          OR: [{ branchId }, { branchId: null }],
          ledgerAccount: { code: { in: ['1130', '1140'] }, active: true },
        },
        select: { id: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      });
      return {
        warehouseId: warehouse.id,
        priceListId,
        warehouses: warehouses.map(({ id, name }) => ({ id, name })),
        paymentAccounts,
        items: units.flatMap((unit) => {
          const prices = unit.productPrice_productUnitId_list;
          if (prices.length !== 1) return [];
          const { variant } = unit;
          const translation =
            variant.product.productTranslation_productId_list.find(
              (row) => row.language === 'SI',
            );
          const stock = variant.stockBalance_variantId_list[0];
          return [
            {
              id: unit.id,
              variantId: variant.id,
              conversion: unit.conversion,
              thumbnailId: variant.product.images[0]?.fileId,
              name: productLabel(variant.product.name, variant.displayName),
              brand: variant.product.brand,
              sku: variant.sku,
              sinhalaName: translation
                ? productLabel(translation.name, variant.displayName)
                : undefined,
              category: variant.product.category?.name,
              unit: unit.unit.code,
              unitLabel: unit.unit.name,
              alternativeUnit: unit.unitId!==variant.baseUnitId,
              barcodes: unit.barcode_productUnitId_list.map((row) => row.value),
              price: prices[0].amount,
              reorderLevel: stock?.reorderLevel?.div(unit.conversion) ?? null,
              stock: stock
                ? stock.quantity
                    .minus(stock.reserved)
                    .div(unit.conversion)
                    .toDecimalPlaces(6, Prisma.Decimal.ROUND_DOWN)
                : zero,
            },
          ];
        }),
      };
    });
  }

  customers(identity: RetailIdentity, query: ListQuery) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.create');
      const search = query.search;
      return tx.customer.findMany({
        where: {
          businessId: identity.businessId,
          active: true,
          familyMember_customerId_list: { none: {} },
          id: query.after ? { gt: query.after } : undefined,
          OR: search
            ? [
                { name: { contains: search, mode: 'insensitive' } },
                { code: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
              ]
            : undefined,
        },
        select: { id: true, name: true, code: true, phone: true, creditEnabled: true },
        orderBy: { id: 'asc' },
        take: 50,
      });
    });
  }

  quote(identity: RetailIdentity, input: QuoteDto) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.create');
      const warehouse = await tx.warehouse.findFirst({
        where: { id: input.warehouseId, businessId, branchId },
      });
      if (!warehouse) throw new NotFoundException('Warehouse unavailable');
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
      });
      const settings = await tx.businessSetting.findUnique({
        where: { businessId },
      });
      const now = new Date();
      const date = businessDate(business.timezone, now);
      const { items, totals, couponDiscount } = await priceRetailCart(
        tx,
        identity,
        input.items,
        date,
        now,
        settings?.preferences,
        false,
        input,
      );
      const quantities = new Map<string, Prisma.Decimal>();
      for (const line of items) {
        quantities.set(
          line.variantId,
          (quantities.get(line.variantId) ?? zero).plus(
            line.quantity.times(line.conversion),
          ),
        );
      }
      const balances = await tx.stockBalance.findMany({
        where: {
          businessId,
          warehouseId: warehouse.id,
          variantId: { in: [...quantities.keys()] },
        },
      });
      const available = new Map(
        balances.map((balance) => [
          balance.variantId,
          balance.quantity.minus(balance.reserved),
        ]),
      );
      const expired = await tx.$queryRaw<
        { variantId: string; quantity: Prisma.Decimal }[]
      >`
        SELECT m.variant_id AS "variantId", sum(m.quantity_delta) AS quantity
        FROM inventory.stock_movements m JOIN inventory.stock_batchs b
          ON b.id=m.batch_id AND b.business_id=m.business_id AND b.variant_id=m.variant_id
        WHERE m.business_id=${businessId}::uuid AND m.warehouse_id=${warehouse.id}::uuid
          AND b.expiry_date < ${date}::date
        GROUP BY m.variant_id HAVING sum(m.quantity_delta)>0`;
      for (const batch of expired) {
        available.set(
          batch.variantId,
          (available.get(batch.variantId) ?? zero).minus(batch.quantity),
        );
      }
      const unavailable = [...quantities]
        .filter(([id, quantity]) => (available.get(id) ?? zero).lt(quantity))
        .map(([id]) => id);
      const customer = input.customerId
        ? await tx.customer.findFirst({
            where: { businessId, id: input.customerId, active: true },
            select: { id: true, creditEnabled: true, creditLimit: true },
          })
        : null;
      const balance = customer?.creditEnabled && !customer.creditLimit.isZero() ? await tx.journalLine.aggregate({
        where: { businessId, customerId: customer.id, account: { code: '1200' }, entry: { status: 'POSTED' } },
        _sum: { debit: true, credit: true },
      }) : null;
      return {
        totals,
        couponDiscount,
        unavailable,
        cardTerminal: await assignedCardTerminal(tx, identity),
        mobilePayment: await assignedMobilePayment(tx, identity),
        customer: customer ? {
          ...customer,
          availableCredit: customer.creditEnabled && customer.creditLimit.isZero() ? null
            : Prisma.Decimal.max(0, customer.creditLimit
                .minus(balance?._sum.debit ?? 0).plus(balance?._sum.credit ?? 0)),
        } : null,
        items: items.map((line, index) => ({
          ...line,
          priceChanged: !line.unitPrice.eq(input.items[index].expectedPrice),
        })),
      };
    });
  }

  checkout(identity: RetailIdentity, key: string, input: CheckoutDto) {
    const now = new Date();
    const { businessId, userId: cashierId, branchId, terminalId } = identity;
    const payload = {
      warehouseId: input.warehouseId,
      customerId: input.customerId ?? null,
      notes: input.notes ?? null,
      cashSessionId: input.cashSessionId ?? null,
      heldBillId: input.heldBillId ?? null,
      credit: input.credit ?? false,
      invoiceDiscount: input.invoiceDiscount ?? null,
      couponCode: input.couponCode ?? null,
      items: input.items.map((item) => ({
        productUnitId: item.productUnitId,
        quantity: item.quantity,
        expectedPrice: item.expectedPrice,
        discount: item.discount ?? null,
      })),
      payments: input.payments.map((line) => ({
        method: line.method,
        amount: line.amount,
        tendered: line.tendered ?? null,
        accountId: line.accountId ?? null,
        reference: line.reference ?? null,
        ...(line.cardTerminalId ? { cardTerminalId: line.cardTerminalId } : {}),
        ...(line.mobilePaymentType ? { mobilePaymentType: line.mobilePaymentType } : {}),
      })),
    };
    return this.posting.post(
      identity,
      'sales.create',
      'SALE',
      key,
      payload,
      async (tx, document) => {
        if (input.heldBillId) {
          const consumed = await tx.heldBill.updateMany({
            where: { ...heldScope(identity), id: input.heldBillId },
            data: { status: 'COMPLETED' },
          });
          if (!consumed.count)
            throw new ConflictException('Held bill unavailable for checkout');
        }
        const settings = await tx.businessSetting.findUnique({
          where: { businessId },
        });
        const currency = (
          await tx.business.findUniqueOrThrow({ where: { id: businessId } })
        ).currency;
        const session = input.cashSessionId
          ? await tx.cashSession.findFirst({
              where: {
                id: input.cashSessionId,
                businessId,
                openedBy: cashierId,
                status: 'OPEN',
                register: { active: true, businessId, branchId, terminalId },
              },
              include: { register: true },
            })
          : null;
        if (
          !session &&
          (input.cashSessionId ||
            preference(settings?.preferences, 'requireCashSession') !== false ||
            input.payments.some((line) => line.method === 'CASH'))
        ) {
          throw new ConflictException(
            'An open cash session is required at this terminal',
          );
        }
        const customer = input.customerId
          ? await tx.customer.findFirst({
              where: { id: input.customerId, businessId, active: true },
            })
          : null;
        if (
          input.customerId &&
          (!customer ||
            (await tx.familyMember.findFirst({
              where: { businessId, customerId: input.customerId },
            })))
        )
          throw new NotFoundException('Customer unavailable for retail sales');
        const { items, totals, couponId, couponDiscount } =
          await priceRetailCart(
            tx,
            identity,
            input.items,
            document.businessDate,
            now,
            settings?.preferences,
            true,
            input,
          );
        const cardTerminal = input.payments.some(line => line.method === 'CARD') ? await assignedCardTerminal(tx, identity) : null;
        const mobilePayment = input.payments.some(line => line.method === 'MOBILE') ? await assignedMobilePayment(tx, identity) : null;
        const tenders = [];
        for (const line of input.payments) {
          if (line.method === 'MOBILE' && (!mobilePayment || line.accountId !== mobilePayment.accountId || !line.mobilePaymentType || (line.mobilePaymentType === 'QR' && !mobilePayment.qrImage)))
            throw new BadRequestException('Mobile payment assignment is unavailable or changed. Contact the administrator; do not charge the customer again.');
          if (line.method !== 'MOBILE' && line.mobilePaymentType) throw new BadRequestException('Mobile payment type is only valid for mobile payments');
          if (line.method === 'CARD' && (!cardTerminal || line.cardTerminalId !== cardTerminal.id || line.accountId !== cardTerminal.accountId))
            throw new BadRequestException('Assigned card terminal or receiving account is unavailable or changed. Contact the administrator and reopen checkout; do not charge the customer again.');
          // Integrated tenders require a verified provider result. No provider
          // adapter is installed yet, so never accept a manual confirmation
          // for this mode, even through a direct or mixed checkout request.
          if (line.method === 'CARD' && cardTerminal?.mode === 'INTEGRATED')
            throw new BadRequestException('Integrated card payment is unavailable until a payment provider is connected and verified.');
          if (line.method !== 'CARD' && line.cardTerminalId) throw new BadRequestException('Card terminal is only valid for card payments');
          const cash = line.method === 'CASH';
          const paid = money(line.amount);
          const tendered = money(line.tendered ?? line.amount);
          const accountId = cash ? session?.register.accountId : line.method === 'CARD' ? cardTerminal?.accountId : mobilePayment?.accountId;
          if (
            !accountId ||
            paid.lte(0) ||
            tendered.lt(paid) ||
            (!cash && line.tendered !== undefined) ||
            (cash && line.accountId && line.accountId !== accountId)
          )
            throw new BadRequestException('Invalid payment');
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
            throw new BadRequestException('Unsupported financial account');
          tenders.push({ line, account, paid, tendered });
        }
        const totalPaid = tenders.reduce(
          (sum, line) => sum.plus(line.paid),
          zero,
        );
        const receivable = totals.total.minus(totalPaid);
        if (receivable.lt(0) || (receivable.gt(0) && !input.credit)) {
          throw new BadRequestException(
            'Payment does not match the sale total',
          );
        }
        if (receivable.gt(0)) {
          if (!customer?.creditEnabled)
            throw new BadRequestException('Customer is ineligible for credit');
        }
        if (receivable.gt(0) && customer && !customer.creditLimit.isZero()) {
          const { _sum } = await tx.journalLine.aggregate({
            where: {
              businessId,
              customerId: customer.id,
              account: { code: '1200' },
              entry: { status: 'POSTED' },
            },
            _sum: { debit: true, credit: true },
          });
          if (
            (_sum.debit ?? zero)
              .minus(_sum.credit ?? zero)
              .plus(receivable)
              .gt(customer.creditLimit)
          ) {
            throw new ConflictException('Customer credit limit exceeded');
          }
        }
        const sale = await tx.sale.create({
          data: {
            ...totals,
            businessId,
            documentId: document.id,
            warehouseId: input.warehouseId,
            cashierId,
            customerId: customer?.id,
            cashSessionId: session?.id,
            notes: input.notes,
            dueDate:
              customer && customer.paymentTerms > 0 && receivable.gt(0)
                ? new Date(
                    document.businessDate.getTime() +
                      customer.paymentTerms * 86_400_000,
                  )
                : undefined,
          },
        });
        const manualDiscount = input.items.reduce(
          (sum, item) => sum.plus(item.discount ?? 0),
          money(input.invoiceDiscount ?? 0),
        );
        if (manualDiscount.gt(0)) {
          await tx.auditLog.create({
            data: {
              businessId,
              userId: cashierId,
              documentId: document.id,
              action: 'sale.manual-discount',
              details: {
                amount: manualDiscount.toFixed(),
                subtotal: totals.subtotal.toFixed(),
                finalTotal: totals.total.toFixed(),
                invoiceDiscount: money(input.invoiceDiscount ?? 0).toFixed(),
                items: input.items.filter(item => money(item.discount ?? 0).gt(0)).map(item => ({
                  productUnitId: item.productUnitId,
                  unitPrice: item.expectedPrice,
                  discount: money(item.discount ?? 0).toFixed(),
                })),
              },
            },
          });
        }
        if (couponId)
          await tx.couponRedemption.create({
            data: {
              businessId,
              couponId,
              saleId: sale.id,
              amount: couponDiscount,
            },
          });
        let totalCost = zero;
        for (const { subtotal: _subtotal, ...snapshot } of items.sort((a, b) =>
          a.variantId.localeCompare(b.variantId),
        )) {
          const quantity = snapshot.quantity
            .times(snapshot.conversion)
            .negated();
          const movement = await moveInventory(
            tx,
            document,
            input.warehouseId,
            snapshot.variantId,
            quantity,
            'SALE',
          );
          totalCost = totalCost.plus(movement.totalCost);
          await tx.saleItem.create({
            data: {
              ...snapshot,
              businessId,
              saleId: sale.id,
              unitCost: movement.unitCost,
              totalCost: movement.totalCost,
            },
          });
        }
        if (tenders.length) {
          const payment = await tx.payment.create({
            data: {
              businessId,
              documentId: document.id,
              direction: 'IN',
              currency,
              total: totalPaid,
              status: 'COMPLETED',
            },
          });
          await tx.salePayment.create({
            data: { businessId, saleId: sale.id, paymentId: payment.id },
          });
          if (cardTerminal) await tx.auditLog.create({ data: { businessId, userId: cashierId, documentId: document.id,
            action: 'sale.card-terminal', details: { paymentId: payment.id, cardTerminalId: cardTerminal.id,
              cardTerminalCode: cardTerminal.code, accountId: cardTerminal.accountId,
              tenders: input.payments.filter(line => line.method === 'CARD').map(line => ({ amount: line.amount, reference: line.reference ?? null })) } } });
          if (mobilePayment) await tx.auditLog.create({ data: { businessId, userId: cashierId, documentId: document.id,
            action: 'sale.mobile-payment', details: { paymentId: payment.id, accountId: mobilePayment.accountId,
              tenders: input.payments.filter(line => line.method === 'MOBILE').map(line => ({ amount: line.amount, paymentType: line.mobilePaymentType ?? null })) } } });
          await tx.paymentLine.createMany({
            data: tenders.map(({ line, account, paid, tendered }) => ({
              businessId,
              paymentId: payment.id,
              accountId: account.id,
              amount: paid,
              method: line.method,
              reference: line.reference,
              status: 'COMPLETED',
              tendered: line.method === 'CASH' ? tendered : undefined,
              change: line.method === 'CASH' ? tendered.minus(paid) : undefined,
            })),
          });
        }
        const journal: PostingLine[] = tenders.map(({ account, paid }) => ({
          accountId: account.ledgerAccountId,
          debit: paid,
        }));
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
        await addLine('1200', 'debit', receivable, customer?.id);
        await addLine('4100', 'credit', totals.total.minus(totals.tax));
        await addLine('2130', 'credit', totals.tax);
        await addLine('5000', 'debit', totalCost);
        await addLine('1300', 'credit', totalCost);
        if (journal.length) {
          const posted = await postJournal(
            tx,
            document,
            'Retail sale',
            journal,
          );
          if (tenders.length)
            await tx.financialEntry.createMany({
              data: tenders.map(({ account, paid, line }, index) => ({
                businessId,
                documentId: document.id,
                accountId: account.id,
                journalLineId: posted[index].id,
                amountDelta: paid,
                sessionId: line.method === 'CASH' ? session?.id : undefined,
              })),
            });
        }
      },
      (tx, document) =>
        tx.sale.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: {
            ...saleDetails,
            cashier: { select: { id: true, fullName: true } },
            customer: { select: { id: true, name: true } },
          },
        }),
    );
  }
}

export const saleDetails = {
  document: {
    include: {
      stockMovement_documentId_list: {
        where: { movementType: { in: ['SALE', 'EXCHANGE_SALE'] } },
        select: { variantId: true, batchId: true, quantityDelta: true },
      },
    },
  },
  saleItem_saleId_list: {
    include: {
      productUnit: { select: { unit: { select: { code: true, name: true } } } },
      variant: {
        select: {
          displayName: true,
          product: {
            select: {
              name: true,
              productTranslation_productId_list: { select: { language: true, name: true } },
            },
          },
        },
      },
    },
  },
  salePayment_saleId_list: {
    include: { payment: { include: { paymentLine_paymentId_list: true } } },
  },
} satisfies Prisma.SaleInclude;

@Controller('api/v1/pos')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailCheckoutController {
  constructor(private readonly checkoutService: RetailCheckout) {}

  @Get('catalog')
  catalog(@Identity() identity: RetailIdentity, @Query('warehouseId') warehouseId?: string) {
    return this.checkoutService.catalog(identity, warehouseId);
  }

  @Get('customers')
  customers(@Identity() identity: RetailIdentity, @Query() query: ListQuery) {
    return this.checkoutService.customers(identity, query);
  }

  @Post('quote')
  quote(@Identity() identity: RetailIdentity, @Body() body: QuoteDto) {
    return this.checkoutService.quote(identity, body);
  }

  @Post('checkout')
  checkout(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: CheckoutDto,
  ) {
    return this.checkoutService.checkout(identity, key, body);
  }
}
