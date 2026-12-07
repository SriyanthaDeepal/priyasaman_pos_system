import { useState } from "react";
import { ShieldOutlined, LockOutlined, TimerOutlined, FactCheckOutlined, DevicesOutlined, HistoryOutlined, ArrowBack, ChevronRight } from "@mui/icons-material";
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
  const [area,setArea]=useState<number|null>(null);
  const [role,setRole]=useState("Cashier");
  const [permissions,setPermissions]=useState<Record<string,boolean[]>>({});
  const [length,setLength]=useState("15");
  const [lock,setLock]=useState("5");
  const [session,setSession]=useState("12");
  const [attempts,setAttempts]=useState("5");
  const [discount,setDiscount]=useState("5");
  const [checks,setChecks]=useState<Record<string,boolean>>({});
  const [delegate,setDelegate]=useState(false);
  const toggle=(key:string,initial=true)=> <input type="checkbox" checked={checks[key]??initial} onChange={e=>setChecks(p=>({...p,[key]:e.target.checked}))}/>;
  const check=(key:string,label:string,initial=true)=> <label className="st-security-check" key={key}>{toggle(key,initial)}<span>{label}</span></label>;
  const select=(label:string,value:string,change:(v:string)=>void,options:string[],suffix:string)=> <label className="st-security-field">{label}<PosDropdown compactMenu value={value} onChange={e=>change(e.target.value)} aria-label={label}>{options.map(v=><option key={v} value={v}>{v} {suffix}</option>)}</PosDropdown></label>;
  const defaultRow=(m:string)=>actions.map((_,i)=>role==="Owner" || (i===0 && ["Dashboard","POS Billing","Customers"].includes(m) && role==="Cashier") || (i===1 && m==="POS Billing" && role==="Cashier"));
  const row=(m:string)=>permissions[role+":"+m]??defaultRow(m);
  const required=(key:string)=>(checks[key]??true)?t("Required","අනිවාර්යයි"):t("Not required","අනිවාර්ය නොවේ");
  const summaries = [
    [[t("System roles","පද්ධති භූමිකා"),String(roles.length)],[t("Security administrator","ආරක්ෂක පරිපාලක"),t("Owner","හිමිකරු")],[t("Manager delegation","කළමනාකරුට බලය පැවරීම"),delegate?t("Enabled","සක්‍රිය"):t("Disabled","අක්‍රිය")]],
    [[t("Minimum password length","අවම මුරපද දිග"),length+" "+t("characters","අක්ෂර")],[t("First login password change","පළමු පිවිසුමේ මුරපද වෙනස"),required("first")],[t("Administrator MFA","පරිපාලක MFA"),required("mfa")]],
    [[t("Automatic screen lock","ස්වයංක්‍රීය තිර අගුල"),lock+" "+t("minutes","මිනිත්තු")],[t("Maximum session duration","උපරිම සැසි කාලය"),session+" "+t("hours","පැය")],[t("Failed login threshold","අසාර්ථක පිවිසුම් සීමාව"),attempts+" "+t("attempts","උත්සාහ")]],
    [[t("Operations requiring approval","අනුමැතිය අවශ්‍ය ක්‍රියා"),String(approvalRules.filter(rule=>checks[rule]??true).length)],[t("Discount approval threshold","වට්ටම් අනුමැති සීමාව"),discount===""?"—":discount+"%"],[t("Refund authorization","මුදල් ආපසු ගෙවීමේ අනුමැතිය"),required("Process customer refund")]],
    [[t("Registered devices","ලියාපදිංචි උපාංග"),"—"],[t("Trusted terminals","විශ්වාසදායක පර්යන්ත"),"—"],[t("Device authorization","උපාංග අවසර"),t("Not connected","සම්බන්ධ කර නැත")]],
    [[t("Successful logins today","අද සාර්ථක පිවිසුම්"),"—"],[t("Failed login attempts","අසාර්ථක පිවිසුම්"),"—"],[t("Security events","ආරක්ෂක සිදුවීම්"),"—"]],
  ];
  const cardActions=[t("Manage permissions","අවසර කළමනාකරණය"),t("Configure","සකසන්න"),t("Configure","සකසන්න"),t("Configure","සකසන්න"),t("Manage devices","උපාංග කළමනාකරණය"),t("View audit logs","විගණන සටහන් බලන්න")];
  const selectedArea=area===null?null:areas[area];
  return <section className="st-panel st-security">
    {area!==null && <header className="st-branch-heading"><div className="st-profile-heading"><ShieldOutlined/><div><h2>{selectedArea?t(selectedArea[0],selectedArea[1]):t("Security & Access Control","ආරක්ෂාව සහ ප්‍රවේශ පාලනය")}</h2><p>{t("Manage permissions, authentication and security policies.","අවසර, සත්‍යාපනය සහ ආරක්ෂක ප්‍රතිපත්ති කළමනාකරණය කරන්න.")} <small className="st-security-draft-status">{t("· Draft policies","· කෙටුම්පත් ප්‍රතිපත්ති")}</small></p></div></div>{area!==null&&<button type="button" className="st-reset st-branch-back" onClick={()=>setArea(null)}><ArrowBack/>{t("Back","ආපසු")}</button>}</header>}
    {area===null?<div className="st-security-grid" aria-label={t("Draft security policies — not active or saved","කෙටුම්පත් ආරක්ෂක ප්‍රතිපත්ති")} >{areas.map(([en,si,Icon],i)=><section className="st-profile-card" key={en}><h3><Icon/>{t(en,si)}</h3><div className="st-profile-fields"><dl className="st-security-summary" title={t("Draft values — not active or saved","කෙටුම්පත් අගයන්")}>{summaries[i].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><button type="button" className="st-reset st-security-card-action" onClick={()=>setArea(i)}><span>{cardActions[i]}</span><ChevronRight aria-hidden="true"/></button></div></section>)}</div>:<section className="st-profile-card st-security-detail"><h3>{selectedArea&&t(selectedArea[0],selectedArea[1])}</h3><div className="st-profile-fields st-security-fields">
    <small className="st-security-draft-status" role="status">{t("Draft configuration · not active or saved","කෙටුම්පත් සැකසුම් · ක්‍රියාත්මක හෝ සුරැකී නැත")}</small>
    {area===0&&<><label className="st-security-field">{t("Employee role","සේවක භූමිකාව")}<PosDropdown value={role} onChange={e=>setRole(e.target.value)}>{roles.map(r=><option key={r} value={r}>{r}</option>)}</PosDropdown></label><label className="st-security-check"><input type="checkbox" checked={delegate} onChange={e=>setDelegate(e.target.checked)}/>{t("Allow owner-delegated branch manager administration","හිමිකරු පවරන ශාඛා කළමනාකරු අවසර")}</label><div className="st-security-table"><table><thead><tr><th>{t("Interface","අතුරුමුහුණත")}</th>{actions.map(a=><th key={a}>{a}</th>)}</tr></thead><tbody>{modules.map(m=><tr key={m}><th>{m}</th>{row(m).map((v,i)=><td key={i}><input aria-label={m+" "+actions[i]} type="checkbox" checked={v} disabled={role==="Owner"||m==="Security Settings"||(i>0&&!row(m)[0])} onChange={e=>{const next=row(m).map((x,j)=>i===0&&!e.target.checked?false:i===j?e.target.checked:x);setPermissions(p=>({...p,[role+":"+m]:next}));}}/></td>)}</tr>)}</tbody></table></div><button type="button" className="st-reset" disabled={role==="Owner"} onClick={()=>setPermissions(p=>Object.fromEntries(Object.entries(p).filter(([k])=>!k.startsWith(role+":"))))}>{t("Reset role permissions","භූමිකා අවසර යළි සකසන්න")}</button></>}
    {area===1&&<>{select(t("Minimum password length","අවම මුරපද දිග"),length,setLength,["15","16","20","24"],t("characters","අක්ෂර"))}{check("first",t("Require change at first login","පළමු පිවිසුමේදී මුරපදය වෙනස් කරන්න"))}{check("reset",t("Require change after administrator reset","නැවත සැකසීමෙන් පසු මුරපදය වෙනස් කරන්න"))}{check("compromise",t("Require change after suspected compromise","අනාරක්ෂිත මුරපද වෙනස් කරන්න"))}{check("common",t("Block common and compromised passwords","අනාරක්ෂිත මුරපද අවහිර කරන්න"))}{check("mfa",t("Require MFA for owners and administrators","හිමිකරු සහ පරිපාලක සඳහා MFA"))}<h4>{t("Change My Password","මගේ මුරපදය වෙනස් කරන්න")}</h4><button type="button" disabled className="st-reset">{t("Change password","මුරපදය වෙනස් කරන්න")}</button><h4>{t("Employee Password Management","සේවක මුරපද කළමනාකරණය")}</h4><button type="button" disabled className="st-reset">{t("Reset employee password / require change","සේවක මුරපදය යළි සකසන්න")}</button></>}
    {area===2&&<>{select(t("Automatic screen lock","ස්වයංක්‍රීය තිර අගුල"),lock,setLock,["1","3","5","10","15"],t("minutes","මිනිත්තු"))}{select(t("Maximum session duration","උපරිම සැසි කාලය"),session,setSession,["4","8","12","24"],t("hours","පැය"))}{select(t("Failed login threshold","අසාර්ථක පිවිසුම් සීමාව"),attempts,setAttempts,["3","5","10"],t("attempts","උත්සාහ"))}{check("switch","Lock terminal when switching employees")}{check("revoke","Revoke sessions on deactivation")}{check("reauth","Re-authenticate for sensitive operations")}</>}
    {area===3&&<>{approvalRules.map(r=>check(r,r))}<label className="st-security-field">{t("Maximum discount without approval (%)","අනුමැතිය නැති උපරිම වට්ටම (%)")}<input type="number" min="0" max="100" value={discount} onChange={e=>setDiscount(e.target.value)}/></label></>}
    {area===4&&<><p>{t("Trusted terminal registration and revocation require a device API.","උපාංග ලියාපදිංචිය සඳහා API අවශ්‍යයි.")}</p><button className="st-reset" disabled type="button">{t("Register device","උපාංගය ලියාපදිංචි කරන්න")}</button></>}
    {area===5&&<><div className="st-security-table"><table><thead><tr>{["Date & time","User","Activity","Result"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody><tr><td colSpan={4}>{t("Audit service not connected.","විගණන සේවාව සම්බන්ධ කර නැත.")}</td></tr></tbody></table></div></>}
    </div></section>}
  </section>;
}
