import {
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
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { ListQuery } from './catalog.js';

class ContactDto {
  @IsString() @Length(1, 50) code: string;
  @IsString() @Length(1, 150) name: string;
  @IsOptional() @IsString() @Length(1, 40) phone?: string;
  @IsOptional() @IsEmail() @Length(1, 254) email?: string;
  @IsOptional() @IsString() @Length(1, 400) address?: string;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) creditLimit?: string;
  @IsOptional() @IsInt() @Min(0) @Max(3650) paymentTerms?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

class CustomerDto extends ContactDto {
  @IsOptional() @IsBoolean() creditEnabled?: boolean;
}

class SupplierDto extends ContactDto {
  @IsOptional() @IsString() @Length(1, 150) contactPerson?: string;
  @IsOptional() @IsString() @Length(1, 100) category?: string;
}

function contactsFilter(businessId: string, { search, after }: ListQuery) {
  return {
    businessId,
    id: after ? { gt: after } : undefined,
    OR: search
      ? [
          { name: { contains: search, mode: 'insensitive' as const } },
          { code: { contains: search, mode: 'insensitive' as const } },
        ]
      : undefined,
  };
}

@Injectable()
export class RetailContacts {
  constructor(private readonly db: DatabaseService) {}

  list(identity: RetailIdentity, query: ListQuery, customer: boolean) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(
        tx,
        identity,
        customer ? 'customers.manage' : 'suppliers.manage',
      );
      const where = contactsFilter(identity.businessId, query);
      return customer
        ? tx.customer.findMany({ where, take: 50, orderBy: { id: 'asc' } })
        : tx.supplier.findMany({ where, take: 50, orderBy: { id: 'asc' } });
    });
  }

  async write<T>(
    identity: RetailIdentity,
    permission: string,
    action: string,
    work: (tx: Prisma.TransactionClient) => Promise<T & { id: string }>,
  ) {
    try {
      return await this.db.retryableTransaction(async (tx) => {
        await requireTenantPermission(tx, identity, permission);
        const result = await work(tx);
        await tx.auditLog.create({
          data: {
            businessId: identity.businessId,
            userId: identity.userId,
            action,
            details: { contactId: result.id },
          },
        });
        return result;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('This contact code already exists');
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Contact unavailable');
      }
      throw error;
    }
  }

  customer(identity: RetailIdentity, input: CustomerDto, id?: string) {
    const { businessId } = identity;
    const { creditEnabled, active, paymentTerms, creditLimit, ...contact } =
      input;
    return this.write(
      identity,
      'customers.manage',
      id ? 'customer.update' : 'customer.create',
      (tx) =>
        id
          ? tx.customer.update({
              where: { businessId_id: { businessId, id } },
              data: {
                ...contact,
                creditEnabled: creditEnabled ?? undefined,
                active: active ?? undefined,
                paymentTerms: paymentTerms ?? undefined,
                creditLimit: creditLimit ?? undefined,
                customerType:
                  creditEnabled == null
                    ? undefined
                    : creditEnabled
                      ? 'Credit'
                      : 'Retail',
              },
            })
          : tx.customer.create({
              data: {
                ...contact,
                businessId,
                creditEnabled: creditEnabled ?? false,
                creditLimit: creditLimit ?? '0',
                active: active ?? true,
                paymentTerms: paymentTerms ?? 0,
                customerType: creditEnabled ? 'Credit' : 'Retail',
              },
            }),
    );
  }

  supplier(identity: RetailIdentity, input: SupplierDto, id?: string) {
    const { businessId } = identity;
    const { active, paymentTerms, creditLimit, ...contact } = input;
    return this.write(
      identity,
      'suppliers.manage',
      id ? 'supplier.update' : 'supplier.create',
      (tx) =>
        id
          ? tx.supplier.update({
              where: { businessId_id: { businessId, id } },
              data: {
                ...contact,
                active: active ?? undefined,
                paymentTerms: paymentTerms ?? undefined,
                creditLimit: creditLimit ?? undefined,
              },
            })
          : tx.supplier.create({
              data: {
                ...contact,
                businessId,
                active: active ?? true,
                paymentTerms: paymentTerms ?? 0,
                creditLimit: creditLimit ?? '0',
              },
            }),
    );
  }
}

@Controller('api/v1/customers')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailCustomersController {
  constructor(private readonly contacts: RetailContacts) {}

  @Get()
  list(@Identity() identity: RetailIdentity, @Query() query: ListQuery) {
    return this.contacts.list(identity, query, true);
  }

  @Post()
  create(@Identity() identity: RetailIdentity, @Body() input: CustomerDto) {
    return this.contacts.customer(identity, input);
  }

  @Patch(':id')
  update(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CustomerDto,
  ) {
    return this.contacts.customer(identity, input, id);
  }
}

@Controller('api/v1/suppliers')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailSuppliersController {
  constructor(private readonly contacts: RetailContacts) {}

  @Get()
  list(@Identity() identity: RetailIdentity, @Query() query: ListQuery) {
    return this.contacts.list(identity, query, false);
  }

  @Post()
  create(@Identity() identity: RetailIdentity, @Body() input: SupplierDto) {
    return this.contacts.supplier(identity, input);
  }

  @Patch(':id')
  update(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: SupplierDto,
  ) {
    return this.contacts.supplier(identity, input, id);
  }
}
