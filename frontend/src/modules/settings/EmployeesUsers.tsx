import ManagementDirectory, { ManagementEdit } from "./ManagementDirectory";
import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Add, ArrowBack, BadgeOutlined, CheckCircleOutlined, GroupsOutlined, PersonOffOutlined, PersonOutlineOutlined, Storefront, ShieldOutlined } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { requestMessage, retailRequest, type CardTerminalMode } from "../../retailApi";
import type { SettingsEditor } from "./settingsEditor";

type Employee = {
  id: string; active: boolean;
  user: { id: string; username: string; fullName: string; active: boolean };
  roleAssignment_membershipId_list: { branchId: string | null; role: { code: string; name: string } }[];
  profile?: Partial<{ phone: string; email: string; joinedDate: string; address: string; nic: string; epfNumber: string; etfNumber: string; terminalId: string | null; cardTerminalId: string | null; mobileAccountId: string | null; mobileQrImage: string | null }>;
};
type Branch = { id: string; name: string; code: string; terminal_branchId_list: { id: string; name: string; code: string; active: boolean }[] };
type CardOptions = { allowed: boolean; devices: { id: string; terminalId: string; code: string; accountId: string; mode: CardTerminalMode }[]; accounts: { id: string; name: string; branchId: string | null }[]; mobileAccounts?: { id: string; name: string; branchId: string | null }[] };
const emptyDraft = {
  fullName: "", phone: "", email: "", joinedDate: "", address: "", active: true,
  nic: "", epfNumber: "", etfNumber: "",
  role: "CASHIER", branchId: "", terminalId: "", cardTerminalId: "", cardTerminalCode: "", cardAccountId: "", cardTerminalMode: "" as CardTerminalMode | "", mobileAccountId: "", mobileQrImage: "", username: "", password: "",
};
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
    role: assignment?.role.code ?? "", branchId: assignment?.branchId ?? "", terminalId: profile?.terminalId ?? "", cardTerminalId: profile?.cardTerminalId ?? "", mobileAccountId: profile?.mobileAccountId ?? "", mobileQrImage: profile?.mobileQrImage ?? "",
    nic: profile?.nic ?? "", epfNumber: profile?.epfNumber ?? "", etfNumber: profile?.etfNumber ?? "",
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
  const [cardOptions, setCardOptions] = useState<CardOptions>({ allowed: false, devices: [], accounts: [] });
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<typeof emptyDraft>();
  const [baseline, setBaseline] = useState<typeof emptyDraft>();
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(baseline));
  const isActive = (employee: Employee) => employee.active && employee.user.active;
  const selected = employees?.find(employee => employee.id === selectedId);
  const self = Boolean(selected && selected.user.id === userId);
  const activeCount = employees?.filter(isActive).length ?? 0;
  const terminals = branches.find(branch => branch.id === draft?.branchId)?.terminal_branchId_list.filter(terminal => terminal.active) ?? [];
  const cardAccounts = cardOptions.accounts.filter(account => !account.branchId || account.branchId === draft?.branchId);
  const cardDevices = cardOptions.devices.filter(device => device.terminalId === draft?.terminalId && cardAccounts.some(account => account.id === device.accountId));
  const selectedCardDevice = cardDevices.find(device => device.id === draft?.cardTerminalId);
  const cardModeChanged = Boolean(draft?.cardTerminalMode && selectedCardDevice && draft.cardTerminalMode !== selectedCardDevice.mode);
  const cardChanged = Boolean(draft && cardOptions.allowed && !self && draft.role === "CASHIER" && (draft.cardTerminalId !== (baseline?.cardTerminalId ?? "") || draft.cardTerminalId === "__new" || cardModeChanged));
  const mobileAccounts = (cardOptions.mobileAccounts ?? []).filter(account => !account.branchId || account.branchId === draft?.branchId);
  const mobileChanged = Boolean(draft && cardOptions.allowed && !self && draft.role === "CASHIER" &&
    (draft.mobileAccountId !== (baseline?.mobileAccountId ?? "") || draft.mobileQrImage !== (baseline?.mobileQrImage ?? "")));
  const assignmentChanged = Boolean(draft && (!selectedId || draft.role !== baseline?.role ||
    draft.branchId !== baseline?.branchId || draft.terminalId !== baseline?.terminalId));

  useEffect(() => {
    let active = true;
    void Promise.all([
      retailRequest<Employee[]>("/employees", token),
      retailRequest<Branch[]>("/branches", token),
      retailRequest<{ userId: string }>("/auth/me", token),
      retailRequest<CardOptions>("/employees/card-terminal-options", token),
    ]).then(([staff, locations, identity, cards]) => {
      if (active) { setEmployees(staff); setBranches(locations); setUserId(identity.userId); setCardOptions(cards); setLoadError(""); }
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
  }

  useImperativeHandle(editorRef, () => ({
    validate() {
      if (!dirty || !draft) return;
      const fail = (english: string, sinhala: string) => { throw new Error(t(`Employees & Users: ${english}`, `සේවකයන් සහ පරිශීලකයන්: ${sinhala}`)); };
      if (!draft.fullName.trim()) fail("Enter the employee's full name.", "සේවකයාගේ සම්පූර්ණ නම ඇතුළත් කරන්න.");
      if (draft.nic.trim() && !/^(?:\d{9}[VX]|\d{12})$/i.test(draft.nic.trim())) fail("Enter a valid NIC format (9 digits and V/X, or 12 digits).", "වලංගු ජාතික හැඳුනුම්පත් අංකයක් ඇතුළත් කරන්න.");
      if (draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) fail("Enter a valid email address.", "වලංගු විද්‍යුත් ලිපිනයක් ඇතුළත් කරන්න.");
      if (assignmentChanged && (!draft.role || draft.role !== "ADMIN" && !draft.branchId)) fail("Select a role and branch.", "භූමිකාව සහ ශාඛාව තෝරන්න.");
      if (assignmentChanged && draft.role === "CASHIER" && !terminals.some(terminal => terminal.id === draft.terminalId)) {
        fail("Select an active POS terminal for the cashier.", "මුදල් අයකැමි සඳහා සක්‍රිය POS පර්යන්තයක් තෝරන්න.");
      }
      if (cardChanged && draft.cardTerminalId === "__new" && (!draft.cardTerminalCode.trim() || !cardAccounts.some(account => account.id === draft.cardAccountId))) fail("Enter a card terminal code and select its receiving account.", "කාඩ් පර්යන්ත අංකය හා ගිණුම තෝරන්න.");
      if (cardChanged && draft.cardTerminalId && draft.cardTerminalId !== "__new" && !cardDevices.some(device => device.id === draft.cardTerminalId)) fail("Select an eligible card terminal.", "වලංගු කාඩ් පර්යන්තයක් තෝරන්න.");
      if (mobileChanged && draft.mobileAccountId && !mobileAccounts.some(account => account.id === draft.mobileAccountId)) fail("Select an eligible receiving bank account.", "වලංගු බැංකු ගිණුමක් තෝරන්න.");
      if (mobileChanged && draft.mobileQrImage && (!draft.mobileAccountId || draft.mobileQrImage.length > 44000 || !draft.mobileQrImage.startsWith("data:image/png;base64,"))) fail("Select a bank account and a merchant QR PNG up to 32 KB.", "බැංකු ගිණුම සහ QR PNG ගොනුව තෝරන්න.");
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
        ...(assignmentChanged ? { role, branchId: branchId || undefined } : {}),
        ...(cardChanged ? draft.cardTerminalId === "__new" ? { cardTerminalCode: draft.cardTerminalCode.trim(), cardAccountId: draft.cardAccountId, cardTerminalMode: draft.cardTerminalMode || "STANDALONE" } : { cardTerminalId: draft.cardTerminalId || null, ...(draft.cardTerminalId && draft.cardTerminalMode ? { cardTerminalMode: draft.cardTerminalMode } : {}) } : {}),
        ...(mobileChanged ? { mobileAccountId: draft.mobileAccountId || null, mobileQrImage: draft.mobileQrImage || null } : {}) };
      const saved = await retailRequest<Employee>(selectedId ? `/employees/${selectedId}` : "/employees", token, payload,
        undefined, selectedId ? "PATCH" : "POST");
      setEmployees(previous => [...(previous ?? []).filter(employee => employee.id !== saved.id), saved]);
      if (cardChanged) { try { setCardOptions(await retailRequest<CardOptions>("/employees/card-terminal-options", token)); } catch { setRetry(previous => previous + 1); } }
      const next = draftFor(saved);
      setSelectedId(saved.id); setDraft(next); setBaseline(next); setEditing(false);
    },
  }));

  const roleName = (code: string) => {
    const role = roles.find(([value]) => value === code);
    return role ? t(role[1], role[2]) : code;
  };
  const number = selected ? `EMP-${selected.id.slice(0, 8).toUpperCase()}` : "";

  return <section className="st-panel st-branches st-branch-management st-branch-reference st-employees">
    <header className={editing ? "st-branch-heading" : "st-branch-heading st-overview-actions"}>
      {(editing) && <div className="st-profile-heading"><GroupsOutlined aria-hidden="true" /><div>
        <h2>{editing ? selected ? t("Edit Employee", "සේවකයා සංස්කරණය කරන්න") : t("Add Employee", "සේවකයා එක් කරන්න") : t("Employees & Users", "සේවකයන් සහ පරිශීලකයන්")}</h2>
        <p>{t("Manage employees, branch assignments and system access.", "සේවකයන්, ශාඛා අනුයුක්ති හා පද්ධති ප්‍රවේශය කළමනාකරණය කරන්න.")}</p>
      </div></div>}
      {editing ? <button type="button" className="st-reset st-branch-back" onClick={() => {
        if (!selected) { setDraft(undefined); setBaseline(undefined); }
        setEditing(false);
      }}><ArrowBack aria-hidden="true" />{t("Back", "ආපසු")}</button> : <button type="button" className="st-save" disabled={!employees || dirty} onClick={() => {
        setEditing(true); setSelectedId(""); setDraft({ ...emptyDraft }); setBaseline(undefined);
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
    <div className={editing ? "st-management-editor st-employees-editor" : "st-management-split"}>
    {!editing && <section className="st-profile-card">
      <h3><BadgeOutlined aria-hidden="true" />{t("Employee Details","සේවක විස්තර")}{selected && <ManagementEdit language={language} onClick={() => setEditing(true)} />}</h3>
      {selected && draft ? <>
        <div className="st-branch-identity"><PersonOutlineOutlined aria-hidden="true" /><div><strong>{selected.user.fullName}</strong><small>{number}</small>
          <small className={isActive(selected) ? "ready" : ""}>● {isActive(selected) ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}</small></div></div>
        <dl className="st-branch-facts st-record-facts">{[
          [t("Role", "භූමිකාව"), roleName(draft.role)],
          [t("Branch", "ශාඛාව"), branches.find(branch => branch.id === draft.branchId)?.name],
          [t("POS terminal", "POS පර්යන්තය"), terminals.find(terminal => terminal.id === draft.terminalId)?.code],
          [t("Card terminal", "කාඩ් පර්යන්තය"), cardOptions.devices.find(device => device.id === draft.cardTerminalId)?.code],
          [t("Username", "පරිශීලක නාමය"), draft.username],
          [t("Contact number", "දුරකථන අංකය"), draft.phone],
          [t("Email address", "විද්‍යුත් ලිපිනය"), draft.email],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
      </> : <><div className="st-branch-identity"><PersonOutlineOutlined aria-hidden="true"/><div><strong>{t("No employee selected", "සේවකයෙකු තෝරා නැත")}</strong><small>—</small><small>—</small></div></div><dl className="st-branch-facts st-record-facts">{[t("Role","භූමිකාව"),t("Branch","ශාඛාව"),t("POS terminal","POS පර්යන්තය"),t("Username","පරිශීලක නාමය"),t("Contact number","දුරකථන අංකය"),t("Email address","විද්‍යුත් ලිපිනය")].map(label=><div key={label}><dt>{label}</dt><dd>—</dd></div>)}</dl></>}
    </section>}
    {!editing && <ManagementDirectory language={language} title={t("Employee directory","සේවක නාමාවලිය")} selected={selectedId} disabled={dirty} onSelect={id=>{const employee=employees?.find(x=>x.id===id);if(employee)selectEmployee(employee)}} rows={(employees??[]).map(x=>({id:x.id,name:x.user.fullName,code:x.user.username,detail:roleName(x.roleAssignment_membershipId_list[0]?.role.code??""),active:isActive(x),status:isActive(x)?t("Active","සක්‍රිය"):t("Inactive","අක්‍රිය")}))}/>}
    {draft && editing && <><section className="st-profile-card st-information-card">
      <h3><PersonOutlineOutlined aria-hidden="true" />{t("Employee Information", "සේවක තොරතුරු")}
        <span className={draft.active ? "st-branch-heading-status ready" : "st-branch-heading-status"}>
          <CheckCircleOutlined aria-hidden="true" />{draft.active ? t("Active", "සක්‍රිය") : t("Inactive", "අක්‍රිය")}
        </span>
      </h3>
      <div className="st-profile-fields st-branch-form st-employee-personal-fields">
          <label className="st-branch-full">{t("Employee ID", "සේවක අංකය")}<input readOnly value={number} placeholder={t("Assigned when saved", "සුරකින විට ලබා දේ")} /></label>
          <label className="st-branch-full">{t("Full name *", "සම්පූර්ණ නම *")}<input value={draft.fullName} maxLength={150} onChange={e => edit({ fullName: e.target.value })} /></label>
          <label className="st-branch-full">{t("NIC number", "ජාතික හැඳුනුම්පත් අංකය")}<input value={draft.nic} maxLength={12} placeholder={t("Enter NIC number", "හැඳුනුම්පත් අංකය ඇතුළත් කරන්න")} onChange={e => edit({ nic: e.target.value.toUpperCase() })} /></label>
          <label>{t("EPF member number", "EPF සාමාජික අංකය")}<input readOnly={!selectedId} value={draft.epfNumber} maxLength={40} placeholder={t("Pending registration", "ලියාපදිංචිය අපේක්ෂිතයි")} onChange={e => edit({ epfNumber: e.target.value })} /></label>
          <label>{t("ETF member number", "ETF සාමාජික අංකය")}<input readOnly={!selectedId} value={draft.etfNumber} maxLength={40} placeholder={t("Pending registration", "ලියාපදිංචිය අපේක්ෂිතයි")} onChange={e => edit({ etfNumber: e.target.value })} /></label>
          <label>{t("Contact number", "දුරකථන අංකය")}<input type="tel" value={draft.phone} maxLength={50} onChange={e => edit({ phone: e.target.value })} /></label>
          <label>{t("Email address", "විද්‍යුත් ලිපිනය")}<input type="email" value={draft.email} maxLength={254} onChange={e => edit({ email: e.target.value })} /></label>
          <label>{t("Joined date", "සේවයට එක් වූ දිනය")}<input type="date" value={draft.joinedDate} onChange={e => edit({ joinedDate: e.target.value })} /></label>
          <label>{t("Employment status", "සේවා තත්ත්වය")}<PosDropdown value={String(draft.active)} disabled={self} aria-label={t("Employment status", "සේවා තත්ත්වය")} onChange={e => edit({ active: e.target.value === "true" })}>
            <option value="true">{t("Active", "සක්‍රිය")}</option><option value="false">{t("Inactive", "අක්‍රිය")}</option>
          </PosDropdown></label>
          <label className="st-branch-full">{t("Residential address", "පදිංචි ලිපිනය")}<textarea value={draft.address} maxLength={500} onChange={e => edit({ address: e.target.value })} /></label>
      </div>
    </section>
    <section className="st-profile-card st-employee-assignment-card">
      <h3><Storefront aria-hidden="true"/>{t("Assignment","අනුයුක්ත කිරීම්")}</h3>
      <div className="st-profile-fields st-branch-form">
          <label>{t("Role", "භූමිකාව")}<PosDropdown value={draft.role} disabled={self} aria-label={t("Role", "භූමිකාව")}
            onChange={e => edit({ role: e.target.value, terminalId: "", cardTerminalId: "", cardTerminalCode: "", cardAccountId: "", cardTerminalMode: "", mobileAccountId: "", mobileQrImage: "" })}>
            {!draft.role && <option value="" disabled>{t("Select a role", "භූමිකාවක් තෝරන්න")}</option>}
            {roles.map(([value, english, sinhala]) => <option key={value} value={value}>{t(english, sinhala)}</option>)}
          </PosDropdown></label>
          <label>{t("Branch", "ශාඛාව")}<PosDropdown compactMenu value={draft.branchId} disabled={self} aria-label={t("Branch", "ශාඛාව")}
            onChange={e => edit({ branchId: e.target.value, terminalId: "", cardTerminalId: "", cardTerminalCode: "", cardAccountId: "", cardTerminalMode: "", mobileAccountId: "", mobileQrImage: "" })}>
            <option value="" disabled={draft.role !== "ADMIN"}>{draft.role === "ADMIN" ? t("All branches", "සියලු ශාඛා") : t("Select a branch", "ශාඛාවක් තෝරන්න")}</option>
            {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name} · {branch.code}</option>)}
          </PosDropdown></label>
          {draft.role === "CASHIER" && <label className="st-branch-full">{t("POS terminal", "POS පර්යන්තය")}
            <PosDropdown compactMenu value={draft.terminalId} disabled={self || !draft.branchId} aria-label={t("POS terminal", "POS පර්යන්තය")}
              onChange={e => edit({ terminalId: e.target.value, cardTerminalId: "", cardTerminalCode: "", cardAccountId: "", cardTerminalMode: "", mobileAccountId: "", mobileQrImage: "" })}>
              <option value="" disabled>{t("Select a POS terminal", "POS පර්යන්තයක් තෝරන්න")}</option>
              {draft.terminalId && !terminals.some(terminal => terminal.id === draft.terminalId) && <option value={draft.terminalId} disabled>{t("Inactive terminal", "අක්‍රිය පර්යන්තය")}</option>}
              {terminals.map(terminal => <option key={terminal.id} value={terminal.id}>{terminal.name} · {terminal.code}</option>)}
            </PosDropdown>
          </label>}
          {draft.role === "CASHIER" && cardOptions.allowed && <>
            <label className="st-branch-full">{t("Card terminal", "කාඩ් පර්යන්තය")}
              <PosDropdown value={draft.cardTerminalId} disabled={self || !draft.terminalId} onChange={event => edit({ cardTerminalId: event.target.value, cardTerminalCode: "", cardAccountId: "", cardTerminalMode: "" })}>
                <option value="">{t("Not assigned", "අනුයුක්ත කර නැත")}</option>
                {draft.cardTerminalId && draft.cardTerminalId !== "__new" && !cardDevices.some(device => device.id === draft.cardTerminalId) && <option value={draft.cardTerminalId} disabled>{t("Unavailable card terminal", "කාඩ් පර්යන්තය ලබාගත නොහැක")}</option>}
                {cardDevices.map(device => <option key={device.id} value={device.id}>{device.code} · {cardAccounts.find(account => account.id === device.accountId)?.name}</option>)}
                <option value="__new">{t("Register new card terminal", "නව කාඩ් පර්යන්තයක් ලියාපදිංචි කරන්න")}</option>
              </PosDropdown>
            </label>
            {(draft.cardTerminalId === "__new" || selectedCardDevice) && <label className="st-branch-full">{t("Card terminal operating mode", "කාඩ් පර්යන්ත ක්‍රියාකාරී ක්‍රමය")}
              <PosDropdown value={draft.cardTerminalMode || selectedCardDevice?.mode || "STANDALONE"} disabled={self} onChange={event => edit({ cardTerminalMode: event.target.value as CardTerminalMode })}>
                <option value="STANDALONE">{t("Standalone — manual confirmation", "ස්වාධීන — අතින් තහවුරු කිරීම")}</option>
                <option value="INTEGRATED">{t("Integrated — provider connection required", "ඒකාබද්ධ — සේවා සම්බන්ධතාව අවශ්‍යයි")}</option>
              </PosDropdown>
              <small>{t("Mode applies to this device and every cashier assigned to it. Integrated payments require a verified provider connection.", "මෙම ක්‍රමය පර්යන්තයට හා එයට අනුයුක්ත සියලු මුදල් අයකැමියන්ට අදාළ වේ. ඒකාබද්ධ ගෙවීම් සඳහා සේවා සම්බන්ධතාව අවශ්‍යයි.")}</small>
            </label>}
            {draft.cardTerminalId === "__new" && <>
              <label>{t("Card terminal code", "කාඩ් පර්යන්ත අංකය")}<input maxLength={80} value={draft.cardTerminalCode} onChange={event => edit({ cardTerminalCode: event.target.value })} /></label>
              <label>{t("Receiving account", "ගෙවීම් ගිණුම")}<PosDropdown value={draft.cardAccountId} onChange={event => edit({ cardAccountId: event.target.value })}>
                <option value="">{t("Select account", "ගිණුම තෝරන්න")}</option>
                {cardAccounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
              </PosDropdown></label>
            </>}
          </>}
          {draft.role === "CASHIER" && cardOptions.allowed && <>
            <label className="st-branch-full">{t("Mobile payment receiving account", "ජංගම ගෙවීම් ගිණුම")}
              <PosDropdown value={draft.mobileAccountId} disabled={self || !draft.terminalId} onChange={event => edit({ mobileAccountId: event.target.value, mobileQrImage: "" })}>
                <option value="">{t("Not assigned", "අනුයුක්ත කර නැත")}</option>
                {draft.mobileAccountId && !mobileAccounts.some(account => account.id === draft.mobileAccountId) && <option value={draft.mobileAccountId} disabled>{t("Unavailable bank account", "බැංකු ගිණුම ලබාගත නොහැක")}</option>}
                {mobileAccounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
              </PosDropdown>
            </label>
            {draft.mobileAccountId && <div className="st-branch-full">
              <label>{t("Merchant QR (optional)", "වෙළඳසැලේ QR කේතය (අවශ්‍ය නම්)")}
                <input type="file" accept="image/png" disabled={self} onChange={event => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  if (!file) return;
                  if (file.type !== "image/png" || file.size > 32768) { input.value = ""; setLoadError(t("Use a PNG up to 32 KB.", "32 KB දක්වා PNG ගොනුවක් භාවිත කරන්න.")); return; }
                  // An asynchronous file read must never update a different employee or account.
                  const originalDraft = draft;
                  const reader = new FileReader();
                  reader.onload = () => { const value = reader.result; if (typeof value === "string") setDraft(previous => previous === originalDraft ? { ...previous, mobileQrImage: value } : previous); };
                  reader.onerror = () => setLoadError(t("Could not read the QR image.", "QR රූපය කියවිය නොහැක."));
                  reader.readAsDataURL(file);
                }} />
              </label>
              <small>{t("Use the bank-issued merchant QR that settles to this assigned account. Verify it before saving. Square PNG, up to 32 KB.", "මෙම ගිණුමට මුදල් ලැබෙන බැංකුවෙන් නිකුත් කළ QR කේතය භාවිත කරන්න. සුරැකීමට පෙර පරීක්ෂා කරන්න.")}</small>
              {draft.mobileQrImage && <div style={{display:"flex",alignItems:"center",gap:12,marginTop:8}}><img src={draft.mobileQrImage} alt={t("Configured merchant QR", "QR කේතය")} style={{width:84,height:84,objectFit:"contain"}} /><button type="button" disabled={self} onClick={() => edit({ mobileQrImage: "" })}>{t("Remove QR", "QR ඉවත් කරන්න")}</button></div>}
            </div>}
          </>}
      </div>
    </section>
    <section className="st-profile-card st-employee-access-card">
      <h3><ShieldOutlined aria-hidden="true"/>{t("System Access","පද්ධති ප්‍රවේශය")}</h3>
      <div className="st-profile-fields st-branch-form">
          <label>{t("Username", "පරිශීලක නාමය")}<input autoComplete="off" value={draft.username} maxLength={100} onChange={e => edit({ username: e.target.value })} /></label>
          <label>{selected ? t("New password", "නව මුරපදය") : t("Password", "මුරපදය")}
            <input type="password" autoComplete="new-password" value={draft.password} maxLength={72} onChange={e => edit({ password: e.target.value })} />
            <small>{selected ? t("Leave blank to keep the current password.", "වත්මන් මුරපදය තබා ගැනීමට හිස්ව තබන්න.") : t("At least 12 characters.", "අවම වශයෙන් අක්ෂර 12ක්.")}</small></label>
      </div>
    </section></>}
    </div>
  </section>;
}
