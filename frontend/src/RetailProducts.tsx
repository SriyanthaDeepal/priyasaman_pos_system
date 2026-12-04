import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import * as XLSX from 'xlsx';
import { requestMessage, retailRequest } from './retailApi';

type Reference = { categories: Option[]; units: Option[]; priceLists: Option[] };
type Option = { id: string; name: string };
type Product = { id: string; name: string; active: boolean; brand?: string; description?: string };
type Import = { id: string; status: string; importRow_jobId_list: { rowNumber: number; errors?: string[] }[] };
const blank = { name: '', brand: '', description: '', sku: '', price: '', baseUnitId: '', priceListId: '', categoryId: '' };

export default function RetailProducts({ token, openNew }: { token: string; openNew?: boolean }) {
  const [rows, setRows] = useState<Product[]>([]);
  const [reference, setReference] = useState<Reference>();
  const [draft, setDraft] = useState(openNew ? blank : null);
  const [editing, setEditing] = useState<Product>();
  const [job, setJob] = useState<Import>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const [after, setAfter] = useState('');

  useEffect(() => {
    let current = true;
    void retailRequest<Reference>('/products/reference', token).then(value => { if (current) setReference(value); })
      .catch(failure => { if (current) setError(requestMessage(failure)); });
    return () => { current = false; };
  }, [token]);

  useEffect(() => {
    let current = true;
    void retailRequest<Product[]>(`/products${after ? `?after=${after}` : ''}`, token)
      .then(value => { if (current) setRows(value); })
      .catch(failure => { if (current) setError(requestMessage(failure)); });
    return () => { current = false; };
  }, [token, after, version]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); } catch (failure) { setError(requestMessage(failure)); }
    finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    void run(async () => {
      const profile = { name: draft.name.trim(), brand: draft.brand.trim() || null, description: draft.description.trim() || null };
      if (editing) await retailRequest(`/products/${editing.id}`, token, { ...profile, active: editing.active }, undefined, 'PATCH');
      else await retailRequest('/products', token, { ...draft, ...profile, categoryId: draft.categoryId || undefined });
      setDraft(null);
      setEditing(undefined);
      setAfter('');
      refresh(value => value + 1);
    });
  }

  function readImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    void run(async () => {
      if (file.size > 2_000_000) throw new Error('Choose a spreadsheet smaller than 2 MB.');
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true, sheetRows: 102 });
      const sheet = book.Sheets[book.SheetNames[0]];
      if (!sheet) throw new Error('The spreadsheet has no worksheet.');
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { raw: false });
      if (!data.length || data.length > 100) throw new Error('Import between 1 and 100 rows per job.');
      setJob(await retailRequest<Import>('/imports', token, { filename: file.name, rows: data }));
    });
  }

  return <Stack spacing={2}>
    <Typography variant="h4">Products</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    <Stack direction="row" spacing={2}>
      <Button onClick={() => { setDraft(blank); setEditing(undefined); }}>Add product</Button>
      <Button component="label" disabled={busy}>Preview CSV or Excel import
        <input hidden type="file" accept=".csv,.xlsx,.xls" onChange={readImport} />
      </Button>
    </Stack>
    {job && <Paper sx={{ p: 2 }}>
      <Typography>Import {job.status} · {job.importRow_jobId_list.length} rows</Typography>
      {job.importRow_jobId_list.filter(row => row.errors?.length).map(row => (
        <Typography key={row.rowNumber}>Row {row.rowNumber} · {row.errors?.join(', ')}</Typography>
      ))}
      {job.status === 'VALIDATED' && <Button disabled={busy} onClick={() => void run(async () => {
        setJob(await retailRequest<Import>(`/imports/${job.id}/commit`, token, {}));
        refresh(value => value + 1);
      })}>Commit import</Button>}
    </Paper>}
    {draft && <Stack component="form" spacing={2} onSubmit={save}>
      <TextField label="Name" required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} />
      <TextField label="Brand" value={draft.brand} onChange={event => setDraft({ ...draft, brand: event.target.value })} />
      <TextField label="Description" value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} />
      {editing ? <FormControlLabel label="Active" control={<Checkbox checked={editing.active}
        onChange={event => setEditing({ ...editing, active: event.target.checked })} />} /> : <>
        <TextField label="SKU" required value={draft.sku} onChange={event => setDraft({ ...draft, sku: event.target.value })} />
        <TextField label="Price" required value={draft.price} onChange={event => setDraft({ ...draft, price: event.target.value })} />
        <TextField select label="Base unit" required value={draft.baseUnitId} onChange={event => setDraft({ ...draft, baseUnitId: event.target.value })}>
          {(reference?.units ?? []).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
        </TextField>
        <TextField select label="Price list" required value={draft.priceListId} onChange={event => setDraft({ ...draft, priceListId: event.target.value })}>
          {(reference?.priceLists ?? []).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
        </TextField>
        <TextField select label="Category" value={draft.categoryId} onChange={event => setDraft({ ...draft, categoryId: event.target.value })}>
          <MenuItem value="">Uncategorized</MenuItem>
          {(reference?.categories ?? []).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
        </TextField>
      </>}
      <Button type="submit" variant="contained" disabled={busy}>Save product</Button>
      <Button onClick={() => { setDraft(null); setEditing(undefined); }}>Cancel</Button>
    </Stack>}
    {rows.map(row => <Paper key={row.id} sx={{ p: 2 }}>
      <Typography>{row.name}{row.active ? '' : ' · Inactive'}</Typography>
      <Button onClick={() => { setEditing(row); setDraft({ ...blank, name: row.name, brand: row.brand ?? '', description: row.description ?? '' }); }}>Edit</Button>
    </Paper>)}
    {after && <Button onClick={() => setAfter('')}>First page</Button>}
    {rows.length === 50 && <Button onClick={() => setAfter(rows[rows.length - 1].id)}>Next page</Button>}
  </Stack>;
}
