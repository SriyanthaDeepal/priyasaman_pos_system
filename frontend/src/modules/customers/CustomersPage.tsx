import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import {getMember,findLoyaltyCard,issueCard} from "../loyalty/loyaltyPreview";
import type {POSBranding} from "../settings/posBranding";
import {defaultPOSBranding} from "../settings/posBranding";
import {retailPreviewEnabled} from "../../retailPreview";
import LoyaltyMemberPanel from "../loyalty/LoyaltyMemberPanel";
import { ensureRetailRegister } from "../../retailApi";
import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useMemo, useRef, useState } from "react";
import { Add, DownloadOutlined, UploadOutlined, PeopleOutlined, CreditCardOutlined, Search, KeyboardOutlined, QrCodeScannerOutlined, EditOutlined, DeleteOutlined, PhoneOutlined, EmailOutlined, PlaceOutlined, ArrowBackIosNew, ArrowForwardIos, Close, AccountBalanceWalletOutlined, PersonOutlined, CheckCircle, CancelOutlined, CheckCircleOutlined } from "@mui/icons-material";
import "./CustomersPage.css";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { requestMessage } from "../../retailApi";
import { saleInvoice } from "../sales/saleBarcode";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import { loadCustomerHistory, loadCustomers, saveCustomer, type CustomerInput, type CustomerPurchase, type CustomerRecord, type CustomerType } from "./customerApi";
import CustomerAccountPayment from "./CustomerAccountPayment";
import CustomerStatementDialog from "./CustomerStatementDialog";

type Customer = { id:string; recordId?: string; name:string; phone:string; email:string; type:CustomerType; creditLimit:number; balance:number; address:string; active:boolean; loyal:boolean; paymentTerms?: number; creditEnabled?: boolean; totalPurchases?: number };
type Purchase = { date:string; invoice:string; amount:number; record?: CustomerPurchase };
const initial:Customer[] = [
{id:"CST-0001",name:"Kamal Perera",phone:"077 123 4567",email:"kamal.perera@gmail.com",type:"Retail",creditLimit:50000,balance:0,address:"No. 34, Main St, Ja-Ela, Sri Lanka",active:true,loyal:true},
{id:"CST-0002",name:"Nirmala Stores",phone:"071 234 5678",email:"nirmala@stores.lk",type:"Wholesale",creditLimit:500000,balance:125000,address:"Colombo, Sri Lanka",active:true,loyal:true},
{id:"CST-0003",name:"Saman Traders",phone:"077 345 6789",email:"saman@traders.lk",type:"Credit",creditLimit:250000,balance:220600,address:"Gampaha, Sri Lanka",active:true,loyal:false},
{id:"CST-0004",name:"Priya Enterprises",phone:"076 456 7890",email:"priya@enterprises.lk",type:"Wholesale",creditLimit:1000000,balance:0,address:"Negombo, Sri Lanka",active:true,loyal:true},
{id:"CST-0005",name:"Gayan Fernando",phone:"072 567 8901",email:"gayan@gmail.com",type:"Retail",creditLimit:50000,balance:24000,address:"Kandy, Sri Lanka",active:true,loyal:false}
];
const demoHistory:Record<string,Purchase[]> = {"CST-0001":[{date:"Oct 28, 2026",invoice:"INV-002614",amount:12500},{date:"Oct 20, 2026",invoice:"INV-002557",amount:8750},{date:"Oct 15, 2026",invoice:"INV-002491",amount:15000}]};
const blank:Customer={id:"",name:"",phone:"",email:"",type:"Retail",creditLimit:0,balance:0,address:"",active:true,loyal:false};
type Props={branding?:POSBranding;businessLogo?:string;language?:"EN"|"SI";openNewOnMount?:boolean;onNotice:(message:string)=>void;token?:string;lastSaleId?:string;onReceipt?:(id:string)=>void};

function fromCustomer(row: CustomerRecord): Customer {
  return {
    id: row.code, recordId: row.id, name: row.name, phone: row.phone ?? "", email: row.email ?? "",
    address: row.address ?? "", type: row.customerType === "Wholesale" || row.customerType === "Credit" ? row.customerType : "Retail",
    creditLimit: Number(row.creditLimit), balance: Number(row.balance), active: row.active, loyal: row.loyalty,
    creditEnabled: row.creditEnabled, paymentTerms: row.paymentTerms, totalPurchases: Number(row.totalPurchases),
  };
}

function customerInput(row: Customer): CustomerInput {
  return {
    code: row.id,
    name: row.name.trim(),
    phone: row.phone.trim() || null,
    email: row.email.trim() || null,
    address: row.address.trim() || null,
    customerType: row.type,
    creditEnabled: row.creditEnabled ?? row.type === "Credit",
    creditLimit: row.creditLimit.toFixed(4),
    paymentTerms: row.paymentTerms ?? 0,
    active: row.active,
    loyalty: row.loyal,
  };
}
const customerLabels: Record<string,string> = {
  "All statuses":"සියලු තත්ත්ව", "Non-members":"සාමාජික නොවන", "Customer type":"පාරිභෝගික වර්ගය", "Auto rows":"ස්වයංක්‍රීය",
  "Purchases":"මිලදී ගැනීම්", "Loyalty activity":"ප්‍රතිලාභ ගනුදෙනු",
  "Members":"සාමාජිකයන්", "Member":"සාමාජික", "Details":"විස්තර", "Loyalty":"ප්‍රතිලාභ", "History":"ඉතිහාසය", "Scan":"ස්කෑන් කරන්න", "Scan loyalty card":"සාමාජික කාඩ්පත ස්කෑන් කරන්න", "Search by name, phone or card...":"නම, දුරකථන අංකය හෝ කාඩ්පත අනුව සොයන්න...", "Credit statement":"ණය ප්‍රකාශය",
  "Customers Management": "පාරිභෝගික කළමනාකරණය",
  "Manage customer information, credit accounts, and purchase history.": "පාරිභෝගික විස්තර, ණය සහ මිලදී ගැනීම් කළමනාකරණය කරන්න.",
  "Import Customers": "ගොනුවකින් එක් කරන්න",
  "Export": "දත්ත ලබාගන්න",
  "Add Customer (F2)": "පාරිභෝගිකයෙකු එක් කරන්න (F2)",
  "Total Customers": "මුළු පාරිභෝගිකයන්",
  "Loyal Customers": "නිත්‍ය පාරිභෝගිකයන්",
  "Credit Customers": "ණයට ගන්නා පාරිභෝගිකයන්",
  "Outstanding Balance": "ලැබීමට ඇති මුදල",
  "Total Purchases": "මුළු මිලදී ගැනීම්",
  "All Customers": "සියලු පාරිභෝගිකයන්",
  "Retail": "සිල්ලර",
  "Wholesale": "තොග",
  "Credit": "ණය",
  "Active": "සක්‍රීය",
  "Inactive": "අක්‍රීය",
  "✓ Active": "✓ සක්‍රීය",
  "Search customers": "පාරිභෝගිකයන් සොයන්න",
  "Search by customer name or phone...": "නම හෝ දුරකථන අංකය අනුව සොයන්න...",
  "⌨ Sinhala Keyboard": "⌨ සිංහල යතුරු පුවරුව",
  "Customer Name": "පාරිභෝගිකයාගේ නම",
  "Phone": "දුරකථන අංකය",
  "Type": "වර්ගය",
  "Credit Limit": "ණය සීමාව",
  "Balance": "ලැබීමට ඇති මුදල",
  "Status": "තත්ත්වය",
  "Action": "ක්‍රියා",
  "No customers match your search.": "ගැළපෙන පාරිභෝගිකයන් හමු නොවීය.",
  "Rows per page:": "පිටුවකට පේළි:",
  "Customer Details": "පාරිභෝගික විස්තර",
  "Edit": "වෙනස් කරන්න",
  "Customer ID:": "පාරිභෝගික අංකය:",
  "Email": "ඊමේල්",
  "Outstanding": "ලැබීමට ඇති මුදල",
  "Total outstanding credit": "ලැබීමට ඇති මුළු ණය මුදල",
  "Select all unpaid bills": "නොගෙවූ සියලු බිල්පත් තෝරන්න",
  "Select bill": "බිල්පත තෝරන්න",
  "Pay selected bills": "තෝරාගත් බිල්පත් ගෙවන්න",
  "Address": "ලිපිනය",
  "Purchase History": "මිලදී ගැනීම් ඉතිහාසය",
  "View All": "සියල්ල බලන්න",
  "Date": "දිනය",
  "Invoice No.": "බිල්පත් අංකය",
  "View receipt": "බිල්පත බලන්න",
  "Amount": "මුදල",
  "No purchases recorded.": "මිලදී ගැනීම් සටහන් කර නැත.",
  "Select a customer to view details.": "විස්තර බැලීමට පාරිභෝගිකයෙකු තෝරන්න.",
  "Delete Customer": "පාරිභෝගිකයා ඉවත් කරන්න",
  "Cancel": "අවලංගු කරන්න",
  "Edit customer": "පාරිභෝගික විස්තර වෙනස් කරන්න",
  "Add customer": "පාරිභෝගිකයෙකු එක් කරන්න",
  "Edit Customer": "පාරිභෝගික විස්තර වෙනස් කරන්න",
  "Add Customer": "පාරිභෝගිකයෙකු එක් කරන්න",
  "Close": "වසන්න",
  "Customer Name *": "පාරිභෝගිකයාගේ නම *",
  "Phone *": "දුරකථන අංකය *",
  "Credit Limit (Rs.)": "ණය සීමාව (රු.)",
  "Opening Outstanding (Rs.)": "කලින් ලැබීමට තිබූ මුදල (රු.)",
  "Customer Type": "පාරිභෝගික වර්ගය",
  "Loyal Customer": "නිත්‍ය පාරිභෝගිකයෙකි",
  "Save Customer": "විස්තර සුරකින්න",
  "Purchase history": "මිලදී ගැනීම් ඉතිහාසය",
  "No purchases recorded for this customer.": "මෙම පාරිභෝගිකයාගේ මිලදී ගැනීම් සටහන් කර නැත.",
  "Customer name and phone are required.": "පාරිභෝගිකයාගේ නම සහ දුරකථන අංකය ඇතුළත් කරන්න.",
  "Credit limit and balance must be valid non-negative amounts.": "ණය සීමාව සහ ලැබීමට ඇති මුදල සඳහා නිවැරදි, ඍණ නොවන අගයන් ඇතුළත් කරන්න.",
  "Customer updated.": "පාරිභෝගික විස්තර යාවත්කාලීන කරන ලදී.",
  "Customer added.": "පාරිභෝගිකයා එක් කරන ලදී.",
  "Customer deleted.": "පාරිභෝගිකයා ඉවත් කරන ලදී.",
  "Could not read customer CSV.": "පාරිභෝගික CSV ගොනුව කියවිය නොහැක."
};
export default function CustomersPage({onNotice,openNewOnMount=false,language="EN",token,lastSaleId,onReceipt,branding=defaultPOSBranding,businessLogo}:Props){
const tr=(v:string)=>language==='SI'?(customerLabels[v]??v):v;
const money=(n:number)=>(language==='SI'?'රු. ':'Rs. ')+n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const [customers,setCustomers]=useState<Customer[]>(()=>token ? [] : initial);
const [selectedId,setSelectedId]=useState("CST-0001");
const [filter,setFilter]=useState("All Customers");
const [statusFilter,setStatusFilter]=useState("All statuses");
const [query,setQuery]=useState("");
const [keyboardOpen,setKeyboardOpen]=useState(false);
const [historyTab,setHistoryTab]=useState<"purchases"|"loyalty">("purchases");
const [detailTab,setDetailTab]=useState<"details"|"loyalty"|"history">("details");
const [scannerOpen,setScannerOpen]=useState(false);
const [memberRevision,setMemberRevision]=useState(0);
const memberFor=(c:Customer)=>retailPreviewEnabled?getMember(c.recordId??c.id):undefined;
const scanCustomer=(code:string)=>{const id=retailPreviewEnabled?findLoyaltyCard(code.trim()):undefined;const c=customers.find(c=>c.active&&(id===(c.recordId??c.id)||c.id.toLowerCase()===code.trim().toLowerCase()));if(!c)throw Error(language==="SI"?"සාමාජිකයා හමු නොවීය.":"Active customer card not found.");setSelectedId(c.id);setFilter("All Customers");setStatusFilter("All statuses");setQuery("");setPage(1);setDetailTab("details");setKeyboardOpen(false);setScannerOpen(false);};
const searchRef=useRef<HTMLInputElement>(null);
const [page,setPage]=useState(1);
const [pageSize,setPageSize]=useState(0);
const [autoRows,setAutoRows]=useState(10);
const tableViewport=useRef<HTMLDivElement>(null);
const perPage=pageSize||autoRows;
useEffect(()=>{const el=tableViewport.current;if(!el)return;const measure=()=>{const header=el.querySelector("thead")?.getBoundingClientRect().height??40;const row=el.querySelector("tbody tr")?.getBoundingClientRect().height??52;setAutoRows(Math.max(1,Math.floor((el.clientHeight-header)/Math.max(40,row))));};measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[]);
const [dialog,setDialog]=useState(openNewOnMount);
const [editing,setEditing]=useState<string|null>(null);
const [customerToDelete,setCustomerToDelete]=useState<Customer|null>(null);
const [draft,setDraft]=useState<Customer>(blank);
const [creditLimitEditing,setCreditLimitEditing]=useState(false);
const [formKeyboard,setFormKeyboard]=useState<"name"|"address"|null>(null);
const [enroll,setEnroll]=useState(false);
const nameRef=useRef<HTMLInputElement>(null),addressRef=useRef<HTMLInputElement>(null);
const existingMembership=retailPreviewEnabled&&!!getMember(draft.recordId??draft.id);
const creditAllowed=draft.creditEnabled??draft.type==="Credit";
const closeEditor=()=>{if(!busy){setCreditLimitEditing(false);setFormKeyboard(null);setDialog(false);}};

const [showHistory,setShowHistory]=useState(false);
const [checkedBills,setCheckedBills]=useState<string[]>([]);
const [history,setHistory]=useState<Record<string,Purchase[]>>(()=>retailPreviewEnabled||!token ? demoHistory : {});
const [loadError,setLoadError]=useState("");
const [historyError,setHistoryError]=useState<{ id: string; message: string }>();
const [revision,setRevision]=useState(0);
const [busy,setBusy]=useState(false);
const [payment,setPayment]=useState<CustomerPurchase[]>();
const [statement,setStatement]=useState<{ id: string; name: string }>();
const writeLock=useRef(false);
const newCode=useRef("");
const selected=customers.find(c=>c.id===selectedId)??customers[0];
const selectedRecordId = selected?.recordId;
const selectedCode = selected?.id;
useEffect(() => {
  if (!token) return;
  let current = true;
  void loadCustomers(token).then(rows => {
    if (!current) return;
    setCustomers(rows.map(fromCustomer).sort((a,b) => a.name.localeCompare(b.name)));
    setLoadError("");
  }, error => { if (current) setLoadError(requestMessage(error)); });
  return () => { current = false; };
}, [token, revision, lastSaleId]);
useEffect(() => {
  if (retailPreviewEnabled || !token || !selectedRecordId || !selectedCode) return;
  let current = true;
  void loadCustomerHistory(token, selectedRecordId).then(rows => {
    if (!current) return;
    const format = new Intl.DateTimeFormat(language === "SI" ? "si-LK" : "en-LK", { dateStyle: "medium", timeZone: "UTC" });
    const purchases = rows.sort((a,b) => b.date.localeCompare(a.date) || Number(b.number) - Number(a.number))
      .map(row => ({ record: row, date: format.format(new Date(row.date + "T00:00:00Z")), invoice: saleInvoice(row), amount: Number(row.total) - Number(row.returned) }));
    setHistory(previous => ({ ...previous, [selectedCode]: purchases }));
    setHistoryError(undefined);
  }, error => { if (current) setHistoryError({ id: selectedCode, message: requestMessage(error) }); });
  return () => { current = false; };
}, [token, selectedRecordId, selectedCode, revision, lastSaleId, language]);
const filtered=useMemo(()=>{void memberRevision;return customers.filter(c=>{const member=Boolean(retailPreviewEnabled?getMember(c.recordId??c.id):c.loyal);return (filter==="All Customers"||(filter==="Credit"?(c.creditEnabled??c.type==="Credit"):filter===c.type))&&(statusFilter==="All statuses"||(statusFilter==="Members"&&member)||(statusFilter==="Non-members"&&!member)||(statusFilter==="Active"&&c.active)||(statusFilter==="Inactive"&&!c.active))&&[c.id,c.name,c.phone,c.email,retailPreviewEnabled?getMember(c.recordId??c.id)?.card??"":""] .some(v=>v.toLowerCase().includes(query.toLowerCase())||matchesSinglish(query,v));});},[customers,filter,statusFilter,query,memberRevision]);
const pages=Math.max(1,Math.ceil(filtered.length/perPage));
const currentPage=Math.min(page,pages);
const rows=filtered.slice((currentPage-1)*perPage,currentPage*perPage);
const openEditor=(c?:Customer)=>{setCreditLimitEditing(false);setKeyboardOpen(false);setFormKeyboard(null);setEnroll(false);newCode.current="";setEditing(c?.id??null);setDraft(c?{...c}:{...blank});setDialog(true)};
const write = async (work: () => Promise<void>) => {
  if (writeLock.current) return;
  writeLock.current = true;
  setBusy(true);
  try { await work(); }
  catch (error) { onNotice(requestMessage(error)); }
  finally { writeLock.current = false; setBusy(false); }
};
const save = () => {
  if (writeLock.current) return;
  if (!draft.name.trim() || !draft.phone.trim()) { onNotice(tr("Customer name and phone are required.")); return; }
  if (!Number.isFinite(draft.creditLimit) || draft.creditLimit < 0 || !Number.isInteger(draft.paymentTerms ?? 0) || (draft.paymentTerms ?? 0) < 0) {
    onNotice(language === "SI" ? "වලංගු ණය සීමාවක් සහ ගෙවීම් කාලයක් ඇතුළත් කරන්න." : "Enter a valid credit limit and payment terms.");
    return;
  }
  void write(async () => {
    const id = editing ?? (newCode.current ||= `CST-${crypto.randomUUID().slice(0, 12).toUpperCase()}`);
    if (token) {
      const saved=await saveCustomer(token, customerInput({ ...draft, id }), draft.recordId);
      if(retailPreviewEnabled&&enroll&&draft.active){issueCard(saved.id);setMemberRevision(v=>v+1);}
      setRevision(value => value + 1);
    } else setCustomers(old => editing ? old.map(c => c.id === editing ? { ...draft, id } : c) : [...old, { ...draft, id }]);
    if(retailPreviewEnabled&&!token&&enroll&&draft.active){issueCard(draft.recordId??id);setMemberRevision(v=>v+1);}
    setSelectedId(id);setFilter("All Customers");setStatusFilter("All statuses");setQuery("");setPage(1);setDetailTab("details");setFormKeyboard(null);
    setDialog(false);
    onNotice(tr(editing ? "Customer updated." : "Customer added."));
  });
};
const remove = (c: Customer) => {
  void write(async () => {
    if (token && c.recordId) {
      await saveCustomer(token, customerInput({ ...c, active: false }), c.recordId);
      setRevision(value => value + 1);
      onNotice(language === "SI" ? "පාරිභෝගිකයා අක්‍රිය කළා." : "Customer deactivated.");
    } else {
      setCustomers(old => old.filter(row => row.id !== c.id));
      onNotice(tr("Customer deleted."));
    }
    setCustomerToDelete(null);
  });
};
const csvEscape=(v:unknown)=>'"'+String(v??"").replaceAll('"','""')+'"';
const exportCsv=()=>{const data=[["Customer ID","Customer Name","Phone","Email","Type","Credit Limit","Balance","Address","Status","Loyal"],...customers.map(c=>[c.id,c.name,c.phone,c.email,c.type,c.creditLimit,c.balance,c.address,c.active?"Active":"Inactive",c.loyal?"Yes":"No"])];const csv=data.map(row=>row.map(csvEscape).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="customers.csv";a.click();URL.revokeObjectURL(url)};
const parseCsv=(line:string)=>Array.from(line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g),m=>(m[1]??m[2]??"").replaceAll('""','"'));
const importCsv = (file: File) => {
  void write(async () => {
    const content = await file.text();
    const rows = content.replace(/\r/g,"").split("\n").filter(Boolean).slice(1).map(parseCsv);
    const imported: Customer[] = rows.filter(row => row.length >= 10 && row[1]?.trim()).map(row => ({
      id: row[0].trim() || `CST-${crypto.randomUUID().slice(0, 12).toUpperCase()}`,
      name: row[1], phone: row[2], email: row[3],
      type: row[4] === "Wholesale" || row[4] === "Credit" ? row[4] : "Retail",
      creditLimit: Number(row[5]) || 0, balance: Number(row[6]) || 0,
      address: row[7], active: row[8]?.toLowerCase() !== "inactive", loyal: row[9]?.toLowerCase() === "yes",
    }));
    if (!imported.length) throw new Error(tr("Could not read customer CSV."));
    if (new Set(imported.map(row => row.id)).size !== imported.length) throw new Error("The CSV contains duplicate customer codes.");
    if (token) {
      let saved = 0;
      try {
        for (const row of imported) {
          const existing = customers.find(customer => customer.id === row.id);
          if (!existing && row.balance !== 0) throw new Error("Opening balances require a posted accounting entry. Remove those balances from the import.");
          await saveCustomer(token, customerInput({
            ...row,
            creditEnabled: row.type === "Credit" || existing?.creditEnabled === true,
            paymentTerms: existing?.paymentTerms,
          }), existing?.recordId);
          saved++;
        }
      } catch (error) {
        throw new Error(saved ? `${saved} customers saved. ${requestMessage(error)}` : requestMessage(error), { cause: error });
      } finally {
        setRevision(previous => previous + 1);
      }
    } else setCustomers(previous => [...previous, ...imported]);
    onNotice(language === "SI" ? `පාරිභෝගිකයන් ${imported.length}ක් එක් කරන ලදී.` : `${imported.length} customers imported.`);
  });
};
useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="F2"&&!dialog&&!payment&&!showHistory&&!statement&&!scannerOpen){e.preventDefault();openEditor()}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[dialog,payment,showHistory,statement,scannerOpen]);
const creditLimitLabel = (row: Customer) => (row.creditEnabled ?? row.type === "Credit") && row.creditLimit === 0 ? (language === "SI" ? "සීමාවක් නැත" : "Unlimited") : money(row.creditLimit);
const totalBalance=filtered.reduce((sum,c)=>sum+c.balance,0);
const unpaidBills = (history[selectedCode ?? ""] ?? []).flatMap(({ record }) =>
  record && Number(record.outstanding) > 0 ? [record] : []);
const selectedBills = unpaidBills.filter(bill => checkedBills.includes(bill.id));
const allBillsChecked = unpaidBills.length > 0 && selectedBills.length === unpaidBills.length;
const closeHistory = () => { setShowHistory(false); setCheckedBills([]); };
const purchaseTable = (code: string, showPaymentColumns = false) => {
  if (historyError?.id === code) return <p className="cus-empty" role="alert">{historyError.message}</p>;
  const purchases = history[code]??(retailPreviewEnabled?[]:undefined);
  if (!retailPreviewEnabled && token && !purchases) return <p className="cus-empty" role="status">{language === "SI" ? "මිලදී ගැනීම් පූරණය වෙමින් පවතී…" : "Loading purchases…"}</p>;
  if (!purchases?.length) return <p className="cus-empty">{tr("No purchases recorded.")}</p>;
  const full = Boolean(!retailPreviewEnabled && token && showPaymentColumns);
  return <table data-pos-columns="" data-pos-numeric="3 4" data-pos-center="5" className="cus-purchase-table" aria-label={tr("Purchase History")}>
    <thead><tr><th scope="col">{tr("Date")}</th><th scope="col">{tr("Invoice No.")}</th><th scope="col" className="cus-purchase-money">{tr("Amount")}</th>
      {full && <><th scope="col" className="cus-purchase-money">{tr("Outstanding")}</th>
        <th scope="col" className="cus-purchase-select"><Checkbox size="small" color="success"
          checked={allBillsChecked} indeterminate={selectedBills.length > 0 && !allBillsChecked} disabled={!unpaidBills.length}
          slotProps={{ input: { "aria-label": tr("Select all unpaid bills"), "aria-checked": selectedBills.length > 0 && !allBillsChecked ? "mixed" : allBillsChecked } }}
          onChange={(_, checked) => setCheckedBills(checked ? unpaidBills.map(bill => bill.id) : [])} /></th></>}</tr></thead>
    <tbody>{purchases.map(purchase => {
      const record = purchase.record;
      return <tr key={record?.id ?? purchase.invoice}>
        <td className="cus-purchase-date">{purchase.date}</td>
        <td>{record && onReceipt ? (
          <button
            type="button"
            className="cus-receipt-button"
            aria-label={`${tr("View receipt")} ${purchase.invoice}`}
            onClick={() => onReceipt(record.id)}
          >
            <ReceiptLongOutlined aria-hidden="true" />
            {purchase.invoice}
          </button>
        ) : purchase.invoice}</td>
        <td className="cus-purchase-money">{money(purchase.amount)}</td>
        {full && <><td className="cus-purchase-money">{money(Number(record?.outstanding ?? 0))}</td><td className="cus-purchase-select">
          {record && Number(record.outstanding) > 0 && <Checkbox size="small" color="success" checked={checkedBills.includes(record.id)}
            slotProps={{ input: { "aria-label": `${tr("Select bill")} ${purchase.invoice}` } }}
            onChange={(_, checked) => setCheckedBills(previous => checked ? [...previous, record.id] : previous.filter(id => id !== record.id))} />}
        </td></>}
      </tr>;
    })}</tbody>
    {full && <tfoot>
      <tr>
        <th scope="row" colSpan={3}>{tr("Total outstanding credit")}</th>
        <td className="cus-purchase-money">{money(purchases.reduce((sum, purchase) => sum + Number(purchase.record?.outstanding ?? 0), 0))}</td>
        <td />
      </tr>
    </tfoot>}
  </table>;
};
return <div className="cus-page">
{loadError && <p className="cus-empty" role="alert">{loadError}</p>}
<div className="cus-content"><section className="cus-list-panel"><div className="cus-searchbar"><label className="cus-search"><Search/><input ref={searchRef} aria-label={tr("Search customers")} value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder={tr("Search by name, phone or card...")} onKeyDown={e=>{if(e.key==="Enter"&&query.trim().toUpperCase().startsWith("LOY-")){e.preventDefault();try{scanCustomer(query)}catch(error){onNotice(requestMessage(error))}}}}/></label><button type="button" className="cus-keyboard-toggle" aria-label={tr("⌨ Sinhala Keyboard")} aria-expanded={keyboardOpen} onClick={()=>{setKeyboardOpen(open=>!open);searchRef.current?.focus({preventScroll:true})}}><KeyboardOutlined/></button><button type="button" className="cus-keyboard-toggle" onClick={()=>{setKeyboardOpen(false);setScannerOpen(true)}}><QrCodeScannerOutlined/>{tr("Scan")}</button><button className="cus-button cus-primary" onClick={()=>openEditor()}><Add/> {tr("Add Customer (F2)")}</button></div><div className="cus-filterbar"><div className="cus-filter-selects"><PosDropdown aria-label={tr("Customer type")} value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}>{["All Customers","Retail","Wholesale","Credit"].map(f=><option key={f} value={f}>{tr(f)}</option>)}</PosDropdown><PosDropdown aria-label={tr("Status")} value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1)}}>{["All statuses","Members","Non-members","Active","Inactive"].map(f=><option key={f} value={f}>{tr(f)}</option>)}</PosDropdown></div><div className="cus-actions"><label className="cus-button"><UploadOutlined/> {tr("Import Customers")}<input hidden type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)importCsv(f);e.target.value=""}}/></label><button className="cus-button" onClick={exportCsv}><DownloadOutlined/> {tr("Export")}</button></div></div>
<div className="cus-table-scroll" ref={tableViewport}><table data-pos-columns="" data-pos-numeric="3"><thead><tr>{["Customer Name","Type","Balance","Loyalty","Status"].map(h=><th key={h}>{tr(h)}</th>)}</tr></thead><tbody>{rows.map(c=><tr key={c.id} className={selected?.id===c.id?"selected":""} tabIndex={0} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==="Enter"||e.key===" ")){e.preventDefault();setSelectedId(c.id);setKeyboardOpen(false)}}} onClick={()=>{setSelectedId(c.id);setKeyboardOpen(false)}}><td className="cus-name">{c.name}<small>{c.phone} · {c.id}</small></td><td><span className={"cus-type "+c.type.toLowerCase()}>{tr(c.type)}</span></td><td className={c.balance>0?"cus-balance-owing":"cus-balance-clear"}>{money(c.balance)}</td><td>{(retailPreviewEnabled?memberFor(c):c.loyal)?<span className="cus-status yes">{tr("Member")}</span>:"—"}</td><td><span className={"cus-status "+(c.active?"yes":"no")}>{c.active?<CheckCircle aria-hidden="true"/>:<CancelOutlined aria-hidden="true"/>}{tr(c.active?"Active":"Inactive")}</span></td></tr>)}</tbody></table>{rows.length===0&&<p className="cus-empty">{tr("No customers match your search.")}</p>}</div>
<footer className="cus-pagination"><span>{language==="SI"?`පාරිභෝගිකයන් ${filtered.length} න් ${filtered.length?(currentPage-1)*perPage+1:0} – ${Math.min(currentPage*perPage,filtered.length)} පෙන්වයි`:`Showing ${filtered.length?(currentPage-1)*perPage+1:0} – ${Math.min(currentPage*perPage,filtered.length)} of ${filtered.length} customers`}</span><div className="cus-pages"><button disabled={currentPage<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}><ArrowBackIosNew fontSize="inherit"/></button><span>{currentPage} / {pages}</span><button disabled={currentPage>=pages} onClick={()=>setPage(p=>Math.min(pages,p+1))}><ArrowForwardIos fontSize="inherit"/></button></div><label>{tr("Rows per page:")} <PosDropdown value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1)}}><option value={0}>{tr("Auto rows")}</option>{[5,10,20,50].map(n=><option key={n} value={n}>{n}</option>)}</PosDropdown></label><strong className="cus-total-balance">{tr("Balance")}: {money(totalBalance)}</strong></footer>
</section><aside className="cus-right-workspace"><div className="cus-detail-panel">{selected?<><div className="cus-identity"><span className="cus-avatar"><PersonOutlined aria-hidden="true"/></span><div><h3>{selected.name}</h3><small>{tr("Customer ID:")} {selected.id}</small></div><span className={"cus-status "+(selected.active?"yes":"no")}>{selected.active?<CheckCircle aria-hidden="true"/>:<CancelOutlined aria-hidden="true"/>}{tr(selected.active?"Active":"Inactive")}</span></div><div className="cus-detail-tabs">{(["details",...(retailPreviewEnabled?["loyalty"]:[]),"history"] as const).map(key=><button type="button" key={key} className={detailTab===key?"active":""} aria-pressed={detailTab===key} onClick={()=>setDetailTab(key as "details"|"loyalty"|"history")}>{tr(key==="details"?"Details":key==="loyalty"?"Loyalty":"History")}</button>)}</div><div className="cus-detail-body">{detailTab==="details"?<div className="cus-detail-main"><div className="cus-facts">{[
{icon:<PhoneOutlined/>,label:"Phone",value:selected.phone},
{icon:<EmailOutlined/>,label:"Email",value:selected.email||"—"},
{icon:<PeopleOutlined/>,label:"Type",value:tr(selected.type)},
{icon:<CreditCardOutlined/>,label:"Credit Limit",value:creditLimitLabel(selected)},
{icon:<AccountBalanceWalletOutlined/>,label:"Outstanding",value:money(selected.balance)},
{icon:<PlaceOutlined/>,label:"Address",value:selected.address||"—"}
].map(f=><div key={f.label}><span>{f.icon}</span><b>{tr(f.label)}</b><span>:</span><span>{f.value}</span></div>)}</div>{retailPreviewEnabled&&<LoyaltyMemberPanel section="card" key={selected.recordId??selected.id} id={selected.recordId??selected.id} name={selected.name} active={selected.active} language={language} branding={branding} businessLogo={businessLogo} onChange={()=>setMemberRevision(v=>v+1)}/>}</div>:detailTab==="loyalty"&&retailPreviewEnabled?<LoyaltyMemberPanel section="rules" key={selected.recordId??selected.id} id={selected.recordId??selected.id} name={selected.name} active={selected.active} language={language} branding={branding} businessLogo={businessLogo} onChange={()=>setMemberRevision(v=>v+1)}/>:<><div className="cus-history-filters"><button className={historyTab==="purchases"?"active":""} onClick={()=>setHistoryTab("purchases")}>{tr("Purchases")}</button>{retailPreviewEnabled&&<button className={historyTab==="loyalty"?"active":""} onClick={()=>setHistoryTab("loyalty")}>{tr("Loyalty activity")}</button>}</div><div className="cus-history-scroll" tabIndex={0} role="region" aria-label={tr("History")}>{historyTab==="loyalty"&&retailPreviewEnabled?<LoyaltyMemberPanel section="history" key={selected.recordId??selected.id} id={selected.recordId??selected.id} name={selected.name} active={selected.active} language={language} branding={branding} businessLogo={businessLogo} onChange={()=>setMemberRevision(v=>v+1)}/>:purchaseTable(selected.id)}</div></>}</div></>:<p className="cus-empty">{tr("Select a customer to view details.")}</p>}</div>{selected&&detailTab==="details"&&<div className="cus-detail-actions">{selected.recordId&&<button className="cus-button" onClick={()=>setStatement({id:selected.recordId!,name:selected.name})}>{tr("Credit statement")}</button>}<button className="cus-button" onClick={()=>openEditor(selected)}><EditOutlined/>{tr("Edit")}</button><button className="cus-button cus-deactivate" aria-label={language==="SI"?"පාරිභෝගිකයා අක්‍රිය කරන්න":"Deactivate or remove customer"} disabled={busy||Boolean(token&&!selected.active)} onClick={()=>setCustomerToDelete(selected)}><DeleteOutlined/>{tr(token?"Inactive":"Delete Customer")}</button></div>}{selected&&detailTab==="history"&&<div className="cus-history-head-actions">{historyTab==="purchases"&&selected.recordId&&!retailPreviewEnabled&&<button type="button" onClick={()=>setStatement({id:selected.recordId!,name:selected.name})}>{tr("Credit statement")}</button>}<button onClick={()=>setShowHistory(true)}>{tr("View All")}</button></div>}</aside></div>
{keyboardOpen&&<div className="cus-keyboard-overlay"><SinhalaTouchKeyboard value={query} onChange={value=>{setQuery(value);setPage(1)}} inputRef={searchRef} onClose={()=>setKeyboardOpen(false)}/></div>}
<BarcodeScannerDialog open={scannerOpen} language={language} title={tr("Scan loyalty card")} onClose={()=>setScannerOpen(false)} onScan={scanCustomer} submitLabel={tr("Search customers")}/>
<ConfirmDialog open={customerToDelete!==null} paperClassName="cus-deactivate-confirm" confirmVariant="contained" title={token ? (language==="SI"?"පාරිභෝගිකයා අක්‍රිය කරන්න":"Deactivate customer") : tr("Delete Customer")} message={token ? (language==="SI"?"මෙම පාරිභෝගිකයා අක්‍රිය කරන්නද? ගනුදෙනු ඉතිහාසය සුරැකේ.":"Deactivate this customer? Purchase history and outstanding balances are retained.") : language==="SI"?`${customerToDelete?.name ?? "මෙම පාරිභෝගිකයා"} ඉවත් කරන්නද? මෙම ක්‍රියාව ආපසු හැරවිය නොහැක.`:`Are you sure you want to delete ${customerToDelete?.name ?? "this customer"}? This action cannot be undone.`} confirmText={token ? (language==="SI"?"අක්‍රිය කරන්න":"Deactivate") : tr("Delete Customer")} cancelText={tr("Cancel")} confirmColor="error" onCancel={()=>setCustomerToDelete(null)} onConfirm={()=>{if(customerToDelete)remove(customerToDelete)}}/>
{dialog&&<Dialog open onClose={()=>{if(formKeyboard)setFormKeyboard(null);else closeEditor()}} maxWidth={false} aria-labelledby="cus-editor-title" slotProps={{paper:{className:"cus-modal cus-editor-modal"},backdrop:{sx:{backgroundColor:"#001c17a8"}}}}><header><h2 id="cus-editor-title">{tr(editing?"Edit Customer":"Add Customer")}</h2><button type="button" disabled={busy} onClick={closeEditor} aria-label={tr("Close")}><Close/></button></header><form className="cus-editor-form" onSubmit={e=>{e.preventDefault();if(!busy&&!formKeyboard)save()}} onKeyDown={e=>{if(e.key==="F10"&&!busy&&!formKeyboard){e.preventDefault();e.currentTarget.requestSubmit()}}}><div className="cus-editor-body"><div className="cus-editor-grid"><section className="cus-editor-panel cus-editor-panel--contact"><div className="cus-editor-section">{language==="SI"?"පාරිභෝගික විස්තර":"Customer information"}</div><div className="cus-form cus-editor-fields">{([{key:"name",label:"Customer Name *",kind:"text"},{key:"phone",label:"Phone *",kind:"tel"},{key:"email",label:"Email",kind:"email"},{key:"address",label:"Address",kind:"text"}] as const).map(f=><label key={f.key}>{tr(f.label)}<div className="cus-editor-input"><input autoFocus={f.key==="name"} required={f.key==="name"||f.key==="phone"} ref={f.key==="name"?nameRef:f.key==="address"?addressRef:undefined} type={f.kind} value={draft[f.key]} onChange={e=>setDraft(d=>({...d,[f.key]:e.target.value}))}/>{(f.key==="name"||f.key==="address")&&<button type="button" className="cus-editor-key" aria-label={tr("⌨ Sinhala Keyboard")} aria-expanded={formKeyboard===f.key} onClick={()=>setFormKeyboard(f.key==="name"?"name":"address")}><KeyboardOutlined/></button>}</div>{(f.key==="name"||f.key==="address")&&<SinglishSuggestions enabled={language==="SI"} value={draft[f.key]} known={customers.map(c=>c.name)} onChange={v=>setDraft(d=>({...d,[f.key]:v}))}/>}</label>)}</div></section><div className="cus-editor-account-stack">
<section className="cus-editor-panel"><div className="cus-editor-section">{language==="SI"?"ගිණුම් විස්තර":"Account information"}</div><div className="cus-form cus-editor-fields"><label>{tr("Customer Type")}<PosDropdown value={draft.type} onChange={e=>setDraft(d=>({...d,type:e.target.value as CustomerType,creditEnabled:e.target.value==="Credit"||(d.creditEnabled??false)}))}><option value="Retail">{tr("Retail")}</option><option value="Wholesale">{tr("Wholesale")}</option><option value="Credit">{tr("Credit")}</option></PosDropdown></label><label className="cus-check"><input type="checkbox" checked={draft.active} onChange={e=>{setDraft(d=>({...d,active:e.target.checked}));if(!e.target.checked)setEnroll(false)}}/>{language==="SI"?"සක්‍රිය පාරිභෝගිකයෙකි":"Active customer"}</label></div></section>
<section className="cus-editor-panel"><div className="cus-editor-section">{language==="SI"?"ණය පහසුකම්":"Credit facilities"}</div><div className="cus-form cus-editor-fields"><div className={`cus-editor-credit-fields${token?"":" cus-editor-credit-fields--single"}`}><label>{tr("Credit Limit (Rs.)")}<input type={creditLimitEditing?"number":"text"} inputMode="decimal" min={0} step="any" disabled={!creditAllowed} value={token&&draft.creditLimit===0?"":creditLimitEditing?draft.creditLimit:draft.creditLimit.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:4})} placeholder={language==="SI"?"සීමාවක් නැත":"Unlimited"} onFocus={()=>setCreditLimitEditing(true)} onBlur={()=>setCreditLimitEditing(false)} onChange={e=>setDraft(d=>({...d,creditLimit:Number(e.target.value.replace(/,/g,""))}))}/></label>{token&&<label>{language==="SI"?"ගෙවීම් කාලය (දින)":"Payment terms (days)"}<input type="number" min={0} max={3650} step={1} disabled={!creditAllowed} value={draft.paymentTerms||""} placeholder={language==="SI"?"නියමිත දිනයක් නැත":"No due date"} onChange={e=>setDraft(d=>({...d,paymentTerms:Number(e.target.value)}))}/></label>}</div>{!token&&<label>{tr("Opening Outstanding (Rs.)")}<input type="number" min={0} step="any" value={draft.balance} onChange={e=>setDraft(d=>({...d,balance:Number(e.target.value)}))}/></label>}<label className="cus-check cus-editor-credit-activation"><input type="checkbox" checked={creditAllowed} onChange={e=>setDraft(d=>({...d,creditEnabled:e.target.checked}))}/>{language==="SI"?"ණය විකිණීම් සක්‍රීය කරන්න":"Allow credit sales"}</label></div></section>
<section className="cus-editor-panel"><div className="cus-editor-section">{language==="SI"?"ප්‍රතිලාභ සාමාජිකත්වය":"Loyalty membership"}</div><div className="cus-form cus-editor-fields cus-editor-loyalty-fields">{retailPreviewEnabled?(existingMembership?<strong className="cus-membership-status"><CheckCircle aria-hidden="true"/>{language==="SI"?"ප්‍රතිලාභ සාමාජිකත්වය ඇත":"Loyalty membership issued"}</strong>:<><label className="cus-check"><input type="checkbox" checked={enroll} disabled={!draft.active} onChange={e=>setEnroll(e.target.checked)}/>{language==="SI"?"සාමාජිකත්වය ලබා දෙන්න":"Create membership"}</label>{enroll&&<small>{language==="SI"?"සුරැකීමෙන් පසු කාඩ්පත සාදනු ලැබේ.":"A loyalty card will be created after saving."}</small>}</>):<label className="cus-check"><input type="checkbox" checked={draft.loyal} onChange={e=>setDraft(d=>({...d,loyal:e.target.checked}))}/>{tr("Loyal Customer")}</label>}</div></section>
</div></div></div>{formKeyboard&&<div className="cus-editor-keyboard"><SinhalaTouchKeyboard key={formKeyboard} value={draft[formKeyboard]} inputRef={formKeyboard==="name"?nameRef:addressRef} onChange={value=>setDraft(d=>({...d,[formKeyboard]:value}))} onClose={()=>setFormKeyboard(null)}/></div>}<footer><button type="button" disabled={busy} onClick={closeEditor}>{tr("Cancel")}</button><button type="submit" className="cus-primary cus-save" disabled={busy||!!formKeyboard}><CheckCircleOutlined aria-hidden="true"/>{tr("Save Customer")} (F10)</button></footer></form></Dialog>}
{token && statement && <CustomerStatementDialog token={token} customerId={statement.id} name={statement.name} language={language} onClose={()=>setStatement(undefined)} />}
{token && payment && <CustomerAccountPayment token={token} purchases={payment} language={language} onClose={()=>setPayment(undefined)} onPosted={()=>{
  setPayment(undefined);
  setCheckedBills([]);
  setHistory(previous => Object.fromEntries(Object.entries(previous).filter(([code]) => code !== selectedCode)));
  setRevision(value=>value+1);
  onNotice(language==="SI"?"ගෙවීම සටහන් කළා.":"Credit payment recorded.");
}} />}
{showHistory && !payment && <Dialog open onClose={closeHistory} maxWidth={false} aria-labelledby="cus-history-title"
  slotProps={{ paper: { className: "cus-modal cus-history-modal" }, backdrop: { sx: { backgroundColor: "#001c17a8" } } }}>
    <header><h2 id="cus-history-title">{tr(historyTab==="loyalty"?"Loyalty activity":"Purchase History")} — {selected?.name}</h2><button onClick={closeHistory} aria-label={tr("Close")}><Close/></button></header>
    <div className="cus-history-full" tabIndex={0} role="region" aria-label={tr(historyTab==="loyalty"?"Loyalty activity":"Purchase History")}>{historyTab==="loyalty"&&retailPreviewEnabled&&selected?<LoyaltyMemberPanel section="history" fullHistory key={selected.recordId??selected.id} id={selected.recordId??selected.id} name={selected.name} active={selected.active} language={language} branding={branding} businessLogo={businessLogo} onChange={()=>setMemberRevision(v=>v+1)}/>:purchaseTable(selected?.id ?? "", true)}</div>
    {historyTab==="purchases"&&selectedBills.length>0&&<footer className="cus-history-actions">
      <button type="button" className="cus-primary" onClick={() => { if (token) void ensureRetailRegister(token).then(opened => { if (opened) setPayment(selectedBills); }); }}>
        {tr("Pay selected bills")} ({selectedBills.length}) · {money(selectedBills.reduce((sum, bill) => sum + Number(bill.outstanding), 0))}
      </button>
    </footer>}
</Dialog>}
</div>;
}
