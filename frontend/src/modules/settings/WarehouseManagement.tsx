import ManagementDirectory, { ManagementEdit } from "./ManagementDirectory";
import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Add, ArrowBack, CheckCircleOutlined, Storefront, WarehouseOutlined, PersonOutlineOutlined, Close } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { requestMessage, retailRequest } from "../../retailApi";
import type { SettingsEditor } from "./settingsEditor";

type WarehouseProfile = { storageType: string; caretaker: string; address: string; phone: string };
type Warehouse = { id: string; name: string; code: string } & Partial<WarehouseProfile>;
type WarehouseBranch = { id: string; name: string; code: string; warehouse: Warehouse | null; warehouses: Warehouse[] };
type WarehouseDraft = { id?: string; branchId: string; name: string; code: string } & WarehouseProfile;
type Caretaker = { active: boolean; user: { username: string; fullName: string; active: boolean }; roleAssignment_membershipId_list: { branchId: string | null }[] };
const emptyProfile: WarehouseProfile = { storageType: "GENERAL", caretaker: "", address: "", phone: "" };

export default function WarehouseManagement({ editorRef, onDirtyChange, refreshVersion, token, language }: {
  editorRef: Ref<SettingsEditor>; onDirtyChange: (dirty: boolean) => void; refreshVersion: number;
  token: string; language: "EN" | "SI";
}) {
  const t = (english: string, sinhala: string) => language === "SI" ? sinhala : english;
  const [editing, setEditing] = useState(false);
  const [branches, setBranches] = useState<WarehouseBranch[]>();
  const [draft, setDraft] = useState<WarehouseDraft>();
  const [savedDraft, setSavedDraft] = useState<WarehouseDraft>();
  const [pendingDefaults, setPendingDefaults] = useState<Record<string, string>>({});
  const [caretakers, setCaretakers] = useState<Caretaker[]>();
  // Frontend-only allocation draft; the existing API still accepts one branch and one caretaker.
  const [extraBranchIds, setExtraBranchIds] = useState<string[]>([]);
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [employeeChoice, setEmployeeChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void retailRequest<WarehouseBranch[]>("/branches", token).then(data => {
      if (active) setBranches(data);
    }).catch(failure => { if (active) setError(requestMessage(failure)); });
    return () => { active = false; };
  }, [token, attempt, refreshVersion]);

  useEffect(() => {
    let active = true;
    void retailRequest<Caretaker[]>("/employees", token).then(data => {
      if (active) setCaretakers(data);
    }).catch(() => { if (active) setCaretakers(undefined); });
    return () => { active = false; };
  }, [token]);

  const rows = (branches ?? []).flatMap(branch => branch.warehouses.map(warehouse => ({ branch, warehouse })));
  useEffect(() => {
    if (!branches || draft || editing) return;
    const branch = branches.find(item => item.warehouses.length > 0);
    const warehouse = branch?.warehouses[0];
    if (branch && warehouse) {
      const next = { ...emptyProfile, ...warehouse, branchId: branch.id };
      setDraft(next);
      setSavedDraft(next);
    }
  }, [branches, draft, editing]);
  const creating = Boolean(draft && !draft.id);
  useEffect(() => {
    setExtraBranchIds([]);
    setEmployeeIds([]);
    setEmployeeChoice("");
  }, [draft?.id, editing]);
  const selectedBranchIds = [...new Set([...(draft?.branchId ? [draft.branchId] : []), ...extraBranchIds])];
  const total = branches?.reduce((sum, branch) => sum + branch.warehouses.length, 0) ?? 0;
  const allocatedBranch = branches?.find(branch => branch.id === draft?.branchId);
  const isDefault = Boolean(draft?.id && (pendingDefaults[draft.branchId] ?? allocatedBranch?.warehouse?.id) === draft.id);
  const warehouseChanged = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(savedDraft));
  const dirty = warehouseChanged || Object.keys(pendingDefaults).length > 0;
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

  useImperativeHandle(editorRef, () => ({
    validate() {
      if (warehouseChanged && draft && (!draft.branchId || !draft.name.trim() || !/^[A-Za-z0-9_-]{1,40}$/.test(draft.code.trim()))) {
        throw new Error(t("Warehouse Management: choose a branch and enter a name and valid code.", "ගබඩාව සඳහා ශාඛාවක් තෝරා නම සහ වලංගු කේතයක් ඇතුළත් කරන්න."));
      }
    },
    async save() {
      if (!dirty) return;
      setBusy(true);
      setError("");
      try {
        if (warehouseChanged && draft) {
          const { id, branchId, name, code, storageType, caretaker, address, phone } = draft;
          const warehouse = await retailRequest<Warehouse>(id ? `/warehouses/${id}` : "/warehouses", token,
            { ...(id ? {} : { branchId }), name: name.trim(), code: code.trim(), storageType, caretaker,
              address: address.trim(), phone: phone.trim() }, undefined, id ? "PATCH" : "POST");
          const saved = { ...draft, ...warehouse, branchId };
          setDraft(saved);
          setSavedDraft(saved);
          setEditing(false);
        }
        for (const [branchId, warehouseId] of Object.entries(pendingDefaults)) {
          await retailRequest(`/warehouses/${warehouseId}/default`, token, undefined, undefined, "POST");
          setPendingDefaults(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => id !== branchId)));
        }
      } finally { setBusy(false); }
    },
  }));
  const branchCaretakers = caretakers?.filter(person => person.active && person.user.active &&
    person.roleAssignment_membershipId_list.some(role => role.branchId === null || role.branchId === draft?.branchId)) ?? [];

  const eligibleEmployees = caretakers?.filter(person => person.active && person.user.active &&
    person.roleAssignment_membershipId_list.some(role => role.branchId === null || selectedBranchIds.includes(role.branchId))) ?? [];

  return <section className="st-panel st-branches st-branch-management st-branch-reference st-warehouse-management">
    <header className="st-branch-heading">
      <div className="st-profile-heading"><WarehouseOutlined aria-hidden="true" /><div>
        <h2>{creating ? t("Add Warehouse", "ගබඩාව එක් කරන්න") : editing ? t("Edit Warehouse", "ගබඩාව සංස්කරණය කරන්න") : t("Warehouse Management", "ගබඩා කළමනාකරණය")}</h2>
        <p>{t("Manage warehouses and branch allocations", "ගබඩා සහ ශාඛා වෙන් කිරීම් කළමනාකරණය කරන්න")}</p>
      </div></div>
      {editing ? <button type="button" className="st-reset st-branch-back" disabled={busy} onClick={() => {
        if (creating) { setDraft(undefined); setSavedDraft(undefined); }
        setEditing(false);
      }}><ArrowBack aria-hidden="true" />{t("Back", "ආපසු")}</button> : <button className="st-save" type="button" disabled={busy || warehouseChanged || !branches?.length} onClick={() => {
        setError("");
        setSavedDraft(undefined);
        setEditing(true);
        setDraft({ ...emptyProfile, branchId: branches?.length === 1 ? branches[0].id : "", name: "", code: "" });
      }}><Add aria-hidden="true" />{t("Add Warehouse", "ගබඩාව එක් කරන්න")}</button>}
    </header>
    {error && <div className="st-warehouse-error"><p className="st-branch-error" role="alert">{error}</p>
      {!branches && <button type="button" className="st-reset" onClick={() => { setError(""); setAttempt(value => value + 1); }}>{t("Retry", "නැවත උත්සාහ කරන්න")}</button>}
    </div>}
    {!branches && !error && <p role="status">{t("Loading warehouses…", "ගබඩා පූරණය වෙමින්…")}</p>}
    {branches && !creating && !editing && <>
      <div className="st-branch-overview st-branch-summary">
        <div><WarehouseOutlined aria-hidden="true" /><span>{t("Total warehouses", "මුළු ගබඩා")}</span><strong>{total}</strong></div>
        <div><CheckCircleOutlined aria-hidden="true" /><span>{t("Active warehouses", "සක්‍රිය ගබඩා")}</span><strong>{total}</strong></div>
        <div><Storefront aria-hidden="true" /><span>{t("Shared warehouses", "හවුල් ගබඩා")}</span><strong>0</strong></div>
      </div>
    </>}
    <div className={editing || creating ? "st-management-editor st-warehouse-editor" : "st-management-split"}>
    {!editing && !creating && <section className="st-profile-card">
      <h3><WarehouseOutlined aria-hidden="true" />{t("Warehouse Details","ගබඩා විස්තර")}{draft && <ManagementEdit language={language} onClick={() => setEditing(true)} />}</h3>
      {draft ? <>
        <div className="st-branch-identity"><WarehouseOutlined aria-hidden="true" /><div><strong>{draft.name}</strong><small>{draft.code}</small><small className="ready">● {t("Active", "සක්‍රිය")}</small></div></div>
        <dl className="st-branch-facts st-record-facts">{[
          [t("Branch allocation", "ශාඛා වෙන් කිරීම"), allocatedBranch?.name],
          [t("Warehouse type", "ගබඩා වර්ගය"), draft.storageType === "GENERAL" ? t("General storage", "සාමාන්‍ය ගබඩා") : draft.storageType === "COLD" ? t("Cold storage", "ශීත ගබඩා") : t("Other", "වෙනත්")],
          [t("Warehouse caretaker", "ගබඩා භාරකරු"), branchCaretakers.find(person => person.user.username === draft.caretaker)?.user.fullName || draft.caretaker],
          [t("Contact number", "දුරකථන අංකය"), draft.phone],
          [t("Warehouse address", "ගබඩා ලිපිනය"), draft.address],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
      </> : <><div className="st-branch-identity"><WarehouseOutlined aria-hidden="true"/><div><strong>{t("No warehouse selected", "ගබඩාවක් තෝරා නැත")}</strong><small>—</small><small>—</small></div></div><dl className="st-branch-facts st-record-facts">{[t("Branch allocation","ශාඛා වෙන් කිරීම"),t("Warehouse type","ගබඩා වර්ගය"),t("Warehouse caretaker","ගබඩා භාරකරු"),t("Contact number","දුරකථන අංකය"),t("Warehouse address","ගබඩා ලිපිනය")].map(label=><div key={label}><dt>{label}</dt><dd>—</dd></div>)}</dl></>}
    </section>}
    {!editing && !creating && <ManagementDirectory language={language} title={t("Registered warehouses","ලියාපදිංචි ගබඩා")} selected={draft?.id} disabled={busy || warehouseChanged} onSelect={id=>{const row=rows.find(x=>x.warehouse.id===id);if(row){const next={...emptyProfile,...row.warehouse,branchId:row.branch.id};setDraft(next);setSavedDraft(next);setError("")}}} rows={rows.map(({branch,warehouse})=>({id:warehouse.id,name:warehouse.name,code:warehouse.code,detail:branch.name,active:true,status:t("Active","සක්‍රිය")}))}/>}
    {draft && (editing || creating) && <><section className="st-profile-card st-warehouse-information">
      <h3><WarehouseOutlined aria-hidden="true" />{t("Warehouse Information", "ගබඩා තොරතුරු")}
        {draft.id && <span className="st-branch-heading-status ready"><CheckCircleOutlined aria-hidden="true" />{t("Active warehouse", "සක්‍රිය ගබඩාව")}</span>}
      </h3>
      <form className="st-profile-fields st-branch-form" onSubmit={event => event.preventDefault()}>
        <label>{t("Warehouse name", "ගබඩාවේ නම")}<input required maxLength={150} disabled={busy}
          value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
        <label>{t("Warehouse code", "ගබඩා කේතය")}<input required maxLength={40} pattern="[A-Za-z0-9_\x2D]{1,40}" disabled={busy}
          value={draft.code} onChange={event => setDraft({ ...draft, code: event.target.value })} /></label>
        <label>{t("Warehouse type", "ගබඩා වර්ගය")}
          <PosDropdown compactMenu aria-label={t("Warehouse type", "ගබඩා වර්ගය")} value={draft.storageType} disabled={busy}
            onChange={event => setDraft({ ...draft, storageType: event.target.value })}>
            <option value="GENERAL">{t("General storage", "සාමාන්‍ය ගබඩා")}</option>
            <option value="COLD">{t("Cold storage", "ශීත ගබඩා")}</option>
            <option value="OTHER">{t("Other", "වෙනත්")}</option>
          </PosDropdown>
        </label>
        <label>{t("Primary caretaker", "ප්‍රධාන ගබඩා භාරකරු")}
          <PosDropdown compactMenu aria-label={t("Primary caretaker", "ප්‍රධාන ගබඩා භාරකරු")} value={draft.caretaker} disabled={busy || !caretakers || !draft.branchId}
            onChange={event => setDraft({ ...draft, caretaker: event.target.value })}>
            <option value="">{t("Unassigned", "වෙන් කර නැත")}</option>
            {draft.caretaker && !branchCaretakers.some(person => person.user.username === draft.caretaker) &&
              <option value={draft.caretaker} disabled>{draft.caretaker}</option>}
            {branchCaretakers.map(({ user }) => <option value={user.username} key={user.username}>{user.fullName || user.username}</option>)}
          </PosDropdown>
        </label>
        <label className="st-branch-full">{t("Warehouse address", "ගබඩා ලිපිනය")}<textarea disabled={busy} maxLength={500}
          placeholder={t("Enter warehouse address", "ගබඩා ලිපිනය ඇතුළත් කරන්න")} value={draft.address}
          onChange={event => setDraft({ ...draft, address: event.target.value })} /></label>
        <label>{t("Contact number", "දුරකථන අංකය")}<input type="tel" disabled={busy} maxLength={50}
          placeholder={t("Contact number", "දුරකථන අංකය")} value={draft.phone}
          onChange={event => setDraft({ ...draft, phone: event.target.value })} /></label>
      </form>
    </section>
    <section className="st-profile-card st-warehouse-branch-card">
      <h3><Storefront aria-hidden="true" />{t("Branch Allocation", "ශාඛා වෙන් කිරීම")}</h3>
      <div className="st-profile-fields">
        <div className="st-warehouse-allocation-heading"><small>{selectedBranchIds.length} {t("selected", "තෝරා ඇත")}</small></div>
        <small>{t("Select branches authorized to use this warehouse.", "මෙම ගබඩාව භාවිත කිරීමට අවසර ඇති ශාඛා තෝරන්න.")}</small>
        <div className="st-warehouse-allocation-list">
          {branches?.map(branch => {
            const primary = draft.branchId === branch.id;
            const checked = selectedBranchIds.includes(branch.id);
            return <label key={branch.id} className="st-warehouse-allocation-row">
              <input type="checkbox" checked={checked} disabled={busy || Boolean(draft.id && primary)} onChange={event => {
                if (event.target.checked) {
                  if (!draft.branchId) setDraft({...draft, branchId: branch.id});
                  else setExtraBranchIds(previous => [...previous, branch.id]);
                } else if (primary) {
                  const next = extraBranchIds[0] || "";
                  setDraft({...draft, branchId: next, caretaker: ""});
                  setExtraBranchIds(previous => previous.filter(id => id !== next));
                  setEmployeeIds([]); setEmployeeChoice("");
                } else {
                  setExtraBranchIds(previous => previous.filter(id => id !== branch.id));
                  setEmployeeIds([]); setEmployeeChoice("");
                }
              }} />
              <span>{branch.name}<small>{branch.code}</small></span>
              {primary && <small>{t("Primary", "ප්‍රධාන")}</small>}
            </label>;
          })}
          {!branches?.length && <p className="st-warehouse-allocation-empty">{t("No branches available.", "ශාඛා නොමැත.")}</p>}
        </div>
        <small>{t("Additional branch allocations are a frontend preview; only the primary branch is saved currently.", "අමතර ශාඛා වෙන් කිරීම් පෙරදසුනක් පමණි; දැනට ප්‍රධාන ශාඛාව පමණක් සුරැකේ.")}</small>
        <div className="st-branch-buttons">
          {draft.id && (isDefault ? <span className="st-warehouse-default">{t("Billing default", "පෙරනිමි බිල්පත් ගබඩාව")}</span> :
            <button type="button" className="st-reset" disabled={busy} onClick={() => {
              const { id, branchId } = draft;
              if (id) setPendingDefaults(previous => ({ ...previous, [branchId]: id }));
            }}>{t("Set as billing default", "පෙරනිමි බිල්පත් ගබඩාව කරන්න")}</button>)}

        </div>
      </div>
    </section>
    <section className="st-profile-card st-warehouse-employee-card">
      <h3><PersonOutlineOutlined aria-hidden="true" />{t("Employee Allocation", "සේවක වෙන් කිරීම")}</h3>
      <div className="st-profile-fields">
        <div className="st-warehouse-employee-list">
          {employeeIds.length ? employeeIds.map(username => {
            const person = eligibleEmployees.find(item => item.user.username === username);
            return <div className="st-warehouse-allocation-row" key={username}><PersonOutlineOutlined aria-hidden="true" /><span>{person?.user.fullName || username}</span><button type="button" className="st-reset" disabled={busy} aria-label={t("Remove employee", "සේවකයා ඉවත් කරන්න")} onClick={() => setEmployeeIds(previous => previous.filter(id => id !== username))}><Close fontSize="small" /></button></div>;
          }) : <p className="st-warehouse-allocation-empty">{t("No employees allocated.", "සේවකයන් වෙන් කර නැත.")}</p>}
        </div>
        <div className="st-warehouse-employee-add">
          <PosDropdown compactMenu aria-label={t("Select employee", "සේවකයෙකු තෝරන්න")} value={employeeChoice} disabled={busy || !caretakers || !selectedBranchIds.length} onChange={event => setEmployeeChoice(event.target.value)}>
            <option value="">{t("Select employee", "සේවකයෙකු තෝරන්න")}</option>
            {eligibleEmployees.filter(person => !employeeIds.includes(person.user.username)).map(({user}) => <option key={user.username} value={user.username}>{user.fullName || user.username}</option>)}
          </PosDropdown>
          <button type="button" className="st-reset" disabled={busy || !employeeChoice || employeeIds.includes(employeeChoice) || !eligibleEmployees.some(person => person.user.username === employeeChoice)} onClick={() => {setEmployeeIds(previous => [...previous, employeeChoice]); setEmployeeChoice("");}}><Add fontSize="small" />{t("Add", "එක් කරන්න")}</button>
        </div>

        <small>{t("Employee allocations are a frontend preview; not saved to the server yet.", "සේවක වෙන් කිරීම් පෙරදසුනක් පමණි; තවම සේවාදායකයට සුරැකෙන්නේ නැත.")}</small>
      </div>
    </section></>}
    </div>
  </section>;
}
