import type { Prisma } from '../generated/prisma/client.js';
import type { RetailIdentity } from './auth.js';

export const CARD_DEVICE = 'CARD_TERMINAL';
export type CardTerminalMode = 'STANDALONE' | 'INTEGRATED';
const objectValue = (value?: Prisma.JsonValue) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
export function cardDeviceDetails(configuration: Prisma.JsonValue) {
  const config = objectValue(configuration);
  // Legacy registered terminals are standalone. Reject malformed modes.
  const mode: CardTerminalMode | null = config.mode === undefined || config.mode === 'STANDALONE' ? 'STANDALONE' : config.mode === 'INTEGRATED' ? 'INTEGRATED' : null;
  return typeof config.code === 'string' && typeof config.accountId === 'string' && config.active === true && mode
    ? { code: config.code, accountId: config.accountId, mode } : null;
}
export async function eligibleCardAccount(tx: Prisma.TransactionClient, businessId: string, branchId: string, accountId: string) {
  const business = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { currency: true } });
  return tx.financialAccount.findFirst({
    where: { id: accountId, businessId, active: true, currency: business.currency,
      OR: [{ branchId }, { branchId: null }], ledgerAccount: { active: true, code: { in: ['1130', '1140'] } } },
    select: { id: true, name: true },
  });
}
export async function assignedCardTerminal(tx: Prisma.TransactionClient, identity: RetailIdentity) {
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
  if (profile.terminalId !== terminalId || typeof profile.cardTerminalId !== 'string') return null;
  const device = await tx.device.findFirst({ where: { id: profile.cardTerminalId, businessId, terminalId, deviceType: CARD_DEVICE } });
  if (!device) return null;
  const details = cardDeviceDetails(device.configuration);
  if (!details) return null;
  const account = await eligibleCardAccount(tx, businessId, branchId, details.accountId);
  return account ? { id: device.id, code: details.code, accountId: account.id, mode: details.mode } : null;
}
