import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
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
} from 'class-validator';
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

class LocationDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,40}$/) code: string;
  @IsString() @Length(1, 150) name: string;
}

class BranchLocationDto extends LocationDto {
  @IsUUID() branchId: string;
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

class BankDto {
  @IsString() @Length(1, 150) name: string;
  @IsString() @Length(1, 150) bankName: string;
  @IsString() @Length(1, 150) holder: string;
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

  branch(identity: RetailIdentity, { name, code }: LocationDto) {
    return this.manage(identity, 'branch.create', (tx) =>
      tx.branch.create({
        data: { businessId: identity.businessId, name, code },
      }),
    );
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

  bank(
    identity: RetailIdentity,
    { name, bankName, holder, accountNumber }: BankDto,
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
        },
      });
      return tx.bankAccount.create({
        data: {
          businessId,
          accountId: account.id,
          bankName,
          holder,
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

  @Post('branches')
  branch(@Identity() identity: RetailIdentity, @Body() input: LocationDto) {
    return this.config.branch(identity, input);
  }

  @Post('warehouses')
  warehouse(
    @Identity() identity: RetailIdentity,
    @Body() input: BranchLocationDto,
  ) {
    return this.config.branchLocation(identity, input, false);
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

  @Post('bank-accounts')
  bank(@Identity() identity: RetailIdentity, @Body() input: BankDto) {
    return this.config.bank(identity, input);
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
