import { describe, expect, it, vi } from 'vitest';
import { Prisma, type BusinessDocument } from '../generated/prisma/client.js';
import {
  businessDate,
  money,
  postJournal,
  weightedAverage,
} from './posting.js';

describe('retail posting arithmetic', () => {
  it('weights stock receipts in base units and preserves six decimal places', () => {
    const decimal = (value: number) => new Prisma.Decimal(value);
    expect(
      weightedAverage(
        decimal(100),
        decimal(200),
        decimal(50),
        decimal(260),
      ).toFixed(),
    ).toBe('220');
    expect(
      weightedAverage(decimal(2), decimal(1), decimal(1), decimal(2)).toFixed(),
    ).toBe('1.333333');
    expect(money('2200.00005').toFixed()).toBe('2200.0001');
  });

  it('assigns a late UTC posting to the next business day in Colombo', () => {
    const timestamp = new Date('2026-12-03T20:00:00Z');
    expect(businessDate('Asia/Colombo', timestamp).toISOString()).toBe(
      '2026-12-04T00:00:00.000Z',
    );
  });

  it('rejects an unbalanced journal before acquiring ledger or period data', async () => {
    const findAccounts = vi.fn();
    const client = {
      ledgerAccount: { count: findAccounts },
    } as unknown as Prisma.TransactionClient;
    const document = {
      businessId: 'business',
      businessDate: new Date('2026-12-04'),
    } as BusinessDocument;
    await expect(
      postJournal(client, document, 'Test posting', [
        { accountId: 'cash', debit: money('100.0001') },
        { accountId: 'revenue', credit: money('100') },
      ]),
    ).rejects.toThrow('Journal must balance');
    expect(findAccounts).not.toHaveBeenCalled();
  });
});
