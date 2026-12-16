import {
  BadRequestException,
  ForbiddenException,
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
import { IsDateString, IsOptional, IsUUID, Matches } from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { hasTenantPermission, requireTenantPermission } from '../database/tenant-authorization.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { ListQuery } from './catalog.js';
import { saleDetails } from './checkout.js';
import { businessDate, money } from './posting.js';
import { productThumbnail } from './product-details.js';
import { saleBalanceJoins, saleOutstanding } from './sale-balances.js';

class DateRange {
  @IsOptional() @IsDateString({ strict: true }) from?: string;
  @IsOptional() @IsDateString({ strict: true }) to?: string;
}

class SalesSummaryQuery extends DateRange {
  @IsOptional() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/) timeFrom?: string;
  @IsOptional() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/) timeTo?: string;
}

class DashboardScopeQuery extends SalesSummaryQuery {
  @IsOptional() @Matches(/^(all|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i) business?:string;
  @IsOptional() @Matches(/^(all|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i) branch?:string;
}

class SalesQuery extends ListQuery {
  @IsOptional() @IsDateString({ strict: true }) from?: string;
  @IsOptional() @IsDateString({ strict: true }) to?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() terminalId?: string;
}

const salesRevenueCodes = ['4100', '4110', '4120'];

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

function retailSalesActivity(
  businessId: string,
  branchId: string | string[],
  { gte, lte }: ReturnType<typeof dateFilter>,
  timeFilter = Prisma.empty,
) {
  const scopedDocuments = Prisma.sql`
    SELECT id, business_id, business_date, created_at, document_type
    FROM core.business_documents
    WHERE business_id=${businessId}::uuid AND branch_id IN (${Prisma.join((Array.isArray(branchId)?branchId:[branchId]).map(id=>Prisma.sql`${id}::uuid`))}) AND status='POSTED'
      AND (${gte ?? null}::date IS NULL OR business_date >= ${gte ?? null}::date)
      AND (${lte ?? null}::date IS NULL OR business_date <= ${lte ?? null}::date)
      ${timeFilter}`;
  return Prisma.sql`
    scoped_documents AS (${scopedDocuments}),
    sold AS (
      SELECT s.id, s.business_id, s.total, d.business_date, d.created_at
      FROM sales.sales s JOIN scoped_documents d ON d.id=s.document_id AND d.business_id=s.business_id
    ), returned AS (
      SELECT r.id, r.sale_id, r.business_id, r.total, d.business_date, d.created_at, d.document_type
      FROM returns.sales_returns r JOIN scoped_documents d ON d.id=r.document_id AND d.business_id=r.business_id
    ), returned_lines AS (
      SELECT i.sale_item_id, sum(i.quantity) AS quantity
      FROM returns.return_items i JOIN returned r ON r.id=i.return_id AND r.business_id=i.business_id
      GROUP BY i.sale_item_id
    ), bill_refunds AS (
      SELECT sale_id, sum(total) AS total FROM returned GROUP BY sale_id
    ), retained_bills AS (
      SELECT s.id, s.business_date, s.created_at, s.total - coalesce(r.total,0) AS remaining_value,
        count(*) FILTER (WHERE i.quantity > coalesce(q.quantity,0))::int AS remaining_lines
      FROM sold s JOIN sales.sale_items i ON i.sale_id=s.id AND i.business_id=s.business_id
      LEFT JOIN returned_lines q ON q.sale_item_id=i.id
      LEFT JOIN bill_refunds r ON r.sale_id=s.id
      GROUP BY s.id, s.business_date, s.created_at, s.total, r.total
    ), activity AS (
      SELECT s.business_date, s.created_at, s.total AS sales,
        (b.remaining_lines > 0)::int AS transactions,
        b.remaining_lines AS sale_lines,
        CASE WHEN b.remaining_lines > 0 THEN b.remaining_value ELSE 0 END AS retained_value
      FROM sold s JOIN retained_bills b ON b.id=s.id
      UNION ALL
      SELECT r.business_date, r.created_at, -r.total, 0, 0, 0 FROM returned r
    )`;
}

@Injectable()
export class RetailReadModels {
  constructor(private readonly db: DatabaseService) {}

  salesSummary(identity: RetailIdentity, query: SalesSummaryQuery) {
    const { businessId, branchId } = identity;
    const filter = dateFilter(query);
    const { timeFrom, timeTo } = query;
    if (timeFrom && timeTo && timeFrom > timeTo)
      throw new BadRequestException('Invalid time range');

    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.read');
      const { timezone } = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
        select: { timezone: true },
      });
      const localTime = Prisma.sql`to_char(created_at AT TIME ZONE ${timezone}, 'HH24:MI')`;
      const activity = retailSalesActivity(businessId, branchId, filter, Prisma.sql`
        ${timeFrom ? Prisma.sql`AND ${localTime} >= ${timeFrom}` : Prisma.empty}
        ${timeTo ? Prisma.sql`AND ${localTime} <= ${timeTo}` : Prisma.empty}
      `);
      const [summary] = await tx.$queryRaw<{
        netSales: string;
        transactionCount: number;
        averageSaleValue: string;
        returnCount: number;
      }[]>`
        WITH ${activity}
        SELECT coalesce(sum(sales),0)::text AS "netSales",
          coalesce(sum(transactions),0)::int AS "transactionCount",
          coalesce(round(sum(retained_value) / nullif(sum(transactions),0),4),0)::text AS "averageSaleValue",
          (SELECT count(*)::int FROM returned WHERE document_type <> 'SALE_CANCEL') AS "returnCount"
        FROM activity`;
      return summary;
    });
  }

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
          exchange_replacementSaleId_list: {
            select: {
              return: {
                select: {
                  total: true,
                  returnItem_returnId_list: {
                    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                    select: {
                      id: true,
                      quantity: true,
                      refund: true,
                      saleItem: { include: saleDetails.saleItem_saleId_list.include },
                    },
                  },
                },
              },
            },
          },
          salesReturn_saleId_list: {
            where: { document: { status: 'POSTED' } },
            include: {
              document: { select: { documentType: true } },
              returnItem_returnId_list: { select: { saleItemId: true, quantity: true } },
            },
          },
        },
        take: id ? 1 : 50,
        orderBy: { id: 'desc' },
      });
      if (id && !rows.length) throw new NotFoundException('Sale unavailable');
      const customerSaleIds = rows.filter(row => row.customerId).map(row => Prisma.sql`${row.id}::uuid`);
      const balances = customerSaleIds.length ? await tx.$queryRaw<{ id: string; outstanding: string }[]>`
        SELECT s.id, ${saleOutstanding} AS outstanding
        FROM sales.sales s
        JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
        ${saleBalanceJoins}
        WHERE s.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid
          AND s.id IN (${Prisma.join(customerSaleIds)})` : [];
      const outstandingBySale = new Map(balances.map(row => [row.id, row.outstanding]));
      return rows.map(row => ({ ...row, outstanding: outstandingBySale.get(row.id) ?? '0' }));
    });
  }

  report(identity: RetailIdentity, range: SalesSummaryQuery, today = false, authorizedBranches?:string[]) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      const branchIds=authorizedBranches??[branchId];
      if(!branchIds.length)throw new ForbiddenException('Permission denied');
      for(const id of branchIds)await requireTenantPermission(tx,{userId:identity.userId,businessId,branchId:id},'reports.read');
      const branchSql=Prisma.join(branchIds.map(id=>Prisma.sql`${id}::uuid`));
      const fullBusinessAccess=await hasTenantPermission(tx,{userId:identity.userId,businessId},'reports.read');
      let filter = dateFilter(range);
      const { timezone } = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
        select: { timezone: true },
      });
      if (today) {
        const date = businessDate(timezone, new Date());
        filter = { gte: date, lte: date };
      }
      if(range.timeFrom&&range.timeTo&&range.timeFrom>range.timeTo)throw new BadRequestException('Invalid time range');
      const hasTime=!!(range.timeFrom||range.timeTo);
      const timeClause=(clock:Prisma.Sql)=>Prisma.sql`AND (${range.timeFrom??null}::text IS NULL OR ${clock} >= ${range.timeFrom??null}) AND (${range.timeTo??null}::text IS NULL OR ${clock} <= ${range.timeTo??null})`;
      const timeIds=hasTime?await tx.$queryRaw<{id:string}[]>`SELECT id FROM core.business_documents WHERE business_id=${businessId}::uuid AND branch_id IN (${branchSql}) AND status='POSTED' AND (${filter.gte??null}::date IS NULL OR business_date>=${filter.gte??null}::date) AND (${filter.lte??null}::date IS NULL OR business_date<=${filter.lte??null}::date) ${timeClause(Prisma.sql`to_char(created_at AT TIME ZONE ${timezone}, 'HH24:MI')`)}`:[];
      const document = {
        ...(hasTime?{id:{in:timeIds.map(row=>row.id)}}:{}),
        businessId,
        branchId:{in:branchIds},
        status: 'POSTED',
        businessDate: filter,
      };
      const sales = await tx.sale.aggregate({
        where: { businessId, document },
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
      const salesRevenue = trialBalance
        .filter((line) => salesRevenueCodes.includes(line.code))
        .reduce((sum, line) => sum.plus(line.credit).minus(line.debit), money(0));
      const cost = trialBalance.find((line) => line.code === '5000');
      const costOfGoodsSold = cost ? cost.debit.minus(cost.credit) : money(0);
      const position = await tx.journalLine.groupBy({
        by: ['accountId'],
        where: {
          businessId,
          entry: {
            status: 'POSTED',
            document: {
              businessId,branchId:{in:branchIds},status:"POSTED",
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
      const positionSums = new Map(position.map(row => [row.accountId, row._sum]));
      const accountBalances = positionAccounts.map(account => {
        const balance = positionSums.get(account.id);
        return {
          code: account.code, name: account.name, accountType: account.accountType,
          net: (balance?.debit ?? money(0)).minus(balance?.credit ?? 0),
        };
      }).sort((a, b) => a.code.localeCompare(b.code));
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
      const salesActivity = retailSalesActivity(businessId, branchIds, filter,hasTime?timeClause(Prisma.sql`to_char(created_at AT TIME ZONE ${timezone}, 'HH24:MI')`):Prisma.empty);
      const [newCustomers] = await tx.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM customer.customers c
        WHERE c.business_id=${businessId}::uuid
          AND NOT EXISTS (SELECT 1 FROM ownership.family_members f WHERE f.customer_id=c.id AND f.business_id=c.business_id)
          AND (${gte ?? null}::date IS NULL OR (c.created_at AT TIME ZONE ${timezone})::date >= ${gte ?? null}::date)
          AND (${lte ?? null}::date IS NULL OR (c.created_at AT TIME ZONE ${timezone})::date <= ${lte ?? null}::date) ${hasTime?timeClause(Prisma.sql`to_char(c.created_at AT TIME ZONE ${timezone}, 'HH24:MI')`):Prisma.empty}`;
      const [inventory] = await tx.$queryRaw<{ value: string }[]>`
        SELECT coalesce(sum(b.quantity*b.average_cost),0)::text AS value
        FROM inventory.stock_balances b JOIN core.warehouses w ON w.id=b.warehouse_id AND w.business_id=b.business_id
        WHERE b.business_id=${businessId}::uuid AND w.branch_id IN (${branchSql})`;
      const cashFlowByDocument = await tx.$queryRaw<
        { documentType: string; received: string; paid: string }[]
      >`
        SELECT d.document_type AS "documentType",
          coalesce(sum(f.amount_delta) FILTER (WHERE f.amount_delta>0),0)::text AS received,
          coalesce(-sum(f.amount_delta) FILTER (WHERE f.amount_delta<0),0)::text AS paid
        FROM finance.financial_entrys f JOIN core.business_documents d ON d.id=f.document_id AND d.business_id=f.business_id
        WHERE f.business_id=${businessId}::uuid AND d.branch_id IN (${branchSql}) AND d.status='POSTED'
          AND (${gte ?? null}::date IS NULL OR d.business_date >= ${gte ?? null}::date)
          AND (${lte ?? null}::date IS NULL OR d.business_date <= ${lte ?? null}::date)
        ${hasTime?timeClause(Prisma.sql`to_char(d.created_at AT TIME ZONE ${timezone}, 'HH24:MI')`):Prisma.empty}
        GROUP BY d.document_type ORDER BY d.document_type`;
      const salesDays = await tx.$queryRaw<
        { date: string; transactions: number; sales: string; saleLines: number; retainedValue: string }[]
      >`
        WITH ${salesActivity}
        SELECT business_date::text AS date, sum(transactions)::int AS transactions,
          sum(sales)::text AS sales, sum(sale_lines)::int AS "saleLines",
          sum(retained_value)::text AS "retainedValue"
        FROM activity GROUP BY business_date ORDER BY business_date DESC`;
      const salesTrend = salesDays.slice(0, 366).map(({ date, transactions, sales }) => ({ date, transactions, sales }));
      const saleBucket = today
        ? Prisma.sql`to_char(date_trunc('hour', s.created_at AT TIME ZONE ${timezone}), 'YYYY-MM-DD"T"HH24:MI:SS')`
        : Prisma.sql`s.business_date::text`;
      const salesByOriginalTime = await tx.$queryRaw<{ bucket: string; sales: string }[]>`
        WITH ${salesActivity}
        SELECT ${saleBucket} AS bucket, sum(s.total - coalesce(refunds.total,0))::text AS sales
        FROM sold s
        LEFT JOIN LATERAL (
          SELECT sum(r.total) AS total
          FROM returns.sales_returns r
          JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id
          WHERE r.sale_id=s.id AND r.business_id=s.business_id
            AND d.branch_id IN (${branchSql}) AND d.status='POSTED'
        ) refunds ON true
        GROUP BY 1 ORDER BY bucket DESC LIMIT 366`;
      const transactionCount = salesDays.reduce((total, row) => total + row.transactions, 0);
      const saleLineCount = salesDays.reduce((total, row) => total + row.saleLines, 0);
      const netSales = salesDays.reduce((total, row) => total.plus(row.sales), money(0));
      const retainedTotal = salesDays.reduce((total, row) => total.plus(row.retainedValue), money(0));
      const categorySales = await tx.$queryRaw<
        {
          id: string | null;
          name: string | null;
          sales: string;
          cost: string;
        }[]
      >`
        WITH ${salesActivity}, category_activity AS (
          SELECT i.variant_id, i.business_id, i.total AS sales, i.total_cost AS cost
          FROM sales.sale_items i JOIN sold s ON s.id=i.sale_id AND s.business_id=i.business_id
          UNION ALL
          SELECT i.variant_id, i.business_id, -ri.refund, CASE WHEN ri.disposition='RESTOCK' THEN -ri.cost ELSE 0 END
          FROM returns.return_items ri JOIN returned r ON r.id=ri.return_id AND r.business_id=ri.business_id
          JOIN sales.sale_items i ON i.id=ri.sale_item_id AND i.business_id=ri.business_id
        )
        SELECT c.id, c.name, sum(i.sales)::text AS sales, sum(i.cost)::text AS cost
        FROM category_activity i
        JOIN catalog.variants v ON v.id=i.variant_id AND v.business_id=i.business_id
        JOIN catalog.products p ON p.id=v.product_id AND p.business_id=v.business_id
        LEFT JOIN catalog.categorys c ON c.id=p.category_id AND c.business_id=p.business_id
        GROUP BY c.id, c.name HAVING sum(i.sales) <> 0
        ORDER BY sum(i.sales) DESC, c.id LIMIT 100`;
      const profitTrend = await tx.$queryRaw<{ date: string; profit: string }[]>`
        SELECT d.business_date::text AS date, sum(l.credit-l.debit)::text AS profit
        FROM accounting.journal_lines l
        JOIN accounting.journal_entrys e ON e.id=l.entry_id AND e.business_id=l.business_id AND e.status='POSTED'
        JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id
        JOIN core.business_documents d ON d.id=e.document_id AND d.business_id=e.business_id
        WHERE l.business_id=${businessId}::uuid AND d.branch_id IN (${branchSql}) AND d.status='POSTED'
          AND (a.code IN (${Prisma.join(salesRevenueCodes)}) OR a.code='5000')
          AND (${gte ?? null}::date IS NULL OR d.business_date >= ${gte ?? null}::date)
          AND (${lte ?? null}::date IS NULL OR d.business_date <= ${lte ?? null}::date)
        ${hasTime?timeClause(Prisma.sql`to_char(d.created_at AT TIME ZONE ${timezone}, 'HH24:MI')`):Prisma.empty}
        GROUP BY d.business_date ORDER BY d.business_date DESC LIMIT 366`;
      const hourlyTrend = (today || (filter.gte && filter.lte && filter.gte.getTime() === filter.lte.getTime())) ? await tx.$queryRaw<
        { hour: string; transactions: number; sales: string; profit: string }[]
      >`
        WITH ${salesActivity}, documents AS (
          SELECT id, business_id, date_trunc('hour', created_at AT TIME ZONE ${timezone}) AS hour
          FROM scoped_documents
        ), sales_by_hour AS (
          SELECT date_trunc('hour', created_at AT TIME ZONE ${timezone}) AS hour,
            sum(transactions)::int AS transactions, sum(sales) AS sales
          FROM activity GROUP BY 1
        ), profit_by_hour AS (
          SELECT d.hour, sum(l.credit-l.debit) AS profit
          FROM documents d
          JOIN accounting.journal_entrys e ON e.document_id=d.id AND e.business_id=d.business_id AND e.status='POSTED'
          JOIN accounting.journal_lines l ON l.entry_id=e.id AND l.business_id=e.business_id
          JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id
          WHERE a.code IN (${Prisma.join(salesRevenueCodes)}) OR a.code='5000'
          GROUP BY d.hour
        )
        SELECT to_char(coalesce(s.hour,p.hour),'YYYY-MM-DD"T"HH24:MI:SS') AS hour,
          coalesce(s.transactions,0) AS transactions, coalesce(s.sales,0)::text AS sales,
          coalesce(p.profit,0)::text AS profit
        FROM sales_by_hour s FULL JOIN profit_by_hour p ON p.hour=s.hour ORDER BY hour` : [];
      return {
        transactionCount,
        saleLineCount,
        newCustomerCount: authorizedBranches&&!fullBusinessAccess?null:newCustomers.count,
        retainedTotal,
        sales: sales._sum,
        netSales,
        averageSaleValue: transactionCount ? money(retainedTotal.div(transactionCount)) : money(0),
        revenue,
        costOfGoodsSold,
        expenses,
        grossProfit: salesRevenue.minus(costOfGoodsSold),
        salesRevenue,
        netProfit: revenue.minus(expenses),
        trialBalance,
        balanceSheet,
        accountBalances,
        cashFlow,
        cashFlowByDocument,
        currentInventoryValue: inventory.value,
        salesTrend,
        salesByOriginalTime,
        profitTrend,
        hourlyTrend,
        categorySales,
      };
    });
  }

  alerts(identity: RetailIdentity, authorizedBranches?:string[]) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      const branchIds=authorizedBranches??[branchId];
      if(!branchIds.length)throw new ForbiddenException('Permission denied');
      for(const id of branchIds)await requireTenantPermission(tx,{userId:identity.userId,businessId,branchId:id},'reports.read');
      const branchSql=Prisma.join(branchIds.map(id=>Prisma.sql`${id}::uuid`));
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
          productId: string;
          productName: string;
          variantName: string | null;
          sku: string;
          warehouseName: string;
          reorderLevel: string | null;
        }[]
      >`
        SELECT b.id, b.variant_id AS "variantId", b.warehouse_id AS "warehouseId",
          p.id AS "productId", p.name AS "productName", v.display_name AS "variantName", v.sku, w.name AS "warehouseName",
          (b.quantity-b.reserved)::text AS available, b.reorder_level::text AS "reorderLevel"
        FROM inventory.stock_balances b JOIN core.warehouses w ON w.id=b.warehouse_id AND w.business_id=b.business_id
        JOIN catalog.variants v ON v.id=b.variant_id AND v.business_id=b.business_id AND v.active
        JOIN catalog.products p ON p.id=v.product_id AND p.business_id=v.business_id AND p.active
        WHERE b.business_id=${businessId}::uuid AND w.branch_id IN (${branchSql})
          AND (b.quantity=b.reserved OR b.quantity-b.reserved <= b.reorder_level)
        ORDER BY b.quantity-b.reserved, b.id LIMIT 100`;
      const products = stockAlerts.length
        ? await tx.product.findMany({
            where: { businessId, id: { in: [...new Set(stockAlerts.map(alert => alert.productId))] } },
            select: { id: true, images: productThumbnail },
          })
        : [];
      const thumbnails = new Map(products.map(product => [product.id, product.images[0]?.fileId]));
      const registers = await tx.cashRegister.findMany({
        where: { businessId, branchId:{in:branchIds}, active: true },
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
        WHERE m.business_id=${businessId}::uuid AND w.branch_id IN (${branchSql})
          AND b.expiry_date <= ${date}::date + 30
        GROUP BY b.id, m.warehouse_id, b.variant_id, b.expiry_date
        HAVING sum(m.quantity_delta)>0 ORDER BY b.expiry_date, b.id, m.warehouse_id LIMIT 100`;
      return {
        stockAlerts: stockAlerts.map(({ productId, ...alert }) => ({
          ...alert,
          thumbnailId: thumbnails.get(productId),
        })),
        registers,
        batchAlerts,
      };
    });
  }
  dashboardScopes(identity:RetailIdentity) {
    return this.db.transaction(async tx=>{
      const branches=await tx.branch.findMany({where:{business:{membership_businessId_list:{some:{userId:identity.userId,active:true}}}},select:{id:true,name:true,businessId:true,business:{select:{id:true,displayName:true,currency:true}}},orderBy:{name:'asc'}});
      const result=new Map<string,{id:string;name:string;currency:string;branches:{id:string;name:string}[]}>();
      for(const branch of branches){
        if(!await hasTenantPermission(tx,{userId:identity.userId,businessId:branch.businessId,branchId:branch.id},'reports.read'))continue;
        const group=result.get(branch.businessId)??{id:branch.businessId,name:branch.business.displayName,currency:branch.business.currency,branches:[]};
        group.branches.push({id:branch.id,name:branch.name});result.set(group.id,group);
      }
      return {businesses:[...result.values()],currentBusiness:identity.businessId,currentBranch:identity.branchId};
    });
  }

  async scopedDashboard(identity:RetailIdentity, query:DashboardScopeQuery, alertsOnly=false){
    const scopes=await this.dashboardScopes(identity);
    const business=query.business??identity.businessId,branch=query.branch??(business===identity.businessId?identity.branchId:'all');
    if(business==='all'&&branch!=='all')throw new BadRequestException('Select a business first');
    const groups=scopes.businesses.filter(item=>business==='all'||item.id===business).map(item=>({...item,branches:item.branches.filter(b=>branch==='all'||b.id===branch)})).filter(item=>item.branches.length);
    if(!groups.length)throw new ForbiddenException('Permission denied');
    if(!alertsOnly&&new Set(groups.map(g=>g.currency)).size>1)throw new BadRequestException('Select businesses with the same reporting currency');
    const selected=groups.map(g=>({group:g,identity:{...identity,businessId:g.id,branchId:g.branches[0].id},ids:g.branches.map(b=>b.id)}));
    if(alertsOnly){
      const results=await Promise.all(selected.map(async x=>({group:x.group,data:await this.alerts(x.identity,x.ids)})));
      return {stockAlerts:results.flatMap(x=>x.data.stockAlerts.map(row=>({...row,thumbnailId:x.group.id===identity.businessId?row.thumbnailId:undefined,warehouseName:groups.length>1?x.group.name+' · '+row.warehouseName:row.warehouseName})))};
    }
    const rows=await Promise.all(selected.map(x=>this.report(x.identity,query,false,x.ids)));
    const sum=(key:'netSales'|'grossProfit'|'salesRevenue'|'retainedTotal')=>rows.reduce((v,row)=>v.plus(row[key]),money(0));
    const transactionCount=rows.reduce((v,row)=>v+row.transactionCount,0);
    const days=new Map<string,{date:string;transactions:number;sales:Prisma.Decimal}>();
    const profits=new Map<string,Prisma.Decimal>();
    const categories=new Map<string,{id:string;name:string|null;sales:Prisma.Decimal}>();
    for(const row of rows){
      for(const day of row.salesTrend){const old=days.get(day.date)??{date:day.date,transactions:0,sales:money(0)};old.transactions+=day.transactions;old.sales=old.sales.plus(day.sales);days.set(day.date,old);}
      for(const day of row.profitTrend)profits.set(day.date,(profits.get(day.date)??money(0)).plus(day.profit));
      for(const category of row.categorySales){const name=category.name??'Uncategorized';const old=categories.get(name)??{id:name,name:category.name,sales:money(0)};old.sales=old.sales.plus(category.sales);categories.set(name,old);}
    }
    const salesTrend=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(row=>({...row,sales:row.sales.toString()}));
    return {currency:groups[0].currency,transactionCount,saleLineCount:rows.reduce((v,row)=>v+row.saleLineCount,0),newCustomerCount:rows.some(row=>row.newCustomerCount==null)?null:rows.reduce((v,row)=>v+(row.newCustomerCount??0),0),netSales:sum('netSales').toString(),grossProfit:sum('grossProfit').toString(),salesRevenue:sum('salesRevenue').toString(),averageSaleValue:transactionCount?sum('retainedTotal').div(transactionCount).toString():'0',salesTrend,salesByOriginalTime:[],hourlyTrend:[],profitTrend:[...profits].map(([date,profit])=>({date,profit:profit.toString()})),categorySales:[...categories.values()].map(row=>({...row,sales:row.sales.toString()}))};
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

  @Get('summary')
  summary(@Identity() identity: RetailIdentity, @Query() query: SalesSummaryQuery) {
    return this.reads.salesSummary(identity, query);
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
  report(@Identity() identity: RetailIdentity, @Query() range: SalesSummaryQuery) {
    return this.reads.report(identity, range);
  }

  @Get('dashboard/scopes')
  scopes(@Identity() identity:RetailIdentity){return this.reads.dashboardScopes(identity);}

  @Get('dashboard/scoped-summary')
  scopedSummary(@Identity() identity:RetailIdentity,@Query() query:DashboardScopeQuery){return this.reads.scopedDashboard(identity,query);}

  @Get('dashboard/scoped-alerts')
  scopedAlerts(@Identity() identity:RetailIdentity,@Query() query:DashboardScopeQuery){return this.reads.scopedDashboard(identity,query,true);}

  @Get('dashboard/summary')
  dashboard(@Identity() identity: RetailIdentity) {
    return this.reads.report(identity, {}, true);
  }

  @Get('dashboard/alerts')
  alerts(@Identity() identity: RetailIdentity) {
    return this.reads.alerts(identity);
  }
}
