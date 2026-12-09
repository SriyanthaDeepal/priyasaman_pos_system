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
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import { productThumbnail } from './product-details.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';

export class ListQuery {
  @IsOptional() @IsString() @Length(1, 100) search?: string;
  @IsOptional() @IsUUID() after?: string;
}

class ProductUpdate {
  @IsOptional() @IsString() @Length(1, 200) name?: string;
  @IsOptional() @IsString() @Length(1, 100) brand?: string;
  @IsOptional() @IsString() @Length(1, 1000) description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsUUID() taxCategoryId?: string;
}

export class ProductCreate {
  @IsString() @Length(1, 200) name: string;
  @IsOptional() @IsString() @Length(1, 100) brand?: string;
  @IsOptional() @IsString() @Length(1, 1000) description?: string;
  @IsOptional() @IsString() @Length(1, 200) sinhalaName?: string;
  @IsString() @Matches(/^[A-Za-z0-9._-]{1,80}$/) sku: string;
  @IsOptional() @Matches(/^[A-Za-z0-9._-]{1,80}$/) barcode?: string;
  @IsOptional() @IsBoolean() generatedPlu?: boolean;
  @IsUUID() baseUnitId: string;
  @IsUUID() priceListId: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @Matches(/^\d{1,15}(\.\d{1,4})?$/) price: string;
  @IsOptional() @IsString() @Length(1, 150) displayName?: string;
}

import { recordGeneratedPlu, assertPluNotRemoved } from './plu-template.js';

const catalogDetails = {
  images: productThumbnail,
  productTranslation_productId_list: true,
  variant_productId_list: {
    include: {
      productSupplier_variantId_list: {
        include: { supplier: { select: { name: true } } },
      },
      productUnit_variantId_list: {
        include: {
          barcode_productUnitId_list: true,
          productPrice_productUnitId_list: true,
        },
      },
    },
  },
} satisfies Prisma.ProductInclude;

export async function setRetailPrice(
  tx: Prisma.TransactionClient,
  businessId: string,
  productUnitId: string,
  priceListId: string,
  amount: string,
) {
  if (
    !(await tx.priceList.findFirst({ where: { id: priceListId, businessId } }))
  ) {
    throw new NotFoundException('Price list unavailable');
  }
  const now = new Date();
  const prices = await tx.productPrice.findMany({
    where: {
      businessId,
      productUnitId,
      priceListId,
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    take: 2,
  });
  if (prices.length > 1 || prices.some((price) => price.effectiveFrom > now)) {
    throw new ConflictException('Product has overlapping or scheduled prices');
  }
  const [price] = prices;
  if (price?.amount.eq(amount)) return;
  if (price) {
    if (price.effectiveFrom >= now)
      throw new ConflictException('Price was just changed. Retry the request.');
    await tx.productPrice.update({
      where: { id: price.id },
      data: { effectiveTo: now },
    });
  }
  await tx.productPrice.create({
    data: {
      businessId,
      productUnitId,
      priceListId,
      amount,
      effectiveFrom: now,
    },
  });
}

@Injectable()
export class RetailCatalog {
  constructor(private readonly db: DatabaseService) {}

  list(identity: RetailIdentity, query: ListQuery) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      return tx.product.findMany({
        where: {
          businessId: identity.businessId,
          id: query.after ? { gt: query.after } : undefined,
          OR: query.search
            ? [
                { name: { contains: query.search, mode: 'insensitive' } },
                {
                  productTranslation_productId_list: {
                    some: { name: { contains: query.search } },
                  },
                },
                {
                  variant_productId_list: {
                    some: {
                      sku: { contains: query.search, mode: 'insensitive' },
                    },
                  },
                },
              ]
            : undefined,
        },
        include: catalogDetails,
        take: 50,
        orderBy: { id: 'asc' },
      });
    });
  }

  lookup(identity: RetailIdentity, value: string) {
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(value))
      throw new NotFoundException('Barcode unavailable');
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'sales.create');
      const now = new Date();
      const barcode = await tx.barcode.findFirst({
        where: {
          value,
          businessId: identity.businessId,
          productUnit: {
            variant: {
              active: true,
              product: { active: true },
            },
          },
        },
        select: {
          value: true,
          productUnit: {
            select: {
              id: true,
              conversion: true,
              variant: {
                select: {
                  id: true,
                  sku: true,
                  displayName: true,
                  product: { select: { id: true, name: true } },
                },
              },
              productPrice_productUnitId_list: {
                where: {
                  effectiveFrom: { lte: now },
                  OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
                },
                select: { amount: true, priceListId: true },
              },
            },
          },
        },
      });
      if (!barcode) throw new NotFoundException('Barcode unavailable');
      return barcode;
    });
  }

  async create(identity: RetailIdentity, input: ProductCreate) {
    const barcode = input.barcode ?? randomUUID().replaceAll('-', '');
    try {
      return await this.db.retryableTransaction(async (tx) => {
        await requireTenantPermission(tx, identity, 'products.manage');
        return this.createProduct(tx, identity, input, barcode);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A product with this SKU or barcode already exists',
        );
      }
      throw error;
    }
  }

  async createProduct(
    tx: Prisma.TransactionClient,
    identity: RetailIdentity,
    input: ProductCreate,
    barcode: string,
  ) {
    const { businessId, userId } = identity;
    const {
      name,
      brand,
      description,
      categoryId,
      baseUnitId,
      priceListId,
      sku,
      price,
      sinhalaName,
      displayName,
    } = input;
    const baseUnit = await tx.unit.findFirst({
      where: { id: baseUnitId, businessId },
    });
    const priceList = await tx.priceList.findFirst({
      where: { id: priceListId, businessId },
    });
    const category = categoryId
      ? await tx.category.findFirst({ where: { id: categoryId, businessId } })
      : null;
    if (!baseUnit || !priceList || (categoryId && !category)) {
      throw new NotFoundException('Unit, price list or category unavailable');
    }
    if (input.generatedPlu) await recordGeneratedPlu(tx, identity, category?.name ?? '', barcode);
    const product = await tx.product.create({
      data: { businessId, name, brand, description, categoryId },
    });
    const variant = await tx.variant.create({
      data: { businessId, productId: product.id, baseUnitId, sku, displayName },
    });
    const unit = await tx.productUnit.create({
      data: {
        businessId,
        variantId: variant.id,
        unitId: baseUnitId,
        conversion: 1,
      },
    });
    await tx.barcode.create({
      data: { businessId, productUnitId: unit.id, value: barcode },
    });
    await tx.productPrice.create({
      data: {
        businessId,
        productUnitId: unit.id,
        priceListId,
        amount: price,
        effectiveFrom: new Date(),
      },
    });
    await tx.productTranslation.createMany({
      data: [
        { businessId, productId: product.id, language: 'EN', name },
        ...(sinhalaName
          ? [
              {
                businessId,
                productId: product.id,
                language: 'SI',
                name: sinhalaName,
              },
            ]
          : []),
      ],
    });
    await tx.auditLog.create({
      data: {
        businessId,
        userId,
        action: 'product.create',
        details: { productId: product.id },
      },
    });
    return tx.product.findUniqueOrThrow({
      where: { id: product.id },
      include: catalogDetails,
    });
  }

  update(identity: RetailIdentity, id: string, input: ProductUpdate) {
    const { businessId, userId } = identity;
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      if (
        input.taxCategoryId &&
        !(await tx.taxCategory.findFirst({
          where: { id: input.taxCategoryId, businessId },
        }))
      )
        throw new NotFoundException('Tax category unavailable');
      const result = await tx.product.updateMany({
        where: { id, businessId },
        data: {
          name: input.name ?? undefined,
          brand: input.brand,
          description: input.description,
          active: input.active ?? undefined,
          taxCategoryId: input.taxCategoryId,
        },
      });
      if (!result.count) throw new NotFoundException('Product unavailable');
      if (input.name != null)
        await tx.productTranslation.updateMany({
          where: { businessId, productId: id, language: 'EN' },
          data: { name: input.name },
        });
      await tx.auditLog.create({
        data: {
          businessId,
          userId,
          action: 'product.update',
          details: { productId: id },
        },
      });
      return tx.product.findUniqueOrThrow({
        where: { id },
        include: catalogDetails,
      });
    });
  }

  async updateImportedVariant(
    tx: Prisma.TransactionClient,
    identity: RetailIdentity,
    variantId: string,
    input: ProductCreate & { previousBarcode?: string },
  ) {
    const { businessId, userId } = identity;
    const unit = await tx.productUnit.findFirst({
      where: {
        businessId,
        variantId,
        unitId: input.baseUnitId,
        variant: { businessId, sku: input.sku, baseUnitId: input.baseUnitId },
      },
      include: { variant: true },
    });
    if (!unit)
      throw new ConflictException('Imported SKU or unit changed after preview');
    await setRetailPrice(
      tx,
      businessId,
      unit.id,
      input.priceListId,
      input.price,
    );
    if (input.barcode) {
      const barcode = await tx.barcode.findUnique({
        where: { businessId_value: { businessId, value: input.barcode } },
      });
      if (barcode && barcode.productUnitId !== unit.id)
        throw new ConflictException('Barcode was assigned to another unit');
      if (!barcode) {
        if (input.generatedPlu) {
          const category = input.categoryId ? await tx.category.findFirst({ where: { businessId, id: input.categoryId } }) : null;
          await recordGeneratedPlu(tx, identity, category?.name ?? '', input.barcode);
        }
        await tx.barcode.create({
          data: { businessId, productUnitId: unit.id, value: input.barcode },
        });
      }
    }
    if (input.previousBarcode && input.previousBarcode !== input.barcode) {
      await assertPluNotRemoved(tx, businessId, input.previousBarcode);
      const removed = await tx.barcode.deleteMany({
        where: {
          businessId,
          productUnitId: unit.id,
          value: input.previousBarcode,
        },
      });
      if (!removed.count)
        throw new ConflictException(
          'The original barcode changed. Reload the product before saving.',
        );
    }
    const { productId } = unit.variant;
    if (input.displayName != null) {
      await tx.variant.update({
        where: { id: variantId, businessId },
        data: { displayName: input.displayName },
      });
    }
    await tx.product.update({
      where: { id: productId, businessId },
      data: {
        name: input.name,
        brand: input.brand ?? undefined,
        description: input.description ?? undefined,
        categoryId: input.categoryId ?? undefined,
      },
    });
    const names = [{ language: 'EN', name: input.name }];
    if (input.sinhalaName)
      names.push({ language: 'SI', name: input.sinhalaName });
    for (const { language, name } of names) {
      const translation = await tx.productTranslation.updateMany({
        where: { productId, businessId, language },
        data: { name },
      });
      if (!translation.count)
        await tx.productTranslation.create({
          data: { productId, businessId, language, name },
        });
    }
    await tx.auditLog.create({
      data: {
        businessId,
        userId,
        action: 'product.import.update',
        details: { productId, variantId },
      },
    });
  }
}

@Controller('api/v1/products')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailCatalogController {
  constructor(private readonly catalog: RetailCatalog) {}

  @Get()
  list(@Identity() identity: RetailIdentity, @Query() query: ListQuery) {
    return this.catalog.list(identity, query);
  }

  @Get('barcodes/:value')
  lookup(@Identity() identity: RetailIdentity, @Param('value') value: string) {
    return this.catalog.lookup(identity, value);
  }

  @Post()
  create(@Identity() identity: RetailIdentity, @Body() input: ProductCreate) {
    return this.catalog.create(identity, input);
  }

  @Patch(':id')
  update(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ProductUpdate,
  ) {
    return this.catalog.update(identity, id, input);
  }
}
