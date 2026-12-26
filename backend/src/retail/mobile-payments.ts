import { createDecipheriv } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import type { RetailIdentity } from './auth.js';

const objectValue = (value?: Prisma.JsonValue) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export function validMerchantQr(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 44000 ||
      !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const bytes = Buffer.from(value.slice('data:image/png;base64,'.length), 'base64');
  if (bytes.length < 33 || bytes.length > 32768 ||
      bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
      bytes.readUInt32BE(8) !== 13 || bytes.subarray(12, 16).toString() !== 'IHDR') return false;
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  return width >= 100 && width === height && width <= 2048;
}

// Decrypt only within an authorized bank-management or designated receiving-account flow.
// Uses the same authenticated-encryption format as account creation.
export function decryptReceivingNumber(encrypted: string, businessId: string, key = process.env.POS_BANK_ENCRYPTION_KEY) {
  if (!key || !/^[0-9a-f]{64}$/i.test(key)) return null;
  const [version, iv, tag, ciphertext, ...rest] = encrypted.split('.');
  if (version !== 'v1' || !iv || !tag || !ciphertext || rest.length) return null;
  try {
    const nonce = Buffer.from(iv, 'base64url'), authTag = Buffer.from(tag, 'base64url');
    if (nonce.length !== 12 || authTag.length !== 16) return null;
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), nonce);
    decipher.setAAD(Buffer.from(businessId));
    decipher.setAuthTag(authTag);
    const number = Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
    return /^\d{4,40}$/.test(number) ? number : null;
  } catch { return null; }
}

export async function receivingBank(tx: Prisma.TransactionClient, businessId: string, branchId: string, accountId: string) {
  const { currency } = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { currency: true } });
  const banks = await tx.bankAccount.findMany({
    where: { businessId, accountId, account: { businessId, active: true, currency, accountType: 'BANK',
      OR: [{ branchId }, { branchId: null }], ledgerAccount: { active: true, code: '1130' } } },
    select: { bankName: true, holder: true, bankBranch: true, encryptedNumber: true, lastFour: true },
    take: 2,
  });
  if (banks.length !== 1) return null;
  const bank = banks[0];
  const accountNumber = decryptReceivingNumber(bank.encryptedNumber, businessId);
  if (!accountNumber || accountNumber.slice(-4) !== bank.lastFour || !bank.bankName.trim() || !bank.holder.trim() || !bank.bankBranch?.trim()) return null;
  return { accountId, bankName: bank.bankName, holder: bank.holder, accountNumber, branch: bank.bankBranch };
}

export async function assignedMobilePayment(tx: Prisma.TransactionClient, identity: RetailIdentity) {
  const { businessId, userId, branchId, terminalId, sessionId } = identity;
  const session = await tx.authSession.findFirst({
    where: { id: sessionId, businessId, terminalId, revokedAt: null, expiresAt: { gt: new Date() },
      membership: { businessId, userId, active: true, user: { active: true },
        roleAssignment_membershipId_list: { some: { businessId, branchId, role: { code: 'CASHIER' } } } },
      terminal: { businessId, branchId, active: true } },
    select: { membershipId: true },
  });
  if (!session) return null;
  const settings = await tx.businessSetting.findUnique({ where: { businessId }, select: { preferences: true } });
  const profile = objectValue(objectValue(objectValue(settings?.preferences).employeeProfiles)[session.membershipId]);
  if (profile.terminalId !== terminalId || typeof profile.mobileAccountId !== 'string') return null;
  const bank = await receivingBank(tx, businessId, branchId, profile.mobileAccountId);
  if (!bank) return null;
  return { ...bank, qrImage: validMerchantQr(profile.mobileQrImage) ? profile.mobileQrImage : null };
}
