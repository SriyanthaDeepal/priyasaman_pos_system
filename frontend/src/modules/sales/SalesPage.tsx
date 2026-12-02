import PosDropdown from "../../components/common/PosDropdown";
import { matchesSinglish } from "../pos/singlishSearch";
import { Dialog, DialogContent, DialogTitle, IconButton, Menu, MenuItem } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart, CalendarMonth, AccessTime, KeyboardArrowDown, CheckCircle, Close, Description, Email, LocalPrintshop, PersonOutlined, PointOfSale, ReceiptLong, Replay, Search, Payments, CreditCard, AccountBalance, QrCode2, AccountBalanceWallet, SwapHoriz, CardGiftcard, FilterList, QrCodeScanner } from "@mui/icons-material";
import "./SalesPage.css";
import BoundedTimePicker from "./BoundedTimePicker";
import BarcodeScanner from "../../components/common/BarcodeScanner/BarcodeScanner";

type SaleStatus = "Completed" | "Returned" | "Voided" | "Held";
type Method = "Cash" | "Card" | "Online Transfer" | "QR Payment" | "Credit" | "Mixed Payment" | "Gift Voucher";
type Sale = { date: string; invoice: string; time: string; customer: string; cashier: string; items: { name: string; qty: number; price: number }[]; method: Method; status: SaleStatus; received: number; };
const localDate=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const daysAgo=(days:number)=>{const d=new Date();d.setDate(d.getDate()-days);return localDate(d)};
const periodBounds=(period:string,from:string,to:string)=>{
  const now=new Date(),today=localDate(now);
  if(period==="custom")return [from,to];
  if(period==="week"){now.setDate(now.getDate()-((now.getDay()+6)%7));return [localDate(now),today]}
  if(period==="month"){now.setDate(1);return [localDate(now),today]}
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
const subtotal=(sale:Sale)=>sale.items.reduce((sum,item)=>sum+item.qty*item.price,0);
const total=(sale:Sale)=>Math.round(subtotal(sale)*1.15*100)/100;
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
  "Mixed Payment": "ක්‍රම කිහිපයකින් ගෙවීම",
  "Gift Voucher": "තෑගි වවුචරය",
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
export default function SalesPage({onNewSale,onReturnRefund,initialScanOpen=false,returnedInvoices=[],language="EN"}:{language?:"EN"|"SI";onNewSale:()=>void;initialScanOpen?:boolean;returnedInvoices?:string[];onReturnRefund:(sale: { invoice:string;customer:string;cashier:string;method:string;time:string;items:{name:string;qty:number;price:number}[];status:string })=>void}){
  const si=language==="SI";
  const t=(v:string)=>si?(translations[v]??v):v;
  const formatMoney=(n:number)=>si?money(n).replace("Rs.","රු."):money(n);
  const formatTime=(v:string)=>si?v.replace("AM","පෙ.ව.").replace("PM","ප.ව."):v;
  const [search,setSearch]=useState("");
  const [cashier,setCashier]=useState("All Cashiers");
  const [method,setMethod]=useState("All Payment Methods");
  const [paymentAnchor,setPaymentAnchor]=useState<HTMLElement|null>(null);
  const [status,setStatus]=useState("All Sales");
  const [date,setDate]=useState("today");
  const [dateMenuOpen,setDateMenuOpen]=useState(false);
  const datePickerRef=useRef<HTMLDivElement>(null);
  const [draftDate,setDraftDate]=useState("today");
  const [draftDateFrom,setDraftDateFrom]=useState(daysAgo(0));
  const [draftDateTo,setDraftDateTo]=useState(daysAgo(0));
  const [draftTimeFrom,setDraftTimeFrom]=useState("");
  const [draftTimeTo,setDraftTimeTo]=useState("");
  const [dateFrom,setDateFrom]=useState(daysAgo(0));
  const [dateTo,setDateTo]=useState(daysAgo(0));
  const [timeFrom,setTimeFrom]=useState("");
  const [timeTo,setTimeTo]=useState("");
  const openDatePicker=()=>{setDraftDate(date);setDraftDateFrom(dateFrom);setDraftDateTo(dateTo);setDraftTimeFrom(timeFrom);setDraftTimeTo(timeTo);setDateMenuOpen(true)};
  const closeDatePicker=()=>setDateMenuOpen(false);
  const invalidDraftDate=(draftDate==="custom"&&(!draftDateFrom||!draftDateTo||draftDateTo<draftDateFrom))||(Boolean(draftTimeFrom&&draftTimeTo&&draftTimeTo<draftTimeFrom));
  const applyDatePicker=()=>{if(invalidDraftDate)return;setDate(draftDate);setDateFrom(draftDateFrom);setDateTo(draftDateTo);setTimeFrom(draftTimeFrom);setTimeTo(draftTimeTo);setPage(1);closeDatePicker()};
  useEffect(()=>{if(!dateMenuOpen)return;const outside=(event:PointerEvent)=>{if(!datePickerRef.current?.contains(event.target as Node))closeDatePicker()};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")closeDatePicker()};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape)}},[dateMenuOpen]);
  const [page,setPage]=useState(1);
  const [perPage,setPerPage]=useState(8);
  const [selected,setSelected]=useState("INV-009842");
  const [notice,setNotice]=useState("");
  const [scanOpen,setScanOpen]=useState(initialScanOpen);
  const [sales,setSales]=useState(()=>demoSales.map(s=>returnedInvoices.includes(s.invoice)?{...s,status:"Returned" as SaleStatus}:s));
  const toMinutes=(value:string)=>{ const [clock,period]=value.split(" "); const [hour,minute]=clock.split(":").map(Number); return (hour%12+(period==="PM"?12:0))*60+minute; };
  const periodSales=useMemo(()=>{
    const [start,end]=periodBounds(date,dateFrom,dateTo);
    return sales.filter(s=>s.date>=start&&s.date<=end&&(!timeFrom||toMinutes(s.time)>=Number(timeFrom.slice(0,2))*60+Number(timeFrom.slice(3)))&&(!timeTo||toMinutes(s.time)<=Number(timeTo.slice(0,2))*60+Number(timeTo.slice(3))));
  },[sales,date,dateFrom,dateTo,timeFrom,timeTo]);
  const filtered=useMemo(()=>periodSales.filter(s=>true&&((s.invoice+" "+s.customer+" "+s.cashier).toLowerCase().includes(search.toLowerCase())||(language==="SI"&&matchesSinglish(search,s.customer+" "+s.cashier)))&&(cashier==="All Cashiers"||s.cashier===cashier)&&(method==="All Payment Methods"||s.method===method)&&(status==="All Sales"||s.status===status)),[periodSales,search,cashier,method,status,language]);
  const pages=Math.max(1,Math.ceil(filtered.length/perPage));
  const rows=filtered.slice((Math.min(page,pages)-1)*perPage,Math.min(page,pages)*perPage);
  const active=filtered.find(s=>s.invoice===selected)??rows[0]??null;
  const completed=periodSales.filter(s=>s.status==="Completed");
  const salesTotal=completed.reduce((sum,s)=>sum+total(s),0);
  const findScannedInvoice=(barcode:string)=>{
    const invoice=barcode.trim().toUpperCase();
    const match=sales.find(s=>s.invoice.toUpperCase()===invoice);
    if(!match) throw new Error(si?"බිල හමු නොවීය. බාර්කෝඩ් එක හෝ බිල් අංකය පරීක්ෂා කරන්න.":"Invoice not found in the available demonstration sales. Check the barcode or invoice number.");
    setSearch("");
    setCashier("All Cashiers");
    setMethod("All Payment Methods");
    setStatus("All Sales");
    setDate("custom");
    setDateFrom(match.date);
    setDateTo(match.date);
    setTimeFrom("");
    setTimeTo("");
    setPage(Math.floor(sales.filter(s=>s.date===match.date).findIndex(s=>s.invoice===match.invoice)/perPage)+1);
    setSelected(match.invoice);
    setScanOpen(false);
    setNotice(si?match.invoice+" බිල තෝරා ඇත. ආපසු භාර ගැනීමට පෙර බිල් විස්තර පරීක්ෂා කරන්න.":match.invoice+" selected. Review Sale Details before starting a return or refund.");
  };
  const notify=(action:string)=>setNotice(si?t(action)+": මෙම පහසුකම තවම ක්‍රියාත්මක කර නැත. දැනට පරීක්ෂණ දත්ත භාවිතා වේ.":action+" is not connected to the backend yet. This page currently uses demonstration data.");
  const changeStatus=(next:SaleStatus)=>{if(!active)return;setSales(prev=>prev.map(s=>s.invoice===active.invoice?{...s,status:next}:s));setNotice(si?active.invoice+" — "+t(next)+". සැබෑ ගනුදෙනු දත්ත වෙනස් වී නැත.":active.invoice+" marked "+next.toLowerCase()+" in this demo only. No backend records were changed.");};
  return <div className="sales-page">
    <div className="sales-heading"><div><h1><BarChart/> {t("Sales Management")}</h1><p>{t("View, search and manage sales transactions.")}</p></div><div className="sales-heading-actions"><div className="sales-date-picker" ref={datePickerRef}><button type="button" className="sales-date-trigger" aria-expanded={dateMenuOpen} aria-haspopup="dialog" onClick={()=>dateMenuOpen?closeDatePicker():openDatePicker()}><CalendarMonth/><span>{t(date==="today"?"Today":date==="week"?"This Week":date==="month"?"This Month":"Custom Date")}{timeFrom||timeTo?(si?" · වේලාව අනුව":" · Time filter"):""}</span><KeyboardArrowDown/></button>{dateMenuOpen&&<div className="sales-date-menu" role="dialog" aria-label={t("Filter sales by date and time")}><div className="sales-date-menu-title">{t("Date & Time Filter")}</div><div className="sales-date-presets">{[["today","Today"],["week","This Week"],["month","This Month"],["custom","Custom"]].map(([value,label])=><button type="button" key={value} className={draftDate===value?"selected":""} onClick={()=>{setDraftDate(value);if(value!=="custom"){setDate(value);setTimeFrom("");setTimeTo("");setPage(1);closeDatePicker()}}}>{t(label)}</button>)}</div><div className="sales-time-title"><CalendarMonth/> {t("Specific date or date range")}</div><div className="sales-time-fields"><label>{t("From date")}<input type="date" value={draftDateFrom} onChange={e=>{setDraftDateFrom(e.target.value);setDraftDate("custom");}}/></label><label>{t("To date")}<input type="date" min={draftDateFrom||undefined} value={draftDateTo} onChange={e=>{setDraftDateTo(e.target.value);setDraftDate("custom");}}/></label></div><div className="sales-time-title"><AccessTime/> {t("Specific time range (optional)")}</div><div className="sales-time-fields"><BoundedTimePicker language={language} label={t("From")} value={draftTimeFrom} onChange={v=>{setDraftTimeFrom(v);}}/><BoundedTimePicker language={language} label={t("To")} value={draftTimeTo} onChange={v=>{setDraftTimeTo(v);}}/></div>{(draftDate==="custom" && draftDateFrom && draftDateTo && draftDateTo<draftDateFrom)||(draftTimeFrom && draftTimeTo && draftTimeTo<draftTimeFrom)?<p className="sales-date-error" role="alert">{t("End date/time must not be earlier than start date/time.")}</p>:null}<div className="sales-date-menu-actions"><button type="button" onClick={()=>{setDraftTimeFrom("");setDraftTimeTo("");setDraftDateFrom(daysAgo(0));setDraftDateTo(daysAgo(0));setDraftDate("today");setDate("today");setTimeFrom("");setTimeTo("");setPage(1);closeDatePicker()}}>{t("Reset")}</button><button type="button" disabled={invalidDraftDate} onClick={applyDatePicker}>{t("Apply")}</button></div></div>}</div><button className="sales-new" onClick={onNewSale}><PointOfSale/> {t("New Sale (F2)")}</button></div></div>
    <div className="sales-workspace"><div className="sales-left">
      <div className="sales-stats">
        <div className="sales-stat green"><PointOfSale/><div><span>{t(date==="today"?"Today's Sales":"Period Sales")}</span><strong>{formatMoney(salesTotal)}</strong><small>{t("Demo sales total")}</small></div></div>
        <div className="sales-stat blue"><ReceiptLong/><div><span>{t("Total Transactions")}</span><strong>{periodSales.length}</strong><small>{t("Sample transactions")}</small></div></div>
        <div className="sales-stat purple"><Description/><div><span>{t("Average Bill Value")}</span><strong>{formatMoney(completed.length?salesTotal/completed.length:0)}</strong><small>{t("Completed sales")}</small></div></div>
        <div className="sales-stat orange"><Replay/><div><span>{t("Returns / Refunds")}</span><strong>{periodSales.filter(s=>s.status==="Returned").length}</strong><small>{t("Demo returns")}</small></div></div>
      </div>
      <section className="sales-panel sales-transactions"><h2><ReceiptLong/> {t("Sales Transactions")} ({filtered.length})</h2>
        <div className="sales-filters"><label className="sales-search"><Search/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder={t("Search by invoice no, customer or cashier...")} /></label><PosDropdown aria-label={t("Cashier")} value={cashier} onChange={e=>{setCashier(e.target.value);setPage(1)}}>{["All Cashiers","Admin User","Cashier 01","Cashier 02"].map(v=><option key={v} value={v}>{t(v)}</option>)}</PosDropdown><button type="button" className="sales-scan-invoice" onClick={()=>setScanOpen(true)}><QrCodeScanner/> {t("Scan Invoice")}</button></div>
        <div className="sales-filter-actions">
          <div className="sales-tabs">{["All Sales","Completed","Held","Returned","Voided"].map(v=><button key={v} className={status===v?"active":""} onClick={()=>{setStatus(v);setPage(1)}}>{t(v)}</button>)}</div>
          <button type="button" className={"sales-payment-trigger"+(method!=="All Payment Methods"?" selected":"")} aria-haspopup="menu" aria-expanded={Boolean(paymentAnchor)} aria-controls={paymentAnchor?"sales-payment-menu":undefined} onClick={e=>setPaymentAnchor(e.currentTarget)}><FilterList/>{t(method==="All Payment Methods"?"All Payments":method)}<KeyboardArrowDown/></button>
          <Menu id="sales-payment-menu" anchorEl={paymentAnchor} open={Boolean(paymentAnchor)} onClose={()=>setPaymentAnchor(null)} anchorOrigin={{vertical:"bottom",horizontal:"right"}} transformOrigin={{vertical:"top",horizontal:"right"}} slotProps={{paper:{sx:{mt:.5,borderRadius:2,minWidth:215,maxHeight:"min(420px,70vh)",boxShadow:"0 8px 24px rgba(15,35,50,.16)"}},list:{dense:true}}}>
            {([["All Payment Methods",<FilterList/>],["Cash",<Payments/>],["Card",<CreditCard/>],["QR Payment",<QrCode2/>],["Online Transfer",<AccountBalance/>],["Credit",<AccountBalanceWallet/>],["Mixed Payment",<SwapHoriz/>],["Gift Voucher",<CardGiftcard/>]] as const).map(([name,icon])=><MenuItem key={name} selected={method===name} onClick={()=>{setMethod(name);setPage(1);setPaymentAnchor(null)}} sx={{gap:1.2,fontSize:13,fontWeight:method===name?750:500,py:1,"&.Mui-selected":{backgroundColor:"#e0f8e7",color:"#086b2a"},"&.Mui-focusVisible":{outline:"none"}}}>{icon}<span style={{flex:1}}>{t(name==="All Payment Methods"?"All Payments":name)}</span>{method===name&&<CheckCircle sx={{fontSize:16,color:"#13853a"}}/>}</MenuItem>)}
          </Menu>
        </div>
        <div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>{t("Invoice No.")}</th><th>{t("Date & Time")}</th><th>{t("Customer")}</th><th>{t("Items")}</th><th>{t("Total Amount")}</th><th>{t("Payment")}</th><th>{t("Status")}</th></tr></thead><tbody>{rows.map(s=><tr key={s.invoice} className={active?.invoice===s.invoice?"selected":""} onClick={()=>setSelected(s.invoice)}><td><button className="sales-invoice" onClick={()=>setSelected(s.invoice)}>{s.invoice}</button></td><td>{new Date(s.date+"T00:00:00").toLocaleDateString(si?"si-LK":"en-LK",{month:"short",day:"numeric",year:"numeric"})} {formatTime(s.time)}</td><td><PersonOutlined/> {t(s.customer)}</td><td>{s.items.reduce((sum,item)=>sum+item.qty,0)}</td><td><strong>{formatMoney(total(s))}</strong></td><td><span className={"sales-pill method-"+s.method.toLowerCase().replace(/ /g,"-")}>{s.method==="Cash"?<Payments/>:s.method==="Card"?<CreditCard/>:s.method==="QR Payment"?<QrCode2/>:s.method==="Online Transfer"?<AccountBalance/>:s.method==="Credit"?<AccountBalanceWallet/>:s.method==="Mixed Payment"?<SwapHoriz/>:<CardGiftcard/>}{t(s.method)}</span></td><td><span className={"sales-status status-"+s.status.toLowerCase()}>{s.status==="Completed"?<CheckCircle/>:s.status==="Returned"?<Replay/>:null}{t(s.status)}</span></td></tr>)}</tbody></table>{rows.length===0&&<p className="sales-empty">{t("No matching sales found.")}</p>}</div>
        <div className="sales-pagination"><span>{si?"පෙන්වයි":"Showing"} {rows.length?((Math.min(page,pages)-1)*perPage+1):0}–{Math.min(Math.min(page,pages)*perPage,filtered.length)} {si?" / ":" of "}{filtered.length} {si?"විකුණුම්":"sales"}</span><div><button disabled={page<=1} onClick={()=>setPage(v=>v-1)}>‹</button><strong>{Math.min(page,pages)} / {pages}</strong><button disabled={page>=pages} onClick={()=>setPage(v=>v+1)}>›</button></div><label>{t("Rows per page:")} <PosDropdown value={perPage} onChange={e=>{setPerPage(Number(e.target.value));setPage(1)}}><option>8</option><option>10</option><option>20</option></PosDropdown></label></div>
      </section>
    </div>
    <aside className="sales-right"><section className="sales-panel sales-details"><div className="sales-details-title"><h2><Description/> {t("Sale Details")}</h2>{active&&<span className={"sales-status status-"+active.status.toLowerCase()}>{t(active.status)}</span>}</div>{active?<><div className="sales-meta"><span>{t("Invoice No.")}</span><strong>{active.invoice}</strong><span>{t("Date & Time")}</span><strong>{new Date(active.date+"T00:00:00").toLocaleDateString(si?"si-LK":"en-LK",{month:"short",day:"numeric",year:"numeric"})} {formatTime(active.time)}</strong><span>{t("Cashier")}</span><strong>{t(active.cashier)}</strong><span>{t("Customer")}</span><strong>{t(active.customer)}</strong><span>{t("Payment")}</span><strong>{t(active.method)}</strong></div><div className="sales-detail-table"><table><thead><tr><th>#</th><th>{t("Item")}</th><th>{t("Qty")}</th><th>{t("Price")}</th><th>{t("Total")}</th></tr></thead><tbody>{active.items.map((item,i)=><tr key={i}><td>{i+1}</td><td>{t(item.name)}</td><td>{item.qty}</td><td>{formatMoney(item.price)}</td><td>{formatMoney(item.qty*item.price)}</td></tr>)}</tbody></table></div><div className="sales-totals"><div><span>{t("Subtotal")}</span><strong>{formatMoney(subtotal(active))}</strong></div><div><span>{t("Discount")}</span><strong>{formatMoney(0)}</strong></div><div><span>{t("Tax (demo 15%)")}</span><strong>{formatMoney(total(active)-subtotal(active))}</strong></div><div className="sales-grand"><strong>{t("Total Amount")}</strong><strong>{formatMoney(total(active))}</strong></div><div><span>{t("Amount Received")}</span><strong>{formatMoney(active.received)}</strong></div><div><span>{t("Change Given")}</span><strong>{formatMoney(active.method==="Cash"?Math.max(0,active.received-total(active)):0)}</strong></div></div></>:<p>{t("Select a transaction.")}</p>}</section>
      <div className="sales-actions"><button onClick={()=>notify("Print")}><LocalPrintshop/> {t("Print (F2)")}</button><button onClick={()=>notify("PDF export")}><Description/> PDF</button><button onClick={()=>notify("Email receipt")}><Email/> {t("Email")}</button><button onClick={()=>{if(active)onReturnRefund(active)}} disabled={!active||active.status!=="Completed"}><Replay/> {t("Return / Refund")}</button><button onClick={()=>notify("Duplicate sale")}><Description/> {t("Duplicate Sale")}</button><button className="danger" onClick={()=>changeStatus("Voided")} disabled={!active||active.status!=="Completed"}><Close/> {t("Void Sale")}</button></div>
    </aside></div>
    <Dialog open={scanOpen} onClose={()=>setScanOpen(false)} fullWidth maxWidth="sm" aria-labelledby="sales-scan-dialog-title" slotProps={{paper:{sx:{borderRadius:2.5}}}}>
      <DialogTitle id="sales-scan-dialog-title" sx={{display:"flex",alignItems:"center",justifyContent:"space-between",fontWeight:750,gap:1.5,pb:2}}><span style={{display:"flex",alignItems:"center",gap:10}}><QrCodeScanner color="primary"/>{t("Scan Invoice")}</span><IconButton aria-label={t("Close invoice scanner")} onClick={()=>setScanOpen(false)}><Close/></IconButton></DialogTitle>
      <DialogContent dividers sx={{pt:2.5,pb:3}}><p style={{margin:"0 0 18px",color:"#64748b",fontSize:14}}>{t("Scan an invoice barcode or enter the invoice number manually.")}</p><BarcodeScanner language={language} compact label={t("Invoice number")} placeholder={t("Scan or enter invoice number")} submitLabel={t("Find Invoice")} onScan={findScannedInvoice} maxLength={100}/></DialogContent>
    </Dialog>
    {notice&&<div className="sales-notice" role="status"><span>{notice}</span><button onClick={()=>setNotice("")} aria-label={t("Dismiss")}><Close/></button></div>}
  </div>;
}
