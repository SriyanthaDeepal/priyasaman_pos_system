import { useEffect, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { AccountBalanceWalletOutlined, Close, ReceiptLongOutlined } from "@mui/icons-material";
import { requestMessage, retailRequest } from "../../retailApi";
import { saleInvoice } from "../sales/saleBarcode";

type Entry = {
  id: string;
  createdAt: string;
  debit: string;
  credit: string;
  entry: { description: string; entryDate: string; document: { number: string; documentType: string } };
};

const sinhalaDescriptions: Record<string, string> = {
  "Retail sale": "විකිණීම",
  "Customer payment": "පාරිභෝගික ගෙවීම",
};

export default function CustomerStatementDialog({ token, customerId, name, language, onClose }: {
  token: string; customerId: string; name: string; language: "EN" | "SI"; onClose: () => void;
}) {
  const si = language === "SI";
  const closeLabel = si ? "වසන්න" : "Close";
  const [statement, setStatement] = useState<{ balance: string; entries: Entry[] }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    const load = async () => {
      const entries: Entry[] = [];
      let after: string | undefined;
      let balance: string;
      do {
        const page: { balance: string; entries: Entry[] } = await retailRequest(
          `/customers/${customerId}/statement${after ? `?after=${encodeURIComponent(after)}` : ""}`,
          token,
        );
        balance = page.balance;
        entries.push(...page.entries);
        after = page.entries.length === 50 ? page.entries[49].id : undefined;
      } while (current && after);
      if (current) setStatement({ balance, entries: entries.sort((a,b) => b.entry.entryDate.localeCompare(a.entry.entryDate) || b.createdAt.localeCompare(a.createdAt)) });
    };
    void load().catch(error => { if (current) setError(requestMessage(error)); });
    return () => { current = false; };
  }, [token, customerId]);
  const dateFormat = new Intl.DateTimeFormat(si ? "si-LK" : "en-LK", { dateStyle: "medium", timeZone: "UTC" });
  const money = (value: string) => `${si ? "රු." : "Rs."} ${Number(value).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="cus-statement-title"
      slotProps={{ paper: { className: "pos-dialog cus-statement" } }}>
      <DialogTitle className="cus-statement-heading" id="cus-statement-title">
        <ReceiptLongOutlined aria-hidden="true" />
        <span>
          <strong>{si ? "ණය ගිණුම් ප්‍රකාශය" : "Credit statement"}</strong>
          <small>{name}</small>
        </span>
        <IconButton aria-label={closeLabel} onClick={onClose}><Close /></IconButton>
      </DialogTitle>
      <DialogContent className="cus-statement-content">
        {error ? <Alert severity="error">{error}</Alert> : !statement ? <p className="cus-empty" role="status">{si ? "පූරණය වෙමින් පවතී…" : "Loading statement…"}</p> : <>
          <div className="cus-statement-balance">
            <span><AccountBalanceWalletOutlined aria-hidden="true" />{si ? "ශාඛාවේ ශේෂය" : "Branch balance"}</span>
            <strong>{money(statement.balance)}</strong>
          </div>
          {!statement.entries.length ? <p className="cus-empty">{si ? "ණය ගනුදෙනු නැත." : "No credit entries."}</p> : <div className="cus-statement-ledger" tabIndex={0} role="region" aria-label={si ? "ණය ගනුදෙනු" : "Credit transactions"}>
            <table>
              <thead><tr>
                <th scope="col">{si ? "දිනය" : "Date"}</th>
                <th scope="col">{si ? "ගනුදෙනුව" : "Transaction"}</th>
                <th scope="col" className="cus-statement-amount">{si ? "හර" : "Debit"}</th>
                <th scope="col" className="cus-statement-amount">{si ? "බැර" : "Credit"}</th>
              </tr></thead>
              <tbody>{statement.entries.map(({ id, entry, debit, credit }) => <tr key={id}>
                <td><time dateTime={entry.entryDate.slice(0, 10)}>{dateFormat.format(new Date(entry.entryDate))}</time></td>
                <td><span className="cus-statement-transaction">{(si && sinhalaDescriptions[entry.description]) || entry.description}</span><small>#{saleInvoice(entry.document)}</small></td>
                <td className="cus-statement-amount">{Number(debit) ? money(debit) : <span className="cus-statement-zero">—</span>}</td>
                <td className="cus-statement-amount">{Number(credit) ? <span className="cus-statement-credit">{money(credit)}</span> : <span className="cus-statement-zero">—</span>}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </>}
      </DialogContent>
      <DialogActions className="cus-statement-actions"><Button variant="outlined" onClick={onClose}>{closeLabel}</Button></DialogActions>
    </Dialog>
  );
}
