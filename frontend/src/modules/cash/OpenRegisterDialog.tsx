import { useRef, useState, type FormEvent } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import { newRequestKey, requestMessage, retailRequest, type Register } from "../../retailApi";

export default function OpenRegisterDialog({ token, terminalId, registers, language, finish }: {
  token: string; terminalId: string; registers: Register[]; language: "EN" | "SI";
  finish: (opened: boolean) => void;
}) {
  const si = language === "SI";
  const [currentRegister, setCurrentRegister] = useState<Pick<Register, "id" | "name"> | undefined>(registers[0]);
  const [amount, setAmount] = useState("0");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const posting = useRef<{ registerId: string; amount: string; key: string } | null>(null);

  async function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !/^\d{1,15}(\.\d{1,4})?$/.test(amount.trim())) return;
    setBusy(true);
    setError("");
    try {
      let id = currentRegister?.id;
      if (!id) {
        const register = await retailRequest<Pick<Register, "id" | "name">>("/cash-registers", token, {
          terminalId, name: "Cash Register",
        });
        id = register.id;
        setCurrentRegister(register);
      }
      const openingAmount = amount.trim();
      const previous = posting.current;
      const key = previous?.registerId === id && previous.amount === openingAmount ? previous.key : newRequestKey();
      posting.current = { registerId: id, amount: openingAmount, key };
      await retailRequest("/cash-registers/sessions", token, { registerId: id, openingAmount }, key);
      finish(true);
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open fullWidth maxWidth="xs" onClose={() => { if (!busy) finish(false); }}
    aria-labelledby="register-required-title" slotProps={{ paper: { className: "pos-dialog" } }}>
    <form onSubmit={event => void open(event)}>
      <DialogTitle id="register-required-title">{si ? "මුදල් ලාච්චුව විවෘත කරන්න" : "Open Cash Register"}</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
        {error && <Alert severity="error">{error}</Alert>}
        {!currentRegister ? <p>{si ? "මෙම පර්යන්තයට මුදල් ලාච්චුවක් සකසා නැත." : "This counter needs a cash register. An administrator can set it up here."}</p>
          : <TextField label={si ? "මුදල් ලාච්චුව" : "Register"} value={currentRegister.name}
            slotProps={{ input: { readOnly: true } }} />}
        <TextField label={si ? "ආරම්භක මුදල" : "Opening cash"} value={amount} onChange={event => setAmount(event.target.value)}
          autoFocus onFocus={event => event.target.select()}
          slotProps={{ htmlInput: { inputMode: "decimal", pattern: "[0-9]{1,15}(\\.[0-9]{1,4})?" } }} required disabled={busy} />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => finish(false)} disabled={busy}>{si ? "අවලංගු කරන්න" : "Cancel"}</Button>
        <Button type="submit" variant="contained" disabled={busy}>{currentRegister ? (si ? "විවෘත කරන්න" : "Open register")
          : (si ? "සකසා විවෘත කරන්න" : "Set up and open")}</Button>
      </DialogActions>
    </form>
  </Dialog>;
}
