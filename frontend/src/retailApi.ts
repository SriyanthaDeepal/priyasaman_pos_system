import { beginDeviceActivity } from "./modules/settings/deviceActivity";
import { previewBankWrite, previewCashWrite, previewPurchaseWrite, previewResponse, retailPreviewEnabled } from "./retailPreview";

export type RetailSession = { token: string; fullName: string; terminalId: string; expiresAt?: string };
export type Register = { id: string; name: string; cashSession_registerId_list: { id: string }[] };
export type CatalogItem = {
  thumbnailId?: string;
  unitLabel?: string;
  alternativeUnit?: boolean;
  brand?: string | null;
  id: string; variantId: string; name: string; sinhalaName?: string; category?: string; sku: string;
  unit: string; price: string; stock: string; conversion: string; reorderLevel?: string | null; barcodes: string[];
};
export type PaymentAccount = { id: string; name: string };
export type AssignedMobilePayment = { accountId: string; bankName: string; holder: string; accountNumber: string; branch: string; qrImage: string | null };
export type CardTerminalMode = 'STANDALONE' | 'INTEGRATED';
export type AssignedCardTerminal = { id: string; code: string; accountId: string; mode: CardTerminalMode };
export type Catalog = { warehouseId: string; priceListId: string; warehouses: { id: string; name: string }[]; items: CatalogItem[]; paymentAccounts: PaymentAccount[] };
export type CartRequest = {
  warehouseId: string;
  customerId?: string;
  invoiceDiscount?: string;
  couponCode?: string;
  items: { productUnitId: string; expectedPrice: string; quantity: string; discount?: string }[];
};
export type Quote = {
  totals: { subtotal: string; discount: string; tax: string; total: string };
  unavailable: string[];
  couponDiscount?: string;
  cardTerminal?: AssignedCardTerminal | null;
  mobilePayment?: AssignedMobilePayment | null;
  items: { priceChanged: boolean }[];
  customer?: { id: string; creditEnabled: boolean; creditLimit: string; availableCredit: string | null } | null;
};
export type CustomerChoice = { id: string; name: string; code?: string; phone?: string | null; creditEnabled?: boolean };
export type CheckoutRequest = CartRequest & {
  credit?: boolean;
  heldBillId?: string;
  cashSessionId?: string;
  notes?: string;
  payments: { method: 'CASH' | 'CARD' | 'MOBILE'; amount: string; tendered?: string; accountId?: string; cardTerminalId?: string; mobilePaymentType?: 'QR' | 'TRANSFER'; reference?: string }[];
};
export type HeldBill = {
  id: string;
  createdAt: string;
  discount: string;
  couponDiscount: string;
  coupon?: { code: string } | null;
  customer?: { id: string; name: string } | null;
  cashier: { fullName: string };
  heldBillItem_heldBillId_list: {
    productUnitId: string; quantity: string; price: string; discount: string;
    variant: { displayName: string | null; product: { name: string } };
  }[];
};
export const heldBillLabel = (id: string) => `HOLD-${id.slice(0, 8).toUpperCase()}`;
type SaleReceiptItem = {
  id: string; nameSnapshot: string; barcodeSnapshot?: string | null; quantity: string;
  conversion: string; variantId: string; unitPrice: string; total: string;
  productUnit?: { unit: { code: string; name: string } };
  variant?: { displayName: string | null; product: { name: string; productTranslation_productId_list: { language: string; name: string }[] } };
};

export type PostedSale = {
  id: string;
  warehouseId?: string;
  outstanding?: string;
  dueDate?: string | null;
  notes?: string | null;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  document: { number: string; documentType: string; businessDate: string; createdAt: string };
  customer?: { id: string; name: string } | null;
  cashier?: { fullName: string };
  exchange_replacementSaleId_list?: { return: { total: string; returnItem_returnId_list?: { id: string; quantity: string; refund: string; saleItem: SaleReceiptItem }[] } }[];
  saleItem_saleId_list: SaleReceiptItem[];
  salePayment_saleId_list: { payment: { paymentLine_paymentId_list: { method: string; amount: string; tendered: string | null; change: string | null }[] } }[];
  salesReturn_saleId_list?: {
    id: string;
    total: string;
    document: { documentType: string };
    returnItem_returnId_list: { saleItemId: string; quantity: string }[];
  }[];
};

export class RetailRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly terminals?: LoginTerminal[];
  constructor(message: string, status: number, code?: string, terminals?: LoginTerminal[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.terminals = terminals;
  }
}

export type LoginTerminal = { id: string; name: string; code: string; branch: string };
let registerPrompt: { token: string; open: () => Promise<boolean> } | undefined;

export function connectRegisterPrompt(token: string, open: () => Promise<boolean>) {
  const prompt = { token, open };
  registerPrompt = prompt;
  return () => { if (registerPrompt === prompt) registerPrompt = undefined; };
}

export function ensureRetailRegister(token: string) {
  return registerPrompt?.token === token ? registerPrompt.open() : Promise.resolve(true);
}

export function newRequestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
}

export async function retailRequest<T>(path: string, token?: string, body?: unknown, key?: string, method?: 'POST' | 'PATCH'): Promise<T> {
  if (retailPreviewEnabled) {
    if (body !== undefined || method) {
      const simulated = previewBankWrite(path, body, method) ?? (method !== "PATCH" ? (previewCashWrite(path, body, key) ?? previewPurchaseWrite(path, body, key)) : undefined);
      if (simulated && "result" in simulated) return simulated.result as T;
      throw new RetailRequestError(simulated && "error" in simulated ? simulated.error : "This action needs a connected backend. Preview is read-only.", 400);
    }
    const fixture = previewResponse(path);
    if (fixture !== undefined) return fixture as T;
    throw new RetailRequestError("Live data is unavailable in UI preview.", 503);
  }
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (key) headers.set('Idempotency-Key', key);
  if (body !== undefined && !(body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const request = () => fetch(`/api/v1${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    cache: 'no-store',
  });
  const finish=beginDeviceActivity("localDatabase");
  let outcome: "success" | "failed" | "idle" = "idle";
  const send=async()=>{
    try{return await request();}
    catch(error){outcome="failed";throw error;}
  };
  try {
    let response = await send();
    const prompt = registerPrompt;
    if (response.status === 409 && prompt && prompt.token === token) {
      const details = await response.clone().json().catch(() => null);
      if (details?.code === "REGISTER_REQUIRED" && registerPrompt === prompt && await prompt.open()) response = await send();
    }
    outcome = [502,503,504].includes(response.status) ? "failed" : "success";
    if (!response.ok) {
      const error = await response.json().catch(() => null) as { message?: string | string[]; code?: string; terminals?: LoginTerminal[] } | null;
      throw new RetailRequestError(Array.isArray(error?.message) ? error.message.join(', ') :
        error?.message || `Request failed (${response.status})`, response.status, error?.code, error?.terminals);
    }
    return response.status === 204 ? undefined as T : await response.json() as T;
  } finally { finish(outcome); }
}

export function requestMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The request could not be completed.';
}

export async function retailPages<T extends { id: string }>(path: string, token: string, pageSize = 50): Promise<T[]> {
  const rows: T[] = [];
  let after: string | undefined;
  do {
    const page: T[] = await retailRequest<T[]>(after ? `${path}${path.includes('?') ? '&' : '?'}after=${encodeURIComponent(after)}` : path, token);
    rows.push(...page);
    after = page.length >= pageSize ? page.at(-1)?.id : undefined;
  } while (after);
  return rows;
}

