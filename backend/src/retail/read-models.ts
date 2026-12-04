import {
  BadRequestException,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { ListQuery } from './catalog.js';
import { saleDetails } from './checkout.js';
import { businessDate, money } from './posting.js';

class DateRange {
  @IsOptional() @IsDateString({ strict: true }) from?: string;
  @IsOptional() @IsDateString({ strict: true }) to?: string;
}

class SalesQuery extends ListQuery {
  @IsOptional() @IsDateString({ strict: true }) from?: string;
  @IsOptional() @IsDateString({ strict: true }) to?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() terminalId?: string;
}

function dateFilter(range: DateRange) {
  const parse = (date?: string) => {
    if (!date) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      throw new BadRequestException('Use YYYY-MM-DD business dates');
    return new Date(date + 'T00:00:00.000Z');
  };
  const gte = parse(range.from);
  const lte = parse(range.to);
  if (gte && lte && gte > lte)
    throw new BadRequestException('Invalid date range');
  return { gte, lte };
}

@Injectable()
export class RetailReadModels {
  constructor(private readonly db: DatabaseService) {}

  sales(identity: RetailIdentity, query: SalesQuery, id?: string) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.read');
      const { businessId, branchId } = identity;
      const rows = await tx.sale.findMany({
        where: {
          businessId,
          customerId: query.customerId,
          id: id ?? (query.after ? { lt: query.after } : undefined),
          document: {
            businessId,
            branchId,
            terminalId: query.terminalId,
            status: 'POSTED',
            number: query.search,
            businessDate: dateFilter(query),
          },
        },
        include: {
          ...saleDetails,
          cashier: { select: { id: true, fullName: true } },
          customer: { select: { id: true, code: true, name: true } },
          salesReturn_saleId_list: true,
        },
        take: id ? 1 : 50,
        orderBy: { id: 'desc' },
      });
      if (id && !rows.length) throw new NotFoundException('Sale unavailable');
      return rows;
    });
  }

  report(identity: RetailIdentity, range: DateRange, today = false) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'reports.read');
      let filter = dateFilter(range);
      if (today) {
        const business = await tx.business.findUniqueOrThrow({
          where: { id: businessId },
        });
        const date = businessDate(business.timezone, new Date());
        filter = { gte: date, lte: date };
      }
      const document = {
        businessId,
        branchId,
        status: 'POSTED',
        businessDate: filter,
      };
      const sales = await tx.sale.aggregate({
        where: { businessId, document },
        _count: true,
        _sum: { subtotal: true, discount: true, tax: true, total: true },
      });
      const journal = await tx.journalLine.groupBy({
        by: ['accountId'],
        where: { businessId, entry: { status: 'POSTED', document } },
        _sum: { debit: true, credit: true },
      });
      const accounts = await tx.ledgerAccount.findMany({
        where: {
          businessId,
          id: { in: journal.map((line) => line.accountId) },
        },
        orderBy: { code: 'asc' },
      });
      const sums = new Map(journal.map((line) => [line.accountId, line._sum]));
      const trialBalance = accounts.map((account) => ({
        code: account.code,
        name: account.name,
        accountType: account.accountType,
        debit: sums.get(account.id)?.debit ?? money(0),
        credit: sums.get(account.id)?.credit ?? money(0),
      }));
      const revenue = trialBalance
        .filter((line) => line.accountType === 'REVENUE')
        .reduce(
          (sum, line) => sum.plus(line.credit).minus(line.debit),
          money(0),
        );
      const expenses = trialBalance
        .filter((line) => line.accountType === 'EXPENSE')
        .reduce(
          (sum, line) => sum.plus(line.debit).minus(line.credit),
          money(0),
        );
      const cost = trialBalance.find((line) => line.code === '5000');
      const costOfGoodsSold = cost ? cost.debit.minus(cost.credit) : money(0);
      const position = await tx.journalLine.groupBy({
        by: ['accountId'],
        where: {
          businessId,
          entry: {
            status: 'POSTED',
            document: {
              ...document,
              businessDate: { lte: filter.lte },
            },
          },
        },
        _sum: { debit: true, credit: true },
      });
      const positionAccounts = await tx.ledgerAccount.findMany({
        where: { businessId, id: { in: position.map((row) => row.accountId) } },
      });
      const types = new Map(
        positionAccounts.map((account) => [account.id, account.accountType]),
      );
      const balanceSheet = position.reduce(
        (balance, row) => {
          const net = (row._sum.debit ?? money(0)).minus(row._sum.credit ?? 0);
          const type = types.get(row.accountId);
          if (type === 'ASSET') balance.assets = balance.assets.plus(net);
          if (type === 'LIABILITY')
            balance.liabilities = balance.liabilities.minus(net);
          if (type === 'EQUITY') balance.equity = balance.equity.minus(net);
          if (type === 'REVENUE' || type === 'EXPENSE')
            balance.earnings = balance.earnings.minus(net);
          return balance;
        },
        {
          assets: money(0),
          liabilities: money(0),
          equity: money(0),
          earnings: money(0),
        },
      );
      const cashFlow = await tx.financialEntry.groupBy({
        by: ['accountId'],
        where: { businessId, document },
        _sum: { amountDelta: true },
      });
      const { gte, lte } = filter;
      const [inventory] = await tx.$queryRaw<{ value: string }[]>`
        SELECT coalesce(sum(b.quantity*b.average_cost),0)::text AS value
        FROM inventory.stock_balances b JOIN core.warehouses w ON w.id=b.warehouse_id AND w.business_id=b.business_id
        WHERE b.business_id=${businessId}::uuid AND w.branch_id=${branchId}::uuid`;
      const cashFlowByDocument = await tx.$queryRaw<
        { documentType: string; received: string; paid: string }[]
      >`
        SELECT d.document_type AS "documentType",
          coalesce(sum(f.amount_delta) FILTER (WHERE f.amount_delta>0),0)::text AS received,
          coalesce(-sum(f.amount_delta) FILTER (WHERE f.amount_delta<0),0)::text AS paid
        FROM finance.financial_entrys f JOIN core.business_documents d ON d.id=f.document_id AND d.business_id=f.business_id
        WHERE f.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
          AND (${gte ?? null}::date IS NULL OR d.business_date >= ${gte ?? null}::date)
          AND (${lte ?? null}::date IS NULL OR d.business_date <= ${lte ?? null}::date)
        GROUP BY d.document_type ORDER BY d.document_type`;
      const salesTrend = await tx.$queryRaw<
        { date: string; transactions: number; sales: string }[]
      >`
        SELECT d.business_date::text AS date, count(*)::int AS transactions,
          sum(s.total)::text AS sales
        FROM sales.sales s JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
        WHERE s.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
          AND (${gte ?? null}::date IS NULL OR d.business_date >= ${gte ?? null}::date)
          AND (${lte ?? null}::date IS NULL OR d.business_date <= ${lte ?? null}::date)
        GROUP BY d.business_date ORDER BY d.business_date DESC LIMIT 366`;
      const categorySales = await tx.$queryRaw<
        {
          id: string | null;
          name: string | null;
          sales: string;
          cost: string;
        }[]
      >`
        SELECT c.id, c.name, sum(i.total-i.tax)::text AS sales, sum(i.total_cost)::text AS cost
        FROM sales.sale_items i JOIN sales.sales s ON s.id=i.sale_id AND s.business_id=i.business_id
        JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
        JOIN catalog.variants v ON v.id=i.variant_id AND v.business_id=i.business_id
        JOIN catalog.products p ON p.id=v.product_id AND p.business_id=v.business_id
        LEFT JOIN catalog.categorys c ON c.id=p.category_id AND c.business_id=p.business_id
        WHERE i.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
          AND (${gte ?? null}::date IS NULL OR d.business_date >= ${gte ?? null}::date)
          AND (${lte ?? null}::date IS NULL OR d.business_date <= ${lte ?? null}::date)
        GROUP BY c.id, c.name ORDER BY sum(i.total-i.tax) DESC, c.id LIMIT 100`;
      return {
        transactionCount: sales._count,
        sales: sales._sum,
        revenue,
        costOfGoodsSold,
        expenses,
        grossProfit: revenue.minus(costOfGoodsSold),
        netProfit: revenue.minus(expenses),
        trialBalance,
        balanceSheet,
        cashFlow,
        cashFlowByDocument,
        currentInventoryValue: inventory.value,
        salesTrend,
        categorySales,
      };
    });
  }

  alerts(identity: RetailIdentity) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'reports.read');
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
      });
      const date = businessDate(business.timezone, new Date());
      const stockAlerts = await tx.$queryRaw<
        {
          id: string;
          variantId: string;
          warehouseId: string;
          available: string;
          reorderLevel: string | null;
        }[]
      >`
        SELECT b.id, b.variant_id AS "variantId", b.warehouse_id AS "warehouseId",
          (b.quantity-b.reserved)::text AS available, b.reorder_level::text AS "reorderLevel"
        FROM inventory.stock_balances b JOIN core.warehouses w ON w.id=b.warehouse_id AND w.business_id=b.business_id
        JOIN catalog.variants v ON v.id=b.variant_id AND v.business_id=b.business_id AND v.active
        JOIN catalog.products p ON p.id=v.product_id AND p.business_id=v.business_id AND p.active
        WHERE b.business_id=${businessId}::uuid AND w.branch_id=${branchId}::uuid
          AND (b.quantity=b.reserved OR b.quantity-b.reserved <= b.reorder_level)
        ORDER BY b.quantity-b.reserved, b.id LIMIT 100`;
      const registers = await tx.cashRegister.findMany({
        where: { businessId, branchId, active: true },
        select: {
          id: true,
          name: true,
          terminalId: true,
          cashSession_registerId_list: {
            where: { status: 'OPEN' },
            select: { id: true, openedAt: true },
          },
        },
        orderBy: { name: 'asc' },
      });
      const batchAlerts = await tx.$queryRaw<
        {
          id: string;
          warehouseId: string;
          variantId: string;
          quantity: string;
          expiryDate: string;
        }[]
      >`
        SELECT b.id, m.warehouse_id AS "warehouseId", b.variant_id AS "variantId",
          sum(m.quantity_delta)::text AS quantity, b.expiry_date::text AS "expiryDate"
        FROM inventory.stock_movements m JOIN inventory.stock_batchs b
          ON b.id=m.batch_id AND b.business_id=m.business_id AND b.variant_id=m.variant_id
        JOIN core.warehouses w ON w.id=m.warehouse_id AND w.business_id=m.business_id
        WHERE m.business_id=${businessId}::uuid AND w.branch_id=${branchId}::uuid
          AND b.expiry_date <= ${date}::date + 30
        GROUP BY b.id, m.warehouse_id, b.variant_id, b.expiry_date
        HAVING sum(m.quantity_delta)>0 ORDER BY b.expiry_date, b.id, m.warehouse_id LIMIT 100`;
      return { stockAlerts, registers, batchAlerts };
    });
  }
}

@Controller('api/v1/sales')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailSalesController {
  constructor(private readonly reads: RetailReadModels) {}

  @Get()
  list(@Identity() identity: RetailIdentity, @Query() query: SalesQuery) {
    return this.reads.sales(identity, query);
  }

  @Get([':id', ':id/receipt'])
  async detail(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const [sale] = await this.reads.sales(identity, {}, id);
    return sale;
  }
}

@Controller('api/v1')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailReportsController {
  constructor(private readonly reads: RetailReadModels) {}

  @Get('reports/summary')
  report(@Identity() identity: RetailIdentity, @Query() range: DateRange) {
    return this.reads.report(identity, range);
  }

  @Get('dashboard/summary')
  dashboard(@Identity() identity: RetailIdentity) {
    return this.reads.report(identity, {}, true);
  }

  @Get('dashboard/alerts')
  alerts(@Identity() identity: RetailIdentity) {
    return this.reads.alerts(identity);
  }
}
