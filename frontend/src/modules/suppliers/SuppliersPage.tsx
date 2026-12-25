import FinancialAmount from "../../components/common/FinancialAmount";
import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useMemo, useRef, useState } from "react";
import { Add, DownloadOutlined, UploadOutlined, GroupsOutlined, KeyboardOutlined, Search,  EditOutlined, PersonOutlined, PhoneOutlined, EmailOutlined, PlaceOutlined, ArrowBackIosNew, ArrowForwardIos, Close, CheckCircle, CheckCircleOutlined, CancelOutlined, CalendarMonthOutlined, DescriptionOutlined } from "@mui/icons-material";
import "./SuppliersPage.css";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import Dialog from "@mui/material/Dialog";
import { newRequestKey, requestMessage } from "../../retailApi";
import { importSuppliers, loadSupplierPayments, loadSupplierPurchases, loadSuppliers, saveSupplier, type SupplierInput, type SupplierPurchase, type SupplierRecord } from "./supplierApi";

type Supplier = { id: string; code: string; name: string; contact: string; phone: string; email: string; address: string; active: boolean; pendingOrders: number; totalPurchases: number; balance: number };
const empty: Supplier = { id: "", code: "", name: "", contact: "", phone: "", email: "", address: "", active: true, pendingOrders: 0, totalPurchases: 0, balance: 0 };
const supplierCode = () => `SUP-${newRequestKey().slice(0, 12).toUpperCase()}`;
const fromRecord = (row: SupplierRecord): Supplier => ({
  id: row.id, code: row.code, name: row.name, contact: row.contactPerson ?? "",
  phone: row.phone ?? "", email: row.email ?? "", address: row.address ?? "", active: row.active,
  pendingOrders: row.pendingOrders, totalPurchases: Number(row.totalPurchases), balance: Number(row.balance),
});
const toInput = (row: Supplier): SupplierInput => ({
  code: row.code || supplierCode(), name: row.name.trim(),
  contactPerson: row.contact.trim() || null, phone: row.phone.trim() || null, email: row.email.trim() || null,
  address: row.address.trim() || null, active: row.active,
});

type Props={token: string; language?:"EN"|"SI";onNotice:(message:string)=>void};
const supplierLabels: Record<string,string> = {
  "Details":"විස්තර", "Purchases":"මිලදී ගැනීම්", "History":"ඉතිහාසය", "View All":"සියල්ල බලන්න", "Auto":"ස්වයංක්‍රීය", "Supplier information":"සැපයුම්කරුගේ විස්තර", "Contact information":"සම්බන්ධතා විස්තර", "Sinhala keyboard":"සිංහල යතුරු පුවරුව", "Suppliers Management": "සැපයුම්කරුවන් කළමනාකරණය",
  "Manage supplier information, contacts, and purchase history.": "සැපයුම්කරුවන්ගේ විස්තර සහ මිලදී ගැනීම් කළමනාකරණය කරන්න.",
  "Import Suppliers": "ගොනුවකින් එක් කරන්න",
  "Export": "දත්ත ලබාගන්න",
  "Add Supplier (F2)": "සැපයුම්කරුවෙකු එක් කරන්න (F2)",
  "Total Suppliers": "මුළු සැපයුම්කරුවන්",
  "Active Suppliers": "සක්‍රීය සැපයුම්කරුවන්",
  "Pending Orders": "ලැබීමට ඇති ඇණවුම්",
  "Total Purchase Value": "මුළු ගැනුම් වටිනාකම",
  "Outstanding Payments": "ගෙවීමට ඇති මුදල",
  "All Suppliers": "සියලු සැපයුම්කරුවන්",
  "Active": "සක්‍රීය",
  "Inactive": "අක්‍රීය",
  "With Pending Orders": "ලැබීමට ඇති ඇණවුම් සහිත",
  "With Outstanding Payments": "ගෙවීමට මුදල් ඇති",
  "Search by supplier name, contact, or email...": "නම, දුරකථන අංකය හෝ ඊමේල් අනුව සොයන්න...",
  "Supplier Name": "සැපයුම්කරුගේ නම",
  "Sales Representative": "වෙළඳ නියෝජිතයා",
  "Phone": "දුරකථන අංකය",
  "Email": "ඊමේල්",
  "Status": "තත්ත්වය",
  "✓ Active": "✓ සක්‍රීය",
  "No suppliers match your filters.": "ගැළපෙන සැපයුම්කරුවන් හමු නොවීය.",
  "Rows per page:": "පේළි:",
  "Supplier Details": "සැපයුම්කරුගේ විස්තර",
  "Edit": "වෙනස් කරන්න",
  "Supplier ID:": "සැපයුම්කරුගේ අංකය:",
  "Address": "ලිපිනය",
  "Purchase Summary": "මිලදී ගැනීම් සාරාංශය",
  "Last 6 Months": "පසුගිය මාස 6",
  "Last 3 Months": "පසුගිය මාස 3",
  "Last 12 Months": "පසුගිය මාස 12",
  "Total Orders": "මුළු ඇණවුම්",
  "Total Value": "මුළු වටිනාකම",
  "Outstanding": "ගෙවීමට ඇති මුදල",
  "Purchase History": "මිලදී ගැනීම් ඉතිහාසය",
  "Payment History": "ගෙවීම් ඉතිහාසය",
  "Select a supplier to view details.": "විස්තර බැලීමට සැපයුම්කරුවෙකු තෝරන්න.",
  "Edit Supplier": "විස්තර වෙනස් කරන්න",
  "Add Supplier": "සැපයුම්කරුවෙකු එක් කරන්න",
  "Active Supplier": "සක්‍රීය සැපයුම්කරුවෙකි",
  "Cancel": "අවලංගු කරන්න",
  "Save Supplier": "විස්තර සුරකින්න",
  "Close": "වසන්න",
  "Date": "දිනය",
  "Document": "ලේඛනය",
  "Amount": "මුදල",
  "Payment No.": "ගෙවීම් අංකය",
  "Method": "ගෙවීමේ ක්‍රමය",
  "Cash": "මුදල්",
  "Bank transfer": "බැංකු මාරුව",
  "Cheque": "චෙක්පත",
  "Pending": "තහවුරු වීමට ඇත",
  "Completed": "අවසන් කළ",
  "Returned": "ආපසු හරවන ලදී",
  "Posted": "සටහන් කළ",
  "Purchase Order": "මිලදී ගැනීමේ ඇණවුම",
  "Supplier Invoice": "සැපයුම්කරුගේ බිල්පත",
  "Awaiting Stock": "තොග ලැබීමට ඇත",
  "Received": "ලැබී ඇත",
  "Loading suppliers…": "සැපයුම්කරුවන් පූරණය වෙමින් පවතී…",
  "Loading history…": "ඉතිහාසය පූරණය වෙමින් පවතී…",
  "No purchase history recorded.": "මිලදී ගැනීම් සටහන් වී නැත.",
  "No payment history recorded.": "ගෙවීම් සටහන් වී නැත.",
  "Supplier name is required.": "සැපයුම්කරුගේ නම ඇතුළත් කරන්න.",
  "Supplier updated.": "සැපයුම්කරුගේ විස්තර යාවත්කාලීන කරන ලදී.",
  "Supplier added.": "සැපයුම්කරු එක් කරන ලදී.",
  "Choose a CSV with a Supplier Name column and at least one supplier.": "Supplier Name තීරුව සහ අවම වශයෙන් එක් සැපයුම්කරුවෙකු සහිත CSV ගොනුවක් තෝරන්න.",
  "Import up to 500 suppliers per file.": "එක් ගොනුවකින් සැපයුම්කරුවන් 500 දෙනෙකු දක්වා එක් කරන්න."
};
export default function SuppliersPage({ token, onNotice, language = "EN" }: Props) {
const tr = (value: string) => language === "SI" ? supplierLabels[value] ?? value : value;
const money = (value: number) => (language === "SI" ? "රු. " : "Rs. ") + value.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat(language === "SI" ? "si-LK" : "en-LK", { dateStyle: "medium", timeZone: "UTC" });
const [suppliers, setSuppliers] = useState<Supplier[]>([]);
const [selectedId, setSelectedId] = useState("");
const [filter, setFilter] = useState("All Suppliers");
const [query, setQuery] = useState("");
const [page, setPage] = useState(1);
const [pageSize,setPageSize]=useState(0);
const [autoRows,setAutoRows]=useState(10);
const perPage=pageSize||autoRows;
const tableRef=useRef<HTMLDivElement>(null);
const searchRef=useRef<HTMLInputElement>(null);
const formRef=useRef<HTMLInputElement>(null);
const [keyboard,setKeyboard]=useState(false);
const [formKeyboard,setFormKeyboard]=useState<"name"|"contact"|"address"|null>(null);
const [tab,setTab]=useState<"Details"|"Purchases"|"History">("Details");
const [historyKind,setHistoryKind]=useState<"Purchase History"|"Payment History">("Purchase History");
useEffect(()=>{const el=tableRef.current;if(!el)return;const measure=()=>{const head=el.querySelector("thead")?.getBoundingClientRect().height??42;const row=el.querySelector("tbody tr")?.getBoundingClientRect().height??52;setAutoRows(Math.max(1,Math.floor((el.clientHeight-head)/Math.max(42,row))))};measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect()},[]);
const [dialog, setDialog] = useState(false);
const [draft, setDraft] = useState<Supplier>(empty);
const editing = Boolean(draft.id);
const [period, setPeriod] = useState("Last 6 Months");
const [history, setHistory] = useState<"Purchase History" | "Payment History" | null>(null);
const [purchaseHistory, setPurchaseHistory] = useState<{ id: string; rows?: SupplierPurchase[]; error?: string }>();
const [paymentHistory, setPaymentHistory] = useState<{ id: string; rows?: Awaited<ReturnType<typeof loadSupplierPayments>>; error?: string }>();
const [listError, setListError] = useState("");
const [loaded, setLoaded] = useState(false);
const [revision, setRevision] = useState(0);
const [busy, setBusy] = useState(false);
const writeLock = useRef(false);
const selected = suppliers.find(row => row.id === selectedId) ?? suppliers[0];
const supplierId = selected?.id;
const purchases = purchaseHistory?.id === supplierId ? purchaseHistory : undefined;
const payments = paymentHistory?.id === supplierId ? paymentHistory : undefined;
const totalsReady = loaded && !listError;

useEffect(() => {
  let current = true;
  void loadSuppliers(token).then(rows => {
    if (!current) return;
    setSuppliers(rows.map(fromRecord).sort((a, b) => a.name.localeCompare(b.name)));
    setListError("");
    setLoaded(true);
  }, error => { if (current) setListError(requestMessage(error)); });
  return () => { current = false; };
}, [token, revision]);
useEffect(() => {
  if (!supplierId) return;
  let current = true;
  void loadSupplierPurchases(token, supplierId).then(rows => {
    if (current) setPurchaseHistory({ id: supplierId, rows: rows.sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number, undefined, { numeric: true })) });
  }, error => { if (current) setPurchaseHistory({ id: supplierId, error: requestMessage(error) }); });
  return () => { current = false; };
}, [token, supplierId, revision]);
useEffect(() => {
  if ((history !== "Payment History" && !(tab==="History"&&historyKind==="Payment History")) || !supplierId) return;
  let current = true;
  void loadSupplierPayments(token, supplierId).then(rows => {
    if (current) setPaymentHistory({ id: supplierId, rows: rows.sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number, undefined, { numeric: true })) });
  }, error => { if (current) setPaymentHistory({ id: supplierId, error: requestMessage(error) }); });
  return () => { current = false; };
}, [token, supplierId, history, tab, historyKind, revision]);

const filtered = useMemo(() => suppliers.filter(s => (
  filter === "All Suppliers" || (filter === "Active" && s.active) || (filter === "Inactive" && !s.active)
  || (filter === "With Pending Orders" && s.pendingOrders > 0) || (filter === "With Outstanding Payments" && s.balance > 0)
) && [s.code, s.name, s.contact, s.email, s.phone].some(value =>
  value.toLowerCase().includes(query.trim().toLowerCase()) || (language === "SI" && matchesSinglish(query, value))
)), [suppliers, filter, query, language]);
const pages = Math.max(1, Math.ceil(filtered.length / perPage));
const currentPage = Math.min(page, pages);
const rows = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);
const visiblePageCount = Math.min(5, pages);
const firstVisiblePage = Math.max(1, Math.min(currentPage-2, pages-visiblePageCount+1));
const visiblePages = Array.from({length:visiblePageCount}, (_,i)=>firstVisiblePage+i);
const paginationLabel = language==="SI"?`පිටුව ${currentPage} / ${pages}`:`Page ${currentPage} of ${pages}`;
const periodMonths = Number(period.split(" ")[1]);
const periodPurchases = purchases?.rows?.filter(row => {
  const cutoff = new Date();
  cutoff.setUTCDate(1);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - periodMonths + 1);
  return row.date >= cutoff.toISOString().slice(0, 10);
});
const edit = (row?: Supplier) => {
  setKeyboard(false);setFormKeyboard(null);
  setDraft(row ? { ...row } : { ...empty, code: supplierCode() });
  setDialog(true);
};
useEffect(() => {
  const addOnKey = (event: KeyboardEvent) => {
    if (event.key === "F2" && !dialog && !history && !busy) {
      event.preventDefault();
      setKeyboard(false);setFormKeyboard(null);
      setDraft({ ...empty, code: supplierCode() });
      setDialog(true);
    }
  };
  window.addEventListener("keydown", addOnKey);
  return () => window.removeEventListener("keydown", addOnKey);
}, [dialog, history, busy]);

const save = async () => {
  if (writeLock.current) return;
  if (!draft.name.trim()) { onNotice(tr("Supplier name is required.")); return; }
  writeLock.current = true;
  setBusy(true);
  try {
    const saved = await saveSupplier(token, toInput(draft), draft.id || undefined);
    const record = fromRecord({ ...saved, balance: String(draft.balance), totalPurchases: String(draft.totalPurchases), pendingOrders: draft.pendingOrders });
    setSuppliers(old => [...old.filter(row => row.id !== saved.id), record].sort((a, b) => a.name.localeCompare(b.name)));
    setSelectedId(saved.id);
    setFilter("All Suppliers");
    setQuery("");
    setPage(1);
    setDialog(false);setFormKeyboard(null);setTab("Details");
    setRevision(value => value + 1);
    onNotice(tr(editing ? "Supplier updated." : "Supplier added."));
  } catch (error) { onNotice(requestMessage(error)); }
  finally { writeLock.current = false; setBusy(false); }
};

const exportCsv = () => {
  const header = ["Supplier ID", "Supplier Name", "Sales Representative", "Phone", "Email", "Address", "Status"];
  const csv = [header, ...suppliers.map(s => [s.code, s.name, s.contact, s.phone, s.email, s.address, s.active ? "Active" : "Inactive"])]
    .map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "suppliers.csv";
  link.click();
  URL.revokeObjectURL(url);
};
const importCsv = async (file: File) => {
  if (writeLock.current) return;
  writeLock.current = true;
  setBusy(true);
  try {
    const { read, utils } = await import("xlsx");
    const workbook = read(await file.arrayBuffer(), { type: "array", raw: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const [headers = [], ...entries] = sheet ? utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "", blankrows: false, raw: true }) : [];
    const headings = headers.map(value => String(value).replace(/^\uFEFF/, "").trim().toLowerCase());
    const nameColumn = headings.indexOf("supplier name");
    if (nameColumn < 0 || !entries.length) throw new Error(tr("Choose a CSV with a Supplier Name column and at least one supplier."));
    if (entries.length > 500) throw new Error(tr("Import up to 500 suppliers per file."));
    const input = entries.map((entry, index) => {
      // Older exports may contain an extra category value without its column heading.
      // Keep subsequent contact fields aligned, but ignore the category itself.
      const columns = headings.length === 7 && entry.length === 8 ? [...headings.slice(0, 2), "category", ...headings.slice(2)] : headings;
      const readField = (heading: string) => String(entry[columns.indexOf(heading)] ?? "").trim();
      const name = readField("supplier name");
      if (!name) throw new Error(`Row ${index + 2}: ${tr("Supplier name is required.")}`);
      return toInput({
        ...empty, code: readField("supplier id"), name, contact: readField(columns.includes("sales representative") ? "sales representative" : "contact person"),
        phone: readField("phone"), email: readField("email"), address: readField("address"), active: readField("status").toLowerCase() !== "inactive",
      });
    });
    const result = await importSuppliers(token, input);
    setRevision(value => value + 1);
    onNotice(language === "SI" ? `සැපයුම්කරුවන් ${result.count}ක් එක් කරන ලදී.` : `${result.count} suppliers imported.`);
  } catch (error) { onNotice(requestMessage(error)); }
  finally { writeLock.current = false; setBusy(false); }
};
return <div className="sup-page">
<div className="sup-content"><section className="sup-list-panel">
<div className="sup-searchbar"><div className="sup-search"><Search/><input ref={searchRef} value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder={tr("Search by supplier name, contact, or email...")}/></div><button className="sup-button sup-key" aria-label={tr("Sinhala keyboard")} aria-expanded={keyboard} onClick={()=>setKeyboard(v=>!v)}><KeyboardOutlined/> සිංහල</button><button className="sup-button sup-primary" disabled={busy} onClick={()=>edit()}><Add/> {tr("Add Supplier (F2)")}</button></div>
<div className="sup-filterbar"><div className="sup-dashboard-filter"><GroupsOutlined className="sup-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={tr("All Suppliers")} value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}>{["All Suppliers","Active","Inactive","With Pending Orders","With Outstanding Payments"].map(t=><option key={t} value={t}>{tr(t)}</option>)}</PosDropdown></div><div className="sup-header-actions"><label className="sup-button"><UploadOutlined/> {tr("Import Suppliers")}<input hidden disabled={busy} type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)void importCsv(f);e.target.value=""}}/></label><button className="sup-button" disabled={!totalsReady||!suppliers.length} onClick={exportCsv}><DownloadOutlined/> {tr("Export")}</button></div></div>
<div className="sup-table-scroll" ref={tableRef}><table data-pos-columns="" data-pos-numeric="2 3"><thead><tr>{["Supplier Name","Pending Orders","Outstanding Payments","Status"].map(x=><th key={x}>{tr(x)}</th>)}</tr></thead><tbody>{rows.map(s=><tr key={s.id} tabIndex={0} className={selected?.id===s.id?"selected":""} onClick={()=>{setSelectedId(s.id);setKeyboard(false)}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setSelectedId(s.id);setKeyboard(false)}}}><td><div className="sup-name-line"><span className="sup-name">{s.name}</span><small>{s.code}{s.phone?" · "+s.phone:""}</small></div></td><td>{s.pendingOrders}</td><td className={"sup-payable"+(s.balance===0?" settled":"")}>{money(s.balance)}</td><td><span className={"sup-status "+(s.active?"yes":"no")}>{s.active?<CheckCircle aria-hidden="true"/>:<CancelOutlined aria-hidden="true"/>}{tr(s.active?"Active":"Inactive")}</span></td></tr>)}</tbody></table>{listError?<p className="sup-empty" role="alert">{listError}</p>:!loaded?<p className="sup-empty">{tr("Loading suppliers…")}</p>:!rows.length&&<p className="sup-empty">{tr("No suppliers match your filters.")}</p>}</div>
<footer className="sup-pagination"><span>{language==="SI"?"පෙන්වන සැපයුම්කරුවන්":"Showing suppliers"} {filtered.length?(currentPage-1)*perPage+1:0}–{Math.min(currentPage*perPage,filtered.length)} / {filtered.length}</span><div className="sup-pages"><button aria-label={language==="SI"?"පෙර පිටුව":"Previous page"} disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}><ArrowBackIosNew fontSize="small"/></button><span className="sup-page-dots" role="img" aria-label={paginationLabel} title={paginationLabel}>{firstVisiblePage>1&&<span aria-hidden="true">…</span>}{visiblePages.map(value=><span key={value} className={"sup-page-dot"+(value===currentPage?" active":"")} aria-hidden="true"/>)}{firstVisiblePage+visiblePageCount-1<pages&&<span aria-hidden="true">…</span>}</span><button aria-label={language==="SI"?"ඊළඟ පිටුව":"Next page"} disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}><ArrowForwardIos fontSize="small"/></button></div><label>{tr("Rows per page:")} <PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={tr("Rows per page:")} value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1)}}><option value={0}>{tr("Auto")}</option>{[5,10,20].map(n=><option key={n} value={n}>{n}</option>)}</PosDropdown></label></footer></section>
<aside className="sup-right"><div className="sup-detail-panel">{selected?<><div className="sup-detail-heading"><h2><DescriptionOutlined aria-hidden="true"/>{tr("Supplier Details")}</h2><span className={"sup-status "+(selected.active?"yes":"no")}>{selected.active?<CheckCircle aria-hidden="true"/>:<CancelOutlined aria-hidden="true"/>}{tr(selected.active?"Active":"Inactive")}</span></div><div className="sup-identity"><PersonOutlined aria-hidden="true"/><div><h3>{selected.name}</h3><small>{selected.code}</small></div></div><div className="sup-detail-tabs">{(["Details","Purchases","History"] as const).map(t=><button key={t} className={tab===t?"active":""} aria-pressed={tab===t} onClick={()=>setTab(t)}>{tr(t)}</button>)}</div><div className="sup-detail-body">{tab==="Details"?<><div className="sup-facts">{[[<PersonOutlined/>,"Sales Representative",selected.contact],[<PhoneOutlined/>,"Phone",selected.phone],[<EmailOutlined/>,"Email",selected.email],[<PlaceOutlined/>,"Address",selected.address]].map((r,i)=><div key={i}><span className="sup-fact-icon">{r[0]}</span><b>{tr(String(r[1]))}</b><span>{r[2]||"—"}</span></div>)}</div><div className="sup-fin-line"><span>{tr("Pending Orders")}</span><strong>{selected.pendingOrders}</strong></div><div className="sup-fin-line"><span>{tr("Total Purchase Value")}</span><strong><FinancialAmount value={String(money(selected.totalPurchases))}/></strong></div><div className="sup-fin-total payable"><span>{tr("Outstanding Payments")}</span><strong><FinancialAmount value={String(money(selected.balance))}/></strong></div></>:tab==="Purchases"?<><div className="sup-dashboard-filter sup-period-filter"><CalendarMonthOutlined className="sup-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} value={period} onChange={e=>setPeriod(e.target.value)}>{["Last 3 Months","Last 6 Months","Last 12 Months"].map(p=><option key={p} value={p}>{tr(p)}</option>)}</PosDropdown></div>{purchases?.error&&<p role="alert">{purchases.error}</p>}<div className="sup-fin-line"><span>{tr("Total Orders")}</span><strong>{periodPurchases?periodPurchases.filter(r=>r.kind==="ORDER").length:"—"}</strong></div><div className="sup-fin-line"><span>{tr("Pending Orders")}</span><strong>{selected.pendingOrders}</strong></div><div className="sup-fin-total"><span>{tr("Total Value")}</span><strong><FinancialAmount value={String(periodPurchases?money(periodPurchases.filter(r=>r.kind==="INVOICE").reduce((sum,r)=>sum+Number(r.total??0),0)):"—")}/></strong></div><div className="sup-fin-total payable"><span>{tr("Outstanding")}</span><strong><FinancialAmount value={String(money(selected.balance))}/></strong></div></>:<><div className="sup-history-tabs">{(["Purchase History","Payment History"] as const).map(k=><button key={k} className={historyKind===k?"active":""} aria-pressed={historyKind===k} onClick={()=>setHistoryKind(k)}>{tr(k)}</button>)}</div><div className="sup-history-scroll">{historyKind === "Purchase History" ? purchases?.error ? <p role="alert">{purchases.error}</p>
        : !purchases?.rows ? <p role="status">{tr("Loading history…")}</p>
        : purchases.rows.length ? <table data-pos-columns="" data-pos-numeric="4"><thead><tr><th scope="col">{tr("Date")}</th><th scope="col">{tr("Document")}</th><th scope="col">{tr("Status")}</th><th scope="col">{tr("Amount")}</th></tr></thead>
          <tbody>{purchases.rows.map(row => <tr key={row.id}><td>{dateFormat.format(new Date(row.date))}</td>
            <td>{tr(row.kind === "INVOICE" ? "Supplier Invoice" : "Purchase Order")} · {row.number}</td>
            <td>{tr(row.kind === "INVOICE" ? "Posted" : row.pending ? "Awaiting Stock" : "Received")}</td>
            <td>{row.total === null ? "—" : money(Number(row.total))}</td></tr>)}</tbody></table>
        : <p>{tr("No purchase history recorded.")}</p>
      : payments?.error ? <p role="alert">{payments.error}</p>
        : !payments?.rows ? <p role="status">{tr("Loading history…")}</p>
        : payments.rows.length ? <table data-pos-columns="" data-pos-numeric="5"><thead><tr><th scope="col">{tr("Date")}</th><th scope="col">{tr("Payment No.")}</th><th scope="col">{tr("Method")}</th><th scope="col">{tr("Status")}</th><th scope="col">{tr("Amount")}</th></tr></thead>
          <tbody>{payments.rows.map(row => <tr key={row.id}><td>{dateFormat.format(new Date(row.date))}</td><td>{row.number}</td>
            <td>{tr(({ CASH: "Cash", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque" } as Record<string, string>)[row.method] ?? row.method)}</td>
            <td>{tr(({ PENDING: "Pending", COMPLETED: "Completed", RETURNED: "Returned" } as Record<string, string>)[row.status] ?? row.status)}</td>
            <td>{money(Number(row.amount))}</td></tr>)}</tbody></table>
        : <p>{tr("No payment history recorded.")}</p>}</div></>}</div></>:<p className="sup-empty">{tr("Select a supplier to view details.")}</p>}</div>{selected&&<div className="sup-bottom-actions">{tab==="Details"?<button className="sup-button" disabled={busy} onClick={()=>edit(selected)}><EditOutlined/>{tr("Edit Supplier")}</button>:tab==="Purchases"?<button className="sup-button" onClick={()=>{setTab("History");setHistoryKind("Purchase History")}}>{tr("Purchase History")}</button>:<button className="sup-button" onClick={()=>setHistory(historyKind)}>{tr("View All")}</button>}</div>}</aside></div>
{keyboard&&<div className="sup-keyboard-overlay"><SinhalaTouchKeyboard value={query} inputRef={searchRef} onChange={v=>{setQuery(v);setPage(1)}} onClose={()=>setKeyboard(false)}/></div>}
{dialog&&<Dialog open maxWidth={false} onClose={()=>{if(!busy){if(formKeyboard)setFormKeyboard(null);else setDialog(false)}}} slotProps={{paper:{className:"sup-editor"},backdrop:{sx:{backgroundColor:"#001c17a8"}}}} aria-labelledby="sup-editor-title"><header><h2 id="sup-editor-title">{tr(editing?"Edit Supplier":"Add Supplier")}</h2><button type="button" aria-label={tr("Close")} disabled={busy} onClick={()=>{setDialog(false);setFormKeyboard(null)}}><Close/></button></header><form onSubmit={e=>{e.preventDefault();if(!formKeyboard)void save()}} onKeyDown={e=>{if(e.key==="F10"){e.preventDefault();if(!formKeyboard&&!busy)e.currentTarget.requestSubmit()}}}><div className="sup-editor-body"><div className="sup-editor-grid">{([["Supplier information",[["name","Supplier Name"],["address","Address"]]],["Contact information",[["contact","Sales Representative"],["phone","Phone"],["email","Email"]]]] as const).map(([title,fields],i)=><section key={title}><h3>{tr(title)}</h3><div className="sup-editor-fields">{fields.map(([key,label])=><label key={key}>{tr(label)}{key==="name"?" *":""}<div className="sup-editor-input"><input ref={formKeyboard===key?formRef:undefined} required={key==="name"} type={key==="email"?"email":key==="phone"?"tel":"text"} disabled={busy} value={draft[key]} onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))}/>{(key==="name"||key==="contact"||key==="address")&&<button type="button" aria-label={tr("Sinhala keyboard")} onClick={()=>setFormKeyboard(key)}><KeyboardOutlined/></button>}</div>{(key==="name"||key==="contact"||key==="address")&&<SinglishSuggestions enabled={language==="SI"} value={draft[key]} known={suppliers.flatMap(s=>[s.name,s.contact])} onChange={v=>setDraft(d=>({...d,[key]:v}))}/>}</label>)}{i===0&&<label className="sup-round-check"><input type="checkbox" checked={draft.active} disabled={busy} onChange={e=>setDraft(d=>({...d,active:e.target.checked}))}/>{tr("Active Supplier")}</label>}</div></section>)}</div></div>{formKeyboard&&<div className="sup-form-keyboard"><SinhalaTouchKeyboard key={formKeyboard} value={draft[formKeyboard]} inputRef={formRef} onChange={v=>setDraft(d=>({...d,[formKeyboard]:v}))} onClose={()=>setFormKeyboard(null)}/></div>}<footer><button type="button" disabled={busy} onClick={()=>{setDialog(false);setFormKeyboard(null)}}>{tr("Cancel")}</button><button className="sup-save" type="submit" disabled={busy||!!formKeyboard}><CheckCircleOutlined aria-hidden="true"/>{tr("Save Supplier")} (F10)</button></footer></form></Dialog>}
{history && selected && <div className="sup-dialog-backdrop" onMouseDown={event => { if(event.target===event.currentTarget)setHistory(null); }}>
  <div className="sup-dialog" role="dialog" aria-modal="true" aria-labelledby="supplier-history-title">
    <header><h2 id="supplier-history-title">{tr(history)} · {selected.name}</h2><button aria-label={tr("Close")} onClick={()=>setHistory(null)}><Close/></button></header>
    <div className="sup-history-scroll" role="region" aria-labelledby="supplier-history-title" tabIndex={0}>
      {history === "Purchase History" ? purchases?.error ? <p role="alert">{purchases.error}</p>
        : !purchases?.rows ? <p role="status">{tr("Loading history…")}</p>
        : purchases.rows.length ? <table data-pos-columns="" data-pos-numeric="4"><thead><tr><th scope="col">{tr("Date")}</th><th scope="col">{tr("Document")}</th><th scope="col">{tr("Status")}</th><th scope="col">{tr("Amount")}</th></tr></thead>
          <tbody>{purchases.rows.map(row => <tr key={row.id}><td>{dateFormat.format(new Date(row.date))}</td>
            <td>{tr(row.kind === "INVOICE" ? "Supplier Invoice" : "Purchase Order")} · {row.number}</td>
            <td>{tr(row.kind === "INVOICE" ? "Posted" : row.pending ? "Awaiting Stock" : "Received")}</td>
            <td>{row.total === null ? "—" : money(Number(row.total))}</td></tr>)}</tbody></table>
        : <p>{tr("No purchase history recorded.")}</p>
      : payments?.error ? <p role="alert">{payments.error}</p>
        : !payments?.rows ? <p role="status">{tr("Loading history…")}</p>
        : payments.rows.length ? <table data-pos-columns="" data-pos-numeric="5"><thead><tr><th scope="col">{tr("Date")}</th><th scope="col">{tr("Payment No.")}</th><th scope="col">{tr("Method")}</th><th scope="col">{tr("Status")}</th><th scope="col">{tr("Amount")}</th></tr></thead>
          <tbody>{payments.rows.map(row => <tr key={row.id}><td>{dateFormat.format(new Date(row.date))}</td><td>{row.number}</td>
            <td>{tr(({ CASH: "Cash", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque" } as Record<string, string>)[row.method] ?? row.method)}</td>
            <td>{tr(({ PENDING: "Pending", COMPLETED: "Completed", RETURNED: "Returned" } as Record<string, string>)[row.status] ?? row.status)}</td>
            <td>{money(Number(row.amount))}</td></tr>)}</tbody></table>
        : <p>{tr("No payment history recorded.")}</p>}
    </div>
    <footer><button onClick={()=>setHistory(null)}>{tr("Close")}</button></footer>
  </div>
</div>}
</div>
}
