import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { newRequestKey, requestMessage, RetailRequestError, retailRequest, type Catalog } from './retailApi';

type Balance = { id: string; variantId: string; quantity: string; reserved: string; averageCost: string };
type InventoryMode = 'overview' | 'adjustment' | 'transfer';

export default function RetailInventory({ token, mode }: { token: string; mode: InventoryMode }) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [warehouseId, setWarehouseId] = useState('');
  const [balances, setBalances] = useState<Balance[]>([]);
  const [variantId, setVariantId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const pending = useRef<{ request: string; key: string } | null>(null);
  const variants = new Map(catalog?.items.map(item => [item.variantId, item.name]));

  useEffect(() => {
    let current = true;
    void retailRequest<Catalog>('/pos/catalog', token).then(value => {
      if (current) { setCatalog(value); setWarehouseId(value.warehouseId); }
    }).catch(failure => { if (current) setError(requestMessage(failure)); });
    return () => { current = false; };
  }, [token]);

  useEffect(() => {
    if (!warehouseId) return;
    let current = true;
    void retailRequest<Balance[]>(`/inventory/balances?warehouseId=${warehouseId}`, token)
      .then(value => { if (current) setBalances(value); })
      .catch(failure => { if (current) { setBalances([]); setError(requestMessage(failure)); } });
    return () => { current = false; };
  }, [token, warehouseId, version]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !variantId || !warehouseId) return;
    const path = mode === 'transfer' ? '/inventory/transfers' : '/inventory/adjustments';
    const payload = mode === 'transfer' ? {
      sourceId: warehouseId, destinationId, variantId, quantity, remarks: reason.trim() || undefined,
    } : {
      warehouseId, variantId, quantity, unitCost: Number(quantity) < 0 ? '0' : unitCost, reason: reason.trim(),
    };
    const serialized = JSON.stringify({ path, payload });
    if (pending.current && pending.current.request !== serialized) {
      setError('Retry the previous stock posting with the same details first.');
      return;
    }
    pending.current ??= { request: serialized, key: newRequestKey() };
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await retailRequest(path, token, payload, pending.current.key);
      pending.current = null;
      setQuantity('');
      setUnitCost('');
      setReason('');
      setNotice(mode === 'transfer' ? 'Transfer posted.' : 'Adjustment posted.');
      refresh(value => value + 1);
    } catch (failure) {
      if (failure instanceof RetailRequestError && failure.status >= 400 && failure.status < 500) pending.current = null;
      setError(requestMessage(failure));
    }
    finally { setBusy(false); }
  }

  return <Stack spacing={2}>
    <Typography variant="h4">{mode === 'overview' ? 'Inventory' : mode === 'adjustment' ? 'Stock adjustment' : 'Stock transfer'}</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {notice && <Alert severity="success">{notice}</Alert>}
    <TextField select label="Warehouse" value={warehouseId} disabled={busy || !catalog}
      onChange={event => { setWarehouseId(event.target.value); setDestinationId(''); setBalances([]); }}>
      {(catalog?.warehouses ?? []).map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
    </TextField>
    {mode === 'overview' ? balances.map(row => <Paper key={row.id} sx={{ p: 2 }}>
      <Typography>{variants.get(row.variantId) ?? row.variantId}</Typography>
      <Typography>On hand {row.quantity} · Reserved {row.reserved} · Average cost {row.averageCost}</Typography>
    </Paper>) : <Stack component="form" spacing={2} onSubmit={submit}>
      <TextField select label="Product variant" required value={variantId} onChange={event => setVariantId(event.target.value)}>
        {[...variants].map(([id, name]) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
      </TextField>
      {mode === 'transfer' && <TextField select label="Destination warehouse" required value={destinationId}
        onChange={event => setDestinationId(event.target.value)}>
        {(catalog?.warehouses ?? []).filter(row => row.id !== warehouseId)
          .map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
      </TextField>}
      <TextField label="Quantity (base units)" required value={quantity}
        onChange={event => setQuantity(event.target.value)} />
      {mode === 'adjustment' && Number(quantity) > 0 && <TextField label="Incoming cost per base unit"
        required value={unitCost} onChange={event => setUnitCost(event.target.value)} />}
      <TextField label="Reason" required={mode === 'adjustment'} value={reason} onChange={event => setReason(event.target.value)} />
      <Button type="submit" variant="contained" disabled={busy || !warehouseId || !variantId}>Post {mode}</Button>
    </Stack>}
  </Stack>;
}
