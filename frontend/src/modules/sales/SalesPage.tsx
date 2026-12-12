import PosDropdown from "../../components/common/PosDropdown";
import { matchesSinglish } from "../pos/singlishSearch";
import { Menu, MenuItem } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarMonth, AccessTime, KeyboardArrowDown, CheckCircle, Close, Description, Email, LocalPrintshop, PointOfSale, ReceiptLong, Replay, Search, Payments, CreditCard, AccountBalance, QrCode2, AccountBalanceWallet, SwapHoriz, CardGiftcard, FilterList, QrCodeScanner, PersonOutlined, PauseCircleOutlined } from "@mui/icons-material";
import "./SalesPage.css";
import BoundedTimePicker from "./BoundedTimePicker";
import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import { heldBillLabel, requestMessage, retailRequest, type HeldBill, type PostedSale } from "../../retailApi";
import type { ExchangeSale } from "./ReturnExchangePage";
import { parseSaleInvoice, saleIdFromBarcode, saleInvoice } from "./saleBarcode";

type SaleStatus = "Completed" | "Pending" | "Returned" | "Voided" | "Held";
type Method = "Cash" | "Card" | "Online Transfer" | "QR Payment" | "Credit" | "Mixed Payment" | "Gift Voucher" | "Exchange" | "Unpaid";

type Sale = ExchangeSale & { source?: PostedSale; heldBillId?: string; heldTotal?: number; occurredAt?: string; isExchange?: boolean; date: string; method: Method; status: SaleStatus; received: number; posted?: { subtotal: number; discount: number; tax: number; total: number; change: number }; };
type SalesSummary = { netSales: string; transactionCount: number; averageSaleValue: string; returnCount: number };

function toSale(row: PostedSale): Sale {
  const returns = row.salesReturn_saleId_list ?? [];
  const returnedQuantities = new Map<string, number>();
  for (const line of returns.flatMap(entry => entry.returnItem_returnId_list)) {
    returnedQuantities.set(line.saleItemId, (returnedQuantities.get(line.saleItemId) ?? 0) + Number(line.quantity));
  }
  const payments = row.salePayment_saleId_list.flatMap(link => link.payment.paymentLine_paymentId_list);
  const methods = new Set(payments.map(payment => payment.method));
  const paidAmount = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const partlyOnCredit = row.document.documentType === "SALE" && paidAmount > 0 && Number((Number(row.total) - paidAmount).toFixed(4)) > 0;
  const method: Method = methods.size > 1 || partlyOnCredit ? "Mixed Payment"
    : methods.has("CASH") ? "Cash" : methods.has("CARD") ? "Card"
    : methods.has("MOBILE") ? (row.notes?.includes("Online transfer") ? "Online Transfer" : "QR Payment")
    : methods.has("BANK_TRANSFER") ? "Online Transfer"
    : methods.has("DIGITAL") ? "QR Payment"
    : methods.has("GIFT_VOUCHER") ? "Gift Voucher"
    : row.document.documentType === "EXCHANGE" ? "Exchange" : "Credit";
  return {
    id: row.id,
    warehouseId: row.warehouseId,
    occurredAt: row.document.createdAt,
    source: row,
    customerId: row.customer?.id,
    isExchange: row.document.documentType === "EXCHANGE",
    date: row.document.businessDate.slice(0, 10),
    time: new Date(row.document.createdAt).toLocaleTimeString("en-US", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit" }),
    invoice: saleInvoice(row.document),
    cashier: row.cashier?.fullName ?? "—",
    customer: row.customer?.name ?? "Walk-in Customer",
    method,
    status: returns.some(entry => entry.document.documentType === "SALE_CANCEL") ? "Voided"
      : Number(row.outstanding) > 0 ? "Pending" : returns.length ? "Returned" : "Completed",
    received: payments.reduce((sum, line) => sum + Number(line.tendered ?? line.amount), 0),
    items: row.saleItem_saleId_list.map(item => ({
      saleItemId: item.id, name: item.nameSnapshot, barcode: item.barcodeSnapshot ?? undefined,
      qty: Number(item.quantity), price: Number(item.unitPrice), total: Number(item.total),
      returned: Math.round((returnedQuantities.get(item.id) ?? 0) * 1e6) / 1e6,
    })),
    posted: {
      subtotal: Number(row.subtotal), discount: Number(row.discount), tax: Number(row.tax), total: Number(row.total),
      change: payments.reduce((sum, line) => sum + Number(line.change ?? 0), 0),
    },
  };
}
const businessDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" });
const isoDate = (date: Date) => date.toISOString().slice(0, 10);
const daysAgo = (days: number) => {
  const date = new Date(`${businessDay.format(new Date())}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return isoDate(date);
};
const periodBounds=(period:string,from:string,to:string)=>{
  if(period==="custom")return [from,to];
  const today = daysAgo(0);
  const now = new Date(`${today}T00:00:00Z`);
  if(period==="week"){now.setUTCDate(now.getUTCDate()-((now.getUTCDay()+6)%7));return [isoDate(now),today]}
  if(period==="month"){now.setUTCDate(1);return [isoDate(now),today]}
  return [today,today];
};
const demoSales: Sale[] = [
  {date:daysAgo(0),invoice:"INV-009842",time:"08:19 AM",customer:"Walk-in Customer",cashier:"Admin User",method:"Cash",status:"Completed",received:12000,items:[{name:"Basmati Rice 5 kg",qty:1,price:4900},{name:"Sunflower Oil 1 L",qty:1,price:1450},{name:"Toothpaste 120 g",qty:1,price:380},{name:"Tea 200 g",qty:1,price:640}]},
  {date:daysAgo(0),invoice:"INV-009841",time:"08:10 AM",customer:"Nishan Perera",cashier:"Admin User",method:"Card",status:"Completed",received:6280,items:[{name:"Grocery items",qty:8,price:682.61}]},
  {date:daysAgo(0),invoice:"INV-009840",time:"08:03 AM",customer:"Walk-in Customer",cashier:"Cashier 01",method:"Cash",status:"Completed",received:2000,items:[{name:"Household items",qty:3,price:556.52}]},
  {date:daysAgo(0),invoice:"INV-009839",time:"07:58 AM",customer:"Kamal Silva",cashier:"Cashier 01",method:"QR Payment",status:"Completed",received:4870,items:[{name:"Grocery items",qty:6,price:705.80}]},
  {date:daysAgo(1),invoice:"INV-009838",time:"07:51 AM",customer:"Walk-in Customer",cashier:"Admin User",method:"Cash",status:"Completed",received:3000,items:[{name:"Vegetables and fruit",qty:4,price:556.52}]},
  {date:daysAgo(1),invoice:"INV-009837",time:"07:43 AM",customer:"Saman De Silva",cashier:"Cashier 02",method:"Card",status:"Completed",received:3750,items:[{name:"Grocery items",qty:5,price:652.17}]},
  {date:daysAgo(3),invoice:"INV-009836",time:"07:32 AM",customer:"Walk-in Customer",cashier:"Cashier 02",method:"Cash",status:"Returned",received:890,items:[{name:"Household items",qty:2,price:386.96}]},
  {date:daysAgo(7),invoice:"INV-009835",time:"07:25 AM",customer:"Ruwan Fernando",cashier:"Admin User",method:"Cash",status:"Completed",received:6000,items:[{name:"Grocery items",qty:7,price:742.86}]},
  {date:daysAgo(14),invoice:"INV-009834",time:"07:18 AM",customer:"Walk-in Customer",cashier:"Cashier 01",method:"Online Transfer",status:"Held",received:0,items:[{name:"Grocery items",qty:3,price:600}]},
  {date:daysAgo(35),invoice:"INV-009833",time:"07:11 AM",customer:"Nimali Perera",cashier:"Admin User",method:"Card",status:"Voided",received:0,items:[{name:"Grocery items",qty:2,price:500}]}
];
const money=(n:number)=>"Rs. "+n.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});
const subtotal=(sale:Sale)=>sale.posted?.subtotal ?? sale.items.reduce((sum,item)=>sum+item.qty*item.price,0);
const total=(sale:Sale)=>sale.posted?.total ?? sale.heldTotal ?? Math.round(subtotal(sale)*1.15*100)/100;

function toHeldSale(bill: HeldBill): Sale {
  const created = new Date(bill.createdAt);
  const items = bill.heldBillItem_heldBillId_list.map(item => {
    const name = item.variant.product.name;
    const variant = item.variant.displayName?.trim();
    const qty = Number(item.quantity);
    const price = Number(item.price);
    return {
      name: variant && !["default", name.toLowerCase()].includes(variant.toLowerCase()) ? `${name} ${variant}` : name,
      qty, price, total: qty * price - Number(item.discount),
    };
  });
  return {
    heldBillId: bill.id,
    heldTotal: Math.max(0, items.reduce((sum, item) => sum + item.total, 0) - Number(bill.discount) - Number(bill.couponDiscount)),
    occurredAt: bill.createdAt,
    date: businessDay.format(created),
    time: created.toLocaleTimeString("en-US", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit" }),
    invoice: heldBillLabel(bill.id), customer: bill.customer?.name ?? "Walk-in Customer", cashier: bill.cashier.fullName,
    method: "Unpaid", status: "Held", received: 0, items,
  };
}
const translations:Record<string,string>={
  "Sales Management": "විකුණුම් කළමනාකරණය",
  "View, search and manage sales transactions.": "විකුණුම් ගනුදෙනු බලන්න, සොයන්න සහ කළමනාකරණය කරන්න.",
  "New Sale (F2)": "නව බිල්පතක් (F2)",
  "Sales Transactions": "විකුණුම් ගනුදෙනු",
  "Sale Details": "විකුණුම් විස්තර",
  "Period Sales": "තෝරාගත් කාලයේ විකුණුම්",
  "Today's Sales": "අද දින විකුණුම්",
  "Total Transactions": "මුළු ගනුදෙනු ගණන",
  "Average Bill Value": "බිලක සාමාන්‍ය වටිනාකම",
  "Returns / Refunds": "ආපසු භාර ගැනීම් / මුදල් ආපසු ගෙවීම්",
  "Demo sales total": "පරීක්ෂණ විකුණුම් එකතුව",
  "Sample transactions": "ආදර්ශ ගනුදෙනු",
  "Completed sales": "අවසන් කළ විකුණුම්",
  "Demo returns": "පරීක්ෂණ ආපසු භාර ගැනීම්",
  "All Sales": "සියලු විකුණුම්",
  "Completed": "අවසන් කළ",
  "Pending": "ගෙවීමට ඇත",
  "Held": "නවතා ඇති",
  "Returned": "ආපසු භාරගත්",
  "Voided": "අවලංගු කළ",
  "Status": "තත්වය",
  "Search by invoice no, customer or cashier...": "බිල් අංකය, පාරිභෝගිකයා හෝ මුදල් අයකැමි අනුව සොයන්න...",
  "Cashier": "මුදල් අයකැමි",
  "All Cashiers": "සියලු මුදල් අයකැමියන්",
  "Scan Invoice": "බිල ස්කෑන් කරන්න",
  "All Payments": "සියලු ගෙවීම්",
  "All Payment Methods": "සියලු ගෙවීම් ක්‍රම",
  "Cash": "මුදල්",
  "Card": "කාඩ්",
  "QR Payment": "QR ගෙවීම",
  "Online Transfer": "ඔන්ලයින් මුදල් මාරුව",
  "Credit": "ණයට ලබා දීම",
  "Mixed Payment": "මිශ්‍ර ගෙවීම්",
  "Gift Voucher": "තෑගි වවුචරය",
  "Exchange": "භාණ්ඩ මාරුව",
  "Unpaid": "ගෙවා නැත",
  "Invoice No.": "බිල් අංකය",
  "Date & Time": "දිනය හා වේලාව",
  "Customer": "පාරිභෝගිකයා",
  "Items": "භාණ්ඩ ගණන",
  "Total Amount": "මුළු මුදල",
  "Payment": "ගෙවීම",
  "Walk-in Customer": "සාමාන්‍ය පාරිභෝගිකයා",
  "No matching sales found.": "ගැළපෙන විකුණුම් හමු නොවීය.",
  "Rows per page:": "පිටුවකට ගනුදෙනු ගණන:",
  "Item": "භාණ්ඩය",
  "Qty": "ප්‍රමාණය",
  "Price": "ඒකක මිල",
  "Total": "එකතුව",
  "Subtotal": "උප එකතුව",
  "Discount": "වට්ටම",
  "Tax (demo 15%)": "බදු (පරීක්ෂණ 15%)",
  "Amount Received": "ලැබුණු මුදල",
  "Change Given": "ලබා දුන් ඉතිරි මුදල",
  "Select a transaction.": "ගනුදෙනුවක් තෝරන්න.",
  "Print (F2)": "මුද්‍රණය කරන්න (F2)",
  "Email": "ඊමේල් කරන්න",
  "Return / Refund": "ආපසු භාර ගැනීම",
  "Duplicate Sale": "බිල පිටපත් කරන්න",
  "Void Sale": "බිල අවලංගු කරන්න",
  "Today": "අද",
  "This Week": "මේ සතිය",
  "This Month": "මේ මාසය",
  "Custom Date": "වෙනත් දිනයක්",
  "Custom": "වෙනත් දින පරාසයක්",
  "Date & Time Filter": "දිනය හා වේලාව තෝරන්න",
  "Specific date or date range": "දිනයක් හෝ දින පරාසයක් තෝරන්න",
  "From date": "ආරම්භක දිනය",
  "To date": "අවසාන දිනය",
  "Specific time range (optional)": "වේලා පරාසය (අවශ්‍ය නම්)",
  "From": "සිට",
  "To": "දක්වා",
  "Reset": "මුල් තත්වයට",
  "Apply": "තහවුරු කරන්න",
  "End date/time must not be earlier than start date/time.": "අවසාන දිනය හෝ වේලාව ආරම්භයට පෙර විය නොහැක.",
  "Scan an invoice barcode or enter the invoice number manually.": "බිලේ බාර්කෝඩ් එක ස්කෑන් කරන්න හෝ බිල් අංකය ඇතුළත් කරන්න.",
  "Invoice number": "බිල් අංකය",
  "Scan or enter invoice number": "බිල් අංකය ස්කෑන් කරන්න හෝ ඇතුළත් කරන්න",
  "Find Invoice": "බිල සොයන්න",
  "Admin User": "පරිපාලක",
  "Cashier 01": "මුදල් අයකැමි 01",
  "Cashier 02": "මුදල් අයකැමි 02",
  "Basmati Rice 5 kg": "බාස්මතී සහල් කිලෝ 5",
  "Sunflower Oil 1 L": "සූරියකාන්ත තෙල් ලීටර් 1",
  "Toothpaste 120 g": "දත් බෙහෙත් ග්‍රෑම් 120",
  "Tea 200 g": "තේ කොළ ග්‍රෑම් 200",
  "Grocery items": "සිල්ලර භාණ්ඩ",
  "Household items": "ගෘහ භාණ්ඩ",
  "Vegetables and fruit": "එළවළු සහ පලතුරු",
  "Dismiss": "පණිවිඩය වසන්න",
  "Filter sales by date and time": "දිනය හා වේලාව අනුව විකුණුම් තෝරන්න",
  "Close invoice scanner": "බිල් ස්කෑනරය වසන්න",
  "Print": "මුද්‍රණය",
  "PDF export": "PDF ලබා ගැනීම",
  "Email receipt": "බිල ඊමේල් කිරීම",
  "Duplicate sale": "බිල පිටපත් කිරීම"
};
export default function SalesPage({onNewSale,onReturnRefund,onShowReceipt,onRecallHeld,initialScanOpen=false,returnedInvoices=[],language="EN",token,lastSaleId}:{language?:"EN"|"SI";token?:string;lastSaleId?:string;onNewSale:()=>void;initialScanOpen?:boolean;returnedInvoices?:string[];onReturnRefund:(sale: ExchangeSale, cancellation?: boolean)=>void;onShowReceipt?:(sale: PostedSale)=>void;onRecallHeld?:(id: string)=>void}){
  const si=language==="SI";
  const t=(v:string)=>si?(translations[v]??v):v;
  const formatMoney=(n:number)=>si?money(n).replace("Rs.","රු."):money(n);
  const formatTime=(v:string)=>si?v.replace("AM","පෙ.ව.").replace("PM","ප.ව."):v;
  const [search,setSearch]=useState("");
  const [cashier,setCashier]=useState("All Cashiers");
  const [method,setMethod]=useState("All Payment Methods");
  const [paymentAnchor,setPaymentAnchor]=useState<HTMLElement|null>(null);
  const [statusAnchor,setStatusAnchor]=useState<HTMLElement|null>(null);
  const [receiptAnchor,setReceiptAnchor]=useState<HTMLElement|null>(null);
  const [status,setStatus]=useState("All Sales");
  const [date,setDate]=useState("today");
  const [dateMenuOpen,setDateMenuOpen]=useState(false);
  const datePickerRef=useRef<HTMLDivElement>(null);
  const [draftDate,setDraftDate]=useState("today");
  const [draftDateFrom,setDraftDateFrom]=useState(daysAgo(0));
  const [draftDateTo,setDraftDateTo]=useState(daysAgo(0));
  const [draftTimeFrom,setDraftTimeFrom]=useState("");
  const [draftTimeTo,setDraftTimeTo]=useState("");
  const [draftTimeEnabled,setDraftTimeEnabled]=useState(false);
  const [timeEditor,setTimeEditor]=useState<"from"|"to"|null>(null);
  const [dateFrom,setDateFrom]=useState(daysAgo(0));
  const [dateTo,setDateTo]=useState(daysAgo(0));
  const [timeFrom,setTimeFrom]=useState("");
  const [timeTo,setTimeTo]=useState("");
  const openDatePicker=()=>{setDraftDate(date);const [start,end]=periodBounds(date,dateFrom,dateTo);setDraftDateFrom(start);setDraftDateTo(end);setDraftTimeFrom(timeFrom);setDraftTimeTo(timeTo);setDraftTimeEnabled(Boolean(timeFrom||timeTo));setTimeEditor(null);setDateMenuOpen(true)};
  const closeDatePicker=()=>{setTimeEditor(null);setDateMenuOpen(false)};
  const invalidDateRange=draftDate==="custom"&&(!draftDateFrom||!draftDateTo||draftDateTo<draftDateFrom);
  const invalidTimeRange=draftTimeEnabled&&Boolean(draftTimeFrom&&draftTimeTo&&draftTimeTo<draftTimeFrom);
  const invalidDraftDate=invalidDateRange||invalidTimeRange;
  const applyDatePicker=()=>{if(invalidDraftDate)return;setDate(draftDate);setDateFrom(draftDateFrom);setDateTo(draftDateTo);setTimeFrom(draftTimeEnabled?draftTimeFrom:"");setTimeTo(draftTimeEnabled?draftTimeTo:"");setPage(1);closeDatePicker()};
  useEffect(()=>{if(!dateMenuOpen)return;const outside=(event:PointerEvent)=>{if(!datePickerRef.current?.contains(event.target as Node))closeDatePicker()};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")closeDatePicker()};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape)}},[dateMenuOpen]);
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState("auto");
  const [autoRows,setAutoRows]=useState(8);
  const tableWrapRef=useRef<HTMLDivElement>(null);
  const perPage=pageSize==="auto"?autoRows:Number(pageSize);
  const [selected,setSelected]=useState("INV-009842");
  const [notice,setNotice]=useState("");
  const [scanOpen,setScanOpen]=useState(initialScanOpen);
  const [sales,setSales]=useState<Sale[]>(()=>token ? [] : demoSales.map(s=>returnedInvoices.includes(s.invoice)?{...s,status:"Returned" as SaleStatus}:s));
  const [loadState, setLoadState] = useState<{ pending: boolean; error?: string }>({ pending: Boolean(token) });
  const [heldResponse, setHeldResponse] = useState<{ bills: Sale[]; error?: string }>({ bills: [] });
  useEffect(() => {
    if (!token) return;
    let current = true;
    void retailRequest<HeldBill[]>("/held-bills", token).then(
      bills => { if (current) setHeldResponse({ bills: bills.map(toHeldSale) }); },
      error => { if (current) setHeldResponse({ bills: [], error: requestMessage(error) }); },
    );
    return () => { current = false; };
  }, [token, lastSaleId]);
  const [from, to] = periodBounds(date,dateFrom,dateTo);
  const summaryQuery = new URLSearchParams({ from, to });
  if (timeFrom) summaryQuery.set("timeFrom", timeFrom);
  if (timeTo) summaryQuery.set("timeTo", timeTo);
  const summaryPath = `/sales/summary?${summaryQuery}`;
  const summaryKey = `${token}:${summaryPath}:${lastSaleId ?? ""}`;
  const [summaryResponse, setSummaryResponse] = useState<{ key: string; summary?: SalesSummary; error?: string }>();
  const currentSummary = summaryResponse?.key === summaryKey ? summaryResponse : undefined;
  useEffect(() => {
    if (!token) return;
    let current = true;
    void retailRequest<SalesSummary>(summaryPath, token).then(
      summary => { if (current) setSummaryResponse({ key: summaryKey, summary }); },
      error => { if (current) setSummaryResponse({ key: summaryKey, error: requestMessage(error) }); },
    );
    return () => { current = false; };
  }, [token, summaryPath, summaryKey]);
  useEffect(() => {
    if (!token) return;
    let current = true;
    const load = async () => {
      setLoadState({ pending: true });
      try {
        const all: PostedSale[] = [];
        const params = new URLSearchParams({ from, to });
        while (current) {
          const batch = await retailRequest<PostedSale[]>(`/sales?${params}`, token);
          all.push(...batch);
          if (batch.length < 50) break;
          params.set("after", batch[batch.length - 1].id);
        }
        if (!current) return;
        all.sort((left, right) => right.document.createdAt.localeCompare(left.document.createdAt));
        setSales(all.map(toSale));
        setLoadState({ pending: false });
      } catch (error) {
        if (current) {
          setSales([]);
          setLoadState({ pending: false, error: requestMessage(error) });
        }
      }
    };
    void load();
    return () => { current = false; };
  }, [token, from, to, lastSaleId]);
  const toMinutes=(value:string)=>{ const [clock,period]=value.split(" "); const [hour,minute]=clock.split(":").map(Number); return (hour%12+(period==="PM"?12:0))*60+minute; };
  const periodSales=useMemo(()=>{
    const [start,end]=periodBounds(date,dateFrom,dateTo);
    return [...sales, ...heldResponse.bills]
      .filter(s=>s.date>=start&&s.date<=end&&(!timeFrom||toMinutes(s.time)>=Number(timeFrom.slice(0,2))*60+Number(timeFrom.slice(3)))&&(!timeTo||toMinutes(s.time)<=Number(timeTo.slice(0,2))*60+Number(timeTo.slice(3))))
      .sort((left, right) => (right.occurredAt ?? "").localeCompare(left.occurredAt ?? ""));
  },[sales,heldResponse.bills,date,dateFrom,dateTo,timeFrom,timeTo]);
  const filtered = useMemo(() => {
    const requestedDocument = parseSaleInvoice(search);
    const invoice = requestedDocument && saleInvoice(requestedDocument);
    const query = search.trim().toLowerCase();
    return periodSales.filter(sale => (
      sale.invoice === invoice ||
      `${sale.invoice} ${sale.customer} ${sale.cashier}`.toLowerCase().includes(query) ||
      (language === "SI" && matchesSinglish(search, `${sale.customer} ${sale.cashier}`))
    ) && (cashier === "All Cashiers" || sale.cashier === cashier)
      && (method === "All Payment Methods" || sale.method === method)
      && (status === "All Sales" || sale.status === status));
  }, [periodSales, search, cashier, method, status, language]);
  const statusOptions = ["All Sales","Completed","Pending","Held","Returned","Voided"] as const;
  const statusCount = (v:string)=>periodSales.filter(row=>v==="All Sales"||row.status===v).length;
  const statusIcon = (v:string)=>v==="All Sales"?<ReceiptLong/>:v==="Completed"?<CheckCircle/>:v==="Pending"?<AccessTime/>:v==="Held"?<PauseCircleOutlined/>:v==="Returned"?<Replay/>:<Close/>;
  const statusClass = (v:string)=>v==="All Sales"?"all":v.toLowerCase();
  const pages=Math.max(1,Math.ceil(filtered.length/perPage));
  const rows=filtered.slice((Math.min(page,pages)-1)*perPage,Math.min(page,pages)*perPage);
  const active=rows.find(s=>s.invoice===selected)??rows[0]??null;
  useEffect(()=>{
    if(pageSize!=="auto")return;
    const wrap=tableWrapRef.current;
    if(!wrap)return;
    const measure=()=>{
      const header=wrap.querySelector("thead");
      const bodyRows=Array.from(wrap.querySelectorAll("tbody tr"));
      const rowHeight=bodyRows.length?Math.max(...bodyRows.map(row=>row.getBoundingClientRect().height)):49;
      const available=wrap.clientHeight-(header?.getBoundingClientRect().height??40)-2;
      const count=Math.max(1,Math.min(100,Math.floor(available/Math.max(1,rowHeight))));
      setAutoRows(previous=>previous===count?previous:count);
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(wrap);
    const header=wrap.querySelector("thead");
    if(header)observer.observe(header);
    wrap.querySelectorAll("tbody tr").forEach(row=>observer.observe(row));
    return ()=>observer.disconnect();
  },[pageSize,rows.length,filtered,language]);
  useEffect(()=>{setPage(previous=>Math.min(previous,pages))},[pages]);
  const canVoid = Boolean(active && !active.isExchange && !active.source?.salesReturn_saleId_list?.length && (active.status === "Completed" || active.status === "Pending"));
  const paymentLines = active?.source?.salePayment_saleId_list.flatMap(link => link.payment.paymentLine_paymentId_list) ?? [];
  const outstanding = Number(active?.source?.outstanding ?? 0);
  const refundTotal = active?.source?.salesReturn_saleId_list?.filter(entry => entry.document.documentType !== "SALE_CANCEL").reduce((sum, entry) => sum + Number(entry.total), 0) ?? 0;
  const reversedTotal = active?.source?.salesReturn_saleId_list?.filter(entry => entry.document.documentType === "SALE_CANCEL").reduce((sum, entry) => sum + Number(entry.total), 0) ?? 0;
  const changeGiven = active ? active.posted?.change ?? (active.method === "Cash" ? Math.max(0, active.received - total(active)) : 0) : 0;
  const canReturn = active && (active.status === "Completed" ||
    (active.status === "Pending" && active.items.some(item => item.qty > (item.returned ?? 0))) ||
    (active.id && active.status === "Returned" && active.items.some(item => item.qty > (item.returned ?? 0))));
  const completed = periodSales.filter(row => row.status === "Completed");
  const salesTotal = completed.reduce((sum, row) => sum + total(row), 0);
  const summaryMoney = (value: string | undefined, demo: number) =>
    token ? (value === undefined ? "—" : formatMoney(Number(value))) : formatMoney(demo);
  const summaryCount = (value: number | undefined, demo: number) =>
    token ? value?.toLocaleString() ?? "—" : demo.toLocaleString();
  const invoiceLookupBusy=useRef(false);
  const findScannedInvoice=async (barcode:string)=>{
    if(invoiceLookupBusy.current)return;
    invoiceLookupBusy.current=true;
    try{
    const invoice=barcode.trim().toUpperCase();
    const saleId = saleIdFromBarcode(invoice);
    const requestedDocument = parseSaleInvoice(invoice);
    const displayInvoice = requestedDocument ? saleInvoice(requestedDocument) : invoice;
    let match = sales.find(row => row.invoice.toUpperCase() === displayInvoice);
    if (token && saleId) {
      match = toSale(await retailRequest<PostedSale>(`/sales/${saleId}/receipt`, token));
    } else if (!match && token && requestedDocument) {
      const remoteSales = await retailRequest<PostedSale[]>(`/sales?search=${encodeURIComponent(requestedDocument.number)}`, token);
      const result = remoteSales.find(row => row.document.documentType === requestedDocument.documentType && row.document.number.replace(/^0+(?=\d)/, "") === requestedDocument.number);
      if (result) match = toSale(result);
    }
    if(!match) throw new Error(si?"බිල හමු නොවීය. බාර්කෝඩ් එක හෝ බිල් අංකය පරීක්ෂා කරන්න.":"Invoice not found. Check the barcode or invoice number.");
    setSearch("");
    setCashier("All Cashiers");
    setMethod("All Payment Methods");
    setStatus("All Sales");
    setDate("custom");
    setDateFrom(match.date);
    setDateTo(match.date);
    setTimeFrom("");
    setTimeTo("");
    const matchedSale = match;
    const index = sales.filter(row => row.date === matchedSale.date).findIndex(row => row.invoice === matchedSale.invoice);
    setPage(Math.max(1, Math.floor(index / perPage) + 1));
    setSales(previous => index >= 0
      ? previous.map(row => row.id === matchedSale.id && row.invoice === matchedSale.invoice ? matchedSale : row)
      : [matchedSale, ...previous]);
    setSelected(match.invoice);
    setScanOpen(false);
    if(!["Completed","Pending","Returned"].includes(match.status)||!match.items.some(item=>item.qty>(item.returned??0))) {
      setNotice(si?"මෙම බිලෙන් ආපසු භාර ගැනීමට භාණ්ඩ නැත.":"This invoice has no eligible items to return.");return;
    }
    onReturnRefund(match);
    }finally{invoiceLookupBusy.current=false;}
  };
  useEffect(()=>{
    const scan=(event:Event)=>{const code=(event as CustomEvent<string>).detail;void findScannedInvoice(code).catch(error=>setNotice(error instanceof Error?error.message:"Invoice not found."));};
    const open=()=>setScanOpen(true);
    window.addEventListener("pos:hardware-barcode",scan);window.addEventListener("pos:open-scanner",open);
    return()=>{window.removeEventListener("pos:hardware-barcode",scan);window.removeEventListener("pos:open-scanner",open)};
  });
  const notify=(action:string)=>setNotice(si?t(action)+": මෙම පහසුකම තවම ක්‍රියාත්මක කර නැත. දැනට පරීක්ෂණ දත්ත භාවිතා වේ.":action+" is not available here yet.");
  const changeStatus=(next:SaleStatus)=>{if(!active)return;setSales(prev=>prev.map(s=>s.invoice===active.invoice?{...s,status:next}:s));setNotice(si?active.invoice+" — "+t(next)+". සැබෑ ගනුදෙනු දත්ත වෙනස් වී නැත.":active.invoice+" marked "+next.toLowerCase()+" in this demo only. No backend records were changed.");};
  return <div className="sales-page">
    <div className="sales-workspace"><div className="sales-left">
      <div className="sales-stats">
        <div className="sales-stat green"><PointOfSale/><div><span>{t(date==="today"?"Today's Sales":"Period Sales")}</span><strong>{summaryMoney(currentSummary?.summary?.netSales, salesTotal)}</strong></div></div>
        <div className="sales-stat blue"><ReceiptLong/><div><span>{t("Total Transactions")}</span><strong>{summaryCount(currentSummary?.summary?.transactionCount, periodSales.length)}</strong></div></div>
        <div className="sales-stat purple"><Description/><div><span>{t("Average Bill Value")}</span><strong>{summaryMoney(currentSummary?.summary?.averageSaleValue, completed.length ? salesTotal / completed.length : 0)}</strong></div></div>
        <div className="sales-stat orange"><Replay/><div><span>{t("Returns / Refunds")}</span><strong>{summaryCount(currentSummary?.summary?.returnCount, periodSales.filter(row => row.status === "Returned").length)}</strong></div></div>
      </div>
      {currentSummary?.error && <p className="sales-empty" role="alert">{currentSummary.error}</p>}
      <section className="sales-panel sales-transactions" aria-label={t("Sales Transactions")}>
        <div className="sales-filters"><label className="sales-search"><Search/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder={t("Search by invoice no, customer or cashier...")} /></label><PosDropdown aria-label={t("Cashier")} value={cashier} onChange={e=>{setCashier(e.target.value);setPage(1)}}>{["All Cashiers",...new Set(sales.map(s=>s.cashier))].map(v=><option key={v} value={v}>{t(v)}</option>)}</PosDropdown><div className="sales-date-picker" ref={datePickerRef}><button type="button" className="sales-date-trigger" aria-expanded={dateMenuOpen} aria-haspopup="dialog" onClick={()=>dateMenuOpen?closeDatePicker():openDatePicker()}><CalendarMonth/><span>{t(date==="today"?"Today":date==="week"?"This Week":date==="month"?"This Month":"Custom Date")}{timeFrom||timeTo?(si?" · වේලාව අනුව":" · Time filter"):""}</span><KeyboardArrowDown/></button>{dateMenuOpen&&<div className="sales-date-menu" role="dialog" aria-label={t("Filter sales by date and time")}>
          <div className="sales-date-menu-title"><CalendarMonth/>{t("Date & Time Filter")}</div>
          <div className="sales-date-body">
            <div className="sales-date-presets">{[["today","Today"],["week","This Week"],["month","This Month"],["custom","Custom"]].map(([value,label])=><button type="button" key={value} aria-pressed={draftDate===value} className={draftDate===value?"selected":""} onClick={()=>{setDraftDate(value);setTimeEditor(null);if(value!=="custom"){const [start,end]=periodBounds(value,draftDateFrom,draftDateTo);setDraftDateFrom(start);setDraftDateTo(end);if(!draftTimeEnabled){setDate(value);setTimeFrom("");setTimeTo("");setPage(1);closeDatePicker()}}}}>{value==="custom"?(si?"වෙනත් දින":"Custom"):t(label)}</button>)}</div>
            {<>
              <div className="sales-time-fields sales-custom-dates"><label>{t("From date")}<input type="date" value={draftDateFrom} onChange={e=>{const day=e.target.value;setDraftDate("custom");setDraftDateFrom(day);setDraftDateTo(day);}}/></label><label>{t("To date")}<input type="date" min={draftDateFrom||undefined} value={draftDateTo} onChange={e=>{setDraftDate("custom");setDraftDateTo(e.target.value)}}/></label></div>
              {invalidDateRange&&<p className="sales-date-error" role="alert">{si?"වලංගු දින පරාසයක් තෝරන්න.":"Select a valid date range."}</p>}
            </>}
            <label className="sales-time-toggle"><input type="checkbox" checked={draftTimeEnabled} onChange={e=>{setDraftTimeEnabled(e.target.checked);setTimeEditor(null)}}/><AccessTime/><span>{si?"වේලාව අනුව තෝරන්න":"Filter by time"}</span></label>
            {draftTimeEnabled&&<><div className="sales-time-fields sales-time-editors"><BoundedTimePicker language={language} label={t("From")} value={draftTimeFrom} onChange={setDraftTimeFrom} expanded={timeEditor==="from"} onExpandedChange={v=>setTimeEditor(v?"from":null)} singleEditor/><BoundedTimePicker language={language} label={t("To")} value={draftTimeTo} onChange={setDraftTimeTo} expanded={timeEditor==="to"} onExpandedChange={v=>setTimeEditor(v?"to":null)} singleEditor/></div>
            {invalidTimeRange&&<p className="sales-date-error" role="alert">{si?"අවසාන වේලාව ආරම්භක වේලාවට පෙර විය නොහැක.":"End time must not precede start time."}</p>}</>}
          </div>
          <div className="sales-date-menu-actions"><button type="button" onClick={()=>{setDraftTimeFrom("");setDraftTimeTo("");setDraftTimeEnabled(false);setTimeEditor(null);setDraftDateFrom(daysAgo(0));setDraftDateTo(daysAgo(0));setDraftDate("today");setDate("today");setTimeFrom("");setTimeTo("");setPage(1)}}>{t("Reset")}</button><button type="button" disabled={invalidDraftDate} onClick={applyDatePicker}>{t("Apply")}</button></div>
        </div>}</div><button type="button" className="sales-scan-invoice" aria-label={t("Scan Invoice")} title={t("Scan Invoice")} onClick={()=>setScanOpen(true)}><QrCodeScanner/><span>{si?"ස්කෑන්":"Scan"}</span></button><button className="sales-new" onClick={onNewSale} aria-keyshortcuts="F2"><PointOfSale/><span>{t("New Sale (F2)").replace(/\s*\(F2\)$/, "")}</span><kbd>F2</kbd></button></div>
        <div className="sales-filter-actions">
          <button type="button" className={"sales-payment-trigger sales-status-trigger filter-"+statusClass(status)+(status!=="All Sales"?" selected":"")} aria-haspopup="menu" aria-expanded={Boolean(statusAnchor)} aria-controls={statusAnchor?"sales-status-menu":undefined} onClick={e=>setStatusAnchor(e.currentTarget)}>{statusIcon(status)}<span>{t(status)} ({statusCount(status)})</span><KeyboardArrowDown/></button>
          <Menu id="sales-status-menu" anchorEl={statusAnchor} open={Boolean(statusAnchor)} onClose={()=>setStatusAnchor(null)} anchorOrigin={{vertical:"bottom",horizontal:"left"}} transformOrigin={{vertical:"top",horizontal:"left"}} slotProps={{paper:{sx:{mt:.5,borderRadius:2,minWidth:215,maxHeight:"min(420px,70vh)",boxShadow:"0 8px 24px rgba(15,35,50,.16)"}},list:{dense:true}}}>
            {statusOptions.map(v=><MenuItem key={v} selected={status===v} className={"sales-status-option filter-"+statusClass(v)} onClick={()=>{setStatus(v);setPage(1);setStatusAnchor(null)}}>{statusIcon(v)}<span className="sales-status-option-label">{t(v)}</span><span className="sales-status-option-count">{statusCount(v)}</span>{status===v?<CheckCircle className="sales-status-option-check"/>:<span className="sales-status-option-check"/>}</MenuItem>)}
          </Menu>
          <button type="button" className={"sales-payment-trigger"+(method!=="All Payment Methods"?" selected":"")} aria-haspopup="menu" aria-expanded={Boolean(paymentAnchor)} aria-controls={paymentAnchor?"sales-payment-menu":undefined} onClick={e=>setPaymentAnchor(e.currentTarget)}><FilterList/>{t(method==="All Payment Methods"?"All Payments":method)}<KeyboardArrowDown/></button>
          <Menu id="sales-payment-menu" anchorEl={paymentAnchor} open={Boolean(paymentAnchor)} onClose={()=>setPaymentAnchor(null)} anchorOrigin={{vertical:"bottom",horizontal:"right"}} transformOrigin={{vertical:"top",horizontal:"right"}} slotProps={{paper:{sx:{mt:.5,borderRadius:2,minWidth:215,maxHeight:"min(420px,70vh)",boxShadow:"0 8px 24px rgba(15,35,50,.16)"}},list:{dense:true}}}>
            {([["All Payment Methods",<FilterList/>],["Cash",<Payments/>],["Card",<CreditCard/>],["QR Payment",<QrCode2/>],["Online Transfer",<AccountBalance/>],["Credit",<AccountBalanceWallet/>],["Mixed Payment",<SwapHoriz/>],["Exchange",<SwapHoriz/>],["Gift Voucher",<CardGiftcard/>]] as const).map(([name,icon])=><MenuItem key={name} selected={method===name} onClick={()=>{setMethod(name);setPage(1);setPaymentAnchor(null)}} sx={{gap:1.2,fontSize:13,fontWeight:method===name?750:500,py:1,"&.Mui-selected":{backgroundColor:"#e0f8e7",color:"#086b2a"},"&.Mui-focusVisible":{outline:"none"}}}>{icon}<span style={{flex:1}}>{t(name==="All Payment Methods"?"All Payments":name)}</span>{method===name&&<CheckCircle sx={{fontSize:16,color:"#13853a"}}/>}</MenuItem>)}
          </Menu>
        </div>
        <div className="sales-table-wrap" ref={tableWrapRef}><table className="sales-table"><thead><tr><th>{t("Invoice No.")}</th><th>{t("Date & Time")}</th><th>{t("Customer")}</th><th>{t("Items")}</th><th>{t("Total Amount")}</th><th>{t("Payment")}</th><th>{t("Status")}</th></tr></thead><tbody>{rows.map(s=><tr key={s.invoice} className={active?.invoice===s.invoice?"selected":""} onClick={()=>setSelected(s.invoice)}><td><button className="sales-invoice" onClick={()=>setSelected(s.invoice)}>{s.invoice}</button></td><td>{new Date(s.date+"T00:00:00").toLocaleDateString(si?"si-LK":"en-LK",{month:"short",day:"numeric",year:"numeric"})} {formatTime(s.time)}</td><td>{t(s.customer)}</td><td>{s.items.reduce((sum,item)=>sum+item.qty,0)}</td><td><strong>{formatMoney(total(s))}</strong></td><td><span className={"sales-pill method-"+s.method.toLowerCase().replace(/ /g,"-")}>{s.method==="Unpaid"?<ReceiptLong/>:s.method==="Cash"?<Payments/>:s.method==="Card"?<CreditCard/>:s.method==="QR Payment"?<QrCode2/>:s.method==="Online Transfer"?<AccountBalance/>:s.method==="Credit"?<AccountBalanceWallet/>:(s.method==="Mixed Payment"||s.method==="Exchange")?<SwapHoriz/>:<CardGiftcard/>}{t(s.method)}</span></td><td><span className={"sales-status status-"+s.status.toLowerCase()}>{s.status==="Completed"?<CheckCircle/>:s.status==="Pending"?<AccessTime/>:s.status==="Returned"?<Replay/>:s.status==="Held"?<PauseCircleOutlined/>:s.status==="Voided"?<Close/>:null}{t(s.status)}</span></td></tr>)}</tbody></table>{status === "Held" && heldResponse.error ? <p className="sales-empty" role="alert">{heldResponse.error}</p> : loadState.error ? <p className="sales-empty" role="alert">{loadState.error}</p> : loadState.pending ? <p className="sales-empty" role="status">{si?"විකිණීම් පූරණය වෙමින් පවතී…":"Loading sales…"}</p> : rows.length===0&&<p className="sales-empty">{t("No matching sales found.")}</p>}</div>
        <div className="sales-pagination"><span>{si?"පෙන්වයි":"Showing"} {rows.length?((Math.min(page,pages)-1)*perPage+1):0}–{Math.min(Math.min(page,pages)*perPage,filtered.length)} {si?" / ":" of "}{filtered.length} {si?"විකුණුම්":"sales"}</span><div><button disabled={page<=1} onClick={()=>setPage(v=>v-1)}>‹</button><strong>{Math.min(page,pages)} / {pages}</strong><button disabled={page>=pages} onClick={()=>setPage(v=>v+1)}>›</button></div><label>{t("Rows per page:")} <PosDropdown value={pageSize} onChange={e=>{setPageSize(e.target.value);setPage(1)}}><option value="auto">{si?"ස්වයංක්‍රීය":"Auto"}</option><option value="8">8</option><option value="10">10</option><option value="20">20</option></PosDropdown></label></div>
      </section>
    </div>
    <aside className="sales-right"><section className="sales-panel sales-details"><div className="sales-details-title"><h2><Description/> {t("Sale Details")}</h2>{active&&<span className={"sales-status status-"+active.status.toLowerCase()}>{active.status==="Completed"?<CheckCircle/>:active.status==="Pending"?<AccessTime/>:active.status==="Returned"?<Replay/>:active.status==="Held"?<PauseCircleOutlined/>:active.status==="Voided"?<Close/>:null}{t(active.status)}</span>}</div>{active?<><div className="sales-customer-bar"><PersonOutlined/><span>{t(active.customer)}</span><strong>{active.invoice}</strong></div><div className="sales-meta"><span>{t("Date & Time")}</span><strong>{new Date(active.date+"T00:00:00").toLocaleDateString(si?"si-LK":"en-LK",{month:"short",day:"numeric",year:"numeric"})} {formatTime(active.time)}</strong><span>{t("Cashier")}</span><strong>{t(active.cashier)}</strong><span>{t("Payment")}</span><strong>{t(active.method)}</strong></div><div className="sales-detail-table"><table><thead><tr><th>#</th><th>{t("Item")}</th><th>{t("Price")}</th><th>{t("Qty")}</th><th>{t("Total")}</th></tr></thead><tbody>{active.items.map((item,i)=><tr key={i}><td>{i+1}</td><td>{t(item.name)}</td><td>{formatMoney(item.price)}</td><td>{item.qty}</td><td>{formatMoney(item.total??item.qty*item.price)}</td></tr>)}</tbody></table></div><div className="sales-totals"><div><span>{t("Subtotal")}</span><strong>{formatMoney(subtotal(active))}</strong></div><div><span>{t("Discount")}</span><strong>{formatMoney(active.posted?.discount??(active.heldBillId ? Math.max(0, subtotal(active)-total(active)) : 0))}</strong></div><div><span>{active.posted?(si?"බදු":"Tax"):active.heldBillId?(si?"ගෙවීමේදී බදු ගණනය වේ":"Tax at checkout"):t("Tax (demo 15%)")}</span><strong>{formatMoney(active.posted?.tax??(active.heldBillId ? 0 : total(active)-subtotal(active)))}</strong></div><div className="sales-grand"><strong>{t("Total Amount")}</strong><strong>{formatMoney(total(active))}</strong></div>{active.method === "Mixed Payment" && paymentLines.length > 0 && <div className="sales-payment-breakdown">{paymentLines.map((line,i)=><div key={i}><span>{line.method === "CASH" ? <Payments/> : line.method === "CARD" ? <CreditCard/> : <AccountBalance/>}{t(line.method === "CASH" ? "Cash" : line.method === "CARD" ? "Card" : line.method === "MOBILE" ? "QR Payment" : line.method === "BANK_TRANSFER" ? "Online Transfer" : line.method)}</span><strong>{formatMoney(Number(line.amount))}</strong></div>)}</div>}
        {active.status !== "Held" && <div><span>{t("Amount Received")}</span><strong>{formatMoney(active.received)}</strong></div>}
        {changeGiven > 0 && <div className="sales-settlement change"><span>{t("Change Given")}</span><strong>{formatMoney(changeGiven)}</strong></div>}
        {(active.status === "Held" || outstanding > 0) && <div className="sales-settlement due"><span>{si?"ගෙවීමට ඇති මුදල":"Outstanding Amount"}</span><strong>{formatMoney(active.status === "Held" ? total(active) : outstanding)}</strong></div>}
        {refundTotal > 0 && <div className="sales-settlement reversal"><span>{si?"ආපසු ගෙවූ මුදල":"Returned value"}</span><strong>{formatMoney(refundTotal)}</strong></div>}
        {reversedTotal > 0 && <div className="sales-settlement reversal"><span>{si?"අවලංගු කළ මුදල":"Reversed Amount"}</span><strong>{formatMoney(reversedTotal)}</strong></div>}</div></>:<p>{t("Select a transaction.")}</p>}</section>
      {active && <div className="sales-actions sales-actions-refined">{active.heldBillId ? <button className="sales-resume-action" onClick={() => active.heldBillId && onRecallHeld?.(active.heldBillId)}><Replay/> {si ? "බිල නැවත අරඹන්න" : "Resume bill"}</button> : <>
        <div className="sales-receipt-split"><button className="sales-receipt-main" disabled={Boolean(token) && !active.source} onClick={()=>{if(active.source && onShowReceipt)onShowReceipt(active.source);else notify("Print")}}><LocalPrintshop/> {si ? "බිල්පත" : "Receipt"}</button>
        <button className="sales-receipt-menu-trigger" type="button" aria-label={si ? "බිල්පත් විකල්ප" : "Receipt options"} aria-haspopup="menu" aria-expanded={Boolean(receiptAnchor)} onClick={e=>setReceiptAnchor(e.currentTarget)}><KeyboardArrowDown/></button></div>
        <Menu anchorEl={receiptAnchor} open={Boolean(receiptAnchor)} onClose={()=>setReceiptAnchor(null)} anchorOrigin={{vertical:"top",horizontal:"right"}} transformOrigin={{vertical:"bottom",horizontal:"right"}}>
          <MenuItem onClick={()=>{setReceiptAnchor(null);notify("PDF export")}}><Description sx={{mr:1,fontSize:18}}/>{si ? "PDF බාගන්න" : "Download PDF"}</MenuItem>
          <MenuItem onClick={()=>{setReceiptAnchor(null);notify("Email receipt")}}><Email sx={{mr:1,fontSize:18}}/>{si ? "බිල්පත ඊමේල් කරන්න" : "Email Receipt"}</MenuItem>
        </Menu>
        {canReturn && <button className="sales-return-action" onClick={()=>{if(active)onReturnRefund(active)}} disabled={!canReturn}><Replay/> {t("Return / Refund")}</button>}{canVoid && <button className="danger" onClick={()=>{if(active?.isExchange) setNotice(si ? "මාරු බිල වෙනම අවලංගු කළ නොහැක. භාණ්ඩ ආපසු භාර ගැනීමට Return / Refund භාවිත කරන්න." : "An exchange bill cannot be voided on its own. Use Return / Refund if the replacement items are coming back."); else if(active?.id)onReturnRefund(active,true);else changeStatus("Voided")}} disabled={!canVoid}><Close/> {t("Void Sale")}</button>}
      </>}</div>}
    </aside></div>
    <BarcodeScannerDialog open={scanOpen} onClose={()=>setScanOpen(false)} title={t("Scan Invoice")} language={language}
      label={t("Invoice number")} placeholder={t("Scan or enter invoice number")} submitLabel={t("Find Invoice")} onScan={findScannedInvoice} maxLength={100}/>
    {notice&&<div className="sales-notice" role="status"><span>{notice}</span><button onClick={()=>setNotice("")} aria-label={t("Dismiss")}><Close/></button></div>}
  </div>;
}
