import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Post,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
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

class DayEndDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date: string;
}

class DayEndQuery {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
}

@Injectable()
export class RetailDayEnd {
  constructor(private readonly db: DatabaseService) {}

  summary(identity: RetailIdentity, date?: string, finalize = false) {
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'reports.read');
      if (finalize)
        await requireTenantPermission(tx, identity, 'settings.manage');
      const canFinalize =
        finalize ||
        (await hasTenantPermission(tx, identity, 'settings.manage'));
      const { businessId, branchId, terminalId, userId } = identity;
      const branch = await tx.branch.findFirstOrThrow({
        where: { id: branchId, businessId },
        select: {
          name: true,
          business: { select: { displayName: true, timezone: true, currency: true } },
        },
      });
      const { timezone, currency, displayName: businessName } = branch.business;
      const today = businessDate(timezone, new Date())
        .toISOString()
        .slice(0, 10);
      const day = date ?? today;
      const businessDay = new Date(`${day}T00:00:00.000Z`);
      if (
        !Number.isFinite(businessDay.getTime()) ||
        businessDay.toISOString().slice(0, 10) !== day ||
        day > today
      )
        throw new BadRequestException(
          'Select a valid business date through today',
        );

      const key = { branchId, documentType: 'DAY_END', number: day };
      const saved = await tx.businessDocument.findUnique({
        where: { branchId_documentType_number: key, businessId },
        select: {
          auditLog_documentId_list: {
            where: { businessId, action: 'day-end.finalized' },
            select: { details: true, createdAt: true },
            take: 1,
          },
        },
      });
      const snapshot = saved?.auditLog_documentId_list[0];
      if (snapshot)
        return {
          report: snapshot.details,
          finalizedAt: snapshot.createdAt,
          today,
          canFinalize,
        };

      const report = await this.read(
        tx,
        { businessId, branchId },
        businessDay,
        timezone,
      );
      const details = {
        date: day,
        timezone,
        currency,
        businessName,
        branchName: branch.name,
        ...report,
      };
      if (!finalize)
        return { report: details, finalizedAt: null, today, canFinalize };
      if (!details.counters.length && !details.activityCount)
        throw new ConflictException(
          'There is no activity to finalize on this business date',
        );
      if (details.counters.some((counter) => counter.stillOpen))
        throw new ConflictException(
          'Close all register sessions for this business date before finalizing',
        );

      // The branch/type/number uniqueness constraint allows one snapshot per day.
      const [document] = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO core.business_documents
          (id, business_id, branch_id, terminal_id, document_type, number, business_date, status, idempotency_key)
        VALUES
          (gen_random_uuid(), ${businessId}::uuid, ${branchId}::uuid, ${terminalId}::uuid,
           'DAY_END', ${day}, ${businessDay}::date, 'POSTED', ${`day-end:${branchId}:${day}`})
        ON CONFLICT (branch_id, document_type, number) DO NOTHING
        RETURNING id`;
      if (!document)
        throw new ConflictException(
          'This business date has already been finalized. Refresh the summary.',
        );
      const audit = await tx.auditLog.create({
        data: {
          businessId,
          userId,
          documentId: document.id,
          action: 'day-end.finalized',
          details,
        },
        select: { createdAt: true },
      });
      return {
        report: details,
        finalizedAt: audit.createdAt,
        today,
        canFinalize,
      };
    });
  }

  private async read(
    tx: Prisma.TransactionClient,
    { businessId, branchId }: Pick<RetailIdentity, 'businessId' | 'branchId'>,
    date: Date,
    timezone: string,
  ) {
    const day = date.toISOString().slice(0, 10);
    const [boundary] = await tx.$queryRaw<{ startMs: number; endMs: number }[]>`
      SELECT (extract(epoch FROM (${day}::date::timestamp AT TIME ZONE ${timezone})) * 1000)::double precision AS "startMs",
             (extract(epoch FROM ((${day}::date + 1)::timestamp AT TIME ZONE ${timezone})) * 1000)::double precision AS "endMs"`;
    const start = new Date(boundary.startMs);
    const end = new Date(boundary.endMs);
    const scope = {
      businessId,
      branchId,
      status: 'POSTED',
      businessDate: date,
    };
    const sessions = await tx.cashSession.findMany({
      where: {
        businessId,
        register: { businessId, branchId },
        openedAt: { lt: end },
        OR: [{ closedAt: null }, { closedAt: { gte: start } }],
      },
      orderBy: [
        { register: { name: 'asc' } },
        { openedAt: 'asc' },
        { id: 'asc' },
      ],
      select: {
        id: true,
        openedAt: true,
        openingAmount: true,
        closedAt: true,
        register: {
          select: {
            id: true,
            accountId: true,
            name: true,
            terminalId: true,
            terminal: { select: { name: true } },
          },
        },
        cashCount_sessionId_list: {
          where: { businessId, countType: 'CLOSE', createdAt: { lt: end } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { expected: true, counted: true },
        },
        financialEntry_sessionId_list: {
          where: {
            businessId,
            document: {
              businessId,
              branchId,
              status: 'POSTED',
              businessDate: { lte: date },
            },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            accountId: true,
            amountDelta: true,
            createdAt: true,
            document: {
              select: { number: true, documentType: true, businessDate: true },
            },
          },
        },
      },
    });
    const counters = sessions.map((session) => {
      const entries = session.financialEntry_sessionId_list.filter(
        (row) => row.accountId === session.register.accountId,
      );
      const closing = session.cashCount_sessionId_list[0];
      const expected =
        closing?.expected ??
        entries.reduce(
          (sum, row) => sum.plus(row.amountDelta),
          session.openingAmount,
        );
      return {
        id: session.id,
        registerId: session.register.id,
        terminalId: session.register.terminalId,
        name: session.register.name,
        terminal: session.register.terminal.name,
        openedAt: session.openedAt.toISOString(),
        stillOpen: !session.closedAt,
        opening: session.openingAmount.toFixed(),
        expected: expected.toFixed(),
        counted: closing?.counted.toFixed() ?? null,
        variance: closing?.counted.minus(expected).toFixed() ?? null,
        movements: entries
          .filter(
            (row) => row.document.businessDate.getTime() === date.getTime(),
          )
          .map((row) => ({
            id: row.id,
            time: row.createdAt.toISOString(),
            type: row.document.documentType,
            reference: row.document.number,
            amount: row.amountDelta.toFixed(),
          })),
      };
    });
    const branchFinancial = await this.readFinancial(tx, scope);
    const assignedTerminals = await tx.terminal.findMany({
      where: { businessId, branchId },
      select: { id: true, code: true, name: true, active: true },
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
    });
    const documentTerminals = await tx.businessDocument.findMany({
      where: scope,
      distinct: ['terminalId'],
      select: { terminalId: true },
    });
    const documentTerminalIds = new Set(documentTerminals.map(row => row.terminalId));
    const counterTerminalIds = new Set(counters.map(row => row.terminalId));
    // Query financial data only for terminals with posted documents on this date.
    // Terminal status and drawer sessions are independent of the document posting terminal.
    const terminals = await Promise.all(assignedTerminals
      .filter(terminal => terminal.active || documentTerminalIds.has(terminal.id) || counterTerminalIds.has(terminal.id))
      .map(async terminal => ({
        ...terminal,
        financial: documentTerminalIds.has(terminal.id)
          ? await this.readFinancial(tx, { ...scope, terminalId: terminal.id })
          : this.emptyFinancial(),
      })));
    if (documentTerminalIds.has(null)) {
      const financial = await this.readFinancial(tx, { ...scope, terminalId: null });
      if (financial.activityCount) terminals.push({ id: '__unassigned', code: '', name: 'Unassigned', active: false, financial });
    }
    return { counters, terminals, ...branchFinancial };
  }

  private emptyFinancial() {
    return { completedBills: 0, netSales: '0', creditSales: '0', collected: [] as { method: string; amount: string }[],
      creditCollections: '0', expenses: '0', supplierPayments: '0', withdrawals: '0', refunds: '0', transfers: '0', activityCount: 0 };
  }

  private async readFinancial(
    tx: Prisma.TransactionClient,
    scope: { businessId: string; branchId: string; status: string; businessDate: Date; terminalId?: string | null },
  ) {
    const { businessId } = scope;
    const sales = await tx.sale.aggregate({
      where: { businessId, document: scope },
      _sum: { total: true },
      _count: true,
    });
    const returned = await tx.salesReturn.aggregate({
      where: { businessId, document: scope },
      _sum: { total: true },
      _count: true,
    });
    const cancellations = await tx.salesReturn.count({
      where: {
        businessId,
        document: { businessId, branchId: scope.branchId, businessDate: scope.businessDate, status: scope.status, documentType: 'SALE_CANCEL' },
        sale: { document: scope },
      },
    });
    const credit = await tx.journalLine.aggregate({
      where: {
        businessId,
        account: { businessId, code: '1200' },
        entry: {
          businessId,
          status: 'POSTED',
          document: {
            ...scope,
            sale_documentId_list: { some: { businessId } },
          },
        },
      },
      _sum: { debit: true },
    });
    const payments = await tx.paymentLine.findMany({
      where: {
        businessId,
        status: 'COMPLETED',
        payment: { businessId, status: 'COMPLETED', document: scope },
      },
      select: {
        method: true,
        amount: true,
        payment: {
          select: {
            direction: true,
            document: { select: { documentType: true } },
          },
        },
      },
    });
    const transfers = await tx.fundTransfer.aggregate({
      where: { businessId, document: scope },
      _sum: { amount: true },
      _count: true,
    });
    const supplierCash = await tx.financialEntry.aggregate({
      where: {
        businessId,
        document: {
          ...scope,
          OR: [
            {
              documentType: { in: ['PAYMENT', 'SUPPLIER_INVOICE'] },
              payment_documentId_list: {
                some: { businessId, direction: 'OUT' },
              },
            },
            { documentType: { in: ['CHEQUE_CLEAR', 'CHEQUE_RETURN'] } },
          ],
        },
      },
      _sum: { amountDelta: true },
      _count: true,
    });
    const collected = new Map<string, Prisma.Decimal>();
    const totals = {
      creditCollections: money(0),
      expenses: money(0),
      withdrawals: money(0),
      refunds: money(0),
    };
    for (const line of payments) {
      const type = line.payment.document.documentType;
      if (line.payment.direction === 'IN') {
        collected.set(
          line.method,
          (collected.get(line.method) ?? money(0)).plus(line.amount),
        );
        if (type === 'PAYMENT')
          totals.creditCollections = totals.creditCollections.plus(line.amount);
      } else if (type === 'EXPENSE')
        totals.expenses = totals.expenses.plus(line.amount);
      else if (type === 'OWNER_DRAWING')
        totals.withdrawals = totals.withdrawals.plus(line.amount);
      else if (['SALES_RETURN', 'SALE_CANCEL', 'EXCHANGE'].includes(type))
        totals.refunds = totals.refunds.plus(line.amount);
    }
    return {
      completedBills: sales._count - cancellations,
      netSales: money(sales._sum.total ?? 0)
        .minus(returned._sum.total ?? 0)
        .toFixed(),
      creditSales: money(credit._sum.debit ?? 0).toFixed(),
      collected: [...collected]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([method, amount]) => ({ method, amount: amount.toFixed() })),
      creditCollections: totals.creditCollections.toFixed(),
      expenses: totals.expenses.toFixed(),
      supplierPayments: money(supplierCash._sum.amountDelta ?? 0)
        .negated()
        .toFixed(),
      withdrawals: totals.withdrawals.toFixed(),
      refunds: totals.refunds.toFixed(),
      transfers: money(transfers._sum.amount ?? 0).toFixed(),
      activityCount:
        sales._count +
        returned._count +
        payments.length +
        transfers._count +
        supplierCash._count,
    };
  }
}

@Controller('api/v1/day-end')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailDayEndController {
  constructor(private readonly dayEnd: RetailDayEnd) {}

  @Get()
  preview(@Identity() identity: RetailIdentity, @Query() query: DayEndQuery) {
    return this.dayEnd.summary(identity, query.date);
  }

  @Post()
  finalize(@Identity() identity: RetailIdentity, @Body() body: DayEndDto) {
    return this.dayEnd.summary(identity, body.date, true);
  }
}
