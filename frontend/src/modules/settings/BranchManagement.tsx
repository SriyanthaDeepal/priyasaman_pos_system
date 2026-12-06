import AllocationCard from "./AllocationCard";
import { ManagementEdit } from "./ManagementDirectory";
import { useEffect, useImperativeHandle, useState, type FormEvent, type Ref } from "react";
import { Add, ArrowBack, CheckCircleOutlined as CheckCircleOutline, Close, DesktopWindowsOutlined, SettingsOutlined, Storefront, WarehouseOutlined } from "@mui/icons-material";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { requestMessage, retailRequest, type LoginTerminal } from "../../retailApi";
import PosDropdown from "../../components/common/PosDropdown";
import type { SettingsEditor } from "./settingsEditor";

type DayHours = { open: boolean; start: string; end: string };
type BranchDetails = { name: string; code: string; phone: string | null; address: string | null; hours: DayHours[] | null; managerId?: string | null };
type BranchTerminal = { id: string; code: string; name: string; active: boolean };
type Branch = BranchDetails & {
  id: string;
  warehouse: { id: string; name: string } | null;
  warehouses?: { id: string; name: string }[];
  terminal_branchId_list: BranchTerminal[];
};
type Employee = {
  id: string;
  active: boolean;
  user: { fullName: string; username: string; active: boolean };
  roleAssignment_membershipId_list: { branchId: string | null; role: { code: string } }[];
};
type PendingAssignment = { id: string; branchId: string } & (
  { kind: "terminal"; name: string; code: string } |
  { kind: "employee"; fullName: string; username: string; password: string; role: string; terminalId?: string }
);
const blankBranch = { name: "", code: "", phone: "", address: "", managerId: "", warehouseId: "" };
const days = [
  ["Monday", "සඳුදා"], ["Tuesday", "අඟහරුවාදා"], ["Wednesday", "බදාදා"],
  ["Thursday", "බ්‍රහස්පතින්දා"], ["Friday", "සිකුරාදා"], ["Saturday", "සෙනසුරාදා"], ["Sunday", "ඉරිදා"],
] as const;
const defaultHours = days.map((_, index) => ({ open: index < 6, start: "08:00", end: "21:00" }));
const tabs = ["Details", "Employees", "Terminals"] as const;
const isOperating = (branch: Branch) => branch.terminal_branchId_list.some(terminal => terminal.active);
const branchDraft = (branch: Branch) => ({ name: branch.name, code: branch.code, phone: branch.phone ?? "",
  address: branch.address ?? "", managerId: branch.managerId ?? "", warehouseId: branch.warehouse?.id ?? "" });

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
  const [warehousePreview, setWarehousePreview] = useState<string[] | null>(null);
  const [hours, setHours] = useState(defaultHours);
  const [hoursDraft, setHoursDraft] = useState<DayHours[] | null>(null);
  const [hoursError, setHoursError] = useState("");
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
  const [terminalChanges, setTerminalChanges] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    void retailRequest<Branch[]>("/branches", token).then(data => {
      if (!active) return;
      setBranches(data);
      setSelectedId(previous => previous ?? data.find(branch => branch.terminal_branchId_list.some(terminal => terminal.id === terminalId))?.id ?? data[0]?.id);
    }).catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token, terminalId, loadAttempt, refreshVersion]);

  useEffect(() => {
    let active = true;
    void retailRequest<Employee[]>("/employees", token).then(data => {
      if (active) { setEmployees(data); setEmployeeError(""); }
    }).catch(failure => { if (active) setEmployeeError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token, refreshVersion]);

  function selectBranch(branch: Branch) {
    setWarehousePreview(null);
    setSelectedId(branch.id);
    setDraft(branchDraft(branch));
    setHours(branch.hours ?? defaultHours);
    setCreating(false);
    setEditing(false);
    setTab("Details");
    const activeTerminals = branch.terminal_branchId_list.filter(terminal => terminal.active);
    setTargetTerminalId(activeTerminals.length === 1 ? activeTerminals[0].id : "");
  }

  async function saveBranch() {
    const payload = { name: draft.name.trim(), phone: draft.phone.trim(), address: draft.address.trim(),
      ...(draft.managerId !== (selected?.managerId ?? "") && { managerId: draft.managerId || null }),
      ...(draft.warehouseId && draft.warehouseId !== selected?.warehouse?.id && { defaultWarehouseId: draft.warehouseId }),
      hours: hours.map(day => day.open ? day : { ...day, start: day.start || "08:00", end: day.end || "21:00" }) };
      const result = await retailRequest<BranchDetails & { id: string }>(
        creating ? "/branches" : `/branches/${selectedId}`, token, payload, undefined, creating ? "POST" : "PATCH",
      );
      const updated = { ...result, managerId: draft.managerId || null, warehouses: creating ? [] : selected?.warehouses,
        warehouse: creating ? null : selected?.warehouses?.find(item => item.id === draft.warehouseId) ?? selected?.warehouse ?? null,
        terminal_branchId_list: selected?.id === result.id ? selected.terminal_branchId_list : [] };
      setBranches(previous => [...(previous ?? []).filter(item => item.id !== result.id), updated]
        .sort((a, b) => a.code.localeCompare(b.code)));
      if (creating) selectBranch(updated);
      else {
        setDraft(branchDraft(updated));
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
  const actualWarehouses = creating ? [] : [...new Map([...(selected?.warehouses ?? []), ...(selected?.warehouse ? [selected.warehouse] : [])].map(item => [item.id,item])).values()];
  const allWarehouses = [...new Map((branches ?? []).flatMap(branch => [...(branch.warehouses ?? []), ...(branch.warehouse ? [branch.warehouse] : [])]).map(item => [item.id,item])).values()];
  const allocatedWarehouses = warehousePreview === null ? actualWarehouses : allWarehouses.filter(item => warehousePreview.includes(item.id));
  const current = branches?.find(branch => branch.terminal_branchId_list.some(terminal => terminal.id === terminalId));
  const targetTerminals = selected?.terminal_branchId_list.filter(terminal => terminal.active) ?? [];
  const locked = saving || switching;
  const assigned = employees?.filter(employee => employee.active && employee.user.active &&
    employee.roleAssignment_membershipId_list.some(role => role.branchId === selectedId || role.branchId === null));
  const labels = [t("Details", "විස්තර"), t("Employees", "සේවකයන්"), t("Terminals", "පර්යන්ත")];
  const branchChanged = creating || Boolean(selected && draft.code === selected.code &&
    (JSON.stringify(draft) !== JSON.stringify(branchDraft(selected)) || JSON.stringify(hours) !== JSON.stringify(selected.hours ?? defaultHours)));
  const dirty = branchChanged || assignments.length > 0 || Object.keys(terminalChanges).length > 0;
  const managers = (employees ?? []).filter(employee => employee.active && employee.user.active &&
    employee.roleAssignment_membershipId_list.some(role => ["ADMIN", "MANAGER"].includes(role.role.code) &&
      (role.branchId === null || !creating && role.branchId === selectedId)));
  const matching = (branches ?? []).filter(branch => (filter === "all" || isOperating(branch) === (filter === "active")) &&
    `${branch.name} ${branch.code}`.toLowerCase().includes(query.trim().toLowerCase()));
  const lastPage = Math.max(1, Math.ceil(matching.length / 8));
  const visiblePage = Math.min(page, lastPage);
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
        for (const [id, active] of Object.entries(terminalChanges)) {
          await retailRequest(`/terminals/${id}/state`, token, { active }, undefined, "PATCH");
          setBranches(previous => previous?.map(branch => ({ ...branch, terminal_branchId_list:
            branch.terminal_branchId_list.map(terminal => terminal.id === id ? { ...terminal, active } : terminal) })));
          setTerminalChanges(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id)));
        }
      } finally { setSaving(false); }
    },
  }));

  return <section className="st-panel st-branches st-branch-management st-branch-reference">
    <header className="st-branch-heading">
      <div className="st-profile-heading"><Storefront aria-hidden="true" /><div>
        <h2>{creating ? t("Add Branch", "ශාඛාව එක් කරන්න") : editing ? t("Edit Branch", "ශාඛාව සංස්කරණය කරන්න") : t("Branch Management", "ශාඛා කළමනාකරණය")}</h2>
        <p>{t("Manage business branches, employees and POS terminals.", "ව්‍යාපාර ශාඛා, සේවකයන් හා POS පර්යන්ත කළමනාකරණය කරන්න.")}</p>
      </div></div>
      {editing || creating ? <button type="button" className="st-reset st-branch-back" disabled={locked} onClick={() => {
        if (creating) { if (selected) selectBranch(selected); else { setCreating(false); setEditing(false); } }
        else setEditing(false);
      }}><ArrowBack aria-hidden="true" />{t("Back", "ආපසු")}</button> : <button className="st-save" type="button" disabled={!branches || locked || branchChanged} onClick={() => {
        setWarehousePreview(null); setDraft(blankBranch); setHours(defaultHours); setCreating(true); setEditing(true); setTab("Details"); setError("");
      }}><Add aria-hidden="true" />{t("Add Branch", "ශාඛාව එක් කරන්න")}</button>}
    </header>
    {error && <p role="alert" className="st-branch-error">{error}</p>}
    {!branches && error && <div><button type="button" className="st-reset" onClick={() => {
      setError(""); setLoadAttempt(attempt => attempt + 1);
    }}>{t("Retry", "නැවත උත්සාහ කරන්න")}</button></div>}
    {!branches && !error && <p role="status">{t("Loading branches…", "ශාඛා පූරණය වෙමින්…")}</p>}
    {branches && <>
      {!creating && !editing && <>
        <div className="st-branch-overview st-branch-summary">
          <div><Storefront aria-hidden="true" /><span>{t("Total Branches", "මුළු ශාඛා ගණන")}</span><strong>{branches.length}</strong></div>
          <div><CheckCircleOutline aria-hidden="true" /><span>{t("Active Branches", "සක්‍රිය ශාඛා")}</span><strong>{branches.filter(isOperating).length}</strong></div>
          <div><DesktopWindowsOutlined aria-hidden="true" /><span>{t("POS Terminals", "POS පර්යන්ත")}</span><strong>{branches.reduce((sum, branch) => sum + branch.terminal_branchId_list.length, 0)}</strong></div>
        </div>
        <section className="st-branch-operating">
          <Storefront aria-hidden="true" /><div><small>{t("Current operating branch", "වත්මන් මෙහෙයුම් ශාඛාව")}</small><strong>{current ? `${current.name} · ${current.code}` : "—"}</strong></div>
          <div><small>{t("Billing warehouse", "බිල්පත් ගබඩාව")}</small><span>{current?.warehouse?.name ?? "—"}</span></div>
        </section>
      </>}
      <div className={editing || creating ? "st-management-editor" : "st-management-split"}>
      <div className={"st-profile-card" + (editing || creating ? " st-information-card" : "")}>
        <h3><Storefront aria-hidden="true"/>{editing ? t("Branch Information", "ශාඛා තොරතුරු") : t("Branch Details","ශාඛා විස්තර")}
          {editing && !creating && selected && <span className={isOperating(selected) ? "st-branch-heading-status ready" : "st-branch-heading-status"}>
            <CheckCircleOutline aria-hidden="true" />{isOperating(selected) ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}
          </span>}
          {selected && !editing && !creating && <ManagementEdit language={language} onClick={() => { if (!branchChanged) selectBranch(selected); setTab("Details"); setEditing(true); }}/>}</h3>
        {!selected && !creating && <><div className="st-branch-identity"><Storefront aria-hidden="true"/><div><strong>{t("No branch selected", "ශාඛාවක් තෝරා නැත")}</strong><small>—</small><small>—</small></div></div><dl className="st-branch-facts st-record-facts">{[t("Branch code","ශාඛා කේතය"),t("Branch manager","ශාඛා කළමනාකරු"),t("Contact","සම්බන්ධතා"),t("Default warehouse","පෙරනිමි ගබඩාව"),t("Address","ලිපිනය")].map(label=><div key={label}><dt>{label}</dt><dd>—</dd></div>)}</dl></>}
        {selected && !editing && !creating && <div className="st-branch-identity"><Storefront aria-hidden="true" /><div>
          <strong>{selected.name}</strong><small>{selected.code}</small>
          <small className={isOperating(selected) ? "ready" : ""}>● {isOperating(selected) ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}</small>
        </div></div>}
        {(selected || creating) && <div className="st-profile-fields">
          {!editing && !creating && selected && selected.id !== current?.id && <div className="st-branch-switch">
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
          {!editing && !creating && <div className="st-branch-tabs" role="group" aria-label={t("Branch views", "ශාඛා දසුන්")}>
            {tabs.map((item, index) => <button type="button" key={item} aria-pressed={tab === item}
              onClick={() => setTab(item)}>{labels[index]}</button>)}
          </div>}
          {!editing && selected && tab === "Details" && <dl className="st-branch-facts">
            {[
              [t("Branch code", "ශාඛා කේතය"), selected.code],
              [t("Branch manager", "ශාඛා කළමනාකරු"), employees?.find(employee => employee.id === selected.managerId)?.user.fullName],
              [t("Contact", "දුරකථනය"), selected.phone],
              [t("Default warehouse", "පෙරනිමි ගබඩාව"), selected.warehouse?.name],
              [t("Address", "ලිපිනය"), selected.address],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}
          </dl>}
          {(editing || creating) && tab === "Details" && <form className="st-branch-form" onSubmit={event => event.preventDefault()}>
            <label>{t("Branch name", "ශාඛාවේ නම")}<input required maxLength={150} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
            <label>{t("Branch code", "ශාඛා කේතය")}<input readOnly value={draft.code}
              placeholder={t("Assigned when saved", "සුරකින විට ලබා දේ")} /></label>
            <label>{t("Contact number", "දුරකථන අංකය")}<input type="tel" maxLength={50} value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} /></label>
            <label>{t("Branch manager", "ශාඛා කළමනාකරු")}
              <PosDropdown compactMenu aria-label={t("Branch manager", "ශාඛා කළමනාකරු")} value={draft.managerId}
                disabled={!employees} onChange={event => setDraft({ ...draft, managerId: event.target.value })}>
                <option value="">{t("Unassigned", "වෙන් කර නැත")}</option>
                {draft.managerId && !managers.some(employee => employee.id === draft.managerId) && <option value={draft.managerId} disabled>{t("Current manager", "වත්මන් කළමනාකරු")}</option>}
                {managers.map(employee => <option key={employee.id} value={employee.id}>{employee.user.fullName || employee.user.username}</option>)}
              </PosDropdown>
            </label>
            <label className="st-branch-full">{t("Branch address", "ශාඛා ලිපිනය")}<textarea maxLength={500} value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} /></label>
            <div className="st-branch-full st-branch-schedule" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "6px 10px", flexWrap: "wrap" }}>
              <strong style={{ fontSize: 13, color: "var(--pos-primary, #075838)" }}>{t("Opening hours", "ශාඛාව විවෘත කරන වේලාවන්")}</strong>
              <button type="button" className="st-reset" disabled={locked} onClick={() => { setHoursDraft(hours.map(day => ({ ...day }))); setHoursError(""); }}>
                <SettingsOutlined fontSize="small" aria-hidden="true" />{t("Configure", "සකසන්න")}
              </button>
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
      {!editing && !creating && <section className="st-management-directory st-branch-directory">
        <h3>{t("Registered Branches", "ලියාපදිංචි ශාඛා")}</h3>
        <input type="search" aria-label={t("Search branch", "ශාඛා සොයන්න")} placeholder={t("Search branch…", "ශාඛා සොයන්න…")}
          value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
        <div className="st-branch-tabs" role="group" aria-label={t("Filter branches", "ශාඛා පෙරහන")}>
          {(["all", "active", "inactive"] as const).map((value, index) => <button type="button" key={value} aria-pressed={filter === value}
            onClick={() => { setFilter(value); setPage(1); }}>{[t("All", "සියල්ල"), t("Active", "සක්‍රිය"), t("Inactive", "අක්‍රිය")][index]}</button>)}
        </div>
        <div className="st-branch-list-head"><strong>{t("Branch / Code", "ශාඛාව / කේතය")}</strong><strong>{t("Status", "තත්ත්වය")}</strong></div>
        <ul className="st-branch-directory-list">
          {matching.slice((visiblePage - 1) * 8, visiblePage * 8).map(branch => <li key={branch.id}><button type="button"
            disabled={locked || branchChanged} aria-pressed={branch.id === selectedId} onClick={() => { setError(""); selectBranch(branch); }}>
            <span><strong>{branch.name}</strong><small>{branch.code}</small><small>{branch.terminal_branchId_list.length} {t("terminals", "පර්යන්ත")}</small></span>
            <small className={isOperating(branch) ? "ready" : ""}>{isOperating(branch) ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}</small>
          </button></li>)}
        </ul>
        {!matching.length && <p>{t("No matching branches", "ගැළපෙන ශාඛා නැත")}</p>}
        <footer><small>{t("Showing", "පෙන්වන්නේ")} {Math.min(8, matching.length - (visiblePage - 1) * 8)} {t("of", "/")} {matching.length}</small>
          <button type="button" disabled={visiblePage === 1} onClick={() => setPage(visiblePage - 1)} aria-label={t("Previous page", "පෙර පිටුව")}>‹</button>
          <span>{visiblePage}</span>
          <button type="button" disabled={visiblePage === lastPage} onClick={() => setPage(visiblePage + 1)} aria-label={t("Next page", "ඊළඟ පිටුව")}>›</button>
        </footer>
      </section>}
      {editing && <AllocationCard className="st-branch-edit-card" title={t("Warehouse Allocation","ගබඩා වෙන් කිරීම")} icon={<WarehouseOutlined aria-hidden="true"/>}
        countLabel={t("allocated","වෙන් කර ඇත")} listLabel={t("Allocated warehouses","වෙන් කළ ගබඩා")} actionLabel={t("Action","ක්‍රියාව")} emptyLabel={t("No warehouses allocated.","ගබඩා වෙන් කර නැත.")}
        addLabel={t("Add","එක් කරන්න")} removeLabel={t("Remove allocation","වෙන් කිරීම ඉවත් කරන්න")} placeholder={t("Select warehouse","ගබඩාව තෝරන්න")} disabled={locked}
        options={allWarehouses} items={allocatedWarehouses.map(item=>({id:item.id,name:item.name,subtitle:item.id===draft.warehouseId?t("Billing default","පෙරනිමි බිල්පත් ගබඩාව"):t("Allocated warehouse","වෙන් කළ ගබඩාව"),highlighted:item.id===draft.warehouseId,protected:item.id===draft.warehouseId}))}
        onAdd={id=>setWarehousePreview([...allocatedWarehouses.map(item=>item.id),id])}
        onRemove={id=>setWarehousePreview(allocatedWarehouses.filter(item=>item.id!==id).map(item=>item.id))}
        before={<label>{t("Default billing warehouse","පෙරනිමි බිල්පත් ගබඩාව")}<PosDropdown compactMenu value={draft.warehouseId} aria-label={t("Default billing warehouse","පෙරනිමි බිල්පත් ගබඩාව")} disabled={locked || creating || !actualWarehouses.length} onChange={event=>setDraft({...draft,warehouseId:event.target.value})}>
          <option value="" disabled>{t("No warehouse allocated","ගබඩාවක් වෙන් කර නැත")}</option>
          {actualWarehouses.filter(item=>allocatedWarehouses.some(w=>w.id===item.id)).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </PosDropdown></label>}
        helper={t("The default warehouse is used for POS billing. Allocation changes are preview only.","පෙරනිමි ගබඩාව බිල්පත් සඳහා යොදා ගනී. වෙන් කිරීම් පෙරදසුනක් පමණි.")}/>}
      {editing && <AllocationCard className="st-branch-edit-card" title={t("POS Terminals","POS පර්යන්ත")} icon={<DesktopWindowsOutlined aria-hidden="true"/>}
        countLabel={t("terminals","පර්යන්ත")} listLabel={t("Registered terminals","ලියාපදිංචි පර්යන්ත")} actionLabel={t("Action","ක්‍රියාව")} emptyLabel={t("No terminals assigned.","පර්යන්ත වෙන් කර නැත.")}
        addLabel={t("Add","එක් කරන්න")} removeLabel={t("Remove","ඉවත් කරන්න")} disabled={locked}
        items={[...(creating?[]:selected?.terminal_branchId_list??[]).map(terminal=>{const active=terminalChanges[terminal.id]??terminal.active;return {id:terminal.id,name:terminal.code+(terminal.name===terminal.code?"":" · "+terminal.name),subtitle:active?t("Active","සක්‍රිය"):t("Inactive","අක්‍රිය"),protected:terminal.id===terminalId,actionLabel:active?t("Deactivate terminal","පර්යන්තය අක්‍රිය කරන්න"):t("Activate terminal","පර්යන්තය සක්‍රිය කරන්න"),actionIcon:active?<Close/>:<Add/>};}),...(!creating?assignments.filter(item=>item.branchId===selectedId&&item.kind==="terminal").map(item=>({id:item.id,name:item.kind==="terminal"?item.code:"",subtitle:t("Pending save","සුරැකීමට ඇත")})):[])]}
        onRemove={id=>{const terminal=selected?.terminal_branchId_list.find(item=>item.id===id);if(!terminal){setAssignments(previous=>previous.filter(item=>item.id!==id));return;}const active=terminalChanges[id]??terminal.active;setTerminalChanges(previous=>terminal.active===!active?Object.fromEntries(Object.entries(previous).filter(([key])=>key!==id)):{...previous,[id]:!active});}}
        footer={<button className="st-reset st-branch-add-terminal" type="button" disabled={creating||!selected||locked} onClick={()=>{setAddingError("");setAdding("terminal");}}><Add aria-hidden="true"/>{t("Add terminal","පර්යන්තය එක් කරන්න")}</button>}/>}
      </div>
    </>}
    <Dialog open={Boolean(hoursDraft)} fullWidth maxWidth="sm" aria-labelledby="branch-hours-title"
      onClose={() => setHoursDraft(null)} slotProps={{ paper: { className: "pos-dialog" } }}>
      <DialogTitle id="branch-hours-title">{t("Opening Hours", "ශාඛාව විවෘත කරන වේලාවන්")}</DialogTitle>
      <DialogContent dividers sx={{ scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
        {hoursDraft && <>
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
            <button type="button" className="st-reset" style={{ padding: "8px 12px", borderRadius: 8, cursor: "pointer" }}
              onClick={() => { setHoursDraft(previous => previous?.map(() => ({ ...previous[0] })) ?? null); setHoursError(""); }}>
              {t("Apply Monday to all", "සඳුදා වේලාවන් සියලු දිනවලට යොදන්න")}
            </button>
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {days.map(([english, sinhala], index) => {
              const dayName = t(english, sinhala);
              const day = hoursDraft[index];
              const updateDay = (patch: Partial<DayHours>) => {
                setHoursDraft(previous => previous?.map((entry, position) => position === index ? { ...entry, ...patch } : entry) ?? null);
                setHoursError("");
              };
              return <li key={english} style={{ borderBottom: "1px solid #e7edf0", padding: "8px 0" }}>
                <div className="st-branch-day" style={{ padding: 0, gridTemplateColumns: undefined }}>
                  <strong>{dayName}</strong>
                  <label className="st-branch-day-status"><input type="checkbox" aria-label={dayName + " · " + t("Open", "විවෘත")}
                    checked={day.open} onChange={event => updateDay({ open: event.target.checked })} />{day.open ? t("Open", "විවෘත") : t("Closed", "වසා ඇත")}</label>
                  <label style={{ display: "grid", minWidth: 0, gap: 4, fontSize: 12 }}>{t("Opens", "විවෘත වේලාව")}<input aria-label={dayName + " · " + t("Opens", "විවෘත වේලාව")} type="time" value={day.start}
                    disabled={!day.open} style={{ width: "100%", border: "1px solid #d1dce5", borderRadius: 8, font: "inherit" }} onChange={event => updateDay({ start: event.target.value })} /></label>
                  <label style={{ display: "grid", minWidth: 0, gap: 4, fontSize: 12 }}>{t("Closes", "වසන වේලාව")}<input aria-label={dayName + " · " + t("Closes", "වසන වේලාව")} type="time" value={day.end}
                    disabled={!day.open} style={{ width: "100%", border: "1px solid #d1dce5", borderRadius: 8, font: "inherit" }} onChange={event => updateDay({ end: event.target.value })} /></label>
                </div>
              </li>;
            })}
          </ul>
          {hoursError && <p className="st-branch-error" role="alert">{hoursError}</p>}
        </>}
      </DialogContent>
      <DialogActions sx={{ padding: 2, gap: 1 }}>
        <button type="button" className="st-reset" style={{ padding: "10px 16px", borderRadius: 8, cursor: "pointer" }} onClick={() => setHoursDraft(null)}>{t("Cancel", "අවලංගු කරන්න")}</button>
        <button type="button" className="st-save" style={{ padding: "10px 16px", borderRadius: 8, cursor: "pointer" }} onClick={() => {
          if (!hoursDraft) return;
          if (hoursDraft.some(day => day.open && (!day.start || !day.end || day.start === day.end))) {
            setHoursError(t("Enter valid opening and closing times for every open day.", "විවෘත සෑම දිනයකටම වලංගු විවෘත හා වසන වේලාවන් ඇතුළත් කරන්න."));
            return;
          }
          setHours(hoursDraft.map(day => ({ ...day })));
          setHoursDraft(null);
        }}>{t("Apply Changes", "වෙනස්කම් යොදන්න")}</button>
      </DialogActions>
    </Dialog>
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
