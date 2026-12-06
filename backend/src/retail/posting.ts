import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { DatabaseService } from '../database/database.service.js';
import { Prisma, type BusinessDocument } from '../generated/prisma/client.js';
import type { RetailIdentity } from './auth.js';

type Transaction = Prisma.TransactionClient;
type Decimal = Prisma.Decimal;
type DecimalValue = ConstructorParameters<typeof Prisma.Decimal>[0];
const decimal = (value: DecimalValue) => new Prisma.Decimal(value);
const registerRequired = new Set([
  'SALE', 'SALES_RETURN', 'SALE_CANCEL', 'EXCHANGE', 'PAYMENT', 'EXPENSE',
  'FUND_TRANSFER', 'OWNER_DRAWING', 'SUPPLIER_INVOICE', 'PURCHASE_RETURN',
  'CHEQUE_CLEAR', 'CHEQUE_RETURN',
]);
export const money = (value: DecimalValue) =>
  decimal(value).toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);

function canonical(value: Prisma.InputJsonValue | null): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const entries = Object.entries(value).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  return (
    '{' +
    entries
      .map(([key, child]) => JSON.stringify(key) + ':' + canonical(child))
      .join(',') +
    '}'
  );
}

export function businessDate(timezone: string, now: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const fields = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return new Date(`${fields.year}-${fields.month}-${fields.day}T00:00:00.000Z`);
}

@Injectable()
export class RetailPosting {
  constructor(private readonly db: DatabaseService) {}

  async post<T>(
    identity: RetailIdentity,
    permission: string,
    type: string,
    key: string,
    payload: Prisma.InputJsonValue,
    apply: (tx: Transaction, document: BusinessDocument) => Promise<void>,
    read: (tx: Transaction, document: BusinessDocument) => Promise<T>,
  ) {
    if (!key || !/^[A-Za-z0-9._:-]{1,128}$/.test(key))
      throw new BadRequestException('Invalid Idempotency-Key');
    const { businessId, branchId, terminalId, userId } = identity;
    const hash = createHash('sha256')
      .update(canonical({ userId, branchId, terminalId, type, payload }))
      .digest('hex');
    const now = new Date();
    return this.db.retryableTransaction(async (tx) => {
      const session = await tx.authSession.findFirst({
        where: {
          id: identity.sessionId,
          businessId,
          terminalId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          terminal: { businessId, branchId, active: true },
          membership: {
            businessId,
            userId,
            active: true,
            user: { active: true },
          },
        },
      });
      if (!session)
        throw new UnauthorizedException('Session is no longer active');
      await requireTenantPermission(tx, identity, permission);
      const existing = await tx.businessDocument.findUnique({
        where: {
          businessId_idempotencyKey: { businessId, idempotencyKey: key },
        },
      });
      if (existing) {
        if (existing.payloadHash !== hash || existing.status !== 'POSTED') {
          throw new ConflictException('Idempotency key already used');
        }
        return read(tx, existing);
      }
      if (registerRequired.has(type)) {
        const drawer = await tx.cashSession.findFirst({
          where: {
            businessId, openedBy: userId, status: 'OPEN',
            register: { businessId, branchId, terminalId, active: true, account: { active: true } },
          },
          select: { id: true },
          orderBy: { id: 'asc' },
        });
        const locked = drawer && await tx.cashSession.updateMany({
          where: { id: drawer.id, status: 'OPEN' }, data: { status: 'OPEN' },
        });
        if (!locked?.count) throw new ConflictException({
          code: 'REGISTER_REQUIRED',
          message: 'Open your cash register before continuing.',
        });
      }
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
      });
      const [sequence] = await tx.$queryRaw<{ number: bigint }[]>`
        INSERT INTO core.document_sequences (id, business_id, branch_id, document_type, next_number)
        VALUES (gen_random_uuid(), ${businessId}::uuid, ${branchId}::uuid, ${type}, 2)
        ON CONFLICT (branch_id, document_type)
        DO UPDATE SET next_number = core.document_sequences.next_number + 1
        RETURNING next_number - 1 AS number`;
      const document = await tx.businessDocument.create({
        data: {
          businessId,
          branchId,
          terminalId,
          documentType: type,
          number: String(sequence.number),
          businessDate: businessDate(business.timezone, now),
          status: 'DRAFT',
          idempotencyKey: key,
          payloadHash: hash,
        },
      });
      await apply(tx, document);
      const posted = await tx.businessDocument.update({
        where: { id: document.id },
        data: { status: 'POSTED' },
      });
      const event = {
        documentId: posted.id,
        documentType: type,
        branchId,
        terminalId,
      };
      await tx.auditLog.create({
        data: {
          businessId,
          userId,
          documentId: posted.id,
          action: `${type}.posted`,
          details: event,
        },
      });
      await tx.syncOutbox.create({
        data: {
          businessId,
          documentId: posted.id,
          eventType: `${type}.posted`,
          payload: event,
          status: 'PENDING',
        },
      });
      return read(tx, posted);
    });
  }
}

export type PostingLine = {
  accountId: string;
  debit?: Decimal;
  credit?: Decimal;
  customerId?: string;
  supplierId?: string;
};

export async function postJournal(
  tx: Transaction,
  document: BusinessDocument,
  description: string,
  lines: PostingLine[],
  reversalOfId?: string,
) {
  const { businessId, businessDate: entryDate } = document;
  const normalized = lines.map((line) => ({
    ...line,
    debit: money(line.debit ?? 0),
    credit: money(line.credit ?? 0),
  }));
  if (
    normalized.some(
      (line) =>
        !line.debit.isFinite() ||
        !line.credit.isFinite() ||
        line.debit.lt(0) ||
        line.credit.lt(0) ||
        line.debit.isZero() === line.credit.isZero(),
    )
  ) {
    throw new BadRequestException(
      'Each journal line requires one positive debit or credit',
    );
  }
  const balance = normalized.reduce(
    (total, line) => total.plus(line.debit).minus(line.credit),
    decimal(0),
  );
  if (normalized.length < 2 || !balance.isZero())
    throw new BadRequestException('Journal must balance');
  const accountIds = [...new Set(normalized.map((line) => line.accountId))];
  const accountCount = await tx.ledgerAccount.count({
    where: {
      id: { in: accountIds },
      businessId,
      active: reversalOfId ? undefined : true,
    },
  });
  if (accountCount !== accountIds.length)
    throw new BadRequestException('Invalid ledger account');
  const periods = await tx.accountingPeriod.findMany({
    where: {
      businessId,
      status: 'OPEN',
      startDate: { lte: entryDate },
      endDate: { gte: entryDate },
    },
    take: 2,
  });
  if (periods.length !== 1)
    throw new ConflictException(
      'Posting requires exactly one open accounting period',
    );
  const journal = await tx.journalEntry.create({
    data: {
      businessId,
      documentId: document.id,
      periodId: periods[0].id,
      entryDate,
      description,
      reversalOfId,
      status: 'DRAFT',
    },
  });
  const postedLines = [];
  for (const line of normalized) {
    postedLines.push(
      await tx.journalLine.create({
        data: { ...line, businessId, entryId: journal.id },
      }),
    );
  }
  await tx.journalEntry.update({
    where: { id: journal.id },
    data: { status: 'POSTED', postedAt: new Date() },
  });
  return postedLines;
}

export function weightedAverage(
  quantity: Decimal,
  average: Decimal,
  incoming: Decimal,
  cost: Decimal,
) {
  return quantity
    .times(average)
    .plus(incoming.times(cost))
    .div(quantity.plus(incoming))
    .toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP);
}
