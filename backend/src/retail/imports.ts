import {
  Body,
  ConflictException,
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
import { plainToInstance } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Length,
  validateSync,
} from 'class-validator';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { ProductCreate, RetailCatalog } from './catalog.js';

class ImportDto {
  @IsString() @Length(1, 255) filename: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  rows: Record<string, unknown>[];
  @IsOptional() @IsObject() columns?: Record<string, unknown>;
}

class ImportProduct extends ProductCreate {
  @IsOptional() @IsUUID() updateVariantId?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9._-]{1,80}$/) previousBarcode?: string;
}

function readRow(data: object) {
  const row = plainToInstance(ImportProduct, data);
  const errors = validateSync(row, {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).map((error) => `Invalid field: ${error.property}`);
  return { row, errors };
}

const include = {
  importRow_jobId_list: { orderBy: { rowNumber: 'asc' as const } },
};

@Injectable()
export class RetailImports {
  constructor(
    private readonly db: DatabaseService,
    private readonly catalog: RetailCatalog,
  ) {}

  preview(identity: RetailIdentity, input: ImportDto) {
    const { businessId } = identity;
    const columns = Object.entries(input.columns ?? {});
    const parsed = input.rows.map((row) =>
      readRow(
        columns.length
          ? Object.fromEntries(
              columns.map(([field, heading]) => [
                field,
                typeof heading === 'string' && Object.hasOwn(row, heading)
                  ? row[heading]
                  : undefined,
              ]),
            )
          : row,
      ),
    );
    return this.db.retryableTransaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      const rows: {
        businessId: string;
        rowNumber: number;
        data: Prisma.InputJsonObject;
        errors: string[];
      }[] = [];
      const skus = new Set<string>();
      const barcodes = new Set<string>();
      for (const { row, errors } of parsed) {
        const rowNumber = rows.length + 1;
        if (errors.length) {
          rows.push({ businessId, rowNumber, data: {}, errors });
          continue;
        }
        const {
          name,
          sku,
          barcode,
          price,
          priceListId,
          baseUnitId,
          categoryId,
          description,
          brand,
          sinhalaName,
          displayName,
          previousBarcode,
          updateVariantId,
          generatedPlu,
        } = row;
        const currentVariant = await tx.variant.findUnique({
          where: { businessId_sku: { businessId, sku } },
        });
        if (
          skus.has(sku) ||
          (updateVariantId
            ? currentVariant?.id !== updateVariantId ||
              currentVariant?.baseUnitId !== baseUnitId
            : currentVariant)
        ) {
          errors.push(
            updateVariantId
              ? 'Update must target the existing SKU and base unit'
              : 'SKU already exists',
          );
        }
        const currentBarcode = barcode
          ? await tx.barcode.findUnique({
              where: { businessId_value: { businessId, value: barcode } },
              include: { productUnit: true },
            })
          : null;
        if (
          barcode &&
          (barcodes.has(barcode) ||
            (currentBarcode &&
              (!updateVariantId ||
                currentBarcode.productUnit.variantId !== updateVariantId ||
                currentBarcode.productUnit.unitId !== baseUnitId)))
        )
          errors.push('Barcode already exists');
        const unit = await tx.unit.findFirst({
          where: { businessId, id: baseUnitId },
        });
        const priceList = await tx.priceList.findFirst({
          where: { businessId, id: priceListId },
        });
        const category = categoryId
          ? await tx.category.findFirst({
              where: { businessId, id: categoryId },
            })
          : null;
        if (!unit || !priceList || (categoryId && !category))
          errors.push('Unknown unit, price list or category');
        skus.add(sku);
        if (barcode) barcodes.add(barcode);
        const data: Prisma.InputJsonObject = {
          name,
          sku,
          barcode:
            barcode ??
            (updateVariantId ? null : randomUUID().replaceAll('-', '')),
          price,
          priceListId,
          baseUnitId,
          categoryId: categoryId ?? null,
          generatedPlu: generatedPlu ?? false,
          description: description ?? null,
          brand: brand ?? null,
          sinhalaName: sinhalaName ?? null,
          displayName: displayName ?? null,
          previousBarcode: previousBarcode ?? null,
          updateVariantId: updateVariantId ?? null,
        };
        rows.push({ businessId, rowNumber, data, errors });
      }
      return tx.importJob.create({
        data: {
          businessId,
          filename: input.filename,
          status: rows.some((row) => row.errors.length)
            ? 'INVALID'
            : 'VALIDATED',
          importRow_jobId_list: { createMany: { data: rows } },
        },
        include,
      });
    });
  }

  get(identity: RetailIdentity, id: string) {
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'products.manage');
      const job = await tx.importJob.findFirst({
        where: { businessId: identity.businessId, id },
        include,
      });
      if (!job) throw new NotFoundException('Import unavailable');
      return job;
    });
  }

  async commit(identity: RetailIdentity, id: string) {
    const { businessId, userId } = identity;
    try {
      return await this.db.retryableTransaction(async (tx) => {
        await requireTenantPermission(tx, identity, 'products.manage');
        const job = await tx.importJob.findFirst({
          where: { id, businessId },
          include,
        });
        if (!job) throw new NotFoundException('Import unavailable');
        if (job.status === 'COMPLETED') return job;
        if (job.status !== 'VALIDATED')
          throw new ConflictException('Resolve invalid rows before importing');
        await tx.importJob.update({
          where: { id },
          data: { status: 'COMPLETED' },
        });
        for (const item of job.importRow_jobId_list) {
          if (
            !item.data ||
            typeof item.data !== 'object' ||
            Array.isArray(item.data)
          ) {
            throw new ConflictException('Import data is unavailable');
          }
          const { row, errors } = readRow(item.data);
          if (errors.length)
            throw new ConflictException('Import data is no longer valid');
          if (row.updateVariantId) {
            await this.catalog.updateImportedVariant(
              tx,
              identity,
              row.updateVariantId,
              row,
            );
          } else {
            if (!row.barcode)
              throw new ConflictException('Import barcode is unavailable');
            await this.catalog.createProduct(tx, identity, row, row.barcode);
          }
        }
        await tx.auditLog.create({
          data: {
            businessId,
            userId,
            action: 'import.commit',
            details: {
              importId: id,
              rowCount: job.importRow_jobId_list.length,
            },
          },
        });
        return { ...job, status: 'COMPLETED' };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A SKU or barcode changed after preview. Create a new preview.',
        );
      }
      throw error;
    }
  }
}

@Controller('api/v1/imports')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailImportsController {
  constructor(private readonly imports: RetailImports) {}

  @Post()
  preview(@Identity() identity: RetailIdentity, @Body() input: ImportDto) {
    return this.imports.preview(identity, input);
  }

  @Get(':id')
  get(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.imports.get(identity, id);
  }

  @Post(':id/commit')
  commit(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.imports.commit(identity, id);
  }
}
