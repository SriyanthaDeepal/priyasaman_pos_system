import ManagementDirectory, { ManagementEdit } from "./ManagementDirectory";
import { useEffect, useImperativeHandle, useState, type FormEvent, type Ref } from "react";
import { Add, CheckCircleOutlined as CheckCircleOutline, DesktopWindowsOutlined, KeyboardArrowDown, Storefront } from "@mui/icons-material";
import { Dialog, DialogContent, DialogTitle } from "@mui/material";
import { requestMessage, retailRequest, type LoginTerminal } from "../../retailApi";
import PosDropdown from "../../components/common/PosDropdown";
import type { SettingsEditor } from "./settingsEditor";

type DayHours = { open: boolean; start: string; end: string };
type BranchDetails = { name: string; code: string; phone: string | null; address: string | null; hours: DayHours[] | null };
type BranchTerminal = { id: string; code: string; name: string; active: boolean };
type Branch = BranchDetails & {
  id: string;
  warehouse: { id: string; name: string } | null;
  terminal_branchId_list: BranchTerminal[];
};
type Employee = {
  id: string;
  active: boolean;
  user: { fullName: string; username: string; active: boolean };
  roleAssignment_membershipId_list: { branchId: string | null }[];
};
type PendingAssignment = { id: string; branchId: string } & (
  { kind: "terminal"; name: string; code: string } |
  { kind: "employee"; fullName: string; username: string; password: string; role: string; terminalId?: string }
);
const blankBranch = { name: "", code: "", phone: "", address: "" };
const days = [
  ["Monday", "සඳුදා"], ["Tuesday", "අඟහරුවාදා"], ["Wednesday", "බදාදා"],
  ["Thursday", "බ්‍රහස්පතින්දා"], ["Friday", "සිකුරාදා"], ["Saturday", "සෙනසුරාදා"], ["Sunday", "ඉරිදා"],
] as const;
const defaultHours = days.map((_, index) => ({ open: index < 6, start: "08:00", end: "21:00" }));
const tabs = ["Details", "Employees", "Terminals"] as const;
const canBill = (branch: Branch) => Boolean(branch.warehouse && branch.terminal_branchId_list.some(terminal => terminal.active));

export default function BranchManagement({ editorRef, onDirtyChange, refreshVersion, token, terminalId, language, onSwitchBranch }: {
  editorRef: Ref<SettingsEditor>; onDirtyChange: (dirty: boolean) => void; refreshVersion: number;
  token: string; terminalId: string; language: "EN" | "SI";
  onSwitchBranch: (terminal: LoginTerminal) => Promise<void>;
}) {
  const si = language === "SI";
  const t = (en: string, sinhala: string) => si ? sinhala : en;
  const [editing, setEditing] = useState(false);
  const [branches, setBranches] = useState<Branch[]>();
  const [selectedId, setSelectedId] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(blankBranch);
  const [hours, setHours] = useState(defaultHours);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Details");
  const [employees, setEmployees] = useState<Employee[]>();
  const [employeeError, setEmployeeError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [adding, setAdding] = useState<"terminal" | "employee">();
  const [addingError, setAddingError] = useState("");
  const [addingRole, setAddingRole] = useState("CASHIER");
  const [assignments, setAssignments] = useState<PendingAssignment[]>([]);
  const [targetTerminalId, setTargetTerminalId] = useState("");

  useEffect(() => {
    let active = true;
    void retailRequest<Branch[]>("/branches", token).then(data => {
      if (!active) return;
      setBranches(data);
    }).catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token, terminalId, loadAttempt, refreshVersion]);

  useEffect(() => {
    if (tab !== "Employees") return;
    let active = true;
    void retailRequest<Employee[]>("/employees", token).then(data => {
      if (active) { setEmployees(data); setEmployeeError(""); }
    }).catch(failure => { if (active) setEmployeeError(requestMessage(failure)); });
    return () => { active = false; };
  }, [tab, token]);

  function selectBranch(branch: Branch) {
    setSelectedId(branch.id);
    setDraft({ name: branch.name, code: branch.code, phone: branch.phone ?? "", address: branch.address ?? "" });
    setHours(branch.hours ?? defaultHours);
    setCreating(false);
    setEditing(false);
    setTab("Details");
    const activeTerminals = branch.terminal_branchId_list.filter(terminal => terminal.active);
    setTargetTerminalId(activeTerminals.length === 1 ? activeTerminals[0].id : "");
  }

  async function saveBranch() {
    const payload = { name: draft.name.trim(), phone: draft.phone.trim(), address: draft.address.trim(),
      hours: hours.map(day => day.open ? day : { ...day, start: day.start || "08:00", end: day.end || "21:00" }) };
      const result = await retailRequest<BranchDetails & { id: string }>(
        creating ? "/branches" : `/branches/${selectedId}`, token, payload, undefined, creating ? "POST" : "PATCH",
      );
      const updated = { ...result, warehouse: selected?.id === result.id ? selected.warehouse : null,
        terminal_branchId_list: selected?.id === result.id ? selected.terminal_branchId_list : [] };
      setBranches(previous => [...(previous ?? []).filter(item => item.id !== result.id), updated]
        .sort((a, b) => a.code.localeCompare(b.code)));
      if (creating) selectBranch(updated);
      else {
        setDraft({ name: updated.name, code: updated.code, phone: updated.phone ?? "", address: updated.address ?? "" });
        setHours(updated.hours ?? defaultHours);
      }
  }

  function stageAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adding || !selectedId || saving) return;
    const data = new FormData(event.currentTarget);
    const read = (field: string) => String(data.get(field) ?? "");
    const name = read("name").trim();
    if (!name) { setAddingError(t("Enter a name.", "නම ඇතුළත් කරන්න.")); return; }
    const item = { id: crypto.randomUUID(), branchId: selectedId };
    const assignment: PendingAssignment = adding === "terminal"
      ? { ...item, kind: "terminal", name, code: read("code").trim() }
      : { ...item, kind: "employee", fullName: name, username: read("username").trim(), password: read("password"),
        role: addingRole, terminalId: addingRole === "CASHIER" ? read("terminalId") : undefined };
    setAssignments(previous => [...previous, assignment]);
    setAdding(undefined);
  }

  async function saveAssignments() {
    for (const assignment of assignments) {
      const { id, branchId, kind, ...details } = assignment;
      if (kind === "terminal") {
        const terminal = await retailRequest<BranchTerminal>("/terminals", token, {
          ...details, branchId,
        });
        setBranches(previous => previous?.map(branch => branch.id === branchId ? {
          ...branch,
          terminal_branchId_list: [...branch.terminal_branchId_list, terminal].sort((a, b) => a.code.localeCompare(b.code)),
        } : branch));
        if (branchId === selectedId && terminal.active) setTargetTerminalId(previous => previous || terminal.id);
      } else {
        const employee = await retailRequest<Employee>("/employees", token, {
          ...details, branchId,
        });
        setEmployees(previous => [...(previous ?? []), employee]);
      }
      setAssignments(previous => previous.filter(item => item.id !== id));
    }
  }

  const selected = branches?.find(branch => branch.id === selectedId);
  const current = branches?.find(branch => branch.terminal_branchId_list.some(terminal => terminal.id === terminalId));
  const targetTerminals = selected?.terminal_branchId_list.filter(terminal => terminal.active) ?? [];
  const locked = saving || switching;
  const assigned = employees?.filter(employee => employee.active && employee.user.active &&
    employee.roleAssignment_membershipId_list.some(role => role.branchId === selectedId || role.branchId === null));
  const labels = [t("Details", "විස්තර"), t("Employees", "සේවකයන්"), t("Terminals", "පර්යන්ත")];
  const readyCount = branches?.filter(canBill).length ?? 0;
  const branchChanged = creating || Boolean(selected && (
    draft.name !== selected.name || draft.phone !== (selected.phone ?? "") ||
    draft.address !== (selected.address ?? "") || JSON.stringify(hours) !== JSON.stringify(selected.hours ?? defaultHours)
  ));
  const dirty = branchChanged || assignments.length > 0;
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

  useImperativeHandle(editorRef, () => ({
    validate() {
      if (branchChanged && (!draft.name.trim() || hours.some(day =>
        day.open && (!day.start || !day.end || day.start === day.end)))) {
        throw new Error(t("Branch Management: enter a branch name and valid opening hours.", "ශාඛාවේ නම සහ වලංගු විවෘත වේලාවන් ඇතුළත් කරන්න."));
      }
    },
    async save() {
      if (!dirty) return;
      setSaving(true);
      setError("");
      try {
        if (branchChanged) await saveBranch();
        await saveAssignments();
      } finally { setSaving(false); }
    },
  }));

  return <section className="st-panel st-branches st-branch-management">
    <header className="st-branch-heading">
      <div className="st-profile-heading"><Storefront aria-hidden="true" /><div>
        <h2>{t("Branch Management", "ශාඛා කළමනාකරණය")}</h2>
        <p>{t("Manage business branches and view assignments.", "ව්‍යාපාර ශාඛා සහ ඒවාට අනුයුක්ත සේවකයන් හා පර්යන්ත කළමනාකරණය කරන්න.")}</p>
      </div></div>
      {!creating && <button className="st-save" type="button" disabled={!branches || locked || branchChanged} onClick={() => {
        setDraft(blankBranch); setHours(defaultHours); setCreating(true); setEditing(true); setTab("Details"); setError("");
      }}><Add aria-hidden="true" />{t("New branch", "නව ශාඛාව")}</button>}
    </header>
    {error && <p role="alert" className="st-branch-error">{error}</p>}
    {!branches && error && <div><button type="button" className="st-reset" onClick={() => {
      setError(""); setLoadAttempt(attempt => attempt + 1);
    }}>{t("Retry", "නැවත උත්සාහ කරන්න")}</button></div>}
    {!branches && !error && <p role="status">{t("Loading branches…", "ශාඛා පූරණය වෙමින්…")}</p>}
    {branches && <>
      {!creating && !editing && <>
        <section className="st-current-branch">
          <header><DesktopWindowsOutlined aria-hidden="true" /><div>
            <h3>{t("Current POS branch", "වත්මන් POS ශාඛාව")}</h3>
            <p>{t("Branch assigned to this workstation", "මෙම පර්යන්තයට අනුයුක්ත ශාඛාව")}</p>
          </div></header>
          <div className="st-current-branch-details">
            <div className="st-current-branch-value"><strong>{current ? `${current.name} · ${current.code}` : "—"}</strong></div>
            {current?.warehouse && <div className="st-current-branch-warehouse"><CheckCircleOutline aria-hidden="true" />{t("Billing warehouse", "බිල්පත් ගබඩාව")} · {current.warehouse.name}</div>}
          </div>
        </section>
        <div className="st-branch-overview st-branch-summary">
          <div><Storefront aria-hidden="true" /><span>{t("Total branches", "මුළු ශාඛා ගණන")}</span><strong>{branches.length}</strong></div>
          <div><CheckCircleOutline aria-hidden="true" /><span>{t("Ready for billing", "බිල්පත් සඳහා සූදානම්")}</span><strong>{readyCount}</strong></div>
          <div><Storefront aria-hidden="true" /><span>{t("Setup required", "සැකසීම අවශ්‍යයි")}</span><strong>{branches.length - readyCount}</strong></div>
        </div>
      </>}
      <div className={editing || creating ? "st-management-editor" : "st-management-split"}>
      <div className="st-profile-card">
        <h3><Storefront aria-hidden="true"/>{t("Branch details","ශාඛා විස්තර")}{selected && !editing && !creating && <ManagementEdit language={language} onClick={()=>setEditing(true)}/>}</h3>
        {!selected && !creating && <p className="st-management-empty">{t("Select a branch from the directory.","නාමාවලියෙන් ශාඛාවක් තෝරන්න.")}</p>}
        {selected && !editing && !creating && <div className="st-management-facts"><strong>{selected.name}</strong><small>{selected.code}</small><p>{selected.phone || "—"}</p><p>{selected.address || "—"}</p><p>{t("Billing warehouse","බිල්පත් ගබඩාව")} · {selected.warehouse?.name || "—"}</p><p>{selected.terminal_branchId_list.length} {t("terminals","පර්යන්ත")}</p></div>}
        {editing && !creating && <button type="button" className="st-reset" disabled={locked || branchChanged} onClick={()=>setEditing(false)}>{t("Back to branches","ශාඛා වෙත")}</button>}
        {(selected || creating) && <div className="st-profile-fields">
          {!creating && selected && selected.id !== current?.id && <div className="st-branch-switch">
            {selected.warehouse && targetTerminals.length > 0 ? <>
              {targetTerminals.length > 1 && <PosDropdown compactMenu value={targetTerminalId} aria-label={t("POS terminal", "POS පර්යන්තය")}
                disabled={locked} onChange={event => setTargetTerminalId(event.target.value)}>
                <option value="" disabled>{t("Choose terminal", "පර්යන්තයක් තෝරන්න")}</option>
                {targetTerminals.map(terminal => <option key={terminal.id} value={terminal.id}>{terminal.code} · {terminal.name}</option>)}
              </PosDropdown>}
              <button type="button" className="st-save" disabled={locked || !targetTerminalId} onClick={async () => {
                const terminal = targetTerminals.find(item => item.id === targetTerminalId);
                if (!terminal) return;
                setSwitching(true);
                try { await onSwitchBranch({ ...terminal, branch: selected.name }); }
                finally { setSwitching(false); }
              }}>{t("Use this branch", "මෙම ශාඛාව භාවිත කරන්න")}</button>
              <small>{t("Warehouse", "ගබඩාව")} · {selected.warehouse.name}</small>
            </> : <small>{t("This branch needs a warehouse and an active terminal before it can be used for billing.", "බිල්පත් සඳහා මෙම ශාඛාවට ගබඩාවක් සහ සක්‍රිය පර්යන්තයක් අවශ්‍යයි.")}</small>}
          </div>}
          {!creating && <div className="st-branch-tabs" role="group" aria-label={t("Branch views", "ශාඛා දසුන්")}>
            {tabs.map((item, index) => <button type="button" key={item} aria-pressed={tab === item}
              onClick={() => setTab(item)}>{labels[index]}</button>)}
          </div>}
          {(editing || creating) && tab === "Details" && <form className="st-branch-form" onSubmit={event => event.preventDefault()}>
            <label>{t("Branch name", "ශාඛාවේ නම")}<input required maxLength={150} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
            <label>{t("Branch code", "ශාඛා කේතය")}<input readOnly value={draft.code}
              placeholder={t("Assigned when saved", "සුරකින විට ලබා දේ")} /></label>
            <label>{t("Contact number", "දුරකථන අංකය")}<input type="tel" maxLength={50} value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} /></label>
            {selected && !creating && <label>{t("Billing status", "බිල්පත් තත්ත්වය")}<input readOnly
              value={canBill(selected) ? t("Ready for billing", "බිල්පත් සඳහා සූදානම්") : t("Setup required", "සැකසීම අවශ්‍යයි")} /></label>}
            <label className="st-branch-full">{t("Branch address", "ශාඛා ලිපිනය")}<textarea maxLength={500} value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} /></label>
            <details className="st-branch-full st-branch-schedule" onInvalid={event => { event.currentTarget.open = true; }}>
              <summary>{t("Opening hours", "ශාඛාව විවෘත කරන වේලාවන්")}<KeyboardArrowDown aria-hidden="true" /></summary>
              <fieldset className="st-branch-hours" aria-label={t("Opening hours", "ශාඛාව විවෘත කරන වේලාවන්")} disabled={saving}>
              <ul className="st-branch-hours-list">
              {days.map(([english, sinhala], index) => {
                const dayName = t(english, sinhala);
                const day = hours[index];
                const updateDay = (patch: Partial<DayHours>) => setHours(previous =>
                  previous.map((entry, position) => position === index ? { ...entry, ...patch } : entry));
                return <li key={english} className="st-branch-day">
                  <strong>{dayName}</strong>
                  <label className="st-branch-day-status"><input type="checkbox" aria-label={`${dayName} · ${t("Open", "විවෘත")}`}
                    checked={day.open} onChange={event => updateDay({ open: event.target.checked })} />{day.open ? t("Open", "විවෘත") : t("Closed", "වසා ඇත")}</label>
                  {day.open && <>
                    <label>{t("Opens", "විවෘත වේලාව")}<input aria-label={`${dayName} · ${t("Opens", "විවෘත වේලාව")}`} type="time" value={day.start}
                      required onChange={event => updateDay({ start: event.target.value })} /></label>
                    <label>{t("Closes", "වසන වේලාව")}<input aria-label={`${dayName} · ${t("Closes", "වසන වේලාව")}`} type="time" value={day.end}
                      required onChange={event => updateDay({ end: event.target.value })} /></label>
                  </>}
                </li>;
              })}
              </ul>
              </fieldset>
            </details>
            <div className="st-branch-full st-branch-buttons">
              {creating && <button className="st-reset" type="button" disabled={saving} onClick={() => {
                if (selected) selectBranch(selected); else setCreating(false);
              }}>{t("Cancel", "අවලංගු කරන්න")}</button>}
            </div>
          </form>}
          {tab === "Employees" && employees && !employeeError && <div className="st-branch-buttons">
            <button className="st-save" type="button" onClick={() => { setAddingError(""); setAddingRole("CASHIER"); setAdding("employee"); }}>
              <Add aria-hidden="true" />{t("Add employee", "සේවකයෙකු එක් කරන්න")}
            </button>
          </div>}
          {tab === "Employees" && (employeeError ? <p role="alert">{employeeError}</p> : !employees
            ? <p role="status">{t("Loading employees…", "සේවකයන් පූරණය වෙමින්…")}</p>
            : assigned?.length ? <ul className="st-branch-records">{assigned.map(item => <li key={item.id}>{item.user.fullName || item.user.username}</li>)}</ul>
            : <p>{t("No active employees assigned.", "සක්‍රිය සේවකයන් අනුයුක්ත කර නැත.")}</p>)}
          {tab === "Terminals" && <div className="st-branch-buttons">
            <button className="st-save" type="button" onClick={() => { setAddingError(""); setAdding("terminal"); }}>
              <Add aria-hidden="true" />{t("New terminal", "නව පර්යන්තය")}
            </button>
          </div>}
          {tab === "Terminals" && (selected?.terminal_branchId_list.length ? <ul className="st-branch-records">
            {selected.terminal_branchId_list.map(item => <li key={item.id}><strong>{item.code}{item.name === item.code ? "" : ` · ${item.name}`}</strong>
              <span>{item.active ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}</span></li>)}
          </ul> : <p>{t("No terminals assigned.", "පර්යන්ත අනුයුක්ත කර නැත.")}</p>)}
          {tab !== "Details" && assignments.filter(item => item.branchId === selectedId && item.kind ===
            (tab === "Employees" ? "employee" : "terminal")).map(item => <div key={item.id} className="st-branch-switch">
              <span>{item.kind === "employee" ? item.fullName : item.name} · {t("Pending save", "සුරැකීමට ඇත")}</span>
              <button type="button" className="st-reset" onClick={() => setAssignments(previous => previous.filter(entry => entry.id !== item.id))}>
                {t("Remove", "ඉවත් කරන්න")}
              </button>
            </div>)}
        </div>}
      </div>
      {!editing && !creating && <ManagementDirectory language={language} title={t("Registered branches","ලියාපදිංචි ශාඛා")} selected={selectedId} disabled={locked || branchChanged} onSelect={id=>{const branch=branches.find(x=>x.id===id);if(branch){setError("");selectBranch(branch)}}} rows={branches.map(x=>({id:x.id,name:x.name,code:x.code,detail:String(x.terminal_branchId_list.length),active:canBill(x),status:canBill(x)?t("Ready","සූදානම්"):t("Setup required","සැකසීම අවශ්‍යයි")}))}/>}
      </div>
    </>}
    <Dialog open={Boolean(adding && selected)} fullWidth maxWidth="xs" aria-labelledby="branch-assignment-title"
      onClose={() => setAdding(undefined)} slotProps={{ paper: { className: "pos-dialog" } }}>
      <DialogTitle id="branch-assignment-title">{adding === "terminal" ? t("New terminal", "නව පර්යන්තය") : t("Add employee", "සේවකයෙකු එක් කරන්න")}</DialogTitle>
      <DialogContent>
        <form key={adding} className="st-branch-assignment-form" onSubmit={stageAssignment}>
          <label>{t("Branch", "ශාඛාව")}<input readOnly value={selected?.name ?? ""} /></label>
          {addingError && <p className="st-branch-error" role="alert">{addingError}</p>}
          <fieldset>
            {adding === "terminal" ? <>
              <label>{t("Terminal name", "පර්යන්තයේ නම")}<input name="name" autoFocus required maxLength={150} /></label>
              <label>{t("Terminal code", "පර්යන්ත කේතය")}<input name="code" placeholder="POS-04" required maxLength={40} pattern="[A-Za-z0-9_\x2D]{1,40}" /></label>
            </> : <>
              <label>{t("Full name", "සම්පූර්ණ නම")}<input name="name" autoFocus required maxLength={150} /></label>
              <label>{t("Username", "පරිශීලක නාමය")}<input name="username" autoComplete="off" required minLength={3} maxLength={100} pattern="[A-Za-z0-9._\x2D]{3,100}" /></label>
              <label>{t("Password", "මුරපදය")}<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={72} />
                <small>{t("At least 12 characters", "අවම වශයෙන් අක්ෂර 12ක්")}</small></label>
              <label>{t("Role", "භූමිකාව")}<select name="role" value={addingRole} onChange={event => setAddingRole(event.target.value)}>
                <option value="CASHIER">{t("Cashier", "මුදල් අයකැමි")}</option>
                <option value="MANAGER">{t("Manager", "කළමනාකරු")}</option>
              </select></label>
              {addingRole === "CASHIER" && <label>{t("POS terminal", "POS පර්යන්තය")}<select name="terminalId" required defaultValue="">
                <option value="" disabled>{t("Choose an active terminal", "සක්‍රිය පර්යන්තයක් තෝරන්න")}</option>
                {targetTerminals.map(terminal => <option key={terminal.id} value={terminal.id}>{terminal.name} · {terminal.code}</option>)}
              </select></label>}
            </>}
          </fieldset>
          <div className="st-branch-buttons">
            <button type="button" className="st-reset" onClick={() => setAdding(undefined)}>{t("Cancel", "අවලංගු කරන්න")}</button>
            <button type="submit" className="st-save">{t("Add to changes", "වෙනස්කම්වලට එක් කරන්න")}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}
