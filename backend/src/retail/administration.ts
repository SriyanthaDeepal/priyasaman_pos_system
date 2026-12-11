import {
  BadRequestException,
  Body,
  ConflictException,
  ForbiddenException,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { hash } from 'bcrypt';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { CARD_DEVICE, cardDeviceDetails, eligibleCardAccount, type CardTerminalMode } from './card-terminals.js';
import { receivingBank, validMerchantQr } from './mobile-payments.js';

const additionalRoles = {
  INVENTORY_OFFICER: { name: 'Inventory Officer', permissions: ['inventory.manage', 'products.manage'] },
  WAREHOUSE_CARETAKER: { name: 'Warehouse Caretaker', permissions: ['inventory.manage'] },
  ACCOUNTANT: { name: 'Accountant', permissions: ['reports.read', 'cash.manage', 'expenses.manage'] },
  SALES_ASSISTANT: { name: 'Sales Assistant', permissions: ['sales.read', 'customers.manage'] },
} as const;
const employeeRoles = ['ADMIN', 'MANAGER', 'CASHIER', ...Object.keys(additionalRoles)];

class EmployeeProfileDto {
  @IsOptional() @IsString() @Length(0, 50) phone?: string;
  @IsOptional() @IsEmail() @Length(1, 254) email?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) joinedDate?: string;
  @IsOptional() @IsString() @Length(0, 500) address?: string;
  @IsOptional() @IsUUID() terminalId?: string;
  @IsOptional() @IsUUID() cardTerminalId?: string | null;
  @IsOptional() @IsString() @Length(1, 80) cardTerminalCode?: string;
  @IsOptional() @IsUUID() cardAccountId?: string;
  @IsOptional() @IsIn(['STANDALONE', 'INTEGRATED']) cardTerminalMode?: CardTerminalMode;
  @IsOptional() @IsUUID() mobileAccountId?: string | null;
  @IsOptional() @IsString() @Length(1, 44000) mobileQrImage?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}

class EmployeeDto extends EmployeeProfileDto {
  @Matches(/^[A-Za-z0-9._-]{3,100}$/) username: string;
  @IsString() @Length(1, 150) fullName: string;
  @IsString() @Length(12, 72) password: string;
  @IsIn(employeeRoles) role: string;
  @IsOptional() @IsUUID() branchId?: string;
}

class EmployeeEditDto extends EmployeeProfileDto {
  @IsString() @Length(1, 150) fullName: string;
  @Matches(/^[A-Za-z0-9._-]{3,100}$/) username: string;
  @IsOptional() @IsString() @Length(12, 72) password?: string;
  @IsOptional() @IsIn(employeeRoles) role?: string;
  @IsOptional() @IsUUID() branchId?: string;
}

class EmployeeState {
  @IsBoolean() active: boolean;
}

class EmployeeRoleDto {
  @IsIn(employeeRoles) role: string;
  @IsOptional() @IsUUID() branchId?: string;
}

class SettingsDto {
  @IsOptional() @IsString() @Length(1, 200) displayName?: string;
  @IsOptional() @IsString() @Length(1, 200) legalName?: string;
  @IsOptional() @IsEmail() @Length(1, 254) email?: string;
  @IsOptional() @IsString() @Length(1, 50) phone?: string;
  @IsOptional() @IsString() @Length(1, 300) address?: string;
  @IsOptional() @IsString() @Length(1, 100) taxNumber?: string;
  @IsOptional() @IsString() @Length(1, 100) registrationNumber?: string;
  @IsOptional() @IsIn(['EN', 'SI']) language?: string;
  @IsOptional() @Matches(/^[A-Z]{3}$/) currency?: string;
  @IsOptional() @IsString() @Length(1, 100) timezone?: string;
  @IsOptional()
  @IsIn([
    'cart',
    'shirt',
    'bakery',
    'restaurant',
    'pharmacy',
    'electronics',
    'store',
  ])
  brandIcon?: string;
  @IsOptional() @IsString() @Length(1, 100) businessType?: string;
  @IsOptional() @IsBoolean() taxEnabled?: boolean;
}

const jsonObject = (value?: Prisma.JsonValue) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

const employeeSelect = {
  id: true,
  active: true,
  user: { select: { id: true, username: true, fullName: true, active: true } },
  roleAssignment_membershipId_list: {
    select: { branchId: true, role: { select: { code: true, name: true } } },
  },
} satisfies Prisma.MembershipSelect;

@Injectable()
export class RetailAdministration {
  constructor(private readonly db: DatabaseService) {}

  private async assignmentRole(tx: Prisma.TransactionClient, businessId: string, code: string) {
    const where = { businessId_code: { businessId, code } };
    const existing = await tx.role.findUnique({ where });
    if (existing || !Object.hasOwn(additionalRoles, code)) return existing;
    const definition = additionalRoles[code as keyof typeof additionalRoles];
    const permissions = await tx.permission.findMany({ where: { code: { in: [...definition.permissions] } }, select: { id: true } });
    if (permissions.length !== definition.permissions.length) throw new ConflictException('Permissions for this role have not been configured');
    const role = await tx.role.upsert({ where, create: { businessId, code, name: definition.name }, update: {} });
    await tx.rolePermission.createMany({
      data: permissions.map(({ id: permissionId }) => ({ businessId, roleId: role.id, permissionId })),
      skipDuplicates: true,
    });
    return role;
  }

  employees(identity: RetailIdentity) {
    const { businessId, userId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(
        tx,
        { businessId, userId },
        'employees.manage',
      );
      const employees = await tx.membership.findMany({
        where: { businessId },
        select: employeeSelect,
        orderBy: { id: 'asc' },
      });
      const settings = await tx.businessSetting.findUnique({ where: { businessId } });
      const profiles = jsonObject(jsonObject(settings?.preferences).employeeProfiles);
      return employees.map(employee => ({ ...employee, profile: jsonObject(profiles[employee.id]) }));
    });
  }

  private async requireCardAdmin(tx: Prisma.TransactionClient, identity: RetailIdentity) {
    await requireTenantPermission(tx, { businessId: identity.businessId, userId: identity.userId }, 'employees.manage');
    await requireTenantPermission(tx, { businessId: identity.businessId, userId: identity.userId }, 'settings.manage');
    const admin = await tx.membership.findFirst({ where: { businessId: identity.businessId, userId: identity.userId, active: true,
      roleAssignment_membershipId_list: { some: { businessId: identity.businessId, branchId: null, role: { code: 'ADMIN' } } } } });
    if (!admin) throw new ForbiddenException('Only an administrator can configure card terminal assignments');
  }

  cardTerminalOptions(identity: RetailIdentity) {
    const { businessId } = identity;
    return this.db.transaction(async tx => {
      await requireTenantPermission(tx, { businessId, userId: identity.userId }, 'employees.manage');
      const admin = await tx.membership.findFirst({ where: { businessId, userId: identity.userId, active: true,
        roleAssignment_membershipId_list: { some: { businessId, branchId: null, role: { code: 'ADMIN' } } } } });
      if (!admin) return { allowed: false, devices: [], accounts: [], mobileAccounts: [] };
      await this.requireCardAdmin(tx, identity);
      const business = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { currency: true } });
      const accounts = await tx.financialAccount.findMany({ where: { businessId, active: true, currency: business.currency,
        ledgerAccount: { active: true, code: { in: ['1130', '1140'] } } },
        select: { id: true, name: true, branchId: true }, orderBy: { name: 'asc' } });
      const devices = await tx.device.findMany({ where: { businessId, deviceType: CARD_DEVICE, terminal: { businessId, active: true } },
        select: { id: true, terminalId: true, configuration: true } });
      const bankAccounts = await tx.bankAccount.findMany({ where: { businessId, account: { businessId, active: true, currency: business.currency,
        accountType: 'BANK', ledgerAccount: { active: true, code: '1130' } } },
        select: { accountId: true, bankName: true, lastFour: true, bankBranch: true, account: { select: { name: true, branchId: true } } } });
      const mobileAccounts = bankAccounts.filter(bank => bank.bankBranch?.trim()).map(bank => ({
        id: bank.accountId, name: bank.account.name + ' · ' + bank.bankName + ' · •••• ' + bank.lastFour, branchId: bank.account.branchId,
      }));
      return { allowed: true, accounts, mobileAccounts, devices: devices.flatMap(device => {
        const details = cardDeviceDetails(device.configuration);
        return details ? [{ id: device.id, terminalId: device.terminalId, ...details }] : [];
      }) };
    });
  }

  private async employeeProfile(tx: Prisma.TransactionClient, identity: RetailIdentity, id: string, input: EmployeeProfileDto) {
    const { businessId, userId } = identity;
    const settings = await tx.businessSetting.findUnique({ where: { businessId } });
    const preferences = jsonObject(settings?.preferences);
    const profiles = jsonObject(preferences.employeeProfiles);
    const previous = jsonObject(profiles[id]);
    const member = await tx.membership.findFirstOrThrow({ where: { id, businessId }, select: employeeSelect });
    const assignment = member.roleAssignment_membershipId_list.find(row => row.role.code === 'CASHIER' && row.branchId);
    const terminalId = input.terminalId ?? null;
    let cardTerminalId = assignment && terminalId && previous.terminalId === terminalId && typeof previous.cardTerminalId === 'string'
      ? previous.cardTerminalId : null;
    const requested = input.cardTerminalId !== undefined || input.cardTerminalCode !== undefined || input.cardAccountId !== undefined || input.cardTerminalMode !== undefined;
    if (requested) {
      await this.requireCardAdmin(tx, identity);
      if (member.user.id === userId) throw new ConflictException('You cannot change your own card terminal assignment');
      if (input.cardTerminalCode !== undefined || input.cardAccountId !== undefined) {
        if (input.cardTerminalId || !assignment?.branchId || !terminalId || !input.cardTerminalCode?.trim() || !input.cardAccountId)
          throw new BadRequestException('Select a cashier POS terminal, card terminal code and receiving account');
        await this.validateEmployeeTerminal(tx, businessId, 'CASHIER', assignment.branchId, terminalId);
        const account = await eligibleCardAccount(tx, businessId, assignment.branchId, input.cardAccountId);
        if (!account) throw new BadRequestException('Receiving account unavailable for this branch');
        const code = input.cardTerminalCode.trim();
        const devices = await tx.device.findMany({ where: { businessId, deviceType: CARD_DEVICE } });
        if (devices.some(device => cardDeviceDetails(device.configuration)?.code.toLowerCase() === code.toLowerCase()))
          throw new ConflictException('Card terminal code already exists. Select the registered terminal.');
        const device = await tx.device.create({ data: { businessId, terminalId, deviceType: CARD_DEVICE,
          configuration: { code, accountId: account.id, active: true, mode: input.cardTerminalMode ?? 'STANDALONE' } } });
        cardTerminalId = device.id;
      } else if (input.cardTerminalId) {
        if (!assignment?.branchId || !terminalId) throw new BadRequestException('Assign a cashier POS terminal first');
        await this.validateEmployeeTerminal(tx, businessId, 'CASHIER', assignment.branchId, terminalId);
        const device = await tx.device.findFirst({ where: { id: input.cardTerminalId, businessId, terminalId, deviceType: CARD_DEVICE } });
        const details = device && cardDeviceDetails(device.configuration);
        if (!device || !details || !await eligibleCardAccount(tx, businessId, assignment.branchId, details.accountId))
          throw new BadRequestException('Card terminal or its receiving account is unavailable');
        if (input.cardTerminalMode && input.cardTerminalMode !== details.mode) {
          await tx.device.update({ where: { id: device.id }, data: { configuration: {
            ...jsonObject(device.configuration), mode: input.cardTerminalMode,
          } as Prisma.InputJsonObject } });
          await tx.auditLog.create({ data: { businessId, userId, action: 'card-terminal.mode.change',
            details: { cardTerminalId: device.id, previousMode: details.mode, mode: input.cardTerminalMode } } });
        }
        cardTerminalId = device.id;
      } else {
        if (input.cardTerminalMode !== undefined) throw new BadRequestException('Select a card terminal before changing its mode');
        cardTerminalId = null;
      }
    }
    let mobileAccountId = assignment && terminalId && previous.terminalId === terminalId && typeof previous.mobileAccountId === 'string'
      ? previous.mobileAccountId : null;
    let mobileQrImage = mobileAccountId && validMerchantQr(previous.mobileQrImage) ? previous.mobileQrImage : null;
    if (input.mobileAccountId !== undefined || input.mobileQrImage !== undefined) {
      await this.requireCardAdmin(tx, identity);
      if (member.user.id === userId) throw new ConflictException('You cannot change your own mobile payment assignment');
      if (input.mobileAccountId !== undefined && input.mobileAccountId !== mobileAccountId) {
        mobileAccountId = input.mobileAccountId;
        mobileQrImage = null;
      }
      if (mobileAccountId) {
        if (!assignment?.branchId || !terminalId) throw new BadRequestException('Assign a cashier POS terminal first');
        await this.validateEmployeeTerminal(tx, businessId, 'CASHIER', assignment.branchId, terminalId);
        if (!await receivingBank(tx, businessId, assignment.branchId, mobileAccountId))
          throw new BadRequestException('Receiving bank account is unavailable or its account number, holder or branch is incomplete');
      }
      if (input.mobileQrImage !== undefined) {
        if (input.mobileQrImage !== null && (!mobileAccountId || !validMerchantQr(input.mobileQrImage)))
          throw new BadRequestException('Select a receiving account and upload its merchant QR as a square PNG (up to 32 KB)');
        mobileQrImage = input.mobileQrImage;
      }
      if (!mobileAccountId) mobileQrImage = null;
    }
    if ((previous.mobileAccountId ?? null) !== mobileAccountId || (previous.mobileQrImage ?? null) !== mobileQrImage) {
      await tx.auditLog.create({ data: { businessId, userId, action: 'employee.mobile-payment.assign',
        details: { membershipId: id, terminalId, previousAccountId: previous.mobileAccountId ?? null, accountId: mobileAccountId, qrConfigured: Boolean(mobileQrImage) } } });
    }
    const profile = {
      ...previous, phone: input.phone ?? "", email: input.email ?? "", joinedDate: input.joinedDate ?? "",
      address: input.address ?? "", terminalId, cardTerminalId, mobileAccountId, mobileQrImage,
    };
    if ((previous.cardTerminalId ?? null) !== cardTerminalId) {
      await tx.auditLog.create({ data: { businessId, userId, action: 'employee.card-terminal.assign',
        details: { membershipId: id, previousCardTerminalId: previous.cardTerminalId ?? null, cardTerminalId, terminalId } } });
    }
    const next = { ...preferences, employeeProfiles: { ...profiles, [id]: profile } } as Prisma.InputJsonObject;
    await tx.businessSetting.upsert({
      where: { businessId },
      create: { businessId, language: 'EN', branding: {}, preferences: next },
      update: { preferences: next },
    });
    return profile;
  }

  private async validateEmployeeTerminal(tx: Prisma.TransactionClient, businessId: string, role?: string, branchId?: string, terminalId?: string) {
    if (!terminalId) return;
    if (role && role !== 'CASHIER') throw new BadRequestException('Select a terminal only for a cashier');
    if (!(await tx.terminal.findFirst({ where: { id: terminalId, businessId, branchId, active: true } }))) {
      throw new BadRequestException('Select an active terminal in the assigned branch');
    }
  }

  async employee(identity: RetailIdentity, input: EmployeeDto) {
    const { businessId, userId } = identity;
    await this.db.transaction((tx) =>
      requireTenantPermission(tx, { businessId, userId }, 'employees.manage'),
    );
    if (Buffer.byteLength(input.password) > 72)
      throw new BadRequestException('Password must fit the bcrypt byte limit');
    const passwordHash = await hash(input.password, 12);
    try {
      return await this.db.retryableTransaction(async (tx) => {
        await requireTenantPermission(
          tx,
          { businessId, userId },
          'employees.manage',
        );
        const role = await this.assignmentRole(tx, businessId, input.role);
        if (input.role === 'CASHIER' && (!input.branchId || !input.terminalId)) throw new BadRequestException('Select a branch and POS terminal for the cashier');
        if (input.terminalId && !input.branchId) throw new BadRequestException('Select a branch for the terminal');
        await this.validateEmployeeTerminal(tx, businessId, input.role, input.branchId, input.terminalId);
        if (
          !role ||
          (input.branchId &&
            !(await tx.branch.findFirst({
              where: { id: input.branchId, businessId },
            })))
        ) {
          throw new NotFoundException('Role or branch unavailable');
        }
        const user = await tx.user.create({
          data: {
            username: input.username,
            fullName: input.fullName,
            passwordHash,
          },
        });
        const membership = await tx.membership.create({
          data: { businessId, userId: user.id, active: input.active },
        });
        await tx.roleAssignment.create({
          data: {
            businessId,
            membershipId: membership.id,
            roleId: role.id,
            branchId: input.branchId,
          },
        });
        await tx.auditLog.create({
          data: {
            businessId,
            userId,
            action: 'employee.create',
            details: { membershipId: membership.id, role: role.code },
          },
        });
        const employee = await tx.membership.findUniqueOrThrow({
          where: { id: membership.id },
          select: employeeSelect,
        });
        const profile = await this.employeeProfile(tx, identity, membership.id, input);
        return { ...employee, profile };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username unavailable');
      }
      throw error;
    }
  }

  async editEmployee(identity: RetailIdentity, id: string, input: EmployeeEditDto) {
    const { businessId, userId } = identity;
    await this.db.transaction(tx => requireTenantPermission(tx, { businessId, userId }, 'employees.manage'));
    if (input.password && Buffer.byteLength(input.password) > 72) {
      throw new BadRequestException('Password must fit the bcrypt byte limit');
    }
    const passwordHash = input.password ? await hash(input.password, 12) : undefined;
    try {
      return await this.db.retryableTransaction(async tx => {
        await requireTenantPermission(tx, { businessId, userId }, 'employees.manage');
        const member = await tx.membership.findFirst({ where: { id, businessId }, select: employeeSelect });
        if (!member) throw new NotFoundException('Employee unavailable');
        const self = member.user.id === userId;
        if (self && (input.active === false || input.role)) throw new ConflictException('You cannot change your own assignment or disable your access');
        const accountChanged = input.username !== member.user.username || input.fullName !== member.user.fullName || Boolean(passwordHash);
        if (accountChanged && !self && await tx.membership.count({ where: { userId: member.user.id } }) > 1) {
          throw new ConflictException('This account is shared across businesses. Its owner must update the account.');
        }
        if (input.role) {
          if (input.role === 'CASHIER' && (!input.branchId || !input.terminalId)) throw new BadRequestException('Select a branch and POS terminal for the cashier');
          const role = await this.assignmentRole(tx, businessId, input.role);
          if (!role || input.branchId && !(await tx.branch.findFirst({ where: { id: input.branchId, businessId } }))) {
            throw new NotFoundException('Role or branch unavailable');
          }
          if (input.terminalId && !input.branchId) throw new BadRequestException('Select a branch for the terminal');
          await this.validateEmployeeTerminal(tx, businessId, input.role, input.branchId, input.terminalId);
          await tx.roleAssignment.deleteMany({ where: { businessId, membershipId: id } });
          await tx.roleAssignment.create({ data: { businessId, membershipId: id, roleId: role.id, branchId: input.branchId } });
        } else if (input.terminalId) {
          const assignment = member.roleAssignment_membershipId_list.find(item => item.role.code === 'CASHIER' && item.branchId);
          if (!assignment?.branchId) throw new BadRequestException('Select a cashier assignment and branch');
          await this.validateEmployeeTerminal(tx, businessId, 'CASHIER', assignment.branchId, input.terminalId);
        }
        if (accountChanged) await tx.user.update({ where: { id: member.user.id }, data: {
          fullName: input.fullName, username: input.username, passwordHash,
        } });
        if (input.active !== undefined) await tx.membership.update({ where: { businessId_id: { businessId, id } }, data: { active: input.active } });
        if (input.active === false || input.role || passwordHash) {
          await tx.authSession.updateMany({ where: { membershipId: id, businessId, revokedAt: null, ...(self ? { id: { not: identity.sessionId } } : {}) }, data: { revokedAt: new Date() } });
        }
        const profile = await this.employeeProfile(tx, identity, id, input);
        await tx.auditLog.create({ data: { businessId, userId, action: 'employee.update', details: { membershipId: id } } });
        const employee = await tx.membership.findUniqueOrThrow({ where: { businessId_id: { businessId, id } }, select: employeeSelect });
        return { ...employee, profile };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Username unavailable');
      throw error;
    }
  }

  setEmployeeState(identity: RetailIdentity, id: string, active: boolean) {
    const { businessId, userId } = identity;
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(
        tx,
        { businessId, userId },
        'employees.manage',
      );
      const membership = await tx.membership.findFirst({
        where: { id, businessId },
      });
      if (!membership) throw new NotFoundException('Employee unavailable');
      if (membership.userId === userId && !active)
        throw new ConflictException(
          'An employee cannot disable their own access',
        );
      if (!active)
        await tx.authSession.updateMany({
          where: { businessId, membershipId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      await tx.auditLog.create({
        data: {
          businessId,
          userId,
          action: 'employee.state',
          details: { membershipId: id, active, terminalId: identity.terminalId },
        },
      });
      return tx.membership.update({
        where: { businessId_id: { businessId, id } },
        data: { active },
        select: employeeSelect,
      });
    });
  }

  setEmployeeRole(
    identity: RetailIdentity,
    id: string,
    input: EmployeeRoleDto,
  ) {
    const { businessId, userId } = identity;
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(
        tx,
        { businessId, userId },
        'employees.manage',
      );
      const member = await tx.membership.findFirst({
        where: { id, businessId },
      });
      if (!member) throw new NotFoundException('Employee unavailable');
      if (member.userId === userId)
        throw new ConflictException(
          'An employee cannot replace their own roles',
        );
      const role = await this.assignmentRole(tx, businessId, input.role);
      if (
        !role ||
        (input.branchId &&
          !(await tx.branch.findFirst({
            where: { businessId, id: input.branchId },
          })))
      ) {
        throw new NotFoundException('Role or branch unavailable');
      }
      const previous = await tx.roleAssignment.findMany({
        where: { businessId, membershipId: id },
        select: { roleId: true, branchId: true },
      });
      await tx.roleAssignment.deleteMany({
        where: { businessId, membershipId: id },
      });
      await tx.roleAssignment.create({
        data: {
          businessId,
          membershipId: id,
          roleId: role.id,
          branchId: input.branchId,
        },
      });
      // A role/branch change must not silently reactivate an old card assignment.
      const settings = await tx.businessSetting.findUnique({ where: { businessId } });
      const preferences = jsonObject(settings?.preferences);
      const profiles = jsonObject(preferences.employeeProfiles);
      const profile = jsonObject(profiles[id]);
      if ((typeof profile.cardTerminalId === 'string' || typeof profile.mobileAccountId === 'string') && (input.role !== 'CASHIER' ||
          !previous.some(row => row.roleId === role.id && row.branchId === input.branchId))) {
        await tx.businessSetting.update({ where: { businessId }, data: {
          preferences: { ...preferences, employeeProfiles: { ...profiles, [id]: { ...profile, cardTerminalId: null, mobileAccountId: null, mobileQrImage: null } } } as Prisma.InputJsonObject,
        } });
        await tx.auditLog.create({ data: { businessId, userId, action: 'employee.card-terminal.assign',
          details: { membershipId: id, previousCardTerminalId: profile.cardTerminalId ?? null, cardTerminalId: null, previousMobileAccountId: profile.mobileAccountId ?? null, mobileAccountId: null } } });
      }
      await tx.authSession.updateMany({
        where: { businessId, membershipId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          businessId,
          userId,
          action: 'employee.roles',
          details: {
            membershipId: id,
            roleId: role.id,
            branchId: input.branchId ?? null,
            terminalId: identity.terminalId,
            previous,
          },
        },
      });
      return tx.membership.findUniqueOrThrow({
        where: { id },
        select: employeeSelect,
      });
    });
  }

  settings(identity: RetailIdentity) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.read');
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
      });
      const settings = await tx.businessSetting.findUnique({
        where: { businessId },
      });
      const branch = await tx.branch.findFirstOrThrow({
        where: { id: branchId, businessId },
      });
      return {
        business,
        language: settings?.language,
        branding: settings?.branding,
        branch,
      };
    });
  }

  updateSettings(identity: RetailIdentity, input: SettingsDto) {
    const { businessId, userId } = identity;
    if (input.timezone) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: input.timezone });
      } catch {
        throw new BadRequestException('Invalid IANA time zone');
      }
    }
    if (
      input.currency &&
      !Intl.supportedValuesOf('currency').includes(input.currency)
    ) {
      throw new BadRequestException('Unsupported currency');
    }
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(
        tx,
        { businessId, userId },
        'settings.manage',
      );
      const {
        language,
        displayName,
        legalName,
        email,
        phone,
        address,
        taxNumber,
        registrationNumber,
        currency,
        timezone,
        brandIcon,
        businessType,
        taxEnabled,
      } = input;
      if (currency) {
        const current = await tx.business.findUniqueOrThrow({
          where: { id: businessId },
        });
        if (current.currency !== currency) {
          if (
            await tx.businessDocument.count({
              where: { businessId, status: 'POSTED' },
            })
          ) {
            throw new ConflictException(
              'Currency cannot change after posting begins',
            );
          }
          await tx.financialAccount.updateMany({
            where: { businessId },
            data: { currency },
          });
        }
      }
      const business = await tx.business.update({
        where: { id: businessId },
        data: {
          displayName: displayName ?? undefined,
          legalName: legalName ?? undefined,
          email,
          phone,
          address,
          taxNumber,
          registrationNumber,
          currency: currency ?? undefined,
          timezone: timezone ?? undefined,
        },
      });
      if (
        language ||
        brandIcon ||
        businessType ||
        displayName ||
        taxEnabled != null
      ) {
        const current = await tx.businessSetting.findUnique({
          where: { businessId },
        });
        const branding = {
          ...jsonObject(current?.branding),
          ...(displayName ? { displayName } : {}),
          ...(brandIcon ? { icon: brandIcon } : {}),
          ...(businessType ? { businessType } : {}),
        };
        const preferences = {
          ...jsonObject(current?.preferences),
          ...(taxEnabled == null ? {} : { taxEnabled }),
        };
        await tx.businessSetting.upsert({
          where: { businessId },
          update: { language: language ?? undefined, branding, preferences },
          create: {
            businessId,
            language: language ?? 'EN',
            branding,
            preferences,
          },
        });
      }
      await tx.auditLog.create({
        data: { businessId, userId, action: 'settings.update', details: {} },
      });
      return business;
    });
  }
}

@Controller('api/v1/employees')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailEmployeesController {
  constructor(private readonly administration: RetailAdministration) {}

  @Get()
  list(@Identity() identity: RetailIdentity) {
    return this.administration.employees(identity);
  }

  @Get('card-terminal-options')
  cardTerminalOptions(@Identity() identity: RetailIdentity) {
    return this.administration.cardTerminalOptions(identity);
  }

  @Post()
  create(@Identity() identity: RetailIdentity, @Body() input: EmployeeDto) {
    return this.administration.employee(identity, input);
  }

  @Patch(':id/state')
  update(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: EmployeeState,
  ) {
    return this.administration.setEmployeeState(identity, id, input.active);
  }

  @Patch(':id')
  edit(@Identity() identity: RetailIdentity, @Param('id', ParseUUIDPipe) id: string, @Body() input: EmployeeEditDto) {
    return this.administration.editEmployee(identity, id, input);
  }

  @Patch(':id/role')
  role(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: EmployeeRoleDto,
  ) {
    return this.administration.setEmployeeRole(identity, id, input);
  }
}

@Controller('api/v1/settings')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailSettingsController {
  constructor(private readonly administration: RetailAdministration) {}

  @Get()
  get(@Identity() identity: RetailIdentity) {
    return this.administration.settings(identity);
  }

  @Patch()
  update(@Identity() identity: RetailIdentity, @Body() input: SettingsDto) {
    return this.administration.updateSettings(identity, input);
  }
}
