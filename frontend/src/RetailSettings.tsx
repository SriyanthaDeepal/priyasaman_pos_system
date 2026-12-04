import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { requestMessage, retailRequest } from './retailApi';

type Settings = { business: { displayName: string; timezone: string; currency: string }; language?: 'EN' | 'SI' };

export default function RetailSettings({ token }: { token: string }) {
  const [settings, setSettings] = useState<Settings>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void retailRequest<Settings>('/settings', token).then(value => { if (active) setSettings(value); })
      .catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token]);

  async function save(event: FormEvent<HTMLFormElement>, bank: boolean) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (bank) {
        const result = await retailRequest<{ bankName: string; lastFour: string }>('/bank-accounts', token, fields);
        form.reset();
        setNotice(`Bank account added for ${result.bankName} ending in ${result.lastFour}.`);
      } else {
        await retailRequest('/settings', token, fields, undefined, 'PATCH');
        setSettings(await retailRequest<Settings>('/settings', token));
        setNotice('Business settings saved.');
      }
    } catch (failure) { setError(requestMessage(failure)); }
    finally { setBusy(false); }
  }

  return <Stack spacing={2} sx={{ mb: 4 }}>
    {error && <Alert severity="error">{error}</Alert>}
    {notice && <Alert severity="success">{notice}</Alert>}
    {settings && <Stack component="form" spacing={2} onSubmit={event => void save(event, false)}>
      <Typography variant="h5">Business profile</Typography>
      <TextField name="displayName" label="Business name" defaultValue={settings.business.displayName} required />
      <TextField name="timezone" label="Business time zone" defaultValue={settings.business.timezone} required />
      <TextField name="currency" label="Currency code" defaultValue={settings.business.currency} required />
      <TextField name="language" label="Business language" select defaultValue={settings.language ?? 'EN'}>
        <MenuItem value="EN">English</MenuItem>
        <MenuItem value="SI">Sinhala</MenuItem>
      </TextField>
      <Button type="submit" variant="contained" disabled={busy}>Save business profile</Button>
    </Stack>}
    <Stack component="form" spacing={2} onSubmit={event => void save(event, true)}>
      <Typography variant="h5">Register a bank account</Typography>
      <TextField name="name" label="Account label" required />
      <TextField name="bankName" label="Bank name" required />
      <TextField name="holder" label="Account holder" required />
      <TextField name="accountNumber" label="Account number" type="password" autoComplete="off"
        slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]{4,40}' } }} required />
      <Button type="submit" variant="contained" disabled={busy}>Add bank account</Button>
    </Stack>
  </Stack>;
}
