import FinancialAmount from "../../components/common/FinancialAmount";
import PosDateTimeFilter from "../../components/common/PosDateTimeFilter";
import PosDialogCloseButton from "../../components/common/PosDialogCloseButton";
import BusinessDocumentHeader from "../../components/common/BusinessDocumentHeader";
import { documentBusiness } from "../settings/businessProfile";
import { useEffect, useId, useRef, useState } from "react";
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Paper } from "@mui/material";
import { ExpandMore, PrintOutlined, ReceiptLongOutlined } from "@mui/icons-material";
import ReceiptPrintDialog from "../../components/common/PrintButton/ReceiptPrintDialog";
import { requestMessage, retailRequest } from "../../retailApi";
import "./day-end.css";
import { retailPreviewEnabled } from "../../retailPreview";

type Counter = {
  id: string; name: string; terminal: string; openedAt: string; stillOpen: boolean;
  opening: string; expected: string; counted: string | null; variance: string | null;
  movements: { id: string; time: string; type: string; reference: string; amount: string }[];
};
type DayEnd = {
  today: string; finalizedAt: string | null; canFinalize: boolean;
  report: {
    date: string; timezone: string; currency: string; businessName: string; branchName: string; counters: Counter[];
    completedBills: number; netSales: string; creditSales: string; creditCollections: string;
    collected: { method: string; amount: string }[]; expenses: string; supplierPayments: string;
    withdrawals: string; refunds: string; transfers: string; activityCount: number;
  };
};

const paymentNames: Record<string, string> = {
  CASH: "Cash", CARD: "Card", BANK_TRANSFER: "Bank transfer",
  MOBILE: "Mobile payment", DIGITAL: "Digital payment", CHEQUE: "Cheque",
};
const sinhala: Record<string, string> = {
  "Day-End Summary": "දින අවසාන සාරාංශය",
  "Day-End Receipt": "දින අවසාන බිල්පත",
  "Business date": "ව්‍යාපාර දිනය",
  "Drawer reconciliation": "මුදල් ලාච්චු සැසඳීම",
  Counter: "මුදල් කවුළුව", Opening: "ආරම්භක මුදල", Expected: "අපේක්ෂිත මුදල",
  Counted: "ගණන් කළ මුදල", Difference: "වෙනස", Short: "හිඟය", Over: "අතිරික්තය",
  Open: "විවෘතයි", "Closed after this day": "මෙම දිනයෙන් පසු වැසුවා",
  "Session activity": "සැසියේ ගනුදෙනු", "No drawer sessions": "මුදල් ලාච්චු සැසි නැත",
  "No movements": "මුදල් ගනුදෙනු නැත", "Net sales": "ශුද්ධ විකුණුම්",
  "Completed bills": "අවසන් කළ බිල්පත්", "New customer credit": "නව පාරිභෝගික ණය",
  Sales: "විකුණුම්", "Money collected": "ලැබුණු මුදල්", "Credit bill payments": "ණය බිල්පත් ගෙවීම්",
  "Included in collections": "ලැබීම්වලට ඇතුළත්ය", "Other cash movements": "අනෙකුත් මුදල් ගනුදෙනු",
  Expenses: "වියදම්", "Supplier payments": "සැපයුම්කරු ගෙවීම්", "Owner withdrawals": "හිමිකරුගේ මුදල් ලබා ගැනීම්",
  Refunds: "මුදල් ආපසු ගෙවීම්", Transfers: "ගිණුම් අතර මාරු කිරීම්", Preview: "පෙරදසුන",
  Finalized: "අවසන් කළා", "Finalize day": "දිනය අවසන් කරන්න", "Confirm finalization": "දිනය අවසන් කිරීම තහවුරු කරන්න",
  "Save this summary as the finalized record for the selected date?": "තෝරාගත් දිනය සඳහා මෙම සාරාංශය අවසන් වාර්තාව ලෙස සුරකින්නද?",
  "Close all drawer sessions for this date to finalize.": "දිනය අවසන් කිරීමට අදාළ සියලු මුදල් ලාච්චු සැසි වසන්න.",
  Close: "වසන්න", Print: "මුද්‍රණය කරන්න", Refresh: "යාවත්කාලීන කරන්න",
  Loading: "පූරණය වෙමින් පවතී", Cancel: "අවලංගු කරන්න", "No payments": "ගෙවීම් නැත",
  CASH: "මුදල්", CARD: "කාඩ්", BANK_TRANSFER: "බැංකු මාරු", MOBILE: "ජංගම ගෙවීම්",
  DIGITAL: "ඩිජිටල් ගෙවීම්", CHEQUE: "චෙක්පත්",
  SALE: "විකිණීම", SALES_RETURN: "ආපසු භාර ගැනීම", SALE_CANCEL: "බිල්පත අවලංගු කිරීම",
  EXCHANGE: "භාණ්ඩ මාරුව", PAYMENT: "ගෙවීම", CASH_CLOSE: "ලාච්චු වෙනස",
  EXPENSE: "වියදම", FUND_TRANSFER: "මුදල් මාරුව", OWNER_DRAWING: "හිමිකරු මුදල් ලබා ගැනීම",
};

export default function DayEndDialog({ token, language, onClose }: {
  token: string; language: "EN" | "SI"; onClose: () => void;
}) {
  const heading = useId();
  const [date, setDate] = useState("");
  const [result, setResult] = useState<DayEnd>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [printError, setPrintError] = useState("");
  const [revision, setRevision] = useState(0);
  const savingRef = useRef(false);
  const si = language === "SI";
  const t = (key: string) => si ? sinhala[key] ?? key : key;

  useEffect(() => {
    const path = date ? `/day-end?date=${encodeURIComponent(date)}` : "/day-end";
    let active = true;
    void retailRequest<DayEnd>(path, token)
      .then(data => { if (active) setResult(data); })
      .catch(failure => { if (active) setError(requestMessage(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [date, revision, token]);

  const report = loading ? undefined : result?.report;
  const money = (value: string) => {
    const amount = Number(value).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${report?.currency === "LKR" ? si ? "රු." : "Rs." : report?.currency ?? ""} ${amount}`;
  };
  const time = (value: string) => new Intl.DateTimeFormat(si ? "si-LK" : "en-LK", {
    dateStyle: "short", timeStyle: "short", timeZone: report?.timezone,
  }).format(new Date(value));
  const difference = (value: string | null) => {
    if (value === null) return "—";
    const numeric = Number(value);
    if (numeric === 0) return money("0");
    return `${t(numeric < 0 ? "Short" : "Over")} ${money(String(Math.abs(numeric)))}`;
  };
  const refresh = () => {
    setError("");
    setConfirming(false);
    setLoading(true);
    setResult(undefined);
    setRevision(value => value + 1);
  };
  const finalize = async () => {
    if (!report || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      setResult(await retailRequest<DayEnd>("/day-end", token, { date: report.date }));
      setConfirming(false);
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const sections = report ? [
    { title: "Sales", rows: [
      [t("Net sales"), money(report.netSales)],
      [t("Completed bills"), String(report.completedBills)],
      [t("New customer credit"), money(report.creditSales)],
    ] },
    { title: "Money collected", rows: [
      ...report.collected.map(row => [si ? t(row.method) : paymentNames[row.method] ?? row.method, money(row.amount)]),
      [`${t("Credit bill payments")} (${t("Included in collections")})`, money(report.creditCollections)],
    ] },
    { title: "Other cash movements", rows: [
      [t("Expenses"), money(report.expenses)], [t("Supplier payments"), money(report.supplierPayments)],
      [t("Owner withdrawals"), money(report.withdrawals)], [t("Refunds"), money(report.refunds)],
      [t("Transfers"), money(report.transfers)],
    ] },
  ] : [];
  const counterValues = (row: Counter) => [
    [t("Opening"), money(row.opening)],
    [t("Expected"), money(row.expected)],
    [t("Counted"), row.counted === null ? t(row.stillOpen ? "Open" : "Closed after this day") : money(row.counted)],
    [t("Difference"), difference(row.variance)],
  ];
  const print = report && <article className="day-end-thermal" lang={si ? "si" : "en"}>
    <style>{`
      .day-end-thermal { padding: 0 3mm; color: #000; font: 11px/1.45 "Noto Sans Sinhala", "Nirmala UI", Arial, sans-serif; overflow-wrap: anywhere; }
      .day-end-thermal h1, .day-end-thermal p { margin: 0; }
      .day-end-thermal header { text-align: center; font-weight: 700; }
      .day-end-thermal h1 { font-size: 17px; margin-bottom: 2px; }
      .day-end-thermal .day-end-thermal-meta { margin-top: 9px; padding-block: 8px; }
      .day-end-thermal section { border-top: 1px dashed #000; padding-block: 6px; }
      .day-end-thermal h2 { margin: 0 0 4px; font-size: 12px; }
      .day-end-thermal .day-end-thermal-counter { padding-block: 4px; break-inside: avoid; }
      .day-end-thermal .day-end-thermal-row { display: flex; justify-content: space-between; gap: 6px; break-inside: avoid; }
      .day-end-thermal .day-end-thermal-row span:last-child { text-align: right; flex-shrink: 0; }
    `}</style>
    <header><BusinessDocumentHeader business={documentBusiness(report.businessName)} language={language} compact /><p>{t("Day-End Receipt")}</p></header>
    <div className="day-end-thermal-meta">
      <p>{report.branchName}</p>
      <p>{t("Business date")}: {report.date}</p>
      <p>{result?.finalizedAt ? `${t("Finalized")} · ${time(result.finalizedAt)}` : t("Preview")}</p>
    </div>
    <section>
      <h2>{t("Drawer reconciliation")}</h2>
      {!report.counters.length && <p>{t("No drawer sessions")}</p>}
      {report.counters.map(row => <div key={row.id} className="day-end-thermal-counter">
        <strong>{row.name}</strong> · {time(row.openedAt)}
        {counterValues(row).map(([name, amount]) => <p key={name} className="day-end-thermal-row">
          <span>{name}</span><span>{amount}</span>
        </p>)}
      </div>)}
    </section>
    {sections.map(section => <section key={section.title}><h2>{t(section.title)}</h2>
      {section.rows.map(([name, amount]) => <p key={name} className="day-end-thermal-row">
        <span>{name}</span><span>{amount}</span>
      </p>)}
    </section>)}
  </article>;
  const openRegisters = report?.counters.some(row => row.stillOpen);

  return <><Dialog open fullWidth maxWidth="md" scroll="paper" className="cash-dialog day-end"
    onClose={saving ? undefined : onClose} aria-labelledby={heading}>
    <DialogTitle id={heading} className="cash-dialog-title">
      <ReceiptLongOutlined /><span>{t("Day-End Summary")}</span>
      <PosDialogCloseButton label={t("Close")} onClick={onClose} disabled={saving}/>
    </DialogTitle>
    <DialogContent dividers>
      <div className="day-end-toolbar">
        <PosDateTimeFilter language={language} mode="single" max={result?.today} disabled={saving||loading} value={{period:"custom",start:date||result?.today||"",end:date||result?.today||"",from:"",to:""}} onChange={v=>{if(v.start===(date||result?.today))return;setError("");setConfirming(false);setLoading(true);setResult(undefined);setDate(v.start)}}/>
        <button className="cash-button" onClick={refresh} disabled={loading || saving}>{t("Refresh")}</button>
        {report && <strong className="day-end-status">
          {report.branchName} · {result?.finalizedAt ? `${t("Finalized")} · ${time(result.finalizedAt)}` : t("Preview")}
        </strong>}
      </div>
      {loading && <p role="status">{t("Loading")}…</p>}
      {error && <Alert severity="error">{error}</Alert>}
      {report && <>{retailPreviewEnabled&&<p className="day-end-preview-note">{si?"පෙරදසුනේ මුදල් ගනුදෙනු පමණි. විකුණුම් දත්ත සම්බන්ධ කර නැත.":"Preview cash operations only. Sales and payment-method totals are not connected."}</p>}
        <section className="day-end-section day-end-reconciliation">
          <h3>{t("Drawer reconciliation")}</h3>
          {!report.counters.length && <p>{t("No drawer sessions")}</p>}
          {report.counters.map(row => <details key={row.id} className="day-end-counter">
            <summary>
              <span><strong className="day-end-counter-name"><ExpandMore fontSize="small" aria-hidden="true" />{row.name}</strong>
                <small>{row.terminal === row.name ? "" : `${row.terminal} · `}{time(row.openedAt)}</small></span>
              {counterValues(row).map(([name, amount], index) => <span key={name}
                className={`day-end-counter-metric${index===1?" day-end-expected":index===2&&row.counted===null?row.stillOpen?" day-end-count-status day-end-count-open":" day-end-count-status":index===3&&row.variance!==null&&Number(row.variance)!==0?Number(row.variance)<0?" day-end-short":" day-end-over":""}`}>
                <small>{name}</small><strong>{amount}</strong>
              </span>)}
            </summary>
            {row.movements.length ? <div className="day-end-movements">
              <strong className="day-end-movements-heading">{t("Session activity")}</strong>
              {row.movements.map(movement => <div key={movement.id} className="day-end-movement-line">
                <span>{time(movement.time)} · {t(movement.type)} #{movement.reference}</span>
                <strong><FinancialAmount value={String(money(movement.amount))}/></strong>
              </div>)}
            </div> : <div className="day-end-movements-empty">
              <strong>{t("Session activity")}</strong>
              <span>{t("No movements")}</span>
            </div>}
          </details>)}
        </section>
        <div className="day-end-approved-columns"><section className="day-end-section"><h3>{t("Sales")}</h3><dl>{sections[0].rows.slice(1).map(([name,amount])=><div key={name}><dt>{name}</dt><dd>{retailPreviewEnabled?"—":amount}</dd></div>)}</dl><div className="day-end-net-sales"><span>{t("Net sales")}</span><strong><FinancialAmount value={String(retailPreviewEnabled?"—":money(report.netSales))}/></strong></div><h3 className="day-end-collected-heading">{t("Money collected")}</h3><dl>{retailPreviewEnabled?<div><dt>{t("No payments")}</dt><dd>—</dd></div>:sections[1].rows.map(([name,amount])=><div key={name}><dt>{name}</dt><dd>{amount}</dd></div>)}</dl></section><section className="day-end-section day-end-other-movements"><h3>{t("Other cash movements")}</h3><dl>{sections[2].rows.map(([name,amount])=><div key={name} className={name===t("Transfers")?"day-end-neutral":"day-end-outgoing"}><dt>{name}</dt><dd>{amount}</dd></div>)}</dl><p className="day-end-transfer-note">{si?"ගිණුම් අතර මාරු කිරීම් ව්‍යාපාරික වියදම් නොවේ.":"Internal transfers are not business expenses."}</p></section></div>
      </>}
    </DialogContent>
    {report && ((!result?.finalizedAt && openRegisters) || confirming) && <div className="day-end-action-notices">
      {!result?.finalizedAt && openRegisters && <Alert severity="info">{t("Close all drawer sessions for this date to finalize.")}</Alert>}
      {confirming && <Alert severity="warning">{t("Save this summary as the finalized record for the selected date?")}</Alert>}
    </div>}
    <DialogActions className="cash-dialog-footer day-end-footer">
      <button className="cash-button" disabled={saving} onClick={confirming ? () => setConfirming(false) : onClose}>{t(confirming ? "Cancel" : "Close")}</button>
      {report && !confirming && <button className="cash-button day-end-print" disabled={saving}
        onClick={() => { setPrintError(""); setReceiptOpen(true); }}><PrintOutlined />{t("Print")}</button>}
      {report && result?.canFinalize && !result.finalizedAt && <button className="cash-button cash-primary"
        disabled={saving || openRegisters || (!report.activityCount && !report.counters.length)}
        onClick={confirming ? () => void finalize() : () => setConfirming(true)}>
        {t(confirming ? "Confirm finalization" : "Finalize day")}
      </button>}
    </DialogActions>
  </Dialog>
    {receiptOpen && report && print && <ReceiptPrintDialog
      title={t("Day-End Receipt")} documentTitle={`Day-End ${report.date}`} language={language}
      content={<Paper elevation={0} sx={{ width: "80mm", maxWidth: "100%", mx: "auto", py: 1.5 }}>
        {printError && <Alert severity="error">{printError}</Alert>}
        {print}
      </Paper>}
      printContent={print} onClose={() => setReceiptOpen(false)} onPrintError={setPrintError}
    />}
  </>;
}
