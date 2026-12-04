import {
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
  UsePipes,
  BadRequestException,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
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
import { money } from './posting.js';

class HeldItemDto {
  @IsUUID() productUnitId: string;
  @Matches(/^\d{1,13}(\.\d{1,6})?$/) quantity: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) price: string;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) discount?: string;
}

class HoldDto {
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() couponId?: string;
  @IsOptional() @Matches(/^\d{1,15}(\.\d{1,4})?$/) invoiceDiscount?: string;
  @IsOptional() @IsString() @Length(1, 500) notes?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => HeldItemDto)
  items: HeldItemDto[];
}

export function heldScope(identity: RetailIdentity) {
  return {
    businessId: identity.businessId,
    terminalId: identity.terminalId,
    cashierId: identity.userId,
    status: 'HELD',
    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
  };
}

const include = {
  heldBillItem_heldBillId_list: true,
  coupon: { select: { id: true, code: true } },
};

@Injectable()
export class RetailHeldBills {
  constructor(private readonly db: DatabaseService) {}

  list(identity: RetailIdentity, id?: string) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.create');
      return tx.heldBill.findMany({
        where: { ...heldScope(identity), id },
        include,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 100,
      });
    });
  }

  create(identity: RetailIdentity, input: HoldDto, id?: string) {
    const { businessId, terminalId, userId: cashierId } = identity;
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.create');
      if (
        input.customerId &&
        !(await tx.customer.findFirst({
          where: { id: input.customerId, businessId, active: true },
        }))
      )
        throw new NotFoundException('Customer unavailable');
      if (
        input.couponId &&
        !(await tx.coupon.findFirst({
          where: { id: input.couponId, businessId },
        }))
      ) {
        throw new NotFoundException('Coupon unavailable');
      }
      const units = await tx.productUnit.findMany({
        where: {
          businessId,
          id: { in: input.items.map((item) => item.productUnitId) },
          variant: { active: true, product: { active: true } },
        },
      });
      const byId = new Map(units.map((unit) => [unit.id, unit]));
      const items = input.items.map((item) => {
        const unit = byId.get(item.productUnitId);
        if (!unit) throw new NotFoundException('Product unit unavailable');
        const quantity = new Prisma.Decimal(item.quantity);
        const discount = money(item.discount ?? 0);
        if (quantity.lte(0) || discount.gt(money(item.price).times(quantity))) {
          throw new BadRequestException(
            'Invalid held item quantity or discount',
          );
        }
        return {
          businessId,
          productUnitId: unit.id,
          variantId: unit.variantId,
          conversion: unit.conversion,
          quantity,
          price: item.price,
          discount,
        };
      });
      const header = {
        customerId: input.customerId ?? null,
        notes: input.notes ?? null,
        couponId: input.couponId ?? null,
        discount: money(input.invoiceDiscount ?? 0),
        couponDiscount: money(0),
      };
      if (id) {
        const updated = await tx.heldBill.updateMany({
          where: { ...heldScope(identity), id },
          data: header,
        });
        if (!updated.count)
          throw new NotFoundException('Held bill unavailable');
        await tx.heldBillItem.deleteMany({
          where: { businessId, heldBillId: id },
        });
        await tx.heldBillItem.createMany({
          data: items.map((item) => ({ ...item, heldBillId: id })),
        });
        return tx.heldBill.findUniqueOrThrow({ where: { id }, include });
      }
      return tx.heldBill.create({
        data: {
          businessId,
          terminalId,
          cashierId,
          ...header,
          status: 'HELD',
          heldBillItem_heldBillId_list: { createMany: { data: items } },
        },
        include,
      });
    });
  }

  discard(identity: RetailIdentity, id: string) {
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.create');
      const result = await tx.heldBill.updateMany({
        where: { ...heldScope(identity), id },
        data: { status: 'DISCARDED' },
      });
      if (!result.count) throw new NotFoundException('Held bill unavailable');
    });
  }
}

@Controller('api/v1/held-bills')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailHeldBillsController {
  constructor(private readonly bills: RetailHeldBills) {}

  @Get()
  list(@Identity() identity: RetailIdentity) {
    return this.bills.list(identity);
  }

  @Get(':id')
  async recall(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const [bill] = await this.bills.list(identity, id);
    if (!bill) throw new NotFoundException('Held bill unavailable');
    return bill;
  }

  @Post()
  create(@Identity() identity: RetailIdentity, @Body() body: HoldDto) {
    return this.bills.create(identity, body);
  }

  @Patch(':id')
  update(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: HoldDto,
  ) {
    return this.bills.create(identity, body, id);
  }

  @Post(':id/discard')
  @HttpCode(204)
  discard(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bills.discard(identity, id);
  }
}
