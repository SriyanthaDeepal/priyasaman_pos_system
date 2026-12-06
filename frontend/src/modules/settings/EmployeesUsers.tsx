import ManagementDirectory, { ManagementEdit } from "./ManagementDirectory";
import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Add, ArrowBack, BadgeOutlined, CheckCircleOutlined, GroupsOutlined, PersonOffOutlined, PersonOutlineOutlined } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { requestMessage, retailRequest } from "../../retailApi";
import type { SettingsEditor } from "./settingsEditor";

type Employee = {
  id: string; active: boolean;
  user: { id: string; username: string; fullName: string; active: boolean };
  roleAssignment_membershipId_list: { branchId: string | null; role: { code: string; name: string } }[];
  profile?: Partial<{ phone: string; email: string; joinedDate: string; address: string; terminalId: string | null }>;
};
type Branch = { id: string; name: string; code: string; terminal_branchId_list: { id: string; name: string; code: string; active: boolean }[] };
const emptyDraft = {
  fullName: "", phone: "", email: "", joinedDate: "", address: "", active: true,
  role: "CASHIER", branchId: "", terminalId: "", username: "", password: "",
};
const tabs = ["Personal details", "Assignments", "System access"] as const;
const roles = [
  ["ADMIN", "Administrator", "පරිපාලක"],
  ["MANAGER", "Branch Manager", "ශාඛා කළමනාකරු"],
  ["CASHIER", "Cashier", "මුදල් අයකැමි"],
  ["INVENTORY_OFFICER", "Inventory Officer", "තොග නිලධාරී"],
  ["WAREHOUSE_CARETAKER", "Warehouse Caretaker", "ගබඩා භාරකරු"],
  ["ACCOUNTANT", "Accountant", "ගණකාධිකාරී"],
  ["SALES_ASSISTANT", "Sales Assistant", "විකුණුම් සහායක"],
] as const;

function draftFor(employee: Employee): typeof emptyDraft {
  const assignment = employee.roleAssignment_membershipId_list[0];
  const profile = employee.profile;
  return { ...emptyDraft, fullName: employee.user.fullName, username: employee.user.username, active: employee.active,
    role: assignment?.role.code ?? "", branchId: assignment?.branchId ?? "", terminalId: profile?.terminalId ?? "",
    phone: profile?.phone ?? "", email: profile?.email ?? "", joinedDate: profile?.joinedDate ?? "", address: profile?.address ?? "" };
}

export default function EmployeesUsers({ token, language, refreshVersion, editorRef, onDirtyChange }: {
  token: string; language: "EN" | "SI"; refreshVersion: number;
  editorRef: Ref<SettingsEditor>; onDirtyChange: (dirty: boolean) => void;
}) {
  const t = (english: string, sinhala: string) => language === "SI" ? sinhala : english;
  const [editing, setEditing] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [userId, setUserId] = useState("");
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<typeof emptyDraft>();
  const [baseline, setBaseline] = useState<typeof emptyDraft>();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Personal details");
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(baseline));
  const isActive = (employee: Employee) => employee.active && employee.user.active;
  const selected = employees?.find(employee => employee.id === selectedId);
  const self = Boolean(selected && selected.user.id === userId);
  const activeCount = employees?.filter(isActive).length ?? 0;
  const terminals = branches.find(branch => branch.id === draft?.branchId)?.terminal_branchId_list.filter(terminal => terminal.active) ?? [];
  const assignmentChanged = Boolean(draft && (!selectedId || draft.role !== baseline?.role ||
    draft.branchId !== baseline?.branchId || draft.terminalId !== baseline?.terminalId));

  useEffect(() => {
    let active = true;
    void Promise.all([
      retailRequest<Employee[]>("/employees", token),
      retailRequest<Branch[]>("/branches", token),
      retailRequest<{ userId: string }>("/auth/me", token),
    ]).then(([staff, locations, identity]) => {
      if (active) { setEmployees(staff); setBranches(locations); setUserId(identity.userId); setLoadError(""); }
    }).catch(error => { if (active) setLoadError(requestMessage(error)); });
    return () => { active = false; };
  }, [token, refreshVersion, retry]);
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

  const edit = (patch: Partial<typeof emptyDraft>) => setDraft(previous => previous && { ...previous, ...patch });
  function selectEmployee(employee: Employee) {
    const next = draftFor(employee);
    setSelectedId(employee.id);
    setDraft(next);
    setBaseline(next);
    setTab("Personal details");
  }

  useImperativeHandle(editorRef, () => ({
    validate() {
      if (!dirty || !draft) return;
      const fail = (english: string, sinhala: string) => { throw new Error(t(`Employees & Users: ${english}`, `සේවකයන් සහ පරිශීලකයන්: ${sinhala}`)); };
      if (!draft.fullName.trim()) fail("Enter the employee's full name.", "සේවකයාගේ සම්පූර්ණ නම ඇතුළත් කරන්න.");
      if (draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) fail("Enter a valid email address.", "වලංගු විද්‍යුත් ලිපිනයක් ඇතුළත් කරන්න.");
      if (assignmentChanged && (!draft.role || draft.role !== "ADMIN" && !draft.branchId)) fail("Select a role and branch.", "භූමිකාව සහ ශාඛාව තෝරන්න.");
      if (assignmentChanged && draft.role === "CASHIER" && !terminals.some(terminal => terminal.id === draft.terminalId)) {
        fail("Select an active POS terminal for the cashier.", "මුදල් අයකැමි සඳහා සක්‍රිය POS පර්යන්තයක් තෝරන්න.");
      }
      if (!/^[A-Za-z0-9._-]{3,100}$/.test(draft.username.trim())) fail("Enter a username of 3–100 letters, numbers, dots, underscores or hyphens.", "වලංගු පරිශීලක නාමයක් ඇතුළත් කරන්න.");
      if ((!selectedId || draft.password) && (draft.password.length < 12 || new TextEncoder().encode(draft.password).length > 72)) {
        fail("Use a password of at least 12 characters and at most 72 bytes.", "අවම අක්ෂර 12ක් සහ උපරිම බයිට් 72ක් සහිත මුරපදයක් ලබා දෙන්න.");
      }
    },
    async save() {
      if (!dirty || !draft) return;
      const { fullName, phone, email, joinedDate, address, active, role, branchId, terminalId, username, password } = draft;
      const payload = { fullName: fullName.trim(), phone: phone.trim(), email: email.trim() || undefined,
        joinedDate: joinedDate || undefined, address: address.trim(), active, username: username.trim(), password: password || undefined,
        terminalId: role === "CASHIER" ? terminalId || undefined : undefined,
        ...(assignmentChanged ? { role, branchId: branchId || undefined } : {}) };
      const saved = await retailRequest<Employee>(selectedId ? `/employees/${selectedId}` : "/employees", token, payload,
        undefined, selectedId ? "PATCH" : "POST");
      setEmployees(previous => [...(previous ?? []).filter(employee => employee.id !== saved.id), saved]);
      const next = draftFor(saved);
      setSelectedId(saved.id); setDraft(next); setBaseline(next); setEditing(false);
    },
  }));

  const roleName = (code: string) => {
    const role = roles.find(([value]) => value === code);
    return role ? t(role[1], role[2]) : code;
  };
  const number = selected ? `EMP-${selected.id.slice(0, 8).toUpperCase()}` : "";
  const tabNames = [t("Personal details", "පෞද්ගලික විස්තර"), t("Assignments", "අනුයුක්ත කිරීම්"), t("System access", "පද්ධති ප්‍රවේශය")];

  return <section className="st-panel st-branches st-branch-management st-branch-reference st-employees">
    <header className="st-branch-heading">
      <div className="st-profile-heading"><GroupsOutlined aria-hidden="true" /><div>
        <h2>{editing ? selected ? t("Edit Employee", "සේවකයා සංස්කරණය කරන්න") : t("Add Employee", "සේවකයා එක් කරන්න") : t("Employees & Users", "සේවකයන් සහ පරිශීලකයන්")}</h2>
        <p>{t("Manage employees, branch assignments and system access.", "සේවකයන්, ශාඛා අනුයුක්ති හා පද්ධති ප්‍රවේශය කළමනාකරණය කරන්න.")}</p>
      </div></div>
      {editing ? <button type="button" className="st-reset st-branch-back" onClick={() => {
        if (!selected) { setDraft(undefined); setBaseline(undefined); }
        setEditing(false);
      }}><ArrowBack aria-hidden="true" />{t("Back", "ආපසු")}</button> : <button type="button" className="st-save" disabled={!employees || dirty} onClick={() => {
        setEditing(true); setSelectedId(""); setDraft({ ...emptyDraft }); setBaseline(undefined); setTab("Personal details");
      }}><Add aria-hidden="true" />{t("Add Employee", "සේවකයා එක් කරන්න")}</button>}
    </header>
    {loadError && <div className="st-warehouse-error"><p className="st-branch-error" role="alert">{loadError}</p>
      <button className="st-reset" type="button" onClick={() => setRetry(value => value + 1)}>{t("Retry", "නැවත උත්සාහ කරන්න")}</button></div>}
    {!employees && !loadError && <p role="status">{t("Loading employees…", "සේවකයන් පූරණය වෙමින්…")}</p>}
    {employees && !editing && <>
      <div className="st-branch-overview st-branch-summary st-employee-summary">
        <div><GroupsOutlined aria-hidden="true" /><span>{t("Total employees", "මුළු සේවකයන්")}</span><strong>{employees.length}</strong></div>
        <div><CheckCircleOutlined aria-hidden="true" /><span>{t("Active employees", "සක්‍රිය සේවකයන්")}</span><strong>{activeCount}</strong></div>
        <div><PersonOffOutlined aria-hidden="true" /><span>{t("Inactive employees", "අක්‍රිය සේවකයන්")}</span><strong>{employees.length - activeCount}</strong></div>
      </div>
    </>}
    <div className={editing ? "st-management-editor" : "st-management-split"}>
    {!editing && <section className="st-profile-card">
      <h3><BadgeOutlined aria-hidden="true" />{t("Employee Details","සේවක විස්තර")}{selected && <ManagementEdit language={language} onClick={() => setEditing(true)} />}</h3>
      {selected && draft ? <>
        <div className="st-branch-identity"><PersonOutlineOutlined aria-hidden="true" /><div><strong>{selected.user.fullName}</strong><small>{number}</small>
          <small className={isActive(selected) ? "ready" : ""}>● {isActive(selected) ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}</small></div></div>
        <dl className="st-branch-facts st-record-facts">{[
          [t("Role", "භූමිකාව"), roleName(draft.role)],
          [t("Branch", "ශාඛාව"), branches.find(branch => branch.id === draft.branchId)?.name],
          [t("POS terminal", "POS පර්යන්තය"), terminals.find(terminal => terminal.id === draft.terminalId)?.code],
          [t("Username", "පරිශීලක නාමය"), draft.username],
          [t("Contact number", "දුරකථන අංකය"), draft.phone],
          [t("Email address", "විද්‍යුත් ලිපිනය"), draft.email],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
      </> : <><div className="st-branch-identity"><PersonOutlineOutlined aria-hidden="true"/><div><strong>{t("No employee selected", "සේවකයෙකු තෝරා නැත")}</strong><small>—</small><small>—</small></div></div><dl className="st-branch-facts st-record-facts">{[t("Role","භූමිකාව"),t("Branch","ශාඛාව"),t("POS terminal","POS පර්යන්තය"),t("Username","පරිශීලක නාමය"),t("Contact number","දුරකථන අංකය"),t("Email address","විද්‍යුත් ලිපිනය")].map(label=><div key={label}><dt>{label}</dt><dd>—</dd></div>)}</dl></>}
    </section>}
    {!editing && <ManagementDirectory language={language} title={t("Employee directory","සේවක නාමාවලිය")} selected={selectedId} disabled={dirty} onSelect={id=>{const employee=employees?.find(x=>x.id===id);if(employee)selectEmployee(employee)}} rows={(employees??[]).map(x=>({id:x.id,name:x.user.fullName,code:x.user.username,detail:roleName(x.roleAssignment_membershipId_list[0]?.role.code??""),active:isActive(x),status:isActive(x)?t("Active","සක්‍රිය"):t("Inactive","අක්‍රිය")}))}/>}
    {draft && editing && <section className="st-profile-card st-employee-editor">
      <h3><PersonOutlineOutlined aria-hidden="true" />{t("Employee Information", "සේවක තොරතුරු")}
        <span className={draft.active ? "st-branch-heading-status ready" : "st-branch-heading-status"}>
          <CheckCircleOutlined aria-hidden="true" />{draft.active ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}
        </span>
      </h3>
      <div className="st-branch-tabs" role="group" aria-label={t("Employee details", "සේවක විස්තර")}>
        {tabs.map((item, index) => <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}>{tabNames[index]}</button>)}
      </div>
      <div className="st-employee-tab-header"><BadgeOutlined aria-hidden="true" />{tab === "Personal details" ? t("Personal information", "පෞද්ගලික තොරතුරු") : tabNames[tabs.indexOf(tab)]}</div>
      <div className="st-profile-fields st-branch-form">
        {tab === "Personal details" && <>
          <label>{t("Employee ID", "සේවක අංකය")}<input readOnly value={number} placeholder={t("Assigned when saved", "සුරකින විට ලබා දේ")} /></label>
          <label>{t("Full name *", "සම්පූර්ණ නම *")}<input value={draft.fullName} maxLength={150} onChange={e => edit({ fullName: e.target.value })} /></label>
          <label>{t("Contact number", "දුරකථන අංකය")}<input type="tel" value={draft.phone} maxLength={50} onChange={e => edit({ phone: e.target.value })} /></label>
          <label>{t("Email address", "විද්‍යුත් ලිපිනය")}<input type="email" value={draft.email} maxLength={254} onChange={e => edit({ email: e.target.value })} /></label>
          <label>{t("Joined date", "සේවයට එක් වූ දිනය")}<input type="date" value={draft.joinedDate} onChange={e => edit({ joinedDate: e.target.value })} /></label>
          <label>{t("Employment status", "සේවා තත්ත්වය")}<PosDropdown value={String(draft.active)} disabled={self} aria-label={t("Employment status", "සේවා තත්ත්වය")} onChange={e => edit({ active: e.target.value === "true" })}>
            <option value="true">{t("Active", "සක්‍රිය")}</option><option value="false">{t("Inactive", "අක්‍රිය")}</option>
          </PosDropdown></label>
          <label className="st-branch-full">{t("Residential address", "පදිංචි ලිපිනය")}<textarea value={draft.address} maxLength={500} onChange={e => edit({ address: e.target.value })} /></label>
        </>}
        {tab === "Assignments" && <>
          <label>{t("Role", "භූමිකාව")}<PosDropdown value={draft.role} disabled={self} aria-label={t("Role", "භූමිකාව")}
            onChange={e => edit({ role: e.target.value, terminalId: "" })}>
            {!draft.role && <option value="" disabled>{t("Select a role", "භූමිකාවක් තෝරන්න")}</option>}
            {roles.map(([value, english, sinhala]) => <option key={value} value={value}>{t(english, sinhala)}</option>)}
          </PosDropdown></label>
          <label>{t("Branch", "ශාඛාව")}<PosDropdown compactMenu value={draft.branchId} disabled={self} aria-label={t("Branch", "ශාඛාව")}
            onChange={e => edit({ branchId: e.target.value, terminalId: "" })}>
            <option value="" disabled={draft.role !== "ADMIN"}>{draft.role === "ADMIN" ? t("All branches", "සියලු ශාඛා") : t("Select a branch", "ශාඛාවක් තෝරන්න")}</option>
            {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name} · {branch.code}</option>)}
          </PosDropdown></label>
          {draft.role === "CASHIER" && <label className="st-branch-full">{t("POS terminal", "POS පර්යන්තය")}
            <PosDropdown compactMenu value={draft.terminalId} disabled={self || !draft.branchId} aria-label={t("POS terminal", "POS පර්යන්තය")}
              onChange={e => edit({ terminalId: e.target.value })}>
              <option value="" disabled>{t("Select a POS terminal", "POS පර්යන්තයක් තෝරන්න")}</option>
              {draft.terminalId && !terminals.some(terminal => terminal.id === draft.terminalId) && <option value={draft.terminalId} disabled>{t("Inactive terminal", "අක්‍රිය පර්යන්තය")}</option>}
              {terminals.map(terminal => <option key={terminal.id} value={terminal.id}>{terminal.name} · {terminal.code}</option>)}
            </PosDropdown>
          </label>}
        </>}
        {tab === "System access" && <>
          <label>{t("Username", "පරිශීලක නාමය")}<input autoComplete="off" value={draft.username} maxLength={100} onChange={e => edit({ username: e.target.value })} /></label>
          <label>{selected ? t("New password", "නව මුරපදය") : t("Password", "මුරපදය")}
            <input type="password" autoComplete="new-password" value={draft.password} maxLength={72} onChange={e => edit({ password: e.target.value })} />
            <small>{selected ? t("Leave blank to keep the current password.", "වත්මන් මුරපදය තබා ගැනීමට හිස්ව තබන්න.") : t("At least 12 characters.", "අවම වශයෙන් අක්ෂර 12ක්.")}</small></label>
        </>}
      </div>
    </section>}
    </div>
  </section>;
}
