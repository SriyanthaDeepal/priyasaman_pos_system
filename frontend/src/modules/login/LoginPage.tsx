import { Alert, IconButton, InputAdornment, TextField } from "@mui/material";
import { ComputerOutlined, LanguageOutlined, LockOutlined, LoginOutlined, PersonOutlined, VisibilityOffOutlined, VisibilityOutlined } from "@mui/icons-material";
import { useRef, useState } from "react";
import PosDropdown from "../../components/common/PosDropdown";
import { loadBusinessProfile } from "../settings/businessProfile";
import type { LoginTerminal } from "../../retailApi";
import "./login.css";

export const loginUsernameKey = "priyasaman-pos-remembered-username";

export default function LoginPage({ language, onLanguageChange, onSubmit, busy, error, fallbackName, terminals }: {
  language: "EN" | "SI";
  onLanguageChange: (language: "EN" | "SI") => void;
  onSubmit: (form: HTMLFormElement, discover?: boolean) => void;
  busy: boolean;
  error: string;
  fallbackName: string;
  terminals: LoginTerminal[];
}) {
  const [profile] = useState(() => loadBusinessProfile(fallbackName));
  const [logoFailed, setLogoFailed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [terminalMode, setTerminalMode] = useState("automatic");
  const [terminalId, setTerminalId] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const [rememberedUsername] = useState(() => {
    try { return localStorage.getItem(loginUsernameKey) ?? ""; } catch { return ""; }
  });
  const si = language === "SI";
  const findingTerminals = terminalMode === "choose" && !terminals.length;
  const currentTerminal = terminals.some(terminal => terminal.id === terminalId) ? terminalId : "";
  return <main className="pos-login">
    <header className="pos-login-header">
      <PosDropdown className="pos-login-language" aria-label={si ? "භාෂාව" : "Language"} value={language}
        onChange={event => onLanguageChange(event.target.value === "SI" ? "SI" : "EN")}>
        <option value="EN"><LanguageOutlined fontSize="small" /> English</option>
        <option value="SI"><LanguageOutlined fontSize="small" /> සිංහල</option>
      </PosDropdown>
    </header>
    <div className="pos-login-body">
      <section className="pos-login-card" aria-labelledby="pos-login-title">
        <div className="pos-login-brand">
          {profile.logo && !logoFailed
            ? <img src={profile.logo} alt={profile.name} onError={() => setLogoFailed(true)} />
            : <strong>{profile.name}</strong>}
        </div>
        <h1 id="pos-login-title">{si ? "පද්ධතියට පිවිසෙන්න" : "Sign in"}</h1>
        <p className="pos-login-subtitle">{si ? "POS කළමනාකරණ පද්ධතිය" : "Point of Sale System"}</p>
        <form ref={formRef} onSubmit={event => { event.preventDefault(); onSubmit(event.currentTarget); }} aria-busy={busy}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField name="username" label={si ? "පරිශීලක නාමය" : "Username"} autoComplete="username" defaultValue={rememberedUsername}
            required autoFocus disabled={busy} slotProps={{ input: {
              startAdornment: <InputAdornment position="start"><PersonOutlined /></InputAdornment>,
            } }} />
          <TextField name="password" label={si ? "මුරපදය" : "Password"} type={showPassword ? "text" : "password"}
            autoComplete="current-password" required disabled={busy} slotProps={{ input: {
              startAdornment: <InputAdornment position="start"><LockOutlined /></InputAdornment>,
              endAdornment: <InputAdornment position="end">
                <IconButton type="button" edge="end" aria-pressed={showPassword}
                  aria-label={si ? "මුරපදය පෙන්වන්න" : "Show password"} onClick={() => setShowPassword(value => !value)}>
                  {showPassword ? <VisibilityOutlined /> : <VisibilityOffOutlined />}
                </IconButton>
              </InputAdornment>,
            } }} />
          <div className="pos-login-terminal">
            <span><ComputerOutlined fontSize="small" />{si ? "POS පර්යන්තය" : "POS Terminal"}</span>
            <input type="hidden" name="terminalMode" value={terminalMode} />
            <input type="hidden" name="terminalId" value={currentTerminal} />
            {terminals.length > 0 ? <PosDropdown aria-label={si ? "POS පර්යන්තය" : "POS Terminal"}
              value={currentTerminal} onChange={event => setTerminalId(event.target.value)} disabled={busy}>
              <option value="" disabled>{si ? "මුදල් කවුළුව තෝරන්න" : "Select your counter"}</option>
              {terminals.map(terminal => <option key={terminal.id} value={terminal.id}>
                {terminal.branch} · {terminal.code}{terminal.name === terminal.code ? "" : ` · ${terminal.name}`}
              </option>)}
            </PosDropdown> : <PosDropdown aria-label={si ? "POS පර්යන්තය" : "POS Terminal"}
              value={terminalMode} disabled={busy} onChange={event => {
                setTerminalMode(event.target.value);
                const form = formRef.current;
                if (event.target.value === "choose" && form?.checkValidity()) onSubmit(form, true);
              }}>
              <option value="automatic">{si ? "ස්වයංක්‍රීය / සුරැකි පර්යන්තය" : "Automatic / saved counter"}</option>
              <option value="choose">{si ? "වෙනත් පර්යන්තයක් තෝරන්න" : "Choose another counter"}</option>
            </PosDropdown>}
          </div>
          <label className="pos-login-remember">
            <input type="checkbox" name="rememberUsername" defaultChecked={Boolean(rememberedUsername)} disabled={busy} />
            {si ? "මගේ පරිශීලක නාමය මතක තබාගන්න" : "Remember my username"}
          </label>
          <button type="submit" disabled={busy || (terminals.length > 0 && !currentTerminal)}>
            <LoginOutlined />
            {busy ? (si ? "රැඳී සිටින්න…" : "Please wait…") : findingTerminals
              ? (si ? "පර්යන්ත සොයන්න" : "Find terminals") : (si ? "පිවිසෙන්න" : "Sign in")}
          </button>
        </form>
      </section>
    </div>
  </main>;
}
