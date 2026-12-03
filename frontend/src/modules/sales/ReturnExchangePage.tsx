import PosDropdown from "../../components/common/PosDropdown";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle, Close, QrCodeScanner, Keyboard, ReceiptLong, CalendarMonth, PersonOutlined, Payments } from "@mui/icons-material";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import BarcodeScanner from "../../components/common/BarcodeScanner/BarcodeScanner";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import { products } from "../pos/productCatalog";
import { matchesSinglish } from "../pos/singlishSearch";
import type { Product } from "../pos/productCatalog";
import "./ReturnExchangePage.css";

export type ExchangeItem = { name: string; qty: number; price: number; barcode?: string };
export type ExchangeSale = { invoice: string; customer: string; cashier: string; method: string; time: string; items: ExchangeItem[]; status: string };
type ReturnRow = { index: number; qty: number; reason: string; restock: boolean };
type ReplacementRow = ExchangeItem & { id: number };
const money = (n: number) => "Rs. " + n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const translations: Record<string,string> = {
  "Return / Exchange": "භාණ්ඩ ආපසු භාර ගැනීම / මාරු කිරීම",
  "Manage returns, replacements and refunds.": "භාණ්ඩ ආපසු භාර ගැනීම, මාරු කිරීම සහ මුදල් ආපසු ගෙවීම.",
  "Invoice": "බිල් අංකය",
  "Time": "වේලාව",
  "Customer": "පාරිභෝගිකයා",
  "Cashier": "මුදල් අයකැමි",
  "Payment": "ගෙවීම",
  "Original Subtotal": "මුල් බිලේ උප එකතුව",
  "↩ Return Items": "↩ ආපසු භාර ගන්නා භාණ්ඩ",
  "Scan or type original item name / SKU": "මුල් භාණ්ඩයේ නම හෝ SKU ඇතුළත් කරන්න",
  "Scan": "ස්කෑන් කරන්න",
  "Item": "භාණ්ඩය",
  "Return Qty": "ආපසු භාර ගන්නා ප්‍රමාණය",
  "Unit Price": "ඒකක මිල",
  "Return Value": "වටිනාකම",
  "Reason / Condition": "හේතුව / තත්වය",
  "Purchased:": "මිලදී ගත් ප්‍රමාණය:",
  "Available to return:": "ආපසු භාර දිය හැකි ප්‍රමාණය:",
  "Restock": "නැවත තොගයට එක් කරන්න",
  "Return Credit": "ආපසු භාරගත් භාණ්ඩවල වටිනාකම",
  "Customer request": "පාරිභෝගිකයාගේ ඉල්ලීම",
  "Wrong item": "වැරදි භාණ්ඩයක්",
  "Damaged": "හානි වූ",
  "Defective": "දෝෂ සහිත",
  "Other": "වෙනත් හේතුවක්",
  "✚ Replacement Items": "✚ මාරුවට ලබා දෙන භාණ්ඩ",
  "Scan or type product name / SKU": "භාණ්ඩයේ නම හෝ SKU ඇතුළත් කරන්න",
  "Product": "භාණ්ඩය",
  "Qty": "ප්‍රමාණය",
  "Total": "එකතුව",
  "Replacement Total": "මාරුවට දෙන භාණ්ඩවල වටිනාකම",
  "No matching products in the POS catalog.": "ගැළපෙන භාණ්ඩ හමු නොවීය.",
  "Scan or search replacement products, or leave empty for a refund-only transaction.": "මාරුවට ලබා දෙන භාණ්ඩ තෝරන්න. මුදල් පමණක් ආපසු ලබා දෙන්නේ නම් හිස්ව තබන්න.",
  "▦ Settlement Summary": "▦ ගනුදෙනු සාරාංශය",
  "Customer Pays (Additional)": "පාරිභෝගිකයා ගෙවිය යුතු මුදල",
  "Refund to Customer": "පාරිභෝගිකයාට ආපසු ගෙවිය යුතු මුදල",
  "Even Exchange": "සමාන වටිනාකමකින් මාරු කිරීම",
  "Payment Method": "ගෙවීමේ ක්‍රමය",
  "Refund Method": "මුදල් ආපසු ගෙවීමේ ක්‍රමය",
  "Settlement": "ගනුදෙනුව",
  "No money needs to change hands.": "අමතර මුදලක් ගෙවීමට හෝ ආපසු ලබා දීමට අවශ්‍ය නැත.",
  "Notes (Optional)": "සටහන් (අවශ්‍ය නම්)",
  "Return or exchange notes...": "භාණ්ඩ ආපසු ගැනීම හෝ මාරු කිරීම පිළිබඳ සටහන්...",
  "Cash": "මුදල්",
  "Card": "කාඩ්",
  "QR Payment": "QR ගෙවීම",
  "Bank Transfer": "බැංකු මුදල් මාරුව",
  "Mixed Payment": "ක්‍රම කිහිපයකින් ගෙවීම",
  "Credit": "ණයට ලබා දීම",
  "QR / Digital Refund": "QR / ඩිජිටල් මුදල් ආපසු ගෙවීම",
  "Customer Credit Account": "පාරිභෝගික ණය ගිණුම",
  "Store Credit": "පසුව භාණ්ඩ මිලදී ගැනීමට ඇති මුදල",
  "Gift Voucher": "තෑගි වවුචරය",
  "Adjusted Invoice": "සංශෝධිත බිල්පත",
  "Amount": "මුදල",
  "RETURNED": "ආපසු භාරගත්",
  "Returned Value": "ආපසු භාරගත් භාණ්ඩවල වටිනාකම",
  "New Items": "අලුතින් ලබා දුන් භාණ්ඩ",
  "Adjusted Subtotal": "සංශෝධිත උප එකතුව",
  "Additional Payment": "අමතර ගෙවීම",
  "Customer Refund": "ආපසු ගෙවිය යුතු මුදල",
  "No Balance Due": "අමතර ගෙවීමක් නැත",
  "Cancel": "අවලංගු කරන්න",
  "Confirm Return / Exchange": "ගනුදෙනුව තහවුරු කරන්න",
  "Demo Confirmed": "පරීක්ෂණ ගනුදෙනුව තහවුරු කළා",
  "ORIGINAL SALES INVOICE": "මුල් බිල්පත",
  "Purchase details for this return or exchange": "මුල් මිලදී ගැනීමේ විස්තර",
  "Purchase Time": "මිලදී ගත් වේලාව",
  "Purchased Items": "මිලදී ගත් භාණ්ඩ",
  "products": "භාණ්ඩ",
  "Line Total": "එකතුව",
  "Scan Returned Item": "ආපසු භාර ගන්නා භාණ්ඩය ස්කෑන් කරන්න",
  "Scan Replacement Item": "මාරුවට දෙන භාණ්ඩය ස්කෑන් කරන්න",
  "Product barcode / SKU": "භාණ්ඩයේ බාර්කෝඩ් / SKU",
  "Scan or enter product barcode": "බාර්කෝඩ් එක ස්කෑන් කරන්න හෝ ඇතුළත් කරන්න",
  "Add Item": "භාණ්ඩය එක් කරන්න",
  "Return item search": "ආපසු භාර ගන්නා භාණ්ඩ සොයන්න",
  "Replacement product search": "මාරුවට දෙන භාණ්ඩ සොයන්න",
  "Choose a matching product from the list on the left.": "වම් පස ලැයිස්තුවෙන් අදාළ භාණ්ඩය තෝරන්න.",
  "All purchased units are already selected for return.": "මිලදී ගත් සියලු ප්‍රමාණය ආපසු භාර ගැනීමට තෝරා ඇත.",
  "This product is not present on the original invoice.": "මෙම භාණ්ඩය මුල් බිල්පතේ නැත.",
  "Choose the correct item from the matching invoice products.": "ලැයිස්තුවෙන් නිවැරදි භාණ්ඩය තෝරන්න.",
  "No additional demonstration stock available for this product.": "මෙම භාණ්ඩයේ තවත් තොග නැත.",
  "Product not found in the POS demonstration catalog.": "භාණ්ඩය හමු නොවීය.",
  "Unable to add product.": "භාණ්ඩය එක් කළ නොහැක.",
  "Unable to return item.": "භාණ්ඩය ආපසු භාර ගත නොහැක.",
  "No matching items on this invoice.": "මෙම බිල්පතේ ගැළපෙන භාණ්ඩ නැත.",
  "Select at least one original invoice item to return.": "ආපසු භාර ගැනීමට මුල් බිල්පතෙන් අවම වශයෙන් එක් භාණ්ඩයක් තෝරන්න.",
  "Choose a product from the matching catalog results.": "ලැයිස්තුවෙන් භාණ්ඩයක් තෝරන්න.",
  "Scan or search an item from the original invoice to return it.": "ආපසු භාර ගැනීමට මුල් බිල්පතෙන් භාණ්ඩයක් සොයන්න හෝ ස්කෑන් කරන්න.",
  "Walk-in Customer": "සාමාන්‍ය පාරිභෝගිකයා",
  "Admin User": "පරිපාලක",
  "Cashier 01": "මුදල් අයකැමි 01",
  "Cashier 02": "මුදල් අයකැමි 02",
  "Dismiss": "පණිවිඩය වසන්න",
  "Close scanner": "ස්කෑනරය වසන්න",
  "Close original invoice": "මුල් බිල්පත වසන්න",
  "Return notes": "ආපසු භාර ගැනීමේ සටහන්",
  "Selected original invoice": "තෝරාගත් මුල් බිල්පත",
  "View original invoice details": "මුල් බිල්පතේ විස්තර බලන්න",
  "Search returned item": "ආපසු භාර ගන්නා භාණ්ඩ සොයන්න",
  "Search replacement product": "මාරුවට දෙන භාණ්ඩ සොයන්න"
};
export default function ReturnExchangePage({ sale, onBack, onComplete, language = "EN" }: { language?: "EN" | "SI"; sale: ExchangeSale; onBack: () => void; onComplete: () => void }) {
  const si = language === "SI";
  const t = (v:string) => si ? translations[v] ?? v : v;
  const formatMoney = (n:number) => si ? money(n).replace("Rs.", "රු.") : money(n);
  const productName = (name:string) => si ? products.find(p=>p.name===name)?.sinhalaName || name : name;
  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [replacements, setReplacements] = useState<ReplacementRow[]>([]);
  const [returnSearch, setReturnSearch] = useState("");
  const [replacementSearch, setReplacementSearch] = useState("");
  const [scanner, setScanner] = useState<"return" | "replacement" | null>(null);
  const [touchTarget, setTouchTarget] = useState<"return" | "replacement" | null>(null);
  const returnInputRef = useRef<HTMLInputElement>(null);
  const replacementInputRef = useRef<HTMLInputElement>(null);
  const [method, setMethod] = useState("Cash");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [nextId, setNextId] = useState(1);
  const [viewOriginal, setViewOriginal] = useState(false);
  const [focusedSearch, setFocusedSearch] = useState<"return" | "replacement" | null>(null);
  // Dismiss uncommitted searches when the cashier interacts elsewhere.
  // Keep the touch keyboard and both suggestion lists interactive.
  useEffect(() => {
    const dismissOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest(".rex-search, .rex-suggestions, .rex-keyboard-dock")) return;
      setFocusedSearch(null);
      setReturnSearch("");
      setReplacementSearch("");
    };
    document.addEventListener("pointerdown", dismissOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", dismissOnOutsidePointer);
  }, []);
  const returnMatches = useMemo(() => {
    const q = returnSearch.trim().toLocaleLowerCase();
    if (!q) return [];
    return sale.items.map((item,index) => ({item,index})).filter(({item}) =>
      item.name.toLocaleLowerCase().includes(q) ||
      item.barcode?.toLowerCase().includes(q) ||
      (si && matchesSinglish(q, item.name)) ||
      products.some(p => p.name === item.name && (
        p.sku.toLowerCase().includes(q) || p.barcode.includes(q) ||
        p.sinhalaName?.toLocaleLowerCase().includes(q) ||
        (si && !!p.sinhalaName && matchesSinglish(q, p.sinhalaName))
      ))
    ).slice(0,8);
  }, [returnSearch, sale.items, si]);
  const replacementMatches = useMemo(() => {
    const q = replacementSearch.trim().toLocaleLowerCase();
    if (!q) return [];
    return products.filter(p =>
      p.name.toLocaleLowerCase().includes(q) ||
      p.sinhalaName?.toLocaleLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) || p.barcode.includes(q) ||
      (si && !!p.sinhalaName && matchesSinglish(q, p.sinhalaName))
    ).slice(0,8);
  }, [replacementSearch, si]);
  const originalSubtotal = sale.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const returnCredit = useMemo(() => returns.reduce((sum, row) => sum + sale.items[row.index].price * row.qty, 0), [returns, sale.items]);
  const replacementTotal = useMemo(() => replacements.reduce((sum, row) => sum + row.price * row.qty, 0), [replacements]);
  const balance = Math.round((replacementTotal - returnCredit) * 100) / 100;
  const selectedReturn = (index: number) => returns.find(row => row.index === index);
  const setReturnQty = (index: number, qty: number) => {
    const bounded = Math.min(sale.items[index].qty, Math.max(0, Math.floor(qty) || 0));
    setReturns(prev => [...prev.filter(row => row.index !== index), ...(bounded ? [{ index, qty: bounded, reason: prev.find(row => row.index === index)?.reason ?? "Customer request", restock: prev.find(row => row.index === index)?.restock ?? true }] : [])]);
    setConfirmed(false);
  };
  const addReturnIndex = (index: number) => {
    const current = selectedReturn(index)?.qty ?? 0;
    if (current >= sale.items[index].qty) throw new Error(t("All purchased units are already selected for return."));
    setReturnQty(index, current + 1);
    setReturnSearch("");
    setFocusedSearch(null);
    setMessage("");
  };
  const addReturn = (query: string) => {
    const q = query.trim().toLocaleLowerCase();
    const match = sale.items.findIndex(item => item.name.toLocaleLowerCase() === q || item.barcode?.toLowerCase() === q || products.some(p => p.name === item.name && (p.sku.toLowerCase() === q || p.barcode === q)));
    if (!q || match < 0) {
      if (returnMatches.length === 1) return addReturnIndex(returnMatches[0].index);
      throw new Error(t(returnMatches.length > 1 ? "Choose the correct item from the matching invoice products." : "This product is not present on the original invoice."));
    }
    addReturnIndex(match);
  };
  const addReplacementProduct = (found: Product) => {
    const existing = replacements.find(item => item.barcode === found.barcode);
    if (found.stock <= (existing?.qty ?? 0)) throw new Error(t("No additional demonstration stock available for this product."));
    setReplacements(prev => existing ? prev.map(item => item.id === existing.id ? { ...item, qty: item.qty + 1 } : item) : [...prev, { name:found.name, price:found.price, barcode:found.barcode, qty:1, id:nextId }]);
    setNextId(v => v + 1);
    setReplacementSearch("");
    setFocusedSearch(null);
    setConfirmed(false);
    setMessage("");
  };
  const addReplacement = (query: string) => {
    const q = query.trim().toLocaleLowerCase();
    const exact = products.find(item => item.barcode === q || item.sku.toLowerCase() === q || item.name.toLocaleLowerCase() === q || item.sinhalaName?.toLocaleLowerCase() === q);
    const found = exact ?? (replacementMatches.length === 1 ? replacementMatches[0] : undefined);
    if (!q || !found) throw new Error(t(replacementMatches.length > 1 ? "Choose a product from the matching catalog results." : "Product not found in the POS demonstration catalog."));
    addReplacementProduct(found);
  };
  const runSearch = (kind: "return" | "replacement") => {
    try { kind === "return" ? addReturn(returnSearch) : addReplacement(replacementSearch); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Unable to add product."); }
  };
  const submitTouchKeyboard = (kind: "return" | "replacement") => {
    setTouchTarget(null);
    setFocusedSearch(kind);
  };
  const scan = (code: string) => {
    if (scanner === "return") addReturn(code);
    else addReplacement(code);
    setScanner(null);
  };
  const changeReplacementQty = (id: number, qty: number) => {
    setReplacements(prev => prev.map(item => item.id === id ? { ...item, qty: Math.min(products.find(p => p.barcode === item.barcode)?.stock ?? Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(qty) || 1)) } : item));
    setConfirmed(false);
  };
  const confirm = () => {
    if (!returns.length) { setMessage("Select at least one original invoice item to return."); return; }
    onComplete();
  };
  return <div className="rex-page">
    <header className="rex-heading">
      <div className="rex-heading-title"><div><h1>{t("Return / Exchange")}</h1><p>{t("Manage returns, replacements and refunds.")}</p></div></div>
      <section className="rex-invoice-strip" aria-label={t("Selected original invoice")}>
        <div className="rex-invoice-primary"><ReceiptLong/><span><small>{t("Invoice")}</small><button type="button" className="rex-invoice-link" onClick={() => { setTouchTarget(null); setViewOriginal(true); }} title={t("View original invoice details")} aria-label={`View original invoice ${sale.invoice}`}>{sale.invoice}</button></span></div>
        <div><CalendarMonth fontSize="small"/><span><small>{t("Time")}</small><strong>{si?sale.time.replace("AM","පෙ.ව.").replace("PM","ප.ව."):sale.time}</strong></span></div>
        <div><PersonOutlined fontSize="small"/><span><small>{t("Customer")}</small><strong>{t(sale.customer)}</strong></span></div>
        <div><PersonOutlined fontSize="small"/><span><small>{t("Cashier")}</small><strong>{t(sale.cashier)}</strong></span></div>
        <div><Payments fontSize="small"/><span><small>{t("Payment")}</small><strong className="rex-payment-pill">{t(sale.method)}</strong></span></div>
        <div><span><small>{t("Original Subtotal")}</small><strong>{formatMoney(originalSubtotal)}</strong></span></div>
      </section>
    </header>
    {message && <div className="rex-alert" role="status">{t(message)}<button onClick={() => setMessage("")} aria-label={t("Dismiss")}><Close fontSize="small" /></button></div>}
    <div className="rex-grid">
      <div className="rex-products">
        <section className="rex-panel rex-return"><div className="rex-section-head"><h2>{t("↩ Return Items")}</h2><div className="rex-search"><input ref={returnInputRef} onFocus={() => setFocusedSearch("return")} aria-label={t("Search returned item")} placeholder={t("Scan or type original item name / SKU")} value={returnSearch} onChange={e => setReturnSearch(e.target.value)} onKeyDown={e => { if (e.key === "Enter") runSearch("return"); }} /><button onClick={() => setTouchTarget("return")} title="Open touch keyboard for returned item" aria-label="Open return item keyboard"><Keyboard fontSize="small" /></button><button onClick={() => setScanner("return")} title="Scan returned item"><QrCodeScanner fontSize="small" /> {t("Scan")}</button></div></div>{focusedSearch === "return" && returnSearch.trim() && <div className="rex-suggestions" role="listbox" aria-label="Matching original invoice items">{returnMatches.length ? returnMatches.map(({item,index}) => <button key={index} type="button" role="option" aria-selected={false} onClick={() => { try { addReturnIndex(index); } catch(error) { setMessage(error instanceof Error ? t(error.message) : t("Unable to return item.")); } }}><span><strong>{productName(item.name)}</strong><small>{t("Purchased:")} {item.qty} · {t("Available to return:")} {item.qty - (selectedReturn(index)?.qty ?? 0)}</small></span><b>{formatMoney(item.price)}</b></button>) : <p>{t("No matching items on this invoice.")}</p>}</div>}<div className="rex-table-scroll"><table><thead><tr><th>{t("Item")}</th><th>{t("Return Qty")}</th><th>{t("Unit Price")}</th><th>{t("Return Value")}</th><th>{t("Reason / Condition")}</th><th></th></tr></thead><tbody>{returns.length ? [...returns].sort((a,b) => a.index-b.index).map(row => { const item = sale.items[row.index]; return <tr key={row.index}><td>{productName(item.name)}</td><td><div className="rex-qty"><button onClick={() => setReturnQty(row.index, row.qty-1)}>−</button><input aria-label={"Return quantity for " + item.name} type="number" min={0} max={item.qty} value={row.qty} onChange={e => setReturnQty(row.index, Number(e.target.value))}/><button onClick={() => setReturnQty(row.index, row.qty+1)}>+</button></div></td><td>{formatMoney(item.price)}</td><td>{formatMoney(item.price*row.qty)}</td><td><PosDropdown aria-label={"Reason for " + item.name} value={row.reason} onChange={e => setReturns(prev => prev.map(r => r.index===row.index?{...r,reason:e.target.value}:r))}><option value="Customer request">{t("Customer request")}</option><option value="Wrong item">{t("Wrong item")}</option><option value="Damaged">{t("Damaged")}</option><option value="Defective">{t("Defective")}</option><option value="Other">{t("Other")}</option></PosDropdown><label className="rex-restock"><input type="checkbox" checked={row.restock} onChange={e => setReturns(prev => prev.map(r => r.index===row.index?{...r,restock:e.target.checked}:r))}/> {t("Restock")}</label></td><td><button className="rex-delete" onClick={() => setReturnQty(row.index,0)} aria-label={"Remove " + item.name}>×</button></td></tr>; }) : <tr><td colSpan={6} className="rex-empty">{t("Scan or search an item from the original invoice to return it.")}</td></tr>}</tbody></table></div><div className="rex-total">{t("Return Credit")} <strong>{formatMoney(returnCredit)}</strong></div></section>
        <section className="rex-panel rex-replacement"><div className="rex-section-head"><h2>{t("✚ Replacement Items")}</h2><div className="rex-search"><input ref={replacementInputRef} onFocus={() => setFocusedSearch("replacement")} aria-label={t("Search replacement product")} placeholder={t("Scan or type product name / SKU")} value={replacementSearch} onChange={e => setReplacementSearch(e.target.value)} onKeyDown={e => { if (e.key === "Enter") runSearch("replacement"); }} /><button onClick={() => setTouchTarget("replacement")} title="Open touch keyboard for replacement item" aria-label="Open replacement item keyboard"><Keyboard fontSize="small" /></button><button onClick={() => setScanner("replacement")} title="Scan replacement product"><QrCodeScanner fontSize="small" /> {t("Scan")}</button></div></div>{focusedSearch === "replacement" && replacementSearch.trim() && <div className="rex-suggestions" role="listbox" aria-label="Matching POS catalog products">{replacementMatches.length ? replacementMatches.map(item => <button key={item.id} type="button" role="option" aria-selected={false} disabled={item.stock <= (replacements.find(r => r.barcode === item.barcode)?.qty ?? 0)} onClick={() => { try { addReplacementProduct(item); } catch(error) { setMessage(error instanceof Error ? t(error.message) : t("Unable to add product.")); } }}><span><strong>{item.emoji} {productName(item.name)}</strong><small>{item.sinhalaName ? item.sinhalaName+" · " : ""}{item.sku} · {si?`තව ${item.stock} ${item.unit==="pcs"?"ක්":item.unit} තියෙනවා`:`Stock: ${item.stock} ${item.unit}`}</small></span><b>{formatMoney(item.price)}</b></button>) : <p>{t("No matching products in the POS catalog.")}</p>}</div>}<div className="rex-table-scroll"><table><thead><tr><th>{t("Product")}</th><th>{t("Qty")}</th><th>{t("Unit Price")}</th><th>{t("Total")}</th><th></th></tr></thead><tbody>{replacements.length ? replacements.map(item => <tr key={item.id}><td>{productName(item.name)}<small className="rex-sku">{item.barcode}</small></td><td><div className="rex-qty"><button onClick={() => changeReplacementQty(item.id,item.qty-1)}>−</button><input aria-label={"Quantity for " + item.name} type="number" min={1} value={item.qty} onChange={e => changeReplacementQty(item.id,Number(e.target.value))}/><button onClick={() => changeReplacementQty(item.id,item.qty+1)}>+</button></div></td><td>{formatMoney(item.price)}</td><td>{formatMoney(item.price*item.qty)}</td><td><button className="rex-delete" onClick={() => {setReplacements(prev => prev.filter(r => r.id!==item.id));setConfirmed(false);}} aria-label={"Remove " + item.name}>×</button></td></tr>) : <tr><td colSpan={5} className="rex-empty">{t("Scan or search replacement products, or leave empty for a refund-only transaction.")}</td></tr>}</tbody></table></div><div className="rex-total">{t("Replacement Total")} <strong>{formatMoney(replacementTotal)}</strong></div></section>
      </div>
      <section className="rex-panel rex-settlement"><h2>{t("▦ Settlement Summary")}</h2><div className="rex-line"><span>{t("Return Credit")}</span><strong>− {formatMoney(returnCredit)}</strong></div><div className="rex-line"><span>{t("Replacement Total")}</span><strong>+ {formatMoney(replacementTotal)}</strong></div><div className="rex-difference"><small>{t(balance>0?"Customer Pays (Additional)":balance<0?"Refund to Customer":"Even Exchange")}</small><strong>{formatMoney(Math.abs(balance))}</strong></div><h3>{t(balance>0?"Payment Method":balance<0?"Refund Method":"Settlement")}</h3>{balance!==0 ? <div className="rex-methods">{(balance>0?["Cash","Card","QR Payment","Bank Transfer","Mixed Payment","Credit"]:["Cash","Bank Transfer","QR / Digital Refund","Customer Credit Account","Store Credit","Gift Voucher"]).map(option => <button key={option} className={method===option?"active":""} onClick={() => setMethod(option)}>{t(option)}</button>)}</div> : <p className="rex-muted">{t("No money needs to change hands.")}</p>}<h3>{t("Notes (Optional)")}</h3><textarea aria-label={t("Return notes")} placeholder={t("Return or exchange notes...")} value={notes} onChange={e => setNotes(e.target.value)}/></section>
      <section className="rex-panel rex-receipt"><h2>{t("Adjusted Invoice")}</h2><div className="rex-receipt-paper"><div className="rex-receipt-items"><table><thead><tr><th>{t("Item")}</th><th>{t("Qty")}</th><th>{t("Amount")}</th></tr></thead><tbody>{sale.items.map((item,index) => { const returned=selectedReturn(index)?.qty ?? 0; return <tr key={index}><td>{productName(item.name)}{returned>0&&<small className="rex-returned-tag">{t("RETURNED")} {returned} / {item.qty}</small>}</td><td>{item.qty}</td><td>{formatMoney(item.qty*item.price)}{returned>0&&<small className="rex-returned-tag rex-crossed">− {formatMoney(returned*item.price)}</small>}</td></tr>; })}{replacements.map(item => <tr className="rex-new" key={item.id}><td>+ {productName(item.name)}</td><td>{item.qty}</td><td>{formatMoney(item.qty*item.price)}</td></tr>)}</tbody></table></div><div className="rex-receipt-bottom"><div className="rex-line"><span>{t("Original Subtotal")}</span><strong>{formatMoney(originalSubtotal)}</strong></div><div className="rex-line"><span>{t("Returned Value")}</span><strong>− {formatMoney(returnCredit)}</strong></div><div className="rex-line"><span>{t("New Items")}</span><strong>+ {formatMoney(replacementTotal)}</strong></div><div className="rex-adjusted">{t("Adjusted Subtotal")} <strong>{formatMoney(originalSubtotal-returnCredit+replacementTotal)}</strong></div><div className="rex-receipt-due">{t(balance>0?"Additional Payment":balance<0?"Customer Refund":"No Balance Due")} <strong>{formatMoney(Math.abs(balance))}</strong></div><div className="rex-receipt-actions"><button className="rex-cancel" onClick={onBack}><Close fontSize="small"/> {t("Cancel")}</button><button className="rex-confirm" onClick={confirm} disabled={!returns.length}><CheckCircle fontSize="small"/> {t(confirmed?"Demo Confirmed":"Confirm Return / Exchange")}</button></div></div></div></section>
    </div>
    {touchTarget && <aside className="rex-keyboard-dock" aria-label={touchTarget === "return" ? "Return item touch keyboard" : "Replacement item touch keyboard"}><div className="rex-keyboard-dock-title"><strong>{t(touchTarget === "return" ? "Return item search" : "Replacement product search")}</strong><span>{t("Choose a matching product from the list on the left.")}</span></div><SinhalaTouchKeyboard key={touchTarget} value={touchTarget === "return" ? returnSearch : replacementSearch} onChange={touchTarget === "return" ? setReturnSearch : setReplacementSearch} inputRef={touchTarget === "return" ? returnInputRef : replacementInputRef} onClose={() => submitTouchKeyboard(touchTarget)}/></aside>}
    <Dialog open={viewOriginal} onClose={() => setViewOriginal(false)} fullWidth maxWidth="md" aria-labelledby="rex-original-invoice-title" slotProps={{paper:{sx:{borderRadius:3,overflow:"hidden",maxHeight:"min(85dvh,800px)"}}}}>
      <DialogTitle id="rex-original-invoice-title" component="div" sx={{p:0}}>
        <div className="rex-original-header">
          <div className="rex-original-header-icon"><ReceiptLong /></div>
          <div className="rex-original-header-text"><span>{t("ORIGINAL SALES INVOICE")}</span><h2>{sale.invoice}</h2><p>{t("Purchase details for this return or exchange")}</p></div>
          <IconButton onClick={() => setViewOriginal(false)} aria-label={t("Close original invoice")}><Close /></IconButton>
        </div>
      </DialogTitle>
      <DialogContent dividers className="rex-original-content">
        <div className="rex-original-info">
          <div><small>{t("Customer")}</small><strong>{t(sale.customer)}</strong></div>
          <div><small>{t("Cashier")}</small><strong>{t(sale.cashier)}</strong></div>
          <div><small>{t("Purchase Time")}</small><strong>{si?sale.time.replace("AM","පෙ.ව.").replace("PM","ප.ව."):sale.time}</strong></div>
          <div><small>{t("Payment Method")}</small><strong className="rex-original-payment">{t(sale.method)}</strong></div>
        </div>
        <div className="rex-original-products-heading"><ReceiptLong fontSize="small"/><strong>{t("Purchased Items")}</strong><span>{sale.items.length} {t("products")}</span></div>
        <div className="rex-original-table-wrap"><table className="rex-original-table">
          <thead><tr><th>{t("Product")}</th><th>{t("Qty")}</th><th>{t("Unit Price")}</th><th>{t("Line Total")}</th></tr></thead>
          <tbody>{sale.items.map((item,index)=><tr key={index}><td><span className="rex-original-row-number">{index+1}</span><strong>{productName(item.name)}</strong></td><td>{item.qty}</td><td>{formatMoney(item.price)}</td><td>{formatMoney(item.qty*item.price)}</td></tr>)}</tbody>
        </table></div>
        <div className="rex-original-grand-total"><span>{t("Original Subtotal")}</span><strong>{formatMoney(originalSubtotal)}</strong></div>
        
      </DialogContent>
    </Dialog>
    <Dialog open={scanner!==null} onClose={() => setScanner(null)} fullWidth maxWidth="sm" slotProps={{paper:{sx:{borderRadius:2.5}}}}><DialogTitle sx={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>{t(scanner==="return"?"Scan Returned Item":"Scan Replacement Item")}<IconButton onClick={() => setScanner(null)} aria-label={t("Close scanner")}><Close/></IconButton></DialogTitle><DialogContent dividers><BarcodeScanner language={language} label={t("Product barcode / SKU")} placeholder={t("Scan or enter product barcode")} submitLabel={t("Add Item")} onScan={scan}/></DialogContent></Dialog>
  </div>;
}
