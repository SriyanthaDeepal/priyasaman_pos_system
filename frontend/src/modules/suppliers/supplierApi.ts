import { retailPages, retailRequest } from "../../retailApi";

export type SupplierInput = {
  code: string;
  name: string;
  category: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  active: boolean;
};

export type SupplierRecord = SupplierInput & { id: string; pendingOrders: number; totalPurchases: string; balance: string };
export type SupplierPurchase = { id: string; kind: "ORDER" | "INVOICE"; date: string; number: string; total: string | null; pending: boolean };
export type SupplierPayment = { id: string; amount: string; method: string; status: string; number: string; date: string };

export const loadSuppliers = (token: string) => retailPages<SupplierRecord>("/suppliers", token);
export const loadSupplierPurchases = (token: string, id: string) => retailPages<SupplierPurchase>(`/suppliers/${id}/history`, token);
export const saveSupplier = (token: string, input: SupplierInput, id?: string) =>
  retailRequest<SupplierInput & { id: string }>(id ? `/suppliers/${id}` : "/suppliers", token, input, undefined, id ? "PATCH" : "POST");
export const importSuppliers = (token: string, rows: SupplierInput[]) =>
  retailRequest<{ count: number }>("/suppliers/import", token, { rows });
export const loadSupplierPayments = (token: string, id: string) => retailPages<SupplierPayment>(`/suppliers/${id}/payments`, token);
