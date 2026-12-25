import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { RetailDayEnd } from './day-end.js';
import { money } from './posting.js';

describe('day-end terminal scoping', () => {
  it('keeps branch and terminal totals separate and includes configured idle terminals', async () => {
    const posted = [
      { terminalId: 'a', total: 100, method: 'CASH' },
      { terminalId: 'b', total: 200, method: 'CARD' },
      { terminalId: null, total: 30, method: 'CASH' },
    ];
    const byTerminal = (terminalId?: string | null) =>
      posted.filter(row => terminalId === undefined || row.terminalId === terminalId);
    const saleAggregate = vi.fn(async ({ where }: { where: { document: { terminalId?: string | null } } }) => {
      const rows = byTerminal(where.document.terminalId);
      return { _sum: { total: money(rows.reduce((sum, row) => sum + row.total, 0)) }, _count: rows.length };
    });
    const paymentFindMany = vi.fn(async ({ where }: { where: { payment: { document: { terminalId?: string | null } } } }) =>
      byTerminal(where.payment.document.terminalId).map(row => ({
        method: row.method, amount: money(row.total),
        payment: { direction: 'IN', document: { documentType: 'SALE' } },
      })));
    const emptyAggregate = vi.fn(async () => ({ _sum: { total: money(0), amount: money(0), debit: money(0), amountDelta: money(0) }, _count: 0 }));
    const tx = {
      $queryRaw: vi.fn(async () => [{ startMs: Date.UTC(2026, 11, 25), endMs: Date.UTC(2026, 11, 26) }]),
      cashSession: { findMany: vi.fn(async () => []) },
      terminal: { findMany: vi.fn(async () => [
        { id: 'a', code: 'POS-01', name: 'One', active: true },
        { id: 'b', code: 'POS-02', name: 'Two', active: true },
        { id: 'c', code: 'POS-03', name: 'Three', active: true },
      ]) },
      businessDocument: { findMany: vi.fn(async () => posted.map(row => ({ terminalId: row.terminalId }))) },
      sale: { aggregate: saleAggregate },
      salesReturn: { aggregate: emptyAggregate, count: vi.fn(async () => 0) },
      journalLine: { aggregate: emptyAggregate },
      paymentLine: { findMany: paymentFindMany },
      fundTransfer: { aggregate: emptyAggregate },
      financialEntry: { aggregate: emptyAggregate },
    } as unknown as Prisma.TransactionClient;
    const service = new RetailDayEnd({} as DatabaseService) as unknown as {
      read(tx: Prisma.TransactionClient, scope: { businessId: string; branchId: string }, date: Date, timezone: string): Promise<{
        netSales: string; terminals: { id: string; financial: { netSales: string; collected: { method: string; amount: string }[] } }[];
      }>;
    };
    const report = await service.read(tx, { businessId: 'tenant-a', branchId: 'branch-a' }, new Date('2026-12-25T00:00:00Z'), 'Asia/Colombo');
    expect(Number(report.netSales)).toBe(330);
    const totals = Object.fromEntries(report.terminals.map(row => [row.id, Number(row.financial.netSales)]));
    expect(totals).toEqual({ a: 100, b: 200, c: 0, __unassigned: 30 });
    expect(report.terminals.find(row => row.id === 'b')?.financial.collected.map(row => row.method)).toEqual(['CARD']);
    expect(report.terminals.find(row => row.id === 'c')?.financial.collected).toEqual([]);
    expect(saleAggregate).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ businessId: 'tenant-a', document: expect.objectContaining({ businessId: 'tenant-a', branchId: 'branch-a', terminalId: 'b' }) }),
    }));
  });
});
