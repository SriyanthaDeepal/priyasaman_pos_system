import { useState } from "react";
import { ShieldOutlined, LockOutlined, TimerOutlined, FactCheckOutlined, DevicesOutlined, HistoryOutlined, KeyOutlined, PeopleOutlined } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";

const roles = ["Owner","Administrator","Branch Manager","Cashier","Inventory Officer","Warehouse Caretaker","Accountant","Sales Assistant"];
const modules = ["Dashboard","POS Billing","Sales Management","Returns & Exchanges","Products","Purchases","Stock Transfers","Suppliers","Customers","Cash Register","Expenses","Financial Statement","Business Profile","Branch Management","Warehouse Management","Employees & Users","Security Settings"];
const actions = ["View","Add","Edit","Remove","Export"];
const approvalRules = ["Cancel completed sale","Process customer refund","Override selling price","Apply excessive discount","Sell below purchase cost","Perform stock adjustment","Withdraw business cash","Open cash drawer without sale","Modify closed financial period","Reverse a financial transaction"];
const areas = [
  ["Roles & Permissions","භූමිකා සහ අවසර",ShieldOutlined],
  ["Password & Authentication","මුරපද සහ සත්‍යාපනය",LockOutlined],
  ["Session Management","සැසි කළමනාකරණය",TimerOutlined],
  ["Approval Rules","අනුමැති නීති",FactCheckOutlined],
  ["Trusted Devices","විශ්වාසදායක උපාංග",DevicesOutlined],
  ["Security & Audit Logs","ආරක්ෂක සහ විගණන සටහන්",HistoryOutlined],
] as const;

export default function SecuritySettings({language}:{language:"EN"|"SI"}) {
  const t=(en:string,si:string)=>language==="SI"?si:en;
  const [area,setArea]=useState(0);
  const [role,setRole]=useState("Cashier");
  const [permissions,setPermissions]=useState<Record<string,boolean[]>>({});
  const [length,setLength]=useState("15");
  const [lock,setLock]=useState("5");
  const [session,setSession]=useState("12");
  const [attempts,setAttempts]=useState("5");
  const [discount,setDiscount]=useState("5");
  const [checks,setChecks]=useState<Record<string,boolean>>({});
  const toggle=(key:string,initial=true)=> <input type="checkbox" checked={checks[key]??initial} onChange={e=>setChecks(p=>({...p,[key]:e.target.checked}))}/>;
  const check=(key:string,label:string,initial=true)=> <label className="st-security-check" key={key}>{toggle(key,initial)}<span>{label}</span></label>;
  const select=(label:string,value:string,change:(v:string)=>void,options:string[],suffix:string)=> <label className="st-security-field">{label}<PosDropdown compactMenu value={value} onChange={e=>change(e.target.value)} aria-label={label}>{options.map(v=><option key={v} value={v}>{v} {suffix}</option>)}</PosDropdown></label>;
  const defaultRow=(m:string)=>actions.map((_,i)=>role==="Owner" || (i===0 && ["Dashboard","POS Billing","Customers"].includes(m) && role==="Cashier") || (i===1 && m==="POS Billing" && role==="Cashier"));
  const row=(m:string)=>permissions[role+":"+m]??defaultRow(m);
  const approvalLabels = ["සම්පූර්ණ කළ විකිණීම අවලංගු කිරීම","පාරිභෝගික මුදල් ආපසු ගෙවීම","විකුණුම් මිල වෙනස් කිරීම","අධික වට්ටම් ලබා දීම","ගැනුම් මිලට වඩා අඩුවෙන් විකිණීම","තොග ගැළපීම් සිදු කිරීම","ව්‍යාපාරික මුදල් ආපසු ගැනීම","විකිණීමකින් තොරව මුදල් ලාච්චුව විවෘත කිරීම","වසා ඇති මූල්‍ය කාලසීමාව වෙනස් කිරීම","මූල්‍ය ගනුදෙනුවක් ආපසු හැරවීම"];
  const ActiveIcon=areas[area][2];
  return <section className="st-panel st-security">
    <section className="st-profile-card st-security-detail">
      <div className="st-security-category">
        <ActiveIcon aria-hidden="true"/>
        <PosDropdown compactMenu aria-label={t("Security category","ආරක්ෂක අංශය")} value={String(area)} onChange={e=>setArea(Number(e.target.value))}>
          {areas.map(([en,si],i)=><option key={en} value={String(i)}>{t(en,si)}</option>)}
        </PosDropdown>
      </div>
      <div key={area} className="st-profile-fields st-security-fields">
    {area===0&&<><label className="st-security-field">{t("Employee role","සේවක භූමිකාව")}<PosDropdown compactMenu aria-label={t("Employee role","සේවක භූමිකාව")} value={role} onChange={e=>setRole(e.target.value)}>{roles.map(r=><option key={r} value={r}>{r}</option>)}</PosDropdown></label><div className="st-security-table"><table data-pos-columns="" data-pos-center="2 3 4 5 6 7 8 9 10 11 12 13 14 15"><thead><tr><th>{t("Interface","අතුරුමුහුණත")}</th>{actions.map(a=><th key={a}>{a}</th>)}</tr></thead><tbody>{modules.map(m=><tr key={m}><th>{m}</th>{row(m).map((v,i)=><td key={i}><input aria-label={m+" "+actions[i]} type="checkbox" checked={v} disabled={role==="Owner"||m==="Security Settings"||(i>0&&!row(m)[0])} onChange={e=>{const next=row(m).map((x,j)=>i===0&&!e.target.checked?false:i===j?e.target.checked:x);setPermissions(p=>({...p,[role+":"+m]:next}));}}/></td>)}</tr>)}</tbody></table></div><button type="button" className="st-reset st-security-reset-role" disabled={role==="Owner"} onClick={()=>setPermissions(p=>Object.fromEntries(Object.entries(p).filter(([k])=>!k.startsWith(role+":"))))}>{t("Reset role permissions","භූමිකා අවසර යළි සකසන්න")}</button></>}
    {area===1&&<div className="st-security-policy-grid st-password-layout">
      <section className="st-security-policy-group">
        <h4><LockOutlined aria-hidden="true"/>{t("Password Policy","මුරපද ප්‍රතිපත්තිය")}</h4>
        {select(t("Minimum password length","අවම මුරපද දිග"),length,setLength,["15","16","20","24"],t("characters","අක්ෂර"))}
        {check("first",t("Require change at first login","පළමු පිවිසුමේදී මුරපදය වෙනස් කරන්න"))}
        {check("reset",t("Require change after administrator reset","නැවත සැකසීමෙන් පසු මුරපදය වෙනස් කරන්න"))}
        {check("compromise",t("Require change after suspected compromise","අනාරක්ෂිත මුරපද වෙනස් කරන්න"))}
        {check("common",t("Block common and compromised passwords","අනාරක්ෂිත මුරපද අවහිර කරන්න"))}
        {check("mfa",t("Require MFA for owners and administrators","හිමිකරු සහ පරිපාලක සඳහා MFA"))}
      </section>
      <div className="st-password-column">
        <section className="st-security-policy-group st-password-account">
          <h4><KeyOutlined aria-hidden="true"/>{t("My Account","මගේ ගිණුම")}</h4>
          <button type="button" disabled className="st-reset st-password-action">{t("Change my password","මගේ මුරපදය වෙනස් කරන්න")}</button>
        </section>
        <section className="st-security-policy-group st-password-employees">
          <h4><PeopleOutlined aria-hidden="true"/>{t("Employee Password Management","සේවක මුරපද කළමනාකරණය")}</h4>
          <label className="st-security-field">{t("Employee","සේවකයා")}
            <PosDropdown compactMenu disabled value="" onChange={() => {}} aria-label={t("Employee","සේවකයා")}><option value="">{t("Select employee","සේවකයා තෝරන්න")}</option></PosDropdown>
          </label>
          <button type="button" disabled className="st-reset st-password-action">{t("Reset employee password","සේවක මුරපදය යළි සකසන්න")}</button>
          <button type="button" disabled className="st-reset st-password-action">{t("Require password change","මුරපදය වෙනස් කිරීම අනිවාර්ය කරන්න")}</button>
        </section>
      </div>
    </div>}
    {area===2&&<div className="st-security-policy-grid">
      <section className="st-security-policy-group">
        <h4><TimerOutlined aria-hidden="true"/>{t("Session Limits","සැසි සීමා")}</h4>
        {select(t("Automatic screen lock","ස්වයංක්‍රීය තිර අගුල"),lock,setLock,["1","3","5","10","15"],t("minutes","මිනිත්තු"))}
        {select(t("Maximum session duration","උපරිම සැසි කාලය"),session,setSession,["4","8","12","24"],t("hours","පැය"))}
        {select(t("Failed login threshold","අසාර්ථක පිවිසුම් සීමාව"),attempts,setAttempts,["3","5","10"],t("attempts","උත්සාහ"))}
      </section>
      <section className="st-security-policy-group">
        <h4><ShieldOutlined aria-hidden="true"/>{t("Session Protection","සැසි ආරක්ෂාව")}</h4>
        {check("switch",t("Lock terminal when switching employees","සේවකයන් මාරු කිරීමේදී පර්යන්තය අගුළු දමන්න"))}
        {check("revoke",t("Revoke sessions on deactivation","ගිණුම අක්‍රිය කිරීමේදී සැසි අවලංගු කරන්න"))}
        {check("reauth",t("Re-authenticate for sensitive operations","සංවේදී ක්‍රියා සඳහා නැවත සත්‍යාපනය කරන්න"))}
      </section>
    </div>}
    {area===3&&<><div className="st-security-policy-grid">
      <section className="st-security-policy-group">
        <h4><FactCheckOutlined aria-hidden="true"/>{t("Sales & Transactions","විකුණුම් සහ ගනුදෙනු")}</h4>
        {approvalRules.slice(0,5).map((r,i)=>check(r,t(r,approvalLabels[i])))}
      </section>
      <section className="st-security-policy-group">
        <h4><ShieldOutlined aria-hidden="true"/>{t("Inventory & Financial Controls","තොග සහ මූල්‍ය පාලනය")}</h4>
        {approvalRules.slice(5).map((r,i)=>check(r,t(r,approvalLabels[i+5])))}
      </section>
    </div>
    <section className="st-security-policy-group st-security-discount">
      <h4>{t("Discount Threshold","වට්ටම් සීමාව")}</h4>
      <label className="st-security-discount-row"><span>{t("Maximum discount without approval","අනුමැතිය නැති උපරිම වට්ටම")}<small>{t("Discounts above this limit require authorization.","මෙම සීමාව ඉක්මවන වට්ටම් සඳහා අනුමැතිය අවශ්‍යයි.")}</small></span><span className="st-security-percent"><input type="number" min="0" max="100" value={discount} onChange={e=>setDiscount(e.target.value)} aria-label={t("Maximum discount without approval (%)","අනුමැතිය නැති උපරිම වට්ටම (%)")}/> %</span></label>
    </section></>}
    {area===4&&<><p>{t("Device information unavailable.","උපාංග තොරතුරු ලබා ගත නොහැක.")}</p><button className="st-reset" disabled type="button">{t("Register device","උපාංගය ලියාපදිංචි කරන්න")}</button></>}
    {area===5&&<><div className="st-security-table"><table data-pos-columns=""><thead><tr>{["Date & time","User","Activity","Result"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody><tr><td colSpan={4}>{t("Audit information unavailable.","විගණන තොරතුරු ලබා ගත නොහැක.")}</td></tr></tbody></table></div></>}
    </div></section>
  </section>;
}
