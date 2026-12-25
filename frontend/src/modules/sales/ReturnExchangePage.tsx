import PosDropdown from "../../components/common/PosDropdown";
import FinancialAmount from "../../components/common/FinancialAmount";
import PaymentCheckout, { type CheckoutMethod, type PaymentSetup } from "../pos/PaymentCheckout";
import { retailPreviewEnabled, previewCardTerminal, previewMobilePayment } from "../../retailPreview";
import { useEffect, useMemo, useRef, useState, type HTMLAttributes } from "react";
import { CheckCircle, Close, QrCodeScanner, Keyboard, ReceiptLong, CalendarMonth, PersonOutlined, Payments, PlaylistAdd, Search, ArrowBack, AccountBalance, QrCode2, AccountBalanceWallet, Redeem } from "@mui/icons-material";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import BarcodeScanner from "../../components/common/BarcodeScanner/BarcodeScanner";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import { products as demoProducts, toCatalogProduct } from "../pos/productCatalog";
import { matchesProductSearch, matchesSinglish } from "../pos/singlishSearch";
import type { Product } from "../pos/productCatalog";
import "./ReturnExchangePage.css";

import { ensureRetailRegister, newRequestKey, requestMessage, RetailRequestError, retailRequest, type Catalog, type Register, type AssignedCardTerminal, type AssignedMobilePayment } from "../../retailApi";

export type ExchangeItem = { saleItemId?: string; name: string; qty: number; price: number; barcode?: string; total?: number; returned?: number };
export type ExchangeSale = { id?: string; warehouseId?: string; invoice: string; customer: string; customerId?: string; cashier: string; method: string; time: string; items: ExchangeItem[]; status: string };
type ReturnRow = { index: number; qty: number; reason: string; restock: boolean };
type ReplacementRow = ExchangeItem & { id: number; productUnitId: Product["id"]; unit: Product["unit"] };
type ExchangeQuote = { returned: string; replacementTotal: string; difference: string; cardTerminal?: AssignedCardTerminal | null; mobilePayment?: AssignedMobilePayment | null };
type AdditionalPayment = { received: number; notes: string; printReceipt: boolean; method: CheckoutMethod; setup: PaymentSetup };
type ScanTarget = "return" | "replacement";

function QuantityInput({ label, value, step, readOnly = false, onCommit, onValidate }: {
  label: string; value: number; step: number; readOnly?: boolean; onCommit: (value: number) => void; onValidate?: (value: number) => void;
}) {
  return (
    <input
      key={value}
      aria-label={label}
      type="number"
      inputMode={step === 1 ? "numeric" : "decimal"}
      min={step}
      step={step}
      readOnly={readOnly}
      defaultValue={value}
      onChange={event => onValidate?.(event.currentTarget.valueAsNumber)}
      onFocus={event => { if (!readOnly) event.currentTarget.value = ""; }}
      onBlur={event => {
        const input = event.currentTarget;
        const next = input.valueAsNumber;
        input.value = String(value);
        if (!readOnly && next > 0) onCommit(next);
      }}
      onKeyDown={event => {
        if (event.key === "Escape") { event.currentTarget.value = ""; onValidate?.(NaN); }
        else if (event.key !== "Enter") return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
    />
  );
}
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
  "↩ Return Items": "↩ ආපසු භාර ගැනීම්",
  "Scan or type original item name / SKU": "මුල් භාණ්ඩයේ නම හෝ SKU ඇතුළත් කරන්න",
  "Scan": "ස්කෑන් කරන්න",
  "Item": "භාණ්ඩය",
  "Return Qty": "ප්‍රමාණය",
  "Unit Price": "ඒකක මිල",
  "Return Value": "වටිනාකම",
  "Reason / Condition": "හේතුව / තත්ත්වය",
  "Purchased:": "මිලදී ගත් ප්‍රමාණය:",
  "Available to return:": "ආපසු භාර දිය හැකි ප්‍රමාණය:",
  "Restock": "නැවත තොගයට එක් කරන්න",
  "Return Credit": "ආපසු භාරගත් වටිනාකම",
  "Customer request": "පාරිභෝගික ඉල්ලීම",
  "Wrong item": "වැරදි භාණ්ඩයක්",
  "Damaged": "හානි වූ",
  "Defective": "දෝෂ සහිත",
  "Other": "වෙනත් හේතුවක්",
  "✚ Replacement Items": "✚ භාණ්ඩ මාරුව",
  "Scan or type product name / SKU": "භාණ්ඩයේ නම හෝ SKU ඇතුළත් කරන්න",
  "Product": "භාණ්ඩය",
  "Qty": "ප්‍රමාණය",
  "Total": "එකතුව",
  "Replacement Total": "මාරු කළ වටිනාකම",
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
  "Bank Transfer": "බැංකු මාරු",
  "Mixed Payment": "ක්‍රම කිහිපයකින් ගෙවීම",
  "Credit": "ණයට ලබා දීම",
  "QR / Digital Refund": "ඩිජිටල් ආපසු ගෙවීම්",
  "Customer Credit Account": "ණය අඩු කිරීම",
  "Store Credit": "මිලදී ගැනීමේ බැර",
  "Gift Voucher": "තෑගි වවුචරය",
  "Adjusted Invoice": "සංශෝධිත බිල්පත",
  "Amount": "මුදල",
  "RETURNED": "ආපසු භාරගත්",
  "Returned Value": "ආපසු භාරගත් වටිනාකම",
  "New Items": "අලුතින් ලබා දුන් භාණ්ඩ",
  "Adjusted Subtotal": "සංශෝධිත මුළු මුදල",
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
  "Add to Return Items": "ආපසු භාර ගන්නා භාණ්ඩවලට එක් කරන්න",
  "Add to Replacement Items": "මාරුවට දෙන භාණ්ඩවලට එක් කරන්න",
  "Product barcode / SKU": "භාණ්ඩයේ බාර්කෝඩ් / SKU",
  "Scan or enter product barcode": "බාර්කෝඩ් එක ස්කෑන් කරන්න හෝ ඇතුළත් කරන්න",
  "Add Item": "භාණ්ඩය එක් කරන්න",
  "Add All": "සියල්ල එක් කරන්න",
  "Back": "ආපසු යන්න",
  "Open the cash register before completing the return.": "ගනුදෙනුව අවසන් කිරීමට මුදල් ලාච්චුව විවෘත කරන්න.",
  "Exactly one active cash session is required at this terminal.": "මෙම පර්යන්තයට එක් විවෘත මුදල් ලාච්චුවක් අවශ්‍යයි.",
  "Return item search": "ආපසු භාර ගන්නා භාණ්ඩ සොයන්න",
  "Replacement product search": "මාරුවට දෙන භාණ්ඩ සොයන්න",
  "Choose a matching product from the list on the left.": "වම් පස ලැයිස්තුවෙන් අදාළ භාණ්ඩය තෝරන්න.",
  "All purchased units are already selected for return.": "මිලදී ගත් සියලු ප්‍රමාණය ආපසු භාර ගැනීමට තෝරා ඇත.",
  "This product is not present on the original invoice.": "මෙම භාණ්ඩය මුල් බිල්පතේ නැත.",
  "Choose the correct item from the matching invoice products.": "ලැයිස්තුවෙන් නිවැරදි භාණ්ඩය තෝරන්න.",
  "Loading replacement stock…": "මාරුවට දෙන භාණ්ඩවල තොග පූරණය වෙමින් පවතී…",
  "Replacement stock is unavailable.": "මාරුවට දෙන භාණ්ඩවල තොග ලබාගත නොහැක.",
  "Insufficient available stock": "පවතින තොගය ප්‍රමාණවත් නැත.",
  "Insufficient available stock in eligible batches": "භාවිත කළ හැකි කාණ්ඩවල තොගය ප්‍රමාණවත් නැත.",
  "Product not found in the POS catalog.": "භාණ්ඩය හමු නොවීය.",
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
export default function ReturnExchangePage({ sale, onBack, onComplete, language = "EN", catalogProducts, onCatalogLoaded, token, cancellation = false, postingRef }: {
  language?: "EN" | "SI"; sale: ExchangeSale; onBack: () => void; onComplete: (documentId?: string, replacementSaleId?: string, printReceipt?: boolean) => void;
  catalogProducts?: Product[]; token?: string; cancellation?: boolean; postingRef?: { current: boolean };
  onCatalogLoaded?: (catalog: Catalog) => void;
}) {
  const live = Boolean(token && sale.id && !retailPreviewEnabled);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [stockCatalog, setStockCatalog] = useState<Catalog>();
  const products = useMemo(() => stockCatalog?.items.map(toCatalogProduct) ?? catalogProducts ?? demoProducts, [stockCatalog, catalogProducts]);
  const si = language === "SI";
  const t = (v:string) => si ? translations[v] ?? v : v;
  const formatMoney = (n:number) => si ? money(n).replace("Rs.", "රු.") : money(n);
  const productName = (name:string) => si ? products.find(p=>p.name===name)?.sinhalaName || name : name;
  const [returns, setReturns] = useState<ReturnRow[]>(() => cancellation
    ? sale.items.map((item, index) => ({ index, qty: item.qty, reason: "Customer request", restock: true }))
    : []);
  const [replacements, setReplacements] = useState<ReplacementRow[]>([]);
  const [returnSearch, setReturnSearch] = useState("");
  const [replacementSearch, setReplacementSearch] = useState("");
  const [activeScanTarget, setActiveScanTarget] = useState<ScanTarget | null>(null);
  const productStep: ScanTarget = cancellation ? "return" : activeScanTarget ?? "return";
  const [scanner, setScanner] = useState<ScanTarget | null>(null);
  const [touchTarget, setTouchTarget] = useState<ScanTarget | null>(null);
  const returnInputRef = useRef<HTMLInputElement>(null);
  const replacementInputRef = useRef<HTMLInputElement>(null);
  const [method, setMethod] = useState(() => sale.method === "Credit" && sale.customerId ? "Customer Credit Account"
    : sale.method === "Card" || sale.method === "QR Payment" ? "QR / Digital Refund"
    : sale.method === "Online Transfer" ? "Bank Transfer" : "Cash");
  const [notes, setNotes] = useState("");
  const [reasonMissing, setReasonMissing] = useState(false);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const needsCustomReason = returns.some(row => row.reason === "Other");
  const [message, setMessage] = useState("");
  const [replacementMessage, setReplacementMessage] = useState("");
  const [stockRevision, setStockRevision] = useState(0);
  const [accounts, setAccounts] = useState<Catalog["paymentAccounts"]>([]);
  const [catalogState, setCatalogState] = useState<"ready" | "error">();
  const [accountId, setAccountId] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryPending, setRetryPending] = useState(false);
  const [exchangeQuote, setExchangeQuote] = useState<{ request: string; result?: ExchangeQuote; error?: string }>();
  const posting = useRef(false);
  const pending = useRef<{ key: string; body: object } | null>(null);
  useEffect(() => {
    // Preview sales can be opened before Billing has loaded the catalogue.
    // Fetch replacement products here too, without changing settlement setup.
    if (!token || (!live && !retailPreviewEnabled)) return;
    let current = true;
    const path = sale.warehouseId ? `/pos/catalog?warehouseId=${encodeURIComponent(sale.warehouseId)}` : "/pos/catalog";
    void retailRequest<Catalog>(path, token).then(catalog => {
      if (!current) return;
      if (!sale.warehouseId) onCatalogLoaded?.(catalog);
      setStockCatalog(catalog);
      setCatalogState("ready");
      if (live) {
        setAccounts(catalog.paymentAccounts);
        if (catalog.paymentAccounts.length === 1) setAccountId(catalog.paymentAccounts[0].id);
      }
    }).catch(error => {
      if (current) {
        setCatalogState("error");
        setReplacementMessage(requestMessage(error));
      }
    });
    return () => { current = false; };
  }, [token, live, onCatalogLoaded, sale.warehouseId, stockRevision]);
  const [nextId, setNextId] = useState(1);
  const [viewOriginal, setViewOriginal] = useState(false);
  const [focusedSearch, setFocusedSearch] = useState<ScanTarget | null>(null);
  const focusScanInput = (target: ScanTarget) =>
    (target === "return" ? returnInputRef : replacementInputRef).current?.focus();
  const selectScanTarget = (target: ScanTarget) => {
    setActiveScanTarget(target);
    setFocusedSearch(target);
    if (target === "return") setReplacementSearch("");
    else setReturnSearch("");
    if (touchTarget && touchTarget !== target) setTouchTarget(null);
  };
  const openScanner = (target: ScanTarget) => {
    selectScanTarget(target);
    setTouchTarget(null);
    setScanner(target);
  };
  const scanCardProps = (target: ScanTarget): HTMLAttributes<HTMLElement> => {
    const activate = (card: HTMLElement) => {
      selectScanTarget(target);
      card.querySelector<HTMLInputElement>(".rex-search input")?.focus();
    };
    return {
      tabIndex: 0,
      "aria-labelledby": `rex-${target}-heading`,
      onClick: event => {
        if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
        if (event.target.closest("button, input, select, textarea, label, a, [role='button'], [role='combobox']")) return;
        activate(event.currentTarget);
      },
      onKeyDown: event => {
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        activate(event.currentTarget);
      },
    };
  };
  const scanTargetHeading = (target: ScanTarget, title: string) => (
    <h2 id={`rex-${target}-heading`}>{t(title)}</h2>
  );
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
      matchesSinglish(q, item.name) ||
      products.some(p => p.name === item.name && (
        p.sku.toLowerCase().includes(q) || p.barcode.includes(q) ||
        p.sinhalaName?.toLocaleLowerCase().includes(q) ||
        (!!p.sinhalaName && matchesSinglish(q, p.sinhalaName))
      ))
    ).slice(0,8);
  }, [returnSearch, sale.items, products]);
  const replacementMatches = useMemo(() => {
    const query = replacementSearch.trim();
    return query ? products.filter(product => matchesProductSearch(query, product)).slice(0, 8) : [];
  }, [replacementSearch, products]);
  const originalSubtotal = sale.items.reduce((sum, item) => sum + (item.total ?? item.price * item.qty), 0);
  const availableQuantity = (item: ExchangeItem) => Math.max(0, Math.round((item.qty - (item.returned ?? 0)) * 1e6) / 1e6);
  const returnValue = (item: ExchangeItem, quantity: number) => {
    const total = item.total;
    if (total === undefined) return item.price * quantity;
    const prior = item.returned ?? 0;
    const portion = (qty: number) => Math.round(total * qty / item.qty * 1e4) / 1e4;
    return portion(prior + quantity) - portion(prior);
  };
  const exchangeItems = {
    saleId: sale.id,
    items: returns.map(row => ({
      saleItemId: sale.items[row.index].saleItemId,
      quantity: String(row.qty),
      disposition: row.restock ? "RESTOCK" : "DAMAGED",
    })),
    replacements: replacements.map(row => ({
      productUnitId: String(row.productUnitId),
      quantity: String(row.qty),
      expectedPrice: row.price.toFixed(4),
    })),
  };
  const quoteRequest = live && returns.length && replacements.length ? JSON.stringify(exchangeItems) : "";
  useEffect(() => {
    if (!token || !quoteRequest) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void retailRequest<ExchangeQuote>("/exchanges/quote", token, JSON.parse(quoteRequest)).then(
        result => { if (current) setExchangeQuote({ request: quoteRequest, result }); },
        error => { if (current) setExchangeQuote({ request: quoteRequest, error: requestMessage(error) }); },
      );
    }, 150);
    return () => { current = false; window.clearTimeout(timer); };
  }, [token, quoteRequest]);
  const quote = exchangeQuote?.request === quoteRequest ? exchangeQuote : undefined;
  const returnCredit = quote?.result ? Number(quote.result.returned)
    : returns.reduce((sum, row) => sum + returnValue(sale.items[row.index], row.qty), 0);
  const replacementTotal = quote?.result ? Number(quote.result.replacementTotal)
    : replacements.reduce((sum, row) => sum + row.price * row.qty, 0);
  const balance = quote?.result ? Number(quote.result.difference) : Math.round((replacementTotal - returnCredit) * 100) / 100;
  // Refund methods must be the same in preview and live mode. Positive
  // balances are handled exclusively by the shared payment checkout.
  const refundOptions = ["Cash", "Bank Transfer", "QR / Digital Refund", "Customer Credit Account", "Store Credit", "Gift Voucher"];
  const methods = ["Cash", "Bank Transfer", "QR / Digital Refund", ...(sale.customerId ? ["Customer Credit Account"] : [])];
  const refundOptionTitle = (option: string) => methods.includes(option) ? t(option) :
    option === "Customer Credit Account" ? (si ? "ලියාපදිංචි පාරිභෝගිකයෙකු අවශ්‍යයි" : "Requires a registered customer") :
      (si ? "මෙම ආපසු ගෙවීමේ ක්‍රමය තවම සක්‍රීය කර නැත" : "Refund method not yet available");
  const settlementMethod = methods.includes(method) ? method : methods[0];
  const selectedReturn = (index: number) => returns.find(row => row.index === index);
  const stockItems = new Map(stockCatalog?.items.map(item => [item.id, item]));
  const replacementStock = (product: Product) => live ? Number(stockItems.get(String(product.id))?.stock ?? 0) : product.stock;
  const replacementStockError = (product: Product, qty: number) => {
    if (live && catalogState !== "ready") return t(catalogState === "error" ? "Replacement stock is unavailable." : "Loading replacement stock…");
    const stockItem = stockItems.get(String(product.id));
    const conversion = Number(stockItem?.conversion ?? 1);
    const allocated = stockItem ? replacements.reduce((sum, row) => {
      const other = stockItems.get(String(row.productUnitId));
      return other?.variantId === stockItem.variantId && row.productUnitId !== product.id
        ? sum + row.qty * Number(other.conversion) : sum;
    }, 0) : 0;
    const available = Math.max(0, Math.floor((replacementStock(product) - allocated / conversion + 1e-9) * 1e6) / 1e6);
    if (qty <= available) return "";
    const name = productName(product.name);
    const formatted = available.toLocaleString(si ? "si-LK" : "en-LK", { maximumFractionDigits: 6 });
    return si ? `${name} — පවතින තොගය ${formatted}.` : `${name} — ${available === 0 ? "Out of stock." : `Only ${formatted} available.`}`;
  };
  const replacementCartError = replacements.reduce((error, row) => {
    const product = products.find(item => item.id === row.productUnitId);
    return error || (product ? replacementStockError(product, row.qty) : t("Replacement stock is unavailable."));
  }, "");
  const setReturnQty = (index: number, qty: number) => {
    if (cancellation) return;
    const bounded = Math.min(availableQuantity(sale.items[index]), Math.max(0, Math.round(qty * 1e6) / 1e6 || 0));
    setReturns(prev => [...prev.filter(row => row.index !== index), ...(bounded ? [{ index, qty: bounded, reason: prev.find(row => row.index === index)?.reason ?? "Customer request", restock: prev.find(row => row.index === index)?.restock ?? true }] : [])]);
  };
  const canAddAll = !cancellation && sale.items.some((item, index) => availableQuantity(item) > (selectedReturn(index)?.qty ?? 0));
  const addAllReturns = () => {
    if (cancellation || busy || retryPending || posting.current) return;
    setReturns(previous => sale.items.flatMap((item, index) => {
      const qty = availableQuantity(item);
      if (qty <= 0) return [];
      const existing = previous.find(row => row.index === index);
      return [{ index, qty, reason: existing?.reason ?? "Customer request", restock: existing?.restock ?? true }];
    }));
    setActiveScanTarget("return");
    setFocusedSearch(null);
    setReturnSearch("");
    setReplacementSearch("");
    setTouchTarget(null);
    setMessage("");
  };
  const addReturnIndex = (index: number) => {
    const current = selectedReturn(index)?.qty ?? 0;
    if (current >= availableQuantity(sale.items[index])) throw new Error(t("All purchased units are already selected for return."));
    setReturnQty(index, current + 1);
    setReturnSearch("");
    setFocusedSearch(null);
    setMessage("");
  };
  const addReturn = (query: string, scanned = false) => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return;
    const match = sale.items.findIndex(item => item.name.toLocaleLowerCase() === q || item.barcode?.toLowerCase() === q || products.some(p => p.name === item.name && (p.sku.toLowerCase() === q || p.barcode === q)));
    if (match < 0) {
      if (!scanned && !/^\d+$/.test(q) && returnMatches.length === 1) return addReturnIndex(returnMatches[0].index);
      throw new Error(t(!scanned && returnMatches.length > 1 ? "Choose the correct item from the matching invoice products." : "This product is not present on the original invoice."));
    }
    addReturnIndex(match);
  };
  const addReplacementProduct = (found: Product) => {
    const existing = replacements.find(item => item.productUnitId === found.id);
    const stock = replacementStock(found);
    const startingQty = found.unit !== "pcs" && stock >= 0.001 && stock < 1 ? 0.001 : 1;
    const qty = existing ? Number((existing.qty + 1).toFixed(6)) : startingQty;
    const error = replacementStockError(found, qty);
    setReplacementMessage(error);
    if (error) return;
    setReplacements(prev => existing ? prev.map(item => item.id === existing.id ? { ...item, qty } : item) : [...prev, { name:found.name, price:found.price, barcode:found.barcode, qty, id:nextId, productUnitId: found.id, unit: found.unit }]);
    setNextId(v => v + 1);
    setReplacementSearch("");
    setFocusedSearch(null);
    setMessage("");
  };
  const addReplacement = (query: string, scanned = false) => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) throw new Error(t("Product not found in the POS catalog."));
    const exact = products.find(item => item.barcode === q || item.sku.toLowerCase() === q || item.name.toLocaleLowerCase() === q || item.sinhalaName?.toLocaleLowerCase() === q);
    const matches = exact || scanned || /^\d+$/.test(q) ? [] : products.filter(product => matchesProductSearch(q, product));
    const found = exact ?? (matches.length === 1 ? matches[0] : undefined);
    if (!found) throw new Error(t(matches.length > 1 ? "Choose a product from the matching catalog results." : "Product not found in the POS catalog."));
    addReplacementProduct(found);
  };
  const runSearch = (kind: "return" | "replacement") => {
    try {
      if (kind === "return") addReturn(returnSearch);
      else addReplacement(replacementSearch);
    }
    catch (error) { (kind === "replacement" ? setReplacementMessage : setMessage)(error instanceof Error ? error.message : t("Product not found in the POS catalog.")); }
  };
  const submitTouchKeyboard = (kind: "return" | "replacement") => {
    setTouchTarget(null);
    setFocusedSearch(kind);
  };
  const scan = (code: string) => {
    if (scanner === "return") addReturn(code, true);
    else if (scanner === "replacement") addReplacement(code, true);
    else return;
    setScanner(null);
  };
  useEffect(()=>{const listener=(event:Event)=>{if(paymentOpen||busy||retryPending||posting.current||scanner||cancellation)return;try{if(productStep==="replacement")addReplacement((event as CustomEvent<string>).detail,true);else addReturn((event as CustomEvent<string>).detail,true)}catch(error){setMessage(error instanceof Error?error.message:"Product not found")}};const open=()=>{if(!paymentOpen&&!busy&&!retryPending&&!cancellation)openScanner(productStep)};window.addEventListener("pos:hardware-barcode",listener);window.addEventListener("pos:open-scanner",open);return()=>{window.removeEventListener("pos:hardware-barcode",listener);window.removeEventListener("pos:open-scanner",open)}});
  const changeReplacementQty = (row: ReplacementRow, qty: number, commit = true) => {
    if (!Number.isFinite(qty) || qty <= 0) { setReplacementMessage(""); return; }
    const step = row.unit === "pcs" ? 1 : 0.001;
    const next = Math.max(step, Number(qty.toFixed(step === 1 ? 0 : 3)));
    const product = products.find(item => item.id === row.productUnitId);
    const error = product ? replacementStockError(product, Math.max(qty, next)) : t("Replacement stock is unavailable.");
    setReplacementMessage(error);
    if (commit && !error) setReplacements(prev => prev.map(item => item.id === row.id ? { ...item, qty: next } : item));
  };
  const proceedToPayment = () => {
    if (busy || retryPending || posting.current || balance <= 0 || !returns.length || replacementCartError || (quoteRequest && !quote?.result)) return;
    if (needsCustomReason && !notes.trim()) { setReasonMissing(true); reasonInput.current?.focus(); return; }
    setMessage(""); setTouchTarget(null); setScanner(null); setPaymentOpen(true);
    if (postingRef) postingRef.current = true;
  };
  const confirm = async (payment?: AdditionalPayment) => {
    if (posting.current) return;
    if (replacementCartError && !pending.current) return;
    if (!returns.length) { setMessage("Select at least one original invoice item to return."); return; }
    if (balance > 0 && !payment) { proceedToPayment(); return; }
    if (payment && !pending.current && (balance <= 0 || !["cash", "card", "mobile"].includes(payment.method) || (payment.method === "cash" && (!Number.isFinite(payment.received) || payment.received < balance)))) return;
    if (!live || !token) { if (postingRef) postingRef.current = false; onComplete(undefined, undefined, payment?.printReceipt); return; }
    const exchanging = replacements.length > 0;
    const paymentMethod = payment ? (payment.method === "cash" ? "CASH" : payment.method === "card" ? "CARD" : payment.setup.mobilePaymentType === "TRANSFER" ? "BANK_TRANSFER" : "DIGITAL") : settlementMethod === "Customer Credit Account" ? "CUSTOMER_CREDIT"
      : settlementMethod === "Bank Transfer" ? "BANK_TRANSFER" : settlementMethod === "Card" ? "CARD"
      : ["QR / Digital Refund", "QR Payment"].includes(settlementMethod) ? "DIGITAL" : "CASH";
    const usesAccount = ["BANK_TRANSFER", "DIGITAL", "CARD"].includes(paymentMethod);
    const settlementAccount = payment ? payment.setup.accountId : accountId;
    let completed = false;
    posting.current = true;
    if (postingRef) postingRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (!pending.current) {
        const difference = quote?.result?.difference;
        if (needsCustomReason && !notes.trim()) {
          setReasonMissing(true);
          setMessage(si ? "වෙනත් හේතුව සඳහන් කරන්න." : "Describe the reason selected as Other.");
          reasonInput.current?.focus();
          return;
        }
        if (exchanging && difference === undefined) { setMessage(quote?.error ?? "Wait for the exchange total before confirming."); return; }
        const needsSettlement = exchanging ? balance !== 0 : returnCredit > 0;

        if (needsSettlement && usesAccount && !settlementAccount) { setMessage("Select the account used for settlement."); return; }
        let cashSessionId: string | undefined;
        if (needsSettlement && paymentMethod === "CASH") {
          // Use the same terminal/employee-scoped session lookup as ordinary checkout.
          // Recheck before a new posting; uncertain retries retain the original request.
          let registers = await retailRequest<Register[]>("/cash-registers", token);
          if (!registers.some(register => register.cashSession_registerId_list.length)) {
            if (!await ensureRetailRegister(token)) throw new Error(t("Open the cash register before completing the return."));
            registers = await retailRequest<Register[]>("/cash-registers", token);
          }
          const sessions = registers.flatMap(register => register.cashSession_registerId_list);
          if (sessions.length !== 1) throw new Error(t("Exactly one active cash session is required at this terminal."));
          cashSessionId = sessions[0].id;
        }
        pending.current = { key: newRequestKey(), body: {
          saleId: sale.id,
          reason: [...new Set(returns.map(row => row.reason === "Other" ? notes.trim() : row.reason))].join(", ").slice(0, 300),
          method: !exchanging || needsSettlement ? paymentMethod : undefined,
          cashSessionId: needsSettlement && paymentMethod === "CASH" ? cashSessionId : undefined,
          accountId: needsSettlement && usesAccount ? settlementAccount : undefined,
          ...(payment ? {
            tendered: payment.method === "cash" ? payment.received.toFixed(2) : undefined,
            cardTerminalId: payment.method === "card" ? payment.setup.cardTerminalId : undefined,
            reference: payment.method === "card" ? payment.setup.cardReference : undefined,
            mobilePaymentType: payment.method === "mobile" ? payment.setup.mobilePaymentType : undefined,
            notes: payment.notes.trim().slice(0, 500) || undefined,
          } : {}),
          items: exchangeItems.items,
          ...(exchanging ? {
            replacements: exchangeItems.replacements,
            settlementAmount: difference?.replace(/^-/, ""),
          } : {}),
        } };
      }
      const attempt = pending.current;
      const result = await retailRequest<{ document?: { id: string }; replacementSale?: { id: string; document: { id: string } } }>(
        exchanging ? "/exchanges" : cancellation ? "/returns/cancel" : "/returns", token, attempt.body, attempt.key,
      );
      pending.current = null;
      completed = true;
      onComplete(result.document?.id ?? result.replacementSale?.document.id, result.replacementSale?.id, payment?.printReceipt);
    } catch (error) {
      if (error instanceof RetailRequestError && error.status >= 400 && error.status < 500 && error.status !== 408) pending.current = null;
      setRetryPending(pending.current !== null);
      const detail = requestMessage(error);
      if (!pending.current && exchanging && /^Insufficient available stock/.test(detail)) {
        setReplacementMessage(t(detail));
        if (paymentOpen) setMessage(detail);
        setStockRevision(value => value + 1);
      } else setMessage(pending.current ? "Posting could not be confirmed. Retry to check the same transaction." : detail);
    } finally {
      posting.current = false;
      if (postingRef) postingRef.current = pending.current !== null || (paymentOpen && !completed);
      setBusy(false);
    }
  };
  // Reuse the normal read-only checkout typography for the adjusted payment bill.
  const adjustedBillAmount = (value:number, deduction=false) => <span className="pos-accounting-amount"><span>{deduction ? "− " : ""}{si ? "රු." : "Rs."}</span><span>{value.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2})}</span></span>;
  if (paymentOpen) return <PaymentCheckout
    language={language}
    itemCount={sale.items.length + replacements.length}
    billDetails={<>
      <div className="pos-bill-heading"><div><ReceiptLong/><h2>{t("Adjusted Invoice")}</h2></div></div>
      <div className="pos-bill-customer pos-bill-summary-bar"><PersonOutlined fontSize="small"/><span>{t(sale.customer)}</span><small className="pos-bill-summary-reference">{sale.invoice}</small></div>
      <div className="pos-cart-table-wrap"><table data-pos-columns="" data-pos-numeric="1 3 4 5" className="pos-cart-table">
        <thead><tr><th>#</th><th>{t("Item")}</th><th>{t("Unit Price")}</th><th>{t("Qty")}</th><th>{t("Amount")}</th></tr></thead>
        <tbody>{sale.items.flatMap((item,index) => {
          const returned = selectedReturn(index)?.qty ?? 0;
          return [
            <tr key={`original-${index}`}><td>{index+1}</td><td><div className="pos-cart-product"><div><strong>{productName(item.name)}</strong></div></div></td><td><span className="checkout-readonly-price">{adjustedBillAmount(item.price)}</span></td><td><span className="checkout-readonly-qty">{item.qty}</span></td><td className="pos-line-total">{adjustedBillAmount(item.total ?? item.qty*item.price)}</td></tr>,
            ...(returned > 0 ? [<tr key={`return-${index}`} style={{color:"#A62B1E"}}><td>↩</td><td><div className="pos-cart-product"><div><strong>{productName(item.name)}</strong><small style={{display:"block",fontSize:"var(--pos-font-xs)"}}>{t("RETURNED")}</small></div></div></td><td><span className="checkout-readonly-price">{adjustedBillAmount(item.price)}</span></td><td><span className="checkout-readonly-qty">{returned}</span></td><td className="pos-line-total">{adjustedBillAmount(returnValue(item, returned), true)}</td></tr>] : []),
          ];
        })}{replacements.map(item => <tr key={`new-${item.id}`} style={{color:"#08782d"}}><td>+</td><td><div className="pos-cart-product"><div><strong>{productName(item.name)}</strong></div></div></td><td><span className="checkout-readonly-price">{adjustedBillAmount(item.price)}</span></td><td><span className="checkout-readonly-qty">{item.qty}</span></td><td className="pos-line-total">{adjustedBillAmount(item.qty*item.price)}</td></tr>)}</tbody>
      </table></div>
    </>}
    exchangeTotals={{originalTotal: originalSubtotal, returned: returnCredit, replacementTotal, revisedTotal: originalSubtotal-returnCredit+replacementTotal}}
    subtotal={balance} discount={0} tax={0} productDiscount={0} billDiscount={0} couponDiscount={0} total={balance}
    customer={sale.customer}
    cardTerminal={live ? quote?.result?.cardTerminal : previewCardTerminal}
    mobilePayment={live ? quote?.result?.mobilePayment : previewMobilePayment}
    previewOnly={!live}
    busy={busy} retryPending={retryPending} paymentError={message}
    onBack={() => { if (!posting.current && !pending.current) { setPaymentOpen(false); setMessage(""); if (postingRef) postingRef.current = false; } }}
    onComplete={(received, paymentNotes, printReceipt, checkoutMethod, setup) => { void confirm({ received, notes: paymentNotes, printReceipt, method: checkoutMethod, setup }); }}
  />;
  return <div className={`rex-page rex-refined${live ? " rex-live-return" : ""}${cancellation ? " rex-cancellation" : ""}`} data-rex-language={language}>
    <header className="rex-heading">
      <div className="rex-heading-title"><div><h1>{cancellation ? (si ? "බිල අවලංගු කරන්න" : "Cancel bill") : t("Return / Exchange")}</h1></div></div>
      <section className="rex-invoice-strip" aria-label={t("Selected original invoice")}>
        <div className="rex-invoice-primary"><ReceiptLong/><span><small>{t("Invoice")}</small><button type="button" className="rex-invoice-link" onClick={() => { setTouchTarget(null); setViewOriginal(true); }} title={t("View original invoice details")} aria-label={`View original invoice ${sale.invoice}`}>{sale.invoice}</button></span></div>
        <div><CalendarMonth fontSize="small"/><span><small>{t("Time")}</small><strong>{si?sale.time.replace("AM","පෙ.ව.").replace("PM","ප.ව."):sale.time}</strong></span></div>
        <div><PersonOutlined fontSize="small"/><span><small>{t("Customer")}</small><strong title={t(sale.customer)}>{t(sale.customer)}</strong></span></div>
        <div><PersonOutlined fontSize="small"/><span><small>{t("Cashier")}</small><strong title={t(sale.cashier)}>{t(sale.cashier)}</strong></span></div>
        <div><Payments fontSize="small"/><span><small>{t("Payment")}</small><strong className="rex-payment-pill">{t(sale.method)}</strong></span></div>
        <div><span><small>{live ? (si ? "මුල් මුළු මුදල" : "Original total") : t("Original Subtotal")}</small><strong>{formatMoney(originalSubtotal)}</strong></span></div>
      </section>
    </header>
    {message && <div className="rex-alert" role="status">{t(message)}<button onClick={() => setMessage("")} aria-label={t("Dismiss")}><Close fontSize="small" /></button></div>}
    <div className="rex-grid">
      <div className="rex-products rex-product-workspace" inert={busy || retryPending}>
        {!cancellation && <div className="rex-product-switch" role="group" aria-label={si ? "භාණ්ඩ තේරීම" : "Product selection"}>
          <button type="button" aria-pressed={productStep === "return"} className={productStep === "return" ? "active return" : "return"} onClick={() => selectScanTarget("return")}>{si ? "ආපසු භාර ගැනීම්" : "Return items"}</button>
          <button type="button" aria-pressed={productStep === "replacement"} className={productStep === "replacement" ? "active replacement" : "replacement"} disabled={!returns.length && !replacements.length} onClick={() => selectScanTarget("replacement")}>{si ? "භාණ්ඩ මාරුව" : "Exchange items"}</button>
        </div>}
        {productStep === "return" && <section className={`rex-panel rex-return${cancellation ? "" : " rex-selectable-scan-card"}${!cancellation && productStep === "return" ? " rex-active-scan-target" : ""}`} {...(cancellation ? {} : scanCardProps("return"))}><div className="rex-section-head">{cancellation ? <h2>{t("↩ Return Items")}</h2> : scanTargetHeading("return", "↩ Return Items")}{!cancellation && <button type="button" className="rex-add-all" disabled={!canAddAll || busy || retryPending} onClick={addAllReturns}><PlaylistAdd/> {t("Add All")}</button>}{!cancellation && <div className="rex-search"><Search className="rex-search-icon" aria-hidden="true"/><input ref={returnInputRef} onFocus={() => selectScanTarget("return")} aria-label={t("Search returned item")} placeholder={t("Scan or type original item name / SKU")} value={returnSearch} onChange={e => { setReturnSearch(e.target.value); setFocusedSearch("return"); }} onKeyDown={e => { if (e.key === "Enter") runSearch("return"); }} /><button onClick={() => { selectScanTarget("return"); setTouchTarget("return"); }} title="Open touch keyboard for returned item" aria-label="Open return item keyboard"><Keyboard fontSize="small" /> {si ? "සිංහල" : "Sinhala"}</button><button onClick={() => openScanner("return")} title="Scan returned item"><QrCodeScanner fontSize="small" /> {t("Scan")}</button></div>}{focusedSearch === "return" && returnSearch.trim() && <div className="rex-suggestions" role="listbox" aria-label="Matching original invoice items">{returnMatches.length ? returnMatches.map(({item,index}) => <button key={index} type="button" role="option" aria-selected={false} onClick={() => { try { addReturnIndex(index); } catch(error) { setMessage(error instanceof Error ? t(error.message) : t("Unable to return item.")); } }}><span><strong>{productName(item.name)}</strong><small>{t("Purchased:")} {item.qty} · {t("Available to return:")} {availableQuantity(item) - (selectedReturn(index)?.qty ?? 0)}</small></span><b>{formatMoney(item.price)}</b></button>) : <p>{t("No matching items on this invoice.")}</p>}</div>}</div><div className="rex-table-scroll"><table data-pos-columns="" data-pos-numeric="2 3" data-pos-center="5 6"><thead><tr><th>{t("Item")}</th><th>{t("Return Qty")}</th><th>{t("Return Value")}</th><th>{t("Reason / Condition")}</th><th>{si ? "තොගයට" : "Restock"}</th><th aria-label={si ? "ඉවත් කරන්න" : "Remove"}></th></tr></thead><tbody>{returns.length ? [...returns].sort((a,b) => a.index-b.index).map(row => { const item = sale.items[row.index]; return <tr key={row.index}><td>{productName(item.name)}</td><td><div className="rex-qty"><button disabled={cancellation} onClick={() => setReturnQty(row.index, row.qty-1)}>−</button><QuantityInput label={"Return quantity for " + item.name} value={row.qty} step={0.000001} readOnly={cancellation} onCommit={value => setReturnQty(row.index, value)} /><button disabled={cancellation} onClick={() => setReturnQty(row.index, row.qty+1)}>+</button></div></td><td>{formatMoney(returnValue(item, row.qty))}</td><td title={t(row.reason)}><PosDropdown className="rex-reason" dashboardMenu menuFontSize={13} menuMinWidth={260} menuFontWeight={600} aria-label={"Reason for " + item.name} value={row.reason} onChange={e => {
          const reason = e.target.value;
          setReturns(prev => prev.map(r => r.index === row.index ? { ...r, reason } : r));
          if (reasonMissing) { setReasonMissing(false); setMessage(""); }
        }}><option value="Customer request">{t("Customer request")}</option><option value="Wrong item">{t("Wrong item")}</option><option value="Damaged">{t("Damaged")}</option><option value="Defective">{t("Defective")}</option><option value="Other">{t("Other")}</option></PosDropdown></td><td><label className="rex-restock" title={t("Restock")}><input type="checkbox" aria-label={t("Restock") + ": " + productName(item.name)} checked={row.restock} onChange={e => setReturns(prev => prev.map(r => r.index===row.index?{...r,restock:e.target.checked}:r))}/></label></td><td><button className="rex-delete" disabled={cancellation} onClick={() => setReturnQty(row.index,0)} aria-label={"Remove " + item.name}><Close fontSize="small"/></button></td></tr>; }) : <tr><td colSpan={6} className="rex-empty">{t("Scan or search an item from the original invoice to return it.")}</td></tr>}</tbody></table></div><div className="rex-total">{t("Return Credit")} <strong><FinancialAmount value={formatMoney(returnCredit)}/></strong></div></section>}
        {!cancellation && productStep === "replacement" && <section className={`rex-panel rex-replacement rex-selectable-scan-card${activeScanTarget === "replacement" ? " rex-active-scan-target" : ""}`} {...scanCardProps("replacement")}><div className="rex-section-head">{scanTargetHeading("replacement", "✚ Replacement Items")}<div className="rex-search"><Search className="rex-search-icon" aria-hidden="true"/><input ref={replacementInputRef} onFocus={() => selectScanTarget("replacement")} aria-label={t("Search replacement product")} placeholder={t("Scan or type product name / SKU")} value={replacementSearch} onChange={e => { setReplacementSearch(e.target.value); setFocusedSearch("replacement"); setReplacementMessage(""); }} onKeyDown={e => { if (e.key === "Enter") runSearch("replacement"); }} /><button onClick={() => { selectScanTarget("replacement"); setTouchTarget("replacement"); }} title="Open touch keyboard for replacement item" aria-label="Open replacement item keyboard"><Keyboard fontSize="small" /> {si ? "සිංහල" : "Sinhala"}</button><button onClick={() => openScanner("replacement")} title="Scan replacement product"><QrCodeScanner fontSize="small" /> {t("Scan")}</button></div>{focusedSearch === "replacement" && replacementSearch.trim() && <div className="rex-suggestions" role="listbox" aria-label="Matching POS catalog products">{replacementMatches.length ? replacementMatches.map(item => <button key={item.id} type="button" role="option" aria-selected={false} onClick={() => addReplacementProduct(item)}><span><strong>{item.emoji} {productName(item.name)}</strong><small>{item.sinhalaName ? item.sinhalaName+" · " : ""}{item.sku} · {si?`තව ${replacementStock(item)} ${item.unit==="pcs"?"ක්":item.unit} තියෙනවා`:`Stock: ${replacementStock(item)} ${item.unit}`}</small></span><b>{formatMoney(item.price)}</b></button>) : <p role="status">{live && !catalogState ? (si ? "භාණ්ඩ පූරණය වෙමින් පවතී…" : "Loading replacement products…") : catalogState === "error" && !products.length ? (si ? "භාණ්ඩ පූරණය කළ නොහැක." : "Could not load replacement products.") : t("No matching products in the POS catalog.")}</p>}</div>}</div><div className="rex-table-scroll"><table data-pos-columns="" data-pos-numeric="2 3 4" data-pos-center="5"><thead><tr><th>{t("Product")}</th><th>{t("Qty")}</th><th>{t("Unit Price")}</th><th>{t("Total")}</th><th aria-label={si ? "ඉවත් කරන්න" : "Remove"}></th></tr></thead><tbody>{replacements.length ? replacements.map(item => <tr key={item.id}><td>{productName(item.name)}<small className="rex-sku">{item.barcode}</small></td><td><div className="rex-qty"><button onClick={() => changeReplacementQty(item,item.qty-1)}>−</button><QuantityInput label={"Quantity for " + item.name} value={item.qty} step={item.unit === "pcs" ? 1 : 0.001} onCommit={value => changeReplacementQty(item, value)} onValidate={value => changeReplacementQty(item, value, false)} /><button onClick={() => changeReplacementQty(item,item.qty+1)}>+</button></div></td><td>{formatMoney(item.price)}</td><td>{formatMoney(item.price*item.qty)}</td><td><button className="rex-delete" onClick={() => {setReplacements(prev => prev.filter(r => r.id!==item.id)); setReplacementMessage("");}} aria-label={"Remove " + item.name}><Close fontSize="small"/></button></td></tr>) : <tr><td colSpan={5} className="rex-empty">{t("Scan or search replacement products, or leave empty for a refund-only transaction.")}</td></tr>}</tbody></table></div>{(replacementMessage || replacementCartError) && <p className="rex-replacement-stock-warning" role="status">{replacementMessage || replacementCartError}</p>}<div className="rex-total">{t("Replacement Total")} <strong><FinancialAmount value={formatMoney(replacementTotal)}/></strong></div></section>}
      </div>
      <section className="rex-panel rex-settlement" inert={busy || retryPending}><h2>{t("▦ Settlement Summary")}</h2><div className="rex-line"><span>{t("Return Credit")}</span><strong>− {formatMoney(returnCredit)}</strong></div>{!cancellation && <div className="rex-line"><span>{t("Replacement Total")}</span><strong>+ {formatMoney(replacementTotal)}</strong></div>}<div className="rex-difference" data-balance={balance>0?"due":balance<0?"refund":"even"}><small>{t(balance>0?"Customer Pays (Additional)":balance<0?"Refund to Customer":replacements.length?"Even Exchange":"Settlement")}</small><strong>{quoteRequest && !quote?.result ? "—" : <FinancialAmount value={formatMoney(Math.abs(balance))}/>}</strong></div><h3>{t(balance>0?"Additional Payment":balance<0?"Refund Method":"Settlement")}</h3>{quoteRequest && !quote?.result ? <p className="rex-muted" role={quote?.error ? "alert" : "status"}>{quote?.error ?? (si ? "එකතුව ගණනය වෙමින් පවතී…" : "Calculating exchange total…")}</p> : balance>0 ? <p className="rex-muted">{si ? "ගෙවීම් ක්‍රමය ඊළඟ තිරයෙන් තෝරන්න." : "Choose the payment method on the next screen."}</p> : balance<0 ? <div className="rex-methods">{refundOptions.map(option => <button key={option} className={settlementMethod===option?"active":""} aria-pressed={settlementMethod===option} aria-label={t(option)} title={refundOptionTitle(option)} disabled={!methods.includes(option)} onClick={() => setMethod(option)}>{option === "Cash" ? <Payments/> : option === "Bank Transfer" ? <AccountBalance/> : option === "QR / Digital Refund" ? <QrCode2/> : option === "Gift Voucher" ? <Redeem/> : <AccountBalanceWallet/>}<span>{option === "QR / Digital Refund" ? (si ? "ඩිජිටල්" : "Digital") : option === "Customer Credit Account" ? (si ? "ණය අඩු කිරීම" : "Reduce debt") : option === "Store Credit" ? (si ? "මිලදී ගැනීමේ බැර" : "Store credit") : t(option)}</span>{settlementMethod===option && <CheckCircle className="rex-method-check"/>}</button>)}</div> : <p className="rex-muted">{t("No money needs to change hands.")}</p>}{live && balance < 0 && ["Bank Transfer", "QR / Digital Refund"].includes(settlementMethod) && (
        <PosDropdown className="rex-settlement-account" dashboardMenu menuFontSize={14} menuFontWeight={600} aria-label="Settlement account" value={accountId} onChange={event => setAccountId(event.target.value)}>
          <option value="">{si ? (balance > 0 ? "ගෙවීම් ගිණුම තෝරන්න" : "ආපසු ගෙවීමේ ගිණුම තෝරන්න") : "Select settlement account"}</option>
          {accounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
        </PosDropdown>
      )}{needsCustomReason && <>
        <h3><label htmlFor="rex-other-reason">{si ? "වෙනත් හේතුව (අවශ්‍යයි)" : "Other reason (required)"}</label></h3>
        <textarea id="rex-other-reason" ref={reasonInput} aria-required="true" aria-invalid={reasonMissing}
          placeholder={si ? "වෙනත් හේතුව සඳහන් කරන්න" : "Describe the reason"}
          value={notes} maxLength={300} onChange={e => {
            setNotes(e.target.value);
            if (reasonMissing) { setReasonMissing(false); setMessage(""); }
          }} />
      </>}</section>
      <section className="rex-panel rex-receipt"><h2>{t("Adjusted Invoice")}</h2><div className="rex-receipt-paper"><div className="rex-receipt-items"><table data-pos-columns="" data-pos-numeric="2 3"><thead><tr><th>{t("Item")}</th><th>{t("Qty")}</th><th>{t("Amount")}</th></tr></thead><tbody>{sale.items.map((item,index) => { const returned=selectedReturn(index)?.qty ?? 0; return <tr key={index}><td>{productName(item.name)}{returned>0&&<small className="rex-returned-tag">{t("RETURNED")} {returned} / {item.qty}</small>}</td><td>{item.qty}</td><td>{formatMoney(item.total??item.qty*item.price)}{returned>0&&<small className="rex-returned-tag rex-crossed">− {formatMoney(returnValue(item, returned))}</small>}</td></tr>; })}{replacements.map(item => <tr className="rex-new" key={item.id}><td>+ {productName(item.name)}</td><td>{item.qty}</td><td>{formatMoney(item.qty*item.price)}</td></tr>)}</tbody></table></div><div className="rex-receipt-bottom"><div className="rex-line"><span>{live ? (si ? "මුල් මුළු මුදල" : "Original total") : t("Original Subtotal")}</span><strong>{formatMoney(originalSubtotal)}</strong></div><div className="rex-line"><span>{t("Returned Value")}</span><strong>− {formatMoney(returnCredit)}</strong></div><div className="rex-line"><span>{t("New Items")}</span><strong>+ {formatMoney(replacementTotal)}</strong></div><div className="rex-adjusted">{t("Adjusted Subtotal")} <strong><FinancialAmount value={formatMoney(originalSubtotal-returnCredit+replacementTotal)}/></strong></div><div className="rex-receipt-due" data-balance={balance>0?"due":balance<0?"refund":"even"}>{t(balance>0?"Additional Payment":balance<0?"Customer Refund":"No Balance Due")} <strong>{quoteRequest && !quote?.result ? "—" : <FinancialAmount value={formatMoney(Math.abs(balance))}/>}</strong></div><div className="rex-receipt-actions"><button className="rex-confirm" onClick={() => void confirm()} disabled={busy || !returns.length || Boolean(!retryPending && (replacementCartError || (quoteRequest && !quote?.result)))}>{balance>0 && !retryPending ? <Payments fontSize="small"/> : <CheckCircle fontSize="small"/>} {retryPending ? (si ? "නැවත පරීක්ෂා කරන්න" : "Retry posting") : cancellation ? (si ? "අවලංගු කිරීම තහවුරු කරන්න" : "Confirm cancellation") : balance>0 ? (si ? "ගෙවීමට යන්න" : "Proceed to payment") : t("Confirm Return / Exchange")}</button><button className="rex-cancel" disabled={busy || retryPending} onClick={onBack}><ArrowBack fontSize="small"/> {t("Back")}</button></div></div></div></section>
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
        <div className="rex-original-table-wrap"><table data-pos-columns="" data-pos-numeric="2 3 4" className="rex-original-table">
          <thead><tr><th>{t("Product")}</th><th>{t("Qty")}</th><th>{t("Unit Price")}</th><th>{t("Line Total")}</th></tr></thead>
          <tbody>{sale.items.map((item,index)=><tr key={index}><td><span className="rex-original-row-number">{index+1}</span><strong>{productName(item.name)}</strong></td><td>{item.qty}</td><td>{formatMoney(item.price)}</td><td>{formatMoney(item.qty*item.price)}</td></tr>)}</tbody>
        </table></div>
        <div className="rex-original-grand-total"><span>{live ? (si ? "මුල් මුළු මුදල" : "Original total") : t("Original Subtotal")}</span><strong>{formatMoney(originalSubtotal)}</strong></div>
        
      </DialogContent>
    </Dialog>
    <Dialog open={scanner!==null} disableRestoreFocus onClose={() => setScanner(null)} fullWidth maxWidth="sm" slotProps={{paper:{sx:{borderRadius:2.5}}, transition:{onExited:()=>{if(activeScanTarget)focusScanInput(activeScanTarget);}}}}><DialogTitle sx={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>{t((scanner ?? activeScanTarget)==="return"?"Scan Returned Item":"Scan Replacement Item")}<IconButton onClick={() => setScanner(null)} aria-label={t("Close scanner")}><Close/></IconButton></DialogTitle><DialogContent dividers><BarcodeScanner language={language} label={t("Product barcode / SKU")} placeholder={t("Scan or enter product barcode")} submitLabel={t((scanner ?? activeScanTarget) === "return" ? "Add to Return Items" : "Add to Replacement Items")} onScan={scan}/></DialogContent></Dialog>
  </div>;
}
