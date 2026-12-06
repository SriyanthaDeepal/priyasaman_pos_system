import { saleInvoice } from "../sales/saleBarcode";
import type { Row } from "./reportData";

type Credit = { enabled: boolean; limit: string; terms: number };
type Details = {
  amount?: string; subtotal?: string; finalTotal?: string;
  expected?: string; counted?: string; reason?: string; warehouse?: string;
  beforeQuantity?: string; afterQuantity?: string;
  stock?: { sku: string; quantity: string }[];
  returned?: { number: string; type: string; reason: string; amount: string }[];
  before?: Credit; after?: Credit; contactName?: string;
  active?: boolean; roleId?: string;
};

const prefixes: Record<string, string> = {
  SALES_RETURN: "RET", SALE_CANCEL: "VOID", CASH_CLOSE: "CLS",
  STOCK_ADJUSTMENT: "STK", STOCK_COUNT: "CNT", OWNER_DRAWING: "WDL", CHEQUE_RETURN: "CHQ",
};

const classifications: Record<string, [module: string, risk: string]> = {
  "Manual discount": ["Sales", "Medium"],
  "Sale voided": ["Sales", "High"],
  "Sale returned": ["Sales", "Medium"],
  "Sale exchanged": ["Sales", "Medium"],
  "Stock adjustment": ["Inventory", "High"],
  "Stock count variance": ["Inventory", "High"],
  "Drawer variance": ["Cash & Expenses", "High"],
  "Owner withdrawal": ["Cash & Expenses", "Medium"],
  "Payment reversed": ["Purchases", "High"],
  "Posting reversed": ["Accounting", "High"],
  "Customer credit changed": ["Customers", "Medium"],
  "User access changed": ["Administration", "High"],
  "Day end finalized": ["Cash & Expenses", "Low"],
};

function reference(number: string, type: string) {
  if (!/^\d+$/.test(number)) return number;
  return prefixes[type] ? prefixes[type] + "-" + number.padStart(5, "0") : saleInvoice({ number, documentType: type });
}

export function auditRow(row: Row, t: (text: string) => string, money: (amount: number) => string): Row {
  let details: Details = {};
  try { details = JSON.parse(String(row.metadata ?? "{}")) as Details; } catch { /* Keep the stored description. */ }
  const type = String(row.sourceType ?? "");
  const quantity = (value: string) => Number(value).toLocaleString("en-LK", { maximumFractionDigits: 6 });
  const label = (name: string, value?: string) => value == null ? null : t(name) + " " + money(Number(value));
  const parts: (string | null | undefined)[] = [];
  if (details.expected != null && details.counted != null) {
    parts.push(label("Expected Cash", details.expected), label("Counted Cash", details.counted),
      label("Variance", String(Number(details.counted) - Number(details.expected))));
  } else if (details.amount != null) {
    parts.push(label("Subtotal", details.subtotal), label("Manual discount", details.amount), label("Final Total", details.finalTotal));
  }
  if (details.returned) for (const entry of details.returned) {
    parts.push(reference(entry.number, entry.type), t(entry.reason), money(Number(entry.amount)));
  }
  if (details.stock) parts.push(details.stock.map(item => {
    const change = Number(item.quantity);
    return item.sku + " " + (change > 0 ? "+" : "") + quantity(item.quantity);
  }).join(", "));
  if (details.beforeQuantity != null && details.afterQuantity != null) {
    parts.push(quantity(details.beforeQuantity) + " → " + quantity(details.afterQuantity));
  }
  if (details.warehouse) parts.push(t(details.warehouse));
  if (details.reason) parts.push(t(details.reason));
  if (details.before && details.after) {
    const credit = (value: Credit) => [t(value.enabled ? "Credit Enabled" : "Credit Disabled"),
      money(Number(value.limit)), value.terms + " " + t("Days")].join(" / ");
    parts.push(details.contactName, credit(details.before) + " → " + credit(details.after));
  }
  if (typeof details.active === "boolean") parts.push(t(details.active ? "Active" : "Inactive"));
  if (details.roleId) parts.push(t("Role updated"));
  const [module, risk] = classifications[String(row.action)] ?? ["Other", "Medium"];
  return {
    ...row,
    module,
    risk,
    actor: row.actor ? t(String(row.actor)) : null,
    reference: row.reference == null ? null : reference(String(row.reference), type),
    details: parts.filter(Boolean).join(" · ") || row.details,
  };
}
