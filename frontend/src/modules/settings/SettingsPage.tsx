import { retailPreviewEnabled } from "../../retailPreview";
import LoyaltySettings from "../loyalty/LoyaltySettings";
import {getLoyaltyRules,saveLoyaltyRules,validateLoyaltyRules} from "../loyalty/loyaltyPreview";
import { businessProfileKey, loadBusinessProfile } from "./businessProfile";
import { useEffect, useRef, useState } from "react";
import { AccountBalanceOutlined, BadgeOutlined, DeleteOutlined, EmailOutlined, ImageOutlined, LanguageOutlined, PhoneOutlined, PlaceOutlined, UploadFile } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import "./SettingsPage.css";
import BranchManagement from "./BranchManagement";
import WarehouseManagement from "./WarehouseManagement";
import EmployeesUsers from "./EmployeesUsers";
import SecuritySettings from "./SecuritySettings";
import HardwareSettings from "./HardwareSettings";
import SystemPreferences from "./SystemPreferences";
import { requestMessage, type LoginTerminal } from "../../retailApi";
import type { SettingsEditor } from "./settingsEditor";
import { businessTypes, iconForBusinessType } from "./posBranding";
import type { POSBranding } from "./posBranding";

export type POSTheme = { primary: string; accent: string; button: string | null; header: string | null };
export const defaultPOSTheme: POSTheme = { primary: "#003f2d", accent: "#ff9200", button: null, header: null };
export const themePresets = [
  { name: "Emerald", primary: "#003f2d", accent: "#ff9200" },
  { name: "Ocean", primary: "#164b8b", accent: "#f59e0b" },
  { name: "Royal", primary: "#53338c", accent: "#e6a23c" },
  { name: "Charcoal", primary: "#283341", accent: "#f59e0b" },
  { name: "Ruby", primary: "#842d42", accent: "#e6aa46" },
  { name: "Teal", primary: "#006c73", accent: "#ff9e44" },
];
const sections = [
  ["Business Profile", "Store information and branding", "▣"],
  ["Branch Management", "Manage branches and assignments", "▤"],
  ["Warehouse Management", "Stock locations and billing defaults", "▤"],
  ["Employees & Users", "Staff assignments and system access", "♙"],
  ["Security & Access Control", "Roles, permissions and account security", "♧"],
  ["Devices & Hardware", "Printers, scanners and connected devices", "▣"],
  ["Backup & Synchronization", "Data backup, recovery and synchronization", "▤"],
  ["Notifications & Alerts", "Notification rules and recipients", "♧"],
  ["Loyalty Program", "Configure customer rewards", "◇"],
  ["Theme & Appearance", "Colors and interface customization", "◉"],
] as const;
const validHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);
const palette = ["#003F2D", "#047857", "#006C73", "#164B8B", "#2563EB", "#53338C", "#842D42", "#283341", "#FF9200", "#F59E0B", "#DC2626", "#E8F3EC", "#FFFFFF", "#111827"];
const settingsLabels: Record<string,string> = {
  "Loyalty Program":"පාරිභෝගික ප්‍රතිලාභ", "Configure customer rewards":"පාරිභෝගික ප්‍රතිලාභ නීති",
  "Business Identity": "ව්‍යාපාර අනන්‍යතාව",
  "Street address": "වීථි ලිපිනය",
  "City": "නගරය",
  "Province": "පළාත",
  "Postal code": "තැපැල් කේතය",
  "Contact Information": "සම්බන්ධතා තොරතුරු",
  "Website": "වෙබ් අඩවිය",
  "PNG, JPEG or WebP · up to 1 MB": "PNG, JPEG හෝ WebP · උපරිම 1 MB",
  "Finance and Tax": "මූල්‍ය හා බදු",
  "Choose logo": "ලාංඡනය තෝරන්න",
  "System Settings": "පද්ධති සැකසුම්",
  "Configure your POS, business, and system preferences.": "ව්‍යාපාරයේ සහ විකුණුම් පද්ධතියේ සැකසුම් වෙනස් කරන්න.",
  "Settings sections": "සැකසුම් අංශ",
  "Business Profile": "ව්‍යාපාර විස්තර",
  "Store information and branding": "ව්‍යාපාරයේ නම, ලාංඡනය සහ විස්තර",
  "Branch Management": "ශාඛා කළමනාකරණය",
  "Manage branches and assignments": "ශාඛා සහ අනුයුක්ත කිරීම් කළමනාකරණය",
  "Warehouse Management": "ගබඩා කළමනාකරණය",
  "Employees & Users": "සේවකයන් සහ පරිශීලකයන්",
  "Staff assignments and system access": "සේවක අනුයුක්ත කිරීම් සහ පද්ධති ප්‍රවේශය",
  "Stock locations and billing defaults": "තොග ගබඩා සහ පෙරනිමි බිල්පත් ගබඩා",
  "Security & Access Control": "ආරක්ෂාව සහ ප්‍රවේශ පාලනය",
  "Roles, permissions and account security": "භූමිකා, අවසර සහ ගිණුම් ආරක්ෂාව",
  "Devices & Hardware": "උපාංග සහ දෘඩාංග",
  "Printers, scanners and connected devices": "මුද්‍රණ යන්ත්‍ර, කියවන සහ සම්බන්ධිත උපාංග",
  "Backup & Synchronization": "උපස්ථ සහ සමමුහුර්තකරණය",
  "Data backup, recovery and synchronization": "දත්ත උපස්ථ, ප්‍රතිසාධනය සහ සමමුහුර්තකරණය",
  "Notifications & Alerts": "දැනුම්දීම් සහ අනතුරු ඇඟවීම්",
  "Notification rules and recipients": "දැනුම්දීම් නීති සහ ලබන්නන්",
  "Theme & Appearance": "වර්ණ සහ පෙනුම",
  "Colors and interface customization": "අතුරුමුහුණතේ වර්ණ සහ පෙනුම වෙනස් කිරීම",
  "Choose a Theme": "වර්ණ තේමාවක් තෝරන්න",
  "Emerald": "තද කොළ",
  "Ocean": "නිල්",
  "Royal": "දම්",
  "Charcoal": "අඟුරු පැහැය",
  "Ruby": "තද රතු",
  "Teal": "නිල් කොළ",
  "Color Customization Panel": "වර්ණ වෙනස් කිරීම",
  "Choose any color using the full spectrum picker, enter a HEX code, or select a quick swatch. Automatic matching keeps the original POS gradient design.": "වර්ණ තේරීමේ මෙවලමෙන් හෝ HEX කේතයක් ඇතුළත් කිරීමෙන් කැමති වර්ණයක් තෝරන්න. සූදානම් වර්ණ ද භාවිත කළ හැකිය. ස්වයංක්‍රීය ගැළපීමෙන් මුල් වර්ණ සැලසුම රැකේ.",
  "Navigation / Primary Color": "මෙනුවේ ප්‍රධාන වර්ණය",
  "Accent / Active Navigation": "තෝරාගත් මෙනුවේ වර්ණය",
  "Primary Button Color": "ප්‍රධාන බොත්තම් වර්ණය",
  "Top Bar Color": "ඉහළ තීරුවේ වර්ණය",
  "Automatically coordinate button color with accent": "බොත්තම් වර්ණය ස්වයංක්‍රීයව ගළපන්න",
  "Automatically coordinate top bar with navigation": "ඉහළ තීරුවේ වර්ණය ස්වයංක්‍රීයව ගළපන්න",
  "Quick colors": "සූදානම් වර්ණ",
  "Or use the spectrum picker for any color": "වෙනත් වර්ණයක් තෝරා ගැනීමට වර්ණ මෙවලම භාවිත කරන්න",
  "Open full color spectrum": "සියලු වර්ණ පෙන්වන්න",
  "System Branding": "පද්ධතියේ නම සහ ලාංඡනය",
  "Personalize the name and icon displayed in the POS header. Changes are previewed immediately. Use Save Changes below to apply edits across all sections.": "ඉහළ තීරුවේ නම සහ ලාංඡනය වෙනස් කරන්න. වෙනස්කම් වහාම දැකගත හැකිය. සියල්ල යෙදීමට පහළින් සුරකින්න.",
  "POS Display Name": "පද්ධතියේ පෙන්වන නම",
  "e.g. Dinith Bakery": "උදා: දිනිත් බේකරි",
  "Business Category": "ව්‍යාපාර කාණ්ඩය",
  "Grocery / Supermarket": "සිල්ලර / සුපිරි වෙළඳසැල",
  "Fashion / Clothing": "ඇඳුම් පැළඳුම්",
  "Bakery": "බේකරි",
  "Restaurant": "ආපනශාලාව",
  "Pharmacy": "ඖෂධසැල",
  "Electronics": "ඉලෙක්ට්‍රොනික උපකරණ",
  "Other": "වෙනත්",
  "Business Name *": "ව්‍යාපාරයේ නම *",
  "Business Type": "ව්‍යාපාර වර්ගය",
  "Retail Store": "සිල්ලර වෙළඳසැල",
  "Wholesale": "තොග වෙළඳාම",
  "Phone Number": "දුරකථන අංකය",
  "Email": "ඊමේල්",
  "Address": "ලිපිනය",
  "Business Logo": "ව්‍යාපාර ලාංඡනය",
  "Tax Registration Number": "බදු ලියාපදිංචි අංකය",
  "Remove logo": "ලාංඡනය ඉවත් කරන්න",
  "Choose a PNG, JPEG, or WebP image up to 1 MB.": "1 MB දක්වා PNG, JPEG හෝ WebP රූපයක් තෝරන්න.",
  "Unable to read the logo image.": "ලාංඡන රූපය කියවිය නොහැක.",
  "Unable to save the business profile in this browser.": "මෙම බ්‍රවුසරයේ ව්‍යාපාර පැතිකඩ සුරැකිය නොහැක.",
  "Currency *": "මුදල් ඒකකය *",
  "LKR – Sri Lankan Rupee (Rs.)": "LKR – ශ්‍රී ලංකා රුපියල් (රු.)",
  "Tax (VAT) Rate": "වැට් බදු අනුපාතය",
  "Fiscal Year Start": "මූල්‍ය වර්ෂය ආරම්භ වන මාසය",
  "January": "ජනවාරි",
  "April": "අප්‍රේල්",
  "Configure the days your business operates. Choose operating days, then save with the common Save Changes button.": "ව්‍යාපාරය විවෘත කරන දින තෝරා පහළින් සුරකින්න.",
  "Mon": "සඳුදා",
  "Tue": "අඟහරුවාදා",
  "Wed": "බදාදා",
  "Thu": "බ්‍රහස්පතින්දා",
  "Fri": "සිකුරාදා",
  "Sat": "සෙනසුරාදා",
  "Sun": "ඉරිදා",
  "Closed": "වසා ඇත",
  "08:00 AM – 09:00 PM": "පෙ.ව. 08:00 – ප.ව. 09:00",
  "Unsaved changes": "සුරැකීමට ඇති වෙනස්කම්",
  "All changes saved": "සියලු වෙනස්කම් සුරකින ලදී",
  "No unsaved changes": "සුරැකීමට වෙනස්කම් නැත",
  "Discard Changes": "වෙනස්කම් ඉවත් කරන්න",
  "Save Changes": "වෙනස්කම් සුරකින්න"
};
const settingsText=(language: 'EN'|'SI', value:string)=>language==='SI'?(settingsLabels[value]??value):value;
function ColorField({ label, value, onChange, language='EN' }: { label: string; value: string; onChange: (value: string) => void; language?: 'EN'|'SI' }) {
 const tr=(v:string)=>settingsText(language,v);
  const [open, setOpen] = useState(false);
  return <div className="st-color-field">
    <span>{label}</span>
    <div className="st-color-input">
      <button type="button" className="st-color-swatch" style={{ backgroundColor: validHex(value) ? value : "#ffffff" }} onClick={() => setOpen(v => !v)} aria-label={language==="SI"?`${label} — වර්ණ තෝරන්න`:`Open ${label} palette`} aria-expanded={open} />
      <input aria-label={label + (language==="SI"?" — වර්ණ තේරීම":" color picker")} type="color" value={validHex(value) ? value : "#ffffff"} onChange={e => onChange(e.target.value)} title={tr("Open full color spectrum")} />
      <input aria-label={label + " hex"} value={value} onChange={e => onChange(e.target.value)} maxLength={7} spellCheck={false} />
      <button type="button" className="st-palette-toggle" onClick={() => setOpen(v => !v)} aria-label={language==="SI"?`${label} — වර්ණ පුවරුව`:`Toggle ${label} color palette`}>▦</button>
    </div>
    {open && <div className="st-color-palette"><div className="st-palette-title">{tr("Quick colors")} <small>{tr("Or use the spectrum picker for any color")}</small></div><div className="st-swatch-grid">{palette.map(color => <button key={color} type="button" className="st-palette-color" title={color} aria-label={language==="SI"?`${color} තෝරන්න`:`Choose ${color}`} aria-pressed={value.toLowerCase() === color.toLowerCase()} onClick={() => onChange(color)} style={{ backgroundColor: color }} />)}</div></div>}
  </div>;
}
export default function SettingsPage({ language="EN", theme, onSave, onPreview, branding, onBrandingPreview, onBrandingSave, token, terminalId, onSwitchBranch }: { language?:"EN"|"SI"; token: string; terminalId: string; onSwitchBranch: (terminal: LoginTerminal) => Promise<void>; theme: POSTheme; onSave: (theme: POSTheme) => void; onPreview: (theme: POSTheme | null) => void; branding: POSBranding; onBrandingPreview: (branding: POSBranding | null) => void; onBrandingSave: (branding: POSBranding) => void }) {
  const tr=(v:string)=>settingsText(language,v);
  const [brandDraft, setBrandDraft] = useState<POSBranding>(branding);
  const [businessDraft, setBusinessDraft] = useState(loadBusinessProfile);
  const [savedNotice, setSavedNotice] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [logoLoading, setLogoLoading] = useState(false);
  const logoRequest = useRef(0);
  async function updateLogo(file: File) {
    const request = ++logoRequest.current;
    setLogoError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1024 * 1024) {
      setLogoLoading(false);
      setLogoError("Choose a PNG, JPEG, or WebP image up to 1 MB.");
      return;
    }
    setLogoLoading(true);
    try {
      const logo = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const preview = new Image();
      preview.src = logo;
      await preview.decode();
      if (request === logoRequest.current) {
        setBusinessDraft(value => ({ ...value, logo }));
        setSavedNotice(false);
      }
    } catch {
      if (request === logoRequest.current) setLogoError("Unable to read the logo image.");
    } finally {
      if (request === logoRequest.current) setLogoLoading(false);
    }
  }
  const changeBrand = (patch: Partial<POSBranding>) => {
    const businessType = patch.businessType ?? businessDraft.type;
    const next = { ...brandDraft, ...patch, businessType, icon: iconForBusinessType(businessType) };
    setBrandDraft(next);
    setSavedNotice(false);
    onBrandingPreview(next);
  };
  const [loyaltySaved,setLoyaltySaved]=useState(getLoyaltyRules);
  const [loyaltyDraft,setLoyaltyDraft]=useState(getLoyaltyRules);
  const loyaltyDirty=retailPreviewEnabled&&JSON.stringify(loyaltySaved)!==JSON.stringify(loyaltyDraft);
  const [section, setSection] = useState<string>("Business Profile");
  const [draft, setDraft] = useState<POSTheme>(theme);
  const [autoButton, setAutoButton] = useState(theme.button === null);
  const [autoHeader, setAutoHeader] = useState(theme.header === null);
  const update = (patch: Partial<POSTheme>) => { setDraft(previous => { const next = { ...previous, ...patch }; if ([next.primary, next.accent, ...(next.button ? [next.button] : []), ...(next.header ? [next.header] : [])].every(validHex)) onPreview(next); return next; }); setSavedNotice(false); };
  const validTheme = [draft.primary, draft.accent, ...(draft.button ? [draft.button] : []), ...(draft.header ? [draft.header] : [])].every(validHex);
  const validBrand = Boolean(businessDraft.name.trim());
  const [savedBusiness, setSavedBusiness] = useState(loadBusinessProfile);
  const branchEditor = useRef<SettingsEditor>(null);
  const warehouseEditor = useRef<SettingsEditor>(null);
  const employeeEditor = useRef<SettingsEditor>(null);
  const hardwareEditor = useRef<SettingsEditor>(null);
  const backupEditor = useRef<SettingsEditor>(null);
  const notificationEditor = useRef<SettingsEditor>(null);
  const [backupDirty,setBackupDirty] = useState(false);
  const [notificationDirty,setNotificationDirty] = useState(false);
  const [backupVisited,setBackupVisited] = useState(false);
  const [notificationVisited,setNotificationVisited] = useState(false);
  const [hardwareDirty,setHardwareDirty] = useState(false);
  const [hardwareVisited,setHardwareVisited] = useState(false);
  const saveInProgress = useRef(false);
  const [savingAll, setSavingAll] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [branchDirty, setBranchDirty] = useState(false);
  const [warehouseDirty, setWarehouseDirty] = useState(false);
  const [employeeDirty, setEmployeeDirty] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [branchVisited, setBranchVisited] = useState(false);
  const [warehouseVisited, setWarehouseVisited] = useState(false);
  const [employeesVisited, setEmployeesVisited] = useState(false);
  const [securityVisited, setSecurityVisited] = useState(false);
  const localDirty = JSON.stringify(draft) !== JSON.stringify(theme) || JSON.stringify(brandDraft) !== JSON.stringify(branding) || JSON.stringify(businessDraft) !== JSON.stringify(savedBusiness);
  const dirty = loyaltyDirty || localDirty || branchDirty || warehouseDirty || employeeDirty || hardwareDirty || backupDirty || notificationDirty;
  useEffect(()=>{if(!dirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  const discardAll = () => {
    if (saveInProgress.current) return;
    logoRequest.current++; setLogoLoading(false); setLogoError(""); setDraft(theme); setAutoButton(theme.button === null); setAutoHeader(theme.header === null); onPreview(null); setBrandDraft(branding); onBrandingPreview(null); setBusinessDraft(savedBusiness); setSavedNotice(false);
    setLoyaltyDraft(loyaltySaved);
    setBranchDirty(false); setWarehouseDirty(false); setEmployeeDirty(false); setHardwareDirty(false); setBackupDirty(false); setNotificationDirty(false); setEditorVersion(version => version + 1); setSaveError("");
  };
  const saveAll = async () => {
    if (!validTheme || !validBrand || !dirty || logoLoading || saveInProgress.current) return;
    saveInProgress.current = true;
    setSavingAll(true);
    setSaveError("");
    setSavedNotice(false);
    try {
      if(loyaltyDirty)validateLoyaltyRules(loyaltyDraft);
      branchEditor.current?.validate();
      warehouseEditor.current?.validate();
      employeeEditor.current?.validate();
      hardwareEditor.current?.validate();
      backupEditor.current?.validate();
      notificationEditor.current?.validate();
      await branchEditor.current?.save();
      await warehouseEditor.current?.save();
      await employeeEditor.current?.save();
      await hardwareEditor.current?.save();
      await backupEditor.current?.save();
      await notificationEditor.current?.save();
      if (localDirty) {
        localStorage.setItem(businessProfileKey, JSON.stringify(businessDraft));
        setLogoError("");
        const normalizedBrand = { ...brandDraft, displayName: businessDraft.name.trim(),
          businessType: businessDraft.type, icon: iconForBusinessType(businessDraft.type) };
        onSave(draft);
        onBrandingSave(normalizedBrand);
        setBrandDraft(normalizedBrand);
        setSavedBusiness({ ...businessDraft });
      }
      if(loyaltyDirty){const saved=saveLoyaltyRules(loyaltyDraft);setLoyaltySaved(saved);setLoyaltyDraft(saved);}
      setSavedNotice(true);
    } catch (error) {
      setSaveError(requestMessage(error));
    } finally {
      if (branchDirty || warehouseDirty || employeeDirty) setRefreshVersion(version => version + 1);
      saveInProgress.current = false;
      setSavingAll(false);
    }
  };
  return <div className="st-page">
    <div className="st-layout" inert={savingAll}>
      <nav className="st-navigation" aria-label={tr("Settings sections")}>{sections.filter(([name])=>name!=="Loyalty Program"||retailPreviewEnabled).map(([name, description, icon]) => <button key={name} type="button" className={section === name ? "st-nav-item selected" : "st-nav-item"} aria-pressed={section === name} onClick={() => {
        setSection(name);
        if (name === "Branch Management") setBranchVisited(true);
        if (name === "Warehouse Management") setWarehouseVisited(true);
        if (name === "Employees & Users") setEmployeesVisited(true);
        if (name === "Security & Access Control") setSecurityVisited(true);
        if (name === "Devices & Hardware") setHardwareVisited(true);
        if (name === "Backup & Synchronization") setBackupVisited(true);
        if (name === "Notifications & Alerts") setNotificationVisited(true);
      }}><span className="st-nav-icon">{icon}</span><span className="st-nav-label"><strong>{tr(name)}</strong><small>{tr(description)}</small></span><span className="st-nav-arrow">›</span></button>)}</nav>
      <div className="st-content">
        {section === "Theme & Appearance" ? <>
          
          <div className="st-panel"><h3>{tr("Choose a Theme")}</h3><div className="st-presets">{themePresets.map(p => <button type="button" key={p.name} className={"st-preset" + (draft.primary === p.primary && draft.accent === p.accent ? " active" : "")} onClick={() => { update({ primary: p.primary, accent: p.accent, button: null, header: null }); setAutoButton(true); setAutoHeader(true); }}><span className="st-preset-preview" style={{ background: `linear-gradient(165deg, color-mix(in srgb, ${p.primary} 48%, black), color-mix(in srgb, ${p.primary} 83%, black))` }}><i style={{ background: p.accent }} /></span><span>{tr(p.name)}</span></button>)}</div></div>
          <div className="st-panel"><h3>{tr("Color Customization Panel")}</h3><p className="st-hint">{tr("Choose any color using the full spectrum picker, enter a HEX code, or select a quick swatch. Automatic matching keeps the original POS gradient design.")}</p><div className="st-color-grid">
            <ColorField language={language} label={tr("Navigation / Primary Color")} value={draft.primary} onChange={v => update({ primary: v })} />
            <ColorField language={language} label={tr("Accent / Active Navigation")} value={draft.accent} onChange={v => update({ accent: v })} />
            <div><label className="st-check"><input type="checkbox" checked={autoButton} onChange={e => { setAutoButton(e.target.checked); update({ button: e.target.checked ? null : draft.accent }); }} /> {tr("Automatically coordinate button color with accent")}</label>{!autoButton && <ColorField language={language} label={tr("Primary Button Color")} value={draft.button ?? draft.accent} onChange={v => update({ button: v })} />}</div>
            <div><label className="st-check"><input type="checkbox" checked={autoHeader} onChange={e => { setAutoHeader(e.target.checked); update({ header: e.target.checked ? null : "#e8f3ec" }); }} /> {tr("Automatically coordinate top bar with navigation")}</label>{!autoHeader && <ColorField language={language} label={tr("Top Bar Color")} value={draft.header ?? "#e8f3ec"} onChange={v => update({ header: v })} />}</div>
          </div></div>
          
        </> : section === "Business Profile" ? <>
          
          <div className="st-panel st-profile-panel">
            
            <div className="st-profile-grid">
            <section className="st-profile-card">
              <h3><BadgeOutlined aria-hidden="true" />{tr("Business Identity")}</h3>
              <div className="st-profile-fields">
              <label>{tr("Business Name *")}<input aria-label={tr("Business Name *")} value={businessDraft.name} onChange={e => { const name = e.target.value; setBusinessDraft(v => ({ ...v, name })); changeBrand({ displayName: name }); }} /><SinglishSuggestions enabled={language==="SI"} value={businessDraft.name} onChange={name=>{setBusinessDraft(old=>({...old,name}));changeBrand({displayName:name});}}/></label>
              <label>{tr("Business Type")}
                <PosDropdown compactMenu aria-label={tr("Business Type")} value={businessDraft.type} onChange={e => {
                  const type = e.target.value;
                  setBusinessDraft(value => ({ ...value, type }));
                  changeBrand({ businessType: type });
                }}>
                  {["Retail Store", "Wholesale", ...businessTypes.filter(type => type !== "Grocery / Supermarket")].map(type =>
                    <option key={type} value={type}>{tr(type)}</option>)}
                </PosDropdown>
              </label>
              </div>
            </section>
            <section className="st-profile-card">
              <h3><ImageOutlined aria-hidden="true" />{tr("Business Logo")}</h3>
              <div className="st-profile-fields"><div className="st-business-logo">
              <div className="st-logo-preview">
              {businessDraft.logo ? <img src={businessDraft.logo} alt={tr("Business Logo")} /> : <ImageOutlined aria-hidden="true" />}
              </div>
              <div className="st-logo-actions">
              <small id="business-logo-formats">{tr("PNG, JPEG or WebP · up to 1 MB")}</small>
              <label className="st-logo-upload"><UploadFile aria-hidden="true" />{tr("Choose logo")}
              <input type="file" aria-label={tr("Business Logo")} aria-describedby="business-logo-formats" accept="image/png,image/jpeg,image/webp" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void updateLogo(file);
              }} /></label>
              {businessDraft.logo && <button type="button" onClick={() => {
                logoRequest.current++;
                setLogoLoading(false);
                setBusinessDraft(value => ({ ...value, logo: "" }));
                setSavedNotice(false);
                setLogoError("");
              }}><DeleteOutlined aria-hidden="true" />{tr("Remove logo")}</button>}
              {logoError && <small role="alert">{tr(logoError)}</small>}
              </div></div>
              </div>
            </section>
            <section className="st-profile-card">
              <h3><PhoneOutlined aria-hidden="true" />{tr("Contact Information")}</h3>
              <div className="st-profile-fields">
                {([
                  ["phone", "Phone Number", "tel", PhoneOutlined],
                  ["email", "Email", "email", EmailOutlined],
                  ["website", "Website", "url", LanguageOutlined],
                ] as const).map(([field, label, inputMode, Icon]) => <label key={field} className="st-profile-label">
                  {tr(label)}
                  <span className="st-profile-input">
                    <Icon aria-hidden="true" />
                    <input autoComplete={inputMode} inputMode={inputMode} value={businessDraft[field]} onChange={e => {
                      setBusinessDraft(value => ({ ...value, [field]: e.target.value }));
                      setSavedNotice(false);
                    }} />
                  </span>
                </label>)}
              </div>
            </section>
            <section className="st-profile-card">
              <h3><PlaceOutlined aria-hidden="true" />{tr("Address")}</h3>
              <div className="st-profile-fields st-address-fields">
                <label className="st-address-wide">{tr("Street address")}
                  <textarea autoComplete="street-address" value={businessDraft.address} onChange={e => {
                    setBusinessDraft(value => ({ ...value, address: e.target.value }));
                    setSavedNotice(false);
                  }} />
                </label>
                <div className="st-address-wide"><SinglishSuggestions enabled={language === "SI"} value={businessDraft.address}
                  onChange={address => { setBusinessDraft(value => ({ ...value, address })); setSavedNotice(false); }} /></div>
                {([
                  ["city", "City", "address-level2"],
                  ["province", "Province", "address-level1"],
                  ["postalCode", "Postal code", "postal-code"],
                ] as const).map(([field, label, autocomplete]) => <div key={field} className={field === "postalCode" ? "st-address-wide" : undefined}>
                  <label>{tr(label)}
                    <input autoComplete={autocomplete} value={businessDraft[field]} onChange={e => {
                      setBusinessDraft(value => ({ ...value, [field]: e.target.value }));
                      setSavedNotice(false);
                    }} />
                  </label>
                  {field !== "postalCode" && <SinglishSuggestions enabled={language === "SI"} value={businessDraft[field]}
                    onChange={text => { setBusinessDraft(value => ({ ...value, [field]: text })); setSavedNotice(false); }} />}
                </div>)}
              </div>
            </section>
            <section className="st-profile-card st-profile-finance">
              <h3><AccountBalanceOutlined aria-hidden="true" />{tr("Finance and Tax")}</h3>
              <div className="st-profile-fields"><div><label>{tr("Currency *")}</label><PosDropdown aria-label={tr("Currency *")} value={businessDraft.currency} onChange={e => { setBusinessDraft(v => ({ ...v, currency: e.target.value })); setSavedNotice(false); }}><option value="LKR">{tr("LKR – Sri Lankan Rupee (Rs.)")}</option></PosDropdown></div><div><label htmlFor="business-tax-registration">{tr("Tax Registration Number")}</label><input id="business-tax-registration" value={businessDraft.taxRegistrationNumber} onChange={e => { setBusinessDraft(v => ({ ...v, taxRegistrationNumber: e.target.value })); setSavedNotice(false); }} /></div><div><label>{tr("Tax (VAT) Rate")}</label><input aria-label={tr("Tax (VAT) Rate")} type="number" value={businessDraft.vat} onChange={e => { setBusinessDraft(v => ({ ...v, vat: e.target.value })); setSavedNotice(false); }} /></div><div><label>{tr("Fiscal Year Start")}</label><PosDropdown aria-label={tr("Fiscal Year Start")} value={businessDraft.fiscal} onChange={e => { setBusinessDraft(v => ({ ...v, fiscal: e.target.value })); setSavedNotice(false); }}><option value="January">{tr("January")}</option><option value="April">{tr("April")}</option></PosDropdown></div></div>
            </section>
            </div>
          </div>


        </> : null}
        {retailPreviewEnabled&&section==="Loyalty Program"&&<LoyaltySettings value={loyaltyDraft} onChange={setLoyaltyDraft} language={language}/>}
        {branchVisited && <div hidden={section !== "Branch Management"}><BranchManagement key={editorVersion} editorRef={branchEditor}
          onDirtyChange={setBranchDirty} refreshVersion={refreshVersion} token={token} terminalId={terminalId} onSwitchBranch={async terminal => {
            if (dirty) { setSaveError(language === "SI" ? "ශාඛාව මාරු කිරීමට පෙර වෙනස්කම් සුරකින්න හෝ ඉවත් කරන්න." : "Save or discard settings changes before switching branches."); return; }
            await onSwitchBranch(terminal);
          }} language={language} /></div>}
        {warehouseVisited && <div hidden={section !== "Warehouse Management"}><WarehouseManagement key={editorVersion}
          editorRef={warehouseEditor} onDirtyChange={setWarehouseDirty} refreshVersion={refreshVersion} token={token} language={language} /></div>}
        {backupVisited && <div hidden={section !== "Backup & Synchronization"}><SystemPreferences key={editorVersion} mode="backup" language={language} editorRef={backupEditor} onDirtyChange={setBackupDirty}/></div>}
        {notificationVisited && <div hidden={section !== "Notifications & Alerts"}><SystemPreferences key={editorVersion} mode="notifications" language={language} editorRef={notificationEditor} onDirtyChange={setNotificationDirty}/></div>}
        {hardwareVisited && <div hidden={section !== "Devices & Hardware"}><HardwareSettings key={editorVersion} language={language} token={token} terminalId={terminalId} editorRef={hardwareEditor} onDirtyChange={setHardwareDirty}/></div>}
        {securityVisited && <div hidden={section !== "Security & Access Control"}><SecuritySettings key={editorVersion} language={language} /></div>}
        {employeesVisited && <div hidden={section !== "Employees & Users"}><EmployeesUsers key={editorVersion}
          editorRef={employeeEditor} onDirtyChange={setEmployeeDirty} refreshVersion={refreshVersion} token={token} language={language} /></div>}

      </div>
    </div>
    <footer className="st-global-actions">
      <span className="st-save-status" role={saveError ? "alert" : "status"}>{saveError ||
        (savingAll ? (language === "SI" ? "වෙනස්කම් සුරකිමින්…" : "Saving changes…")
          : tr(dirty ? "Unsaved changes" : savedNotice ? "All changes saved" : "No unsaved changes"))}</span>
      <button type="button" className="st-reset" onClick={discardAll} disabled={!dirty || savingAll}>{tr("Discard Changes")}</button>
      <button type="button" className="st-save" onClick={() => void saveAll()} disabled={!dirty || savingAll || !validTheme || !validBrand || logoLoading}>{tr("Save Changes")}</button>
    </footer>
  </div>;
}
