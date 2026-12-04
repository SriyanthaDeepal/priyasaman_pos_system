import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Checkbox, FormControlLabel, Paper, Stack, TextField, Typography } from '@mui/material';
import { requestMessage, retailRequest } from './retailApi';

type Contact = {
  id: string; code: string; name: string; phone?: string; email?: string; address?: string;
  creditLimit: string; paymentTerms: number; active: boolean; creditEnabled?: boolean; contactPerson?: string; category?: string;
};
type Statement = {
  balance: string;
  entries: { id: string; debit: string; credit: string; entry: { description: string; entryDate: string } }[];
};
const empty: Contact = { id: '', code: '', name: '', creditLimit: '0', paymentTerms: 0, active: true };

export default function RetailContacts({ token, kind, openNew }: {
  token: string; kind: 'customers' | 'suppliers'; openNew?: boolean;
}) {
  const [rows, setRows] = useState<Contact[]>([]);
  const [draft, setDraft] = useState<Contact | null>(openNew ? empty : null);
  const [statement, setStatement] = useState<{ name: string; value: Statement }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [after, setAfter] = useState('');
  const [version, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    void retailRequest<Contact[]>(`/${kind}${after ? `?after=${after}` : ''}`, token)
      .then(result => { if (active) setRows(result); })
      .catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token, kind, after, version]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); } catch (failure) { setError(requestMessage(failure)); }
    finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const { id, code, name, phone, email, address, paymentTerms, creditLimit, active, creditEnabled, contactPerson, category } = draft;
    void run(async () => {
      await retailRequest(`/${kind}${id ? `/${id}` : ''}`, token, {
        code: code.trim(), name: name.trim(), phone: phone?.trim(), email: email?.trim() || null,
        address: address?.trim(), paymentTerms, creditLimit, active,
        ...(kind === 'customers' ? { creditEnabled: !!creditEnabled } : { contactPerson, category }),
      }, undefined, id ? 'PATCH' : 'POST');
      setDraft(null);
      setStatement(undefined);
      setAfter('');
      refresh(value => value + 1);
    });
  }

  const label = kind === 'customers' ? 'Customer' : 'Supplier';
  return <Stack spacing={2}>
    <Typography variant="h4">{label}s</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {!draft && <Button onClick={() => setDraft(empty)}>Add {label.toLowerCase()}</Button>}
    {draft && <Stack component="form" spacing={2} onSubmit={save}>
      <TextField label="Code" value={draft.code} required onChange={event => setDraft({ ...draft, code: event.target.value })} />
      <TextField label="Name" value={draft.name} required onChange={event => setDraft({ ...draft, name: event.target.value })} />
      <TextField label="Phone" value={draft.phone ?? ''} onChange={event => setDraft({ ...draft, phone: event.target.value })} />
      <TextField type="email" label="Email" value={draft.email ?? ''} onChange={event => setDraft({ ...draft, email: event.target.value })} />
      <TextField label="Address" value={draft.address ?? ''} onChange={event => setDraft({ ...draft, address: event.target.value })} />
      <TextField label="Credit limit" value={draft.creditLimit} required onChange={event => setDraft({ ...draft, creditLimit: event.target.value })} />
      <TextField label="Payment terms (days)" type="number" value={draft.paymentTerms} onChange={event => setDraft({ ...draft, paymentTerms: Number(event.target.value) })} />
      {kind === 'customers' ? <FormControlLabel label="Allow credit sales" control={<Checkbox
        checked={!!draft.creditEnabled} onChange={event => setDraft({ ...draft, creditEnabled: event.target.checked })} />} />
        : <>
          <TextField label="Contact person" value={draft.contactPerson ?? ''} onChange={event => setDraft({ ...draft, contactPerson: event.target.value })} />
          <TextField label="Category" value={draft.category ?? ''} onChange={event => setDraft({ ...draft, category: event.target.value })} />
        </>}
      <FormControlLabel label="Active" control={<Checkbox checked={draft.active}
        onChange={event => setDraft({ ...draft, active: event.target.checked })} />} />
      <Stack direction="row" spacing={2}>
        <Button type="submit" variant="contained" disabled={busy}>Save</Button>
        <Button onClick={() => setDraft(null)} disabled={busy}>Cancel</Button>
      </Stack>
    </Stack>}
    {statement && <Paper sx={{ p: 2 }}>
      <Typography variant="h6">{statement.name} statement</Typography>
      <Typography>Balance {statement.value.balance}</Typography>
      {statement.value.entries.map(({ id, debit, credit, entry }) => <Typography key={id}>
        {entry.entryDate.slice(0, 10)} · {entry.description} · Debit {debit} · Credit {credit}
      </Typography>)}
      <Button onClick={() => setStatement(undefined)}>Close statement</Button>
    </Paper>}
    {rows.map(row => <Paper key={row.id} sx={{ p: 2 }}>
      <Typography>{row.name} · {row.code}{row.active ? '' : ' · Inactive'}</Typography>
      <Button onClick={() => { setStatement(undefined); setDraft(row); }}>Edit</Button>
      <Button disabled={busy} onClick={() => void run(async () => {
        const value = await retailRequest<Statement>(`/${kind}/${row.id}/statement`, token);
        setStatement({ name: row.name, value });
      })}>View statement</Button>
    </Paper>)}
    <Stack direction="row">
      {after && <Button onClick={() => setAfter('')}>First page</Button>}
      {rows.length === 50 && <Button onClick={() => setAfter(rows[rows.length - 1].id)}>Next page</Button>}
    </Stack>
  </Stack>;
}
