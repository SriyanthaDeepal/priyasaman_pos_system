import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { newRequestKey, requestMessage, RetailRequestError, retailRequest } from './retailApi';

type Option = { id: string; name: string };
type Reference = {
  categories: Option[]; accounts: Option[];
  expenses: { id: string; description: string; total: string; document: { number: string; businessDate: string } }[];
};

export default function RetailExpenses({ token }: { token: string }) {
  const [reference, setReference] = useState<Reference>();
  const [mode, setMode] = useState<'expense' | 'transfer'>('expense');
  const [accountId, setAccountId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ request: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    void retailRequest<Reference>('/expenses/reference', token).then(result => { if (active) setReference(result); })
      .catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const path = mode === 'expense' ? '/expenses' : '/fund-transfers';
    const payload = mode === 'expense' ? { categoryId, accountId, amount, description: description.trim() }
      : { sourceId: accountId, destinationId, amount };
    const request = JSON.stringify({ path, payload });
    if (pending.current && pending.current.request !== request) {
      setError('Retry the previous posting with the same details first.');
      return;
    }
    pending.current ??= { request, key: newRequestKey() };
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await retailRequest(path, token, payload, pending.current.key);
      pending.current = null;
      setAmount('');
      setDescription('');
      setMessage(mode === 'expense' ? 'Expense posted.' : 'Funds transfer recorded.');
      setReference(await retailRequest<Reference>('/expenses/reference', token));
    } catch (failure) {
      if (failure instanceof RetailRequestError && failure.status >= 400 && failure.status < 500) pending.current = null;
      setError(requestMessage(failure));
    } finally { setBusy(false); }
  }

  return <Stack spacing={2}>
    <Typography variant="h4">Cash and expenses</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {message && <Alert severity="success">{message}</Alert>}
    <Stack direction="row" spacing={2}>
      <Button onClick={() => setMode('expense')} disabled={busy}>Record expense</Button>
      <Button onClick={() => setMode('transfer')} disabled={busy}>Record funds transfer</Button>
    </Stack>
    <Stack component="form" spacing={2} onSubmit={submit}>
      <TextField select label={mode === 'expense' ? 'Payment account' : 'Source account'} value={accountId} required
        onChange={event => { setAccountId(event.target.value); setDestinationId(''); }}>
        {(reference?.accounts ?? []).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
      </TextField>
      {mode === 'expense' ? <>
        <TextField select label="Expense category" required value={categoryId} onChange={event => setCategoryId(event.target.value)}>
          {(reference?.categories ?? []).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
        </TextField>
        <TextField label="Description" required value={description} onChange={event => setDescription(event.target.value)} />
      </> : <TextField select label="Destination account" required value={destinationId}
        onChange={event => setDestinationId(event.target.value)}>
        {(reference?.accounts ?? []).filter(row => row.id !== accountId).map(row =>
          <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
      </TextField>}
      <TextField label="Amount" required value={amount} onChange={event => setAmount(event.target.value)} />
      <Button variant="contained" type="submit" disabled={busy || !reference}>Post {mode}</Button>
    </Stack>
    <Typography variant="h6">Recent expenses</Typography>
    {reference?.expenses.map(row => <Paper key={row.id} sx={{ p: 2 }}>
      <Typography>{row.document.number} · {row.document.businessDate.slice(0, 10)} · {row.description} · {row.total}</Typography>
    </Paper>)}
  </Stack>;
}
