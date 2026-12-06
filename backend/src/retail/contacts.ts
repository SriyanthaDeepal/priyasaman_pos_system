import {
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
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
  IsEmail,
  IsInt,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { ListQuery } from './catalog.js';
import { money } from './posting.js';
import { saleBalanceJoins, saleOutstanding } from './sale-balances.js';

class ContactDto {
  @IsString() @Length(1, 50) code: string;
  @IsString() @Length(1, 150) name: string;
  @IsOptional() @IsString() @Length(1, 40) phone?: string | null;
  @IsOptional() @IsEmail() @Length(1, 254) email?: string | null;
  @IsOptional() @IsString() @Length(1, 400) address?: string | null;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) creditLimit?: string;
  @IsOptional() @IsInt() @Min(0) @Max(3650) paymentTerms?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

class CustomerDto extends ContactDto {
  @IsOptional() @IsBoolean() creditEnabled?: boolean;
  @IsOptional() @IsBoolean() loyalty?: boolean;
  @IsOptional() @IsIn(['Retail', 'Wholesale', 'Credit']) customerType?: string;
}

class SupplierDto extends ContactDto {
  @IsOptional() @IsString() @Length(1, 150) contactPerson?: string | null;
  @IsOptional() @IsString() @Length(1, 100) category?: string | null;
}

class SupplierImportDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500)
  @ValidateNested({ each: true }) @Type(() => SupplierDto)
  rows: SupplierDto[];
}

const hasPendingOrderItems = Prisma.sql`EXISTS (
  SELECT 1 FROM purchase.purchase_order_items i
  WHERE i.business_id=o.business_id AND i.order_id=o.id
    AND i.quantity > coalesce((
      SELECT sum(ri.quantity - ri.rejected_quantity)
      FROM purchase.receipt_items ri
      JOIN purchase.goods_receipts gr ON gr.id=ri.receipt_id AND gr.business_id=ri.business_id
      JOIN core.business_documents receipt_doc ON receipt_doc.id=gr.document_id AND receipt_doc.business_id=gr.business_id
      WHERE ri.business_id=i.business_id AND ri.order_item_id=i.id AND receipt_doc.status='POSTED'
    ), 0)
)`;

function contactsFilter(businessId: string, { search, after }: ListQuery) {
  return {
    businessId,
    id: after ? { gt: after } : undefined,
    OR: search
      ? [
          { name: { contains: search, mode: 'insensitive' as const } },
          { code: { contains: search, mode: 'insensitive' as const } },
        ]
      : undefined,
  };
}

@Injectable()
export class RetailContacts {
  constructor(private readonly db: DatabaseService) {}

  list(identity: RetailIdentity, query: ListQuery, customer: boolean) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(
        tx,
        identity,
        customer ? 'customers.manage' : 'suppliers.manage',
      );
      const where = contactsFilter(identity.businessId, query);
      if (!customer) {
        const suppliers = await tx.supplier.findMany({ where, take: 50, orderBy: { id: 'asc' } });
        const ids = suppliers.map(row => row.id);
        if (!ids.length) return [];
        const { businessId, branchId } = identity;
        const document = { businessId, branchId, status: 'POSTED' };
        const invoices = await tx.supplierInvoice.groupBy({
          by: ['supplierId'], where: { businessId, supplierId: { in: ids }, document }, _sum: { total: true },
        });
        const balances = await tx.journalLine.groupBy({
          by: ['supplierId'],
          where: { businessId, supplierId: { in: ids }, account: { code: '2100' }, entry: { status: 'POSTED', document } },
          _sum: { debit: true, credit: true },
        });
        const pending = await tx.$queryRaw<{ supplierId: string; count: number }[]>`
          SELECT o.supplier_id AS "supplierId", count(*)::int AS count
          FROM purchase.purchase_orders o
          JOIN core.business_documents d ON d.id=o.document_id AND d.business_id=o.business_id
          WHERE o.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
            AND o.supplier_id IN (${Prisma.join(ids.map(id => Prisma.sql`${id}::uuid`))}) AND ${hasPendingOrderItems}
          GROUP BY o.supplier_id`;
        const totals = new Map(invoices.map(row => [row.supplierId, row._sum.total]));
        const outstanding = new Map(balances.map(row => [row.supplierId, money(row._sum.credit ?? 0).minus(row._sum.debit ?? 0)]));
        const counts = new Map(pending.map(row => [row.supplierId, row.count]));
        return suppliers.map(row => ({ ...row, totalPurchases: totals.get(row.id) ?? money(0), balance: outstanding.get(row.id) ?? money(0), pendingOrders: counts.get(row.id) ?? 0 }));
      }
      const customers = await tx.customer.findMany({
        where: { ...where, familyMember_customerId_list: { none: {} } },
        take: 50,
        orderBy: { id: 'asc' },
      });
      const ids = customers.map(row => row.id);
      if (!ids.length) return [];
      const balances = await tx.journalLine.groupBy({
        by: ['customerId'],
        where: { businessId: identity.businessId, customerId: { in: ids }, account: { code: '1200' }, entry: { status: 'POSTED' } },
        _sum: { debit: true, credit: true },
      });
      const purchases = await tx.sale.groupBy({
        by: ['customerId'],
        where: { businessId: identity.businessId, customerId: { in: ids }, document: { branchId: identity.branchId, status: 'POSTED' } },
        _sum: { total: true },
      });
      const refunds = await tx.$queryRaw<{ customerId: string; total: string }[]>`
        SELECT s.customer_id AS "customerId", sum(r.total)::text AS total
        FROM returns.sales_returns r
        JOIN sales.sales s ON s.id=r.sale_id AND s.business_id=r.business_id
        JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id
        WHERE r.business_id=${identity.businessId}::uuid AND d.branch_id=${identity.branchId}::uuid AND d.status='POSTED'
          AND s.customer_id IN (${Prisma.join(ids.map(id => Prisma.sql`${id}::uuid`))})
        GROUP BY s.customer_id`;
      const balanceById = new Map(balances.map(row => [row.customerId, money(row._sum.debit ?? 0).minus(row._sum.credit ?? 0)]));
      const purchaseById = new Map(purchases.map(row => [row.customerId, row._sum.total]));
      const refundById = new Map(refunds.map(row => [row.customerId, row.total]));
      return customers.map(row => ({
        ...row,
        balance: balanceById.get(row.id) ?? money(0),
        totalPurchases: money(purchaseById.get(row.id) ?? 0).minus(refundById.get(row.id) ?? 0),
      }));
    });
  }

  supplierHistory(identity: RetailIdentity, supplierId: string, query: ListQuery) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async tx => {
      await requireTenantPermission(tx, identity, 'suppliers.manage');
      if (!await tx.supplier.findFirst({ where: { id: supplierId, businessId }, select: { id: true } }))
        throw new NotFoundException('Supplier unavailable');
      return tx.$queryRaw<{ id: string; kind: 'ORDER' | 'INVOICE'; date: string; number: string; total: string | null; pending: boolean }[]>`
        SELECT * FROM (
          SELECT d.id, 'ORDER' AS kind, d.business_date::text AS date, d.number, NULL::text AS total, ${hasPendingOrderItems} AS pending
          FROM purchase.purchase_orders o JOIN core.business_documents d ON d.id=o.document_id AND d.business_id=o.business_id
          WHERE o.business_id=${businessId}::uuid AND o.supplier_id=${supplierId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
          UNION ALL
          SELECT d.id, 'INVOICE', d.business_date::text, i.invoice_number, i.total::text, false
          FROM purchase.supplier_invoices i JOIN core.business_documents d ON d.id=i.document_id AND d.business_id=i.business_id
          WHERE i.business_id=${businessId}::uuid AND i.supplier_id=${supplierId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
        ) history
        WHERE (${query.after ?? null}::uuid IS NULL OR id > ${query.after ?? null}::uuid)
        ORDER BY id LIMIT 50`;
    });
  }

  async importSuppliers(identity: RetailIdentity, rows: SupplierDto[]) {
    const { businessId, userId } = identity;
    try {
      return await this.db.retryableTransaction(async tx => {
        await requireTenantPermission(tx, identity, 'suppliers.manage');
        const result = await tx.supplier.createMany({ data: rows.map(row => ({
          ...row, businessId, active: row.active ?? true, paymentTerms: row.paymentTerms ?? 0, creditLimit: row.creditLimit ?? '0',
        })) });
        await tx.auditLog.create({ data: { businessId, userId, action: 'supplier.import', details: { count: result.count } } });
        return result;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('A supplier code already exists or appears twice in the import');
      throw error;
    }
  }

  supplierPayments(identity: RetailIdentity, supplierId: string, query: ListQuery) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async tx => {
      await requireTenantPermission(tx, identity, 'suppliers.manage');
      const document = { businessId, branchId, status: 'POSTED' };
      const rows = await tx.supplierAllocation.findMany({
        where: {
          businessId,
          id: query.after ? { gt: query.after } : undefined,
          invoice: { businessId, supplierId, document },
          paymentLine: { businessId, payment: { businessId, document } },
        },
        select: {
          id: true, amount: true,
          paymentLine: { select: { method: true, status: true, payment: { select: { document: { select: { number: true, businessDate: true } } } } } },
        },
        orderBy: { id: 'asc' }, take: 50,
      });
      return rows.map(({ id, amount, paymentLine }) => ({
        id, amount, method: paymentLine.method, status: paymentLine.status,
        number: paymentLine.payment.document.number, date: paymentLine.payment.document.businessDate,
      }));
    });
  }

  history(identity: RetailIdentity, customerId: string, query: ListQuery) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async tx => {
      await requireTenantPermission(tx, identity, 'customers.manage');
      if (!await tx.customer.findFirst({ where: { id: customerId, businessId, familyMember_customerId_list: { none: {} } }, select: { id: true } }))
        throw new NotFoundException('Customer unavailable');
      return tx.$queryRaw<{ id: string; number: string; documentType: string; date: string; dueDate: string | null; total: string; returned: string; outstanding: string }[]>`
        SELECT s.id, d.number, d.document_type AS "documentType", d.business_date::text AS date, s.total::text,
          s.due_date::text AS "dueDate",
          coalesce(r.total,0)::text AS returned,
          ${saleOutstanding} AS outstanding
        FROM sales.sales s
        JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
        ${saleBalanceJoins}
        WHERE s.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
          AND s.customer_id=${customerId}::uuid
          AND (${query.after ?? null}::uuid IS NULL OR s.id < ${query.after ?? null}::uuid)
        ORDER BY s.id DESC LIMIT 50`;
    });
  }

  async write<T>(
    identity: RetailIdentity,
    permission: string,
    action: string,
    work: (tx: Prisma.TransactionClient) => Promise<T & { id: string }>,
  ) {
    try {
      return await this.db.retryableTransaction(async (tx) => {
        await requireTenantPermission(tx, identity, permission);
        const result = await work(tx);
        await tx.auditLog.create({
          data: {
            businessId: identity.businessId,
            userId: identity.userId,
            action,
            details: { contactId: result.id },
          },
        });
        return result;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('This contact code already exists');
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Contact unavailable');
      }
      throw error;
    }
  }

  customer(identity: RetailIdentity, input: CustomerDto, id?: string) {
    const { businessId } = identity;
    const { creditEnabled, active, paymentTerms, creditLimit, customerType, ...contact } =
      input;
    return this.write(
      identity,
      'customers.manage',
      id ? 'customer.update' : 'customer.create',
      async (tx) => {
        if (id) {
          const where = { businessId_id: { businessId, id } };
          const select = { creditEnabled: true, creditLimit: true, paymentTerms: true } as const;
          const before = await tx.customer.findUniqueOrThrow({ where, select });
          const updated = await tx.customer.update({
            where,
            data: {
              ...contact,
              creditEnabled: creditEnabled ?? undefined,
              active: active ?? undefined,
              paymentTerms: paymentTerms ?? undefined,
              creditLimit: creditLimit ?? undefined,
              customerType:
                customerType ?? (creditEnabled == null
                  ? undefined
                  : creditEnabled
                    ? 'Credit'
                    : 'Retail'),
            },
          });
          if (
            before.creditEnabled !== updated.creditEnabled ||
            !before.creditLimit.eq(updated.creditLimit) ||
            before.paymentTerms !== updated.paymentTerms
          ) {
            const credit = (row: typeof before) => ({
              enabled: row.creditEnabled,
              limit: row.creditLimit.toFixed(),
              terms: row.paymentTerms,
            });
            await tx.auditLog.create({
              data: {
                businessId,
                userId: identity.userId,
                action: 'customer.credit-settings',
                details: {
                  contactId: id,
                  contactName: updated.name,
                  branchId: identity.branchId,
                  terminalId: identity.terminalId,
                  before: credit(before),
                  after: credit(updated),
                },
              },
            });
          }
          return updated;
        }
        return tx.customer.create({
          data: {
            ...contact,
            businessId,
            creditEnabled: creditEnabled ?? false,
            creditLimit: creditLimit ?? '0',
            active: active ?? true,
            paymentTerms: paymentTerms ?? 0,
            customerType: customerType ?? (creditEnabled ? 'Credit' : 'Retail'),
          },
        });
      },
    );
  }

  supplier(identity: RetailIdentity, input: SupplierDto, id?: string) {
    const { businessId } = identity;
    const { active, paymentTerms, creditLimit, ...contact } = input;
    return this.write(
      identity,
      'suppliers.manage',
      id ? 'supplier.update' : 'supplier.create',
      (tx) =>
        id
          ? tx.supplier.update({
              where: { businessId_id: { businessId, id } },
              data: {
                ...contact,
                active: active ?? undefined,
                paymentTerms: paymentTerms ?? undefined,
                creditLimit: creditLimit ?? undefined,
              },
            })
          : tx.supplier.create({
              data: {
                ...contact,
                businessId,
                active: active ?? true,
                paymentTerms: paymentTerms ?? 0,
                creditLimit: creditLimit ?? '0',
              },
            }),
    );
  }
}

@Controller('api/v1/customers')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailCustomersController {
  constructor(private readonly contacts: RetailContacts) {}

  @Get()
  list(@Identity() identity: RetailIdentity, @Query() query: ListQuery) {
    return this.contacts.list(identity, query, true);
  }

  @Post()
  create(@Identity() identity: RetailIdentity, @Body() input: CustomerDto) {
    return this.contacts.customer(identity, input);
  }

  @Get(':id/history')
  history(@Identity() identity: RetailIdentity, @Param('id', ParseUUIDPipe) id: string, @Query() query: ListQuery) {
    return this.contacts.history(identity, id, query);
  }

  @Patch(':id')
  update(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CustomerDto,
  ) {
    return this.contacts.customer(identity, input, id);
  }
}

@Controller('api/v1/suppliers')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailSuppliersController {
  constructor(private readonly contacts: RetailContacts) {}

  @Get()
  list(@Identity() identity: RetailIdentity, @Query() query: ListQuery) {
    return this.contacts.list(identity, query, false);
  }

  @Get(':id/history')
  history(@Identity() identity: RetailIdentity, @Param('id', ParseUUIDPipe) id: string, @Query() query: ListQuery) {
    return this.contacts.supplierHistory(identity, id, query);
  }

  @Get(':id/payments')
  payments(@Identity() identity: RetailIdentity, @Param('id', ParseUUIDPipe) id: string, @Query() query: ListQuery) {
    return this.contacts.supplierPayments(identity, id, query);
  }

  @Post('import')
  importSuppliers(@Identity() identity: RetailIdentity, @Body() input: SupplierImportDto) {
    return this.contacts.importSuppliers(identity, input.rows);
  }

  @Post()
  create(@Identity() identity: RetailIdentity, @Body() input: SupplierDto) {
    return this.contacts.supplier(identity, input);
  }

  @Patch(':id')
  update(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: SupplierDto,
  ) {
    return this.contacts.supplier(identity, input, id);
  }
}
