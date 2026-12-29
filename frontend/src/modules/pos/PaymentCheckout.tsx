import FinancialAmount from "../../components/common/FinancialAmount";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowBack, CheckCircle, CreditCard, LocalAtm, Payments, PhoneAndroid, Print, PictureAsPdf, Email, Sms, Redeem, AccountBalanceWallet, SwapHoriz, RestartAlt, QrCode2, AccountBalance, ReceiptLong, Calculate, Close, EditNote, RadioButtonUnchecked, Send, LinkOff, PersonOutlined, InfoOutlined, Search, ChevronRight, KeyboardOutlined } from "@mui/icons-material";
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, TextField } from "@mui/material";
import "./PaymentCheckout.css";
import { retailPages, requestMessage } from "../../retailApi";
import { matchesSinglish } from "./singlishSearch";
import SinhalaTouchKeyboard from "./SinhalaTouchKeyboard";

export type CheckoutItem = { id: number | string; name: string; emoji: string; thumbnailId?: string; quantity: number; price: number; unit: string };
import type { CheckoutRequest, Quote, Register, AssignedCardTerminal, AssignedMobilePayment, CustomerChoice } from "../../retailApi";

export type PaymentSetup = { accountId: string; cardTerminalId?: string; cardReference?: string; mobilePaymentType?: "QR" | "TRANSFER"; mixedPayments?: CheckoutRequest["payments"]; creditRemainder?: boolean };
export type MixedPaymentDraft = Record<CheckoutRequest["payments"][number]["method"], string>;
export type CheckoutMethod = "cash" | "card" | "mobile" | "credit" | "mixed";

type Props = {
  language?: "EN" | "SI";
  itemCount: number;
  exchangeTotals?: { originalTotal: number; returned: number; replacementTotal: number; revisedTotal: number };
  billDetails: ReactNode;
  couponCode?: string;
  productDiscount: number;
  billDiscount: number;
  couponDiscount: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  customer: string;
  onBack: () => void;
  previewOnly?: boolean;
  defaultPrintReceipt?: boolean;
  onMixedPendingChange?: (pending: boolean) => void;
  registers?: Register[];
  mobilePayment?: AssignedMobilePayment | null;
  cardTerminal?: AssignedCardTerminal | null;
  creditCustomer?: Quote["customer"];
  creditCustomerPhone?: string | null;
  customerToken?: string;
  onChooseCreditCustomer?: (choice: CustomerChoice, validateOnly?: boolean) => Promise<Quote["customer"] | void>;
  onApplyCreditCustomer?: (choice: CustomerChoice) => Promise<void>;
  mixedDraft?: MixedPaymentDraft;
  resumeCredit?: boolean;
  busy?: boolean;
  retryPending?: boolean;
  paymentError?: string;
  onComplete: (received: number, notes: string, printReceipt: boolean, method: CheckoutMethod, setup: PaymentSetup) => void;
};
const money = (n: number) => "Rs. " + n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const methods = [
  { id: "cash", label: "Cash", icon: <Payments />, tone: "green" },
  { id: "card", label: "Card", icon: <CreditCard />, tone: "blue" },
  { id: "mobile", label: "Mobile Payment", icon: <PhoneAndroid />, tone: "purple" },
  { id: "credit", label: "Credit / Customer", icon: <AccountBalanceWallet />, tone: "blue" },
  { id: "mixed", label: "Mixed Payment", icon: <SwapHoriz />, tone: "purple" },
  { id: "voucher", label: "Gift Voucher", icon: <Redeem />, tone: "orange" },
] as const;

const mixedMethods = [
  { id: "CASH", label: "Cash" },
  { id: "CARD", label: "Card" },
  { id: "MOBILE", label: "Mobile Payment" },
] as const;
const validMixedAmount = /^\d{1,15}(\.\d{1,4})?$/;
const paymentUnits = (value: number) => Math.round(value * 10000);
const validCashAmount = /^\d{1,13}(\.\d{1,2})?$/;



const translations: Record<string,string> = {
  "Item": "භාණ්ඩය",
  "Qty": "ප්‍රමාණය",
  "Price": "මිල",
  "Total": "එකතුව",
  "Subtotal": "උප එකතුව",
  "Discount": "වට්ටම",
  "Total Amount": "මුළු මුදල",
  "Cancel": "අවලංගු කරන්න",
  "Close": "වසන්න",
  "Apply": "තහවුරු කරන්න",
  "Walk-in Customer": "සාමාන්‍ය පාරිභෝගිකයා",
  "Items": "භාණ්ඩ",
  "items": "භාණ්ඩ",
  "pcs": "ක්",
  "kg": "කිලෝ",
  "g": "ග්‍රෑම්",
  "L": "ලීටර්",
  "l": "ලීටර්",
  "Payment": "ගෙවීම",
  "Complete the sale by selecting a payment method.": "ගෙවීමේ ක්‍රමයක් තෝරා බිල අවසන් කරන්න.",
  "Bill No:": "බිල් අංකය:",
  "Back to Bill (Esc)": "බිලට ආපසු (Esc)",
  "Bill Details": "බිල් විස්තර",
  "Tax (demo VAT 15%)": "බදු (පරීක්ෂණ VAT 15%)",
  "Payment Method": "ගෙවීමේ ක්‍රමය",
  "Cash": "මුදල්",
  "Card": "කාඩ්",
  "Mobile Payment": "ජංගම ගෙවීම්",
  "Credit / Customer": "ණයට ලබා දීම",
  "Mixed Payment": "ක්‍රම කිහිපයකින් ගෙවීම",
  "Cash, card or mobile": "මුදල්, කාඩ් හෝ ජංගම ගෙවීම්",
  "Split the payment or put the remaining balance on credit.": "ගෙවීම ක්‍රම කිහිපයකින් කරන්න හෝ ඉතිරි මුදල ණයට එක් කරන්න.",
  "Put remaining balance on credit": "ඉතිරි මුදල ණයට එක් කරන්න",
  "Credit balance on this bill": "මෙම බිලෙන් ණයට එක් වන මුදල",
  "Select a customer with credit enabled.": "ණය පහසුකම ඇති පාරිභෝගිකයෙකු තෝරන්න.",
  "The remaining balance exceeds the customer's available credit.": "ඉතිරි මුදල පාරිභෝගිකයාගේ පවතින ණය සීමාව ඉක්මවයි.",
  "Enter a partial payment and confirm the customer can use credit for the balance.": "අර්ධ ගෙවීම ඇතුළත් කර ඉතිරි මුදලට පාරිභෝගිකයාගේ ණය පහසුකම තහවුරු කරන්න.",
  "Remaining to pay": "ගෙවීමට ඉතිරි මුදල",
  "Overpayment": "වැඩිපුර ඇතුළත් කළ මුදල",
  "I confirm the non-cash payments entered above were received.": "ඉහත සඳහන් මුදල් නොවන ගෙවීම් ලැබුණු බව තහවුරු කරමි.",
  "Use at least two methods, match the bill total, and confirm the non-cash payments.": "ක්‍රම දෙකක් හෝ වැඩි ගණනක් භාවිතා කර බිලේ මුළු මුදලට ගැළපෙන ලෙස ඇතුළත් කර මුදල් නොවන ගෙවීම් තහවුරු කරන්න.",
  "Gift Voucher": "තෑගි වවුචරය",
  "Manual card terminal confirmation": "කාඩ් යන්ත්‍රයෙන් ගෙවීම තහවුරු කරන්න",
  "Manual QR or online transfer confirmation": "QR හෝ ඔන්ලයින් ගෙවීම තහවුරු කරන්න",
  "Coming soon": "ළඟදීම",
  "Cash payment": "මුදල් ගෙවීම",
  "Manual terminal": "කාඩ් යන්ත්‍රය",
  "Manual verification": "ගෙවීම පරීක්ෂා කරන්න",
  "Cash Payment": "මුදල් ගෙවීම",
  "Amount Received": "ලැබුණු මුදල",
  "Exact Amount": "නියමිත මුදල",
  "Reset Amount": "මුල් තත්වයට",
  "Card Payment": "කාඩ් ගෙවීම",
  "Amount to charge on terminal": "කාඩ් යන්ත්‍රයෙන් අය කළ යුතු මුදල",
  "Card Type": "කාඩ් වර්ගය",
  "Other card": "වෙනත් කාඩ්",
  "Terminal Transaction Reference (Optional)": "කාඩ් ගනුදෙනු අංකය (අවශ්‍ය නම්)",
  "Enter reference if available": "තිබේ නම් ගනුදෙනු අංකය ඇතුළත් කරන්න",
  "I confirm the terminal shows an approved payment for this amount.": "මෙම මුදල කාඩ් යන්ත්‍රයෙන් ගෙවා ඇති බව තහවුරු කරමි.",
  "Reset Card Details": "මුල් තත්වයට",
  "Amount to Pay": "ගෙවිය යුතු මුදල",
  "Payment Type": "ගෙවීම් වර්ගය",
  "QR Payment": "QR ගෙවීම",
  "Online Transfer": "ඔන්ලයින් මුදල් මාරුව",
  "Display Payment QR": "ගෙවීමේ QR එක පෙන්වන්න",
  "Display Bank Details": "බැංකු විස්තර පෙන්වන්න",
  "I confirm this payment has been received and verified.": "මෙම ගෙවීම ලැබී ඇති බව පරීක්ෂා කර තහවුරු කරමි.",
  "Payment Summary": "ගෙවීම් සාරාංශය",
  "Payment Status": "ගෙවීමේ තත්වය",
  "Card Status": "කාඩ් ගෙවීමේ තත්වය",
  "Change": "ඉතිරි මුදල",
  "Manually confirmed": "තහවුරු කළා",
  "Awaiting verification": "පරීක්ෂා කිරීමට ඇත",
  "Terminal confirmed": "කාඩ් ගෙවීම තහවුරුයි",
  "Awaiting confirmation": "තහවුරු කිරීමට ඇත",
  "Receipt Options": "බිල්පත් විකල්ප",
  "Print receipt": "බිල මුද්‍රණය කරන්න",
  "(demo preference)": "(පරීක්ෂණ සැකසුම)",
  "Save Receipt as PDF": "බිල PDF ලෙස සුරකින්න",
  "(coming soon)": "(ළඟදීම)",
  "Email Receipt": "බිල ඊමේල් කරන්න",
  "(not connected)": "(සම්බන්ධ කර නැත)",
  "Send Receipt via SMS": "බිල SMS මගින් යවන්න",
  "Notes (Optional)": "සටහන් (අවශ්‍ය නම්)",
  "Add a note for this sale...": "මෙම බිලට සටහනක් එක් කරන්න...",
  "Complete Sale (F10)": "බිල අවසන් කරන්න (F10)",
  "Cancel (Esc)": "අවලංගු කරන්න (Esc)",
  "Customer QR Display": "පාරිභෝගිකයාට QR එක පෙන්වන්න",
  "Store Bank Details": "වෙළඳසැලේ බැංකු විස්තර",
  "Merchant payment QR is not configured yet. A scannable payment QR will appear here after integration.": "ගෙවීම් QR එක තවම සකසා නැත. සම්බන්ධ කළ පසු මෙහි පෙන්වයි.",
  "Store bank account details have not been configured yet. The beneficiary and bank information will appear here once set up.": "බැංකු ගිණුම් විස්තර තවම සකසා නැත. සැකසූ පසු මෙහි පෙන්වයි.",
  "No payment is initiated or verified by this display.": "මෙම තිරයෙන් ගෙවීමක් සිදු කිරීම හෝ තහවුරු කිරීම සිදු නොවේ.",
  "Confirm that the QR or online transfer payment has been received.": "QR හෝ ඔන්ලයින් ගෙවීම ලැබී ඇති බව තහවුරු කරන්න.",
  "Confirm that the external card terminal approved the payment.": "කාඩ් යන්ත්‍රයෙන් ගෙවීම අනුමත වී ඇති බව තහවුරු කරන්න.",
  "Enter a valid cash amount that covers the total.": "මුළු මුදලට ප්‍රමාණවත් මුදලක් ඇතුළත් කරන්න."
};

function CheckoutCustomerList({ token, si, disabled, selectedId, onSelect, onClose }: {
  token: string; si: boolean; disabled: boolean; selectedId?: string;
  onSelect: (choice: CustomerChoice) => Promise<void>; onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<CustomerChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectionError, setSelectionError] = useState("");
  const [reload, setReload] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const selecting = useRef(false);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError("");
    void retailPages<CustomerChoice>("/pos/customers", token).then(
      result => { if (current) { setRows(result); setLoading(false); } },
      error => { if (current) { setRows([]); setLoadError(requestMessage(error)); setLoading(false); } },
    );
    return () => { current = false; };
  }, [token, reload]);
  const query = search.trim().toLowerCase();
  const normalizedPhone = query.replace(/[\s-]/g, "");
  const results = rows.filter(row => row.id && (
    [row.name, row.code, row.phone, row.id].filter(Boolean).join(" ").toLowerCase().includes(query) ||
    (/^[+\d]+$/.test(normalizedPhone) && (row.phone ?? "").replace(/[\s-]/g, "").includes(normalizedPhone)) ||
    matchesSinglish(query, row.name)
  ));
  const choose = async (choice: CustomerChoice) => {
    if (disabled || selecting.current) return;
    selecting.current = true;
    setSelectionError("");
    try { await onSelect(choice); }
    catch (error) { setSelectionError(requestMessage(error)); }
    finally { selecting.current = false; }
  };
  return <div className={`checkout-customer-picker${keyboard ? " checkout-customer-keyboard-open" : ""}`}>
    <div className="checkout-customer-search">
      <Search fontSize="small" aria-hidden="true" />
      <TextField fullWidth size="small" autoFocus inputRef={inputRef} value={search} disabled={disabled}
        placeholder={si ? "නම, දුරකථන අංකය හෝ කේතය" : "Name, phone or customer code"}
        slotProps={{ htmlInput: { "aria-label": si ? "පාරිභෝගිකයන් සොයන්න" : "Search customers", inputMode: keyboard ? "none" : undefined } }}
        onChange={event => setSearch(event.target.value)} />
      <Button className="checkout-customer-keyboard-toggle" size="small" variant="outlined" color="success" startIcon={<KeyboardOutlined />} disabled={disabled} aria-pressed={keyboard} aria-label={si ? "සිංහල යතුරුපුවරුව" : "Sinhala keyboard"} title={si ? "සිංහල යතුරුපුවරුව" : "Sinhala keyboard"} onClick={() => setKeyboard(value => !value)}>සිංහල</Button>
      <button type="button" className="checkout-customer-close" aria-label={si ? "ලැයිස්තුව වසන්න" : "Close customer list"} disabled={disabled} onClick={onClose}><Close fontSize="small" /></button>
    </div>
    {loading ? <small role="status">{si ? "පාරිභෝගිකයන් පූරණය වෙමින් පවතී…" : "Loading customers…"}</small> :
      loadError ? <Alert severity="error" action={<Button color="inherit" size="small" disabled={disabled} onClick={() => setReload(value => value + 1)}>{si ? "නැවත උත්සාහ කරන්න" : "Retry"}</Button>}>{loadError}</Alert> :
      <div className="checkout-customer-results" aria-label={si ? "පාරිභෝගික ලැයිස්තුව" : "Customer results"}>
        {results.map(row => <button type="button" key={row.id} disabled={disabled} className="checkout-customer-result"
          aria-pressed={row.id === selectedId} onClick={() => void choose(row)}>
          <PersonOutlined fontSize="small" />
          <span className="checkout-customer-result-name"><strong>{row.name}</strong><small>{[row.phone, row.code].filter(Boolean).join(" · ")}</small></span>
          <small className={row.creditEnabled === true ? "credit-yes" : row.creditEnabled === false ? "credit-no" : "credit-unknown"}>
            {row.creditEnabled === true ? (si ? "ණය පහසුකම ඇත" : "Credit enabled") : row.creditEnabled === false ? (si ? "ණය පහසුකම නැත" : "Credit disabled") : (si ? "තහවුරු කළ යුතුයි" : "Check credit")}
          </small>
          <ChevronRight fontSize="small" />
        </button>)}
        {!results.length && <small role="status">{si ? "ගැළපෙන පාරිභෝගිකයන් හමු නොවීය." : "No matching customers."}</small>}
      </div>}
    {selectionError && <Alert severity="error" role="alert">{selectionError}</Alert>}
    {keyboard && !disabled && <SinhalaTouchKeyboard value={search} onChange={setSearch} inputRef={inputRef} onClose={() => setKeyboard(false)} />}
  </div>;
}

export default function PaymentCheckout({ language = "EN", itemCount, exchangeTotals, billDetails, couponCode, productDiscount, billDiscount, couponDiscount, subtotal, discount, tax, total: billTotal, customer, onBack, previewOnly = false, defaultPrintReceipt = true, onMixedPendingChange, onComplete, registers, mobilePayment, cardTerminal, creditCustomer, creditCustomerPhone, customerToken, onChooseCreditCustomer, onApplyCreditCustomer, mixedDraft, resumeCredit, busy, retryPending, paymentError }: Props) {
  const si = language === "SI";
  const t = (value:string) => si ? translations[value] ?? value : value;
  const formatMoney = (value:number) => si ? money(value).replace("Rs.", "රු.") : money(value);
  const [amount, setAmount] = useState("");
  const [cashMode, setCashMode] = useState<"manual" | "count">("manual");
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [billExpanded, setBillExpanded] = useState(false);
  const [confirmCountMode, setConfirmCountMode] = useState(false);
  const denominations = [1,2,5,10,20,50,100,500,1000,2000,5000];
  const countedAmount = denominations.reduce((sum, n) => sum + n * Number(counts[n] || 0), 0);
  const frozen = Boolean(busy || retryPending);
  const updateCount = (denomination: number, value: string) => {
    if (frozen || !/^\d{0,6}$/.test(value)) return;
    setCounts(previous => ({ ...previous, [denomination]: value }));
    setWarning("");
  };
  const changeCashMode = (next: "manual" | "count", confirmed = false) => {
    if (next === cashMode || frozen) return;
    if (next === "count" && !confirmed && amount.trim() !== "" && Number(amount) !== 0) {
      setConfirmCountMode(true);
      return;
    }
    if (next === "manual") setAmount(countedAmount ? String(countedAmount) : "");
    else { setAmount(""); setCounts({}); }
    setConfirmCountMode(false);
    setCashMode(next);
    setWarning("");
  };
  const [method, setMethod] = useState<CheckoutMethod>(mixedDraft ? "mixed" : resumeCredit ? "credit" : "cash");
  const [cardReference, setCardReference] = useState("");
  const [cardConfirmed, setCardConfirmed] = useState(false);
  const [mobileType, setMobileType] = useState<"qr" | "transfer">(mobilePayment?.qrImage ? "qr" : "transfer");
  const [mobileConfirmed, setMobileConfirmed] = useState(false);
  const [mixedStep, setMixedStep] = useState(false);
  const [portion, setPortion] = useState("");
  const [mixedDraftAmounts, setMixedDraftAmounts] = useState({ CARD: "", MOBILE: "" });
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestMixedOpen = useRef<(method: "card" | "mobile", draft: string) => void>(() => {});
  const cancelAutoNavigation = () => { if (navigationTimer.current !== null) clearTimeout(navigationTimer.current); navigationTimer.current = null; };
  useEffect(() => () => { if (navigationTimer.current !== null) clearTimeout(navigationTimer.current); }, []);
  useEffect(() => { if (navigationTimer.current !== null) clearTimeout(navigationTimer.current); navigationTimer.current = null; }, [method, frozen]);
  const [mixedPayments, setMixedPayments] = useState<CheckoutRequest["payments"]>([]);
  const [creditAllocation, setCreditAllocation] = useState<{ amount: number; customerId: string } | null>(null);
  const mixedTotal = mixedPayments.reduce((sum, line) => sum + paymentUnits(Number(line.amount)), 0);
  const mixedRemaining = previewOnly ? Math.max(0, paymentUnits(billTotal) - mixedTotal) : paymentUnits(billTotal) - mixedTotal;
  const previewPayout = previewOnly ? Math.max(0, mixedTotal - paymentUnits(billTotal)) : 0;
  const unallocated = mixedRemaining - (creditAllocation?.amount ?? 0);
  const editingLine = mixedStep ? mixedPayments.find(line => line.method === method.toUpperCase()) : undefined;
  const editingCredit = mixedStep && method === "credit" ? creditAllocation : null;
  const stepAvailable = Math.max(0, paymentUnits(billTotal) - mixedTotal + (editingLine ? paymentUnits(Number(editingLine.amount)) : 0) - (creditAllocation?.amount ?? 0) + (editingCredit?.amount ?? 0));
  const total = mixedStep ? Number(portion || 0) : billTotal;
  const validPortion = !mixedStep || method === "cash" || (validMixedAmount.test(portion) && Number.isSafeInteger(paymentUnits(total)) && paymentUnits(total) > 0 && (paymentUnits(total) <= stepAvailable || (previewOnly && (method === "card" || method === "mobile"))));
  const hasConfirmed = mixedPayments.length > 0 || creditAllocation !== null;
  useEffect(() => { onMixedPendingChange?.(hasConfirmed || (mixedStep && (cardConfirmed || mobileConfirmed))); return () => onMixedPendingChange?.(false); }, [hasConfirmed, mixedStep, cardConfirmed, mobileConfirmed, onMixedPendingChange]);
  const [notes, setNotes] = useState("");
  const [printReceipt, setPrintReceipt] = useState(defaultPrintReceipt);
  const [warning, setWarning] = useState("");
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [stagedCredit, setStagedCredit] = useState<{ choice: CustomerChoice; quote: NonNullable<Quote["customer"]> } | null>(null);
  const [applyingCredit, setApplyingCredit] = useState(false);
  const accountId = mobilePayment?.accountId ?? "";
  const mobileAvailable = Boolean(mobilePayment && (mobileType === "transfer" || mobilePayment.qrImage));
  const mobileReady = mobileAvailable && mobileConfirmed;
  const received = cashMode === "count" ? countedAmount : amount.trim() === "" ? 0 : Number(amount);
  const validAmount = Number.isFinite(received) && received >= 0
    && Number.isSafeInteger(Math.round(received * 100))
    && (cashMode === "count" || amount === "" || validCashAmount.test(amount));
  const cashAllocation = mixedStep && method === "cash" && validAmount ? Math.min(paymentUnits(received), stepAvailable) / 10000 : total;
  const integratedCard = cardTerminal?.mode === 'INTEGRATED';
  const standaloneCard = cardTerminal?.mode === 'STANDALONE';
  // No provider adapter is installed. Never interpret manual input as a verified integrated payment.
  const cardReady = Boolean(standaloneCard && cardConfirmed);
  const activeCreditCustomer = mixedStep && method === "credit" && stagedCredit ? stagedCredit.quote : creditCustomer;
  const creditAvailable = Number(activeCreditCustomer?.availableCredit ?? 0);
  const unlimitedCredit = activeCreditCustomer?.creditEnabled === true && activeCreditCustomer.availableCredit === null;
  const creditRemainder = creditAllocation !== null;
  const creditCoversRemainder = Boolean(creditAllocation && creditCustomer?.id === creditAllocation.customerId && creditCustomer.creditEnabled && (unlimitedCredit || mixedRemaining <= paymentUnits(creditAvailable)));
  const mixedReady = Number.isSafeInteger(mixedTotal) && (creditRemainder
    ? mixedPayments.length > 0 && mixedRemaining > 0 && creditAllocation?.amount === mixedRemaining && creditCoversRemainder
    : mixedPayments.length >= 1 && mixedRemaining === 0)
    && mixedPayments.every(line => line.method === "CASH" || (line.method === "CARD"
      ? standaloneCard && line.cardTerminalId === cardTerminal?.id && line.accountId === cardTerminal?.accountId
      : line.accountId === mobilePayment?.accountId && (line.mobilePaymentType !== "QR" || Boolean(mobilePayment?.qrImage))));
  const openMixedStep = (next: Exclude<CheckoutMethod, "mixed">, enteredDraft?: string) => {
    cancelAutoNavigation();
    if (method !== "mixed") return;
    const existing = mixedPayments.find(line => line.method === next.toUpperCase());
    const previousCredit = next === "credit" ? creditAllocation : null;
    const available = Math.max(0, paymentUnits(billTotal) - mixedTotal + (existing ? paymentUnits(Number(existing.amount)) : 0) - (creditAllocation?.amount ?? 0) + (previousCredit?.amount ?? 0));
    if (frozen || available <= 0 || (next === "card" && !standaloneCard) ||
      (next === "mobile" && !accountId) || (next === "credit" && (!onChooseCreditCustomer || !mixedPayments.length))) return;
    const draft = enteredDraft ?? (next === "card" ? mixedDraftAmounts.CARD : next === "mobile" ? mixedDraftAmounts.MOBILE : "");
    if (draft && (!validMixedAmount.test(draft) || !Number.isSafeInteger(paymentUnits(Number(draft))) || paymentUnits(Number(draft)) <= 0)) {
      setWarning(si ? "වලංගු ගෙවීම් මුදලක් ඇතුළත් කරන්න." : "Enter a valid positive payment amount.");
      return;
    }
    setAmount(next === "cash" && existing ? existing.tendered ?? existing.amount : "");
    setCounts({}); setCashMode("manual"); setConfirmCountMode(false);
    setCardReference(existing?.reference ?? ""); setCardConfirmed(false);
    setMobileConfirmed(false);
    setMobileType(existing?.mobilePaymentType ? (existing.mobilePaymentType === "QR" ? "qr" : "transfer") : mobilePayment?.qrImage ? "qr" : "transfer");
    setCustomerPickerOpen(false); setStagedCredit(null); setWarning("");
    setPortion(next === "cash" || next === "credit" ? (available / 10000).toFixed(4) : draft || existing?.amount || (available / 10000).toFixed(4));
    setMixedStep(true); setMethod(next);
  };
  useEffect(() => { latestMixedOpen.current = openMixedStep; });
  const returnToMixed = () => {
    cancelAutoNavigation();
    setMixedStep(false); setMethod("mixed"); setCustomerPickerOpen(false); setStagedCredit(null); setWarning("");
  };
  const back = () => {
    if (applyingCredit || frozen) return;
    if (customerPickerOpen) { setCustomerPickerOpen(false); return; }
    if (mixedStep) { if (!previewOnly && !editingLine && ((method === "card" && cardConfirmed) || (method === "mobile" && mobileConfirmed))) { setWarning(si ? "ලැබුණු ගෙවීම තහවුරු කරන්න." : "Confirm the received payment before returning."); return; } returnToMixed(); return; }
    if (!previewOnly && method === "mixed" && hasConfirmed) { setWarning(si ? "තහවුරු කළ ගෙවීම් පවතී. බිල අවසන් කරන්න හෝ කළමනාකරු අමතන්න." : "Confirmed payments exist. Complete the bill or contact a manager for reconciliation."); return; }
    if (exchangeTotals && !previewOnly && (cardConfirmed || mobileConfirmed)) { setWarning(si ? "ගෙවීම අවසන් කරන්න හෝ කළමනාකරු අමතන්න." : "A payment is confirmed. Complete the exchange or contact a manager."); return; }
    onBack();
  };
  const formatMixedMoney = (units: number) => `${si ? "රු." : "Rs."} ${(units / 10000).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  const accountRequired = Boolean(registers && total > 0 && (method === "mobile" || (method === "mixed" && mixedPayments.some(line => line.method === "MOBILE"))));
  const excessExternal = !previewOnly && mixedStep && (method === "card" || method === "mobile") && paymentUnits(total) > stepAvailable;
  const canComplete = !applyingCredit && validPortion && !customerPickerOpen && itemCount > 0 && (!accountRequired || Boolean(accountId)) && (method === "credit" ? Boolean(activeCreditCustomer?.creditEnabled && (unlimitedCredit || total <= creditAvailable))
    : method === "mixed" ? mixedReady : method === "mobile" ? mobileReady : method === "card" ? Boolean(cardTerminal && cardReady) : validAmount && (mixedStep ? cashAllocation > 0 : received >= total));
  const change = method === "cash" && validAmount ? Math.max(0, Math.round((received - total) * 100) / 100) : 0;
  const blockedReason = canComplete || retryPending ? "" :
    excessExternal ? (si ? "අතිරික්ත මුදල් ආපසු ලබා දීම තවම සක්‍රීය කර නැත. මෙම මුදල අය නොකරන්න." : "Cash payout is not enabled. Do not charge this amount.") :
    !validPortion ? (si ? "ඉතිරි මුදලට නොවැඩි වලංගු මුදලක් ඇතුළත් කරන්න." : "Enter a valid amount within the remaining balance.") :
    customerPickerOpen ? (si ? "පාරිභෝගිකයා තෝරන්න හෝ ලැයිස්තුව වසන්න." : "Select a customer or close the list.") :
    (method === "card" || method === "mixed" && mixedPayments.some(line => line.method === "CARD")) && !cardTerminal ? (si ? "කාඩ් පර්යන්තයක් අනුයුක්ත කර නැත. පරිපාලක අමතන්න." : "No assigned card terminal. Contact the administrator.") :
    integratedCard && (method === "card" || method === "mixed" && mixedPayments.some(line => line.method === "CARD")) ? (si ? "කාඩ් ගෙවීම් සේවාව සම්බන්ධ කර නැත." : "Integrated card payment provider is not connected.") :
    (method === "mobile" && !mobileAvailable) || (accountRequired && !accountId) ? (si ? "ජංගම ගෙවීම් පහසුකම සකසා නැත. පරිපාලක අමතන්න." : "Mobile payment facility unavailable. Contact the administrator.") :
    method === "cash" ? (!validAmount ? (si ? "දශම ස්ථාන දෙකක් දක්වා වලංගු මුදලක් ඇතුළත් කරන්න." : "Enter a valid cash amount with up to two decimal places.") : t("Enter a valid cash amount that covers the total.")) :
    method === "mixed" ? (creditRemainder && !creditCoversRemainder ? t("The remaining balance exceeds the customer's available credit.") : (si ? "බිලේ ඉතිරි මුදල ගෙවන්න." : "Confirm payments covering the remaining bill balance.")) :
    method === "credit" ? (!creditCustomer?.creditEnabled ? t("Select a customer with credit enabled.") : (si ? "පවතින ණය සීමාව ප්‍රමාණවත් නැත." : "The available credit is insufficient.")) :
    method === "card" ? t("Confirm that the external card terminal approved the payment.") :
    t("Confirm that the QR or online transfer payment has been received.");
  // The summary already shows the ordinary cash balance and invalid cash
  // input has inline feedback. Keep additional explanations for requirements
  // that cannot be inferred from the displayed balance.
  const settlementReason = excessExternal || !validPortion || (method === "credit" && Boolean(activeCreditCustomer) && !canComplete) ? blockedReason : "";

  const complete = async () => {
    if (busy || applyingCredit || customerPickerOpen) return;
    if (!canComplete && !retryPending) {
      // Explicit keyboard attempts still receive a reason, even when the
      // ordinary insufficient-cash hint is omitted from the footer.
      setWarning(blockedReason || (si ? "බිල පරීක්ෂා කරන්න." : "Review the bill."));
      return;
    }
    if (mixedStep) {
      if (!canComplete || frozen) return;
      if (method === "credit") {
        if (!activeCreditCustomer?.id || paymentUnits(total) !== stepAvailable) return;
        if (stagedCredit) {
          if (!onApplyCreditCustomer) return;
          setApplyingCredit(true);
          try { await onApplyCreditCustomer(stagedCredit.choice); }
          catch (error) { setWarning(requestMessage(error)); return; }
          finally { setApplyingCredit(false); }
        }
        setCreditAllocation({ amount: paymentUnits(total), customerId: activeCreditCustomer.id });
      } else if (method !== "mixed") {
        const line: CheckoutRequest["payments"][number] = {
          method: method === "cash" ? "CASH" : method === "card" ? "CARD" : "MOBILE",
          amount: (method === "cash" ? cashAllocation : total).toFixed(4),
          ...(method === "cash" ? { tendered: received.toFixed(2) } : method === "card"
            ? { accountId: cardTerminal?.accountId, cardTerminalId: cardTerminal?.id, reference: cardReference.trim() || undefined }
            : { accountId, mobilePaymentType: mobileType === "qr" ? "QR" : "TRANSFER" }),
        };
        setMixedPayments(previous => [...previous.filter(row => row.method !== line.method), line]);
        if (line.method === "CARD" || line.method === "MOBILE") {
          const id = line.method;
          setMixedDraftAmounts(previous => ({ ...previous, [id]: "" }));
        }
      }
      returnToMixed();
      return;
    }
    onComplete(method === "credit" ? 0 : method === "cash" ? received : total, method === "mobile" ? `${notes}${notes ? " | " : ""}${mobileType === "qr" ? "QR payment" : "Online transfer"} (manually confirmed)` : notes, printReceipt, method, { accountId: method === "card" ? cardTerminal?.accountId ?? "" : accountId, cardTerminalId: method === "card" ? cardTerminal?.id : undefined, cardReference: method === "card" ? cardReference.trim() || undefined : undefined, mobilePaymentType: method === "mobile" ? (mobileType === "qr" ? "QR" : "TRANSFER") : undefined, mixedPayments: method === "mixed" ? mixedPayments : undefined, creditRemainder: method === "mixed" && creditRemainder });
  };
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || document.querySelector('[role="dialog"], [role="listbox"]')) return;
      if (event.key === "Escape" && !frozen) { event.preventDefault(); back(); }
      if (event.key === "F10") { event.preventDefault(); complete(); }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  const customerPicker = customerPickerOpen && customerToken && onChooseCreditCustomer ? <CheckoutCustomerList
    token={customerToken} si={si} disabled={frozen} selectedId={activeCreditCustomer?.id}
    onClose={() => setCustomerPickerOpen(false)}
    onSelect={async choice => {
      if (mixedStep && method === "credit") {
        const quote = await onChooseCreditCustomer(choice, true);
        if (!quote) throw new Error("Customer validation unavailable.");
        setStagedCredit({ choice, quote });
      } else await onChooseCreditCustomer(choice);
      setCardConfirmed(false);
      setMobileConfirmed(false);
      setWarning("");
      setCustomerPickerOpen(false);
    }} /> : null;

  return (
    <div className="checkout-page pos-page checkout-refined" data-checkout-language={si ? "si" : "en"}>
      <div className="checkout-columns">
        <section className={`checkout-card checkout-details pos-bill-panel${billExpanded ? " checkout-bill-expanded" : ""}`}>
          {billDetails}
          <button type="button" className="checkout-bill-toggle" aria-expanded={billExpanded} onClick={() => setBillExpanded(previous => !previous)}>{billExpanded ? (si ? "බිල් විස්තර සඟවන්න" : "Hide bill details") : t("Bill Details")} {billExpanded ? "▴" : "▾"}</button>
          <div className="checkout-totals pos-totals">
            {exchangeTotals ? <>
              <div><span>{si ? "මුල් මුළු මුදල" : "Original total"}</span><strong>{formatMoney(exchangeTotals.originalTotal)}</strong></div>
              <div><span>{si ? "ආපසු භාරගත් වටිනාකම" : "Returned value"}</span><strong>− {formatMoney(exchangeTotals.returned)}</strong></div>
              <div><span>{si ? "මාරු කළ වටිනාකම" : "Replacement value"}</span><strong>+ {formatMoney(exchangeTotals.replacementTotal)}</strong></div>
              <div><span>{si ? "සංශෝධිත මුළු මුදල" : "Revised total"}</span><strong>{formatMoney(exchangeTotals.revisedTotal)}</strong></div>
            </> : <>
            <div><span>{t("Subtotal")}</span><strong><FinancialAmount value={String(formatMoney(subtotal))}/></strong></div>
            {Math.abs(discount - productDiscount - billDiscount - couponDiscount) < 0.005 && (productDiscount > 0 || billDiscount > 0 || couponDiscount > 0) ? <>
              {productDiscount > 0 && <div><span>{si ? "භාණ්ඩ වට්ටම්" : "Item discounts"}</span><strong>− {formatMoney(productDiscount)}</strong></div>}
              {billDiscount > 0 && <div><span>{si ? "බිල්පත් වට්ටම" : "Bill discount"}</span><strong>− {formatMoney(billDiscount)}</strong></div>}
              {couponDiscount > 0 && <div><span>{si ? "කූපන් වට්ටම" : "Coupon discount"}</span><strong>− {formatMoney(couponDiscount)}</strong></div>}
            </> : <div><span>{t("Discount")}</span><strong>− {formatMoney(discount)}</strong></div>}
            {couponCode && <div><span>{si ? "කූපනය" : "Coupon"}</span><strong>{couponCode}</strong></div>}
            <div><span>{registers ? (si ? "බදු" : "Tax") : t("Tax (demo VAT 15%)")}</span><strong><FinancialAmount value={String(formatMoney(tax))}/></strong></div>
            </>}
          </div>
          <div className="pos-grand-total checkout-total"><div className="pos-grand-total-label"><strong>{exchangeTotals ? (si ? "අමතර ගෙවීම" : "Additional payment") : t("Total Amount")}</strong></div><strong><FinancialAmount value={String(formatMoney(billTotal))}/></strong></div>
        </section>
        <section className="checkout-card checkout-payment">
          <h2><LocalAtm color="success" /> {t("Payment Method")}</h2>
          <fieldset className="checkout-method-fields" disabled={frozen}>
          <div className="checkout-methods">{methods.map(option => {
            const allowed = (!exchangeTotals || (option.id !== "mixed" && option.id !== "credit" && (previewOnly || !(cardConfirmed || mobileConfirmed) || option.id === method))) && option.id !== "voucher" && (option.id !== "credit" || Boolean(onChooseCreditCustomer)) && (!mixedStep || option.id === method || option.id === "mixed") && (!(method === "mixed" && hasConfirmed) || option.id === "mixed");
            return (
            <button type="button" key={option.id} className={`checkout-method checkout-${option.tone} ${option.id === method ? "checkout-selected" : ""}`}
              aria-pressed={option.id === method} disabled={!allowed || busy || retryPending} onClick={() => { if (allowed && option.id !== method) { if (mixedStep) { back(); return; } setCardConfirmed(false); setMobileConfirmed(false); setCustomerPickerOpen(false); setMethod(option.id as CheckoutMethod); setWarning(""); } }}>
              {option.icon}<span>{option.id === "credit" ? (si ? "ණය" : "Credit") : option.id === "mixed" ? (si ? "මිශ්‍ර ගෙවීම්" : "Mixed payment") : t(option.label)}{option.id === "voucher" && <small>{t("Coming soon")}</small>}</span>
              {option.id === method && <CheckCircle className="checkout-method-check" />}
            </button>
          );})}</div>
          {method === "cash" ? <div className="checkout-cash">
            <h3><Payments color="success" /> {t("Cash Payment")}</h3>
            <div className="checkout-cash-modes" role="group" aria-label={si ? "මුදල් ඇතුළත් කිරීම" : "Cash entry mode"}>
              <button type="button" aria-pressed={cashMode === "manual"} disabled={frozen} onClick={() => changeCashMode("manual")}>{cashMode === "manual" && <CheckCircle />}{si ? "මුදල ඇතුළත් කරන්න" : "Enter amount"}</button>
              <button type="button" aria-pressed={cashMode === "count"} disabled={frozen} onClick={() => changeCashMode("count")}>{cashMode === "count" && <CheckCircle />}{si ? "මුදල් ගණන් කරන්න" : "Count cash"}</button>
            </div>
            {cashMode === "count" ? (
              <div className="checkout-counted-amount" aria-live="polite">
                <div><span>{si ? "ගණනය කළ මුදල" : "Counted cash"}</span><strong><FinancialAmount value={String(formatMoney(countedAmount))}/></strong></div>
                <Calculate aria-hidden="true" />
              </div>
            ) : <>
              <label htmlFor="checkout-amount">{t("Amount Received")} ({si ? "රු." : "Rs."})</label>
              <TextField className="checkout-cash-amount-field" id="checkout-amount" fullWidth type="text" value={amount} placeholder="0.00" disabled={frozen}
                autoFocus={typeof window !== "undefined" && window.matchMedia("(pointer: fine) and (min-width: 761px)").matches && !frozen}
                error={!validAmount} helperText={!validAmount ? (si ? "දශම ස්ථාන දෙකක් දක්වා මුදල ඇතුළත් කරන්න." : "Enter an amount with up to two decimal places.") : undefined}
                onFocus={e => {
                  if (!frozen && /^0+(?:\.0+)?$/.test(e.currentTarget.value)) setAmount("");
                }}
                onChange={e => { setAmount(e.target.value); setWarning(""); }}
                slotProps={{ htmlInput: { inputMode: "decimal", maxLength: 16 } }} />
            </>}
            <div className="checkout-cash-actions">
              <Button variant="outlined" color="success" disabled={frozen} onClick={() => { setCashMode("manual"); setCounts({}); setAmount((Math.ceil(total * 100 - 1e-7) / 100).toFixed(2)); setWarning(""); }} startIcon={<CheckCircle />}>{t("Exact Amount")}</Button>
              <Button className="checkout-reset" variant="outlined" color="error" disabled={frozen} onClick={() => { setCounts({}); setAmount(""); setWarning(""); }} startIcon={<RestartAlt />}>{t("Reset Amount")}</Button>
            </div>
            {cashMode === "count" && <div className="checkout-denominations">{denominations.map(n => <div key={n} className={`checkout-denomination${Number(counts[n] || 0) > 0 ? " used" : ""}`}>
              <div className="checkout-denom-heading"><strong>{n.toLocaleString()} <span aria-hidden="true">×</span></strong><small>{(n * Number(counts[n] || 0)).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</small></div>
              <div className="checkout-denom-entry"><input type="text" inputMode="numeric" value={counts[n] ?? ""} placeholder="0" disabled={frozen} aria-label={si ? `${n} රුපියල් ප්‍රමාණය` : `${n} rupee denomination count`} onFocus={e => {
                // Clear a real zero; empty fields use a placeholder that
                // disappears on focus. Select nonzero counts for quick edits.
                if (/^0+$/.test(e.currentTarget.value)) updateCount(n, "");
                else e.currentTarget.select();
              }} onChange={e => updateCount(n, e.target.value)} /><button type="button" disabled={frozen || Number(counts[n] || 0) >= 999999} aria-label={si ? `${n} රුපියල් එකක් එක් කරන්න` : `Add one ${n} rupee denomination`} onClick={() => updateCount(n, String(Number(counts[n] || 0) + 1))}>+</button></div>
            </div>)}</div>}
          </div> : method === "card" ? <div className="checkout-cash checkout-card-payment">
            <h3><CreditCard color="success" /> {t("Card Payment")}</h3>
            {cardTerminal ? <>
              <div className="checkout-terminal-identity">
                <span className="checkout-terminal-icon"><CreditCard /></span>
                <div><strong>{cardTerminal.code}</strong><small>{integratedCard ? (si ? "ඒකාබද්ධ පර්යන්තය" : "Integrated terminal") : (si ? "ස්වාධීන පර්යන්තය" : "Standalone terminal")}</small></div>
                {integratedCard && <span className="checkout-terminal-unavailable"><LinkOff /> {si ? "සම්බන්ධ නැත" : "Not connected"}</span>}
              </div>
              <div className="checkout-card-charge"><span>{t("Amount to charge on terminal")}</span><strong><FinancialAmount value={String(formatMoney(total))}/></strong></div>
              {integratedCard ? <>
                <Button variant="contained" disableElevation fullWidth disabled startIcon={<Send />} className="checkout-terminal-send">{si ? "මුදල යන්ත්‍රයට යවන්න" : "Send amount to terminal"}</Button>
                <div className="checkout-terminal-message" role="status"><LinkOff /><span>{si ? "ගෙවීම් සේවාව සම්බන්ධ කර නැත. පරිපාලක අමතන්න." : "Payment provider not connected. Contact the administrator."}</span></div>
              </> : standaloneCard ? <>
                <div className="checkout-card-metadata">
                  <label htmlFor="checkout-card-ref">{t("Terminal Transaction Reference (Optional)")}
                    <TextField id="checkout-card-ref" fullWidth size="small" disabled={frozen || (mixedStep && cardConfirmed)} value={cardReference} placeholder={t("Enter reference if available")} onChange={e => { setCardReference(e.target.value); setCardConfirmed(false); setWarning(""); }} slotProps={{ htmlInput: { maxLength: 80 } }} />
                  </label>
                </div>
                <FormControlLabel className={`checkout-card-confirm checkout-card-confirm-row${cardReady ? " confirmed" : ""}`} control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} checked={cardReady} disabled={frozen || excessExternal} onChange={e => { setCardConfirmed(e.target.checked); setWarning(""); }} />} label={<span><strong>{cardReady ? (si ? "ගෙවීම තහවුරු කර ඇත" : "Payment confirmed") : (si ? "ගෙවීම තහවුරු කරන්න" : "Confirm payment")}</strong><small>{t("I confirm the terminal shows an approved payment for this amount.")}</small></span>} />
                <Button className="checkout-card-reset-small" variant="text" color="error" size="small" startIcon={<RestartAlt />} disabled={frozen || (mixedStep && cardConfirmed)} onClick={() => { setCardReference(""); setCardConfirmed(false); setWarning(""); }}>{t("Reset Card Details")}</Button>
              </> : <Alert severity="warning">{si ? "පර්යන්ත සැකසුම් වලංගු නොවේ." : "Invalid terminal configuration."}</Alert>}
            </> : <div className="checkout-terminal-empty"><CreditCard /><strong>{si ? "කාඩ් පර්යන්තයක් අනුයුක්ත කර නැත" : "No card terminal assigned"}</strong><small>{si ? "පරිපාලක අමතන්න හෝ වෙනත් ගෙවීමේ ක්‍රමයක් භාවිත කරන්න." : "Contact the administrator or use another payment method."}</small></div>}
          </div> : method === "mixed" ? <div className="checkout-cash">
            <div className="checkout-card-charge"><span>{t("Amount to Pay")}</span><strong><FinancialAmount value={String(formatMoney(billTotal))}/></strong></div>
            <div className="checkout-mixed-overview" aria-live="polite"><span>{si ? "වෙන් කළ මුදල" : "Allocated Amount"}<strong><FinancialAmount value={String(formatMixedMoney(mixedTotal + (creditAllocation?.amount ?? 0)))}/></strong></span><span className={unallocated === 0 ? "settled" : "pending"}>{t("Remaining to pay")}<strong><FinancialAmount value={String(formatMixedMoney(unallocated))}/></strong></span></div>
            {mixedMethods.map(({ id, label }) => {
              const line = mixedPayments.find(row => row.method === id);
              const unavailable = id === "CARD" ? !standaloneCard : id === "MOBILE" ? !accountId : false;
              const editableAmount = id !== "CASH" && !unavailable && !frozen && (Boolean(line) || unallocated > 0);
              const canOpen = !frozen && !unavailable && (Boolean(line) || unallocated > 0);
              const open = () => openMixedStep(id === "CASH" ? "cash" : id === "CARD" ? "card" : "mobile");
              return <div key={id} className={`checkout-mixed-method-wrap integrated${line ? " is-confirmed" : ""}${!canOpen ? " is-unavailable" : ""}`} onClick={event => { if (canOpen && event.target === event.currentTarget) open(); }}>
                <button type="button" className="checkout-mixed-method-row" disabled={!canOpen} onClick={open}>
                  <span className="checkout-terminal-icon">{id === "CASH" ? <Payments /> : id === "CARD" ? <CreditCard /> : <PhoneAndroid />}</span>
                  <span className="checkout-mixed-method-label"><strong>{t(label)}</strong><small>{line ? (si ? "තහවුරු කර ඇත" : "Confirmed") : unavailable ? (si ? "ලබා ගත නොහැක" : "Unavailable") : (si ? "ගෙවීම එක් කරන්න" : "Add payment")}</small></span>
                  {!editableAmount && <strong><FinancialAmount value={String(formatMoney(Number(line?.amount ?? 0)))}/></strong>}
                </button>
                {editableAmount && <TextField size="small" value={mixedDraftAmounts[id]} placeholder={(line ? Number(line.amount) : unallocated / 10000).toFixed(2)}
                  onFocus={cancelAutoNavigation} onBlur={cancelAutoNavigation}
                  onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); cancelAutoNavigation(); const draft = event.currentTarget.querySelector("input")?.value ?? mixedDraftAmounts[id]; if (validMixedAmount.test(draft) && Number(draft) > 0 && Number.isSafeInteger(paymentUnits(Number(draft)))) openMixedStep(id === "CARD" ? "card" : "mobile", draft); } }}
                  onChange={event => { const draft = event.target.value; cancelAutoNavigation(); setMixedDraftAmounts(previous => ({ ...previous, [id]: draft })); setWarning(""); if (validMixedAmount.test(draft) && Number(draft) > 0 && Number.isSafeInteger(paymentUnits(Number(draft)))) { navigationTimer.current = setTimeout(() => { navigationTimer.current = null; latestMixedOpen.current(id === "CARD" ? "card" : "mobile", draft); }, 1200); } }}
                  slotProps={{htmlInput:{inputMode:"decimal",maxLength:20,"aria-label":`${t(label)} ${si ? "මුදල" : "amount"}`}}} />}
                <button type="button" tabIndex={-1} aria-label={si ? "ගෙවීම විවෘත කරන්න" : "Open payment"} className="checkout-mixed-end-icon" disabled={!canOpen} onClick={open}>{line ? <CheckCircle color="success" /> : <ChevronRight />}</button>
              </div>;
            })}
            <button type="button" className={`checkout-mixed-method-row${creditAllocation ? " is-confirmed" : ""}`} disabled={frozen || !onChooseCreditCustomer || !mixedPayments.length || (!creditAllocation && unallocated <= 0)} onClick={() => openMixedStep("credit")}>
              <span className="checkout-terminal-icon"><AccountBalanceWallet /></span><span className="checkout-mixed-method-label"><strong>{si ? "ණය" : "Credit"}</strong><small>{creditAllocation ? customer : (si ? "ඉතිරි මුදල ණයට" : "Remaining balance on credit")}</small></span>
              <strong><FinancialAmount value={String(formatMixedMoney(creditAllocation?.amount ?? 0))}/></strong>{creditAllocation ? <CheckCircle color="success" /> : <ChevronRight />}
            </button>
            {previewPayout > 0 && <div className="checkout-card-due"><span>{si ? "ආපසු ලබා දිය යුතු මුදල්" : "Cash to return"}</span><strong><FinancialAmount value={String(formatMixedMoney(previewPayout))}/></strong></div>}
            {mixedPayments.some(line => line.method === "CASH" && Number(line.tendered) > Number(line.amount)) && <div className="checkout-card-due"><span>{t("Change")}</span><strong><FinancialAmount value={String(formatMoney(mixedPayments.filter(line => line.method === "CASH").reduce((sum,line) => sum + Number(line.tendered ?? line.amount) - Number(line.amount),0)))}/></strong></div>}
          </div> : method === "credit" ? <div className="checkout-cash checkout-credit-payment">
            <div className="checkout-card-charge"><span>{si ? "ණයට ලබා දෙන මුදල" : "Credit Amount"}</span><strong><FinancialAmount value={String(formatMoney(total))}/></strong></div>
            <div className="checkout-terminal-identity">
              <span className="checkout-terminal-icon"><PersonOutlined /></span>
              <div><strong>{activeCreditCustomer ? (stagedCredit?.choice.name ?? customer) : (si ? "පාරිභෝගිකයා" : "Customer")}</strong><small>{activeCreditCustomer ? ((stagedCredit ? stagedCredit.choice.phone : creditCustomerPhone) || (si ? "ලියාපදිංචි පාරිභෝගිකයා" : "Registered customer")) : (si ? "පාරිභෝගිකයෙකු තෝරා නැත" : "No customer selected")}</small></div>
              {onChooseCreditCustomer && <Button className="checkout-credit-customer-choose" color="success" variant="outlined" size="small" disabled={frozen} aria-expanded={customerPickerOpen} onClick={() => setCustomerPickerOpen(value => !value)} sx={{textTransform:"none", flexShrink:0}}>{activeCreditCustomer ? (si ? "වෙනස් කරන්න" : "Change") : (si ? "තෝරන්න" : "Select")}</Button>}
            </div>
            {customerPicker}
            <div className={activeCreditCustomer?.creditEnabled && (unlimitedCredit || total <= creditAvailable) ? "checkout-terminal-identity" : "checkout-terminal-message"} role="status">
              {activeCreditCustomer?.creditEnabled && (unlimitedCredit || total <= creditAvailable) ? <CheckCircle color="success" /> : <InfoOutlined />}
              <div style={{display:"grid",gap:4,minWidth:0}}>
                <strong>{!activeCreditCustomer ? (si ? "පාරිභෝගිකයෙකු තෝරන්න" : "Customer required") : !activeCreditCustomer.creditEnabled ? (si ? "ණය පහසුකම අක්‍රීයයි" : "Credit disabled") : !unlimitedCredit && total > creditAvailable ? (si ? "ණය සීමාව ප්‍රමාණවත් නැත" : "Insufficient available credit") : (si ? "ණය පහසුකම සක්‍රීයයි" : "Credit enabled")}</strong>
                <small>{!activeCreditCustomer ? (si ? "ණය පහසුකම ඇති පාරිභෝගිකයෙකු තෝරන්න." : "Select a registered customer eligible for credit.") : !activeCreditCustomer.creditEnabled ? (si ? "මෙම පාරිභෝගිකයාට ණය පහසුකම නැත." : "Credit sales are unavailable for this customer.") : `${si ? "පවතින ණය සීමාව" : "Available credit"}: ${unlimitedCredit ? (si ? "සීමාවක් නැත" : "Unlimited") : formatMoney(creditAvailable)}`}</small>
              </div>
            </div>
          </div> : <div className="checkout-cash checkout-mobile-payment">
            <h3><PhoneAndroid color="success" /> {t("Mobile Payment")}</h3>
            <div className="checkout-card-charge"><span>{t("Amount to Pay")}</span><strong><FinancialAmount value={String(formatMoney(total))}/></strong></div>
            <div className="checkout-mobile-types checkout-mobile-types-refined">
              <button type="button" aria-pressed={mobileType === "qr"} className={mobileType === "qr" ? "is-active" : ""} disabled={frozen} onClick={() => { if (mobileType !== "qr") { setMobileType("qr"); setMobileConfirmed(false); setWarning(""); } }}><QrCode2 /><span>{t("QR Payment")}</span>{mobileType === "qr" && <CheckCircle className="checkout-mobile-type-check" />}</button>
              <button type="button" aria-pressed={mobileType === "transfer"} className={mobileType === "transfer" ? "is-active" : ""} disabled={frozen} onClick={() => { if (mobileType !== "transfer") { setMobileType("transfer"); setMobileConfirmed(false); setWarning(""); } }}><AccountBalance /><span>{t("Online Transfer")}</span>{mobileType === "transfer" && <CheckCircle className="checkout-mobile-type-check" />}</button>
            </div>
            <div className="checkout-mobile-inline-details">
              {mobileType === "qr" && mobilePayment?.qrImage ? <div className="checkout-mobile-qr-inline"><img src={mobilePayment.qrImage} alt={si ? "වෙළඳසැලේ ගෙවීම් QR කේතය" : "Merchant payment QR"} /><strong>{mobilePayment.holder}</strong><small>{si ? "QR කේතය ස්කෑන් කර ඉහත මුදල ගෙවන්න." : "Scan the QR code and pay the amount above."}</small></div>
                : mobileType === "transfer" && mobilePayment ? <div className="checkout-mobile-bank-inline">
                  <div className="checkout-mobile-bank-heading"><span className="checkout-terminal-icon"><AccountBalance /></span><strong>{mobilePayment.bankName}</strong></div>
                  <dl><dt>{si ? "ගිණුමේ නම" : "Account holder"}</dt><dd>{mobilePayment.holder}</dd><dt>{si ? "ගිණුම් අංකය" : "Account number"}</dt><dd className="checkout-mobile-bank-number">{mobilePayment.accountNumber}</dd><dt>{si ? "ශාඛාව" : "Branch"}</dt><dd>{mobilePayment.branch}</dd></dl>
                </div> : <div className="checkout-terminal-message" role="status"><LinkOff /><span>{mobileType === "qr" ? (si ? "QR ගෙවීම් කේතය සකසා නැත. පරිපාලක අමතන්න." : "Merchant QR not configured. Contact the administrator.") : (si ? "බැංකු ගිණුම අනුයුක්ත කර නැත හෝ විස්තර අසම්පූර්ණයි." : "Receiving bank account not assigned or details incomplete.")}</span></div>}
            </div>
            <FormControlLabel className={`checkout-card-confirm checkout-card-confirm-row${mobileReady ? " confirmed" : ""}`} control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} checked={mobileReady} disabled={frozen || !mobileAvailable || excessExternal} onChange={e => { setMobileConfirmed(e.target.checked); setWarning(""); }} />} label={<span><strong>{mobileReady ? (si ? "ගෙවීම තහවුරු කර ඇත" : "Payment confirmed") : (si ? "ගෙවීම තහවුරු කරන්න" : "Confirm payment")}</strong><small>{t("I confirm this payment has been received and verified.")}</small></span>} />
          </div>}
          </fieldset>
        </section>
        <section className="checkout-card checkout-summary">
          <div className="checkout-summary-content">
          <h2 className="checkout-summary-title"><ReceiptLong /> {t("Payment Summary")}</h2>
          <div className="checkout-summary-body">
          <div className="checkout-summary-row checkout-summary-payable"><span>{exchangeTotals ? (si ? "අමතර ගෙවීම" : "Additional payment") : t("Total Amount")}</span><strong><FinancialAmount value={String(formatMoney(total))}/></strong></div>
          <div className="checkout-summary-row checkout-summary-received"><span>{t("Amount Received")}</span><strong><FinancialAmount value={String(method === "mixed" ? formatMixedMoney(mixedTotal) : formatMoney(method === "credit" ? 0 : method === "mobile" ? (mobileReady ? total : 0) : method === "card" ? (cardReady ? total : 0) : (validAmount ? received : 0)))}/></strong></div>
          {method === "mixed" ? <div className={`checkout-change ${!Number.isSafeInteger(mixedTotal) || unallocated < 0 ? "checkout-status-error" : canComplete ? "checkout-status-ready" : "checkout-status-pending"}`} aria-live="polite">
            <strong>{!Number.isSafeInteger(mixedTotal) ? (si ? "වලංගු නොවන මුදල" : "Invalid amount") : t(unallocated < 0 ? "Overpayment" : "Remaining to pay")}</strong>
            <strong><FinancialAmount value={String(Number.isSafeInteger(mixedTotal) ? formatMixedMoney(Math.abs(unallocated)) : "—")}/></strong>
          </div> : <div id={method === "cash" ? "checkout-cash-status" : undefined} className={`checkout-change ${method === "card" || method === "mobile" ? "checkout-card-status " : ""}${method === "cash" && !validAmount ? "checkout-status-error" : (method === "cash" ? validAmount && received >= total : canComplete) ? "checkout-status-ready" : "checkout-status-pending"}`} aria-live="polite"><strong>{method === "credit" ? (si ? "ගෙවීමට ඇති මුදල" : "Amount due") : method === "mobile" ? t("Payment Status") : method === "card" ? t("Card Status") : (!validAmount ? (si ? "වලංගු නොවන මුදල" : "Invalid amount") : received < total ? (si ? "ගෙවීමට ඉතිරි මුදල" : "Remaining to pay") : t("Change"))}</strong><strong>{method === "credit" ? formatMoney(total) : method === "mobile" ? (!mobileAvailable ? (si ? "ගෙවීම් පහසුකම නොමැත" : "Payment unavailable") : mobileReady ? t("Manually confirmed") : t("Awaiting verification")) : method === "card" ? (!cardTerminal ? (si ? "පර්යන්තයක් නොමැත" : "No terminal assigned") : integratedCard ? (si ? "සම්බන්ධ නැත" : "Not connected") : cardReady ? (si ? "තහවුරු කර ඇත" : "Manually confirmed") : t("Awaiting confirmation")) : !validAmount ? "—" : formatMoney(received < total ? Math.round((total - received) * 100) / 100 : change)}</strong></div>}
          <div className="checkout-receipt-options">
            <div className="checkout-receipt-heading">{t("Receipt Options")}</div>
            <FormControlLabel control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} checked={printReceipt} disabled={frozen} onChange={e => setPrintReceipt(e.target.checked)} />} label={<span><Print fontSize="small" /> {t("Print receipt")}</span>} />
            <details><summary>{si ? "වෙනත් බිල්පත් විකල්ප" : "Other receipt options"}</summary>
            <FormControlLabel control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} disabled />} label={<span><PictureAsPdf fontSize="small" /> {t("Save Receipt as PDF")} <small>{t("(coming soon)")}</small></span>} />
            <FormControlLabel control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} disabled />} label={<span><Email fontSize="small" /> {t("Email Receipt")} <small>{t("(not connected)")}</small></span>} />
            <FormControlLabel control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} disabled />} label={<span><Sms fontSize="small" /> {t("Send Receipt via SMS")} <small>{t("(not connected)")}</small></span>} />
            </details>
          </div>
          <div className="checkout-notes">
            <label htmlFor="checkout-notes"><EditNote aria-hidden="true" /><span>{si ? "සටහන්" : "Notes"} <small>{si ? "(අවශ්‍ය නම්)" : "(Optional)"}</small></span></label>
            <TextField id="checkout-notes" fullWidth multiline minRows={1} maxRows={4} disabled={frozen} placeholder={si ? "සටහනක් එක් කරන්න..." : "Add a note..."} value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
          {excessExternal && <Alert severity="warning">{si ? "ඉතිරි බිල් මුදල" : "Remaining bill balance"}: {formatMixedMoney(stepAvailable)} · {si ? "ආපසු ලබා දිය යුතු මුදල" : "Potential cash payout"}: {formatMixedMoney(paymentUnits(total) - stepAvailable)}. {si ? "මෙම ගෙවීම අය නොකරන්න." : "Do not collect this payment until cash payout is enabled."}</Alert>}
          {warning && (exchangeTotals || method === "mixed" || hasConfirmed || !canComplete) && warning !== settlementReason && <Alert severity="warning" role="alert">{t(warning)}</Alert>}
          {paymentError && <Alert severity="error">{paymentError}</Alert>}
          </div>
          </div>
          <div className="checkout-settlement">
            {busy ? <div className="checkout-settlement-message" role="status">{si ? "ගනුදෙනුව සකසමින් පවතී…" : "Processing payment…"}</div> : retryPending ? <div className="checkout-settlement-message pending" role="status">{si ? "එම ගනුදෙනුව නැවත පරීක්ෂා කරන්න." : "Payment status uncertain. Retry the same sale."}</div> : settlementReason && <div className="checkout-settlement-message pending" id="checkout-blocked-reason">{settlementReason}</div>}
            <button type="button" className="checkout-complete pos-pay-button" aria-keyshortcuts="F10" aria-describedby={!busy && !retryPending ? settlementReason ? "checkout-blocked-reason" : method === "cash" && !canComplete ? "checkout-cash-status" : undefined : undefined} disabled={busy || (!canComplete && !retryPending)} onClick={complete}><CheckCircle /> {busy ? (si ? "සකසමින්…" : "Processing…") : retryPending ? (si ? "නැවත පරීක්ෂා කරන්න" : "Retry sale") : mixedStep ? (method === "cash" ? (si ? "මුදල තහවුරු කරන්න" : "Confirm Amount") : method === "credit" ? (si ? "ණය තහවුරු කරන්න" : "Confirm Credit") : (si ? "ගෙවීම තහවුරු කරන්න" : "Confirm Payment")) : exchangeTotals ? (si ? "ගනුදෙනුව අවසන් කරන්න" : "Complete exchange") : t("Complete Sale (F10)").replace(/\s*\(F10\)$/, "")} <kbd>F10</kbd></button>
            <button type="button" className="checkout-cancel" aria-keyshortcuts="Escape" disabled={frozen} onClick={back}><ArrowBack /> {mixedStep ? (si ? "මිශ්‍ර ගෙවීම් වෙත" : "Back to Mixed Payment") : exchangeTotals ? (si ? "මාරුවට ආපසු" : "Back to exchange") : t("Back to Bill (Esc)").replace(/\s*\(Esc\)$/, "")} <kbd>Esc</kbd></button>
          </div>
        </section>
      </div>
      <Dialog open={confirmCountMode && !frozen} onClose={() => setConfirmCountMode(false)}
        container={() => document.querySelector<HTMLElement>(".pos-themed-root") ?? document.body}
        fullWidth maxWidth="xs" aria-labelledby="checkout-count-switch-title" aria-describedby="checkout-count-switch-description"
        slotProps={{ paper: { className: `pos-dialog checkout-count-switch-dialog${si ? " checkout-count-switch-si" : ""}` } }}>
        <DialogTitle id="checkout-count-switch-title">
          <span className="checkout-count-switch-icon"><Calculate aria-hidden="true" /></span>
          <span className="checkout-count-switch-heading">{si ? "මුදල් ගණන් කරන්න" : "Switch to cash counting"}</span>
          <IconButton className="checkout-count-switch-close" aria-label={si ? "වසන්න" : "Close"} onClick={() => setConfirmCountMode(false)}><Close fontSize="small" /></IconButton>
        </DialogTitle>
        <DialogContent>
          <p id="checkout-count-switch-description">{si ? "දැනට ඇතුළත් කර ඇති මුදල ඉවත් කර මුදල් ගණන් කිරීම ආරම්භ කරන්නද?" : "Clear the entered amount and start counting cash?"}</p>
          <div className="checkout-count-switch-amount">
            <span>{si ? "ඇතුළත් කළ මුදල" : "Entered amount"}</span>
            <strong><FinancialAmount value={String(validCashAmount.test(amount) && validAmount ? formatMoney(Number(amount)) : (si ? "වලංගු නොවන මුදල" : "Invalid amount"))}/></strong>
          </div>
        </DialogContent>
        <DialogActions>
          <Button autoFocus variant="outlined" className="checkout-count-switch-cancel" startIcon={<Close />} onClick={() => setConfirmCountMode(false)}>{t("Cancel")}</Button>
          <Button variant="outlined" className="checkout-count-switch-confirm" startIcon={<CheckCircle />} onClick={() => changeCashMode("count", true)}>{si ? "ගණන් කරන්න" : "Start counting"}</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
