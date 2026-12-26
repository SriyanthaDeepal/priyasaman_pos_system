import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  ServiceUnavailableException,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { createCipheriv, randomBytes } from 'node:crypto';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';

import { decryptReceivingNumber } from './mobile-payments.js';

class LocationDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,40}$/) code: string;
  @IsString() @Length(1, 150) name: string;
}

class BranchLocationDto extends LocationDto {
  @IsUUID() branchId: string;
}

class WarehouseDetailsDto extends LocationDto {
  @IsOptional() @IsIn(['GENERAL', 'COLD', 'OTHER']) storageType?: string;
  @IsOptional() @IsString() @Length(0, 150) caretaker?: string;
  @IsOptional() @IsString() @Length(0, 500) address?: string;
  @IsOptional() @IsString() @Length(0, 50) phone?: string;
}

class CreateWarehouseDto extends WarehouseDetailsDto {
  @IsUUID() branchId: string;
}

class BranchDayHoursDto {
  @IsBoolean() open: boolean;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) start: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) end: string;
}

class BranchDetailsDto {
  @IsString() @Length(1, 150) name: string;
  @IsOptional() @IsString() @Length(0, 500) address?: string;
  @IsOptional() @IsString() @Length(0, 50) phone?: string;
  @IsOptional() @IsUUID() managerId?: string | null;
  @IsOptional() @IsUUID() defaultWarehouseId?: string;
  @IsOptional() @IsArray() @ArrayMinSize(7) @ArrayMaxSize(7)
  @ValidateNested({ each: true }) @Type(() => BranchDayHoursDto)
  hours?: BranchDayHoursDto[];
}

function jsonObject(value: Prisma.JsonValue | undefined): Prisma.JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

class TerminalStateDto {
  @IsBoolean() active: boolean;
}

class DeviceDto {
  @IsUUID() terminalId: string;
  @IsIn(['PRINTER', 'SCANNER', 'CASH_DRAWER']) deviceType: string;
  @IsObject() configuration: Prisma.InputJsonObject;
}

class RegisterDto {
  @IsUUID() terminalId: string;
  @IsString() @Length(1, 150) name: string;
}

class BankDetailsDto {
  @IsString() @Length(1, 150) name: string;
  @IsString() @Length(1, 150) bankName: string;
  @IsString() @Length(1, 150) holder: string;
  @IsOptional() @IsString() @Length(1, 150) bankBranch?: string;
  @IsOptional() @IsIn(['Current', 'Savings']) accountType?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

class BankDto extends BankDetailsDto {
  @Matches(/^\d{4,40}$/) accountNumber: string;
}

class TaxCategoryDto {
  @IsString() @Length(1, 100) name: string;
}

class FamilyMemberDto extends TaxCategoryDto {
  @IsOptional() @IsUUID() customerId?: string;
}

class TaxRateDto {
  @Matches(/^\d{1,3}(\.\d{1,4})?$/) percentage: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) from: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  to?: string;
}

class CouponDto {
  @Matches(/^[A-Za-z0-9_-]{1,60}$/) code: string;
  @IsString() @Length(1, 100) name: string;
  @IsDateString({ strict: true }) startsAt: string;
  @IsDateString({ strict: true }) endsAt: string;
  @IsInt() @Min(1) @Max(1_000_000) maxUses: number;
  @IsIn(['FIXED', 'PERCENT']) type: 'FIXED' | 'PERCENT';
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) value: string;
}

@Injectable()
export class RetailConfiguration {
  constructor(private readonly db: DatabaseService) {}

  counters(identity: RetailIdentity) {
    const { businessId, branchId, terminalId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.read');
      const terminal = await tx.terminal.findFirstOrThrow({
        where: { id: terminalId, businessId, branchId },
        include: {
          cashRegister_terminalId_list: { where: { active: true } },
          device_terminalId_list: true,
        },
      });
      return terminal;
    });
  }

  private manage<T>(
    identity: RetailIdentity,
    action: string,
    work: (tx: Prisma.TransactionClient) => Promise<T & { id: string }>,
  ) {
    const { businessId, userId } = identity;
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(
        tx,
        { businessId, userId },
        'settings.manage',
      );
      const result = await work(tx);
      await tx.auditLog.create({
        data: { businessId, userId, action, details: { id: result.id } },
      });
      return result;
    });
  }

  branches(identity: RetailIdentity) {
    const { businessId, userId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, { businessId, userId }, 'settings.manage');
      const branches = await tx.branch.findMany({
        where: { businessId },
        orderBy: { code: 'asc' },
        include: {
          warehouse_branchId_list: {
            where: { businessId },
            orderBy: { code: 'asc' },
            select: { id: true, name: true, code: true },
          },
          terminal_branchId_list: {
            where: { businessId },
            orderBy: { code: 'asc' },
            select: { id: true, code: true, name: true, active: true },
          },
        },
      });
      const settings = await tx.businessSetting.findUnique({ where: { businessId } });
      const preferences = jsonObject(settings?.preferences);
      const hours = jsonObject(preferences.branchHours);
      const warehouseProfiles = jsonObject(preferences.warehouseProfiles);
      return branches.map(({ warehouse_branchId_list: warehouses, ...branch }) => ({
        ...branch,
        warehouses: warehouses.map(warehouse => ({
          ...warehouse,
          ...jsonObject(warehouseProfiles[warehouse.id]),
        })),
        hours: hours[branch.id] ?? null,
        managerId: jsonObject(preferences.branchManagers)[branch.id] ?? null,
        warehouse: warehouses.find(warehouse => warehouse.id === jsonObject(preferences.defaultWarehouseByBranch)[branch.id])
          ?? warehouses.find(warehouse => warehouse.id === preferences.defaultWarehouseId) ?? warehouses[0] ?? null,
      }));
    });
  }

  private async saveBranchPreferences(tx: Prisma.TransactionClient, businessId: string, branchId: string, {
    hours, managerId, defaultWarehouseId,
  }: BranchDetailsDto) {
    if (!hours && managerId === undefined && !defaultWarehouseId) return;
    if (hours?.some(day => day.open && day.start === day.end)) {
      throw new BadRequestException('Opening and closing times must differ on open days');
    }
    if (managerId && !(await tx.membership.findFirst({
      where: { id: managerId, businessId, active: true, user: { active: true },
        roleAssignment_membershipId_list: { some: { businessId, role: { code: { in: ['ADMIN', 'MANAGER'] } },
          OR: [{ branchId }, { branchId: null }] } } },
    }))) throw new BadRequestException('Select an active manager assigned to this branch');
    if (defaultWarehouseId && !(await tx.warehouse.findFirst({ where: { id: defaultWarehouseId, businessId, branchId } }))) {
      throw new BadRequestException('Select a warehouse allocated to this branch');
    }
    const current = await tx.businessSetting.findUnique({ where: { businessId } });
    const previous = jsonObject(current?.preferences);
    const preferences = {
      ...previous,
      ...(hours && { branchHours: {
        ...jsonObject(previous.branchHours),
        [branchId]: hours.map(({ open, start, end }) => ({ open, start, end })),
      } }),
      ...(managerId !== undefined && { branchManagers: { ...jsonObject(previous.branchManagers), [branchId]: managerId } }),
      ...(defaultWarehouseId && { defaultWarehouseByBranch: { ...jsonObject(previous.defaultWarehouseByBranch), [branchId]: defaultWarehouseId } }),
    } as Prisma.InputJsonObject;
    await tx.businessSetting.upsert({
      where: { businessId },
      create: { businessId, language: 'EN', branding: {}, preferences },
      update: { preferences },
    });
  }

  async branch(identity: RetailIdentity, input: BranchDetailsDto) {
    const { hours, name, address, phone, managerId } = input;
    const { businessId } = identity;
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.manage(identity, 'branch.create', async (tx) => {
          const existing = await tx.branch.findMany({
            where: { businessId, code: { startsWith: 'BR-' } },
            select: { code: true },
          });
          let latest = 0n;
          for (const { code } of existing) {
            const number = /^BR-(\d+)$/.exec(code)?.[1];
            if (number && BigInt(number) > latest) latest = BigInt(number);
          }
          const code = `BR-${String(latest + 1n).padStart(3, '0')}`;
          const branch = await tx.branch.create({ data: { businessId, code, name, address, phone } });
          await this.saveBranchPreferences(tx, businessId, branch.id, input);
          return { ...branch, hours: hours ?? null, managerId: managerId ?? null };
        });
      } catch (error) {
        if (attempt >= 3 || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      }
    }
  }

  updateBranch(identity: RetailIdentity, id: string, input: BranchDetailsDto) {
    const { hours, name, address, phone, managerId } = input;
    return this.manage(identity, 'branch.update', async (tx) => {
      const where = { businessId_id: { businessId: identity.businessId, id } };
      if (!(await tx.branch.findUnique({ where, select: { id: true } }))) {
        throw new NotFoundException('Branch unavailable');
      }
      const branch = await tx.branch.update({ where, data: { name, address, phone } });
      await this.saveBranchPreferences(tx, identity.businessId, id, input);
      return { ...branch, hours: hours ?? null, managerId };
    });
  }

  branchLocation(
    identity: RetailIdentity,
    { branchId, code, name }: BranchLocationDto,
    terminal: boolean,
  ) {
    const { businessId } = identity;
    return this.manage(
      identity,
      terminal ? 'terminal.create' : 'warehouse.create',
      async (tx) => {
        if (
          !(await tx.branch.findFirst({ where: { id: branchId, businessId } }))
        )
          throw new NotFoundException('Branch unavailable');
        const data = { businessId, branchId, code, name };
        return terminal
          ? tx.terminal.create({ data })
          : tx.warehouse.create({ data });
      },
    );
  }

  private async saveWarehouseProfile(
    tx: Prisma.TransactionClient, businessId: string, id: string, input: WarehouseDetailsDto,
  ) {
    const { storageType, caretaker, address, phone } = input;
    if ([storageType, caretaker, address, phone].every(value => value === undefined)) return;
    const settings = await tx.businessSetting.findUnique({ where: { businessId } });
    const previous = jsonObject(settings?.preferences);
    const profiles = jsonObject(previous.warehouseProfiles);
    const preferences = {
      ...previous,
      warehouseProfiles: {
        ...profiles,
        [id]: {
          ...jsonObject(profiles[id]),
          ...(storageType !== undefined && { storageType }),
          ...(caretaker !== undefined && { caretaker }),
          ...(address !== undefined && { address }),
          ...(phone !== undefined && { phone }),
        },
      },
    } as Prisma.InputJsonObject;
    await tx.businessSetting.upsert({
      where: { businessId },
      create: { businessId, language: 'EN', branding: {}, preferences },
      update: { preferences },
    });
  }

  createWarehouse(identity: RetailIdentity, input: CreateWarehouseDto) {
    const { businessId } = identity;
    return this.manage(identity, 'warehouse.create', async (tx) => {
      const { branchId, name, code } = input;
      if (!(await tx.branch.findFirst({ where: { id: branchId, businessId } }))) {
        throw new NotFoundException('Branch unavailable');
      }
      const warehouse = await tx.warehouse.create({ data: { businessId, branchId, name, code } });
      await this.saveWarehouseProfile(tx, businessId, warehouse.id, input);
      return warehouse;
    });
  }

  async updateWarehouse(identity: RetailIdentity, id: string, input: WarehouseDetailsDto) {
    return this.manage(identity, 'warehouse.update', async (tx) => {
      const where = { businessId_id: { businessId: identity.businessId, id } };
      if (!(await tx.warehouse.findUnique({ where, select: { id: true } }))) {
        throw new NotFoundException('Warehouse unavailable');
      }
      const warehouse = await tx.warehouse.update({ where, data: { name: input.name, code: input.code } });
      await this.saveWarehouseProfile(tx, identity.businessId, id, input);
      return warehouse;
    });
  }

  setDefaultWarehouse(identity: RetailIdentity, id: string) {
    return this.manage(identity, 'warehouse.default', async (tx) => {
      const { businessId } = identity;
      const warehouse = await tx.warehouse.findUnique({ where: { businessId_id: { businessId, id } } });
      if (!warehouse) throw new NotFoundException('Warehouse unavailable');
      const settings = await tx.businessSetting.findUnique({ where: { businessId } });
      const previous = jsonObject(settings?.preferences);
      const preferences = {
        ...previous,
        defaultWarehouseByBranch: { ...jsonObject(previous.defaultWarehouseByBranch), [warehouse.branchId]: id },
      } as Prisma.InputJsonObject;
      await tx.businessSetting.upsert({
        where: { businessId },
        create: { businessId, language: 'EN', branding: {}, preferences },
        update: { preferences },
      });
      return warehouse;
    });
  }

  state(identity: RetailIdentity, terminalId: string, active: boolean) {
    const { businessId } = identity;
    if (!active && identity.terminalId === terminalId)
      throw new ConflictException(
        'Use another terminal to deactivate this terminal',
      );
    return this.manage(identity, 'terminal.state', async (tx) => {
      const terminal = await tx.terminal.findFirst({
        where: { id: terminalId, businessId },
      });
      if (!terminal) throw new NotFoundException('Terminal unavailable');
      if (
        !active &&
        (await tx.cashSession.findFirst({
          where: {
            businessId,
            status: 'OPEN',
            register: { businessId, terminalId },
          },
        }))
      )
        throw new ConflictException('Close active cash sessions first');
      if (!active)
        await tx.authSession.updateMany({
          where: { businessId, terminalId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      return tx.terminal.update({
        where: { id: terminalId },
        data: { active },
      });
    });
  }

  device(identity: RetailIdentity, input: DeviceDto) {
    const { businessId } = identity;
    const { terminalId, deviceType, configuration } = input;
    if (JSON.stringify(configuration).length > 8192)
      throw new BadRequestException(
        'Device configuration exceeds the size limit',
      );
    return this.manage(identity, 'device.configure', async (tx) => {
      if (
        !(await tx.terminal.findFirst({
          where: { id: terminalId, businessId },
        }))
      )
        throw new NotFoundException('Terminal unavailable');
      const devices = await tx.device.findMany({
        where: { businessId, terminalId, deviceType },
        take: 2,
      });
      if (devices.length > 1)
        throw new ConflictException(
          'Terminal has ambiguous device configuration',
        );
      if (devices.length)
        return tx.device.update({
          where: { id: devices[0].id },
          data: { configuration },
        });
      return tx.device.create({
        data: { businessId, terminalId, deviceType, configuration },
      });
    });
  }

  register(identity: RetailIdentity, input: RegisterDto) {
    const { businessId } = identity;
    return this.manage(identity, 'register.create', async (tx) => {
      const terminal = await tx.terminal.findFirst({
        where: { id: input.terminalId, businessId, active: true },
      });
      if (!terminal) throw new NotFoundException('Terminal unavailable');
      if (
        await tx.cashRegister.findFirst({
          where: { terminalId: terminal.id, businessId, active: true },
        })
      ) {
        throw new ConflictException(
          'This terminal already has an active register',
        );
      }
      const business = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
      });
      const ledger = await tx.ledgerAccount.findUniqueOrThrow({
        where: { businessId_code: { businessId, code: '1110' } },
      });
      const account = await tx.financialAccount.create({
        data: {
          businessId,
          branchId: terminal.branchId,
          ledgerAccountId: ledger.id,
          name: input.name,
          accountType: 'CASH',
          currency: business.currency,
        },
      });
      return tx.cashRegister.create({
        data: {
          businessId,
          branchId: terminal.branchId,
          terminalId: terminal.id,
          accountId: account.id,
          name: input.name,
        },
      });
    });
  }

  bankAccountNumbers(identity: RetailIdentity) {
    const { businessId, branchId, userId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, { businessId, userId }, 'settings.manage');
      const { currency } = await tx.business.findUniqueOrThrow({
        where: { id: businessId }, select: { currency: true },
      });
      const banks = await tx.bankAccount.findMany({
        where: { businessId, account: { businessId, currency, accountType: 'BANK',
          OR: [{ branchId }, { branchId: null }], ledgerAccount: { code: '1130' } } },
        select: { id: true, encryptedNumber: true, lastFour: true },
      });
      return banks.flatMap(bank => {
        const accountNumber = decryptReceivingNumber(bank.encryptedNumber, businessId);
        return accountNumber && accountNumber.slice(-4) === bank.lastFour
          ? [{ id: bank.id, accountNumber }] : [];
      });
    });
  }

  bank(
    identity: RetailIdentity,
    { name, bankName, holder, accountNumber, bankBranch, accountType, active }: BankDto,
  ) {
    const { businessId, branchId } = identity;
    return this.manage(identity, 'bank-account.create', async (tx) => {
      const key = process.env.POS_BANK_ENCRYPTION_KEY;
      if (!key || !/^[0-9a-f]{64}$/i.test(key)) {
        throw new ServiceUnavailableException(
          'Bank encryption key is not configured',
        );
      }
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
      cipher.setAAD(Buffer.from(businessId));
      const encrypted = Buffer.concat([
        cipher.update(accountNumber, 'utf8'),
        cipher.final(),
      ]);
      const encryptedNumber = [
        'v1',
        iv.toString('base64url'),
        cipher.getAuthTag().toString('base64url'),
        encrypted.toString('base64url'),
      ].join('.');
      const { currency } = await tx.business.findUniqueOrThrow({
        where: { id: businessId },
      });
      const ledger = await tx.ledgerAccount.findUniqueOrThrow({
        where: { businessId_code: { businessId, code: '1130' } },
      });
      const account = await tx.financialAccount.create({
        data: {
          businessId,
          branchId,
          ledgerAccountId: ledger.id,
          accountType: 'BANK',
          currency,
          name,
          active,
        },
      });
      return tx.bankAccount.create({
        data: {
          businessId,
          accountId: account.id,
          bankName,
          holder,
          bankBranch,
          accountType,
          encryptedNumber,
          lastFour: accountNumber.slice(-4),
        },
        select: {
          id: true,
          accountId: true,
          bankName: true,
          holder: true,
          lastFour: true,
        },
      });
    });
  }

  taxCategory(identity: RetailIdentity, name: string) {
    return this.manage(identity, 'tax-category.create', (tx) =>
      tx.taxCategory.create({
        data: { businessId: identity.businessId, name },
      }),
    );
  }

  updateBank(identity: RetailIdentity, id: string, input: BankDetailsDto) {
    const { businessId, branchId } = identity;
    return this.manage(identity, 'bank-account.update', async (tx) => {
      const bank = await tx.bankAccount.findFirst({
        where: { id, businessId, account: { businessId, branchId } },
        select: { accountId: true },
      });
      if (!bank) throw new NotFoundException('Bank account unavailable');
      const { name, bankName, holder, bankBranch, accountType, active } = input;
      await tx.financialAccount.update({ where: { id: bank.accountId }, data: { name, active } });
      await tx.bankAccount.update({ where: { id }, data: { bankName, holder, bankBranch, accountType } });
      return { id };
    });
  }

  taxRate(identity: RetailIdentity, categoryId: string, input: TaxRateDto) {
    const { businessId } = identity;
    const effectiveFrom = new Date(input.from);
    const effectiveTo = input.to ? new Date(input.to) : null;
    const rate = new Prisma.Decimal(input.percentage);
    if (rate.gt(100) || (effectiveTo && effectiveTo < effectiveFrom)) {
      throw new BadRequestException('Invalid tax rate or effective period');
    }
    return this.manage(identity, 'tax-rate.create', async (tx) => {
      if (
        !(await tx.taxCategory.findFirst({
          where: { id: categoryId, businessId },
        }))
      ) {
        throw new NotFoundException('Tax category unavailable');
      }
      const overlap = await tx.taxRate.findFirst({
        where: {
          businessId,
          categoryId,
          effectiveFrom: effectiveTo ? { lte: effectiveTo } : undefined,
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveFrom } }],
        },
      });
      if (overlap)
        throw new ConflictException('Tax rate effective periods overlap');
      return tx.taxRate.create({
        data: { businessId, categoryId, rate, effectiveFrom, effectiveTo },
      });
    });
  }

  owners(identity: RetailIdentity) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'cash.manage');
      return tx.owner.findMany({
        where: { businessId: identity.businessId },
        include: { familyMember_ownerId_list: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: 100,
      });
    });
  }

  owner(identity: RetailIdentity, name: string) {
    return this.manage(identity, 'owner.create', (tx) =>
      tx.owner.create({ data: { businessId: identity.businessId, name } }),
    );
  }

  family(
    identity: RetailIdentity,
    ownerId: string,
    { name, customerId }: FamilyMemberDto,
  ) {
    const { businessId } = identity;
    return this.manage(identity, 'owner.family', async (tx) => {
      if (
        !(await tx.owner.findFirst({ where: { businessId, id: ownerId } })) ||
        (customerId &&
          !(await tx.customer.findFirst({
            where: { businessId, id: customerId },
          })))
      ) {
        throw new NotFoundException('Owner or customer unavailable');
      }
      return tx.familyMember.create({
        data: { businessId, ownerId, name, customerId },
      });
    });
  }

  coupon(identity: RetailIdentity, input: CouponDto) {
    const { businessId } = identity;
    const { name, maxUses } = input;
    const code = input.code.toUpperCase();
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    const value = new Prisma.Decimal(input.value);
    if (
      endsAt <= startsAt ||
      value.lte(0) ||
      (input.type === 'PERCENT' && value.gt(100))
    ) {
      throw new BadRequestException('Invalid coupon value or effective dates');
    }
    return this.manage(identity, 'coupon.create', async (tx) => {
      if (
        await tx.coupon.findFirst({
          where: { businessId, code: { equals: code, mode: 'insensitive' } },
        })
      ) {
        throw new ConflictException('Coupon code already exists');
      }
      const rules =
        input.type === 'PERCENT'
          ? { percentOff: value.toFixed() }
          : { amountOff: value.toFixed() };
      const promotion = await tx.promotion.create({
        data: { businessId, name, startsAt, endsAt, rules },
      });
      return tx.coupon.create({
        data: { businessId, promotionId: promotion.id, code, maxUses },
      });
    });
  }
}

@Controller('api/v1')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailConfigurationController {
  constructor(private readonly config: RetailConfiguration) {}

  @Get('terminals/current')
  current(@Identity() identity: RetailIdentity) {
    return this.config.counters(identity);
  }

  @Get('branches')
  branches(@Identity() identity: RetailIdentity) {
    return this.config.branches(identity);
  }

  @Post('branches')
  branch(@Identity() identity: RetailIdentity, @Body() input: BranchDetailsDto) {
    return this.config.branch(identity, input);
  }

  @Patch('branches/:id')
  updateBranch(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: BranchDetailsDto,
  ) {
    return this.config.updateBranch(identity, id, input);
  }

  @Post('warehouses')
  warehouse(
    @Identity() identity: RetailIdentity,
    @Body() input: CreateWarehouseDto,
  ) {
    return this.config.createWarehouse(identity, input);
  }

  @Patch('warehouses/:id')
  updateWarehouse(@Identity() identity: RetailIdentity, @Param('id', ParseUUIDPipe) id: string, @Body() input: WarehouseDetailsDto) {
    return this.config.updateWarehouse(identity, id, input);
  }

  @Post('warehouses/:id/default')
  setDefaultWarehouse(@Identity() identity: RetailIdentity, @Param('id', ParseUUIDPipe) id: string) {
    return this.config.setDefaultWarehouse(identity, id);
  }

  @Post('terminals')
  terminal(
    @Identity() identity: RetailIdentity,
    @Body() input: BranchLocationDto,
  ) {
    return this.config.branchLocation(identity, input, true);
  }

  @Patch('terminals/:id/state')
  state(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: TerminalStateDto,
  ) {
    return this.config.state(identity, id, input.active);
  }

  @Post('devices')
  device(@Identity() identity: RetailIdentity, @Body() input: DeviceDto) {
    return this.config.device(identity, input);
  }

  @Post('cash-registers')
  register(@Identity() identity: RetailIdentity, @Body() input: RegisterDto) {
    return this.config.register(identity, input);
  }

  @Get('bank-accounts/numbers')
  @Header('Cache-Control', 'private, no-store')
  bankAccountNumbers(@Identity() identity: RetailIdentity) {
    return this.config.bankAccountNumbers(identity);
  }

  @Post('bank-accounts')
  bank(@Identity() identity: RetailIdentity, @Body() input: BankDto) {
    return this.config.bank(identity, input);
  }

  @Patch('bank-accounts/:id')
  updateBank(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: BankDetailsDto,
  ) {
    return this.config.updateBank(identity, id, input);
  }

  @Post('tax/categories')
  taxCategory(
    @Identity() identity: RetailIdentity,
    @Body() input: TaxCategoryDto,
  ) {
    return this.config.taxCategory(identity, input.name);
  }

  @Post('tax/categories/:id/rates')
  taxRate(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: TaxRateDto,
  ) {
    return this.config.taxRate(identity, id, input);
  }

  @Get('owners')
  owners(@Identity() identity: RetailIdentity) {
    return this.config.owners(identity);
  }

  @Post('owners')
  owner(@Identity() identity: RetailIdentity, @Body() input: TaxCategoryDto) {
    return this.config.owner(identity, input.name);
  }

  @Post('owners/:id/family')
  family(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: FamilyMemberDto,
  ) {
    return this.config.family(identity, id, input);
  }

  @Post('coupons')
  coupon(@Identity() identity: RetailIdentity, @Body() input: CouponDto) {
    return this.config.coupon(identity, input);
  }
}
