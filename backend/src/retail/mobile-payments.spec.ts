import { createCipheriv, randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../generated/prisma/client.js';
import type { RetailIdentity } from './auth.js';
import { assignedMobilePayment, decryptReceivingNumber, validMerchantQr } from './mobile-payments.js';

describe('assigned mobile payment details', () => {
  it('decrypts only authenticated bank numbers for the correct business', () => {
    const key = randomBytes(32).toString('hex');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
    cipher.setAAD(Buffer.from('business-one'));
    const encrypted = Buffer.concat([cipher.update('000012345678'), cipher.final()]);
    const envelope = ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
    expect(decryptReceivingNumber(envelope, 'business-one', key)).toBe('000012345678');
    expect(decryptReceivingNumber(envelope, 'other-business', key)).toBeNull();
    expect(decryptReceivingNumber(envelope, 'business-one', 'bad-key')).toBeNull();
  });
  it('does not resolve a receiving account for an invalid session or mismatched terminal', async () => {
    const identity: RetailIdentity = { businessId: 'business', branchId: 'branch', terminalId: 'pos', userId: 'cashier', sessionId: 'session' };
    const authSession = { findFirst: vi.fn(async (_query: unknown) => ({ membershipId: 'employee' } as { membershipId: string } | null)) };
    const businessSetting = { findUnique: vi.fn(async () => ({ preferences: { employeeProfiles: { employee: { terminalId: 'other', mobileAccountId: 'bank' } } } })) };
    const bankAccount = { findMany: vi.fn() };
    const tx = { authSession, businessSetting, bankAccount } as unknown as Prisma.TransactionClient;
    authSession.findFirst.mockResolvedValueOnce(null);
    await expect(assignedMobilePayment(tx, identity)).resolves.toBeNull();
    expect(businessSetting.findUnique).not.toHaveBeenCalled();
    await expect(assignedMobilePayment(tx, identity)).resolves.toBeNull();
    expect(bankAccount.findMany).not.toHaveBeenCalled();
  });
  it('rejects non-PNG, oversized and malformed QR assets', () => {
    expect(validMerchantQr('https://example.com/qr.png')).toBe(false);
    expect(validMerchantQr('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(validMerchantQr('data:image/png;base64,AAAA')).toBe(false);
    expect(validMerchantQr('data:image/png;base64,' + 'A'.repeat(45000))).toBe(false);
  });
});
