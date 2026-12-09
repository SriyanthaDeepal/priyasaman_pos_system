import PosDropdown from "../../components/common/PosDropdown";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowBack, CheckCircle, CreditCard, LocalAtm, Payments, PhoneAndroid, Print, PictureAsPdf, Email, Sms, Redeem, AccountBalanceWallet, SwapHoriz, RestartAlt, QrCode2, AccountBalance, ReceiptLong, Calculate, Close, EditNote, RadioButtonUnchecked, Send, LinkOff } from "@mui/icons-material";
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField } from "@mui/material";
import "./PaymentCheckout.css";

export type CheckoutItem = { id: number | string; name: string; emoji: string; thumbnailId?: string; quantity: number; price: number; unit: string };
import type { CheckoutRequest, PaymentAccount, Quote, Register, AssignedCardTerminal } from "../../retailApi";

export type PaymentSetup = { accountId: string; cardTerminalId?: string; cardReference?: string; mixedPayments?: CheckoutRequest["payments"]; creditRemainder?: boolean };
export type MixedPaymentDraft = Record<CheckoutRequest["payments"][number]["method"], string>;
export type CheckoutMethod = "cash" | "card" | "mobile" | "credit" | "mixed";

type Props = {
  language?: "EN" | "SI";
  itemCount: number;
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
  registers?: Register[];
  paymentAccounts?: PaymentAccount[];
  cardTerminal?: AssignedCardTerminal | null;
  creditCustomer?: Quote["customer"];
  onChooseCreditCustomer?: (draft?: MixedPaymentDraft) => void;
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
  "Reset Payment Details": "මුල් තත්වයට",
  "Payment Summary": "ගෙවීම් සාරාංශය",
  "Payment Status": "ගෙවීමේ තත්වය",
  "Card Status": "කාඩ් ගෙවීමේ තත්වය",
  "Change": "ඉතිරි මුදල",
  "Manually confirmed": "තහවුරු කළා",
  "Awaiting verification": "පරීක්ෂා කිරීමට ඇත",
  "Terminal confirmed": "කාඩ් ගෙවීම තහවුරුයි",
  "Awaiting confirmation": "තහවුරු කිරීමට ඇත",
  "Receipt Options": "බිල්පත් විකල්ප",
  "Show receipt to print": "බිල මුද්‍රණය කරන්න",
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

export default function PaymentCheckout({ language = "EN", itemCount, billDetails, couponCode, productDiscount, billDiscount, couponDiscount, subtotal, discount, tax, total, customer, onBack, onComplete, registers, paymentAccounts, cardTerminal, creditCustomer, onChooseCreditCustomer, mixedDraft, resumeCredit, busy, retryPending, paymentError }: Props) {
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
  const [cardNetwork, setCardNetwork] = useState("");
  const [cardReference, setCardReference] = useState("");
  const [cardConfirmed, setCardConfirmed] = useState(false);
  const [mobileType, setMobileType] = useState<"qr" | "transfer">("qr");
  const [mobileDisplayOpen, setMobileDisplayOpen] = useState(false);
  const [mobileConfirmed, setMobileConfirmed] = useState(false);
  const [mixedAmounts, setMixedAmounts] = useState<MixedPaymentDraft>(mixedDraft ?? { CASH: "", CARD: "", MOBILE: "" });
  const [mixedConfirmed, setMixedConfirmed] = useState(false);
  const [creditRemainder, setCreditRemainder] = useState(Boolean(mixedDraft));
  const [notes, setNotes] = useState("");
  const [printReceipt, setPrintReceipt] = useState(true);
  const [warning, setWarning] = useState("");
  const [accountId, setAccountId] = useState(() => paymentAccounts?.length === 1 ? paymentAccounts[0].id : "");
  const received = cashMode === "count" ? countedAmount : amount.trim() === "" ? 0 : Number(amount);
  const validAmount = Number.isFinite(received) && received >= 0
    && Number.isSafeInteger(Math.round(received * 100))
    && (cashMode === "count" || amount === "" || validCashAmount.test(amount));
  const integratedCard = cardTerminal?.mode === 'INTEGRATED';
  const standaloneCard = cardTerminal?.mode === 'STANDALONE';
  // No provider adapter is installed. Never interpret manual input as a verified integrated payment.
  const cardReady = Boolean(standaloneCard && cardConfirmed);
  const creditAvailable = Number(creditCustomer?.availableCredit ?? 0);
  const unlimitedCredit = creditCustomer?.creditEnabled === true && creditCustomer.availableCredit === null;
  const validSplitInputs = Object.values(mixedAmounts).every(value => value === "" || (validMixedAmount.test(value) && Number.isSafeInteger(paymentUnits(Number(value)))));
  const mixedPayments = mixedMethods.flatMap(({ id }) => {
    const amount = mixedAmounts[id];
    return validMixedAmount.test(amount) && Number(amount) > 0 && Number.isSafeInteger(paymentUnits(Number(amount)))
      ? [{ method: id, amount, accountId: id === "CASH" ? undefined : id === "CARD" ? cardTerminal?.accountId : accountId, cardTerminalId: id === "CARD" ? cardTerminal?.id : undefined }]
      : [];
  });
  const mixedTotal = mixedPayments.reduce((sum, line) => sum + paymentUnits(Number(line.amount)), 0);
  const mixedRemaining = paymentUnits(total) - mixedTotal;
  const hasMixedNonCash = mixedPayments.some(line => line.method !== "CASH");
  const creditCoversRemainder = Boolean(creditCustomer?.creditEnabled && (unlimitedCredit || mixedRemaining <= paymentUnits(creditAvailable)));
  const mixedSettlementReady = creditRemainder
    ? mixedPayments.length > 0 && mixedRemaining > 0 && creditCoversRemainder
    : mixedPayments.length >= 2 && mixedRemaining === 0;
  const mixedReady = mixedSettlementReady && (!hasMixedNonCash || mixedConfirmed)
    && validSplitInputs && Number.isSafeInteger(mixedTotal)
    && (!mixedPayments.some(line => line.method === "CARD") || standaloneCard)
    && (!mixedPayments.some(line => line.method === "MOBILE") || !registers || Boolean(accountId));
  const allocateRemaining = (id: keyof MixedPaymentDraft) => {
    if (frozen || !validSplitInputs || !Number.isSafeInteger(mixedTotal) || mixedRemaining <= 0) return;
    const units = paymentUnits(Number(mixedAmounts[id] || 0)) + mixedRemaining;
    if (!Number.isSafeInteger(units)) return;
    setMixedAmounts(previous => ({ ...previous, [id]: (units / 10000).toFixed(4).replace(/\.?0+$/, "") }));
    setMixedConfirmed(false);
    setWarning("");
  };
  const formatMixedMoney = (units: number) => `${si ? "රු." : "Rs."} ${(units / 10000).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  const accountRequired = Boolean(registers && total > 0 && (method === "mobile" || (method === "mixed" && mixedPayments.some(line => line.method === "MOBILE"))));
  const canComplete = itemCount > 0 && (!accountRequired || Boolean(accountId)) && (method === "credit" ? Boolean(creditCustomer?.creditEnabled && (unlimitedCredit || total <= creditAvailable))
    : method === "mixed" ? mixedReady : method === "mobile" ? mobileConfirmed : method === "card" ? Boolean(cardTerminal && cardReady) : validAmount && received >= total);
  const change = method === "cash" && validAmount ? Math.max(0, Math.round((received - total) * 100) / 100) : 0;
  const blockedReason = canComplete || retryPending ? "" :
    (method === "card" || method === "mixed" && mixedPayments.some(line => line.method === "CARD")) && !cardTerminal ? (si ? "කාඩ් පර්යන්තයක් අනුයුක්ත කර නැත. පරිපාලක අමතන්න." : "No assigned card terminal. Contact the administrator.") :
    integratedCard && (method === "card" || method === "mixed" && mixedPayments.some(line => line.method === "CARD")) ? (si ? "කාඩ් ගෙවීම් සේවාව සම්බන්ධ කර නැත." : "Integrated card payment provider is not connected.") :
    accountRequired && !accountId ? (si ? "ගෙවීම් ගිණුම තෝරන්න." : "Select the payment account.") :
    method === "cash" ? (!validAmount ? (si ? "දශම ස්ථාන දෙකක් දක්වා වලංගු මුදලක් ඇතුළත් කරන්න." : "Enter a valid cash amount with up to two decimal places.") : t("Enter a valid cash amount that covers the total.")) :
    method === "mixed" ? (!validSplitInputs || !Number.isSafeInteger(mixedTotal) ? (si ? "වලංගු ගෙවීම් මුදල් ඇතුළත් කරන්න." : "Enter valid payment amounts.") : mixedRemaining < 0 ? t("Overpayment") : creditRemainder && !mixedSettlementReady ? t("Enter a partial payment and confirm the customer can use credit for the balance.") : hasMixedNonCash && !mixedConfirmed ? (si ? "මුදල් නොවන ගෙවීම් ලැබී ඇති බව තහවුරු කරන්න." : "Confirm that the non-cash payments have been received.") : t("Use at least two methods, match the bill total, and confirm the non-cash payments.")) :
    method === "credit" ? (!creditCustomer?.creditEnabled ? t("Select a customer with credit enabled.") : (si ? "පවතින ණය සීමාව ප්‍රමාණවත් නැත." : "The available credit is insufficient.")) :
    method === "card" ? t("Confirm that the external card terminal approved the payment.") :
    t("Confirm that the QR or online transfer payment has been received.");
  // The summary already shows the ordinary cash balance and invalid cash
  // input has inline feedback. Keep additional explanations for requirements
  // that cannot be inferred from the displayed balance.
  const settlementReason = method === "cash" && itemCount > 0 ? "" : blockedReason;

  const complete = () => {
    if (busy) return;
    if (!canComplete && !retryPending) {
      // Explicit keyboard attempts still receive a reason, even when the
      // ordinary insufficient-cash hint is omitted from the footer.
      setWarning(blockedReason || (si ? "බිල පරීක්ෂා කරන්න." : "Review the bill."));
      return;
    }
    onComplete(method === "credit" ? 0 : method === "cash" ? received : total, method === "card" ? `${cardNetwork ? `Card ${cardNetwork}${notes ? " | " : ""}` : ""}${notes}` : method === "mobile" ? `${notes}${notes ? " | " : ""}${mobileType === "qr" ? "QR payment" : "Online transfer"} (manually confirmed)` : notes, printReceipt, method, { accountId: method === "card" ? cardTerminal?.accountId ?? "" : accountId, cardTerminalId: method === "card" ? cardTerminal?.id : undefined, cardReference: method === "card" ? cardReference.trim() || undefined : undefined, mixedPayments: method === "mixed" ? mixedPayments : undefined, creditRemainder: method === "mixed" && creditRemainder });
  };
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || document.querySelector('[role="dialog"], [role="listbox"]')) return;
      if (event.key === "Escape" && !frozen) { event.preventDefault(); onBack(); }
      if (event.key === "F10") { event.preventDefault(); complete(); }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  return (
    <div className="checkout-page pos-page checkout-refined">
      <div className="checkout-columns">
        <section className={`checkout-card checkout-details pos-bill-panel${billExpanded ? " checkout-bill-expanded" : ""}`}>
          {billDetails}
          <button type="button" className="checkout-bill-toggle" aria-expanded={billExpanded} onClick={() => setBillExpanded(previous => !previous)}>{billExpanded ? (si ? "බිල් විස්තර සඟවන්න" : "Hide bill details") : t("Bill Details")} {billExpanded ? "▴" : "▾"}</button>
          <div className="checkout-totals pos-totals">
            <div><span>{t("Subtotal")}</span><strong>{formatMoney(subtotal)}</strong></div>
            {Math.abs(discount - productDiscount - billDiscount - couponDiscount) < 0.005 && (productDiscount > 0 || billDiscount > 0 || couponDiscount > 0) ? <>
              {productDiscount > 0 && <div><span>{si ? "භාණ්ඩ වට්ටම්" : "Item discounts"}</span><strong>− {formatMoney(productDiscount)}</strong></div>}
              {billDiscount > 0 && <div><span>{si ? "බිල්පත් වට්ටම" : "Bill discount"}</span><strong>− {formatMoney(billDiscount)}</strong></div>}
              {couponDiscount > 0 && <div><span>{si ? "කූපන් වට්ටම" : "Coupon discount"}</span><strong>− {formatMoney(couponDiscount)}</strong></div>}
            </> : <div><span>{t("Discount")}</span><strong>− {formatMoney(discount)}</strong></div>}
            {couponCode && <div><span>{si ? "කූපනය" : "Coupon"}</span><strong>{couponCode}</strong></div>}
            <div><span>{registers ? (si ? "බදු" : "Tax") : t("Tax (demo VAT 15%)")}</span><strong>{formatMoney(tax)}</strong></div>
          </div>
          <div className="pos-grand-total checkout-total"><div className="pos-grand-total-label"><strong>{t("Total Amount")}</strong></div><strong>{formatMoney(total)}</strong></div>
        </section>
        <section className="checkout-card checkout-payment">
          <h2><LocalAtm color="success" /> {t("Payment Method")}</h2>
          <fieldset className="checkout-method-fields" disabled={frozen}>
          <div className="checkout-methods">{methods.map(option => {
            const allowed = option.id !== "voucher" && (option.id !== "credit" || Boolean(onChooseCreditCustomer));
            return (
            <button type="button" key={option.id} className={`checkout-method checkout-${option.tone} ${option.id === method ? "checkout-selected" : ""}`}
              aria-pressed={option.id === method} disabled={!allowed || busy || retryPending} onClick={() => { if (allowed && option.id !== method) { setCardConfirmed(false); setMobileConfirmed(false); setMixedConfirmed(false); setMethod(option.id as CheckoutMethod); setWarning(""); } }}>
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
                <div><span>{si ? "ගණනය කළ මුදල" : "Counted cash"}</span><strong>{formatMoney(countedAmount)}</strong></div>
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
              <div className="checkout-card-charge"><span>{t("Amount to charge on terminal")}</span><strong>{formatMoney(total)}</strong></div>
              {integratedCard ? <>
                <Button variant="contained" disableElevation fullWidth disabled startIcon={<Send />} className="checkout-terminal-send">{si ? "මුදල යන්ත්‍රයට යවන්න" : "Send amount to terminal"}</Button>
                <div className="checkout-terminal-message" role="status"><LinkOff /><span>{si ? "ගෙවීම් සේවාව සම්බන්ධ කර නැත. පරිපාලක අමතන්න." : "Payment provider not connected. Contact the administrator."}</span></div>
              </> : standaloneCard ? <>
                <div className="checkout-card-metadata">
                  <label htmlFor="checkout-card-network">{t("Card Type")} ({si ? "අවශ්‍ය නම්" : "Optional"})
                    <PosDropdown id="checkout-card-network" disabled={frozen} value={cardNetwork} onChange={e => { if (!frozen) { setCardNetwork(e.target.value); setCardConfirmed(false); setWarning(""); } }}>
                      <option value="">{si ? "සඳහන් කර නැත" : "Not specified"}</option><option>Visa</option><option>Mastercard</option><option value="Other card">{t("Other card")}</option>
                    </PosDropdown>
                  </label>
                  <label htmlFor="checkout-card-ref">{t("Terminal Transaction Reference (Optional)")}
                    <TextField id="checkout-card-ref" fullWidth size="small" disabled={frozen} value={cardReference} placeholder={t("Enter reference if available")} onChange={e => { setCardReference(e.target.value); setCardConfirmed(false); setWarning(""); }} slotProps={{ htmlInput: { maxLength: 80 } }} />
                  </label>
                </div>
                <FormControlLabel className={`checkout-card-confirm checkout-card-confirm-row${cardReady ? " confirmed" : ""}`} control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} checked={cardReady} disabled={frozen} onChange={e => { setCardConfirmed(e.target.checked); setWarning(""); }} />} label={<span><strong>{cardReady ? (si ? "ගෙවීම තහවුරු කර ඇත" : "Payment confirmed") : (si ? "ගෙවීම තහවුරු කරන්න" : "Confirm payment")}</strong><small>{t("I confirm the terminal shows an approved payment for this amount.")}</small></span>} />
                <Button className="checkout-card-reset-small" variant="text" color="error" size="small" startIcon={<RestartAlt />} disabled={frozen} onClick={() => { setCardNetwork(""); setCardReference(""); setCardConfirmed(false); setWarning(""); }}>{t("Reset Card Details")}</Button>
              </> : <Alert severity="warning">{si ? "පර්යන්ත සැකසුම් වලංගු නොවේ." : "Invalid terminal configuration."}</Alert>}
            </> : <div className="checkout-terminal-empty"><CreditCard /><strong>{si ? "කාඩ් පර්යන්තයක් අනුයුක්ත කර නැත" : "No card terminal assigned"}</strong><small>{si ? "පරිපාලක අමතන්න හෝ වෙනත් ගෙවීමේ ක්‍රමයක් භාවිත කරන්න." : "Contact the administrator or use another payment method."}</small></div>}
          </div> : method === "mixed" ? <div className="checkout-cash">
            <h3><SwapHoriz color="success" /> {t("Mixed Payment")}</h3>
            <p className="checkout-mixed-help">{t(onChooseCreditCustomer ? "Split the payment or put the remaining balance on credit." : "Cash, card or mobile")}</p>
            <div className="checkout-mixed-overview" aria-live="polite"><span>{t("Total Amount")}<strong>{formatMoney(total)}</strong></span><span className={!validSplitInputs || !Number.isSafeInteger(mixedTotal) || mixedRemaining < 0 ? "over" : mixedRemaining === 0 ? "settled" : "pending"}>{!validSplitInputs || !Number.isSafeInteger(mixedTotal) ? (si ? "වලංගු නොවන මුදල" : "Invalid amount") : t(mixedRemaining < 0 ? "Overpayment" : "Remaining to pay")}<strong>{validSplitInputs && Number.isSafeInteger(mixedTotal) ? formatMixedMoney(Math.abs(mixedRemaining)) : "—"}</strong></span></div>
            {mixedMethods.map(({ id, label }) => <div key={id} className="checkout-mixed-entry">
              <label htmlFor={`checkout-mixed-${id}`}>{id === "CASH" ? <Payments /> : id === "CARD" ? <CreditCard /> : <PhoneAndroid />}{t(label)}</label>
              <TextField id={`checkout-mixed-${id}`} fullWidth size="small" value={mixedAmounts[id]} placeholder="0.00" disabled={frozen || (id === "CARD" && !standaloneCard)}
                error={mixedAmounts[id] !== "" && (!validMixedAmount.test(mixedAmounts[id]) || !Number.isSafeInteger(paymentUnits(Number(mixedAmounts[id]))))}
                onChange={event => { setMixedAmounts(previous => ({ ...previous, [id]: event.target.value })); setMixedConfirmed(false); setWarning(""); }}
                slotProps={{ htmlInput: { inputMode: "decimal", "aria-label": t(label) } }} />
              <Button variant="outlined" color="success" disabled={frozen || (id === "CARD" && !standaloneCard) || !validSplitInputs || !Number.isSafeInteger(mixedTotal) || mixedRemaining <= 0} onClick={() => allocateRemaining(id)} aria-label={`${si ? "ඉතිරි මුදල යොදන්න" : "Allocate remaining to"} ${t(label)}`}>{si ? "ඉතිරිය" : "Remaining"}</Button>
            </div>)}
            <Button className="checkout-reset" variant="outlined" color="error" disabled={frozen} startIcon={<RestartAlt />} onClick={() => { setMixedAmounts({ CASH: "", CARD: "", MOBILE: "" }); setMixedConfirmed(false); setCreditRemainder(false); setWarning(""); }}>{t("Reset Amount")}</Button>
            {!standaloneCard && <small className="checkout-mixed-help">{integratedCard ? (si ? "ඒකාබද්ධ කාඩ් ගෙවීම් සේවාව සම්බන්ධ කර නැත." : "Integrated card payment provider is not connected.") : (si ? "කාඩ් පර්යන්තයක් අනුයුක්ත කර නැත." : "No card terminal assigned.")}</small>}
            {hasMixedNonCash && <FormControlLabel className="checkout-card-confirm"
              control={<Checkbox checked={mixedConfirmed} disabled={busy || retryPending} onChange={event => { setMixedConfirmed(event.target.checked); setWarning(""); }} />}
              label={t("I confirm the non-cash payments entered above were received.")} />}
            {onChooseCreditCustomer && <FormControlLabel className="checkout-card-confirm"
              control={<Checkbox checked={creditRemainder} disabled={busy || retryPending} onChange={event => { setCreditRemainder(event.target.checked); setWarning(""); }} />}
              label={t("Put remaining balance on credit")} />}
            {creditRemainder && <>
              {creditCustomer && <strong>{customer}</strong>}
              {!creditCustomer?.creditEnabled && <Alert severity="info">{creditCustomer
                ? (si ? "මෙම පාරිභෝගිකයාට ණය විකිණීම් සක්‍රීය කර නැත." : "Credit sales are disabled for this customer.")
                : t("Select a customer with credit enabled.")}</Alert>}
              {creditCustomer?.creditEnabled && !creditCoversRemainder && <Alert severity="warning">{t("The remaining balance exceeds the customer's available credit.")}</Alert>}
              {onChooseCreditCustomer && <Button color="success" variant="outlined" disabled={frozen} onClick={() => onChooseCreditCustomer(mixedAmounts)}>
                {creditCustomer ? (si ? "පාරිභෝගිකයා වෙනස් කරන්න" : "Change customer") : (si ? "පාරිභෝගිකයා තෝරන්න" : "Choose customer")}
              </Button>}
            </>}
          </div> : method === "credit" ? <div className="checkout-cash">
            <h3><AccountBalanceWallet /> {t("Credit / Customer")}</h3>
            {creditCustomer?.creditEnabled ? <>
              <strong>{customer}</strong>
              <div className="checkout-card-due"><span>{si ? "පවතින ණය සීමාව" : "Available credit"}</span><strong>{unlimitedCredit ? (si ? "සීමාවක් නැත" : "Unlimited") : formatMoney(creditAvailable)}</strong></div>
              {!unlimitedCredit && total > creditAvailable && <Alert severity="warning">{si ? "පවතින ණය සීමාව ප්‍රමාණවත් නැත." : "This bill exceeds the customer's available credit."}</Alert>}
            </> : <Alert severity="info">{creditCustomer
              ? (si ? "මෙම පාරිභෝගිකයාට ණය විකිණීම් සක්‍රීය කර නැත. පාරිභෝගික විස්තරවලින් එය සක්‍රීය කරන්න." : `Credit sales are disabled for ${customer}. Enable credit sales in Customers.`)
              : (si ? "ණය විකිණීම සඳහා ලියාපදිංචි පාරිභෝගිකයෙකු තෝරන්න." : "Select a saved customer to use credit.")}</Alert>}
            {onChooseCreditCustomer && <Button color="success" variant="outlined" disabled={frozen} onClick={() => onChooseCreditCustomer()}>
              {creditCustomer ? (si ? "පාරිභෝගිකයා වෙනස් කරන්න" : "Change customer") : (si ? "පාරිභෝගිකයා තෝරන්න" : "Choose customer")}
            </Button>}
          </div> : <div className="checkout-cash checkout-mobile-payment">
            <h3><PhoneAndroid color="success" /> {t("Mobile Payment")}</h3>
            <div className="checkout-card-due"><span>{t("Amount to Pay")}</span><strong>{formatMoney(total)}</strong></div>
            <label>{t("Payment Type")}</label>
            <div className="checkout-mobile-types">
              <button type="button" className={mobileType === "qr" ? "is-active" : ""} onClick={() => { setMobileType("qr"); setMobileDisplayOpen(false); setMobileConfirmed(false); setWarning(""); }}><QrCode2 />{t("QR Payment")}</button>
              <button type="button" className={mobileType === "transfer" ? "is-active" : ""} onClick={() => { setMobileType("transfer"); setMobileDisplayOpen(false); setMobileConfirmed(false); setWarning(""); }}><AccountBalance />{t("Online Transfer")}</button>
            </div>
            <Button className="checkout-mobile-display-button" variant="contained" color="success" startIcon={mobileType === "qr" ? <QrCode2 /> : <AccountBalance />} onClick={() => setMobileDisplayOpen(true)}>
              {mobileType === "qr" ? t("Display Payment QR") : t("Display Bank Details")}
            </Button>
            <FormControlLabel className="checkout-card-confirm" control={<Checkbox checked={mobileConfirmed} disabled={frozen} onChange={e => { setMobileConfirmed(e.target.checked); setWarning(""); }} />} label={t("I confirm this payment has been received and verified.")} />
            <Button className="checkout-reset" variant="outlined" color="error" startIcon={<RestartAlt />} onClick={() => { setMobileDisplayOpen(false); setMobileConfirmed(false); setWarning(""); }}>{t("Reset Payment Details")}</Button>
          </div>}
          </fieldset>
        </section>
        <section className="checkout-card checkout-summary">
          <div className="checkout-summary-content">
          <h2 className="checkout-summary-title"><ReceiptLong /> {t("Payment Summary")}</h2>
          <div className="checkout-summary-body">
          <div className="checkout-summary-row checkout-summary-payable"><span>{t("Total Amount")}</span><strong>{formatMoney(total)}</strong></div>
          <div className="checkout-summary-row checkout-summary-received"><span>{t("Amount Received")}</span><strong>{method === "mixed" ? formatMixedMoney(mixedTotal) : formatMoney(method === "credit" ? 0 : method === "mobile" ? (mobileConfirmed ? total : 0) : method === "card" ? (cardReady ? total : 0) : (validAmount ? received : 0))}</strong></div>
          {method === "mixed" ? <div className={`checkout-change ${!validSplitInputs || !Number.isSafeInteger(mixedTotal) || mixedRemaining < 0 ? "checkout-status-error" : canComplete ? "checkout-status-ready" : "checkout-status-pending"}`} aria-live="polite">
            <strong>{!validSplitInputs || !Number.isSafeInteger(mixedTotal) ? (si ? "වලංගු නොවන මුදල" : "Invalid amount") : t(mixedRemaining < 0 ? "Overpayment" : creditRemainder ? "Credit balance on this bill" : "Remaining to pay")}</strong>
            <strong>{validSplitInputs && Number.isSafeInteger(mixedTotal) ? formatMixedMoney(Math.abs(mixedRemaining)) : "—"}</strong>
          </div> : <div id={method === "cash" ? "checkout-cash-status" : undefined} className={`checkout-change ${method === "card" ? "checkout-card-status " : ""}${method === "cash" && !validAmount ? "checkout-status-error" : canComplete ? "checkout-status-ready" : "checkout-status-pending"}`} aria-live="polite"><strong>{method === "credit" ? (si ? "ගෙවීමට ඇති මුදල" : "Amount due") : method === "mobile" ? t("Payment Status") : method === "card" ? t("Card Status") : (!validAmount ? (si ? "වලංගු නොවන මුදල" : "Invalid amount") : received < total ? (si ? "ගෙවීමට ඉතිරි මුදල" : "Remaining to pay") : t("Change"))}</strong><strong>{method === "credit" ? formatMoney(total) : method === "mobile" ? (mobileConfirmed ? t("Manually confirmed") : t("Awaiting verification")) : method === "card" ? (!cardTerminal ? (si ? "පර්යන්තයක් නොමැත" : "No terminal assigned") : integratedCard ? (si ? "සම්බන්ධ නැත" : "Not connected") : cardReady ? (si ? "තහවුරු කර ඇත" : "Manually confirmed") : t("Awaiting confirmation")) : !validAmount ? "—" : formatMoney(received < total ? Math.round((total - received) * 100) / 100 : change)}</strong></div>}
          <div className="checkout-receipt-options">
            <div className="checkout-receipt-heading">{t("Receipt Options")}</div>
            <FormControlLabel control={<Checkbox icon={<RadioButtonUnchecked />} checkedIcon={<CheckCircle />} checked={printReceipt} disabled={frozen} onChange={e => setPrintReceipt(e.target.checked)} />} label={<span><Print fontSize="small" /> {t("Show receipt to print")}</span>} />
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
          {registers && (method === "mobile" || (method === "mixed" && mixedPayments.some(line => line.method === "MOBILE"))) && total > 0 && <TextField
            select fullWidth size="small" label={si ? "ගෙවීම් ගිණුම" : "Payment account"}
            value={accountId} onChange={event => {
              if (frozen || event.target.value === accountId) return;
              setAccountId(event.target.value);
              setCardConfirmed(false);
              setMobileConfirmed(false);
              setMixedConfirmed(false);
              setWarning("");
            }} disabled={busy || retryPending}
          >
            <MenuItem value="">{si ? "තෝරන්න" : "Select account"}</MenuItem>
            {paymentAccounts?.map(account => <MenuItem key={account.id} value={account.id}>{account.name}</MenuItem>)}
          </TextField>}
          {warning && !canComplete && warning !== settlementReason && <Alert severity="warning" role="alert">{t(warning)}</Alert>}
          {paymentError && <Alert severity="error">{paymentError}</Alert>}
          </div>
          </div>
          <div className="checkout-settlement">
            {busy ? <div className="checkout-settlement-message" role="status">{si ? "ගනුදෙනුව සකසමින් පවතී…" : "Processing payment…"}</div> : retryPending ? <div className="checkout-settlement-message pending" role="status">{si ? "එම ගනුදෙනුව නැවත පරීක්ෂා කරන්න." : "Payment status uncertain. Retry the same sale."}</div> : settlementReason && <div className="checkout-settlement-message pending" id="checkout-blocked-reason">{settlementReason}</div>}
            <button type="button" className="checkout-complete pos-pay-button" aria-keyshortcuts="F10" aria-describedby={!busy && !retryPending ? settlementReason ? "checkout-blocked-reason" : method === "cash" && !canComplete ? "checkout-cash-status" : undefined : undefined} disabled={busy || (!canComplete && !retryPending)} onClick={complete}><CheckCircle /> {busy ? (si ? "සකසමින්…" : "Processing…") : retryPending ? (si ? "නැවත පරීක්ෂා කරන්න" : "Retry sale") : t("Complete Sale (F10)").replace(/\s*\(F10\)$/, "")} <kbd>F10</kbd></button>
            <button type="button" className="checkout-cancel" aria-keyshortcuts="Escape" disabled={frozen} onClick={onBack}><ArrowBack /> {t("Back to Bill (Esc)").replace(/\s*\(Esc\)$/, "")} <kbd>Esc</kbd></button>
          </div>
        </section>
      </div>
      <Dialog open={confirmCountMode && !frozen} onClose={() => setConfirmCountMode(false)}
        container={() => document.querySelector<HTMLElement>(".pos-themed-root") ?? document.body}
        fullWidth maxWidth="xs" aria-labelledby="checkout-count-switch-title" aria-describedby="checkout-count-switch-description"
        slotProps={{ paper: { className: "pos-dialog checkout-count-switch-dialog" } }}>
        <DialogTitle id="checkout-count-switch-title">
          <span className="checkout-count-switch-icon"><Calculate aria-hidden="true" /></span>
          <span>{si ? "මුදල් ගණන් කරන්න" : "Switch to cash counting"}</span>
        </DialogTitle>
        <DialogContent>
          <p id="checkout-count-switch-description">{si ? "දැනට ඇතුළත් කර ඇති මුදල ඉවත් කර මුදල් ගණන් කිරීම ආරම්භ කරන්නද?" : "Clear the entered amount and start counting cash?"}</p>
          <div className="checkout-count-switch-amount">
            <span>{si ? "ඇතුළත් කළ මුදල" : "Entered amount"}</span>
            <strong>{validCashAmount.test(amount) && validAmount ? formatMoney(Number(amount)) : (si ? "වලංගු නොවන මුදල" : "Invalid amount")}</strong>
          </div>
        </DialogContent>
        <DialogActions>
          <Button autoFocus variant="outlined" className="checkout-count-switch-cancel" startIcon={<Close />} onClick={() => setConfirmCountMode(false)}>{t("Cancel")}</Button>
          <Button variant="contained" disableElevation className="checkout-count-switch-confirm" startIcon={<CheckCircle />} onClick={() => changeCashMode("count", true)}>{si ? "ගණන් කරන්න" : "Start counting"}</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={mobileDisplayOpen && method === "mobile"} onClose={() => setMobileDisplayOpen(false)} fullWidth maxWidth="xs" aria-labelledby="checkout-mobile-display-title" slotProps={{ paper: { className: "pos-dialog" } }}>
        <DialogTitle id="checkout-mobile-display-title">{mobileType === "qr" ? t("Customer QR Display") : t("Store Bank Details")}</DialogTitle>
        <DialogContent>
          <div className="checkout-mobile-dialog-body">
            {mobileType === "qr" ? <QrCode2 className="checkout-mobile-dialog-icon" /> : <AccountBalance className="checkout-mobile-dialog-icon" />}
            <strong>{formatMoney(total)}</strong>
            <p>{mobileType === "qr" ? t("Merchant payment QR is not configured yet. A scannable payment QR will appear here after integration.") : t("Store bank account details have not been configured yet. The beneficiary and bank information will appear here once set up.")}</p>
            <span>{t("No payment is initiated or verified by this display.")}</span>
          </div>
        </DialogContent>
        <DialogActions><Button onClick={() => setMobileDisplayOpen(false)}>{t("Close")}</Button></DialogActions>
      </Dialog>
    </div>
  );
}
