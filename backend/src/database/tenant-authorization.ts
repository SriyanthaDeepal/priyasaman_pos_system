import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

export type TenantScope = Readonly<{ userId: string; businessId: string; branchId?: string }>;

/** userId must come from authenticated server-side identity, never request body. */
export async function requireTenantPermission(tx: Prisma.TransactionClient, scope: TenantScope, permission: string): Promise<void> {
  if (!(await hasTenantPermission(tx, scope, permission))) throw new ForbiddenException('Permission denied');
}

export async function hasTenantPermission(tx: Prisma.TransactionClient, scope: TenantScope, permission: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ allowed: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM auth.memberships m
      JOIN auth.users u ON u.id=m.user_id AND u.active
      JOIN auth.role_assignments a ON a.membership_id=m.id AND a.business_id=m.business_id
      JOIN auth.roles r ON r.id=a.role_id AND r.business_id=m.business_id
      JOIN auth.role_permissions rp ON rp.role_id=r.id AND rp.business_id=m.business_id
      JOIN auth.permissions p ON p.id=rp.permission_id
      WHERE m.active AND m.user_id=${scope.userId}::uuid AND m.business_id=${scope.businessId}::uuid
      AND p.code=${permission}
      AND (a.branch_id IS NULL OR a.branch_id=${scope.branchId ?? null}::uuid)
      AND (${scope.branchId ?? null}::uuid IS NULL OR EXISTS (
        SELECT 1 FROM core.branchs b WHERE b.id=${scope.branchId ?? null}::uuid AND b.business_id=m.business_id
      ))
    ) AS allowed`;
  return rows[0]?.allowed === true;
}
