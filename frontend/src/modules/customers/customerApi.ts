import {retailPreviewEnabled,previewCustomers} from "../../retailPreview";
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

const previewRecords=new Map<string,CustomerRecord>();
export const loadCustomers = (token: string):Promise<CustomerRecord[]> => retailPreviewEnabled?Promise.resolve(previewCustomers.map(c=>previewRecords.get(c.id)??{...c,address:null,email:null,customerType:"Retail",paymentTerms:0,balance:"0",totalPurchases:"0",active:true,loyalty:false})):retailPages<CustomerRecord>("/customers", token);
export const loadCustomerHistory = (token: string, id: string) => retailPages<CustomerPurchase>(`/customers/${id}/history`, token);
export const saveCustomer = (token: string, input: CustomerInput, id?: string) =>
  retailPreviewEnabled?savePreviewCustomer(input,id):retailRequest<CustomerRecord>(id ? `/customers/${id}` : "/customers", token, input, undefined, id ? "PATCH" : "POST");
async function savePreviewCustomer(input:CustomerInput,id?:string):Promise<CustomerRecord>{
 const rows=await loadCustomers("");const previous=id?rows.find(c=>c.id===id):undefined;
 if(id&&!previous)throw Error("Customer not found.");
 if(rows.some(c=>c.code===input.code&&c.id!==id))throw Error("Customer code already exists.");
 const row:CustomerRecord={...input,id:id??crypto.randomUUID(),balance:previous?.balance??"0",totalPurchases:previous?.totalPurchases??"0"};
 previewRecords.set(row.id,row);
 const item={id:row.id,code:row.code,name:row.name,phone:row.phone??"",creditEnabled:row.creditEnabled,creditLimit:row.creditLimit,availableCredit:String(Math.max(0,Number(row.creditLimit)-Number(row.balance)))};
 const index=previewCustomers.findIndex(c=>c.id===row.id);
 if(index<0)previewCustomers.push(item);else Object.assign(previewCustomers[index],item);
 return row;
}
