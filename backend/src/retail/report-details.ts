import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsIn, IsOptional, Matches } from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import {
  hasTenantPermission,
  requireTenantPermission,
} from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { businessDate, money } from './posting.js';
import { saleBalanceJoins, saleOutstanding } from './sale-balances.js';

const sections = [
  'sales',
  'inventory',
  'purchases',
  'customers',
  'suppliers',
  'financial',
  'audit',
] as const;
type Section = (typeof sections)[number];
class ReportQuery {
  @IsIn(sections) section: Section;
  @IsIn(['today', 'week', 'month', 'last', 'all', 'custom']) period: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
  @IsOptional() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/) timeFrom?: string;
  @IsOptional() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/) timeTo?: string;
}

function reportDates(today: Date, query: ReportQuery) {
  const date = (value: Date) => value.toISOString().slice(0, 10);
  const end = date(today);
  const start = new Date(today);
  switch (query.period) {
    case 'today':
      return { from: end, to: end };
    case 'week':
      start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
      return { from: date(start), to: end };
    case 'month':
      start.setUTCDate(1);
      return { from: date(start), to: end };
    case 'last':
      start.setUTCDate(0);
      const last = date(start);
      start.setUTCDate(1);
      return { from: date(start), to: last };
    case 'custom': {
      const valid = (input?: string) => {
        const parsed = new Date(`${input}T00:00:00.000Z`);
        return Number.isFinite(parsed.getTime()) && date(parsed) === input;
      };
      if (
        !query.from ||
        !query.to ||
        !valid(query.from) ||
        !valid(query.to) ||
        query.from > query.to ||
        query.to > end
      )
        throw new BadRequestException(
          'Select a valid business date range through today',
        );
      return { from: query.from, to: query.to };
    }
    default:
      return { from: null, to: end };
  }
}

class SalesOverviewQuery extends ReportQuery {
  @IsOptional() @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i) business?: string;
  @IsOptional() @Matches(/^(all|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i) branch?: string;
  @IsOptional() @Matches(/^(all|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i) terminal?: string;
}

const comparisonModes=['monthly','yearly','business','branch','terminal'] as const;
class SalesComparisonQuery extends SalesOverviewQuery {
  @IsIn(comparisonModes) mode: (typeof comparisonModes)[number];
}

class PurchaseOverviewQuery extends ReportQuery {
  @IsOptional() @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i) business?: string;
  @IsOptional() @Matches(/^(all|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i) branch?: string;
}

class InventoryOverviewQuery extends ReportQuery {
  @IsOptional() @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i) business?: string;
  @IsOptional() @Matches(/^(all|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i) branch?: string;
  @IsOptional() @Matches(/^(all|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i) warehouse?: string;
}

type Row = Record<string, string | number | null>;
type Rows = Record<string, Row[]>;
type ReportRange = ReturnType<typeof reportDates>;

function precedingPeriod(range: ReportRange, period: string) {
  if (!range.from) return null;
  const first = new Date(range.from);
  const last = new Date(range.to);
  const day = 86_400_000;
  const format = (date: Date) => date.toISOString().slice(0, 10);
  if (period === 'month' || period === 'last') {
    const monthEnd = new Date(first.getTime() - day);
    const monthStart = new Date(monthEnd);
    monthStart.setUTCDate(1);
    const comparisonEnd = new Date(monthEnd);
    if (period === 'month') {
      comparisonEnd.setUTCDate(
        Math.min(last.getUTCDate(), monthEnd.getUTCDate()),
      );
    }
    return { from: format(monthStart), to: format(comparisonEnd) };
  }
  const offset =
    period === 'week' ? 7 * day : last.getTime() - first.getTime() + day;
  return {
    from: format(new Date(first.getTime() - offset)),
    to: format(new Date(last.getTime() - offset)),
  };
}

@Injectable()
export class RetailReportDetails {
  constructor(private readonly db: DatabaseService) {}

  salesScopes(identity: RetailIdentity) {
    return this.db.transaction(async tx => {
      const branches = await tx.branch.findMany({
        where: {business:{membership_businessId_list:{some:{userId:identity.userId,active:true}}}},
        select:{id:true,name:true,businessId:true,business:{select:{id:true,displayName:true,currency:true}},
          terminal_branchId_list:{select:{id:true,code:true,name:true},orderBy:{code:'asc'}}},
        orderBy:{name:'asc'},
      });
      const businesses = new Map<string,{id:string;name:string;currency:string;branches:{id:string;name:string;terminals:{id:string;code:string;name:string}[]}[]}>();
      for(const branch of branches){
        if(!await hasTenantPermission(tx,{userId:identity.userId,businessId:branch.businessId,branchId:branch.id},'reports.read'))continue;
        const group=businesses.get(branch.businessId)??{id:branch.businessId,name:branch.business.displayName,currency:branch.business.currency,branches:[]};
        group.branches.push({id:branch.id,name:branch.name,terminals:branch.terminal_branchId_list});
        businesses.set(group.id,group);
      }
      return {businesses:[...businesses.values()],currentBusiness:identity.businessId,currentBranch:identity.branchId};
    });
  }

  async salesComparison(identity: RetailIdentity, query: SalesComparisonQuery) {
    if(query.section!=='sales'||query.period!=='custom')throw new BadRequestException('A bounded sales comparison period is required');
    const scopes=await this.salesScopes(identity);
    const selected=scopes.businesses.find(b=>b.id===(query.business??identity.businessId));
    if(!selected)throw new ForbiddenException('Permission denied');
    const branch=query.branch??(selected.id===identity.businessId?identity.branchId:'all'),terminal=query.terminal??'all';
    const selectedBranches=selected.branches.filter(b=>branch==='all'||b.id===branch);
    if(!selectedBranches.length||(terminal!=='all'&&!selectedBranches.some(b=>b.terminals.some(t=>t.id===terminal))))throw new ForbiddenException('Permission denied');
    const temporal=query.mode==='monthly'||query.mode==='yearly';
    return this.db.transaction(async tx=>{
      const {timezone,currency}=await tx.business.findUniqueOrThrow({where:{id:selected.id},select:{timezone:true,currency:true}});
      const range=reportDates(businessDate(timezone,new Date()),query);
      if(!range.from)throw new BadRequestException('Select a bounded comparison period');
      const duration=Date.parse(range.to)-Date.parse(range.from);
      if(duration>366*86400000*(query.mode==='monthly'?2:10))throw new BadRequestException('Comparison period is too long');
      const compareBusinesses=query.mode==='business'?scopes.businesses.filter(b=>b.currency===currency):[selected];
      const excludedBusinesses=query.mode==='business'?scopes.businesses.length-compareBusinesses.length:0;
      const points:{label:string;value:string}[]=[];
      for(const business of compareBusinesses){
        const branches=query.mode==='business'||query.mode==='branch'?business.branches:selectedBranches;
        for(const b of branches)await requireTenantPermission(tx,{businessId:business.id,userId:identity.userId,branchId:b.id},'reports.read');
        const ids=Prisma.join(branches.map(b=>Prisma.sql`${b.id}::uuid`));
        const onlyTerminal=temporal&&terminal!=='all'?terminal:null;
        const scope=Prisma.sql`d.business_id=${business.id}::uuid AND d.branch_id IN (${ids}) AND d.status='POSTED'
          AND d.business_date>=${range.from}::date AND d.business_date<=${range.to}::date
          AND (${onlyTerminal}::uuid IS NULL OR d.terminal_id=${onlyTerminal}::uuid)`;
        const activity=Prisma.sql`SELECT d.business_date,d.branch_id,d.terminal_id,s.total AS amount FROM sales.sales s
          JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id WHERE ${scope}
          UNION ALL SELECT d.business_date,d.branch_id,d.terminal_id,-r.total FROM returns.sales_returns r
          JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id WHERE ${scope}`;
        if(temporal){
          const grain=query.mode==='monthly'?'month':'year',format=query.mode==='monthly'?'YYYY-MM':'YYYY',step=query.mode==='monthly'?'1 month':'1 year';
          const rows=await tx.$queryRaw<{label:string;value:string}[]>`WITH grouped AS (
            SELECT date_trunc(${grain}::text,business_date::timestamp) AS bucket,sum(amount) AS total FROM (${activity}) a GROUP BY 1
          ) SELECT to_char(period.bucket,${format}::text) AS label,coalesce(g.total,0)::text AS value
          FROM generate_series(date_trunc(${grain}::text,${range.from}::date::timestamp),date_trunc(${grain}::text,${range.to}::date::timestamp),${step}::interval) period(bucket)
          LEFT JOIN grouped g ON g.bucket=period.bucket ORDER BY period.bucket`;
          points.push(...rows);
        }else if(query.mode==='business'){
          const rows=await tx.$queryRaw<{value:string}[]>`SELECT coalesce(sum(amount),0)::text AS value FROM (${activity}) a`;
          points.push({label:business.name,value:rows[0].value});
        }else if(query.mode==='branch'){
          const rows=await tx.$queryRaw<{id:string;value:string}[]>`SELECT branch_id::text AS id,sum(amount)::text AS value FROM (${activity}) a GROUP BY branch_id`;
          const totals=new Map(rows.map(r=>[r.id,r.value]));
          points.push(...branches.map(b=>({label:b.name,value:totals.get(b.id)??'0'})));
        }else{
          const rows=await tx.$queryRaw<{id:string|null;value:string}[]>`SELECT terminal_id::text AS id,sum(amount)::text AS value FROM (${activity}) a GROUP BY terminal_id`;
          const totals=new Map(rows.map(r=>[r.id,r.value]));
          const terminals=branches.flatMap(b=>b.terminals.map(t=>({id:t.id,label:branches.length>1?b.name+' · '+t.code:t.code})));
          points.push(...terminals.map(t=>({label:t.label,value:totals.get(t.id)??'0'})));
          const unassigned=rows.filter(r=>!terminals.some(t=>t.id===r.id));
          if(unassigned.length)points.push({label:'Unassigned terminal',value:unassigned.reduce((sum,r)=>sum.plus(money(r.value)),money(0)).toString()});
        }
      }
      if(!temporal)points.sort((a,b)=>money(b.value).comparedTo(money(a.value)));
      return {mode:query.mode,currency,range,points,excludedBusinesses};
    });
  }

  async salesOverview(identity: RetailIdentity, query: SalesOverviewQuery) {
    if(query.section!=='sales')throw new BadRequestException('Sales report required');
    if(query.timeFrom&&query.timeTo&&query.timeFrom>query.timeTo)throw new BadRequestException('Invalid time range');
    const scopes=await this.salesScopes(identity);
    const businessId=query.business??identity.businessId;
    const business=scopes.businesses.find(b=>b.id===businessId);
    const branch=query.branch??(businessId===identity.businessId?identity.branchId:'all');
    const branches=business?.branches.filter(b=>branch==='all'||b.id===branch)??[];
    const terminal=query.terminal??'all';
    if(!business||!branches.length||
      (terminal!=='all'&&!branches.some(b=>b.terminals.some(t=>t.id===terminal))))throw new ForbiddenException('Permission denied');
    return this.db.transaction(async tx=>{
      for(const b of branches)await requireTenantPermission(tx,{businessId,userId:identity.userId,branchId:b.id},'reports.read');
      const {timezone,currency}=await tx.business.findUniqueOrThrow({where:{id:businessId},select:{timezone:true,currency:true}});
      const today=businessDate(timezone,new Date()),range=reportDates(today,query),priorRange=precedingPeriod(range,query.period);
      const ids=Prisma.join(branches.map(b=>Prisma.sql`${b.id}::uuid`));
      const scope=(r:ReportRange)=>Prisma.sql`d.business_id=${businessId}::uuid AND d.branch_id IN (${ids}) AND d.status='POSTED'
        AND (${terminal==='all'?null:terminal}::uuid IS NULL OR d.terminal_id=${terminal==='all'?null:terminal}::uuid)
        AND (${r.from}::date IS NULL OR d.business_date>=${r.from}::date) AND d.business_date<=${r.to}::date
        AND (${query.timeFrom??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone},'HH24:MI')>=${query.timeFrom??null})
        AND (${query.timeTo??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone},'HH24:MI')<=${query.timeTo??null})`;
      const activity=(r:ReportRange)=>Prisma.sql`
        SELECT d.business_date,d.branch_id,d.terminal_id,s.customer_id, s.total AS amount, 1 AS invoices, s.discount AS discount, 0::numeric AS refunds
          FROM sales.sales s JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id WHERE ${scope(r)}
        UNION ALL SELECT d.business_date,d.branch_id,d.terminal_id,s.customer_id,-r.total,0,0,r.total
          FROM returns.sales_returns r JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id
          JOIN sales.sales s ON s.id=r.sale_id AND s.business_id=r.business_id WHERE ${scope(r)}`;
      const items=Prisma.sql`
        SELECT i.variant_id,i.product_unit_id,i.name_snapshot,i.quantity,i.total,i.tax,i.total_cost AS cost,false AS unknown_tax
          FROM sales.sale_items i JOIN sales.sales s ON s.id=i.sale_id AND s.business_id=i.business_id
          JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id WHERE ${scope(range)}
        UNION ALL SELECT i.variant_id,i.product_unit_id,i.name_snapshot,-ri.quantity,-ri.refund,0,
          CASE WHEN ri.disposition='RESTOCK' THEN -ri.cost ELSE 0 END, i.tax<>0
          FROM returns.return_items ri JOIN returns.sales_returns r ON r.id=ri.return_id AND r.business_id=ri.business_id
          JOIN sales.sale_items i ON i.id=ri.sale_item_id AND i.business_id=ri.business_id
          JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id WHERE ${scope(range)}`;
      const [totals,prior,ledger,products,nonMoving,categorySales,payments,credit,days,creditRows,saleLines,memberStats,branchSales,terminalSales,customerTypes]=await Promise.all([
        tx.$queryRaw<{netSales:string;discount:string;refunds:string;transactionCount:number;grossSales:string}[]>`
          SELECT coalesce(sum(amount),0)::text AS "netSales",coalesce(sum(discount),0)::text AS discount,
            coalesce(sum(refunds),0)::text AS refunds,coalesce(sum(invoices),0)::int AS "transactionCount",
            coalesce(sum(amount+refunds+discount),0)::text AS "grossSales" FROM (${activity(range)}) a`,
        priorRange?tx.$queryRaw<{sales:string}[]>`SELECT coalesce(sum(amount),0)::text AS sales FROM (${activity(priorRange)}) a`:Promise.resolve([]),
        tx.$queryRaw<{revenue:string;salesRevenue:string;costOfGoodsSold:string;expenses:string}[]>`
          SELECT coalesce(sum(l.credit-l.debit) FILTER(WHERE a.account_type='REVENUE'),0)::text AS revenue,
            coalesce(sum(l.credit-l.debit) FILTER(WHERE a.code IN ('4100','4110','4120')),0)::text AS "salesRevenue",
            coalesce(sum(l.debit-l.credit) FILTER(WHERE a.code='5000'),0)::text AS "costOfGoodsSold",
            coalesce(sum(l.debit-l.credit) FILTER(WHERE a.account_type='EXPENSE'),0)::text AS expenses
          FROM accounting.journal_lines l JOIN accounting.journal_entrys e ON e.id=l.entry_id AND e.business_id=l.business_id AND e.status='POSTED'
          JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id
          JOIN core.business_documents d ON d.id=e.document_id AND d.business_id=e.business_id WHERE ${scope(range)}`,
        tx.$queryRaw<Row[]>`WITH sold AS (${items})
          SELECT max(s.name_snapshot) AS product,u.name AS unit,sum(s.quantity)::text AS quantity,sum(s.total)::text AS total,
            CASE WHEN bool_or(s.unknown_tax) THEN NULL ELSE sum(s.total-s.tax-s.cost)::text END AS profit
          FROM sold s JOIN catalog.product_units pu ON pu.id=s.product_unit_id AND pu.business_id=${businessId}::uuid
          JOIN catalog.units u ON u.id=pu.unit_id AND u.business_id=pu.business_id
          GROUP BY s.variant_id,s.product_unit_id,u.name HAVING sum(s.quantity)<>0 OR sum(s.total)<>0
          ORDER BY sum(s.total) DESC,max(s.name_snapshot),s.variant_id,s.product_unit_id`,
        tx.$queryRaw<Row[]>`WITH sold AS (${items}), available AS (
          SELECT b.variant_id,sum(b.quantity-b.reserved) AS quantity FROM inventory.stock_balances b
          JOIN core.warehouses w ON w.id=b.warehouse_id AND w.business_id=b.business_id
          WHERE b.business_id=${businessId}::uuid AND w.branch_id IN (${ids}) GROUP BY b.variant_id HAVING sum(b.quantity-b.reserved)>0
        ) SELECT p.name||CASE WHEN v.display_name IS NULL OR v.display_name=p.name THEN '' ELSE ' · '||v.display_name END AS product,
          u.name AS unit,available.quantity::text AS quantity,'0' AS total FROM available
          JOIN catalog.variants v ON v.id=available.variant_id AND v.business_id=${businessId}::uuid AND v.active
          JOIN catalog.products p ON p.id=v.product_id AND p.business_id=v.business_id AND p.active
          JOIN catalog.units u ON u.id=v.base_unit_id AND u.business_id=v.business_id
          WHERE NOT EXISTS(SELECT 1 FROM sold WHERE sold.variant_id=v.id) ORDER BY p.name,v.id`,
        tx.$queryRaw<{name:string|null;sales:string}[]>`WITH sold AS (${items})
          SELECT c.name,sum(s.total)::text AS sales FROM sold s JOIN catalog.variants v ON v.id=s.variant_id AND v.business_id=${businessId}::uuid
          JOIN catalog.products p ON p.id=v.product_id AND p.business_id=v.business_id
          LEFT JOIN catalog.categorys c ON c.id=p.category_id AND c.business_id=p.business_id
          GROUP BY c.id,c.name HAVING sum(s.total)<>0 ORDER BY sum(s.total) DESC,c.id`,
        tx.$queryRaw<{method:string;amount:string}[]>`SELECT l.method,sum(l.amount)::text AS amount FROM sales.sales s
          JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
          JOIN sales.sale_payments sp ON sp.sale_id=s.id AND sp.business_id=s.business_id
          JOIN finance.payments p ON p.id=sp.payment_id AND p.business_id=sp.business_id AND p.status='COMPLETED' AND p.direction='IN'
          JOIN finance.payment_lines l ON l.payment_id=p.id AND l.business_id=p.business_id AND l.status='COMPLETED'
          WHERE ${scope(range)} GROUP BY l.method ORDER BY sum(l.amount) DESC,l.method`,
        tx.$queryRaw<{outstanding:string}[]>`SELECT coalesce(sum((${saleOutstanding})::numeric),0)::text AS outstanding
          FROM sales.sales s JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
          ${saleBalanceJoins} WHERE ${scope(range)}`,
        tx.$queryRaw<{date:string;sales:string;transactions:number}[]>`SELECT business_date::text AS date,sum(amount)::text AS sales,sum(invoices)::int AS transactions
          FROM (${activity(range)}) a GROUP BY business_date ORDER BY business_date`,
        tx.$queryRaw<Row[]>`SELECT d.number AS reference,d.business_date::text AS date,s.due_date::text AS due,
          coalesce(c.name,'Walk-in Customer') AS customer,s.total::text AS total,
          coalesce(a.debit,0)::text AS "creditIssued",coalesce(p.total,0)::text AS collected,
          coalesce(r.credit,0)::text AS "creditAdjustment",(${saleOutstanding}) AS outstanding
          FROM sales.sales s JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
          LEFT JOIN customer.customers c ON c.id=s.customer_id AND c.business_id=s.business_id
          ${saleBalanceJoins} WHERE ${scope(range)} AND (${saleOutstanding})::numeric>0
          ORDER BY s.due_date NULLS LAST,d.business_date,d.number`,
        tx.$queryRaw<{count:number}[]>`SELECT count(i.id)::int AS count FROM sales.sales s
          JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
          JOIN sales.sale_items i ON i.sale_id=s.id AND i.business_id=s.business_id WHERE ${scope(range)}`,
        tx.$queryRaw<{members:number;bills:number;sales:string}[]>`SELECT
          count(DISTINCT a.customer_id) FILTER(WHERE a.invoices>0)::int AS members,
          coalesce(sum(a.invoices),0)::int AS bills,coalesce(sum(a.amount),0)::text AS sales
          FROM (${activity(range)}) a JOIN customer.customers c
            ON c.id=a.customer_id AND c.business_id=${businessId}::uuid WHERE c.loyalty=true`,
        terminal==='all'&&branches.length>1?tx.$queryRaw<Row[]>`WITH sales_by_branch AS (
          SELECT branch_id,sum(amount) AS sales,sum(invoices)::int AS invoices FROM (${activity(range)}) a GROUP BY branch_id
          ), profit_by_branch AS (
          SELECT d.branch_id,sum(l.credit-l.debit) FILTER(WHERE a.account_type IN ('REVENUE','EXPENSE')) AS profit
          FROM accounting.journal_lines l JOIN accounting.journal_entrys e ON e.id=l.entry_id AND e.business_id=l.business_id AND e.status='POSTED'
          JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id
          JOIN core.business_documents d ON d.id=e.document_id AND d.business_id=e.business_id WHERE ${scope(range)}
          GROUP BY d.branch_id
          ) SELECT b.name AS name,coalesce(sales.sales,0)::text AS sales,coalesce(sales.invoices,0)::int AS invoices,p.profit::text AS profit
          FROM core.branchs b LEFT JOIN sales_by_branch sales ON sales.branch_id=b.id LEFT JOIN profit_by_branch p ON p.branch_id=b.id
          WHERE b.business_id=${businessId}::uuid AND b.id IN (${ids}) ORDER BY sales.sales DESC NULLS LAST,b.name`:Promise.resolve(undefined),
        terminal==='all'&&branches.reduce((n,b)=>n+b.terminals.length,0)>1?tx.$queryRaw<Row[]>`
          SELECT coalesce(b.name||' · '||t.code,'Unassigned terminal') AS name,sum(a.amount)::text AS sales,sum(a.invoices)::int AS invoices
          FROM (${activity(range)}) a LEFT JOIN core.terminals t ON t.id=a.terminal_id AND t.business_id=${businessId}::uuid
          JOIN core.branchs b ON b.id=a.branch_id AND b.business_id=${businessId}::uuid
          GROUP BY b.id,b.name,t.id,t.code ORDER BY sum(a.amount) DESC`:Promise.resolve(undefined),
        tx.$queryRaw<Row[]>`SELECT coalesce(c.customer_type,'Walk-in Customer') AS name,sum(a.amount)::text AS sales
          FROM (${activity(range)}) a LEFT JOIN customer.customers c ON c.id=a.customer_id AND c.business_id=${businessId}::uuid
          GROUP BY coalesce(c.customer_type,'Walk-in Customer') ORDER BY sum(a.amount) DESC`,
      ]);
      const t=totals[0],l=ledger[0],net=money(t.netSales),grossProfit=money(l.salesRevenue).minus(l.costOfGoodsSold);
      return {
        businessName:business.name,branchName:branches.map(b=>b.name).join(', '),currency,timezone,today:today.toISOString().slice(0,10),
        range,priorRange,priorSales:prior[0]?.sales??null,
        tables:{products,nonMoving,creditRows,customerTypes,...(branchSales?{branchSales}:{}),...(terminalSales?{terminalSales}:{})},
        summary:{...t,...l,grossProfit:grossProfit.toString(),netProfit:money(l.revenue).minus(l.expenses).toString(),
          otherExpenses:money(l.expenses).minus(l.costOfGoodsSold).toString(),outstanding:credit[0].outstanding,
          averageSaleValue:t.transactionCount?net.div(t.transactionCount).toString():'0',saleLineCount:saleLines[0].count,loyaltyActivity:memberStats[0],salesTrend:days,categorySales,payments},
      };
    });
  }

  inventoryScopes(identity: RetailIdentity) {
    return this.db.transaction(async tx => {
      const branches=await tx.branch.findMany({
        where:{business:{membership_businessId_list:{some:{userId:identity.userId,active:true}}}},
        select:{id:true,name:true,businessId:true,business:{select:{id:true,displayName:true,currency:true}},
          warehouse_branchId_list:{select:{id:true,name:true,businessId:true},orderBy:{name:'asc'}}},
        orderBy:{name:'asc'},
      });
      const businesses=new Map<string,{id:string;name:string;currency:string;branches:{id:string;name:string;warehouses:{id:string;name:string}[]}[]}>();
      for(const branch of branches){
        if(!await hasTenantPermission(tx,{userId:identity.userId,businessId:branch.businessId,branchId:branch.id},'reports.read'))continue;
        const group=businesses.get(branch.businessId)??{id:branch.businessId,name:branch.business.displayName,currency:branch.business.currency,branches:[]};
        group.branches.push({id:branch.id,name:branch.name,warehouses:branch.warehouse_branchId_list.filter(w=>w.businessId===branch.businessId).map(({id,name})=>({id,name}))});
        businesses.set(branch.businessId,group);
      }
      return {businesses:[...businesses.values()],currentBusiness:identity.businessId,currentBranch:identity.branchId};
    });
  }

  async inventoryOverview(identity: RetailIdentity, query: InventoryOverviewQuery) {
    if(query.section!=='inventory')throw new BadRequestException('Inventory report required');
    if(query.timeFrom&&query.timeTo&&query.timeFrom>query.timeTo)throw new BadRequestException('Invalid time range');
    const scopes=await this.inventoryScopes(identity);
    const businessId=query.business??identity.businessId;
    const business=scopes.businesses.find(b=>b.id===businessId);
    const branch=query.branch??(businessId===identity.businessId?identity.branchId:'all');
    const branches=business?.branches.filter(b=>branch==='all'||b.id===branch)??[];
    const warehouse=query.warehouse??'all';
    if(!business||!branches.length||(warehouse!=='all'&&!branches.some(b=>b.warehouses.some(w=>w.id===warehouse))))throw new ForbiddenException('Permission denied');
    return this.db.transaction(async tx=>{
      // Recheck permissions and warehouse ownership in the reporting transaction.
      for(const b of branches)await requireTenantPermission(tx,{businessId,userId:identity.userId,branchId:b.id},'reports.read');
      const branchIds=branches.map(b=>b.id);
      const warehouses=await tx.warehouse.findMany({where:{businessId,branchId:{in:branchIds},...(warehouse==='all'?{}:{id:warehouse})},select:{id:true,name:true}});
      if(warehouse!=='all'&&!warehouses.length)throw new ForbiddenException('Permission denied');
      const {timezone,currency,displayName}=await tx.business.findUniqueOrThrow({where:{id:businessId},select:{timezone:true,currency:true,displayName:true}});
      const today=businessDate(timezone,new Date()),range=reportDates(today,query);
      const tables=await this.inventoryTables(tx,businessId,warehouses.map(w=>w.id),today,range,timezone,query.timeFrom,query.timeTo);
      return {businessName:displayName,branchName:branches.map(b=>b.name).join(', '),warehouseName:warehouse==='all'?null:warehouses[0].name,
        currency,timezone,today:today.toISOString().slice(0,10),range,priorRange:null,...tables};
    });
  }

  private async inventoryTables(tx:Prisma.TransactionClient,businessId:string,warehouseIds:string[],today:Date,range:ReportRange,timezone:string,timeFrom?:string,timeTo?:string){
    if(!warehouseIds.length)return {tables:{stock:[] as Row[],movements:[] as Row[]},expiryTracked:false};
    const ids=Prisma.join(warehouseIds.map(id=>Prisma.sql`${id}::uuid`));
    const date=today.toISOString().slice(0,10);
    const [stock,movements,tracking]=await Promise.all([
      tx.$queryRaw<Row[]>`
        WITH expired_batches AS (
          SELECT m.warehouse_id,m.variant_id,m.batch_id,sum(m.quantity_delta) AS remaining
          FROM inventory.stock_movements m
          JOIN inventory.stock_batchs sb ON sb.id=m.batch_id AND sb.business_id=m.business_id AND sb.variant_id=m.variant_id
          WHERE m.business_id=${businessId}::uuid AND m.warehouse_id IN (${ids})
            AND sb.expiry_date < ${date}::date
          GROUP BY m.warehouse_id,m.variant_id,m.batch_id HAVING sum(m.quantity_delta)>0
        ), expired_totals AS (
          SELECT warehouse_id,variant_id,sum(remaining) AS quantity FROM expired_batches GROUP BY warehouse_id,variant_id
        )
        SELECT p.name || CASE WHEN v.display_name IS NULL OR v.display_name=p.name THEN '' ELSE ' · ' || v.display_name END AS product,
          v.sku,w.id::text AS "warehouseId",w.name AS warehouse,coalesce(c.name,'Uncategorized') AS category,u.name AS unit,b.quantity::text AS quantity,b.reserved::text AS reserved,
          CASE WHEN EXISTS(SELECT 1 FROM inventory.stock_movements sm
            JOIN core.business_documents sd ON sd.id=sm.document_id AND sd.business_id=sm.business_id
            WHERE sm.business_id=b.business_id AND sm.warehouse_id=b.warehouse_id AND sm.variant_id=b.variant_id AND sm.quantity_delta<0
              AND sd.status='POSTED' AND sd.document_type='SALE'
              AND (${range.from}::date IS NULL OR sd.business_date>=${range.from}::date) AND sd.business_date<=${range.to}::date
              AND (${timeFrom??null}::text IS NULL OR to_char(sd.created_at AT TIME ZONE ${timezone},'HH24:MI')>=${timeFrom??null})
              AND (${timeTo??null}::text IS NULL OR to_char(sd.created_at AT TIME ZONE ${timezone},'HH24:MI')<=${timeTo??null})) THEN 1 ELSE 0 END AS "soldInPeriod",
          (b.quantity-b.reserved)::text AS available,b.reorder_level::text AS reorder,b.average_cost::text AS cost,
          (b.quantity*b.average_cost)::text AS value,coalesce(e.quantity,0)::text AS "expiredQuantity"
        FROM inventory.stock_balances b JOIN core.warehouses w ON w.id=b.warehouse_id AND w.business_id=b.business_id
        JOIN catalog.variants v ON v.id=b.variant_id AND v.business_id=b.business_id
        JOIN catalog.units u ON u.id=v.base_unit_id AND u.business_id=b.business_id
        JOIN catalog.products p ON p.id=v.product_id AND p.business_id=b.business_id
        LEFT JOIN catalog.categorys c ON c.id=p.category_id AND c.business_id=p.business_id
        LEFT JOIN expired_totals e ON e.warehouse_id=b.warehouse_id AND e.variant_id=b.variant_id
        WHERE b.business_id=${businessId}::uuid AND b.warehouse_id IN (${ids}) ORDER BY p.name,v.sku,w.name,w.id`,
      tx.$queryRaw<Row[]>`
        SELECT m.movement_type AS type,count(*)::int AS count
        FROM inventory.stock_movements m JOIN core.business_documents d ON d.id=m.document_id AND d.business_id=m.business_id
        WHERE m.business_id=${businessId}::uuid AND m.warehouse_id IN (${ids}) AND d.status='POSTED'
          AND (${range.from}::date IS NULL OR d.business_date>=${range.from}::date) AND d.business_date<=${range.to}::date
          AND (${timeFrom??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone},'HH24:MI')>=${timeFrom??null})
          AND (${timeTo??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone},'HH24:MI')<=${timeTo??null})
        GROUP BY m.movement_type ORDER BY m.movement_type`,
      tx.$queryRaw<{tracked:boolean}[]>`
        SELECT EXISTS(SELECT 1 FROM inventory.stock_movements m
          JOIN inventory.stock_batchs sb ON sb.id=m.batch_id AND sb.business_id=m.business_id AND sb.variant_id=m.variant_id
          WHERE m.business_id=${businessId}::uuid AND m.warehouse_id IN (${ids}) AND sb.expiry_date IS NOT NULL) AS tracked`,
    ]);
    return {tables:{stock,movements},expiryTracked:tracking[0]?.tracked??false};
  }

  async purchaseScopes(identity: RetailIdentity) {
    const scopes=await this.inventoryScopes(identity);
    return {...scopes,businesses:scopes.businesses.map(b=>({...b,branches:b.branches.map(({id,name})=>({id,name}))}))};
  }

  async purchaseOverview(identity: RetailIdentity, query: PurchaseOverviewQuery) {
    if(query.section!=='purchases')throw new BadRequestException('Purchase report required');
    if(query.timeFrom&&query.timeTo&&query.timeFrom>query.timeTo)throw new BadRequestException('Invalid time range');
    const scopes=await this.purchaseScopes(identity);
    const businessId=query.business??identity.businessId;
    const business=scopes.businesses.find(b=>b.id===businessId);
    const branch=query.branch??(businessId===identity.businessId?identity.branchId:'all');
    const branches=business?.branches.filter(b=>branch==='all'||b.id===branch)??[];
    if(!business||!branches.length)throw new ForbiddenException('Permission denied');
    return this.db.transaction(async tx=>{
      for(const b of branches)await requireTenantPermission(tx,{businessId,userId:identity.userId,branchId:b.id},'reports.read');
      const ids=Prisma.join(branches.map(b=>Prisma.sql`${b.id}::uuid`));
      const {timezone,currency,displayName}=await tx.business.findUniqueOrThrow({where:{id:businessId},select:{timezone:true,currency:true,displayName:true}});
      const today=businessDate(timezone,new Date()),range=reportDates(today,query);
      const scoped=Prisma.sql`d.business_id=${businessId}::uuid AND d.branch_id IN (${ids}) AND d.status='POSTED'
        AND (${range.from}::date IS NULL OR d.business_date>=${range.from}::date) AND d.business_date<=${range.to}::date
        AND (${query.timeFrom??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone},'HH24:MI')>=${query.timeFrom??null})
        AND (${query.timeTo??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone},'HH24:MI')<=${query.timeTo??null})`;
      const [orders,receipts,invoices,returns]=await Promise.all([
        tx.$queryRaw<Row[]>`
          SELECT d.business_date::text AS date,
            'PO-'||CASE WHEN length(d.number)<6 THEN lpad(d.number,6,'0') ELSE d.number END AS reference,
            s.id::text AS "supplierId",s.name AS supplier,w.name AS warehouse,br.name AS branch,o.expected_date::text AS expected,
            detail.total,detail.received AS "receivedValue",detail.status
          FROM purchase.purchase_orders o JOIN core.business_documents d ON d.id=o.document_id AND d.business_id=o.business_id
          JOIN core.branchs br ON br.id=d.branch_id AND br.business_id=d.business_id
          JOIN supplier.suppliers s ON s.id=o.supplier_id AND s.business_id=o.business_id
          JOIN core.warehouses w ON w.id=o.warehouse_id AND w.business_id=o.business_id
          LEFT JOIN LATERAL (
            SELECT CASE WHEN count(*)>0 AND count(oi.unit_cost)=count(*) THEN sum(oi.quantity*oi.unit_cost)::text ELSE NULL END AS total,
              coalesce(sum(r.value),0)::text AS received,
              CASE WHEN count(*)=0 THEN NULL
                WHEN bool_and(coalesce(r.qty,0)>=oi.quantity) THEN 'Completed'
                WHEN bool_or(coalesce(r.qty,0)>0) THEN 'Partially Received' ELSE 'Pending' END AS status
            FROM purchase.purchase_order_items oi
            LEFT JOIN LATERAL (
              SELECT sum(ri.quantity-ri.rejected_quantity) AS qty,sum((ri.quantity-ri.rejected_quantity)*ri.unit_cost) AS value
              FROM purchase.receipt_items ri
              JOIN purchase.goods_receipts gr ON gr.id=ri.receipt_id AND gr.business_id=ri.business_id
              JOIN core.business_documents rd ON rd.id=gr.document_id AND rd.business_id=gr.business_id
              WHERE ri.order_item_id=oi.id AND ri.business_id=oi.business_id AND rd.status='POSTED' AND rd.branch_id IN (${ids})
            ) r ON true
            WHERE oi.order_id=o.id AND oi.business_id=o.business_id
          ) detail ON true
          WHERE ${scoped} ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
        tx.$queryRaw<Row[]>`
          SELECT d.business_date::text AS date,d.number AS reference,s.id::text AS "supplierId",s.name AS supplier,br.name AS branch,w.name AS warehouse,
            coalesce(sum((i.quantity-i.rejected_quantity)*i.unit_cost),0)::text AS value
          FROM purchase.goods_receipts g JOIN core.business_documents d ON d.id=g.document_id AND d.business_id=g.business_id
          JOIN core.branchs br ON br.id=d.branch_id AND br.business_id=d.business_id
          JOIN supplier.suppliers s ON s.id=g.supplier_id AND s.business_id=g.business_id
          JOIN core.warehouses w ON w.id=g.warehouse_id AND w.business_id=g.business_id
          LEFT JOIN purchase.receipt_items i ON i.receipt_id=g.id AND i.business_id=g.business_id
          WHERE ${scoped} GROUP BY d.id,s.id,s.name,br.name,w.name ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
        tx.$queryRaw<Row[]>`
          SELECT d.business_date::text AS date,i.invoice_number AS reference,s.id::text AS "supplierId",s.name AS supplier,br.name AS branch,
            i.due_date::text AS due,i.tax::text AS tax,i.total::text AS total
          FROM purchase.supplier_invoices i JOIN core.business_documents d ON d.id=i.document_id AND d.business_id=i.business_id
          JOIN core.branchs br ON br.id=d.branch_id AND br.business_id=d.business_id
          JOIN supplier.suppliers s ON s.id=i.supplier_id AND s.business_id=i.business_id
          WHERE ${scoped} ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
        tx.$queryRaw<Row[]>`
          SELECT d.business_date::text AS date,d.number AS reference,s.id::text AS "supplierId",s.name AS supplier,br.name AS branch,
            coalesce(sum(i.amount),0)::text AS total
          FROM purchase.purchase_returns r JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id
          JOIN core.branchs br ON br.id=d.branch_id AND br.business_id=d.business_id
          JOIN supplier.suppliers s ON s.id=r.supplier_id AND s.business_id=r.business_id
          LEFT JOIN purchase.purchase_return_items i ON i.return_id=r.id AND i.business_id=r.business_id
          WHERE ${scoped} GROUP BY d.id,s.id,s.name,br.name ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
      ]);
      return {businessName:displayName,branchName:branches.map(b=>b.name).join(', '),multipleBranches:branches.length>1,currency,timezone,today:today.toISOString().slice(0,10),range,priorRange:null,tables:{orders,receipts,invoices,returns}};
    });
  }

  read(identity: RetailIdentity, query: ReportQuery) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'reports.read');
      const { timezone, currency, displayName } =
        await tx.business.findUniqueOrThrow({
          where: { id: businessId },
          select: { timezone: true, currency: true, displayName: true },
        });
      const today = businessDate(timezone, new Date());
      const range = reportDates(today, query);
      const priorRange =
        query.section === 'financial'
          ? precedingPeriod(range, query.period)
          : null;
      if(query.timeFrom&&query.timeTo&&query.timeFrom>query.timeTo)throw new BadRequestException('Invalid time range');
      if((query.timeFrom||query.timeTo)&&query.section==='financial')throw new BadRequestException('Time filtering is unavailable for this report');
      const timeFilter=query.section!=='audit'&&query.section!=='financial'?Prisma.sql`AND (${query.timeFrom??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone}, 'HH24:MI') >= ${query.timeFrom??null}) AND (${query.timeTo??null}::text IS NULL OR to_char(d.created_at AT TIME ZONE ${timezone}, 'HH24:MI') <= ${query.timeTo??null})`:Prisma.empty;
      const scoped = Prisma.sql`d.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
        AND (${range.from}::date IS NULL OR d.business_date >= ${range.from}::date)
        AND d.business_date <= ${range.to}::date ${timeFilter}`;
      let tables: Rows;
      switch (query.section) {
        case 'sales':
          tables = {
            products: await tx.$queryRaw<Row[]>`
            WITH sold AS (
              SELECT i.variant_id, i.product_unit_id, i.name_snapshot, i.quantity, i.total
              FROM sales.sale_items i JOIN sales.sales s ON s.id=i.sale_id AND s.business_id=i.business_id
              JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id WHERE ${scoped}
              UNION ALL
              SELECT i.variant_id, i.product_unit_id, i.name_snapshot, -ri.quantity, -ri.refund
              FROM returns.return_items ri JOIN returns.sales_returns r ON r.id=ri.return_id AND r.business_id=ri.business_id
              JOIN sales.sale_items i ON i.id=ri.sale_item_id AND i.business_id=ri.business_id
              JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id WHERE ${scoped}
            )
            SELECT max(sold.name_snapshot) AS product, u.name AS unit, sum(sold.quantity)::text AS quantity, sum(sold.total)::text AS total
            FROM sold JOIN catalog.product_units pu ON pu.id=sold.product_unit_id AND pu.business_id=${businessId}::uuid
            JOIN catalog.units u ON u.id=pu.unit_id AND u.business_id=pu.business_id
            GROUP BY sold.variant_id,sold.product_unit_id,u.name HAVING sum(sold.quantity) <> 0 OR sum(sold.total) <> 0
            ORDER BY sum(sold.total) DESC,max(sold.name_snapshot),sold.variant_id,sold.product_unit_id LIMIT 20`,
          };
          break;
        case 'inventory':
          tables = {
            stock: await tx.$queryRaw<Row[]>`
              WITH expired_batches AS (
                SELECT m.warehouse_id,m.variant_id,m.batch_id,sum(m.quantity_delta) AS remaining
                FROM inventory.stock_movements m
                JOIN inventory.stock_batchs sb ON sb.id=m.batch_id AND sb.business_id=m.business_id AND sb.variant_id=m.variant_id
                JOIN core.warehouses ew ON ew.id=m.warehouse_id AND ew.business_id=m.business_id
                WHERE m.business_id=${businessId}::uuid AND ew.branch_id=${branchId}::uuid
                  AND sb.expiry_date < ${today.toISOString().slice(0,10)}::date
                GROUP BY m.warehouse_id,m.variant_id,m.batch_id HAVING sum(m.quantity_delta)>0
              ), expired_totals AS (
                SELECT warehouse_id,variant_id,sum(remaining) AS quantity
                FROM expired_batches GROUP BY warehouse_id,variant_id
              )
              SELECT p.name || CASE WHEN v.display_name IS NULL OR v.display_name=p.name THEN '' ELSE ' · ' || v.display_name END AS product,
                v.sku, w.id::text AS "warehouseId", w.name AS warehouse, u.name AS unit, b.quantity::text AS quantity, b.reserved::text AS reserved,
                (b.quantity-b.reserved)::text AS available, b.reorder_level::text AS reorder,
                b.average_cost::text AS cost, (b.quantity*b.average_cost)::text AS value,
                coalesce(e.quantity,0)::text AS "expiredQuantity"
              FROM inventory.stock_balances b JOIN core.warehouses w ON w.id=b.warehouse_id AND w.business_id=b.business_id
              JOIN catalog.variants v ON v.id=b.variant_id AND v.business_id=b.business_id
              JOIN catalog.units u ON u.id=v.base_unit_id AND u.business_id=b.business_id
              JOIN catalog.products p ON p.id=v.product_id AND p.business_id=b.business_id
              LEFT JOIN expired_totals e ON e.warehouse_id=b.warehouse_id AND e.variant_id=b.variant_id
              WHERE b.business_id=${businessId}::uuid AND w.branch_id=${branchId}::uuid ORDER BY p.name,v.sku,w.name,w.id`,
            movements: await tx.$queryRaw<Row[]>`
              SELECT m.movement_type AS type, count(*)::int AS count
              FROM inventory.stock_movements m JOIN core.business_documents d ON d.id=m.document_id AND d.business_id=m.business_id
              WHERE ${scoped} GROUP BY m.movement_type ORDER BY m.movement_type`,
          };
          break;
        case 'purchases':
          tables = {
            orders: await tx.$queryRaw<Row[]>`
              SELECT d.business_date::text AS date, d.number AS reference, s.name AS supplier, w.name AS warehouse,
                o.expected_date::text AS expected
              FROM purchase.purchase_orders o JOIN core.business_documents d ON d.id=o.document_id AND d.business_id=o.business_id
              JOIN supplier.suppliers s ON s.id=o.supplier_id AND s.business_id=o.business_id
              JOIN core.warehouses w ON w.id=o.warehouse_id AND w.business_id=o.business_id
              WHERE ${scoped} ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
            invoices: await tx.$queryRaw<Row[]>`
              SELECT d.business_date::text AS date, i.invoice_number AS reference, s.name AS supplier,
                i.due_date::text AS due, i.tax::text AS tax, i.total::text AS total
              FROM purchase.supplier_invoices i JOIN core.business_documents d ON d.id=i.document_id AND d.business_id=i.business_id
              JOIN supplier.suppliers s ON s.id=i.supplier_id AND s.business_id=i.business_id
              WHERE ${scoped} ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
            receipts: await tx.$queryRaw<Row[]>`
              SELECT d.business_date::text AS date,d.number AS reference,s.name AS supplier,w.name AS warehouse,
                coalesce(sum(i.quantity*i.unit_cost),0)::text AS value
              FROM purchase.goods_receipts g JOIN core.business_documents d ON d.id=g.document_id AND d.business_id=g.business_id
              JOIN supplier.suppliers s ON s.id=g.supplier_id AND s.business_id=g.business_id
              JOIN core.warehouses w ON w.id=g.warehouse_id AND w.business_id=g.business_id
              LEFT JOIN purchase.receipt_items i ON i.receipt_id=g.id AND i.business_id=g.business_id
              WHERE ${scoped} GROUP BY d.id,s.name,w.name ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
            returns: await tx.$queryRaw<Row[]>`
              SELECT d.business_date::text AS date, d.number AS reference, s.name AS supplier,
                coalesce(sum(i.amount),0)::text AS total
              FROM purchase.purchase_returns r JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id
              JOIN supplier.suppliers s ON s.id=r.supplier_id AND s.business_id=r.business_id
              LEFT JOIN purchase.purchase_return_items i ON i.return_id=r.id AND i.business_id=r.business_id
              WHERE ${scoped} GROUP BY d.id,s.name ORDER BY d.business_date DESC,d.created_at DESC,d.id`,
          };
          break;
        case 'customers':
        case 'suppliers': {
          const customer = query.section === 'customers';
          const balance = customer
            ? Prisma.sql`l.debit-l.credit`
            : Prisma.sql`l.credit-l.debit`;
          const contact = customer
            ? Prisma.sql`l.customer_id`
            : Prisma.sql`l.supplier_id`;
          const directory = customer
            ? Prisma.sql`customer.customers`
            : Prisma.sql`supplier.suppliers`;
          const code = customer ? '1200' : '2100';
          tables = {
            ledger: await tx.$queryRaw<Row[]>`
            SELECT c.name AS contact,
              coalesce(sum(l.debit) FILTER (WHERE ${range.from}::date IS NULL OR d.business_date >= ${range.from}::date),0)::text AS debit,
              coalesce(sum(l.credit) FILTER (WHERE ${range.from}::date IS NULL OR d.business_date >= ${range.from}::date),0)::text AS credit,
              sum(${balance})::text AS balance
            FROM accounting.journal_lines l
            JOIN accounting.journal_entrys j ON j.id=l.entry_id AND j.business_id=l.business_id AND j.status='POSTED'
            JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id AND a.code=${code}
            JOIN core.business_documents d ON d.id=j.document_id AND d.business_id=j.business_id
            JOIN ${directory} c ON c.id=${contact} AND c.business_id=l.business_id
            WHERE d.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
              AND d.business_date <= ${range.to}::date
            GROUP BY c.id,c.name ORDER BY c.name,c.id`,
          };
          tables.activity = customer
            ? await tx.$queryRaw<Row[]>`
            WITH activity AS (
              SELECT s.customer_id,1 AS bills,s.total FROM sales.sales s
              JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id WHERE ${scoped}
              UNION ALL
              SELECT s.customer_id,0,-r.total FROM returns.sales_returns r
              JOIN sales.sales s ON s.id=r.sale_id AND s.business_id=r.business_id
              JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id WHERE ${scoped}
            )
            SELECT coalesce(c.name,'Walk-in Customer') AS contact,sum(a.bills)::int AS count,sum(a.total)::text AS total
            FROM activity a LEFT JOIN customer.customers c ON c.id=a.customer_id AND c.business_id=${businessId}::uuid
            GROUP BY a.customer_id,c.name ORDER BY sum(a.total) DESC,c.name,a.customer_id`
            : await tx.$queryRaw<Row[]>`
            SELECT s.name AS contact,count(*)::int AS count,sum(i.total)::text AS total
            FROM purchase.supplier_invoices i JOIN core.business_documents d ON d.id=i.document_id AND d.business_id=i.business_id
            JOIN supplier.suppliers s ON s.id=i.supplier_id AND s.business_id=i.business_id
            WHERE ${scoped} GROUP BY s.id,s.name ORDER BY sum(i.total) DESC,s.name,s.id`;
          // Invoice aging is always a current snapshot, not a historical reconstruction.
          const currentAging=await this.aging(tx,identity,today);
          tables[customer?'receivables':'payables']=customer?currentAging.receivables:currentAging.payables;
          break;
        }
        case 'financial':
          tables = await this.aging(tx, identity, today);
          tables.profitLoss = await this.profitLoss(
            tx,
            identity,
            range,
            priorRange,
          );
          tables.cash = await tx.$queryRaw<Row[]>`
            WITH flows AS (
              SELECT d.document_type AS type,
                CASE WHEN d.document_type='OWNER_DRAWING' THEN 'Financing'
                     WHEN d.document_type='CASH_CLOSE' THEN 'Drawer reconciliation'
                     ELSE 'Operating' END AS activity,
                sum(f.amount_delta) FILTER (WHERE f.amount_delta>0) AS received,
                -sum(f.amount_delta) FILTER (WHERE f.amount_delta<0) AS paid,
                sum(f.amount_delta) AS net
              FROM finance.financial_entrys f
              JOIN core.business_documents d ON d.id=f.document_id AND d.business_id=f.business_id
              JOIN finance.financial_accounts fa ON fa.id=f.account_id AND fa.business_id=f.business_id
              JOIN accounting.ledger_accounts a ON a.id=fa.ledger_account_id AND a.business_id=f.business_id
              WHERE ${scoped} AND a.code IN ('1110','1120','1130')
              GROUP BY d.document_type
            )
            SELECT type,activity,coalesce(received,0)::text AS received,coalesce(paid,0)::text AS paid,net::text
            FROM flows WHERE type<>'FUND_TRANSFER'
            UNION ALL
            SELECT type,'Transfers',greatest(net,0)::text,greatest(-net,0)::text,net::text
            FROM flows WHERE type='FUND_TRANSFER' AND net<>0
            ORDER BY activity,type`;
          break;
        case 'audit':
          tables = {
            audit: await this.audit(tx, identity, scoped, timezone, range,query.timeFrom,query.timeTo),
          };
          break;
      }
      const branch = await tx.branch.findFirstOrThrow({
        where: { id: branchId, businessId },
        select: { name: true },
      });
      return {
        businessName: displayName,
        branchName: branch.name,
        currency,
        timezone,
        today: today.toISOString().slice(0, 10),
        range,
        priorRange,
        tables,
      };
    });
  }

  private async profitLoss(
    tx: Prisma.TransactionClient,
    { businessId, branchId }: RetailIdentity,
    range: ReportRange,
    prior: ReturnType<typeof precedingPeriod>,
  ): Promise<Row[]> {
    const accounts = await tx.$queryRaw<
      {
        code: string;
        name: string;
        accountType: string;
        current: Prisma.Decimal;
        previous: Prisma.Decimal;
      }[]
    >`
      SELECT a.code, a.name, a.account_type AS "accountType",
        coalesce(sum(l.credit-l.debit) FILTER (WHERE ${range.from}::date IS NULL OR d.business_date >= ${range.from}::date),0) AS current,
        coalesce(sum(l.credit-l.debit) FILTER (
          WHERE d.business_date BETWEEN ${prior?.from ?? null}::date AND ${prior?.to ?? null}::date),0) AS previous
      FROM accounting.journal_lines l
      JOIN accounting.journal_entrys j ON j.id=l.entry_id AND j.business_id=l.business_id AND j.status='POSTED'
      JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id
      JOIN core.business_documents d ON d.id=j.document_id AND d.business_id=j.business_id AND d.status='POSTED'
      WHERE d.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid
        AND d.business_date <= ${range.to}::date
        AND (${range.from}::date IS NULL OR d.business_date >= ${range.from}::date
          OR d.business_date BETWEEN ${prior?.from ?? null}::date AND ${prior?.to ?? null}::date)
        AND a.account_type IN ('REVENUE','EXPENSE')
      GROUP BY a.code,a.name,a.account_type ORDER BY a.code`;
    const taxNames =
      /^(?:(?:current|deferred|corporate) )?income tax(?: expense| benefit)?$/i;
    const sales = accounts.filter((row) =>
      ['4100', '4110', '4120'].includes(row.code),
    );
    const costs = accounts.filter(
      (row) => row.accountType === 'EXPENSE' && row.code === '5000',
    );
    const income = accounts.filter(
      (row) => row.accountType === 'REVENUE' && !sales.includes(row),
    );
    const tax = accounts.filter(
      (row) =>
        row.accountType === 'EXPENSE' &&
        taxNames.test(row.name.trim().replace(/\s+/g, ' ')),
    );
    const expenses = accounts.filter(
      (row) =>
        row.accountType === 'EXPENSE' &&
        !costs.includes(row) &&
        !tax.includes(row),
    );
    const row = (
      metric: string,
      values: typeof accounts,
      style = 'line',
    ): Row => ({
      metric,
      style,
      current: values
        .reduce((sum, value) => sum.plus(value.current), money(0))
        .toFixed(),
      previous: prior
        ? values
            .reduce((sum, value) => sum.plus(value.previous), money(0))
            .toFixed()
        : null,
    });
    const group = (metric: string): Row => ({
      metric,
      current: null,
      previous: null,
      style: 'section',
    });
    return [
      group('Trading Results'),
      ...sales.map((account) => row(account.name, [account])),
      row('Net Sales Revenue', sales, 'total'),
      row('Cost of Goods Sold', costs),
      row('Gross Profit', [...sales, ...costs], 'total'),
      group('Other Income'),
      ...income.map((account) => row(account.name, [account])),
      row('Total Other Income', income, 'total'),
      group('Operating Expenses'),
      ...expenses.map((account) => row(account.name, [account])),
      row('Total Operating Expenses', expenses, 'total'),
      row(
        'Profit Before Income Tax',
        [...sales, ...costs, ...income, ...expenses],
        'total',
      ),
      row('Income Tax Expense', tax),
      row('Net Profit / (Loss)', accounts, 'total'),
    ];
  }

  private async aging(
    tx: Prisma.TransactionClient,
    { businessId, branchId }: RetailIdentity,
    today: Date,
  ): Promise<Rows> {
    const receivables = await tx.$queryRaw<Row[]>`
      SELECT c.name AS contact, d.number AS reference, s.due_date::text AS due, ${saleOutstanding} AS balance,
        CASE WHEN s.due_date IS NOT NULL THEN greatest(0,${today}::date-s.due_date) END AS overdue
      FROM sales.sales s JOIN core.business_documents d ON d.id=s.document_id AND d.business_id=s.business_id
      JOIN customer.customers c ON c.id=s.customer_id AND c.business_id=s.business_id
      ${saleBalanceJoins}
      WHERE d.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
        AND d.business_date<=${today}::date AND (${saleOutstanding})::numeric>0
      ORDER BY s.due_date NULLS LAST,d.business_date,d.id`;
    const payables = await tx.$queryRaw<Row[]>`
      WITH invoice_balances AS (
        SELECT s.name AS contact,i.invoice_number AS reference,i.due_date AS due,
          i.total-coalesce(p.amount,0)-coalesce(r.amount,0) AS balance,i.id
        FROM purchase.supplier_invoices i
        JOIN core.business_documents d ON d.id=i.document_id AND d.business_id=i.business_id
        JOIN supplier.suppliers s ON s.id=i.supplier_id AND s.business_id=i.business_id
        LEFT JOIN LATERAL (
          SELECT sum(a.amount) AS amount FROM purchase.supplier_allocations a
          JOIN finance.payment_lines l ON l.id=a.payment_line_id AND l.business_id=a.business_id AND l.status='COMPLETED'
          WHERE a.invoice_id=i.id AND a.business_id=i.business_id
        ) p ON true
        LEFT JOIN LATERAL (
          SELECT sum(ri.amount) AS amount FROM purchase.purchase_return_items ri
          JOIN purchase.purchase_returns pr ON pr.id=ri.return_id AND pr.business_id=ri.business_id
          JOIN core.business_documents rd ON rd.id=pr.document_id AND rd.business_id=pr.business_id AND rd.status='POSTED'
          WHERE ri.business_id=i.business_id AND EXISTS (
            SELECT 1 FROM purchase.receipt_matchs m
            JOIN purchase.supplier_invoice_items ii ON ii.id=m.invoice_item_id AND ii.business_id=m.business_id
            WHERE m.receipt_item_id=ri.receipt_item_id AND m.business_id=ri.business_id AND ii.invoice_id=i.id
          )
        ) r ON true
        WHERE d.business_id=${businessId}::uuid AND d.branch_id=${branchId}::uuid AND d.status='POSTED'
          AND d.business_date<=${today}::date
      )
      SELECT contact,reference,due::text,balance::text,greatest(0,${today}::date-due) AS overdue
      FROM invoice_balances WHERE balance>0 ORDER BY due,contact,id`;
    return { receivables, payables };
  }

  private async audit(
    tx: Prisma.TransactionClient,
    identity: RetailIdentity,
    scoped: Prisma.Sql,
    timezone: string,
    range: { from: string | null; to: string },
    timeFrom?:string,timeTo?:string,
  ): Promise<Row[]> {
    const { businessId, branchId, userId } = identity;
    const globalRoles = await hasTenantPermission(
      tx,
      { businessId, userId },
      'settings.manage',
    );
    return tx.$queryRaw<Row[]>`
      WITH exceptions AS (
        SELECT a.id, a.created_at, a.user_id, d.terminal_id, d.number AS reference, d.document_type AS source_type,
          CASE
            WHEN a.action='sale.manual-discount' OR d.document_type='SALE' THEN 'Manual discount'
            WHEN d.document_type='SALE_CANCEL' THEN 'Sale voided'
            WHEN d.document_type='SALES_RETURN' THEN 'Sale returned'
            WHEN d.document_type='EXCHANGE' THEN 'Sale exchanged'
            WHEN d.document_type='STOCK_ADJUSTMENT' THEN 'Stock adjustment'
            WHEN d.document_type='STOCK_COUNT' THEN 'Stock count variance'
            WHEN d.document_type='CASH_CLOSE' THEN 'Drawer variance'
            WHEN d.document_type='OWNER_DRAWING' THEN 'Owner withdrawal'
            WHEN d.document_type='CHEQUE_RETURN' THEN 'Payment reversed'
            WHEN d.document_type='DAY_END' THEN 'Day end finalized'
            ELSE 'Posting reversed'
          END AS action,
          CASE
            WHEN a.action='sale.manual-discount' OR d.document_type='SALE' THEN CASE WHEN a.action='sale.manual-discount' THEN concat('Subtotal ',a.details->>'subtotal',' ? Discount ',a.details->>'amount',' ? Final ',a.details->>'finalTotal') ELSE discount.amount::text END
            WHEN d.document_type='CASH_CLOSE' THEN concat('Expected ',cc.expected,' · Counted ',cc.counted,' · ',cr.reason)
            WHEN a.action='inventory.adjustment' THEN concat_ws(' · ',sa.reason,stock.lines, w.name,
              concat(a.details->>'before',' → ',a.details->>'after'))
            WHEN d.document_type='STOCK_ADJUSTMENT' THEN concat_ws(' · ',sa.reason,stock.lines,w.name)
            WHEN d.document_type='STOCK_COUNT' THEN stock.lines
            WHEN d.document_type IN ('SALES_RETURN','SALE_CANCEL','EXCHANGE') THEN return_info.summary
            WHEN d.document_type='OWNER_DRAWING' THEN drawing.reason
          END AS details,
          jsonb_strip_nulls(jsonb_build_object(
            'amount', coalesce(a.details->>'amount', discount.amount::text),
            'subtotal', a.details->>'subtotal', 'finalTotal', a.details->>'finalTotal',
            'expected', cc.expected::text, 'counted', cc.counted::text,
            'reason', coalesce(cr.reason,sa.reason,drawing.reason),
            'stock', stock.movements, 'warehouse', w.name,
            'beforeQuantity', a.details->>'before', 'afterQuantity', a.details->>'after',
            'returned', return_info.entries
          ))::text AS metadata
        FROM system.audit_logs a JOIN core.business_documents d ON d.id=a.document_id AND d.business_id=a.business_id
        LEFT JOIN finance.cash_counts cc ON cc.id=d.id AND cc.business_id=d.business_id
        LEFT JOIN finance.cash_reconciliations cr ON cr.count_id=cc.id AND cr.business_id=cc.business_id
        LEFT JOIN inventory.stock_adjustments sa ON sa.document_id=d.id AND sa.business_id=d.business_id
        LEFT JOIN core.warehouses w ON w.id=sa.warehouse_id AND w.business_id=d.business_id
        LEFT JOIN LATERAL (
          SELECT string_agg(v.sku || ' ' || m.quantity_delta::text, ', ' ORDER BY v.sku) AS lines,
            jsonb_agg(jsonb_build_object('sku',v.sku,'quantity',m.quantity_delta::text) ORDER BY v.sku,m.id) AS movements
          FROM inventory.stock_movements m JOIN catalog.variants v ON v.id=m.variant_id AND v.business_id=m.business_id
          WHERE m.business_id=d.business_id AND m.document_id=d.id
        ) stock ON d.document_type IN ('STOCK_ADJUSTMENT','STOCK_COUNT')
        LEFT JOIN LATERAL (
          SELECT sum(s.discount) - coalesce(sum(c.amount),0) AS amount
          FROM sales.sales s LEFT JOIN promotion.coupon_redemptions c ON c.sale_id=s.id AND c.business_id=s.business_id
          WHERE s.document_id=d.id AND s.business_id=d.business_id
        ) discount ON d.document_type='SALE'
        LEFT JOIN LATERAL (
          SELECT string_agg(concat(original.number,' · ',r.reason,' · ',r.total),', ') AS summary,
            jsonb_agg(jsonb_build_object('number', original.number,'type', original.document_type,
              'reason', r.reason,'amount', r.total::text) ORDER BY r.id) AS entries
          FROM returns.sales_returns r JOIN sales.sales s ON s.id=r.sale_id AND s.business_id=r.business_id
          JOIN core.business_documents original ON original.id=s.document_id AND original.business_id=s.business_id
          WHERE r.document_id=d.id AND r.business_id=d.business_id
        ) return_info ON d.document_type IN ('SALES_RETURN','SALE_CANCEL','EXCHANGE')
        LEFT JOIN ownership.owner_drawings drawing ON drawing.document_id=d.id AND drawing.business_id=d.business_id
        WHERE ${scoped} AND (
          a.action IN ('day-end.finalized','sale.manual-discount','inventory.adjustment') OR
          (a.action=d.document_type || '.posted' AND (
            d.document_type IN ('SALE_CANCEL','SALES_RETURN','EXCHANGE','OWNER_DRAWING','CHEQUE_RETURN')
            OR (d.document_type='STOCK_ADJUSTMENT' AND NOT EXISTS (
              SELECT 1 FROM system.audit_logs x WHERE x.document_id=d.id AND x.business_id=d.business_id AND x.action='inventory.adjustment'))
            OR EXISTS (
              SELECT 1 FROM accounting.journal_entrys j
              JOIN accounting.journal_entrys original ON original.id=j.reversal_of_id AND original.business_id=j.business_id
              JOIN core.business_documents od ON od.id=original.document_id AND od.business_id=original.business_id
              WHERE j.document_id=d.id AND j.business_id=d.business_id AND od.branch_id=d.branch_id
                AND od.document_type IN ('EXPENSE','PAYMENT','STOCK_TRANSFER'))
            OR (d.document_type='CASH_CLOSE' AND cc.expected<>cc.counted)
            OR (d.document_type='STOCK_COUNT' AND EXISTS (
              SELECT 1 FROM inventory.stock_movements m WHERE m.document_id=d.id AND m.business_id=d.business_id AND m.quantity_delta<>0))
            OR (d.document_type='SALE' AND discount.amount>0 AND NOT EXISTS (
              SELECT 1 FROM system.audit_logs x WHERE x.document_id=d.id AND x.business_id=d.business_id AND x.action='sale.manual-discount'))
          ))
        )
        UNION ALL
        SELECT a.id,a.created_at,a.user_id,(a.details->>'terminalId')::uuid,
          coalesce(a.details->>'contactId',a.details->>'membershipId'),
          a.action,
          CASE WHEN a.action='customer.credit-settings' THEN 'Customer credit changed' ELSE 'User access changed' END,
          CASE WHEN a.action='customer.credit-settings' THEN concat(a.details->'before',' → ',a.details->'after')
            WHEN a.action='employee.roles' THEN concat('Role ',a.details->>'roleId')
            ELSE concat('Active ',a.details->>'active') END,
          a.details::text
        FROM system.audit_logs a
        WHERE a.business_id=${businessId}::uuid AND (
          (a.action='customer.credit-settings' AND a.details->>'branchId'=${branchId})
          OR (a.action IN ('employee.roles','employee.state') AND
            (a.details->>'branchId'=${branchId} OR (${globalRoles} AND a.details->>'branchId' IS NULL)))
        )
        AND (${range.from}::date IS NULL OR (a.created_at AT TIME ZONE ${timezone})::date >= ${range.from}::date)
        AND (a.created_at AT TIME ZONE ${timezone})::date <= ${range.to}::date
      )
      SELECT e.created_at::text AS date, u.full_name AS actor, t.name AS terminal,
        e.action,e.reference,e.details,e.source_type AS "sourceType",e.metadata
      FROM exceptions e LEFT JOIN auth.users u ON u.id=e.user_id
      LEFT JOIN core.terminals t ON t.id=e.terminal_id AND t.business_id=${businessId}::uuid
      WHERE (${timeFrom??null}::text IS NULL OR to_char(e.created_at AT TIME ZONE ${timezone}, 'HH24:MI') >= ${timeFrom??null})
      AND (${timeTo??null}::text IS NULL OR to_char(e.created_at AT TIME ZONE ${timezone}, 'HH24:MI') <= ${timeTo??null})
      ORDER BY e.created_at DESC,e.id DESC`;
  }
}

@Controller('api/v1/reports')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailReportDetailsController {
  constructor(private readonly reports: RetailReportDetails) {}

  @Get('sales-scopes')
  salesScopes(@Identity() identity: RetailIdentity) {
    return this.reports.salesScopes(identity);
  }

  @Get('sales-overview')
  salesOverview(@Identity() identity: RetailIdentity,@Query() query: SalesOverviewQuery) {
    return this.reports.salesOverview(identity, query);
  }

  @Get('sales-comparison')
  salesComparison(@Identity() identity: RetailIdentity,@Query() query: SalesComparisonQuery) {
    return this.reports.salesComparison(identity,query);
  }

  @Get('inventory-scopes')
  inventoryScopes(@Identity() identity:RetailIdentity) {
    return this.reports.inventoryScopes(identity);
  }

  @Get('inventory-overview')
  inventoryOverview(@Identity() identity:RetailIdentity,@Query() query:InventoryOverviewQuery) {
    return this.reports.inventoryOverview(identity,query);
  }

  @Get('purchase-scopes')
  purchaseScopes(@Identity() identity:RetailIdentity) {
    return this.reports.purchaseScopes(identity);
  }

  @Get('purchase-overview')
  purchaseOverview(@Identity() identity:RetailIdentity,@Query() query:PurchaseOverviewQuery) {
    return this.reports.purchaseOverview(identity,query);
  }

  @Get('details')
  read(@Identity() identity: RetailIdentity, @Query() query: ReportQuery) {
    return this.reports.read(identity, query);
  }
}


