import { readReceiptPrinter, readReceiptDrawerEnabled } from "../settings/receiptPrinter";
import { documentBusiness } from "../settings/businessProfile";
import ReceiptPrintDialog from "../../components/common/PrintButton/ReceiptPrintDialog";
import ReceiptPreview from "../../components/common/ReceiptPreview/ReceiptPreview";
import type { ReceiptData, ReceiptPaymentMethod } from "../../components/common/ReceiptPreview/receipt-preview-models";
import type { PostedSale } from "../../retailApi";
import { saleBarcode, saleInvoice } from "./saleBarcode";

const receiptUnits: Record<string, [english: string, sinhala: string]> = {
  PCS: ["pcs", "ඒකක"],
  PKT: ["pack", "පැකට්"],
  BOX: ["box", "පෙට්ටි"],
  CTN: ["carton", "කාටන්"],
  KG: ["kg", "කිලෝ"],
  G: ["g", "ග්‍රෑම්"],
  L: ["L", "ලීටර්"],
  ML: ["mL", "මිලිලීටර්"],
  M: ["m", "මීටර්"],
  CM: ["cm", "සෙන්ටිමීටර්"],
  DOZ: ["doz", "දුසිම්"],
};

function receiptUnitLabel(item: PostedSale["saleItem_saleId_list"][number], si: boolean) {
  const unit = item.productUnit?.unit;
  return unit && (receiptUnits[unit.code.toUpperCase()]?.[si ? 1 : 0] ?? unit.name);
}

function receiptItemName(item: PostedSale["saleItem_saleId_list"][number], language: "EN" | "SI") {
  const hasSinhala = /[\u0d80-\u0dff]/;
  if (language === "EN" && !hasSinhala.test(item.nameSnapshot)) return item.nameSnapshot;
  if (language === "SI" && hasSinhala.test(item.nameSnapshot) && !/[A-Za-z]/.test(item.nameSnapshot)) return item.nameSnapshot;
  const variant = item.variant;
  if (!variant) return item.nameSnapshot;
  const { product, displayName } = variant;
  const translated = product.productTranslation_productId_list.find(row => row.language.toUpperCase() === language)?.name.trim();
  const baseName = translated || (
    language === "EN" && !hasSinhala.test(product.name)
      ? product.name : undefined
  );
  if (!baseName) return item.nameSnapshot;
  if (item.nameSnapshot === product.name) return baseName;
  if (item.nameSnapshot.startsWith(product.name + " ")) return baseName + item.nameSnapshot.slice(product.name.length);
  const detail = displayName?.trim();
  return detail && !["default", product.name.toLowerCase(), baseName.toLowerCase()].includes(detail.toLowerCase())
    ? `${baseName} ${detail}` : baseName;
}

export default function SaleReceiptDialog({ sale, businessName, language, terminalId, autoPrint = false, onClose, onPrintError }: {
  sale: PostedSale;
  terminalId?: string;
  autoPrint?: boolean;
  businessName: string;
  language: "EN" | "SI";
  onClose: () => void;
  onPrintError?: (message: string) => void;
}) {
  const si = language === "SI";
  const lines = sale.salePayment_saleId_list.flatMap(link => link.payment.paymentLine_paymentId_list);
  const paymentMethod = (method: string): ReceiptPaymentMethod => {
    if (method === "CASH") return "cash";
    if (method === "CARD") return "card";
    return method === "BANK_TRANSFER" || sale.notes?.includes("Online transfer") ? "bank" : "qr";
  };
  const amountReceived = lines.reduce((sum, line) => sum + Number(line.tendered ?? line.amount), 0);
  const paid = lines.reduce((sum, line) => sum + Number(line.amount), 0);
  const total = Number(sale.total);
  const tax = Number(sale.tax);
  const exchangeCredit = (sale.exchange_replacementSaleId_list ?? []).reduce((sum, link) => sum + Number(link.return.total), 0);
  const data: ReceiptData = {
    receiptNumber: saleInvoice(sale.document),
    barcodeValue: saleBarcode(sale.id),
    issuedAt: sale.document.createdAt,
    business: documentBusiness(si && businessName === "Priyasaman POS" ? "ප්‍රියසමන් වෙළඳසැල" : businessName),
    cashier: si && sale.cashier?.fullName === "System Administrator" ? "පද්ධති පරිපාලක" : sale.cashier?.fullName,
    customerName: sale.customer?.name,
    items: sale.saleItem_saleId_list.map(item => ({
      id: item.id,
      name: receiptItemName(item, language),
      quantity: Number(item.quantity),
      unitLabel: receiptUnitLabel(item, si),
      unitPrice: Number(item.unitPrice),
      postedTotal: Number(item.total),
    })),
    returnedItems: sale.exchange_replacementSaleId_list?.flatMap(link =>
      (link.return.returnItem_returnId_list ?? []).map(item => ({
        id: item.id,
        name: receiptItemName(item.saleItem, language),
        quantity: Number(item.quantity),
        originalQuantity: Number(item.saleItem.quantity),
        originalTotal: Number(item.saleItem.total),
        returnAmount: Number(item.refund),
        unitLabel: receiptUnitLabel(item.saleItem, si),
      }))),
    billDiscount: 0,
    taxRate: 0,
    taxMode: "none",
    payments: lines.map((line, index) => ({
      id: String(index),
      method: paymentMethod(line.method),
      amount: Number(line.amount),
    })),
    exchangeCredit,
    postedTotals: {
      subtotal: Number(sale.subtotal),
      itemDiscount: 0,
      billDiscount: Number(sale.discount),
      taxableAmount: total - tax,
      taxAmount: tax,
      total,
      amountReceived,
      balanceDue: Math.max(0, Number((total - exchangeCredit - paid).toFixed(4))),
      excessAmount: 0,
      cashChange: lines.reduce((sum, line) => sum + Number(line.change ?? 0), 0),
    },
  };
  const printer = readReceiptPrinter(terminalId);
  const receipt = <ReceiptPreview data={data} paperSize={printer.paperSize === "A4" ? "a4" : printer.paperSize} language={language} currencySymbol={si ? "රු." : "Rs."} />;
  return <ReceiptPrintDialog title={si ? "විකුණුම් බිල්පත" : "Sales receipt"}
    documentTitle={data.receiptNumber} language={language} content={receipt} receiptPrinter={printer} autoPrint={autoPrint}
    openDrawerOnFirstPrint={autoPrint&&readReceiptDrawerEnabled(terminalId)&&lines.some(line=>line.method==="CASH"&&Number(line.amount)>0)}
    onClose={onClose} onPrintError={onPrintError} />;
}

