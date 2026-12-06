import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Injectable,
  NotFoundException,
  Post,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { type BusinessDocument, Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { moveInventory } from './inventory.js';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { money, postJournal, RetailPosting } from './posting.js';

const amountPattern = /^\d{1,15}(\.\d{1,4})?$/;

class ExpenseDto {
  @IsUUID() categoryId: string;
  @IsUUID() accountId: string;
  @Matches(amountPattern) amount: string;
  @IsString() @Length(1, 300) description: string;
  @IsOptional() @IsUUID() cashSessionId?: string;
}

class TransferDto {
  @IsUUID() sourceId: string;
  @IsUUID() destinationId: string;
  @Matches(amountPattern) amount: string;
  @IsOptional() @IsUUID() cashSessionId?: string;
}

class DrawingDto {
  @IsUUID() ownerId: string;
  @IsOptional() @IsUUID() familyMemberId?: string;
  @IsString() @Length(1, 300) reason: string;
}

class GoodsDrawingDto extends DrawingDto {
  @IsUUID() warehouseId: string;
  @IsUUID() variantId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) quantity: string;
}

class CashDrawingDto extends DrawingDto {
  @IsUUID() accountId: string;
  @Matches(amountPattern) amount: string;
  @IsOptional() @IsUUID() cashSessionId?: string;
}

async function businessAccount(
  tx: Prisma.TransactionClient,
  document: BusinessDocument,
  id: string,
) {
  const { businessId, branchId } = document;
  const { currency } = await tx.business.findUniqueOrThrow({
    where: { id: businessId },
  });
  const account = await tx.financialAccount.findFirst({
    where: {
      id,
      businessId,
      currency,
      active: true,
      OR: [{ branchId }, { branchId: null }],
      ledgerAccount: { active: true, code: { in: ['1120', '1130'] } },
    },
    include: { ledgerAccount: true },
  });
  if (!account)
    throw new NotFoundException('Business cash or bank account unavailable');
  return account;
}

async function withdrawalPayment(
  tx: Prisma.TransactionClient,
  document: BusinessDocument,
  account: Awaited<ReturnType<typeof businessAccount>>,
  amount: Prisma.Decimal,
  debitAccountId: string,
  description: string,
  sessionId?: string,
) {
  const { businessId, id: documentId } = document;
  const payment = await tx.payment.create({
    data: {
      businessId,
      documentId,
      direction: 'OUT',
      currency: account.currency,
      total: amount,
      status: 'COMPLETED',
    },
  });
  const paymentLine = await tx.paymentLine.create({
    data: {
      businessId,
      paymentId: payment.id,
      accountId: account.id,
      method: account.ledgerAccount.code === '1130' ? 'BANK_TRANSFER' : 'CASH',
      amount,
      status: 'COMPLETED',
    },
  });
  const [, credit] = await postJournal(tx, document, description, [
    { accountId: debitAccountId, debit: amount },
    { accountId: account.ledgerAccountId, credit: amount },
  ]);
  await tx.financialEntry.create({
    data: {
      businessId,
      documentId,
      accountId: account.id,
      sessionId,
      journalLineId: credit.id,
      amountDelta: amount.negated(),
    },
  });
  return { payment, paymentLine };
}

async function drawerSession(
  tx: Prisma.TransactionClient,
  identity: RetailIdentity,
  sessionId: string,
  accountIds: string[],
) {
  const { businessId, branchId, terminalId, userId } = identity;
  await requireTenantPermission(tx, identity, 'cash.own');
  const session = await tx.cashSession.findFirst({
    where: {
      id: sessionId,
      businessId,
      status: 'OPEN',
      openedBy: userId,
      register: {
        businessId,
        branchId,
        terminalId,
        active: true,
        accountId: { in: accountIds },
        account: {
          active: true,
          ledgerAccount: { active: true, code: '1110' },
        },
      },
    },
    include: {
      register: { include: { account: { include: { ledgerAccount: true } } } },
    },
  });
  if (!session) throw new NotFoundException('Open cash session unavailable');
  const locked = await tx.cashSession.updateMany({
    where: { businessId, id: sessionId, status: 'OPEN' },
    data: { status: 'OPEN' },
  });
  if (!locked.count)
    throw new NotFoundException('Open cash session unavailable');
  return session;
}

async function requireDrawerFunds(
  tx: Prisma.TransactionClient,
  session: Awaited<ReturnType<typeof drawerSession>>,
  amount: Prisma.Decimal,
) {
  const { _sum } = await tx.financialEntry.aggregate({
    where: {
      businessId: session.businessId,
      sessionId: session.id,
      accountId: session.register.accountId,
    },
    _sum: { amountDelta: true },
  });
  if (session.openingAmount.plus(_sum.amountDelta ?? 0).lt(amount))
    throw new BadRequestException('Insufficient cash in register');
}

async function requireOwner(
  tx: Prisma.TransactionClient,
  businessId: string,
  input: DrawingDto,
) {
  if (
    !(await tx.owner.findFirst({ where: { businessId, id: input.ownerId } }))
  ) {
    throw new NotFoundException('Owner unavailable');
  }
  if (
    input.familyMemberId &&
    !(await tx.familyMember.findFirst({
      where: { businessId, id: input.familyMemberId, ownerId: input.ownerId },
    }))
  )
    throw new NotFoundException('Family member unavailable');
  return tx.ledgerAccount.findUniqueOrThrow({
    where: { businessId_code: { businessId, code: '3200' } },
  });
}

@Injectable()
export class RetailExpenses {
  constructor(private readonly posting: RetailPosting) {}

  expense(identity: RetailIdentity, key: string, input: ExpenseDto) {
    const { businessId } = identity;
    const { amount: rawAmount, categoryId, accountId, description } = input;
    const amount = money(rawAmount);
    if (amount.lte(0))
      throw new BadRequestException('Expense must be positive');
    return this.posting.post(
      identity,
      'expenses.manage',
      'EXPENSE',
      key,
      {
        categoryId,
        accountId,
        description,
        amount: rawAmount,
        ...(input.cashSessionId ? { cashSessionId: input.cashSessionId } : {}),
      },
      async (tx, document) => {
        const category = await tx.expenseCategory.findFirst({
          where: {
            businessId,
            id: categoryId,
            ledgerAccount: { accountType: 'EXPENSE', active: true },
          },
        });
        if (!category)
          throw new NotFoundException('Expense category unavailable');
        const session = input.cashSessionId
          ? await drawerSession(tx, identity, input.cashSessionId, [accountId])
          : null;
        if (session) await requireDrawerFunds(tx, session, amount);
        const account =
          session?.register.account ??
          (await businessAccount(tx, document, accountId));
        const expense = await tx.expense.create({
          data: {
            businessId,
            documentId: document.id,
            categoryId,
            description,
            total: amount,
            tax: 0,
          },
        });
        const { paymentLine } = await withdrawalPayment(
          tx,
          document,
          account,
          amount,
          category.ledgerAccountId,
          description,
          session?.id,
        );
        await tx.expenseAllocation.create({
          data: {
            businessId,
            expenseId: expense.id,
            paymentLineId: paymentLine.id,
            amount,
          },
        });
      },
      (tx, document) =>
        tx.expense.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { expenseAllocation_expenseId_list: true },
        }),
    );
  }

  transfer(identity: RetailIdentity, key: string, input: TransferDto) {
    const { businessId } = identity;
    const { sourceId, destinationId } = input;
    const amount = money(input.amount);
    if (sourceId === destinationId || amount.lte(0))
      throw new BadRequestException('Invalid transfer');
    return this.posting.post(
      identity,
      'cash.manage',
      'FUND_TRANSFER',
      key,
      {
        sourceId,
        destinationId,
        amount: input.amount,
        ...(input.cashSessionId ? { cashSessionId: input.cashSessionId } : {}),
      },
      async (tx, document) => {
        const session = input.cashSessionId
          ? await drawerSession(tx, identity, input.cashSessionId, [
              sourceId,
              destinationId,
            ])
          : null;
        const drawerSource = session?.register.accountId === sourceId;
        const drawerDestination = session?.register.accountId === destinationId;
        if (session && drawerSource)
          await requireDrawerFunds(tx, session, amount);
        const source =
          drawerSource && session
            ? session.register.account
            : await businessAccount(tx, document, sourceId);
        const destination =
          drawerDestination && session
            ? session.register.account
            : await businessAccount(tx, document, destinationId);
        await tx.fundTransfer.create({
          data: {
            businessId,
            documentId: document.id,
            sourceId,
            destinationId,
            amount,
          },
        });
        const [incoming, outgoing] = await postJournal(
          tx,
          document,
          'Funds transfer',
          [
            { accountId: destination.ledgerAccountId, debit: amount },
            { accountId: source.ledgerAccountId, credit: amount },
          ],
        );
        await tx.financialEntry.createMany({
          data: [
            {
              businessId,
              documentId: document.id,
              accountId: destinationId,
              sessionId: drawerDestination ? session?.id : undefined,
              journalLineId: incoming.id,
              amountDelta: amount,
            },
            {
              businessId,
              documentId: document.id,
              accountId: sourceId,
              sessionId: drawerSource ? session?.id : undefined,
              journalLineId: outgoing.id,
              amountDelta: amount.negated(),
            },
          ],
        });
      },
      (tx, document) =>
        tx.fundTransfer.findFirstOrThrow({
          where: { businessId, documentId: document.id },
        }),
    );
  }

  goodsDrawing(identity: RetailIdentity, key: string, input: GoodsDrawingDto) {
    const { businessId } = identity;
    const { ownerId, familyMemberId, reason, warehouseId, variantId } = input;
    const quantity = new Prisma.Decimal(input.quantity);
    if (quantity.lte(0))
      throw new BadRequestException('Drawing quantity must be positive');
    return this.posting.post(
      identity,
      'cash.manage',
      'OWNER_DRAWING',
      key,
      {
        ownerId,
        familyMemberId: familyMemberId ?? null,
        reason,
        warehouseId,
        variantId,
        quantity: input.quantity,
      },
      async (tx, document) => {
        const drawingAccount = await requireOwner(tx, businessId, input);
        const stock = await moveInventory(
          tx,
          document,
          warehouseId,
          variantId,
          quantity.negated(),
          'OWNER_DRAWING',
        );
        const drawing = await tx.ownerDrawing.create({
          data: {
            businessId,
            documentId: document.id,
            ownerId,
            familyMemberId,
            reason,
            drawingType: 'GOODS',
            totalCost: stock.totalCost,
            retailValue: 0,
          },
        });
        await tx.ownerDrawingItem.create({
          data: {
            businessId,
            drawingId: drawing.id,
            warehouseId,
            variantId,
            quantity,
            unitCost: stock.unitCost,
          },
        });
        if (stock.totalCost.gt(0)) {
          const inventory = await tx.ledgerAccount.findUniqueOrThrow({
            where: { businessId_code: { businessId, code: '1300' } },
          });
          await postJournal(tx, document, 'Inventory drawing', [
            { accountId: drawingAccount.id, debit: stock.totalCost },
            { accountId: inventory.id, credit: stock.totalCost },
          ]);
        }
      },
      (tx, document) =>
        tx.ownerDrawing.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { ownerDrawingItem_drawingId_list: true },
        }),
    );
  }

  cashDrawing(identity: RetailIdentity, key: string, input: CashDrawingDto) {
    const { businessId } = identity;
    const { ownerId, familyMemberId, reason, accountId } = input;
    const amount = money(input.amount);
    if (amount.lte(0))
      throw new BadRequestException('Drawing amount must be positive');
    return this.posting.post(
      identity,
      'cash.manage',
      'OWNER_DRAWING',
      key,
      {
        ownerId,
        familyMemberId: familyMemberId ?? null,
        reason,
        accountId,
        amount: input.amount,
        ...(input.cashSessionId ? { cashSessionId: input.cashSessionId } : {}),
      },
      async (tx, document) => {
        const drawingAccount = await requireOwner(tx, businessId, input);
        const session = input.cashSessionId
          ? await drawerSession(tx, identity, input.cashSessionId, [accountId])
          : null;
        if (session) await requireDrawerFunds(tx, session, amount);
        const account =
          session?.register.account ??
          (await businessAccount(tx, document, accountId));
        const drawing = await tx.ownerDrawing.create({
          data: {
            businessId,
            documentId: document.id,
            ownerId,
            familyMemberId,
            reason,
            drawingType: 'CASH',
            totalCost: amount,
            retailValue: 0,
          },
        });
        const { payment } = await withdrawalPayment(
          tx,
          document,
          account,
          amount,
          drawingAccount.id,
          'Cash drawing',
          session?.id,
        );
        await tx.ownerDrawingPayment.create({
          data: { businessId, drawingId: drawing.id, paymentId: payment.id },
        });
      },
      (tx, document) =>
        tx.ownerDrawing.findFirstOrThrow({
          where: { businessId, documentId: document.id },
          include: { ownerDrawingPayment_drawingId_list: true },
        }),
    );
  }
}

@Controller('api/v1')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailExpensesController {
  constructor(
    private readonly expenses: RetailExpenses,
    private readonly db: DatabaseService,
  ) {}

  @Get('expenses/reference')
  reference(@Identity() identity: RetailIdentity) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'expenses.manage');
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
        select: { currency: true },
      });
      const categories = await tx.expenseCategory.findMany({
        where: { businessId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      });
      const accounts = await tx.financialAccount.findMany({
        where: {
          businessId,
          currency: business.currency,
          active: true,
          OR: [{ branchId }, { branchId: null }],
          ledgerAccount: { active: true, code: { in: ['1120', '1130'] } },
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      });
      const expenses = await tx.expense.findMany({
        where: { businessId, document: { branchId, status: 'POSTED' } },
        select: {
          id: true,
          description: true,
          total: true,
          document: { select: { number: true, businessDate: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 50,
      });
      return { categories, accounts, expenses };
    });
  }

  @Post('expenses')
  expense(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: ExpenseDto,
  ) {
    return this.expenses.expense(identity, key, input);
  }

  @Post('fund-transfers')
  transfer(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: TransferDto,
  ) {
    return this.expenses.transfer(identity, key, input);
  }

  @Post('owner-drawings/goods')
  goodsDrawing(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: GoodsDrawingDto,
  ) {
    return this.expenses.goodsDrawing(identity, key, input);
  }

  @Post('owner-drawings/cash')
  cashDrawing(
    @Identity() identity: RetailIdentity,
    @Headers('idempotency-key') key: string,
    @Body() input: CashDrawingDto,
  ) {
    return this.expenses.cashDrawing(identity, key, input);
  }
}
