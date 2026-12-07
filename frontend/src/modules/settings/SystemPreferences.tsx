import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { StorageOutlined, CloudOutlined, SyncOutlined, BackupOutlined, HistoryOutlined, ShieldOutlined, NotificationsOutlined, Inventory2Outlined, AccountBalanceOutlined, StoreOutlined, SettingsOutlined, PeopleOutlined } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { previewKey } from "../../retailPreview";
import type { SettingsEditor } from "./settingsEditor";

type Props={language:"EN"|"SI";editorRef:Ref<SettingsEditor>;onDirtyChange:(dirty:boolean)=>void;mode:"backup"|"notifications"};
type Values=Record<string,string|boolean>;
const backupAreas=[["Database Management","දත්ත සමුදා කළමනාකරණය",StorageOutlined],["Synchronization","සමමුහුර්තකරණය",SyncOutlined],["Backup & Recovery","උපස්ථ සහ ප්‍රතිසාධනය",BackupOutlined],["Activity History","ක්‍රියාකාරකම් ඉතිහාසය",HistoryOutlined]] as const;
const notificationAreas=[["Inventory","තොග",Inventory2Outlined],["Financial","මූල්‍ය",AccountBalanceOutlined],["Operations","මෙහෙයුම්",StoreOutlined],["Security","ආරක්ෂාව",ShieldOutlined],["System","පද්ධතිය",SettingsOutlined]] as const;
const alerts=[
 [["low","Low stock","අඩු තොග"],["out","Out of stock","තොග අවසන්"],["expiry","Approaching expiry","කල් ඉකුත්වීමට ආසන්න භාණ්ඩ"]],
 [["customer","Overdue customer payments","ප්‍රමාද පාරිභෝගික ගෙවීම්"],["supplier","Outstanding supplier payments","සැපයුම්කරු හිඟ ගෙවීම්"],["cheque","Cheque due dates","චෙක්පත් ගෙවීමේ දිනය"],["credit","Customer credit limit reached","පාරිභෝගික ණය සීමාවට ළඟා වීම"]],
 [["cash","Cash register discrepancies","මුදල් ලාච්චුවේ වෙනස්කම්"],["purchase","Pending purchase receipts","ලැබීමට ඇති මිලදී ගැනීම්"],["transfer","Pending stock transfers","පොරොත්තු තොග මාරු"]],
 [["login","Repeated failed logins","නැවත නැවත අසාර්ථක පිවිසුම්"],["access","Unauthorized access attempts","අනවසර ප්‍රවේශ උත්සාහ"],["account","Account security changes","ගිණුම් ආරක්ෂක වෙනස්කම්"]],
 [["hardware","Hardware failures","උපාංග දෝෂ"],["backup","Backup failures","උපස්ථ දෝෂ"],["sync","Synchronization failures","සමමුහුර්තකරණ දෝෂ"],["database","Database connection failure","දත්ත සමුදා සම්බන්ධතා දෝෂ"]]
];
const recipients=[["owner","Owner","හිමිකරු"],["administrator","Administrator","පරිපාලක"],["manager","Branch Manager","ශාඛා කළමනාකරු"],["cashier","Cashier","මුදල් අයකැමි"],["inventory","Inventory Officer","තොග නිලධාරී"],["warehouse","Warehouse Caretaker","ගබඩා භාරකරු"],["accountant","Accountant","ගණකාධිකාරී"],["sales","Sales Assistant","විකුණුම් සහායක"]];
function load(key:string):Values {try{const raw=JSON.parse(localStorage.getItem(key)||"{}");return raw&&typeof raw==="object"&&!Array.isArray(raw)?Object.fromEntries(Object.entries(raw).filter(([,v])=>typeof v==="string"||typeof v==="boolean")) as Values:{};}catch{return {};}}
export default function SystemPreferences({language,editorRef,onDirtyChange,mode}:Props){
 const t=(en:string,si:string)=>language==="SI"?si:en;
 const storageKey=previewKey("priyasaman-settings-"+mode+"-v1");
 const [area,setArea]=useState(0);
 const [saved,setSaved]=useState(()=>load(storageKey));
 const [values,setValues]=useState(()=>load(storageKey));
 const dirty=JSON.stringify(saved)!==JSON.stringify(values);
 useEffect(()=>onDirtyChange(dirty),[dirty,onDirtyChange]);
 useImperativeHandle(editorRef,()=>({validate(){},async save(){if(!dirty)return;localStorage.setItem(storageKey,JSON.stringify(values));setSaved(values);}}));
 const get=(key:string,fallback:string)=>String(values[key]??fallback);
 const checked=(key:string,initial=true)=>Boolean(values[key]??initial);
 const set=(key:string,value:string|boolean)=>setValues(p=>({...p,[key]:value}));
 const check=(key:string,en:string,si:string,initial=true,disabled=false)=><label className="st-security-check" key={key}><input type="checkbox" checked={checked(key,initial)} disabled={disabled} onChange={e=>set(key,e.target.checked)}/><span>{t(en,si)}</span></label>;
 const select=(key:string,en:string,si:string,options:string[],initial=options[0],disabled=false)=><label className="st-security-field">{t(en,si)}<PosDropdown compactMenu aria-label={t(en,si)} disabled={disabled} value={get(key,initial)} onChange={e=>set(key,e.target.value)}>{options.map(v=><option key={v} value={v}>{v}</option>)}</PosDropdown></label>;
 const status=(rows:[string,string,string][])=> <dl className="st-system-status">{rows.map(([en,si,v])=><div key={en}><dt>{t(en,si)}</dt><dd>{v}</dd></div>)}</dl>;
 const action=(en:string,si:string)=><button type="button" className="st-reset st-system-action" disabled>{t(en,si)}</button>;
 const areas=mode==="backup"?backupAreas:notificationAreas;const Icon=areas[area][2];const unavailable=t("Unavailable","ලබා ගත නොහැක");
 const group="notification:"+area+":";
 const autoSync=checked("autoSync");const autoBackup=checked("autoBackup");
 return <section className="st-panel st-security st-system"><section className="st-profile-card st-security-detail">
 <div className="st-security-category"><Icon aria-hidden="true"/><PosDropdown compactMenu aria-label={t("Configuration category","සැකසුම් වර්ගය")} value={String(area)} onChange={e=>setArea(Number(e.target.value))}>{areas.map(([en,si],i)=><option key={en} value={String(i)}>{t(en,si)}</option>)}</PosDropdown></div>
 <div key={area} className="st-profile-fields st-security-fields">
 {mode==="backup"&&area===0&&<div className="st-security-policy-grid st-system-database-grid">
 <section className="st-security-policy-group"><h4><StorageOutlined/>{t("Local Database","දේශීය දත්ත සමුදාය")}</h4>{status([["Connection status","සම්බන්ධතා තත්ත්වය",unavailable],["Database size","දත්ත ප්‍රමාණය","—"],["Last health check","අවසන් තත්ත්ව පරීක්ෂාව","—"]])}{action("Test connection","සම්බන්ධතාව පරීක්ෂා කරන්න")}</section>
 <section className="st-security-policy-group"><h4><CloudOutlined/>{t("Online Database","මාර්ගගත දත්ත සමුදාය")}</h4>{status([["Connection status","සම්බන්ධතා තත්ත්වය",unavailable],["Server availability","සේවාදායක තත්ත්වය","—"],["Last synchronization","අවසන් සමමුහුර්තකරණය","—"],["Pending records","පොරොත්තු වාර්තා","—"]])}{action("Test connection","සම්බන්ධතාව පරීක්ෂා කරන්න")}</section></div>}
 {mode==="backup"&&area===1&&<div className="st-security-policy-grid st-system-sync-grid">
 <section className="st-security-policy-group"><h4><SyncOutlined/>{t("Synchronization Settings","සමමුහුර්තකරණ සැකසුම්")}</h4>{check("autoSync","Enable automatic synchronization","ස්වයංක්‍රීය සමමුහුර්තකරණය සක්‍රිය කරන්න")}{select("interval","Synchronization interval","සමමුහුර්ත කාල පරතරය",["When connected","1 minute","5 minutes","15 minutes","30 minutes"],"5 minutes",!autoSync)}{check("reconnect","Synchronize when connection is restored","සම්බන්ධතාව නැවත ලැබුණු විට සමමුහුර්ත කරන්න",true,!autoSync)}{check("retry","Automatically retry failed operations","අසාර්ථක ක්‍රියා නැවත උත්සාහ කරන්න",true,!autoSync)}</section>
 <section className="st-security-policy-group"><h4><CloudOutlined/>{t("Synchronization Status","සමමුහුර්තකරණ තත්ත්වය")}</h4>{status([["Pending records","පොරොත්තු වාර්තා","—"],["Failed operations","අසාර්ථක ක්‍රියා","—"],["Conflicting records","ගැටුම් ඇති වාර්තා","—"],["Last successful synchronization","අවසන් සාර්ථක සමමුහුර්තකරණය","—"]])}{action("Synchronize now","දැන් සමමුහුර්ත කරන්න")}</section></div>}
 {mode==="backup"&&area===2&&<div className="st-security-policy-grid st-system-backup-grid">
 <section className="st-security-policy-group"><h4><BackupOutlined/>{t("Automatic Backup","ස්වයංක්‍රීය උපස්ථ")}</h4>{check("autoBackup","Enable automatic backups","ස්වයංක්‍රීය උපස්ථ සක්‍රිය කරන්න")}{select("frequency","Backup frequency","උපස්ථ වාර ගණන",["Daily","Weekly","Monthly"],"Daily",!autoBackup)}<label className="st-security-field">{t("Backup time","උපස්ථ වේලාව")}<input type="time" disabled={!autoBackup} value={get("time","23:00")} onChange={e=>set("time",e.target.value)}/></label>{select("retention","Backup retention","උපස්ථ රඳවා තබන කාලය",["7 days","30 days","90 days"],"30 days",!autoBackup)}<label className="st-security-check"><input type="checkbox" checked disabled/><span>{t("Encrypt backup files","උපස්ථ ගොනු සංකේතනය")}</span></label></section>
 <section className="st-security-policy-group"><h4><ShieldOutlined/>{t("Manual Backup & Recovery","අතින් උපස්ථ සහ ප්‍රතිසාධනය")}</h4><label className="st-security-field">{t("Backup storage location","උපස්ථ ගබඩා ස්ථානය")}<input disabled placeholder={t("Select folder","ෆෝල්ඩරය තෝරන්න")}/></label>{action("Choose folder","ෆෝල්ඩරය තෝරන්න")}<div className="st-system-backup-actions">{action("Create backup","උපස්ථයක් සාදන්න")}{action("Restore from backup","උපස්ථයකින් ප්‍රතිසාධනය")}</div>{status([["Last successful backup","අවසන් සාර්ථක උපස්ථය","—"]])}</section></div>}
 {mode==="backup"&&area===3&&<div className="st-security-table"><table><thead><tr>{[t("Date & Time","දිනය සහ වේලාව"),t("Activity","ක්‍රියාකාරකම"),t("Records","වාර්තා"),t("Status","තත්ත්වය")].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody><tr><td colSpan={4}>{t("Activity information unavailable","ක්‍රියාකාරකම් තොරතුරු ලබා ගත නොහැක")}</td></tr></tbody></table></div>}
 {mode==="notifications"&&<div className="st-security-policy-grid st-notification-layout">
 <div className="st-notification-column">
 <section className="st-security-policy-group"><h4><NotificationsOutlined/>{t("Notification Rules","දැනුම්දීම් නීති")}</h4>
 {alerts[area].map(([key,en,si])=>check(group+key,en,si))}
 {area===0&&<div className="st-system-inline-field">{select(group+"expiryDays","Expiry warning period","කල් ඉකුත්වීමේ අනතුරු ඇඟවීම",["7 days","14 days","30 days"],"14 days")}</div>}
 {area===1&&<div className="st-system-inline-field">{select(group+"dueDays","Payment reminder period","ගෙවීම් මතක් කිරීමේ කාලය",["1 day","3 days","7 days"],"3 days")}</div>}
 </section>
 <section className="st-security-policy-group"><h4><SettingsOutlined/>{t("Delivery Preferences","දැනුම්දීම් ක්‍රම")}</h4><div className="st-notification-delivery">
 {check(group+"inApp","In-app notifications","යෙදුම තුළ දැනුම්දීම්")}
 {check(group+"sound","Notification sound","දැනුම්දීම් ශබ්දය",false)}
 </div></section>
 </div>
 <section className="st-security-policy-group st-notification-recipients"><h4><PeopleOutlined/>{t("Notification Recipients","දැනුම්දීම් ලබන්නන්")}</h4>
 {select(group+"scope","Branch scope","ශාඛා විෂය පථය",["Assigned branches","All authorized branches"],"Assigned branches")}
 <div className="st-notification-role-heading"><span>{t("Employee roles","සේවක භූමිකා")}</span><span>{recipients.filter(([key])=>checked(group+"recipient:"+key,["owner","administrator","manager"].includes(key))).length} / {recipients.length} {t("selected","තෝරා ඇත")}</span></div>
 <div className="st-notification-role-grid">{recipients.map(([key,en,si])=>check(group+"recipient:"+key,en,si,["owner","administrator","manager"].includes(key)))}</div>
 </section></div>}
 </div></section></section>;
}
