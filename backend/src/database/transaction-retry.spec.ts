import { describe, expect, it, vi } from 'vitest';
import { retryTransaction } from './transaction-retry.js';

describe('transaction retry', () => {
  const conflict = Object.assign(new Error('conflict'), { code: 'P2034' });
  it('returns successful result without retry', async () => {
    const work = vi.fn().mockResolvedValue(42);
    expect(await retryTransaction(work)).toBe(42);
    expect(work).toHaveBeenCalledTimes(1);
  });
  it('retries a confirmed transaction conflict', async () => {
    const work = vi.fn().mockRejectedValueOnce(conflict).mockResolvedValue(42);
    expect(await retryTransaction(work)).toBe(42);
    expect(work).toHaveBeenCalledTimes(2);
  });
  it('retries raw SQL serialization failure', async () => {
    const error = Object.assign(new Error('raw query failed'), { code: 'P2010', meta: { code: '40001' } });
    const work = vi.fn().mockRejectedValueOnce(error).mockResolvedValue(42);
    expect(await retryTransaction(work)).toBe(42);
    expect(work).toHaveBeenCalledTimes(2);
  });
  it.each(['23505', '23503', 'P0001', '08006', undefined])('does not retry raw SQL error %s', async sqlstate => {
    const error = Object.assign(new Error('raw query failed'), { code: 'P2010', meta: { code: sqlstate } });
    const work = vi.fn().mockRejectedValue(error);
    await expect(retryTransaction(work)).rejects.toBe(error);
    expect(work).toHaveBeenCalledTimes(1);
  });
  it('retries the observed Prisma pg adapter serialization error', async () => {
    const cause = { originalCode: '40001', kind: 'TransactionWriteConflict' };
    const driverAdapterError = Object.assign(new Error('TransactionWriteConflict'), { cause });
    const error = Object.assign(new Error('raw query failed'), { code: 'P2010', meta: { driverAdapterError } });
    const work = vi.fn().mockRejectedValueOnce(error).mockResolvedValue(42);
    expect(await retryTransaction(work)).toBe(42);
    expect(work).toHaveBeenCalledTimes(2);
  });
  it.each([
    { originalCode: '23505', kind: 'UniqueConstraintViolation' },
    { originalCode: '40001', kind: 'Unknown' },
    { originalCode: '08006', kind: 'ConnectionClosed' },
    { kind: 'TransactionWriteConflict' },
    null,
  ])('does not retry unrelated or incomplete adapter cause %j', async cause => {
    const error = Object.assign(new Error('raw query failed'), {
      code: 'P2010', meta: { driverAdapterError: { cause } },
    });
    const work = vi.fn().mockRejectedValue(error);
    await expect(retryTransaction(work)).rejects.toBe(error);
    expect(work).toHaveBeenCalledTimes(1);
  });
  it('stops after three attempts', async () => {
    const work = vi.fn().mockRejectedValue(conflict);
    await expect(retryTransaction(work)).rejects.toBe(conflict);
    expect(work).toHaveBeenCalledTimes(3);
  });
  it.each(['P2002', 'P2003', 'P2028', 'ECONNRESET', 'P1001'])('does not retry %s', async code => {
    const error = Object.assign(new Error('failure'), { code });
    const work = vi.fn().mockRejectedValue(error);
    await expect(retryTransaction(work)).rejects.toBe(error);
    expect(work).toHaveBeenCalledTimes(1);
  });
});
