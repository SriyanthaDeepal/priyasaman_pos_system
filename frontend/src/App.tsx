import { useState, type FormEvent } from 'react';
import { Alert, Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, MenuItem, Stack, TextField, Typography } from '@mui/material';
import DashboardPage from './modules/dashboard';
import { RetailSummary } from './RetailRecords';
import MainLayout from './layouts/MainLayout/MainLayout';
import { newRequestKey, requestMessage, retailRequest, type Register, type RetailSession } from './retailApi';

function App() {
  const [liveOpen, setLiveOpen] = useState(false);
  const [session, setSession] = useState<RetailSession>();
  const [registers, setRegisters] = useState<Register[]>([]);
  const [selectedRegister, setSelectedRegister] = useState('');
  const [cash, setCash] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const register = registers.find(row => row.id === selectedRegister);
  const shift = register?.cashSession_registerId_list[0];

  async function loadRegisters(token: string) {
    const rows = await retailRequest<Register[]>('/cash-registers', token);
    setRegisters(rows);
    setSelectedRegister(current => rows.some(row => row.id === current)
      ? current : (rows.find(row => row.cashSession_registerId_list.length) ?? rows[0])?.id ?? '');
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); } catch (failure) { setError(requestMessage(failure)); }
    finally { setBusy(false); }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      const authenticated = await retailRequest<RetailSession>('/auth/login', undefined, {
        username: data.get('username'), password: data.get('password'), terminalId: data.get('terminal'),
      });
      setSession(authenticated);
      await loadRegisters(authenticated.token);
    });
  }

  if (!session) return (
    <Box component="main" sx={{ maxWidth: 420, mx: 'auto', mt: 8, px: 2 }}>
      <Stack component="form" onSubmit={login} spacing={2}>
        <Typography variant="h4" component="h1">Priyasaman POS</Typography>
        <TextField name="username" label="Username" autoComplete="username" required />
        <TextField name="password" label="Password" type="password" autoComplete="current-password" required />
        <TextField name="terminal" label="Registered terminal ID" required />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" disabled={busy}>Sign in</Button>
      </Stack>
    </Box>
  );

  return <MainLayout onLiveDashboard={() => setLiveOpen(true)} retail={{ token: session.token, cashSessionId: shift?.id }}>
    {(navigate, language) => <>
      <DashboardPage onNavigate={navigate} language={language} />
      <Dialog open={liveOpen} onClose={() => setLiveOpen(false)} fullWidth maxWidth="lg">
        <DialogTitle>Live dashboard and cash register</DialogTitle>
        <DialogContent dividers><Stack spacing={2}>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography>{session.fullName}</Typography>
        {registers.length > 0 && <TextField select label="Register" value={selectedRegister} size="small"
          onChange={event => { setSelectedRegister(event.target.value); setCash(''); }}>
          {registers.map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
        </TextField>}
        {register && <>
          <TextField label={shift ? 'Counted closing cash' : 'Opening cash'} value={cash} size="small"
            onChange={event => setCash(event.target.value)} />
          <Button disabled={busy || !/^\d{1,15}(\.\d{1,4})?$/.test(cash)} onClick={() => void run(async () => {
            if (shift) {
              const result = await retailRequest<{ expected: string; counted: string }>(
                `/cash-registers/sessions/${shift.id}/close`, session.token, { counted: cash }, newRequestKey());
              setNotice(`Register closed. Expected ${result.expected}, counted ${result.counted}.`);
            } else {
              await retailRequest('/cash-registers/sessions', session.token,
                { registerId: register.id, openingAmount: cash }, newRequestKey());
              setNotice('Register opened.');
            }
            setCash('');
            await loadRegisters(session.token);
          })}>{shift ? 'Close register' : 'Open register'}</Button>
        </>}
        <Button disabled={busy} onClick={() => void run(() => loadRegisters(session.token))}>Refresh registers</Button>
        <Button disabled={busy} onClick={() => void run(async () => {
          await retailRequest('/auth/logout', session.token, {});
          setLiveOpen(false);
          setSession(undefined);
          setRegisters([]);
          setCash('');
        })}>Sign out</Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      <RetailSummary token={session.token} navigate={navigate} />
    </Stack></DialogContent>
    <DialogActions><Button onClick={() => setLiveOpen(false)}>Close</Button></DialogActions>
    </Dialog>
    </>}
  </MainLayout>;
}

export default App;
