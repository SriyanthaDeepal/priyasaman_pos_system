export const retailPreviewEnabled = typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("preview") === "1";

export const previewKey = (key: string) => retailPreviewEnabled ? `preview:${key}` : key;
export const previewSession = { token: "local-ui-preview", fullName: "Preview operator", terminalId: "preview-terminal" };

// Preview-only configuration; never used for live payment posting.
// Temporarily default to standalone for visual acceptance; explicit cardMode=integrated still works.
const previewCardMode = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("cardMode") : null;
export const previewCardTerminal = previewCardMode === "none" ? null : { id: "preview-card-terminal", code: "CARD-01", accountId: "preview-card-account", mode: previewCardMode === "integrated" ? "INTEGRATED" as const : "STANDALONE" as const };
// Non-payable synthetic bank details for visual acceptance only.
export const previewMobilePayment = { accountId: "preview-mobile-account", bankName: "Example Bank", holder: "Priyasaman Traders", accountNumber: "000000000000", branch: "Main Branch", qrImage: null };
const terminal = { id: previewSession.terminalId, code: "POS-01", name: "Front counter", active: true };
const warehouse = { id: "preview-warehouse", code: "WH-001", name: "Main Warehouse", storageType: "GENERAL" };
const branch = { id: "preview-branch", code: "BR-001", name: "Main Branch", phone: "", address: "", hours: null,
  warehouse, warehouses: [warehouse], terminal_branchId_list: [terminal] };
const employee = { id: "preview-employee", active: true, user: { id: "preview-user", username: "preview", fullName: "Preview operator", active: true },
  roleAssignment_membershipId_list: [{ branchId: branch.id, role: { code: "ADMIN", name: "Administrator" } }] };
const summary = {
  transactionCount: 0, saleLineCount: 0, newCustomerCount: 0, netSales: "0",
  averageSaleValue: "0", grossProfit: "0", salesRevenue: "0", salesTrend: [],
  salesByOriginalTime: [], profitTrend: [], hourlyTrend: [], categorySales: [],
};
const sampleProducts = [
  { id: "rice-unit", variantId: "rice", name: "Nadu Rice · 5 kg packet", sinhalaName: "නාඩු හාල් කිලෝ 5 පැකට්", sku: "PRD-00001",
    unit: "Pack", price: "2550", stock: "20", conversion: "1", reorderLevel: "5", barcodes: [] },
  { id: "sugar-unit", variantId: "sugar", name: "Sugar", sinhalaName: "සීනි", sku: "PRD-00002",
    unit: "kg", price: "250", stock: "25", conversion: "1", reorderLevel: "5", barcodes: [] },
];
const fixtures: Record<string, unknown> = {
  "/auth/me": { userId: employee.user.id, branchId: branch.id, terminalId: terminal.id },
  "/branches": [branch],
  "/employees": [employee],
  "/employees/card-terminal-options": { allowed: true, devices: previewCardTerminal ? [{ ...previewCardTerminal, terminalId: terminal.id }] : [], accounts: [{ id: "preview-card-account", name: "Receiving account 01", branchId: branch.id }], mobileAccounts: [{ id: previewMobilePayment.accountId, name: "Receiving account 01", branchId: branch.id }] },
  "/dashboard/summary": summary,
  "/reports/summary": summary,
  "/dashboard/alerts": { stockAlerts: [] },
  "/cash-registers": [{ id: "preview-register", name: "POS-01", cashSession_registerId_list: [{ id: "preview-register-session" }] }],
  "/pos/catalog": { warehouseId: warehouse.id, priceListId: "preview-price-list", warehouses: [warehouse], items: sampleProducts, paymentAccounts: [] },
  "/products/reference": { categories: [], units: [], priceLists: [] },
  "/products": [], "/inventory/balances": [], "/suppliers": [], "/customers": [], "/purchases/orders": [],
};

export function previewResponse(path: string): unknown {
  const route = path.split("?")[0];
  return Object.hasOwn(fixtures, route) ? structuredClone(fixtures[route]) : undefined;
}
