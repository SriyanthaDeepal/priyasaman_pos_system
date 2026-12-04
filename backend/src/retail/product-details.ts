import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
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

const pricePattern = /^\d{1,15}(\.\d{1,4})?$/;
const quantityPattern = /^\d{1,13}(\.\d{1,6})?$/;
class UnitPriceDto {
  @IsUUID() unitId: string;
  @IsUUID() priceListId: string;
  @Matches(pricePattern) price: string;
  @Matches(/^[A-Za-z0-9._-]{1,80}$/) barcode: string;
}
class VariantDto extends UnitPriceDto {
  @Matches(/^[A-Za-z0-9._-]{1,80}$/) sku: string;
  @IsOptional() @IsString() @Length(1, 150) displayName?: string;
}
class ConversionDto extends UnitPriceDto {
  @Matches(quantityPattern) conversion: string;
}
class SupplierOffer {
  @IsUUID() supplierId: string;
  @Matches(quantityPattern) quotedCost: string;
  @IsOptional() @IsString() @Length(1, 100) supplierSku?: string;
  @IsBoolean() preferred: boolean;
}
class ImageDto {
  @IsUUID() fileId: string;
  @IsInt() @Min(0) @Max(99) position: number;
}
class CategoryDto {
  @IsString() @Length(1, 150) name: string;
}

@Injectable()
export class RetailProductDetails {
  constructor(private readonly db: DatabaseService) {}

  reference(identity: RetailIdentity) {
    const { businessId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      return {
        categories: await tx.category.findMany({
          where: { businessId },
          orderBy: { name: 'asc' },
        }),
        units: await tx.unit.findMany({
          where: { businessId },
          orderBy: { name: 'asc' },
        }),
        priceLists: await tx.priceList.findMany({
          where: { businessId },
          orderBy: { name: 'asc' },
        }),
      };
    });
  }

  private change<T>(
    identity: RetailIdentity,
    action: string,
    work: (tx: Prisma.TransactionClient) => Promise<T & { id: string }>,
  ) {
    const { businessId, userId } = identity;
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      const result = await work(tx);
      await tx.auditLog.create({
        data: { businessId, userId, action, details: { id: result.id } },
      });
      return result;
    });
  }

  private async addUnit(
    tx: Prisma.TransactionClient,
    businessId: string,
    variantId: string,
    input: UnitPriceDto,
    conversion: string,
  ) {
    const { unitId, priceListId, price, barcode } = input;
    const unit = await tx.unit.findFirst({ where: { id: unitId, businessId } });
    const priceList = await tx.priceList.findFirst({
      where: { id: priceListId, businessId },
    });
    if (!unit || !priceList)
      throw new NotFoundException('Unit or price list unavailable');
    const record = await tx.productUnit.create({
      data: { businessId, variantId, unitId, conversion },
    });
    await tx.barcode.create({
      data: { businessId, productUnitId: record.id, value: barcode },
    });
    await tx.productPrice.create({
      data: {
        businessId,
        productUnitId: record.id,
        priceListId,
        amount: price,
        effectiveFrom: new Date(),
      },
    });
    return record;
  }

  category(identity: RetailIdentity, name: string) {
    return this.change(identity, 'category.create', (tx) =>
      tx.category.create({ data: { businessId: identity.businessId, name } }),
    );
  }

  variant(identity: RetailIdentity, productId: string, input: VariantDto) {
    const { businessId } = identity;
    return this.change(identity, 'variant.create', async (tx) => {
      if (
        !(await tx.product.findFirst({ where: { id: productId, businessId } }))
      )
        throw new NotFoundException('Product unavailable');
      const variant = await tx.variant.create({
        data: {
          businessId,
          productId,
          baseUnitId: input.unitId,
          sku: input.sku,
          displayName: input.displayName,
        },
      });
      const unit = await this.addUnit(tx, businessId, variant.id, input, '1');
      return { ...variant, unit };
    });
  }

  alternativeUnit(
    identity: RetailIdentity,
    variantId: string,
    input: ConversionDto,
  ) {
    const { businessId } = identity;
    if (new Prisma.Decimal(input.conversion).lte(0))
      throw new BadRequestException('Unit conversion must be positive');
    return this.change(identity, 'unit.assign', async (tx) => {
      if (
        !(await tx.variant.findFirst({ where: { id: variantId, businessId } }))
      )
        throw new NotFoundException('Variant unavailable');
      return this.addUnit(tx, businessId, variantId, input, input.conversion);
    });
  }

  supplier(identity: RetailIdentity, variantId: string, input: SupplierOffer) {
    const { businessId } = identity;
    return this.change(identity, 'product.supplier', async (tx) => {
      if (
        !(await tx.variant.findFirst({
          where: { id: variantId, businessId },
        })) ||
        !(await tx.supplier.findFirst({
          where: { id: input.supplierId, businessId, active: true },
        }))
      ) {
        throw new NotFoundException('Variant or supplier unavailable');
      }
      if (input.preferred)
        await tx.productSupplier.updateMany({
          where: { businessId, variantId, preferred: true },
          data: { preferred: false },
        });
      const existing = await tx.productSupplier.findFirst({
        where: { businessId, variantId, supplierId: input.supplierId },
      });
      const { supplierId, preferred, quotedCost, supplierSku } = input;
      const data = { preferred, quotedCost, supplierSku };
      return existing
        ? tx.productSupplier.update({ where: { id: existing.id }, data })
        : tx.productSupplier.create({
            data: { ...data, businessId, variantId, supplierId },
          });
    });
  }

  image(
    identity: RetailIdentity,
    productId: string,
    { fileId, position }: ImageDto,
  ) {
    const { businessId } = identity;
    return this.change(identity, 'product.image', async (tx) => {
      if (
        !(await tx.product.findFirst({
          where: { id: productId, businessId },
        })) ||
        !(await tx.managedFile.findFirst({ where: { id: fileId, businessId } }))
      ) {
        throw new NotFoundException('Product or image unavailable');
      }
      return tx.productImage.upsert({
        where: { productId_fileId: { productId, fileId } },
        update: { position },
        create: { businessId, productId, fileId, position },
      });
    });
  }
}

@Controller('api/v1/products')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailProductDetailsController {
  constructor(private readonly details: RetailProductDetails) {}

  @Get('reference')
  reference(@Identity() identity: RetailIdentity) {
    return this.details.reference(identity);
  }

  @Post('categories')
  category(@Identity() identity: RetailIdentity, @Body() input: CategoryDto) {
    return this.details.category(identity, input.name);
  }

  @Post(':id/variants')
  variant(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: VariantDto,
  ) {
    return this.details.variant(identity, id, input);
  }

  @Post('variants/:id/units')
  unit(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ConversionDto,
  ) {
    return this.details.alternativeUnit(identity, id, input);
  }

  @Post('variants/:id/suppliers')
  supplier(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: SupplierOffer,
  ) {
    return this.details.supplier(identity, id, input);
  }

  @Post(':id/images')
  image(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ImageDto,
  ) {
    return this.details.image(identity, id, input);
  }
}
