import FinancialAmount from "../../components/common/FinancialAmount";
import PosDateTimeFilter from "../../components/common/PosDateTimeFilter";
import PosDialogCloseButton from "../../components/common/PosDialogCloseButton";
import BusinessDocumentHeader from "../../components/common/BusinessDocumentHeader";
import { documentBusiness } from "../settings/businessProfile";
import { useEffect, useId, useRef, useState } from "react";
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Paper } from "@mui/material";
import { CheckCircleOutlined, ExpandMore, PrintOutlined, ReceiptLongOutlined, PointOfSaleOutlined } from "@mui/icons-material";
import ReceiptPrintDialog from "../../components/common/PrintButton/ReceiptPrintDialog";
import { requestMessage, retailRequest } from "../../retailApi";
import "./day-end.css";
import { retailPreviewEnabled } from "../../retailPreview";

type Counter = {
  id: string; registerId?: string; terminalId?: string; name: string; terminal: string; openedAt: string; stillOpen: boolean;
  opening: string; expected: string; counted: string | null; variance: string | null;
  movements: { id: string; time: string; type: string; reference: string; amount: string }[];
};
type DayEndFinancial = {
  completedBills: number; netSales: string; creditSales: string; creditCollections: string;
  collected: { method: string; amount: string }[]; expenses: string; supplierPayments: string;
  withdrawals: string; refunds: string; transfers: string; activityCount: number;
};
type DayEndTerminal = { id: string; code: string; name: string; active: boolean; financial?: DayEndFinancial };
type DayEnd = {
  today: string; finalizedAt: string | null; canFinalize: boolean;
  report: DayEndFinancial & {
    date: string; timezone: string; currency: string; businessName: string; branchName: string; counters: Counter[];
    terminals?: DayEndTerminal[];
  };
};

// A terminal can have multiple shifts and registers. Use only the latest shift per
// register for the balance strip; all individual sessions remain available below.
function latestDrawerBalances(counters: Counter[]) {
  const latest = new Map<string, Counter>();
  for (const counter of counters) {
    const key = counter.registerId ?? JSON.stringify([counter.terminalId ?? counter.terminal, counter.name]);
    const previous = latest.get(key);
    if (!previous || counter.openedAt.localeCompare(previous.openedAt) >= 0) latest.set(key, counter);
  }
  const rows = [...latest.values()];
  const sum = (field: "opening" | "expected" | "counted" | "variance") =>
    rows.length && rows.every(row => row[field] !== null) ? String(rows.reduce((total, row) => total + Number(row[field]), 0)) : null;
  return { opening: sum("opening"), expected: sum("expected"), counted: sum("counted"), variance: sum("variance") };
}

const paymentNames: Record<string, string> = {
  CASH: "Cash", CARD: "Card", BANK_TRANSFER: "Bank transfer",
  MOBILE: "Mobile payment", DIGITAL: "Digital payment", CHEQUE: "Cheque",
};
const sinhala: Record<string, string> = {
  "Day-End Summary": "දින අවසාන සාරාංශය",
  "Day-End Receipt": "දින අවසාන බිල්පත",
  "Business date": "ව්‍යාපාර දිනය",
  "Drawer reconciliation": "මුදල් ලාච්චු සැසඳීම",
  Counter: "මුදල් ලාච්චුව", Status: "තත්ත්වය", Closed: "වසා ඇත", "Not counted": "ගණන් කර නැත", Opening: "ආරම්භක මුදල", Expected: "අපේක්ෂිත මුදල",
  Counted: "ගණන් කළ මුදල", Difference: "වෙනස", Short: "හිඟය", Over: "අතිරික්තය",
  Open: "විවෘතයි", "Closed after this day": "මෙම දිනයෙන් පසු වැසුවා",
  "Session activity": "සැසියේ ගනුදෙනු", "No drawer sessions": "මුදල් ලාච්චු සැසි නැත",
  "No movements": "මුදල් ගනුදෙනු නැත", "Net sales": "ශුද්ධ විකුණුම්",
  "Completed bills": "අවසන් කළ බිල්පත්", "New customer credit": "නව පාරිභෝගික ණය",
  Sales: "විකුණුම්", "Money collected": "ලැබුණු මුදල්", "Credit bill payments": "ණය බිල්පත් ගෙවීම්",
  "Sales Summary": "විකුණුම් සාරාංශය", "Payment Collections": "මුදල් ලැබීම්",
  "POS terminals": "POS පර්යන්ත", "All terminals": "සියලු පර්යන්ත", "Not opened": "විවෘත කර නැත", "No drawer": "මුදල් ලාච්චුවක් නැත", "Inactive": "අක්‍රීයයි", "Unassigned": "පවරා නැත",
  "No terminal financial breakdown saved for this date": "මෙම දිනයේ පර්යන්ත අනුව මුදල් විස්තර සුරක්ෂිත කර නැත", "Not finalized": "අවසන් කර නැත", "Retry": "නැවත උත්සාහ කරන්න",
  "Credit sales": "ණයට කළ විකුණුම්", "Customer debt repayments": "පාරිභෝගික ණය පියවීම්",
  "— indicates unavailable data": "— දත්ත ලබා ගත නොහැකි බව දක්වයි",
  "Other payments": "අනෙකුත් ගෙවීම්", "Total received": "මුළු ලැබීම්", "Total other payments": "මුළු අනෙකුත් ගෙවීම්",
  "Sales data unavailable": "විකුණුම් දත්ත නොමැත", "Collection data unavailable": "මුදල් ලැබීම් දත්ත නොමැත",
  "Internal transfers": "ගිණුම් අතර මාරු කිරීම්", "Not included in other payments": "අනෙකුත් ගෙවීම්වලට ඇතුළත් නොවේ",
  "Included in collections": "ලැබීම්වලට ඇතුළත්ය", "Other cash movements": "අනෙකුත් මුදල් ගනුදෙනු",
  Expenses: "වියදම්", "Supplier payments": "සැපයුම්කරු ගෙවීම්", "Owner withdrawals": "හිමිකරුගේ මුදල් ලබා ගැනීම්",
  Refunds: "මුදල් ආපසු ගෙවීම්", Transfers: "ගිණුම් අතර මාරු කිරීම්", Preview: "පෙරදසුන",
  Finalized: "අවසන් කළා", "Finalize day": "දිනය අවසන් කරන්න", "Confirm finalization": "දිනය අවසන් කිරීම තහවුරු කරන්න",
  "Finalize branch day": "ශාඛාවේ දිනය අවසන් කරන්න", "Save the day-end summary for all terminals in this branch?": "මෙම ශාඛාවේ සියලු පර්යන්ත සඳහා දින අවසාන සාරාංශය සුරකින්නද?",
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
  const [selectedTerminalId, setSelectedTerminalId] = useState("");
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

  // Old finalized snapshots do not have terminal ids or financial subtotals.
  // Never substitute branch totals for a terminal in those historical records.
  const terminals: DayEndTerminal[] = report?.terminals ?? Array.from(new Map((report?.counters ?? []).map(row => {
    const id = row.terminalId ?? row.terminal;
    return [id, { id, code: row.terminal, name: row.terminal, active: true }] as const;
  })).values());
  const selectedTerminal = terminals.find(row => row.id === selectedTerminalId);
  const selectedName = selectedTerminal ? (selectedTerminal.id === "__unassigned" ? t("Unassigned") : selectedTerminal.code || selectedTerminal.name) : t("All terminals");
  const selectedCounters = (report?.counters ?? []).filter(row => !selectedTerminal || (row.terminalId ?? row.terminal) === selectedTerminal.id);
  const financial = selectedTerminal ? selectedTerminal.financial : report;
  const balances = latestDrawerBalances(selectedCounters);
  const cashValue = (value: string | null) => value === null ? "—" : money(value);
  const terminalStatus = (rows: Counter[], terminal?: DayEndTerminal) =>
    terminal?.id === "__unassigned" ? "Unassigned" : rows.some(row => row.stillOpen) ? "Open" :
      rows.length ? "Closed" : terminal?.active === false ? "Inactive" : terminal?.financial?.activityCount ? "No drawer" : "Not opened";
  const salesAvailable = !!financial && !retailPreviewEnabled;
  const payAvailable = !!financial;
  const paidRows: [string, string][] = [
    [t("Expenses"), payAvailable ? money(financial!.expenses) : "—"],
    [t("Supplier payments"), payAvailable ? money(financial!.supplierPayments) : "—"],
    [t("Owner withdrawals"), payAvailable ? money(financial!.withdrawals) : "—"],
    [t("Refunds"), payAvailable ? money(financial!.refunds) : "—"],
  ];
  const collectionMethods = Array.from(new Set([...Object.keys(paymentNames), ...(financial?.collected.map(row => row.method) ?? [])]));
  const collectionAmount = (method: string) => salesAvailable ? money(String(financial!.collected.filter(row => row.method === method).reduce((sum, row) => sum + Number(row.amount), 0))) : "—";
  const totalReceived = salesAvailable ? money(String(financial!.collected.reduce((sum, row) => sum + Number(row.amount), 0))) : "—";
  const totalOtherPayments = payAvailable ? money(String([financial!.expenses, financial!.supplierPayments, financial!.withdrawals, financial!.refunds].reduce((sum, amount) => sum + Number(amount), 0))) : "—";
  const sections = [
    { title: "Sales Summary", rows: [
      [t("Net sales"), salesAvailable ? money(financial!.netSales) : "—"],
      [t("Completed bills"), salesAvailable ? String(financial!.completedBills) : "—"],
      [t("Credit sales"), salesAvailable ? money(financial!.creditSales) : "—"],
    ] },
    { title: "Payment Collections", rows: [
      ...collectionMethods.map(method => [si ? t(method) : paymentNames[method] ?? method, collectionAmount(method)]),
      [`${t("Customer debt repayments")} (${t("Included in collections")})`, salesAvailable ? money(financial!.creditCollections) : "—"],
      [t("Total received"), totalReceived],
    ] },
    { title: "Other payments", rows: [...paidRows, [t("Total other payments"), totalOtherPayments]] },
    { title: "Internal transfers", rows: [[t("Transfers"), payAvailable ? money(financial!.transfers) : "—"]] },
  ];
  const counterValues = (row: Counter) => [
    [t("Opening"), money(row.opening)],
    [t("Expected"), money(row.expected)],
    [t("Counted"), cashValue(row.counted)],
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
      {!retailPreviewEnabled && <p>{report.branchName}</p>}
      <p>{selectedName}</p>
      <p>{t("Business date")}: {report.date}</p>
      <p>{result?.finalizedAt ? `${t("Finalized")} · ${time(result.finalizedAt)}` : t("Not finalized")}</p>
    </div>
    <section>
      <h2>{t("Drawer reconciliation")}</h2>
      {!selectedCounters.length && <p>{t("No drawer sessions")}</p>}
      {selectedCounters.map(row => <div key={row.id} className="day-end-thermal-counter">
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
  const terminalButton = (terminal?: DayEndTerminal) => {
    const rows = (report?.counters ?? []).filter(row => !terminal || (row.terminalId ?? row.terminal) === terminal.id);
    const summary = latestDrawerBalances(rows);
    const id = terminal?.id ?? "";
    const selected = id === (selectedTerminal?.id ?? "");
    const state = terminal ? terminalStatus(rows, terminal) : "";
    return <button key={id || "all"} type="button" className="day-end-terminal-tile" aria-pressed={selected} disabled={saving || confirming}
      onClick={() => setSelectedTerminalId(id)}>
      <span className="day-end-tile-top"><strong>{terminal ? terminal.id === "__unassigned" ? t("Unassigned") : terminal.code || terminal.name : t("All terminals")}</strong>
        <span className={`day-end-register-status ${state === "Open" ? "is-open" : "is-closed"}`}>{terminal ? t(state) : terminals.length}</span>
      </span>
      {terminal?.code && terminal.name !== terminal.code && <small className="day-end-terminal-name">{terminal.name}</small>}
      <span className="day-end-tile-balance"><span>{t("Expected")}</span><strong><FinancialAmount value={cashValue(summary.expected)}/></strong></span>
      <span className="day-end-tile-counted"><span>{t("Counted")}</span><strong><FinancialAmount value={cashValue(summary.counted)}/></strong></span>
    </button>;
  };

  return <><Dialog open fullScreen maxWidth={false} scroll="paper" className="cash-dialog day-end"
    onClose={saving ? undefined : onClose} aria-labelledby={heading}>
    <DialogTitle id={heading} className="cash-dialog-title day-end-title">
      <ReceiptLongOutlined/><span>{t("Day-End Summary")}</span>
      {report && !retailPreviewEnabled && <small className="day-end-branch">{report.branchName}</small>}
      {result?.finalizedAt && <span className="day-end-status"><CheckCircleOutlined fontSize="small"/>{t("Finalized")} · {time(result.finalizedAt)}</span>}
      <div className="day-end-title-date"><PosDateTimeFilter language={language} mode="single" max={result?.today} disabled={saving||loading||confirming} value={{period:"custom",start:date||result?.today||"",end:date||result?.today||"",from:"",to:""}} onChange={v=>{if(v.start===(date||result?.today))return;setError("");setConfirming(false);setLoading(true);setResult(undefined);setSelectedTerminalId("");setDate(v.start)}}/></div>
      <PosDialogCloseButton label={t("Close")} onClick={onClose} disabled={saving}/>
    </DialogTitle>
    <DialogContent dividers className="day-end-content">
      {loading && <p role="status">{t("Loading")}…</p>}
      {error && <Alert severity="error" action={!report && <button className="cash-button" disabled={loading||saving} onClick={refresh}>{t("Retry")}</button>}>{error}</Alert>}
      {report && <div className="day-end-workspace">
        <section className="day-end-terminal-pane day-end-section">
          <h3><PointOfSaleOutlined fontSize="small"/>{t("POS terminals")}<span>{terminals.length}</span></h3>
          <div className="day-end-terminal-list">{terminalButton()}{terminals.map(terminalButton)}</div>
        </section>
        <div className="day-end-detail-pane" aria-live="polite">
          <div className="day-end-identity"><strong><PointOfSaleOutlined fontSize="small"/>{selectedName}</strong>
            <span>{selectedTerminal ? t(terminalStatus(selectedCounters, selectedTerminal)) : `${terminals.length} · ${t("POS terminals")}`}</span>
          </div>
          <div className="day-end-reconcile-strip" aria-label={t("Drawer reconciliation")}>
            {([["Opening", balances.opening],["Expected", balances.expected],["Counted", balances.counted],["Difference", balances.variance]] as const).map(([label,value]) => <div key={label} className={label==="Expected"?"expected":label==="Difference"&&value!==null&&Number(value)!==0?Number(value)<0?"short":"over":""}>
              <span>{t(label)}</span><strong><FinancialAmount value={label==="Difference"?difference(value):cashValue(value)}/></strong>
            </div>)}
          </div>
          <div className="day-end-sales-strip" aria-label={t("Sales Summary")}>
            <div><span>{t("Completed bills")}</span><strong>{salesAvailable ? financial!.completedBills : "—"}</strong></div>
            <div><span>{t("Credit sales")}</span><strong><FinancialAmount value={salesAvailable ? money(financial!.creditSales) : "—"}/></strong></div>
            <div><span>{t("Net sales")}</span><strong><FinancialAmount value={salesAvailable ? money(financial!.netSales) : "—"}/></strong></div>
          </div>
          <div className="day-end-money-grid">
            <section className="day-end-section day-end-report-card day-end-received-card">
              <h3>{t("Payment Collections")}</h3>
              <dl className="day-end-report-rows">{collectionMethods.map(method => <div key={method}><dt>{si ? t(method) : paymentNames[method] ?? method}</dt><dd><FinancialAmount value={collectionAmount(method)}/></dd></div>)}</dl>
              <div className="day-end-credit-detail"><span>{t("Customer debt repayments")} <small>{t("Included in collections")}</small></span><strong><FinancialAmount value={salesAvailable ? money(financial!.creditCollections) : "—"}/></strong></div>
              <div className="day-end-report-total"><span>{t("Total received")}</span><strong><FinancialAmount value={totalReceived}/></strong></div>
            </section>
            <section className="day-end-section day-end-report-card day-end-paid-card">
              <h3>{t("Other payments")}</h3>
              <dl className="day-end-report-rows">{paidRows.map(([name,amount]) => <div key={name}><dt>{name}</dt><dd><FinancialAmount value={amount}/></dd></div>)}</dl>
              <div className="day-end-report-total"><span>{t("Total other payments")}</span><strong><FinancialAmount value={totalOtherPayments}/></strong></div>
            </section>
          </div>
          <section className="day-end-transfer-strip"><div><strong>{t("Internal transfers")}</strong><small>{t("Not included in other payments")}</small></div><strong><FinancialAmount value={payAvailable ? money(financial!.transfers) : "—"}/></strong></section>
          {selectedTerminal && !financial && <p className="day-end-availability-note">{t("No terminal financial breakdown saved for this date")}</p>}
          {retailPreviewEnabled && <p className="day-end-availability-note">{t("— indicates unavailable data")}</p>}
          {selectedCounters.length>0 && <details className="day-end-session-details">
            <summary><ExpandMore fontSize="small"/>{t("Session activity")} <strong>{selectedCounters.length}</strong></summary>
            {selectedCounters.map(row => <details className="day-end-session-entry" key={row.id}><summary><ExpandMore fontSize="small"/><span><strong>{row.name}</strong><small>{time(row.openedAt)}</small></span><span className={`day-end-register-status ${row.stillOpen?"is-open":"is-closed"}`}>{t(row.stillOpen?"Open":row.counted===null?"Closed after this day":"Closed")}</span></summary>
              <dl className="day-end-session-balances">{counterValues(row).map(([name,amount])=><div key={name}><dt>{name}</dt><dd>{amount}</dd></div>)}</dl>
              {row.movements.length?row.movements.map(movement=><div className="day-end-movement-line" key={movement.id}><span>{time(movement.time)} · {t(movement.type)} #{movement.reference}</span><strong><FinancialAmount value={money(movement.amount)}/></strong></div>):<div className="day-end-empty">{t("No movements")}</div>}
            </details>)}
          </details>}
        </div>
      </div>}
    </DialogContent>
    {report && ((!result?.finalizedAt && openRegisters) || confirming) && <div className="day-end-action-notices">
      {!result?.finalizedAt && openRegisters && <Alert severity="info">{t("Close all drawer sessions for this date to finalize.")}</Alert>}
      {confirming && <Alert severity="warning">{t("Save the day-end summary for all terminals in this branch?")}</Alert>}
    </div>}
    <DialogActions className="cash-dialog-footer day-end-footer">
      <button className="cash-button" disabled={saving} onClick={confirming ? () => setConfirming(false) : onClose}>{t(confirming ? "Cancel" : "Close")}</button>
      {report && !confirming && <button className="cash-button day-end-print" disabled={saving || !financial}
        onClick={() => { setPrintError(""); setReceiptOpen(true); }}><PrintOutlined />{t("Print")}</button>}
      {report && result?.canFinalize && !result.finalizedAt && <button className="cash-button cash-primary"
        disabled={saving || openRegisters || (!report.activityCount && !report.counters.length)}
        onClick={confirming ? () => void finalize() : () => setConfirming(true)}>
        {t(confirming ? "Confirm finalization" : "Finalize branch day")}
      </button>}
    </DialogActions>
  </Dialog>
    {receiptOpen && report && print && <ReceiptPrintDialog
      title={t("Day-End Receipt")} documentTitle={`Day-End ${report.date} - ${selectedName}`} language={language}
      content={<Paper elevation={0} sx={{ width: "80mm", maxWidth: "100%", mx: "auto", py: 1.5 }}>
        {printError && <Alert severity="error">{printError}</Alert>}
        {print}
      </Paper>}
      printContent={print} onClose={() => setReceiptOpen(false)} onPrintError={setPrintError}
    />}
  </>;
}
