export const retailPreviewEnabled = typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("preview") === "1";

export const previewKey = (key: string) => retailPreviewEnabled ? `preview:${key}` : key;
export const previewSession = { token: "local-ui-preview", fullName: "Preview operator", terminalId: "preview-terminal" };

// Preview-only configuration; never used for live payment posting.
// Temporarily default to standalone for visual acceptance; explicit cardMode=integrated still works.
const previewCardMode = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("cardMode") : null;
export const previewCardTerminal = previewCardMode === "none" ? null : { id: "preview-card-terminal", code: "CARD-01", accountId: "preview-card-account", mode: previewCardMode === "integrated" ? "INTEGRATED" as const : "STANDALONE" as const };
// Non-payable synthetic bank details for visual acceptance only.
export const previewMobilePayment = { accountId: "preview-mobile-account", bankName: "Example Bank", holder: "Priyasaman Traders", accountNumber: "000000000000", branch: "Main Branch", qrImage: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" fill="white"/><g fill="#193d31"><path d="M12 12h42v42H12zM106 12h42v42h-42zM12 106h42v42H12z"/><path d="M66 12h12v24H66zM90 42h12v24H90zM12 66h24v12H12zM114 66h34v12h-34zM66 114h12v34H66zM90 102h24v12H90zM126 126h22v22h-22z"/></g><g fill="white"><path d="M20 20h26v26H20zM114 20h26v26h-26zM20 114h26v26H20z"/></g><text x="80" y="86" text-anchor="middle" font-size="14" font-family="sans-serif" fill="#193d31">SAMPLE</text></svg>') };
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
export const previewCustomers = [
  {id:"preview-customer-1",name:"Nimal Perera",code:"CUS-001",phone:"000 000 0001",creditEnabled:true,creditLimit:"10000",availableCredit:"10000"},
  {id:"preview-customer-2",name:"Kamal Silva",code:"CUS-002",phone:"000 000 0002",creditEnabled:true,creditLimit:"5000",availableCredit:"5000"},
  {id:"preview-customer-3",name:"Sunil Fernando",code:"CUS-003",phone:"000 000 0003",creditEnabled:false,creditLimit:"0",availableCredit:"0"},
];
const fixtures: Record<string, unknown> = {
  "/pos/customers": previewCustomers,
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
