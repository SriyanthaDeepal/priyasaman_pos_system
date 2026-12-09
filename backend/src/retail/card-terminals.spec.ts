import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../generated/prisma/client.js';
import type { RetailIdentity } from './auth.js';
import { assignedCardTerminal, cardDeviceDetails } from './card-terminals.js';

const identity: RetailIdentity = { businessId: 'business', branchId: 'branch', terminalId: 'pos', userId: 'cashier', sessionId: 'session' };
function fixture() {
  const authSession = { findFirst: vi.fn(async (_query: unknown) => ({ membershipId: 'employee' } as { membershipId: string } | null)) };
  const businessSetting = { findUnique: vi.fn(async (_query: unknown) => ({ preferences: { employeeProfiles: { employee: { terminalId: 'pos', cardTerminalId: 'card' } } } })) };
  const device = { findFirst: vi.fn(async (_query: unknown) => ({ id: 'card', configuration: { code: 'CARD-01', accountId: 'bank', active: true } } as { id: string; configuration: Prisma.JsonValue } | null)) };
  const financialAccount = { findFirst: vi.fn(async (_query: unknown) => ({ id: 'bank', name: 'Receiving account' } as { id: string; name: string } | null)) };
  const business = { findUniqueOrThrow: vi.fn(async () => ({ currency: 'LKR' })) };
  const tx = { authSession, businessSetting, device, financialAccount, business } as unknown as Prisma.TransactionClient;
  return { tx, authSession, businessSetting, device, financialAccount };
}
describe('cashier card terminal resolution', () => {
  it('resolves the assigned active device and eligible account from the authenticated session', async () => {
    const f = fixture();
    await expect(assignedCardTerminal(f.tx, identity)).resolves.toEqual({ id: 'card', code: 'CARD-01', accountId: 'bank', mode: 'STANDALONE' });
    expect(f.device.findFirst).toHaveBeenCalledWith({ where: { id: 'card', businessId: 'business', terminalId: 'pos', deviceType: 'CARD_TERMINAL' } });
    expect(f.financialAccount.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'bank', businessId: 'business', active: true, currency: 'LKR', OR: [{ branchId: 'branch' }, { branchId: null }] }) }));
  });
  it('rejects a revoked or unauthorized session before reading assignments', async () => {
    const f = fixture(); f.authSession.findFirst.mockResolvedValueOnce(null);
    await expect(assignedCardTerminal(f.tx, identity)).resolves.toBeNull();
    expect(f.device.findFirst).not.toHaveBeenCalled();
  });
  it('rejects a profile for another POS terminal', async () => {
    const f = fixture();
    f.businessSetting.findUnique.mockResolvedValueOnce({ preferences: { employeeProfiles: { employee: { terminalId: 'other', cardTerminalId: 'card' } } } });
    await expect(assignedCardTerminal(f.tx, identity)).resolves.toBeNull();
    expect(f.device.findFirst).not.toHaveBeenCalled();
  });
  it('rejects a missing device and a disabled or ineligible receiving account', async () => {
    const f = fixture(); f.device.findFirst.mockResolvedValueOnce(null);
    await expect(assignedCardTerminal(f.tx, identity)).resolves.toBeNull();
    f.financialAccount.findFirst.mockResolvedValueOnce(null);
    await expect(assignedCardTerminal(f.tx, identity)).resolves.toBeNull();
  });
  it('returns integrated mode only from persisted device configuration', async () => {
    const f = fixture();
    f.device.findFirst.mockResolvedValueOnce({ id: 'card', configuration: { code: 'CARD-01', accountId: 'bank', active: true, mode: 'INTEGRATED' } });
    await expect(assignedCardTerminal(f.tx, identity)).resolves.toEqual({ id: 'card', code: 'CARD-01', accountId: 'bank', mode: 'INTEGRATED' });
    expect(cardDeviceDetails({ code: 'CARD-01', accountId: 'bank', active: true, mode: 'invalid' })).toBeNull();
  });
  it('does not accept inactive or incomplete card configuration', () => {
    expect(cardDeviceDetails({ code: 'CARD-01', accountId: 'bank', active: false })).toBeNull();
    expect(cardDeviceDetails({ code: 'CARD-01', active: true })).toBeNull();
  });
});
