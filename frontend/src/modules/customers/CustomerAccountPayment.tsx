import { useEffect, useRef, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from "@mui/material";
import { newRequestKey, requestMessage, RetailRequestError, retailRequest, type Catalog, type Register } from "../../retailApi";
import type { CustomerPurchase } from "./customerApi";

export default function CustomerAccountPayment({ token, purchases, language, onClose, onPosted }: {
  token: string;
  purchases: CustomerPurchase[];
  language: "EN" | "SI";
  onClose: () => void;
  onPosted: () => void;
}) {
  const si = language === "SI";
  const multiple = purchases.length > 1;
  const total = purchases.reduce((sum, purchase) => sum + Math.round(Number(purchase.outstanding) * 10000), 0) / 10000;
  const [method, setMethod] = useState("CASH");
  const [amount, setAmount] = useState(() => multiple ? total.toFixed(4).replace(/0+$/, "").replace(/\.$/, "") : purchases[0].outstanding);
  const [sessionId, setSessionId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [registers, setRegisters] = useState<Register[]>([]);
  const [accounts, setAccounts] = useState<Catalog["paymentAccounts"]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const lock = useRef(false);
  const pending = useRef<{ key: string; body: object } | null>(null);

  useEffect(() => {
    let current = true;
    void retailRequest<Register[]>("/cash-registers", token).then(rows => {
      if (!current) return;
      setRegisters(rows);
      const sessions = rows.flatMap(row => row.cashSession_registerId_list);
      if (sessions.length === 1) setSessionId(sessions[0].id);
    }, error => { if (current) setError(requestMessage(error)); });
    void retailRequest<Catalog>("/pos/catalog", token).then(catalog => {
      if (!current) return;
      setAccounts(catalog.paymentAccounts);
      if (catalog.paymentAccounts.length === 1) setAccountId(catalog.paymentAccounts[0].id);
    }, error => { if (current) setError(requestMessage(error)); });
    return () => { current = false; };
  }, [token]);

  const cash = method === "CASH";
  const canPost = /^\d{1,15}(\.\d{1,4})?$/.test(amount)
    && Number(amount) > 0 && Number(amount) <= total && Boolean(cash ? sessionId : accountId);
  const post = async () => {
    if (lock.current || (!pending.current && !canPost)) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const attempt = pending.current ?? {
        key: newRequestKey(),
        body: {
          ...(multiple
            ? { allocations: purchases.map(purchase => ({ saleId: purchase.id, amount: purchase.outstanding })) }
            : { saleId: purchases[0].id, amount }),
          method,
          cashSessionId: cash ? sessionId : undefined,
          accountId: cash ? undefined : accountId,
        },
      };
      pending.current = attempt;
      await retailRequest(multiple ? "/payments/customers/batch" : "/payments/customers", token, attempt.body, attempt.key);
      pending.current = null;
      onPosted();
    } catch (error) {
      if (error instanceof RetailRequestError && error.status >= 400 && error.status < 500 && error.status !== 408) pending.current = null;
      setRetry(pending.current !== null);
      setError(pending.current ? (si ? "ගෙවීම තහවුරු කිරීමට නැවත උත්සාහ කරන්න." : "Retry to confirm whether this payment was posted.") : requestMessage(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const disabled = busy || retry;
  return (
    <Dialog open fullWidth maxWidth="xs" slotProps={{ paper: { className: "pos-dialog" } }} onClose={() => { if (!disabled) onClose(); }}>
      <DialogTitle>{si ? "ණය ගෙවීම සටහන් කරන්න" : "Record credit payment"}</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
        <TextField label={si ? "ගෙවූ මුදල" : "Amount received"} value={amount} onChange={event => setAmount(event.target.value)}
          disabled={disabled} slotProps={{ htmlInput: { inputMode: "decimal", readOnly: multiple } }} />
        <TextField select label={si ? "ගෙවීමේ ක්‍රමය" : "Payment method"} value={method} onChange={event => setMethod(event.target.value)} disabled={disabled}>
          <MenuItem value="CASH">{si ? "මුදල්" : "Cash"}</MenuItem>
          <MenuItem value="BANK_TRANSFER">{si ? "බැංකු මාරුව" : "Bank transfer"}</MenuItem>
          <MenuItem value="CARD">{si ? "කාඩ්පත" : "Card"}</MenuItem>
          <MenuItem value="MOBILE">{si ? "ජංගම ගෙවීම" : "Mobile payment"}</MenuItem>
        </TextField>
        <TextField select label={cash ? (si ? "විවෘත මුදල් ලාච්චුව" : "Open register") : (si ? "ගෙවීම් ගිණුම" : "Payment account")}
          disabled={disabled} value={cash ? sessionId : accountId} onChange={event => cash ? setSessionId(event.target.value) : setAccountId(event.target.value)}>
          <MenuItem value="">{si ? "තෝරන්න" : "Select"}</MenuItem>
          {cash ? registers.flatMap(row => row.cashSession_registerId_list.map(session =>
            <MenuItem key={session.id} value={session.id}>{row.name}</MenuItem>)) :
            accounts.map(account => <MenuItem key={account.id} value={account.id}>{account.name}</MenuItem>)}
        </TextField>
        {error && <Alert severity="error">{error}</Alert>}
        {cash && !registers.some(row => row.cashSession_registerId_list.length > 0) &&
          <Alert severity="info">{si ? "මුදල් ගෙවීමකට විවෘත ලාච්චුවක් අවශ්‍යයි." : "Cash collections require an open register."}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button disabled={disabled} onClick={onClose}>{si ? "වසන්න" : "Close"}</Button>
        <Button variant="contained" disabled={busy || (!canPost && !retry)} onClick={() => void post()}>
          {retry ? (si ? "නැවත උත්සාහ කරන්න" : "Retry") : (si ? "ගෙවීම සුරකින්න" : "Record payment")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
