import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { money, postJournal, RetailPosting } from './posting.js';

class OpenCashDto {
  @IsUUID() registerId: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) openingAmount: string;
}

class CloseCashDto {
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) counted: string;
  @IsOptional() @IsString() @Length(1, 300) reason?: string;
}

@Injectable()
export class RetailCash {
  constructor(
    private readonly db: DatabaseService,
    private readonly posting: RetailPosting,
  ) {}

  list(identity: RetailIdentity) {
    const { businessId, branchId, terminalId, userId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'cash.own');
      return tx.cashRegister.findMany({
        where: { businessId, branchId, terminalId, active: true, account: { active: true } },
        include: {
          cashSession_registerId_list: {
            where: { openedBy: userId, status: 'OPEN' },
          },
        },
        orderBy: { name: 'asc' },
      });
    });
  }

  dashboard(identity: RetailIdentity) {
    const { businessId, branchId, terminalId, userId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'expenses.manage');
      await requireTenantPermission(tx, identity, 'cash.own');
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
        select: { currency: true },
      });
      const registerScope = { businessId, branchId, terminalId };
      const [registers, sessions, accounts, categories, owners] =
        await Promise.all([
          tx.cashRegister.findMany({
            where: {
              ...registerScope,
              active: true,
              account: { active: true },
            },
            select: { id: true, name: true, accountId: true },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
          }),
          tx.cashSession.findMany({
            where: { businessId, openedBy: userId, register: registerScope },
            select: {
              id: true,
              registerId: true,
              openedAt: true,
              closedAt: true,
              openingAmount: true,
              cashCount_sessionId_list: {
                select: {
                  id: true,
                  createdAt: true,
                  expected: true,
                  counted: true,
                  countType: true,
                },
              },
            },
            orderBy: [{ openedAt: 'asc' }, { id: 'asc' }],
          }),
          tx.financialAccount.findMany({
            where: {
              businessId,
              currency: business.currency,
              OR: [{ branchId }, { branchId: null }],
              ledgerAccount: { code: { in: ['1120', '1130'] } },
            },
            select: {
              id: true,
              name: true,
              active: true,
              accountType: true,
              bankAccount_accountId_list: {
                where: { businessId },
                select: {
                  id: true,
                  bankName: true,
                  holder: true,
                  lastFour: true,
                  bankBranch: true,
                  accountType: true,
                },
              },
            },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
          }),
          tx.expenseCategory.findMany({
            where: {
              businessId,
              ledgerAccount: { active: true, accountType: 'EXPENSE' },
            },
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
          }),
          tx.owner.findMany({
            where: { businessId },
            select: {
              id: true,
              name: true,
              familyMember_ownerId_list: {
                where: { businessId },
                select: { id: true, name: true },
              },
            },
            orderBy: { name: 'asc' },
          }),
        ]);
      const accountIds = accounts.map(({ id }) => id);
      const sessionIds = sessions.map(({ id }) => id);
      const [balances, entries] = await Promise.all([
        tx.financialEntry.groupBy({
          by: ['accountId'],
          where: {
            businessId,
            accountId: { in: accountIds },
            document: { status: 'POSTED' },
          },
          _sum: { amountDelta: true },
        }),
        tx.financialEntry.findMany({
          where: {
            businessId,
            document: { businessId, branchId, status: 'POSTED' },
            OR: [
              { accountId: { in: accountIds } },
              { sessionId: { in: sessionIds } },
            ],
          },
          select: {
            id: true,
            createdAt: true,
            accountId: true,
            sessionId: true,
            amountDelta: true,
            document: {
              select: {
                id: true,
                number: true,
                documentType: true,
                expense_documentId_list: {
                  where: { businessId },
                  select: { description: true, categoryId: true, category: { select: { name: true } } },
                },
                ownerDrawing_documentId_list: { select: { reason: true } },
              },
            },
          },
        }),
      ]);
      return {
        registers,
        sessions,
        accounts,
        categories,
        owners,
        balances,
        entries,
      };
    });
  }

  open(identity: RetailIdentity, key: string, input: OpenCashDto) {
    const { businessId, terminalId, branchId, userId } = identity;
    return this.posting.post(
      identity,
      'cash.own',
      'CASH_OPEN',
      key,
      { registerId: input.registerId, openingAmount: input.openingAmount },
      async (tx, document) => {
        const register = await tx.cashRegister.findFirst({
          where: {
            id: input.registerId,
            businessId,
            terminalId,
            branchId,
            active: true,
            account: { active: true },
          },
        });
        if (!register) throw new NotFoundException('Cash register unavailable');
        const changed = await tx.cashRegister.updateMany({
          where: { id: register.id, businessId },
          data: { active: true },
        });
        if (
          !changed.count ||
          (await tx.cashSession.findFirst({
            where: { businessId, registerId: register.id, status: 'OPEN' },
          }))
        )
          throw new ConflictException('Register already has an open session');
        await tx.cashSession.create({
          data: {
            id: document.id,
            businessId,
            registerId: register.id,
            openedBy: userId,
            openedAt: document.createdAt,
            openingAmount: money(input.openingAmount),
            status: 'OPEN',
          },
        });
      },
      (tx, document) =>
        tx.cashSession.findUniqueOrThrow({ where: { id: document.id } }),
    );
  }

  close(
    identity: RetailIdentity,
    key: string,
    sessionId: string,
    input: CloseCashDto,
    closing = true,
  ) {
    const { businessId, terminalId, branchId, userId } = identity;
    return this.posting.post(
      identity,
      'cash.own',
      closing ? 'CASH_CLOSE' : 'CASH_COUNT',
      key,
      { sessionId, counted: input.counted, reason: input.reason ?? null },
      async (tx, document) => {
        const session = await tx.cashSession.findFirst({
          where: {
            id: sessionId,
            businessId,
            openedBy: userId,
            status: 'OPEN',
            register: { terminalId, branchId },
          },
          include: { register: { include: { account: true } } },
        });
        if (!session)
          throw new NotFoundException('Open cash session unavailable');
        const { _sum } = await tx.financialEntry.aggregate({
          where: {
            businessId,
            sessionId,
            accountId: session.register.accountId,
          },
          _sum: { amountDelta: true },
        });
        const expected = session.openingAmount.plus(_sum.amountDelta ?? 0);
        const counted = money(input.counted);
        if (closing && !counted.eq(expected) && !input.reason?.trim())
          throw new BadRequestException('Enter a reason for the cash variance');
        const count = await tx.cashCount.create({
          data: {
            id: document.id,
            businessId,
            sessionId,
            expected,
            counted,
            countType: closing ? 'CLOSE' : 'INTERIM',
          },
        });
        if (!closing) return;
        await tx.cashReconciliation.create({
          data: {
            businessId,
            sessionId,
            countId: count.id,
            retained: counted,
            reason: input.reason,
          },
        });
        const variance = counted.minus(expected);
        if (!variance.isZero()) {
          const shortage = variance.lt(0);
          const offset = await tx.ledgerAccount.findUniqueOrThrow({
            where: {
              businessId_code: { businessId, code: shortage ? '6200' : '7110' },
            },
          });
          const [journalLine] = await postJournal(
            tx,
            document,
            'Cash register variance',
            [
              {
                accountId: session.register.account.ledgerAccountId,
                [shortage ? 'credit' : 'debit']: variance.abs(),
              },
              {
                accountId: offset.id,
                [shortage ? 'debit' : 'credit']: variance.abs(),
              },
            ],
          );
          await tx.financialEntry.create({
            data: {
              businessId,
              documentId: document.id,
              sessionId,
              accountId: session.register.accountId,
              journalLineId: journalLine.id,
              amountDelta: variance,
            },
          });
        }
        await tx.cashSession.update({
          where: { id: sessionId },
          data: {
            status: 'CLOSED',
            closedBy: userId,
            closedAt: document.createdAt,
          },
        });
      },
      (tx, document) =>
        tx.cashCount.findUniqueOrThrow({
          where: { id: document.id },
          include: { cashReconciliation_countId_list: true },
        }),
    );
  }
}

@Controller('api/v1/cash-registers')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailCashController {
  constructor(private readonly cash: RetailCash) {}

  @Get()
  list(@Identity() identity: RetailIdentity) {
    return this.cash.list(identity);
  }

  @Get('dashboard')
  dashboard(@Identity() identity: RetailIdentity) {
    return this.cash.dashboard(identity);
  }

  @Post('sessions')
  open(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() body: OpenCashDto,
  ) {
    return this.cash.open(identity, key, body);
  }

  @Post('sessions/:id/close')
  close(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CloseCashDto,
  ) {
    return this.cash.close(identity, key, id, body);
  }

  @Post('sessions/:id/count')
  count(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CloseCashDto,
  ) {
    return this.cash.close(identity, key, id, body, false);
  }
}
