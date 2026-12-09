import ProductThumbnail from '../products/ProductThumbnail';
import PosDropdown from "../../components/common/PosDropdown";
import { useEffect, useState } from "react";
import { ArrowBack, CheckCircle, CreditCard, LocalAtm, Payments, PhoneAndroid, Print, PictureAsPdf, Email, Sms, ReceiptLong, Redeem, AccountBalanceWallet, Close, ShoppingCart, SwapHoriz, RestartAlt, QrCode2, AccountBalance } from "@mui/icons-material";
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField } from "@mui/material";
import "./PaymentCheckout.css";

export type CheckoutItem = { id: number | string; name: string; emoji: string; thumbnailId?: string; quantity: number; price: number; unit: string };
import type { CheckoutRequest, PaymentAccount, Quote, Register } from "../../retailApi";

export type PaymentSetup = { registerId: string; openingAmount: string; accountId: string; mixedPayments?: CheckoutRequest["payments"]; creditRemainder?: boolean };
export type MixedPaymentDraft = Record<CheckoutRequest["payments"][number]["method"], string>;
export type CheckoutMethod = "cash" | "card" | "mobile" | "credit" | "mixed";

type Props = {
  previewOnly?: boolean;
  thumbnailToken?: string;
  language?: "EN" | "SI";
  items: CheckoutItem[];
  invoice: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  customer: string;
  onBack: () => void;
  registers?: Register[];
  onCreateRegister?: (name: string) => Promise<void>;
  paymentAccounts?: PaymentAccount[];
  creditCustomer?: Quote["customer"];
  onChooseCreditCustomer?: (draft?: MixedPaymentDraft) => void;
  mixedDraft?: MixedPaymentDraft;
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

export default function PaymentCheckout({ previewOnly = false, language = "EN", items, invoice, subtotal, discount, tax, total, customer, onBack, onComplete, thumbnailToken, registers, onCreateRegister, paymentAccounts, creditCustomer, onChooseCreditCustomer, mixedDraft, busy, retryPending, paymentError }: Props) {
  const si = language === "SI";
  const t = (value:string) => si ? translations[value] ?? value : value;
  const formatMoney = (value:number) => si ? money(value).replace("Rs.", "රු.") : money(value);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<CheckoutMethod>(mixedDraft ? "mixed" : "cash");
  const [cardNetwork, setCardNetwork] = useState("Visa");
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
  const [chosenRegisterId, setRegisterId] = useState<string>();
  const [registerName, setRegisterName] = useState("");
  const registerId = chosenRegisterId ?? registers?.find(row => row.cashSession_registerId_list.length)?.id ?? (registers?.length === 1 ? registers[0].id : "");
  const [openingAmount, setOpeningAmount] = useState("");
  const [accountId, setAccountId] = useState(() => paymentAccounts?.length === 1 ? paymentAccounts[0].id : "");
  const selectedRegister = registers?.find(row => row.id === registerId);
  const received = amount.trim() === "" ? 0 : Number(amount);
  const validAmount = Number.isFinite(received) && received >= 0;
  const cardReady = cardConfirmed;
  const creditAvailable = Number(creditCustomer?.availableCredit ?? 0);
  const unlimitedCredit = creditCustomer?.creditEnabled === true && creditCustomer.availableCredit === null;
  const mixedPayments = mixedMethods.flatMap(({ id }) => {
    const amount = mixedAmounts[id];
    return validMixedAmount.test(amount) && Number(amount) > 0
      ? [{ method: id, amount, accountId: id === "CASH" ? undefined : accountId }]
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
    && Object.values(mixedAmounts).every(value => value === "" || validMixedAmount.test(value))
    && (!hasMixedNonCash || !registers || Boolean(accountId));
  const formatMixedMoney = (units: number) => `${si ? "රු." : "Rs."} ${(units / 10000).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  const canComplete = items.length > 0 && (method === "credit" ? Boolean(creditCustomer?.creditEnabled && (unlimitedCredit || total <= creditAvailable))
    : method === "mixed" ? mixedReady : method === "mobile" ? mobileConfirmed : method === "card" ? cardReady : validAmount && received >= total);
  const change = method === "cash" && validAmount ? Math.max(0, Math.round((received - total) * 100) / 100) : 0;

  const complete = () => {
    if (busy) return;
    if (!canComplete && !retryPending) {
      setWarning(method === "mixed" ? t(creditRemainder && !mixedSettlementReady
        ? "Enter a partial payment and confirm the customer can use credit for the balance."
        : hasMixedNonCash && !mixedConfirmed
          ? "I confirm the non-cash payments entered above were received."
          : "Use at least two methods, match the bill total, and confirm the non-cash payments.")
        : method === "credit" ? (si ? "පවතින ණය සීමාව ප්‍රමාණවත් නැත." : "The available credit is insufficient.") : method === "mobile" ? t("Confirm that the QR or online transfer payment has been received.") : method === "card" ? t("Confirm that the external card terminal approved the payment.") : t("Enter a valid cash amount that covers the total."));
      return;
    }
    onComplete(method === "credit" ? 0 : method === "cash" ? received : total, method === "card" ? `${notes}${notes ? " | " : ""}Card ${cardNetwork}${cardReference.trim() ? `, terminal reference: ${cardReference.trim()}` : ""}` : method === "mobile" ? `${notes}${notes ? " | " : ""}${mobileType === "qr" ? "QR payment" : "Online transfer"} (manually confirmed)` : notes, printReceipt, method, { registerId, openingAmount, accountId, mixedPayments: method === "mixed" ? mixedPayments : undefined, creditRemainder: method === "mixed" && creditRemainder });
  };
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onBack(); }
      if (event.key === "F10") { event.preventDefault(); complete(); }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  return (
    <div className="checkout-page">
      <header className="checkout-header">
        <div className="checkout-heading">
          <CreditCard className="checkout-title-icon" />
          <div><h1>{t("Payment")}</h1><p>{previewOnly ? (si ? "අතුරුමුහුණත් පෙරදසුන — මුදල් අය කිරීම හෝ විකිණීම් සුරැකීම සිදු නොවේ." : "UI preview — no payments or sales are recorded.") : t("Complete the sale by selecting a payment method.")}</p></div>
        </div>
        <div className="checkout-header-actions">
          <span className="checkout-invoice"><ReceiptLong /> {t("Bill No:")} {invoice}</span>
          <button type="button" disabled={busy || retryPending} onClick={onBack} className="checkout-back"><ArrowBack /> {t("Back to Bill (Esc)")}</button>
        </div>
      </header>
      <div className="checkout-columns">
        <section className="checkout-card checkout-details">
          <h2><ShoppingCart color="success" /> {t("Bill Details")} ({items.length} {t("Items")})</h2>
          <div className="checkout-items-wrap">
            <table className="checkout-items">
              <thead><tr><th>#</th><th>{t("Item")}</th><th>{t("Qty")}</th><th>{t("Price")}</th><th>{t("Total")}</th></tr></thead>
              <tbody>{items.map((item, i) => (
                <tr key={item.id}><td>{i + 1}</td><td><span className="checkout-item-name"><span><ProductThumbnail id={item.thumbnailId} token={thumbnailToken} fallback={item.emoji} style={{width:32,height:32,objectFit:"contain"}} /></span>{item.name}</span></td><td>{item.quantity}</td><td>{formatMoney(item.price)}</td><td><strong>{formatMoney(item.quantity * item.price)}</strong></td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="checkout-totals">
            <div><span>{t("Subtotal")}</span><strong>{formatMoney(subtotal)}</strong></div>
            <div><span>{t("Discount")}</span><strong>− {formatMoney(discount)}</strong></div>
            <div><span>{registers ? (si ? "බදු" : "Tax") : t("Tax (demo VAT 15%)")}</span><strong>{formatMoney(tax)}</strong></div>
            <div className="checkout-total"><strong>{t("Total Amount")}</strong><strong>{formatMoney(total)}</strong></div>
          </div>
        </section>
        <section className="checkout-card checkout-payment">
          <h2><LocalAtm color="success" /> {t("Payment Method")}</h2>
          <div className="checkout-methods">{methods.map(option => {
            const allowed = option.id !== "voucher" && (option.id !== "credit" || Boolean(onChooseCreditCustomer));
            return (
            <button type="button" key={option.id} className={`checkout-method checkout-${option.tone} ${option.id === method ? "checkout-selected" : ""}`}
              disabled={!allowed || busy || retryPending} onClick={() => { if (allowed) { setMethod(option.id as CheckoutMethod); setWarning(""); } }}>
              {option.id === method && <CheckCircle className="checkout-method-check" />}
              {option.icon}<span>{t(option.label)}</span>{option.id === "card" ? <small>{t("Manual terminal")}</small> : option.id === "mobile" ? <small>{t("Manual verification")}</small> : option.id === "credit" ? <small>{creditCustomer?.creditEnabled ? customer : si ? "ණය පාරිභෝගිකයෙකු තෝරන්න" : "Select a credit customer"}</small> : option.id === "mixed" ? <small>{t("Cash, card or mobile")}</small> : option.id === "voucher" && <small>{t("Coming soon")}</small>}
            </button>
          );})}</div>
          {method === "cash" ? <div className="checkout-cash">
            <h3><Payments color="success" /> {t("Cash Payment")}</h3>
            <label htmlFor="checkout-amount">{t("Amount Received")}</label>
            <TextField id="checkout-amount" fullWidth type="number" value={amount} placeholder="0.00"
              onChange={e => { setAmount(e.target.value); setWarning(""); }}
              slotProps={{ htmlInput: { min: 0, step: "0.01", inputMode: "decimal" } }} />
            <div className="checkout-quick">{[1,2,5,10,20,50,100,500,1000,2000,5000].map(n => <button type="button" key={n} onClick={() => { setAmount(String(Math.round(((validAmount ? received : 0) + n) * 100) / 100)); setWarning(""); }}>+{n.toLocaleString()}</button>)}</div>
            <Button variant="outlined" color="success" onClick={() => { setAmount(String(total)); setWarning(""); }}startIcon={<CheckCircle />} >{t("Exact Amount")}</Button>
            <Button className="checkout-reset" variant="outlined" color="error" onClick={() => { setAmount(""); setWarning(""); }}startIcon={<RestartAlt />} >{t("Reset Amount")}</Button>
          </div> : method === "card" ? <div className="checkout-cash checkout-card-payment">
            <h3><CreditCard color="success" /> {t("Card Payment")}</h3>
            <div className="checkout-card-due"><span>{t("Amount to charge on terminal")}</span><strong>{formatMoney(total)}</strong></div>
            
            <label htmlFor="checkout-card-network">{t("Card Type")}</label>
            <PosDropdown id="checkout-card-network" value={cardNetwork} onChange={e => setCardNetwork(e.target.value)}>
              <option>Visa</option><option>Mastercard</option><option value="Other card">{t("Other card")}</option>
            </PosDropdown>
            <label htmlFor="checkout-card-ref">{t("Terminal Transaction Reference (Optional)")}</label>
            <TextField id="checkout-card-ref" fullWidth size="small" value={cardReference} placeholder={t("Enter reference if available")} onChange={e => { setCardReference(e.target.value); setCardConfirmed(false); setWarning(""); }} slotProps={{ htmlInput: { maxLength: 80 } }} />
            <FormControlLabel className="checkout-card-confirm" control={<Checkbox checked={cardConfirmed} onChange={e => { setCardConfirmed(e.target.checked); setWarning(""); }} />} label={t("I confirm the terminal shows an approved payment for this amount.")} />
            
            <Button className="checkout-reset" variant="outlined" color="error" startIcon={<RestartAlt />} onClick={() => { setCardReference(""); setCardConfirmed(false); setWarning(""); }}>{t("Reset Card Details")}</Button>
          </div> : method === "mixed" ? <div className="checkout-cash">
            <h3><SwapHoriz color="success" /> {t("Mixed Payment")}</h3>
            <p className="checkout-mixed-help">{t(onChooseCreditCustomer ? "Split the payment or put the remaining balance on credit." : "Cash, card or mobile")}</p>
            {mixedMethods.map(({ id, label }) => <TextField key={id} label={t(label)} fullWidth size="small"
              value={mixedAmounts[id]} placeholder="0.00" disabled={busy || retryPending}
              error={mixedAmounts[id] !== "" && !validMixedAmount.test(mixedAmounts[id])}
              onChange={event => {
                setMixedAmounts(previous => ({ ...previous, [id]: event.target.value }));
                setMixedConfirmed(false);
                setWarning("");
              }} slotProps={{ htmlInput: { inputMode: "decimal" } }} />)}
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
              {!creditCustomer && <Button color="success" variant="outlined" disabled={busy || retryPending} onClick={() => onChooseCreditCustomer?.(mixedAmounts)}>
                {si ? "පාරිභෝගිකයා තෝරන්න" : "Choose customer"}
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
            {!creditCustomer && <Button color="success" variant="outlined" disabled={busy || retryPending} onClick={() => onChooseCreditCustomer?.()}>
              {si ? "පාරිභෝගිකයා තෝරන්න" : "Choose customer"}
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
            <FormControlLabel className="checkout-card-confirm" control={<Checkbox checked={mobileConfirmed} onChange={e => { setMobileConfirmed(e.target.checked); setWarning(""); }} />} label={t("I confirm this payment has been received and verified.")} />
            <Button className="checkout-reset" variant="outlined" color="error" startIcon={<RestartAlt />} onClick={() => { setMobileDisplayOpen(false); setMobileConfirmed(false); setWarning(""); }}>{t("Reset Payment Details")}</Button>
          </div>}
        </section>
        <section className="checkout-card checkout-summary">
          <h2 className="checkout-summary-title"><CheckCircle /> {t("Payment Summary")}</h2>
          <div className="checkout-summary-row"><span>{t("Total Amount")}</span><strong>{formatMoney(total)}</strong></div>
          <div className="checkout-summary-row"><span>{t("Amount Received")}</span><strong>{method === "mixed" ? formatMixedMoney(mixedTotal) : formatMoney(method === "credit" ? 0 : method === "mobile" ? (mobileConfirmed ? total : 0) : method === "card" ? (cardReady ? total : 0) : (validAmount ? received : 0))}</strong></div>
          {method === "mixed" ? <div className="checkout-change" aria-live="polite">
            <strong>{t(mixedRemaining < 0 ? "Overpayment" : creditRemainder ? "Credit balance on this bill" : "Remaining to pay")}</strong>
            <strong>{formatMixedMoney(Math.abs(mixedRemaining))}</strong>
          </div> : <div className="checkout-change"><strong>{method === "credit" ? (si ? "ගෙවීමට ඇති මුදල" : "Amount due") : method === "mobile" ? t("Payment Status") : method === "card" ? t("Card Status") : (validAmount && received < total ? (si ? "ගෙවීමට ඉතිරි මුදල" : "Remaining to pay") : t("Change"))}</strong><strong>{method === "credit" ? formatMoney(total) : method === "mobile" ? (mobileConfirmed ? t("Manually confirmed") : t("Awaiting verification")) : method === "card" ? (cardReady ? t("Terminal confirmed") : t("Awaiting confirmation")) : formatMoney(validAmount && received < total ? Math.round((total - received) * 100) / 100 : change)}</strong></div>}
          <div className="checkout-receipt-options">
            <div className="checkout-receipt-heading">{t("Receipt Options")}</div>
            <FormControlLabel control={<Checkbox checked={printReceipt} onChange={e => setPrintReceipt(e.target.checked)} />} label={<span><Print fontSize="small" /> {t("Show receipt to print")}</span>} />
            <FormControlLabel control={<Checkbox disabled />} label={<span><PictureAsPdf fontSize="small" /> {t("Save Receipt as PDF")} <small>{t("(coming soon)")}</small></span>} />
            <FormControlLabel control={<Checkbox disabled />} label={<span><Email fontSize="small" /> {t("Email Receipt")} <small>{t("(not connected)")}</small></span>} />
            <FormControlLabel control={<Checkbox disabled />} label={<span><Sms fontSize="small" /> {t("Send Receipt via SMS")} <small>{t("(not connected)")}</small></span>} />
          </div>
          <label htmlFor="checkout-notes">{t("Notes (Optional)")}</label>
          <TextField id="checkout-notes" multiline minRows={2} placeholder={t("Add a note for this sale...")} value={notes} onChange={e => setNotes(e.target.value)} />
          {registers?.length === 0 && onCreateRegister && <>
            <TextField fullWidth size="small" label={si ? "මුදල් ලාච්චුවේ නම" : "Register name"}
              value={registerName} onChange={event => setRegisterName(event.target.value)} disabled={busy}
              slotProps={{ htmlInput: { maxLength: 150 } }} />
            <Button variant="outlined" disabled={busy || !registerName.trim()} onClick={() => void onCreateRegister(registerName.trim())}>
              {si ? "මුදල් ලාච්චුව එක් කරන්න" : "Set up register"}
            </Button>
          </>}
          {registers && registers.length > 0 && <TextField
            select fullWidth size="small" label={si ? "මුදල් ලාච්චුව" : "Register"}
            value={registerId} onChange={event => setRegisterId(event.target.value)} disabled={busy || retryPending}
          >
            <MenuItem value="">{si ? "තෝරන්න" : "Select register"}</MenuItem>
            {registers.map(register => <MenuItem key={register.id} value={register.id}>{register.name}</MenuItem>)}
          </TextField>}
          {selectedRegister && !selectedRegister.cashSession_registerId_list.length && <TextField
            fullWidth size="small" label={si ? "ආරම්භක මුදල" : "Opening cash"}
            value={openingAmount} onChange={event => setOpeningAmount(event.target.value)} disabled={busy || retryPending}
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />}
          {registers && (method === "card" || method === "mobile" || (method === "mixed" && hasMixedNonCash)) && total > 0 && <TextField
            select fullWidth size="small" label={si ? "ගෙවීම් ගිණුම" : "Payment account"}
            value={accountId} onChange={event => { setAccountId(event.target.value); setMixedConfirmed(false); }} disabled={busy || retryPending}
          >
            <MenuItem value="">{si ? "තෝරන්න" : "Select account"}</MenuItem>
            {paymentAccounts?.map(account => <MenuItem key={account.id} value={account.id}>{account.name}</MenuItem>)}
          </TextField>}
          {warning && <Alert severity="warning">{t(warning)}</Alert>}
          {paymentError && <Alert severity="error">{paymentError}</Alert>}
          <button type="button" className="checkout-complete" disabled={busy || (!canComplete && !retryPending)} onClick={complete}><CheckCircle /> {retryPending ? (si ? "නැවත පරීක්ෂා කරන්න" : "Retry sale (F10)") : t("Complete Sale (F10)")}</button>
          <button type="button" className="checkout-cancel" disabled={busy || retryPending} onClick={onBack}><Close /> {t("Cancel (Esc)")}</button>
        </section>
      </div>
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
