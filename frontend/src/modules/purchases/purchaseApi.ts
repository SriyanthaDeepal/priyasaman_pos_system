import {retailPreviewEnabled} from "../../retailPreview";
import { retailPages, retailRequest } from "../../retailApi";
import type { ProductData } from "../products/productApi";

export type PurchaseProduct = { thumbnailId?: string; brand?: string | null; id: string; variantId: string; conversion: number; name: string; sku: string; unit: string; barcodes: string[]; stock: number; cost: number; price: number };
export type PurchaseAccount = { id: string; name: string; type: "cash" | "bank" };
type ReturnCredit = { quantity: string; amount: string };
export type PurchaseInvoice = {
  previewAppliedCredit?: string; previewCreditTransferred?: string;
  id: string; supplierId: string; invoiceNumber: string; dueDate?: string; total: string; tax: string; discount: string;
  supplierAllocation_invoiceId_list: { id: string; amount: string; paymentLine: { method: string; status: string; accountId?: string; cheque_paymentLineId_list: { id: string; number?: string; bankName?: string; chequeDate: string; status: string; returnReason?: string; returnedAt?: string; clearedAt?: string }[] } }[];
  returnedChequeAllocations?: PurchaseInvoice["supplierAllocation_invoiceId_list"];
  supplierInvoiceItem_invoiceId_list: { receiptMatch_invoiceItemId_list: { receiptItem: { id: string; purchaseReturnItem_receiptItemId_list: ReturnCredit[] } }[] }[];
};
export type PurchaseReceiptItem = {
  id: string; quantity: string; rejectedQuantity: string; unitCost: string; sellingPrice?: string | null; expiryDate?: string | null;
  purchaseReturnItem_receiptItemId_list: ReturnCredit[];
  receiptMatch_receiptItemId_list: { invoiceItem: { invoice: PurchaseInvoice } }[];
};
export type PurchaseOrder = {
  plannedReturns?: {receiptItemId:string;quantity:number;reason:string}[];
  id: string; supplierId: string; warehouseId: string; expectedDate: string | null;
  supplier: { name: string; paymentTerms: number };
  document: { number: string; businessDate: string; createdAt: string };
  purchaseOrderItem_orderId_list: {
    id: string; productUnitId: string; quantity: string;
    variant: { sku: string; displayName: string | null; product: { name: string } };
    productUnit: { unit: { code: string; name: string } };
    receiptItem_orderItemId_list: PurchaseReceiptItem[];
  }[];
};

export function variantLabel(name: string, variant?: string | null) {
  const detail = variant?.trim();
  const normalized = name.trim().toLowerCase();
  const normalizedDetail = detail?.toLowerCase();
  return normalizedDetail && normalizedDetail !== "default" && normalizedDetail !== normalized && !normalized.endsWith(` ${normalizedDetail}`) ? `${name} ${detail}` : name;
}

export function purchaseProducts(data: ProductData, language: "EN" | "SI"): PurchaseProduct[] {
  if(retailPreviewEnabled)return data.catalog.items.map(item=>{const row=data.products.find(p=>p.id===item.sku);const conversion=Number(item.conversion||1);return {thumbnailId:item.thumbnailId,brand:item.brand,id:item.id,variantId:item.variantId,conversion,name:(language==="SI"?item.sinhalaName:undefined)||item.name,sku:item.sku,unit:item.unitLabel??(item.unit==="KG"?"Kg":item.unit==="L"?"Litre":row?.unit??item.unit),stock:Number(item.stock),cost:Number(row?.buy|| (item.variantId==="rice"?2200:item.variantId==="sugar"?220:650))*conversion,price:Number(item.price),barcodes:item.barcodes??[]}});
  const catalog = new Map(data.catalog.items.map(item => [item.id, item]));
  return data.products.filter(row => row.active !== false).flatMap(row => {
    const metadata = data.metadata.get(row.id);
    if (!metadata) return [];
    return metadata.variant.productUnit_variantId_list.map(unit => {
      const item = catalog.get(unit.id);
      const conversion = Number(unit.conversion || 1);
      const unitName = data.reference.units.find(reference => reference.id === unit.unitId)?.name ?? row.unit;
      return {
        thumbnailId: item?.thumbnailId, brand: item?.brand,
        id: unit.id, variantId: metadata.variant.id, conversion, sku: row.id, unit: unitName,
        name: (language === "SI" ? item?.sinhalaName : undefined) || variantLabel(row.name, row.variantName),
        stock: Number((row.stock / conversion).toFixed(6)), cost: Number((row.buy * conversion).toFixed(6)),
        price: Number(item?.price ?? 0), barcodes: unit.barcode_productUnitId_list.map(barcode => barcode.value),
      };
    });
  });
}

export const loadPurchaseOrders = (token: string) => retailPages<PurchaseOrder>("/purchases/orders", token);
export const loadPurchaseAccounts = (token: string) => retailRequest<PurchaseAccount[]>("/purchases/orders/payment-accounts", token);
export const accepted = (item: PurchaseReceiptItem) => Number(item.quantity) - Number(item.rejectedQuantity);
export const returnable = (item: PurchaseReceiptItem) => Math.max(0, Number((accepted(item) - item.purchaseReturnItem_receiptItemId_list.reduce((sum, row) => sum + Number(row.quantity), 0)).toFixed(6)));
export const invoiceReceiptOpen = (item: PurchaseReceiptItem) => accepted(item) > 0 && !item.receiptMatch_receiptItemId_list.length && !item.purchaseReturnItem_receiptItemId_list.length;

export function invoiceAmounts(invoice: PurchaseInvoice) {
  const receipts = new Map(invoice.supplierInvoiceItem_invoiceId_list.flatMap(line => line.receiptMatch_invoiceItemId_list.map(({ receiptItem }) => [receiptItem.id, receiptItem] as const)));
  const credit = Number(invoice.previewAppliedCredit??0)-Number(invoice.previewCreditTransferred??0)+[...receipts.values()].reduce((sum, receipt) => sum + receipt.purchaseReturnItem_receiptItemId_list.reduce((value, row) => value + Number(row.amount), 0), 0);
  const paid = invoice.supplierAllocation_invoiceId_list.reduce((sum, row) => sum + (row.paymentLine.status === "COMPLETED" ? Number(row.amount) : 0), 0);
  const pending = invoice.supplierAllocation_invoiceId_list.reduce((sum, row) => sum + (row.paymentLine.status === "PENDING" ? Number(row.amount) : 0), 0);
  const outstanding = Math.max(0, Number((Number(invoice.total) - credit - paid).toFixed(4)));
  return { credit, paid, pending, outstanding, payable: Math.max(0, Number((outstanding - pending).toFixed(4))) };
}
