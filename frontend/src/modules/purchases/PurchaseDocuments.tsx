import { useEffect, useState, type ComponentType } from "react";
import { AccountBalanceOutlined, ArrowBack, CheckCircle, CheckCircleOutlined, Close, DescriptionOutlined, PaymentsOutlined, SwapHorizOutlined } from "@mui/icons-material";
import FinancialAmount from "../../components/common/FinancialAmount";
import PosDropdown from "../../components/common/PosDropdown";
import { accepted, invoiceAmounts, invoiceReceiptOpen, returnable, type PurchaseAccount, type PurchaseInvoice, type PurchaseReceiptItem } from "./purchaseApi";

export type ReceiptChoice = { receipt: PurchaseReceiptItem; name: string };
export type PurchaseDocument = { kind: "invoice" | "payment" | "return"; supplierId: string; title: string; supplierName?: string; receipts: ReceiptChoice[]; invoices: PurchaseInvoice[]; dueDate: string };
const numberText = (n: number, digits = 4) => n.toFixed(digits).replace(/\.?0+$/, "");
const tenderMethods = [{ id: "CASH", label: "Cash" }, { id: "BANK_TRANSFER", label: "Bank Transfer" }, { id: "CHEQUE", label: "Cheque" }] as const;
type TenderMethod = typeof tenderMethods[number]["id"];

export default function PurchaseDocuments({ document, NumberInput, accounts, t, money, busy, retry, error, onClose, onPost }: {
  document: PurchaseDocument; NumberInput: ComponentType<{ label: string; value: number; min?: number; max?: number; step: string; onChange: (value: number) => void }>; accounts: PurchaseAccount[]; t: (key: string) => string; money: (amount: number) => string;
  busy: boolean; retry: boolean; error: string; onClose: () => void; onPost: (path: string, body: object) => Promise<boolean>;
}) {
  const invoiceChoices = document.invoices.filter(invoice => invoiceAmounts(invoice).payable > 0);
  const receiptChoices = document.receipts.filter(({ receipt }) => returnable(receipt) > 0);
  const [invoiceId, setInvoiceId] = useState(invoiceChoices[0]?.id ?? "");
  const [returnId, setReturnId] = useState(receiptChoices[0]?.receipt.id ?? "");
  const [receiptIds, setReceiptIds] = useState(() => document.receipts.filter(({ receipt }) => invoiceReceiptOpen(receipt)).slice(0, 50).map(({ receipt }) => receipt.id));
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [dueDate, setDueDate] = useState(document.dueDate);
  const [tax, setTax] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [quantity, setQuantity] = useState(0);
  const [creditNote, setCreditNote] = useState("");
  const [creditLine, setCreditLine] = useState("");
  const [netCredit, setNetCredit] = useState(0);
  const [taxCredit, setTaxCredit] = useState(0);
  const [method, setMethod] = useState<TenderMethod | "HYBRID">("CASH");
  const [tenderDrafts, setTenderDrafts] = useState<Record<TenderMethod, { amount: number; accountId: string }>>({
    CASH: { amount: 0, accountId: "" }, BANK_TRANSFER: { amount: 0, accountId: "" }, CHEQUE: { amount: 0, accountId: "" },
  });
  const [reference, setReference] = useState("");
  const [chequeNumber, setChequeNumber] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const invoice = invoiceChoices.find(row => row.id === invoiceId);
  const remaining = invoice ? invoiceAmounts(invoice).payable : 0;
  const receipt = receiptChoices.find(row => row.receipt.id === returnId)?.receipt;
  const matchedInvoice = receipt?.receiptMatch_receiptItemId_list[0]?.invoiceItem.invoice;
  const requiresNote = Boolean(matchedInvoice && (Number(matchedInvoice.tax) || Number(matchedInvoice.discount)));
  const usesCreditNote = Boolean(matchedInvoice && (requiresNote || creditNote.trim()));
  const invoiceSubtotal = document.receipts.reduce((sum, row) => sum + (receiptIds.includes(row.receipt.id) ? accepted(row.receipt) * Number(row.receipt.unitCost) : 0), 0);
  const tenderLines = tenderMethods.filter(row => method === "HYBRID" || method === row.id).map(row => {
    const availableAccounts = accounts.filter(account => account.type === (row.id === "CASH" ? "cash" : "bank"));
    const draft = tenderDrafts[row.id];
    return { ...row, availableAccounts, amount: draft.amount, accountId: draft.accountId || (availableAccounts.length === 1 ? availableAccounts[0].id : "") };
  });
  const activeTenders = tenderLines.filter(row => row.amount > 0);
  const usesCheque = activeTenders.some(row => row.id === "CHEQUE");
  const usesBankTransfer = activeTenders.some(row => row.id === "BANK_TRANSFER");
  const tenderTotal = Number(activeTenders.reduce((sum, row) => sum + row.amount, 0).toFixed(4));
  const valid = document.kind === "invoice" ? Boolean(invoiceNumber.trim() && dueDate && receiptIds.length && receiptIds.length <= 50 && discount <= invoiceSubtotal && invoiceSubtotal + tax > discount && tax >= 0 && discount >= 0)
    : document.kind === "payment" ? Boolean(invoiceId && activeTenders.length && activeTenders.every(row => row.accountId) && tenderLines.every(row => Number.isFinite(row.amount) && row.amount >= 0) && tenderTotal <= remaining && (!usesCheque || (chequeNumber.trim() && chequeDate)))
    : Boolean(receipt && quantity > 0 && quantity <= returnable(receipt) && (!usesCreditNote || (creditNote.trim() && creditLine.trim() && netCredit >= 0 && taxCredit >= 0 && netCredit + taxCredit > 0)));

  const submit = async () => {
    const [path, body] = document.kind === "invoice" ? ["/purchases/invoices", { supplierId: document.supplierId, invoiceNumber: invoiceNumber.trim(), dueDate, receiptItemIds: receiptIds, tax: numberText(tax), discount: numberText(discount) }]
      : document.kind === "payment" ? ["/payments/suppliers", { invoiceId, tenders: activeTenders.map(row => ({ method: row.id, accountId: row.accountId, amount: numberText(row.amount), reference: row.id === "BANK_TRANSFER" ? reference.trim() || undefined : undefined, ...(row.id === "CHEQUE" && { cheque: { number: chequeNumber.trim(), date: chequeDate } }) })) }]
      : ["/purchases/returns", { receiptItemId: returnId, quantity: numberText(quantity, 6), ...(usesCreditNote && { creditNote: { number: creditNote.trim(), line: creditLine.trim(), netCredit: numberText(netCredit), taxCredit: numberText(taxCredit) } }) }];
    if (await onPost(path, body)) onClose();
  };
  const locked = busy || retry;
  const title = document.kind === "invoice" ? "Supplier Invoice" : document.kind === "payment" ? "Supplier Payment" : "Return to Supplier";
  useEffect(() => {
    if (document.kind !== "payment") return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "F10" && !event.repeat && !event.defaultPrevented && !busy && (retry || valid)) {
        event.preventDefault();
        void submit();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  // Reuse the receipt numeric input, payment controls and visual classes.
  // The original receive-items flow and supplier-payment submission stay separate.
  if (document.kind === "payment") return <div className="pur-overlay"><div className="pur-modal pur-receipt-modal pur-supplier-payment-modal" role="dialog" aria-modal="true" aria-label={t(title)}>
    <header><div><h2>{t(title)}</h2><small>{document.supplierName ?? document.title}</small></div><button aria-label={t("Close")} disabled={locked} onClick={onClose}><Close/></button></header>
    <div className="pur-modal-body">
      <div className="pur-supplier-payment-content" inert={locked}>
        {invoiceChoices.length > 1 && <label>{t("Supplier Invoice No.")}<PosDropdown value={invoiceId} onChange={event => setInvoiceId(event.target.value)}>{invoiceChoices.map(row => <option key={row.id} value={row.id}>{row.invoiceNumber}</option>)}</PosDropdown></label>}
        <section className="pur-supplier-payment-summary">
          <div className="pur-receipt-grand"><span>{t("Amount Due")}</span><strong><FinancialAmount value={money(remaining)}/></strong></div>
          <dl className="pur-receipt-summary pur-receipt-coverage">
            <dt>{t("This Payment")}</dt><dd><FinancialAmount value={money(tenderTotal)}/></dd>
            <dt className="pur-receipt-payable-label"><strong>{t("Balance After Payment")}</strong></dt><dd className={"pur-receipt-payable-value "+(remaining-tenderTotal>0?"due":"settled")}><strong><FinancialAmount value={money(Math.max(0,remaining-tenderTotal))}/></strong></dd>
          </dl>
          {tenderTotal>remaining && <p className="pur-receipt-error" role="alert">{t("Excess Payment")}: {money(tenderTotal-remaining)}</p>}
        </section>
        <section className="pur-receipt-payment-panel">
          <h3 className="pur-receipt-method-heading"><PaymentsOutlined/>{t("Payment Method")}</h3>
          <div className="pur-receipt-methods">{([{id:"CASH",label:"Cash",Icon:PaymentsOutlined},{id:"CHEQUE",label:"Cheque",Icon:DescriptionOutlined},{id:"BANK_TRANSFER",label:"Bank Transfer",Icon:AccountBalanceOutlined},{id:"HYBRID",label:"Mixed Payment",Icon:SwapHorizOutlined}] as const).map(({id,label,Icon})=><button type="button" key={id} aria-pressed={method===id} disabled={remaining<=0} className={method===id?"selected":""} onClick={()=>setMethod(id)}><Icon aria-hidden="true"/><span className="pur-method-label">{t(label)}</span>{method===id&&<span className="pur-method-tick" aria-hidden="true"><CheckCircle/></span>}</button>)}</div>
          <div className={"pur-receipt-tender-list"+(method==="HYBRID"?" is-mixed":"")}>{tenderLines.map(row=><div className={"pur-receipt-tender"+(row.amount>0?" has-account":"")} key={row.id}>
            <label>{t(row.label)} {t("Amount (Rs.)")}<NumberInput label={t(row.label)+" "+t("Amount (Rs.)")} min={0} max={remaining} step="0.01" value={row.amount} onChange={amount=>setTenderDrafts(previous=>({...previous,[row.id]:{...previous[row.id],amount}}))}/></label>
            {row.amount>0 && <label>{t("Payment Account")}<PosDropdown value={row.accountId} onChange={event=>{const accountId=event.target.value;setTenderDrafts(previous=>({...previous,[row.id]:{...previous[row.id],accountId}}));}}><option value="">—</option>{row.availableAccounts.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}</PosDropdown></label>}
          </div>)}</div>
          {usesCheque && <div className="pur-receipt-payment-grid"><label>{t("Cheque Number")}<input maxLength={100} value={chequeNumber} onChange={event=>setChequeNumber(event.target.value)}/></label><label>{t("Cheque Date")}<input type="date" value={chequeDate} onChange={event=>setChequeDate(event.target.value)}/></label></div>}
          {usesBankTransfer && <div className="pur-receipt-payment-grid"><label>{t("Bank Transfer Reference (Optional)")}<input maxLength={100} value={reference} onChange={event=>setReference(event.target.value)}/></label></div>}
        </section>
      </div>
      {error && <p className="pur-receipt-error" role="alert">{error}</p>}
    </div>
    <footer className="pur-receipt-actions"><button disabled={locked} onClick={onClose}><ArrowBack/>{t("Back")}</button><button className="pur-primary" disabled={busy||(!retry&&!valid)} onClick={()=>void submit()}><CheckCircleOutlined/>{t(retry?"Retry Posting":"Save (F10)")}</button></footer>
  </div></div>;
  return <div className="pur-overlay"><div className="pur-modal pur-payment-modal" role="dialog" aria-modal="true" aria-label={t(title)}>
    <header><div><small>{document.title}</small><h2>{t(title)}</h2></div><button aria-label={t("Close")} disabled={locked} onClick={onClose}><Close/></button></header>
    <div className="pur-modal-body">
      <div className="pur-form-grid" inert={locked}><div className="pur-document-form-contents">
        {document.kind === "invoice" ? <>
          <label>{t("Supplier Invoice No.")}<input value={invoiceNumber} maxLength={100} onChange={event => setInvoiceNumber(event.target.value)} /></label>
          <label>{t("Due Date")}<input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} /></label>
          <label>{t("Discount (Rs.)")}<input type="number" min="0" step="0.01" value={discount} onChange={event => setDiscount(Number(event.target.value))} /></label>
          <label>{t("Tax (Rs.)")}<input type="number" min="0" step="0.01" value={tax} onChange={event => setTax(Number(event.target.value))} /></label>
          <div className="pur-document-items">{document.receipts.filter(({ receipt }) => invoiceReceiptOpen(receipt)).map(({ receipt, name }) => <label key={receipt.id}>
            <input type="checkbox" checked={receiptIds.includes(receipt.id)} disabled={!receiptIds.includes(receipt.id) && receiptIds.length >= 50} onChange={event => setReceiptIds(previous => event.target.checked ? [...previous, receipt.id] : previous.filter(id => id !== receipt.id))} />
            <span>{name} · {accepted(receipt)} × {money(Number(receipt.unitCost))}</span>
          </label>)}</div>
          <strong>{t("Total Bill")} · {money(Math.max(0, invoiceSubtotal + tax - discount))}</strong>
        </> : <>
          <label>{t("Received Item")}<PosDropdown value={returnId} onChange={event => { setReturnId(event.target.value); setQuantity(0); setCreditNote(""); setCreditLine(""); setNetCredit(0); setTaxCredit(0); }}>
            {receiptChoices.map(({ receipt: row, name }) => <option key={row.id} value={row.id}>{name} · {returnable(row)} · {row.id.slice(0, 8)}</option>)}
          </PosDropdown></label>
          <label>{t("Return Qty")}<input type="number" min="0" max={receipt ? returnable(receipt) : 0} step="0.000001" value={quantity} onChange={event => setQuantity(Number(event.target.value))} /></label>
          {matchedInvoice && <>
            <label>{t("Supplier Credit Note")} {requiresNote && "*"}<input value={creditNote} maxLength={100} onChange={event => setCreditNote(event.target.value)} /></label>
            {usesCreditNote && <>
              <label>{t("Credit Note Line")}<input value={creditLine} maxLength={40} onChange={event => setCreditLine(event.target.value)} /></label>
              <label>{t("Net Credit")}<input type="number" min="0" step="0.01" value={netCredit} onChange={event => setNetCredit(Number(event.target.value))} /></label>
              <label>{t("Tax Credit")}<input type="number" min="0" step="0.01" value={taxCredit} onChange={event => setTaxCredit(Number(event.target.value))} /></label>
            </>}
          </>}
        </>}
      </div></div>
      {error && <p className="pur-receipt-error" role="alert">{error}</p>}
    </div>
    <footer><button disabled={locked} onClick={onClose}>{t("Cancel")}</button><button className="pur-primary" disabled={busy || (!retry && !valid)} onClick={() => void submit()}><CheckCircleOutlined/>{t(retry ? "Retry Posting" : "Save")}</button></footer>
  </div></div>;
}
