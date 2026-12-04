import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { newRequestKey, requestMessage, RetailRequestError, retailRequest, type Catalog } from './retailApi';

type Sale = {
  id: string; total: string; tax: string; discount: string;
  document: { number: string; businessDate: string; stockMovement_documentId_list: { variantId: string; batchId?: string }[] };
  saleItem_saleId_list: { id: string; variantId: string; nameSnapshot: string; quantity: string; unitPrice: string; total: string }[];
};
const amount = (value: string) => Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });

type Summary = { transactionCount: number; revenue: string; netProfit: string; currentInventoryValue: string };

export function RetailSummary({ token, report = false, navigate }: {
  token: string; report?: boolean; navigate?: (path: string) => void;
}) {
  const [summary, setSummary] = useState<Summary>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void retailRequest<Summary>(report ? '/reports/summary' : '/dashboard/summary', token)
      .then(result => { if (active) setSummary(result); })
      .catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token, report]);
  return <Stack spacing={2}>
    <Typography variant="h4">{report ? 'Branch report' : 'Today at this branch'}</Typography>
    {navigate && <Stack direction="row" spacing={2}>
      <Button variant="contained" onClick={() => navigate('/pos')}>Open POS</Button>
      <Button onClick={() => navigate('/sales')}>Sales history</Button>
    </Stack>}
    {error && <Alert severity="warning">{error}</Alert>}
    {!error && !summary && <Typography>Loading branch totals…</Typography>}
    {summary && <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {[
        ['Transactions', String(summary.transactionCount)], ['Revenue', amount(summary.revenue)],
        ['Net profit', amount(summary.netProfit)], ['Current inventory value', amount(summary.currentInventoryValue)],
      ].map(([label, value]) => <Paper key={label} sx={{ p: 2 }}>
        <Typography>{label}</Typography>
        <Typography variant="h6">{value}</Typography>
      </Paper>)}
    </Stack>}
  </Stack>;
}

export function RetailSales({ token, cashSessionId, onNewSale }: { token: string; cashSessionId?: string; onNewSale: () => void }) {
  const [rows, setRows] = useState<Sale[]>();
  const [receipt, setReceipt] = useState<Sale>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void retailRequest<Sale[]>('/sales', token).then(result => { if (active) setRows(result); })
      .catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token]);
  return <Stack spacing={2}>
    <Typography variant="h4">{receipt ? `Invoice ${receipt.document.number}` : 'Sales'}</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {receipt ? <Paper sx={{ p: 2 }}>
      <Button onClick={() => setReceipt(undefined)}>Back to Sales</Button>
      {receipt.saleItem_saleId_list.map(line => <Typography key={line.id}>
        {line.nameSnapshot} · {line.quantity} × {amount(line.unitPrice)} · {amount(line.total)}
      </Typography>)}
      <Typography>Discount {amount(receipt.discount)} · Tax {amount(receipt.tax)} · Total {amount(receipt.total)}</Typography>
      <SaleReturn key={receipt.id} sale={receipt} token={token} cashSessionId={cashSessionId} />
    </Paper> : <>
      <Button onClick={onNewSale}>New sale</Button>
      {!rows && !error && <Typography>Loading sales…</Typography>}
      {rows?.length === 0 && <Typography>There are no posted sales for this branch.</Typography>}
      {rows?.map(sale => <Button key={sale.id} onClick={() => {
        setError('');
        void retailRequest<Sale>(`/sales/${sale.id}/receipt`, token).then(setReceipt)
          .catch(failure => setError(requestMessage(failure)));
      }}>Invoice {sale.document.number} · {sale.document.businessDate.slice(0, 10)} · {amount(sale.total)}</Button>)}
    </>}
  </Stack>;
}

function SaleReturn({ sale, token, cashSessionId }: { sale: Sale; token: string; cashSessionId?: string }) {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<Catalog>();
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [batchId, setBatchId] = useState('');
  const [disposition, setDisposition] = useState('RESTOCK');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('CASH');
  const [accountId, setAccountId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const pending = useRef<{ payload: string; key: string } | null>(null);
  const line = sale.saleItem_saleId_list.find(row => row.id === itemId);
  const batches = [...new Set(sale.document.stockMovement_documentId_list
    .filter(row => row.variantId === line?.variantId).flatMap(row => row.batchId ? [row.batchId] : []))];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !line) return;
    const payload = { saleId: sale.id, reason: reason.trim(), method,
      cashSessionId: method === 'CASH' ? cashSessionId : undefined,
      accountId: method === 'BANK_TRANSFER' || method === 'DIGITAL' ? accountId : undefined,
      items: [{ saleItemId: line.id, quantity, disposition, batchId: disposition === 'RESTOCK' ? batchId || undefined : undefined }],
    };
    const serialized = JSON.stringify(payload);
    if (pending.current && pending.current.payload !== serialized) {
      setError('Retry the previous return with the same details before posting a different return.');
      return;
    }
    pending.current ??= { payload: serialized, key: newRequestKey() };
    setBusy(true);
    setError('');
    try {
      const result = await retailRequest<{ total: string; document: { number: string } }>(
        '/returns', token, payload, pending.current.key);
      pending.current = null;
      setMessage(`Return ${result.document.number} posted. Refund ${amount(result.total)}.`);
      setOpen(false);
    } catch (failure) {
      if (failure instanceof RetailRequestError && failure.status >= 400 && failure.status < 500) pending.current = null;
      setError(requestMessage(failure));
    } finally { setBusy(false); }
  }

  return <Stack spacing={2} sx={{ mt: 2 }}>
    {message && <Alert severity="success">{message}</Alert>}
    {error && <Alert severity="error">{error}</Alert>}
    {!open ? <Button onClick={() => {
      setOpen(true);
      void retailRequest<Catalog>('/pos/catalog', token).then(setCatalog).catch(failure => setError(requestMessage(failure)));
    }}>Return an item</Button> : <Stack component="form" spacing={2} onSubmit={submit}>
      <TextField select label="Original sale item" required value={itemId} onChange={event => { setItemId(event.target.value); setBatchId(''); }}>
        {sale.saleItem_saleId_list.map(row => <MenuItem key={row.id} value={row.id}>{row.nameSnapshot} · Sold {row.quantity}</MenuItem>)}
      </TextField>
      <TextField label="Quantity to return" required value={quantity} onChange={event => setQuantity(event.target.value)} />
      <TextField select label="Disposition" value={disposition} onChange={event => setDisposition(event.target.value)}>
        <MenuItem value="RESTOCK">Restock</MenuItem><MenuItem value="DAMAGED">Damaged</MenuItem>
      </TextField>
      {disposition === 'RESTOCK' && batches.length > 0 && <TextField select label="Original batch" value={batchId}
        onChange={event => setBatchId(event.target.value)}>
        <MenuItem value="">Unbatched</MenuItem>{batches.map(id => <MenuItem key={id} value={id}>{id}</MenuItem>)}
      </TextField>}
      <TextField label="Reason" required value={reason} onChange={event => setReason(event.target.value)} />
      <TextField select label="Refund method" value={method} onChange={event => setMethod(event.target.value)}>
        <MenuItem value="CASH">Cash</MenuItem><MenuItem value="BANK_TRANSFER">Bank transfer</MenuItem>
        <MenuItem value="DIGITAL">Digital</MenuItem><MenuItem value="CUSTOMER_CREDIT">Customer credit</MenuItem>
      </TextField>
      {(method === 'BANK_TRANSFER' || method === 'DIGITAL') && <TextField select required label="Payment account"
        value={accountId} onChange={event => setAccountId(event.target.value)}>
        {(catalog?.paymentAccounts ?? []).map(account => <MenuItem key={account.id} value={account.id}>{account.name}</MenuItem>)}
      </TextField>}
      {method === 'CASH' && !cashSessionId && <Alert severity="warning">Open a cash register before posting a cash refund.</Alert>}
      <Button type="submit" variant="contained" disabled={busy || (method === 'CASH' && !cashSessionId)}>Post return</Button>
    </Stack>}
  </Stack>;
}
