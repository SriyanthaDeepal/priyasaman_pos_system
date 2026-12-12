import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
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

import { PLU_RANGES, occupiedPlu, recordGeneratedPlu } from './plu-template.js';
import { setRetailPrice } from './retail-price.js';

const pricePattern = /^\d{1,15}(\.\d{1,4})?$/;
const quantityPattern = /^\d{1,13}(\.\d{1,6})?$/;
const imageSize = 2 * 1024 * 1024;
const imageKey = /^product-image-([a-f0-9]{64})\.(png|jpg|webp|gif)$/;
const mimeTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};
function imageExtension(buffer: Buffer) {
  if (buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')
    return 'png';
  if (buffer.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (/^GIF8[79]a$/.test(buffer.toString('ascii', 0, 6))) return 'gif';
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'webp';
  throw new BadRequestException('Choose a PNG, JPEG, WebP or GIF image');
}
function imageDirectory(businessId: string) {
  return resolve(
    process.env.POS_PRODUCT_IMAGE_DIR ?? 'var/product-images',
    businessId,
  );
}

export const productThumbnail = {
  where: { file: { storageKey: { startsWith: 'product-image-' } } },
  orderBy: [{ position: 'asc' }, { id: 'asc' }],
  select: { fileId: true },
  take: 1,
} satisfies Prisma.Product$imagesArgs;
class UnitPriceDto {
  @IsUUID() unitId: string;
  @IsUUID() priceListId: string;
  @Matches(pricePattern) price: string;
  @Matches(/^[A-Za-z0-9._-]{1,80}$/) barcode: string;
}
class VariantDto extends UnitPriceDto {
  @IsOptional() @IsBoolean() generatedPlu?: boolean;
  @Matches(/^[A-Za-z0-9._-]{1,80}$/) sku: string;
  @IsOptional() @IsString() @Length(1, 150) displayName?: string;
}
class ConversionDto extends UnitPriceDto {
  @Matches(quantityPattern) conversion: string;
}
class SellingUnitDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @Length(1, 60) name: string;
  @Matches(quantityPattern) conversion: string;
  @IsUUID() priceListId: string;
  @Matches(pricePattern) price: string;
  @IsOptional() @Matches(/^[A-Za-z0-9._-]{1,80}$/) barcode?: string;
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

  async thumbnail(identity: RetailIdentity, fileId: string) {
    const { businessId } = identity;
    const file = await this.db.transaction(async (tx) => {
      let activeOnly = false;
      try {
        await requireTenantPermission(tx, identity, 'products.manage');
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
        await requireTenantPermission(tx, identity, 'sales.create');
        activeOnly = true;
      }
      return tx.managedFile.findFirst({
        where: {
          id: fileId,
          businessId,
          productImages: {
            some: {
              businessId,
              ...(activeOnly ? { product: { businessId, active: true } } : {}),
            },
          },
        },
        select: { storageKey: true },
      });
    });
    const key = file && imageKey.exec(file.storageKey);
    if (!key) throw new NotFoundException('Image unavailable');
    const data = await readFile(
      resolve(imageDirectory(businessId), key[0]),
    ).catch((error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw new NotFoundException('Image unavailable');
      throw error;
    });
    return new StreamableFile(data, { type: mimeTypes[key[2]] });
  }

  async images(identity: RetailIdentity, productId: string) {
    const { businessId } = identity;
    const rows = await this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      const product = await tx.product.findFirst({ where: { id: productId, businessId }, include: { category: true } });
      if (!product) throw new NotFoundException('Product unavailable');
      return tx.productImage.findMany({
        where: {
          businessId,
          productId,
          file: { businessId, storageKey: { startsWith: 'product-image-' } },
        },
        include: { file: true },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        take: 5,
      });
    });
    return Promise.all(
      rows.map(async ({ file }) => {
        const key = imageKey.exec(file.storageKey);
        if (!key) throw new NotFoundException('Image unavailable');
        const data = await readFile(
          resolve(imageDirectory(businessId), key[0]),
        );
        return `data:${mimeTypes[key[2]]};base64,${data.toString('base64')}`;
      }),
    );
  }

  async replaceImages(
    identity: RetailIdentity,
    productId: string,
    files: { buffer: Buffer }[],
  ) {
    const { businessId } = identity;
    const items = files.map(({ buffer }) => {
      if (!buffer.length || buffer.length > imageSize)
        throw new BadRequestException('Each image must be at most 2 MB');
      const extension = imageExtension(buffer);
      const checksum = createHash('sha256').update(buffer).digest('hex');
      return {
        buffer,
        checksum,
        storageKey: `product-image-${checksum}.${extension}`,
      };
    });
    if (new Set(items.map((item) => item.storageKey)).size !== items.length)
      throw new BadRequestException('Remove duplicate images');
    const directory = imageDirectory(businessId);
    return this.change(identity, 'product.images.replace', async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, businessId },
      });
      if (!product) throw new NotFoundException('Product unavailable');
      await mkdir(directory, { recursive: true });
      for (const item of items) {
        const temporary = resolve(directory, randomUUID() + '.tmp');
        try {
          await writeFile(temporary, item.buffer, { flag: 'wx' });
          await rename(temporary, resolve(directory, item.storageKey));
        } catch (error) {
          await unlink(temporary).catch(() => undefined);
          throw error;
        }
      }
      await tx.productImage.deleteMany({
        where: {
          businessId,
          productId,
          file: { businessId, storageKey: { startsWith: 'product-image-' } },
        },
      });
      for (const [position, { checksum, storageKey }] of items.entries()) {
        const file =
          (await tx.managedFile.findFirst({
            where: { businessId, storageKey, checksum },
          })) ??
          (await tx.managedFile.create({
            data: { businessId, storageKey, checksum },
          }));
        await tx.productImage.create({
          data: { businessId, productId, fileId: file.id, position },
        });
      }
      return { id: product.id, count: items.length };
    });
  }

  reference(identity: RetailIdentity) {
    const { businessId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      return {
        categories: await tx.category.findMany({
          where: { businessId },
          orderBy: { name: 'asc' },
        }),
        pluRanges: PLU_RANGES,
        occupiedPlu: await occupiedPlu(tx, businessId),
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
    return this.change(identity, 'category.create', async (tx) => {
      const canonical = PLU_RANGES.find(row => row.name.toLowerCase() === name.trim().toLowerCase())?.name ?? name.trim();
      if (!canonical) throw new BadRequestException('Category name is required');
      const existing = await tx.category.findFirst({ where: { businessId: identity.businessId, name: { equals: canonical, mode: 'insensitive' } }, orderBy: { id: 'asc' } });
      return existing ?? tx.category.create({ data: { businessId: identity.businessId, name: canonical } });
    });
  }

  variant(identity: RetailIdentity, productId: string, input: VariantDto) {
    const { businessId } = identity;
    return this.change(identity, 'variant.create', async (tx) => {
      if (
        !(await tx.product.findFirst({ where: { id: productId, businessId } }))
      )
        throw new NotFoundException('Product unavailable');
      if (input.generatedPlu) {
        const product = await tx.product.findFirstOrThrow({where:{id:productId,businessId},include:{category:true}});
        await recordGeneratedPlu(tx, identity, product.category?.name ?? '', input.barcode);
      }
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

  sellingUnit(identity: RetailIdentity, variantId: string, input: SellingUnitDto) {
    const {businessId}=identity;
    const conversion=new Prisma.Decimal(input.conversion);
    const name=input.name.trim();
    if(!name||conversion.lte(0))throw new BadRequestException('A positive conversion and unit name are required');
    return this.change(identity,'unit.selling.configure',async tx=>{
      const variant=await tx.variant.findFirst({where:{id:variantId,businessId}});
      if(!variant)throw new NotFoundException('Variant unavailable');
      let record=input.id?await tx.productUnit.findFirst({where:{id:input.id,businessId,variantId},include:{unit:true}}):await tx.productUnit.findFirst({where:{businessId,variantId,unit:{name:{equals:name,mode:'insensitive'}}},include:{unit:true}});
      if(input.id&&!record)throw new NotFoundException('Selling unit unavailable');
      if(record){
        if(record.unitId===variant.baseUnitId||!record.conversion.eq(conversion)||record.unit.name.toLowerCase()!==name.toLowerCase())throw new BadRequestException('Existing unit conversion and name cannot be changed');
        const barcodes=await tx.barcode.findMany({where:{businessId,productUnitId:record.id},select:{value:true}});
        if(input.barcode&&!barcodes.some(b=>b.value===input.barcode))throw new BadRequestException('Existing selling unit barcode cannot be changed');
      }else{
        const unit=await tx.unit.findFirst({where:{businessId,name:{equals:name,mode:'insensitive'}},orderBy:{id:'asc'}})??await tx.unit.create({data:{businessId,name,code:'SU-'+randomUUID(),precision:0}});
        if(unit.id===variant.baseUnitId)throw new BadRequestException('Use a different name from the base unit');
        record=await tx.productUnit.create({data:{businessId,variantId,unitId:unit.id,conversion},include:{unit:true}});
        if(input.barcode)await tx.barcode.create({data:{businessId,productUnitId:record.id,value:input.barcode}});
      }
      await setRetailPrice(tx,businessId,record.id,input.priceListId,input.price);
      return record;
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

  @Get('thumbnails/:id')
  thumbnail(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.details.thumbnail(identity, id);
  }

  @Get(':id/image-files')
  images(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.details.images(identity, id);
  }

  @Post(':id/image-files')
  @UseInterceptors(
    FilesInterceptor('images', 5, {
      limits: { files: 5, fileSize: imageSize, fields: 1 },
    }),
  )
  replaceImages(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('replace') replace: unknown,
    @UploadedFiles() files?: { buffer: Buffer }[],
  ) {
    if (replace !== 'true')
      throw new BadRequestException(
        'An explicit image replacement is required',
      );
    return this.details.replaceImages(identity, id, files ?? []);
  }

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

  @Post('variants/:id/selling-units')
  sellingUnit(@Identity() identity:RetailIdentity,@Param('id',ParseUUIDPipe) id:string,@Body() input:SellingUnitDto){
    return this.details.sellingUnit(identity,id,input);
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
