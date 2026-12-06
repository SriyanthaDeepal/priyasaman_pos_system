import { retailPages, retailRequest } from "../../retailApi";

export type CustomerType = "Retail" | "Wholesale" | "Credit";

export type CustomerRecord = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  customerType: string;
  creditEnabled: boolean;
  creditLimit: string;
  paymentTerms: number;
  balance: string;
  totalPurchases: string;
  active: boolean;
  loyalty: boolean;
};

export type CustomerInput = {
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  customerType: CustomerType;
  creditEnabled: boolean;
  creditLimit: string;
  paymentTerms: number;
  active: boolean;
  loyalty: boolean;
};

export type CustomerPurchase = {
  id: string;
  number: string;
  documentType: string;
  date: string;
  dueDate: string | null;
  total: string;
  returned: string;
  outstanding: string;
};

export const loadCustomers = (token: string) => retailPages<CustomerRecord>("/customers", token);
export const loadCustomerHistory = (token: string, id: string) => retailPages<CustomerPurchase>(`/customers/${id}/history`, token);
export const saveCustomer = (token: string, input: CustomerInput, id?: string) =>
  retailRequest<CustomerRecord>(id ? `/customers/${id}` : "/customers", token, input, undefined, id ? "PATCH" : "POST");
