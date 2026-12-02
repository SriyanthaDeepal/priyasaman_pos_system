import { useEffect } from "react";
import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { useState } from "react";
import "./SettingsPage.css";
import { businessTypes, iconForBusinessType } from "./posBranding";
import type { POSBranding } from "./posBranding";

export type POSTheme = { primary: string; accent: string; button: string | null; header: string | null };
export const defaultPOSTheme: POSTheme = { primary: "#003f2d", accent: "#ff9200", button: null, header: null };
const defaultBusinessProfile = { name: "Priyasaman Super Mart", type: "Retail Store", phone: "077 123 4567", email: "info@priyasamanmart.lk", address: "No. 120, Main Street,\nJa-Ela, Sri Lanka", currency: "LKR", vat: "15", fiscal: "January" };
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
  ["POS Preferences", "Billing, receipt, and POS options", "☷"],
  ["Users & Roles", "Manage staff, roles, and permissions", "♙"],
  ["Inventory Settings", "Stock, alerts, and product options", "▤"],
  ["Payment Methods", "Cash, card, and digital payments", "▣"],
  ["Receipt & Printing", "Receipt design and printer setup", "▤"],
  ["Language & Region", "System language, date, time, currency", "◎"],
  ["Sync & Backup", "Online sync, backup, and restore", "☁"],
  ["Security", "Login, password, and access control", "◇"],
  ["Theme & Appearance", "Colors and interface customization", "◉"],
  ["About System", "Version, license, and updates", "ⓘ"],
] as const;
const validHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);
const palette = ["#003F2D", "#047857", "#006C73", "#164B8B", "#2563EB", "#53338C", "#842D42", "#283341", "#FF9200", "#F59E0B", "#DC2626", "#E8F3EC", "#FFFFFF", "#111827"];
const settingsLabels: Record<string,string> = {
  "System Settings": "පද්ධති සැකසුම්",
  "Configure your POS, business, and system preferences.": "ව්‍යාපාරයේ සහ විකුණුම් පද්ධතියේ සැකසුම් වෙනස් කරන්න.",
  "Settings sections": "සැකසුම් අංශ",
  "Business Profile": "ව්‍යාපාර විස්තර",
  "Store information and branding": "ව්‍යාපාරයේ නම, ලාංඡනය සහ විස්තර",
  "POS Preferences": "විකුණුම් සැකසුම්",
  "Billing, receipt, and POS options": "බිල්පත් සහ විකුණුම් සැකසුම්",
  "Users & Roles": "පරිශීලකයන් සහ භූමිකා",
  "Manage staff, roles, and permissions": "සේවකයන්, භූමිකා සහ අවසර",
  "Inventory Settings": "තොග සැකසුම්",
  "Stock, alerts, and product options": "තොග, දැනුම්දීම් සහ භාණ්ඩ",
  "Payment Methods": "ගෙවීම් ක්‍රම",
  "Cash, card, and digital payments": "මුදල්, කාඩ්පත් සහ ඩිජිටල් ගෙවීම්",
  "Receipt & Printing": "බිල්පත් සහ මුද්‍රණය",
  "Receipt design and printer setup": "බිල්පත් ආකෘතිය සහ මුද්‍රක සැකසුම්",
  "Language & Region": "භාෂාව සහ කලාපය",
  "System language, date, time, currency": "භාෂාව, දිනය, වේලාව සහ මුදල් ඒකකය",
  "Sync & Backup": "දත්ත යාවත්කාලීන කිරීම සහ සුරැකීම",
  "Online sync, backup, and restore": "මාර්ගගත දත්ත හුවමාරුව, උපස්ථ සහ ප්‍රතිස්ථාපනය",
  "Security": "ආරක්ෂාව",
  "Login, password, and access control": "පිවිසුම්, මුරපද සහ ප්‍රවේශ අවසර",
  "Theme & Appearance": "වර්ණ සහ පෙනුම",
  "Colors and interface customization": "අතුරුමුහුණතේ වර්ණ සහ පෙනුම වෙනස් කිරීම",
  "About System": "පද්ධතිය පිළිබඳව",
  "Version, license, and updates": "අනුවාදය, බලපත්‍රය සහ යාවත්කාලීන",
  "Choose a Theme": "වර්ණ තේමාවක් තෝරන්න",
  "Emerald": "තද කොළ",
  "Ocean": "නිල්",
  "Royal": "දම්",
  "Charcoal": "අඟුරු පැහැය",
  "Ruby": "තද රතු",
  "Teal": "නිල් කොළ",
  "Color Customization Panel": "වර්ණ වෙනස් කිරීම",
  "Choose any color using the full spectrum picker, enter a HEX code, or select a quick swatch. Automatic matching keeps the original POS gradient design.": "වර්ණ තේරීමේ මෙවලමෙන් හෝ HEX කේතයක් ඇතුළත් කිරීමෙන් කැමති වර්ණයක් තෝරන්න. සූදානම් වර්ණ ද භාවිත කළ හැකිය. ස්වයංක්‍රීය ගැළපීමෙන් මුල් වර්ණ සැලසුම රැකේ.",
  "Sidebar / Primary Color": "පැති මෙනුවේ ප්‍රධාන වර්ණය",
  "Accent / Active Navigation": "තෝරාගත් මෙනුවේ වර්ණය",
  "Primary Button Color": "ප්‍රධාන බොත්තම් වර්ණය",
  "Top Bar Color": "ඉහළ තීරුවේ වර්ණය",
  "Automatically coordinate button color with accent": "බොත්තම් වර්ණය ස්වයංක්‍රීයව ගළපන්න",
  "Automatically coordinate top bar with sidebar": "ඉහළ තීරුවේ වර්ණය ස්වයංක්‍රීයව ගළපන්න",
  "Quick colors": "සූදානම් වර්ණ",
  "Or use the spectrum picker for any color": "වෙනත් වර්ණයක් තෝරා ගැනීමට වර්ණ මෙවලම භාවිත කරන්න",
  "Open full color spectrum": "සියලු වර්ණ පෙන්වන්න",
  "System Branding": "පද්ධතියේ නම සහ ලාංඡනය",
  "Personalize the name and icon displayed in the POS sidebar. Changes are previewed immediately. Use Save Changes below to apply edits across all sections.": "පැති මෙනුවේ නම සහ ලාංඡනය වෙනස් කරන්න. වෙනස්කම් වහාම දැකගත හැකිය. සියල්ල යෙදීමට පහළින් සුරකින්න.",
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
  "Currency *": "මුදල් ඒකකය *",
  "LKR – Sri Lankan Rupee (Rs.)": "LKR – ශ්‍රී ලංකා රුපියල් (රු.)",
  "Tax (VAT) Rate": "වැට් බදු අනුපාතය",
  "Fiscal Year Start": "මූල්‍ය වර්ෂය ආරම්භ වන මාසය",
  "January": "ජනවාරි",
  "April": "අප්‍රේල්",
  "Store Operating Hours": "ව්‍යාපාරය විවෘත කරන දින",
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
  "This settings section is ready for its dedicated configuration controls and backend integration.": "මෙම අංශයේ සැකසුම් පහසුකම් සහ දත්ත පද්ධතිය සම්බන්ධ කිරීම තවම සිදු කර නැත.",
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
export default function SettingsPage({ language="EN", theme, onSave, onPreview, branding, onBrandingPreview, onBrandingSave }: { language?:"EN"|"SI"; theme: POSTheme; onSave: (theme: POSTheme) => void; onPreview: (theme: POSTheme | null) => void; branding: POSBranding; onBrandingPreview: (branding: POSBranding | null) => void; onBrandingSave: (branding: POSBranding) => void }) {
  const tr=(v:string)=>settingsText(language,v);
  const [brandDraft, setBrandDraft] = useState<POSBranding>(branding);
  const [businessDraft, setBusinessDraft] = useState(() => { try { const stored = window.localStorage.getItem("priyasaman-pos-business-profile"); return stored ? { ...defaultBusinessProfile, ...JSON.parse(stored) as Partial<typeof defaultBusinessProfile> } : defaultBusinessProfile; } catch { return defaultBusinessProfile; } });
  const [hoursDraft, setHoursDraft] = useState<boolean[]>(() => { try { const stored = window.localStorage.getItem("priyasaman-pos-operating-days"); const value: unknown = stored ? JSON.parse(stored) : null; return Array.isArray(value) && value.length === 7 && value.every(v => typeof v === "boolean") ? value : [true,true,true,true,true,true,false]; } catch { return [true,true,true,true,true,true,false]; } });
  const [savedNotice, setSavedNotice] = useState(false);
  const changeBrand = (patch: Partial<POSBranding>) => {
    const next = { ...brandDraft, ...patch };
    setBrandDraft(next);
    setSavedNotice(false);
    onBrandingPreview(next);
  };
  const [section, setSection] = useState<string>("Business Profile");
  const [draft, setDraft] = useState<POSTheme>(theme);
  const [autoButton, setAutoButton] = useState(theme.button === null);
  const [autoHeader, setAutoHeader] = useState(theme.header === null);
  const update = (patch: Partial<POSTheme>) => { setDraft(previous => { const next = { ...previous, ...patch }; if ([next.primary, next.accent, ...(next.button ? [next.button] : []), ...(next.header ? [next.header] : [])].every(validHex)) onPreview(next); return next; }); setSavedNotice(false); };
  const validTheme = [draft.primary, draft.accent, ...(draft.button ? [draft.button] : []), ...(draft.header ? [draft.header] : [])].every(validHex);
  const validBrand = Boolean(brandDraft.displayName.trim()) && brandDraft.displayName.trim().length <= 48;
  const [savedBusiness, setSavedBusiness] = useState(() => { try { const raw = window.localStorage.getItem("priyasaman-pos-business-profile"); return raw ? { ...defaultBusinessProfile, ...JSON.parse(raw) as Partial<typeof defaultBusinessProfile> } : defaultBusinessProfile; } catch { return defaultBusinessProfile; } });
  const [savedHours, setSavedHours] = useState<boolean[]>(() => { try { const raw = window.localStorage.getItem("priyasaman-pos-operating-days"); const v: unknown = raw ? JSON.parse(raw) : null; return Array.isArray(v) && v.length === 7 && v.every(x => typeof x === "boolean") ? v : [true,true,true,true,true,true,false]; } catch { return [true,true,true,true,true,true,false]; } });
  const dirty = JSON.stringify(draft) !== JSON.stringify(theme) || JSON.stringify(brandDraft) !== JSON.stringify(branding) || JSON.stringify(businessDraft) !== JSON.stringify(savedBusiness) || JSON.stringify(hoursDraft) !== JSON.stringify(savedHours);
  useEffect(()=>{if(!dirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  const discardAll = () => { setDraft(theme); setAutoButton(theme.button === null); setAutoHeader(theme.header === null); onPreview(null); setBrandDraft(branding); onBrandingPreview(null); setBusinessDraft(savedBusiness); setHoursDraft([...savedHours]); setSavedNotice(false); };
  const saveAll = () => {
    if (!validTheme || !validBrand || !dirty) return;
    const normalizedBrand = { ...brandDraft, displayName: brandDraft.displayName.trim() };
    onSave(draft);
    onBrandingSave(normalizedBrand);
    setBrandDraft(normalizedBrand);
    setSavedBusiness({ ...businessDraft });
    setSavedHours([...hoursDraft]);
    try {
      window.localStorage.setItem("priyasaman-pos-business-profile", JSON.stringify(businessDraft));
      window.localStorage.setItem("priyasaman-pos-operating-days", JSON.stringify(hoursDraft));
    } catch { /* In-memory settings remain available. */ }
    setSavedNotice(true);
  };
  return <div className="st-page">
    <header className="st-heading"><span className="st-gear">⚙</span><div><h1>{tr("System Settings")}</h1><p>{tr("Configure your POS, business, and system preferences.")}</p></div></header>
    <div className="st-layout">
      <nav className="st-navigation" aria-label={tr("Settings sections")}>{sections.map(([name, description, icon]) => <button key={name} type="button" className={section === name ? "st-nav-item selected" : "st-nav-item"} onClick={() => setSection(name)}><span className="st-nav-icon">{icon}</span><span className="st-nav-label"><strong>{tr(name)}</strong><small>{tr(description)}</small></span><span className="st-nav-arrow">›</span></button>)}</nav>
      <div className="st-content">
        {section === "Theme & Appearance" ? <>
          
          <div className="st-panel"><h3>{tr("Choose a Theme")}</h3><div className="st-presets">{themePresets.map(p => <button type="button" key={p.name} className={"st-preset" + (draft.primary === p.primary && draft.accent === p.accent ? " active" : "")} onClick={() => { update({ primary: p.primary, accent: p.accent, button: null, header: null }); setAutoButton(true); setAutoHeader(true); }}><span className="st-preset-preview" style={{ background: `linear-gradient(165deg, color-mix(in srgb, ${p.primary} 48%, black), color-mix(in srgb, ${p.primary} 83%, black))` }}><i style={{ background: p.accent }} /></span><span>{tr(p.name)}</span></button>)}</div></div>
          <div className="st-panel"><h3>{tr("Color Customization Panel")}</h3><p className="st-hint">{tr("Choose any color using the full spectrum picker, enter a HEX code, or select a quick swatch. Automatic matching keeps the original POS gradient design.")}</p><div className="st-color-grid">
            <ColorField language={language} label={tr("Sidebar / Primary Color")} value={draft.primary} onChange={v => update({ primary: v })} />
            <ColorField language={language} label={tr("Accent / Active Navigation")} value={draft.accent} onChange={v => update({ accent: v })} />
            <div><label className="st-check"><input type="checkbox" checked={autoButton} onChange={e => { setAutoButton(e.target.checked); update({ button: e.target.checked ? null : draft.accent }); }} /> {tr("Automatically coordinate button color with accent")}</label>{!autoButton && <ColorField language={language} label={tr("Primary Button Color")} value={draft.button ?? draft.accent} onChange={v => update({ button: v })} />}</div>
            <div><label className="st-check"><input type="checkbox" checked={autoHeader} onChange={e => { setAutoHeader(e.target.checked); update({ header: e.target.checked ? null : "#e8f3ec" }); }} /> {tr("Automatically coordinate top bar with sidebar")}</label>{!autoHeader && <ColorField language={language} label={tr("Top Bar Color")} value={draft.header ?? "#e8f3ec"} onChange={v => update({ header: v })} />}</div>
          </div></div>
          
        </> : section === "Business Profile" ? <>
          
          <div className="st-panel st-brand-panel">
            <h3>{tr("System Branding")}</h3>
            <p className="st-hint">{tr("Personalize the name and icon displayed in the POS sidebar. Changes are previewed immediately. Use Save Changes below to apply edits across all sections.")}</p>
            <div className="st-brand-fields">
              <label>{tr("POS Display Name")} <input aria-label={tr("POS Display Name")} maxLength={48} value={brandDraft.displayName} onChange={e => changeBrand({ displayName: e.target.value })} placeholder={tr("e.g. Dinith Bakery")} /><SinglishSuggestions enabled={language==="SI"} value={brandDraft.displayName} maxLength={48} onChange={v=>changeBrand({displayName:v})}/></label>
              <label>{tr("Business Category")} <PosDropdown aria-label={tr("Business Category")} value={brandDraft.businessType} onChange={e => changeBrand({ businessType: e.target.value, icon: iconForBusinessType(e.target.value) })}>{businessTypes.map(type => <option key={type} value={type}>{tr(type)}</option>)}</PosDropdown></label>
            </div>

          </div>
          <div className="st-panel"><div className="st-profile-grid"><div><label>{tr("Business Name *")}</label><input value={businessDraft.name} onChange={e => { setBusinessDraft(v => ({ ...v, name: e.target.value })); setSavedNotice(false); }} /><SinglishSuggestions enabled={language==="SI"} value={businessDraft.name} onChange={v=>{setBusinessDraft(old=>({...old,name:v}));setSavedNotice(false);}}/><label>{tr("Business Type")}</label><PosDropdown value={businessDraft.type} onChange={e => { setBusinessDraft(v => ({ ...v, type: e.target.value })); setSavedNotice(false); }}><option value="Retail Store">{tr("Retail Store")}</option><option value="Wholesale">{tr("Wholesale")}</option><option value="Restaurant">{tr("Restaurant")}</option><option value="Other">{tr("Other")}</option></PosDropdown><label>{tr("Phone Number")}</label><input value={businessDraft.phone} onChange={e => { setBusinessDraft(v => ({ ...v, phone: e.target.value })); setSavedNotice(false); }} /><label>{tr("Email")}</label><input value={businessDraft.email} onChange={e => { setBusinessDraft(v => ({ ...v, email: e.target.value })); setSavedNotice(false); }} /><label>{tr("Address")}</label><textarea value={businessDraft.address} onChange={e => { setBusinessDraft(v => ({ ...v, address: e.target.value })); setSavedNotice(false); }} /><SinglishSuggestions enabled={language==="SI"} value={businessDraft.address} onChange={v=>{setBusinessDraft(old=>({...old,address:v}));setSavedNotice(false);}}/></div><div><label>{tr("Business Logo")}</label><div className="st-logo-placeholder">🛒<small>Priyasaman<br/>Super Mart</small></div><label>{tr("Currency *")}</label><PosDropdown value={businessDraft.currency} onChange={e => { setBusinessDraft(v => ({ ...v, currency: e.target.value })); setSavedNotice(false); }}><option value="LKR">{tr("LKR – Sri Lankan Rupee (Rs.)")}</option></PosDropdown><label>{tr("Tax (VAT) Rate")}</label><input type="number" value={businessDraft.vat} onChange={e => { setBusinessDraft(v => ({ ...v, vat: e.target.value })); setSavedNotice(false); }} /><label>{tr("Fiscal Year Start")}</label><PosDropdown value={businessDraft.fiscal} onChange={e => { setBusinessDraft(v => ({ ...v, fiscal: e.target.value })); setSavedNotice(false); }}><option value="January">{tr("January")}</option><option value="April">{tr("April")}</option></PosDropdown></div></div></div>


        </> : section === "POS Preferences" ? <><div className="st-panel"><h3>{tr("Store Operating Hours")}</h3><p className="st-hint">{tr("Configure the days your business operates. Choose operating days, then save with the common Save Changes button.")}</p><div className="st-hours">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((day, i) => <div key={day}><strong>{tr(day)}</strong><input type="checkbox" checked={hoursDraft[i]} onChange={e => { setHoursDraft(previous => previous.map((v, index) => index === i ? e.target.checked : v)); setSavedNotice(false); }}/><small>{tr(hoursDraft[i] ? "08:00 AM – 09:00 PM" : "Closed")}</small></div>)}</div></div></> : <><div className="st-panel"><h3>{tr(section)}</h3><p className="st-hint">{tr("This settings section is ready for its dedicated configuration controls and backend integration.")}</p></div></>}

      </div>
    </div>
    <footer className="st-global-actions">
      <span className="st-save-status" role="status">{tr(dirty ? "Unsaved changes" : savedNotice ? "All changes saved" : "No unsaved changes")}</span>
      <button type="button" className="st-reset" onClick={discardAll} disabled={!dirty}>{tr("Discard Changes")}</button>
      <button type="button" className="st-save" onClick={saveAll} disabled={!dirty || !validTheme || !validBrand}>{tr("Save Changes")}</button>
    </footer>
  </div>;
}
