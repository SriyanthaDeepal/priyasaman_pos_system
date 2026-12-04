export type RetailSession = { token: string; fullName: string; terminalId: string };
export type Register = { id: string; name: string; cashSession_registerId_list: { id: string }[] };
export type CatalogItem = {
  id: string; variantId: string; name: string; sinhalaName?: string; category?: string; sku: string;
  unit: string; price: string; stock: string; barcodes: string[];
};
export type PaymentAccount = { id: string; name: string };
export type Catalog = { warehouseId: string; warehouses: { id: string; name: string }[]; items: CatalogItem[]; paymentAccounts: PaymentAccount[] };
export type CartRequest = {
  warehouseId: string;
  customerId?: string;
  invoiceDiscount?: string;
  couponCode?: string;
  items: { productUnitId: string; expectedPrice: string; quantity: string }[];
};
export type Quote = {
  totals: { subtotal: string; discount: string; tax: string; total: string };
  unavailable: string[];
  items: { priceChanged: boolean }[];
};

export class RetailRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function newRequestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
}

export async function retailRequest<T>(path: string, token?: string, body?: unknown, key?: string, method?: 'POST' | 'PATCH'): Promise<T> {
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (key) headers.set('Idempotency-Key', key);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api/v1${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null) as { message?: string | string[] } | null;
    throw new RetailRequestError(Array.isArray(error?.message) ? error.message.join(', ') :
      error?.message || `Request failed (${response.status})`, response.status);
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export function requestMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The request could not be completed.';
}
