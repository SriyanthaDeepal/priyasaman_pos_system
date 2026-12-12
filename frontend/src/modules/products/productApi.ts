import {retailPreviewEnabled,previewProductRows,savePreviewProductRows} from "../../retailPreview";
import {sellingUnitIssue,allProductBarcodes} from "./sellingUnits";
import { newRequestKey, retailRequest, type Catalog } from '../../retailApi';
import type { InventoryProduct } from '../inventory/InventoryPage';
import { pluRange } from './pluTemplate';
import type { PricingRule } from './PricingRules';

type ReferenceRow = { id: string; name: string; code?: string };
type Unit = { id: string; unitId: string; conversion: string; barcode_productUnitId_list: { value: string }[];
  productPrice_productUnitId_list: { amount: string; priceListId: string; effectiveFrom: string; effectiveTo?: string }[] };
type Variant = { id: string; sku: string; displayName?: string; baseUnitId: string; active: boolean;
  productSupplier_variantId_list: { id: string; supplier: { name: string }; quotedCost: string; preferred: boolean; supplierSku?: string }[];
  productUnit_variantId_list: Unit[] };
type Product = { id: string; name: string; categoryId?: string; brand?: string; description?: string; active: boolean;
  images: { fileId: string }[];
  variant_productId_list: Variant[] };
type Balance = { id: string; variantId: string; quantity: string; reserved: string; averageCost: string; reorderLevel?: string; maxStock?: string };
const unitCodes: Record<string, string> = { Piece: 'PCS', Pack: 'PKT', Box: 'BOX', Kg: 'KG', Litre: 'L', Gram: 'G', Carton: 'CTN', Dozen: 'DOZ' };

async function pageAll<T extends { id: string }>(path: string, token: string) {
  const result: T[] = [];
  let after = '';
  while (true) {
    const rows = await retailRequest<T[]>(`${path}${after ? `${path.includes('?') ? '&' : '?'}after=${encodeURIComponent(after)}` : ''}`, token);
    result.push(...rows);
    const last = rows.at(-1)?.id;
    if (!last || last === after || rows.length < 50) return result;
    after = last;
  }
}

export async function loadProducts(token: string) {
  const [reference, catalog, families, suppliers] = await Promise.all([
    retailRequest<{ categories: ReferenceRow[]; units: ReferenceRow[]; priceLists: ReferenceRow[]; occupiedPlu?: string[] }>('/products/reference', token),
    retailRequest<Catalog>('/pos/catalog', token),
    pageAll<Product>('/products', token),
    pageAll<ReferenceRow>('/suppliers', token).catch(() => []),
  ]);
  if(retailPreviewEnabled){const products=previewProductRows();const options:ProductOptions={suppliers:[],categories:[...new Set(products.map(p=>p.category))],occupiedPlu:products.flatMap(allProductBarcodes)};return {products,reference,metadata:new Map<string,{family:Product;variant:Variant;unit?:Unit}>(),catalog,priceList:reference.priceLists.find(row=>row.id===catalog.priceListId),suppliers,options};}
  const pricing = await retailRequest<{variantId:string;config:{wholesale:number|null;rules:PricingRule[]}}[]>('/product-pricing-config',token);
  const pricingByVariant=new Map(pricing.map(row=>[row.variantId,row.config]));
  const balances = await pageAll<Balance>(`/inventory/balances?warehouseId=${catalog.warehouseId}`, token);
  const priceList = reference.priceLists.find(row => row.id === catalog.priceListId);
  const stock = new Map(balances.map(row => [row.variantId, row]));
  const metadata = new Map<string, { family: Product; variant: Variant; unit?: Unit }>();
  const products = families.flatMap(family => family.variant_productId_list.map(variant => {
    const unit = variant.productUnit_variantId_list.find(row => row.unitId === variant.baseUnitId);
    metadata.set(variant.sku, { family, variant, unit });
    const balance = stock.get(variant.id);
    const price = unit?.productPrice_productUnitId_list.find(row => row.priceListId === priceList?.id &&
      Date.parse(row.effectiveFrom) <= Date.now() && (!row.effectiveTo || Date.parse(row.effectiveTo) > Date.now()));
    const unitRef = reference.units.find(row => row.id === variant.baseUnitId);
    return {
      wholesale: pricingByVariant.get(variant.id)?.wholesale ?? undefined, pricingRules: pricingByVariant.get(variant.id)?.rules ?? [],
      id: variant.sku, variantId: variant.id, familyId: family.id, name: family.name, variantName: variant.displayName === 'Default' ? '' : (variant.displayName || ''),
      sellingUnits: variant.productUnit_variantId_list.filter(u=>u.id!==unit?.id).flatMap(u=>{const current=u.productPrice_productUnitId_list.find(p=>p.priceListId===priceList?.id&&Date.parse(p.effectiveFrom)<=Date.now()&&(!p.effectiveTo||Date.parse(p.effectiveTo)>Date.now()));return current?[{id:u.id,name:reference.units.find(r=>r.id===u.unitId)?.name??u.unitId,conversion:Number(u.conversion),retail:Number(current.amount),barcode:u.barcode_productUnitId_list[0]?.value??""}]:[]}),
      thumbnailId: family.images?.[0]?.fileId,
      category: reference.categories.find(row => row.id === family.categoryId && row.name !== 'Uncategorized')?.name ?? 'Others',
      unit: Object.keys(unitCodes).find(name => unitCodes[name] === unitRef?.code) ?? unitRef?.name ?? '',
      barcode: unit?.barcode_productUnitId_list[0]?.value ?? '', stock: Number(balance?.quantity ?? 0),
      availableStock: Number(balance?.quantity ?? 0) - Number(balance?.reserved ?? 0),
      buy: Number(balance?.averageCost ?? 0), sell: Number(price?.amount ?? 0), reorder: Number(balance?.reorderLevel ?? 0),
      maxStock: Number(balance?.maxStock ?? 0), active: family.active && variant.active,
      brand: family.brand ?? '', description: family.description ?? '', emoji: '📦',
      supplierOffers: variant.productSupplier_variantId_list.map(offer => ({
        id: offer.id, supplier: offer.supplier.name, cost: Number(offer.quotedCost), preferred: offer.preferred,
        supplierSku: offer.supplierSku ?? '',
      })),
    } satisfies InventoryProduct;
  }));
  const options: ProductOptions = { suppliers: suppliers.map(row => row.name), categories: reference.categories.filter(row => row.name !== 'Uncategorized').map(row => row.name), occupiedPlu: [...new Set([...(reference.occupiedPlu ?? []), ...catalog.items.flatMap(item => [...item.barcodes, item.sku])])] };
  return { products, reference, metadata, catalog, priceList, suppliers, options };
}

export type ProductData = Awaited<ReturnType<typeof loadProducts>>;
export type ProductOptions = { suppliers: string[]; categories?: string[]; occupiedPlu?: string[] };

export async function saveProductRows(token: string, data: ProductData, rows: InventoryProduct[], originalSku?: string, grouped = false) {
  if(retailPreviewEnabled){savePreviewProductRows(rows,originalSku);return;}
  if (!data.priceList) throw new Error('Configure a retail price list before saving products.');
  const priceListId = data.priceList.id;
  const original = originalSku ? data.metadata.get(originalSku) : undefined;
  if (originalSku && !rows.some(row => row.id === originalSku)) throw new Error('Changing an existing SKU is unavailable.');
  const codes=rows.flatMap(allProductBarcodes);if(new Set(codes).size!==codes.length)throw new Error("Duplicate selling unit barcode.");
  const prepared = rows.map(row => {
    const issue=sellingUnitIssue(row.sellingUnits??[],row.unit);if(issue)throw new Error(issue);
    const existing = data.metadata.get(row.id);
    const old = data.products.find(item => item.id === row.id);
    const unit = data.reference.units.find(item => item.code === unitCodes[row.unit] || item.name.toLowerCase() === row.unit.toLowerCase());
    if (!unit) throw new Error(`The unit “${row.unit}” is not configured.`);
    if (row.maxStock && row.maxStock < row.reorder) throw new Error(`Maximum stock for ${row.id} must be at least its reorder level.`);
    if (existing && existing.variant.baseUnitId !== unit.id) throw new Error('Changing the base unit of an existing SKU is unavailable.');
    if (row.imagesChanged && row.images?.some(image => !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(image))) {
      throw new Error('Choose PNG, JPEG, WebP or GIF images.');
    }
    const offers = (row.supplierOffers ?? []).filter(offer => !old?.supplierOffers?.some(previous =>
      previous.supplier === offer.supplier && previous.cost === offer.cost && previous.preferred === offer.preferred &&
      (previous.supplierSku ?? '') === (offer.supplierSku ?? '')));
    if (old?.supplierOffers?.some(previous => !row.supplierOffers?.some(offer => offer.supplier === previous.supplier))) {
      throw new Error('Removing a saved supplier offer is unavailable through the current API.');
    }
    if (offers.some(offer => data.suppliers.filter(supplier => supplier.name === offer.supplier).length !== 1)) {
      throw new Error('Choose a registered supplier with a unique name.');
    }
    if ((old?.stock ?? 0) === row.stock && (old?.buy ?? 0) !== row.buy && !offers.length) throw new Error('Inventory cost changes require a stock transaction or a supplier quote.');
    const category = data.reference.categories.find(item => item.name.toLowerCase() === row.category.toLowerCase());
    if (!category && row.category !== 'Others' && !pluRange(row.category)) throw new Error(`The category “${row.category}” is not configured.`);
    return { row, old, existing, offers, input: {
      name: row.name.trim(), sku: row.id, brand: row.brand || undefined, description: row.description || undefined,
      price: String(row.sell), barcode: row.barcode.trim() || undefined, generatedPlu: row.generatedPlu || undefined, baseUnitId: unit.id,
      categoryId: category?.id, priceListId, updateVariantId: existing?.variant.id,
      displayName: row.variantName === 'Default' ? undefined : row.variantName || undefined,
      previousBarcode: old?.barcode && old.barcode !== row.barcode.trim() ? old.barcode : undefined,
    } };
  });
  // Register the approved template category on first use, preserving existing categories.
  const createdCategories = new Map<string, ReferenceRow>();
  for (const item of prepared) {
    if (item.input.categoryId || !pluRange(item.row.category)) continue;
    const name = pluRange(item.row.category)!.name;
    let category = createdCategories.get(name);
    if (!category) {
      category = await retailRequest<ReferenceRow>('/products/categories', token, { name });
      createdCategories.set(name, category);
    }
    item.input.categoryId = category.id;
  }
  let familyId = original?.family.id;
  const imports = prepared.filter(item => item.existing || !original && (!originalSku || prepared.length === 1));
  if (grouped && !originalSku && prepared.length > 1) {
    imports.splice(1);
  }
  if (imports.length) {
    if (imports.length > 100) throw new Error('Save at most 100 rows at a time.');
    const job = await retailRequest<{ id: string; status: string; importRow_jobId_list: { rowNumber: number; errors?: string[] }[] }>(
      '/imports', token, { filename: 'Product editor', rows: imports.map(item => item.input) });
    if (job.status !== 'VALIDATED') {
      throw new Error(job.importRow_jobId_list.flatMap(row => (row.errors ?? []).map(error => `Row ${row.rowNumber}: ${error}`)).join('; ') || 'Product validation failed.');
    }
    await retailRequest(`/imports/${job.id}/commit`, token, {});
  }
  let current = await loadProducts(token);
  familyId ??= current.metadata.get(imports[0]?.row.id)?.family.id;
  for (const item of prepared.filter(row => !imports.includes(row))) {
    if (!familyId) throw new Error('The product family could not be located.');
    await retailRequest(`/products/${familyId}/variants`, token, {
      sku: item.input.sku, displayName: item.row.variantName || 'Default', unitId: item.input.baseUnitId,
      priceListId, price: item.input.price, barcode: item.input.barcode ?? `SKU-${item.input.sku}`, generatedPlu: item.input.generatedPlu,
    });
  }
  current = await loadProducts(token);
  const savedImages = new Set<string>();
  for (const { row } of prepared) {
    const family = current.metadata.get(row.id)?.family.id;
    if (!row.imagesChanged || !family || savedImages.has(family)) continue;
    const form = new FormData();
    form.append('replace', 'true');
    for (const [index, image] of (row.images ?? []).entries()) {
      form.append('images', await (await fetch(image)).blob(), `image-${index + 1}`);
    }
    await retailRequest(`/products/${family}/image-files`, token, form);
    savedImages.add(family);
  }
  for (const { row, old, offers } of prepared) {
    const saved = current.metadata.get(row.id);
    if (!saved) throw new Error(`Saved SKU ${row.id} could not be reloaded.`);
    if (saved.family.active !== (row.active !== false)) {
      await retailRequest(`/products/${saved.family.id}`, token, { active: row.active !== false }, undefined, 'PATCH');
    }
    const previousStock = old?.stock ?? 0;
    const liveStock = current.products.find(product => product.id === row.id)?.stock ?? 0;
    if (row.stock !== previousStock && liveStock !== previousStock && liveStock !== row.stock) {
      throw new Error(`Stock for ${row.id} changed. Reload it before applying the adjustment.`);
    }
    const delta = row.stock === previousStock ? 0 : Number((row.stock - liveStock).toFixed(6));
    const warehouseId = data.catalog.warehouseId;
    const variantId = saved.variant.id;
    for(const unit of row.sellingUnits??[]){const before=old?.sellingUnits?.find(u=>u.id===unit.id&&unit.id);if(before&&before.retail===unit.retail)continue;await retailRequest(`/products/variants/${variantId}/selling-units`,token,{id:unit.id,name:unit.name,conversion:unit.conversion.toFixed(6),priceListId,price:unit.retail.toFixed(2),barcode:unit.barcode||undefined});}
    if(row.wholesale!==old?.wholesale||JSON.stringify(row.pricingRules??[])!==JSON.stringify(old?.pricingRules??[]))await retailRequest('/product-pricing-config/'+variantId,token,{wholesale:row.wholesale??null,rules:row.pricingRules??[]});
    for (const offer of offers.sort((left, right) => Number(left.preferred) - Number(right.preferred))) {
      await retailRequest(`/products/variants/${variantId}/suppliers`, token, {
        supplierId: data.suppliers.find(supplier => supplier.name === offer.supplier)?.id,
        quotedCost: String(offer.cost), preferred: offer.preferred, supplierSku: offer.supplierSku || undefined,
      });
    }
    if (delta) await retailRequest('/inventory/adjustments', token, {
      warehouseId, variantId, quantity: String(delta), unitCost: delta > 0 ? String(row.buy) : '0', reason: 'Product editor stock adjustment',
    }, newRequestKey());
    if (row.reorder !== (old?.reorder ?? 0) || (row.maxStock ?? 0) !== (old?.maxStock ?? 0)) {
      await retailRequest('/inventory/levels', token, {
        warehouseId, variantId, reorderLevel: String(row.reorder), maxStock: row.maxStock ? String(row.maxStock) : undefined,
      }, undefined, 'PATCH');
    }
  }
}
