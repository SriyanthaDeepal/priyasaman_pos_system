import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { newRequestKey, requestMessage, RetailRequestError, retailRequest, type Catalog } from './retailApi';

type Supplier = { id: string; name: string; active: boolean };
type OrderLine = {
  id: string; productUnitId: string; quantity: string;
  receiptItem_orderItemId_list: { id: string; quantity: string; rejectedQuantity: string }[];
};
type Order = {
  id: string; supplierId: string; warehouseId: string; document: { number: string };
  purchaseOrderItem_orderId_list: OrderLine[];
};

export default function RetailPurchases({ token }: { token: string }) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [draft, setDraft] = useState<{ productUnitId: string; quantity: string }[]>([]);
  const [orderId, setOrderId] = useState('');
  const [lineId, setLineId] = useState('');
  const [received, setReceived] = useState('');
  const [rejected, setRejected] = useState('0');
  const [unitCost, setUnitCost] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [receiptIds, setReceiptIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ request: string; key: string } | null>(null);
  const selected = orders.find(order => order.id === orderId);
  const label = (id: string) => catalog?.items.find(item => item.id === id)?.name ?? id;

  useEffect(() => {
    let current = true;
    void Promise.all([
      retailRequest<Catalog>('/pos/catalog', token),
      retailRequest<Order[]>('/purchases/orders', token),
      retailRequest<Supplier[]>('/suppliers', token),
    ]).then(([items, purchased, contacts]) => {
      if (!current) return;
      setCatalog(items);
      setWarehouseId(items.warehouseId);
      setOrders(purchased);
      setSuppliers(contacts);
    }).catch(failure => { if (current) setError(requestMessage(failure)); });
    return () => { current = false; };
  }, [token]);

  async function post(event: FormEvent<HTMLFormElement>, path: string, body: unknown, success: (result: Order) => void) {
    event.preventDefault();
    if (busy) return;
    const serialized = JSON.stringify({ path, body });
    if (pending.current && pending.current.request !== serialized) {
      setError('Retry the previous posting with the same details first.');
      return;
    }
    pending.current ??= { request: serialized, key: newRequestKey() };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await retailRequest<Order>(path, token, body, pending.current.key);
      pending.current = null;
      success(result);
      setNotice(`Document ${result.document.number} posted.`);
      setOrders(await retailRequest<Order[]>('/purchases/orders', token));
    } catch (failure) {
      if (failure instanceof RetailRequestError && failure.status >= 400 && failure.status < 500) pending.current = null;
      setError(requestMessage(failure));
    } finally { setBusy(false); }
  }

  return <Stack spacing={2}>
    <Typography variant="h4">Purchases</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {notice && <Alert severity="success">{notice}</Alert>}
    <Stack component="form" spacing={2} onSubmit={event => void post(event, '/purchases/orders',
      { supplierId, warehouseId, items: draft }, result => { setDraft([]); setOrderId(result.id); })}>
      <Typography variant="h6">New purchase order</Typography>
      <TextField select label="Supplier" required value={supplierId} onChange={event => setSupplierId(event.target.value)}>
        {suppliers.filter(row => row.active).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
      </TextField>
      <TextField select label="Warehouse" required value={warehouseId} onChange={event => setWarehouseId(event.target.value)}>
        {(catalog?.warehouses ?? []).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
      </TextField>
      {draft.map((row, index) => <Stack key={index} direction="row" spacing={2}>
        <TextField select label="Product unit" required fullWidth value={row.productUnitId}
          onChange={event => setDraft(old => old.map((item, i) => i === index ? { ...item, productUnitId: event.target.value } : item))}>
          {(catalog?.items ?? []).map(item => <MenuItem key={item.id} value={item.id}>{item.name} · {item.unit}</MenuItem>)}
        </TextField>
        <TextField label="Quantity" required value={row.quantity}
          onChange={event => setDraft(old => old.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} />
        <Button onClick={() => setDraft(old => old.filter((_, i) => i !== index))}>Remove</Button>
      </Stack>)}
      <Button disabled={draft.length >= 50} onClick={() => setDraft(old => [...old, { productUnitId: '', quantity: '' }])}>Add line</Button>
      <Button type="submit" variant="contained" disabled={busy || !draft.length}>Post order</Button>
    </Stack>
    <TextField select label="Posted order" value={orderId}
      onChange={event => { setOrderId(event.target.value); setLineId(''); setReceiptIds([]); }}>
      {orders.map(order => <MenuItem key={order.id} value={order.id}>
        {order.document.number} · {suppliers.find(row => row.id === order.supplierId)?.name ?? 'Supplier'}
      </MenuItem>)}
    </TextField>
    {selected && <Paper sx={{ p: 2 }}>
      <Stack component="form" spacing={2} onSubmit={event => void post(event, `/purchases/orders/${selected.id}/receipts`,
        { items: [{ orderItemId: lineId, quantity: received, rejectedQuantity: rejected, unitCost }] },
        () => { setReceived(''); setRejected('0'); setUnitCost(''); })}>
        <Typography variant="h6">Receive an order line</Typography>
        <TextField select label="Order line" value={lineId} required onChange={event => setLineId(event.target.value)}>
          {selected.purchaseOrderItem_orderId_list.map(line => <MenuItem key={line.id} value={line.id}>
            {label(line.productUnitId)} · Ordered {line.quantity}
          </MenuItem>)}
        </TextField>
        <TextField label="Quantity presented" required value={received} onChange={event => setReceived(event.target.value)} />
        <TextField label="Rejected quantity" required value={rejected} onChange={event => setRejected(event.target.value)} />
        <TextField label="Purchase cost per unit" required value={unitCost} onChange={event => setUnitCost(event.target.value)} />
        <Button type="submit" variant="contained" disabled={busy || !lineId}>Post receipt</Button>
      </Stack>
      <Stack component="form" spacing={2} sx={{ mt: 3 }} onSubmit={event => void post(event, '/purchases/invoices',
        { supplierId: selected.supplierId, invoiceNumber, dueDate, receiptItemIds: receiptIds },
        () => { setReceiptIds([]); setInvoiceNumber(''); })}>
        <Typography variant="h6">Supplier invoice</Typography>
        <TextField label="Supplier invoice number" required value={invoiceNumber} onChange={event => setInvoiceNumber(event.target.value)} />
        <TextField type="date" label="Due date" required value={dueDate} slotProps={{ inputLabel: { shrink: true } }}
          onChange={event => setDueDate(event.target.value)} />
        {selected.purchaseOrderItem_orderId_list.flatMap(line => line.receiptItem_orderItemId_list
          .filter(receipt => Number(receipt.quantity) > Number(receipt.rejectedQuantity)).map(receipt =>
            <FormControlLabel key={receipt.id} label={`${label(line.productUnitId)} · ${receipt.id.slice(0, 8)}`}
              control={<Checkbox checked={receiptIds.includes(receipt.id)}
                onChange={event => setReceiptIds(old => event.target.checked ? [...old, receipt.id] : old.filter(id => id !== receipt.id))} />}
            />))}
        <Button type="submit" variant="contained" disabled={busy || !receiptIds.length}>Post invoice</Button>
      </Stack>
    </Paper>}
  </Stack>;
}
