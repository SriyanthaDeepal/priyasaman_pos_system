import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Dialog, DialogTitle, DialogContent, DialogActions } from "@mui/material";
import { PrintOutlined, QrCodeOutlined, QrCodeScannerOutlined, PointOfSaleOutlined, MonitorOutlined, ScaleOutlined, CreditCardOutlined, SettingsOutlined, TuneOutlined } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { retailRequest } from "../../retailApi";
import { hardwareSettingsKey, receiptPaper, receiptCopies, testReceiptPrinter, type InstalledPrinter } from "./receiptPrinter";
import { loadBusinessProfile } from "./businessProfile";
import type { SettingsEditor } from "./settingsEditor";

type Field = { key:string; en:string; si:string; options:string[] };
type Preference = [string,string,string,boolean];
type Branch = {name:string;terminal_branchId_list:{id:string;name:string;code:string;active:boolean}[]};
type Values = Record<string,string|boolean>;
const storageKey=hardwareSettingsKey;
const field=(key:string,en:string,si:string,options:string[]):Field=>({key,en,si,options});
const pref=(key:string,en:string,si:string,initial=true):Preference=>[key,en,si,initial];
const connection=(options:string[])=>field("connection","Connection type","සම්බන්ධතා වර්ගය",options);
const device=field("device","Connected device","සම්බන්ධිත උපාංගය",[""]);
const configs=[
 {key:"receipt",en:"Receipt Printer",si:"රිසිට්පත් මුද්‍රණ යන්ත්‍රය",Icon:PrintOutlined,test:"Test print",fields:[connection(["System printer","USB","Bluetooth","Network"]),device,field("paper","Paper size","කඩදාසි ප්‍රමාණය",["80 mm","58 mm","A4"]),field("copies","Receipt copies","රිසිට්පත් පිටපත්",["1","2","3"])],checks:[pref("auto","Automatically print after payment","ගෙවීමෙන් පසු ස්වයංක්‍රීයව මුද්‍රණය"),pref("drawer","Open cash drawer after cash payment","මුදල් ගෙවීමෙන් පසු ලාච්චුව විවෘත කරන්න",false),pref("logo","Print business logo","ව්‍යාපාර ලාංඡනය මුද්‍රණය"),pref("cashier","Print cashier name","මුදල් අයකැමිගේ නම මුද්‍රණය"),pref("discount","Print discount details","වට්ටම් විස්තර මුද්‍රණය"),pref("tax","Print tax breakdown","බදු විස්තර මුද්‍රණය")]},
 {key:"barcodePrinter",en:"Barcode Printer",si:"තීරු කේත මුද්‍රණ යන්ත්‍රය",Icon:QrCodeOutlined,test:"Print test label",fields:[connection(["USB","Bluetooth","Network","System printer"]),device,field("size","Label size","ලේබල් ප්‍රමාණය",["50 × 25 mm","40 × 30 mm","Custom"]),field("dpi","Print resolution","මුද්‍රණ විභේදනය",["203 DPI","300 DPI"])],checks:[pref("name","Print product name","භාණ්ඩ නම මුද්‍රණය"),pref("price","Print selling price","විකුණුම් මිල මුද්‍රණය"),pref("barcode","Print barcode number","තීරු කේත අංකය මුද්‍රණය"),pref("business","Print business name","ව්‍යාපාර නම මුද්‍රණය")]},
 {key:"scanner",en:"Barcode Scanner",si:"තීරු කේත කියවනය",Icon:QrCodeScannerOutlined,test:"Test scanner",fields:[connection(["USB HID","Bluetooth HID","Serial"]),field("device","Scanner","කියවනය",["System keyboard input",""]),field("suffix","Scan suffix","කියවීමේ අවසන් යතුර",["Enter","Tab","None"])],checks:[pref("add","Automatically add scanned product","කියවූ භාණ්ඩය ස්වයංක්‍රීයව එක් කරන්න"),pref("quantity","Increase quantity for repeated scans","නැවත කියවීමේදී ප්‍රමාණය වැඩි කරන්න"),pref("sound","Play sound on successful scan","සාර්ථක කියවීමේදී ශබ්දයක් නිකුත් කරන්න"),pref("unknown","Notify when barcode is not recognized","හඳුනා නොගත් කේත දැනුම් දෙන්න")]},
 {key:"drawer",en:"Cash Drawer",si:"මුදල් ලාච්චුව",Icon:PointOfSaleOutlined,test:"Test cash drawer",fields:[connection(["Receipt printer","USB","Serial"]),device],checks:[pref("cash","Open after cash payment","මුදල් ගෙවීමෙන් පසු විවෘත කරන්න"),pref("refund","Open after authorized cash refund","අනුමත මුදල් ආපසු ගෙවීමෙන් පසු විවෘත කරන්න"),pref("authorize","Require authorization for manual opening","අතින් විවෘත කිරීමට අවසර අවශ්‍යයි"),pref("log","Record manual drawer openings","අතින් විවෘත කිරීම් සටහන් කරන්න")]},
 {key:"display",en:"Customer Display",si:"පාරිභෝගික තිරය",Icon:MonitorOutlined,test:"Test display",fields:[connection(["Secondary monitor","USB","Serial"]),device,field("language","Language","භාෂාව",["English","Sinhala"])],checks:[pref("items","Show purchased products","මිලදී ගත් භාණ්ඩ පෙන්වන්න"),pref("total","Show running total","එකතුව පෙන්වන්න"),pref("discount","Show discounts","වට්ටම් පෙන්වන්න"),pref("payment","Show payment and balance","ගෙවීම සහ ඉතිරිය පෙන්වන්න")]},
 {key:"scale",en:"Weighing Scale",si:"බර මැනීමේ උපකරණය",Icon:ScaleOutlined,test:"Test scale",fields:[connection(["USB","Serial","Bluetooth"]),device,field("unit","Weight unit","බර ඒකකය",["kg","g"]),field("precision","Decimal precision","දශම ස්ථාන",["3","2","1"])],checks:[pref("read","Automatically read weight","බර ස්වයංක්‍රීයව කියවන්න"),pref("stable","Require stable weight before billing","බිල් කිරීමට පෙර ස්ථාවර බර අවශ්‍යයි"),pref("manual","Allow authorized manual weight entry","අවසර සහිත අතින් බර ඇතුළත් කිරීම",false)]},
 {key:"payment",en:"Payment Terminal",si:"ගෙවීම් පර්යන්තය",Icon:CreditCardOutlined,test:"Test connection",fields:[connection(["Network","USB","Serial"]),device,field("mode","Payment mode","ගෙවීම් ක්‍රමය",["Standalone","Integrated"])],checks:[pref("amount","Send payment amount automatically","ගෙවීම් මුදල ස්වයංක්‍රීයව යවන්න",false),pref("confirm","Require payment confirmation","ගෙවීම තහවුරු කිරීම අවශ්‍යයි"),pref("reference","Record payment reference","ගෙවීම් යොමු අංකය සටහන් කරන්න")]}
];
function load():Values {try {const v=JSON.parse(localStorage.getItem(storageKey)||"{}");return v && typeof v==="object" && !Array.isArray(v)?Object.fromEntries(Object.entries(v).filter(([,x])=>typeof x==="string"||typeof x==="boolean")) as Values:{};}catch{return {};}}
export default function HardwareSettings({language,token,terminalId,editorRef,onDirtyChange}:{language:"EN"|"SI";token:string;terminalId:string;editorRef:Ref<SettingsEditor>;onDirtyChange:(dirty:boolean)=>void}){
 const t=(en:string,si:string)=>language==="SI"?si:en;
 const [area,setArea]=useState(0);const [terminal,setTerminal]=useState(terminalId);
 const [terminals,setTerminals]=useState<{id:string;label:string}[]>([]);
 const [saved,setSaved]=useState(load);const [values,setValues]=useState(load);
 const [receipt,setReceipt]=useState(false);
 const [printers,setPrinters]=useState<InstalledPrinter[]>([]);
 const [printerScanned,setPrinterScanned]=useState(false);
 const [detecting,setDetecting]=useState(false);
 const [testing,setTesting]=useState(false);
 const [printerNotice,setPrinterNotice]=useState<{message:string;error:boolean}>();
 const desktop=window.posPrinter;
 async function detectPrinters(){
   if(!desktop||detecting)return;
   setDetecting(true);setPrinterNotice(undefined);
   try{setPrinters(await desktop.list());setPrinterScanned(true);}
   catch(error){setPrinterScanned(false);setPrinterNotice({message:error instanceof Error?error.message:t("Unable to detect printers","මුද්‍රණ යන්ත්‍ර හඳුනාගත නොහැක"),error:true});}
   finally{setDetecting(false);}
 }
 useEffect(()=>{if(area!==0||!desktop)return;let live=true;setDetecting(true);
   void desktop.list().then(rows=>{if(live){setPrinters(rows);setPrinterScanned(true);}}).catch(error=>{if(live){setPrinterScanned(false);setPrinterNotice({message:String(error),error:true});}}).finally(()=>{if(live)setDetecting(false);});
   return()=>{live=false;setDetecting(false);};
 },[area,desktop]);
 const dirty=JSON.stringify(saved)!==JSON.stringify(values);
 useEffect(()=>onDirtyChange(dirty),[dirty,onDirtyChange]);
 useEffect(()=>{let live=true;void retailRequest<Branch[]>("/branches",token).then(rows=>{if(live)setTerminals(rows.flatMap(b=>(b.terminal_branchId_list??[]).filter(x=>x.active).map(x=>({id:x.id,label:x.code+" · "+x.name+" · "+b.name}))));}).catch(()=>{if(live)setTerminals([]);});return()=>{live=false;};},[token]);
 useImperativeHandle(editorRef,()=>({validate(){},async save(){if(!dirty)return;localStorage.setItem(storageKey,JSON.stringify(values));setSaved(values);}}));
 const cfg=configs[area];const Icon=cfg.Icon;const key=(k:string)=>terminal+":"+cfg.key+":"+k;
 const get=(k:string,fallback:string)=>String(values[key(k)]??fallback);
 const set=(k:string,v:string|boolean)=>setValues(p=>({...p,[key(k)]:v}));
 const isReceipt=cfg.key==="receipt";
 const selectedPrinter=get("device","");
 const selectedAvailable=printerScanned && printers.some(p=>p.name===selectedPrinter);
 const transport=get("connection","System printer");
 async function runTest(){
   if(!selectedAvailable||testing)return;
   setTesting(true);setPrinterNotice(undefined);
   try{await testReceiptPrinter({deviceName:selectedPrinter,paperSize:receiptPaper(get("paper","80 mm")),copies:receiptCopies(get("copies","1"))},language);
     setPrinterNotice({message:t("Test sent to printer. Check the printed receipt.","පරීක්ෂණ මුද්‍රණය යවන ලදී. මුද්‍රිත බිල්පත පරීක්ෂා කරන්න."),error:false});}
   catch(error){setPrinterNotice({message:error instanceof Error?error.message:t("Test print failed","පරීක්ෂණ මුද්‍රණය අසාර්ථකයි"),error:true});}
   finally{setTesting(false);}
 }
 const checked=(p:Preference)=>Boolean(values[key(p[0])]??p[3]);
 const check=(p:Preference)=><label key={p[0]} className="st-security-check"><input type="checkbox" checked={checked(p)} disabled={!terminal} onChange={e=>set(p[0],e.target.checked)}/><span>{t(p[1],p[2])}</span></label>;
 const business=loadBusinessProfile();
 const receiptPrefs=[cfg.checks[2],pref("address","Business address","ව්‍යාපාර ලිපිනය"),pref("phone","Contact number","දුරකථන අංකය"),cfg.checks[3],pref("customer","Customer details","පාරිභෝගික විස්තර",false),cfg.checks[4],cfg.checks[5],pref("paymentDetails","Payment details","ගෙවීම් විස්තර")].filter(Boolean);
 const receiptLang=get("receiptLanguage","English");
 const footer=get("footer",t("Thank you for shopping with us!","ඔබට ස්තුතියි!"));
 return <section className="st-panel st-security st-hardware"><section className="st-profile-card st-security-detail">
 <div className="st-hardware-selectors">
 <label className="st-security-field">{t("POS terminal","POS පර්යන්තය")}<PosDropdown compactMenu value={terminal} aria-label={t("POS terminal","POS පර්යන්තය")} onChange={e=>{setTerminal(e.target.value);setPrinterNotice(undefined);}}>{!terminals.some(x=>x.id===terminalId)&&terminalId&&<option value={terminalId}>{t("Current terminal","වත්මන් පර්යන්තය")}</option>}{!terminal&&<option value="">{t("Select terminal","පර්යන්තය තෝරන්න")}</option>}{terminals.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</PosDropdown></label>
 <label className="st-security-field">{t("Hardware category","උපාංග වර්ගය")}<PosDropdown compactMenu value={String(area)} aria-label={t("Hardware category","උපාංග වර්ගය")} onChange={e=>{setArea(Number(e.target.value));setPrinterNotice(undefined);}}>{configs.map((c,i)=><option key={c.key} value={String(i)}>{t(c.en,c.si)}</option>)}</PosDropdown></label>
 </div>
 <div className="st-profile-fields st-security-fields">
 <div className="st-hardware-status"><Icon aria-hidden="true"/><div><strong>{t(cfg.en,cfg.si)}</strong><small role="status">{!isReceipt?t("Connection status unavailable","සම්බන්ධතා තත්ත්වය ලබා ගත නොහැක"):!desktop?t("Open the desktop POS to detect printers","මුද්‍රණ යන්ත්‍ර හඳුනාගැනීමට ඩෙස්ක්ටොප් POS විවෘත කරන්න"):detecting?t("Detecting printers…","මුද්‍රණ යන්ත්‍ර සොයමින්…"):selectedAvailable?t("Installed printer available","ස්ථාපිත මුද්‍රණ යන්ත්‍රය ඇත"):printerScanned&&selectedPrinter?t("Selected printer not found","තෝරාගත් මුද්‍රණ යන්ත්‍රය හමු නොවීය"):printerScanned?t(printers.length+" installed printer(s) found",printers.length+" මුද්‍රණ යන්ත්‍ර හමු විය"):t("Detect installed printers","ස්ථාපිත මුද්‍රණ යන්ත්‍ර සොයන්න")}</small></div><button type="button" className="st-reset" disabled={!isReceipt||!desktop||detecting||testing} onClick={()=>void detectPrinters()}>{detecting&&isReceipt?t("Detecting…","සොයමින්…"):t("Detect devices","උපාංග හඳුනාගන්න")}</button></div>
 <div className="st-security-policy-grid">
 <section className="st-security-policy-group"><h4><SettingsOutlined/>{t("Device Configuration","උපාංග සැකසුම්")}</h4>
 {cfg.fields.map(f=><label className="st-security-field" key={f.key}>{isReceipt&&f.key==="device"?t("Installed printer","ස්ථාපිත මුද්‍රණ යන්ත්‍රය"):t(f.en,f.si)}<PosDropdown compactMenu aria-label={t(f.en,f.si)} disabled={!terminal||testing&&isReceipt||f.key==="device"&&(isReceipt?!desktop||detecting:f.options.length===1)} value={get(f.key,f.options[0])} onChange={e=>{set(f.key,e.target.value);setPrinterNotice(undefined);}}>{isReceipt&&f.key==="device"?[<option key="empty" value="">{t("Select printer","මුද්‍රණ යන්ත්‍රය තෝරන්න")}</option>,selectedPrinter&&!printers.some(p=>p.name===selectedPrinter)?<option key={selectedPrinter} value={selectedPrinter}>{selectedPrinter} · {t("Not detected","හඳුනාගෙන නැත")}</option>:null,...printers.map(p=><option key={p.name} value={p.name}>{p.displayName}{p.isDefault?" · "+t("Default","පෙරනිමි"):""}</option>)]:f.options.map(v=><option key={v} value={v}>{v||t("Select device","උපාංගය තෝරන්න")}</option>)}</PosDropdown></label>)}
 {isReceipt&&<small style={{lineHeight:1.5,color:"var(--pos-text-muted,#526174)"}}>{!desktop?t("Printer detection requires the desktop app. Browser printing uses the system print dialog.","මුද්‍රණ යන්ත්‍ර හඳුනාගැනීමට ඩෙස්ක්ටොප් යෙදුම අවශ්‍යයි."):transport==="Bluetooth"?t("Pair the printer in your operating system and install its printer driver, then detect devices.","මෙහෙයුම් පද්ධතියෙන් Bluetooth සම්බන්ධ කර මුද්‍රණ ධාවකය ස්ථාපනය කර උපාංග සොයන්න."):transport==="USB"?t("Plug in the USB cable and install the printer driver, then detect devices.","USB කේබලය සම්බන්ධ කර මුද්‍රණ ධාවකය ස්ථාපනය කර උපාංග සොයන්න."):t("Select an installed printer. The operating system manages the connection.","ස්ථාපිත මුද්‍රණ යන්ත්‍රයක් තෝරන්න. සම්බන්ධතාව මෙහෙයුම් පද්ධතියෙන් පාලනය වේ.")}</small>}
 {cfg.key==="barcodePrinter"&&get("size","50 × 25 mm")==="Custom"&&<label className="st-security-field">{t("Custom label size (mm)","අභිරුචි ලේබල් ප්‍රමාණය (mm)")}<input value={get("customSize","")} onChange={e=>set("customSize",e.target.value)} placeholder="50 × 25"/></label>}
 <button className="st-reset st-hardware-bottom" type="button" disabled={!isReceipt||!terminal||!desktop||!selectedAvailable||detecting||testing} onClick={()=>void runTest()}>{isReceipt?(testing?t("Sending test…","පරීක්ෂණය යවමින්…"):t("Test print","පරීක්ෂණ මුද්‍රණය")):cfg.test}</button>
 {isReceipt&&printerNotice&&<small role={printerNotice.error?"alert":"status"} style={{lineHeight:1.5,color:printerNotice.error?"#b42318":"var(--pos-primary,#075838)"}}>{printerNotice.message}</small>}</section>
 <section className="st-security-policy-group"><h4><TuneOutlined/>{t("Device Preferences","උපාංග මනාප")}</h4>{cfg.checks.map(check)}
 {cfg.key==="receipt"&&<button type="button" className="st-reset st-hardware-bottom" disabled={!terminal} onClick={()=>setReceipt(true)}>{t("Configure receipt template","රිසිට්පත් ආකෘතිය සකසන්න")}</button>}</section>
 </div></div></section>
 {cfg.key==="receipt"&&<Dialog open={receipt} onClose={()=>setReceipt(false)} fullWidth maxWidth="md"><DialogTitle>{t("Receipt Configuration","රිසිට්පත් සැකසුම්")}</DialogTitle><DialogContent dividers><div className="st-hardware-receipt-grid"><section className="st-security st-security-policy-group"><h4>{t("Receipt Preferences","රිසිට්පත් මනාප")}</h4><label className="st-security-field">{t("Receipt language","රිසිට්පත් භාෂාව")}<PosDropdown value={receiptLang} onChange={e=>set("receiptLanguage",e.target.value)}>{["English","Sinhala","Bilingual"].map(v=><option key={v} value={v}>{v}</option>)}</PosDropdown></label>{receiptPrefs.map(check)}<label className="st-security-field">{t("Footer message","අවසන් පණිවිඩය")}<textarea value={footer} maxLength={200} onChange={e=>set("footer",e.target.value)}/></label></section>
 <div className="st-hardware-receipt-preview"><small>{t("Receipt layout","රිසිට්පත් ආකෘතිය")} · {get("paper","80 mm")}</small><div className="st-hardware-paper">{checked(receiptPrefs[0])&&business.logo&&<img src={business.logo} alt=""/>}<strong>{business.name}</strong>{Boolean(values[key("address")]??true)&&<span>{business.address}</span>}{Boolean(values[key("phone")]??true)&&<span>{business.phone}</span>}<hr/><span>{receiptLang==="English"?"Sales receipt":receiptLang==="Sinhala"?"විකුණුම් රිසිට්පත":"Sales receipt / විකුණුම් රිසිට්පත"}</span><span>INV-00001</span>{Boolean(values[key("cashier")]??true)&&<span>{receiptLang==="Sinhala"?"මුදල් අයකැමි":"Cashier"}: Operator</span>}<hr/>{[["Rice 1kg","250.00"],["Sugar 1kg","280.00"],["Milk Powder","1,150.00"]].map(([n,v])=><div className="st-hardware-receipt-line" key={n}><span>{n}</span><span>{v}</span></div>)}<hr/>{Boolean(values[key("discount")]??true)&&<div className="st-hardware-receipt-line"><span>Discount</span><span>0.00</span></div>}{Boolean(values[key("tax")]??true)&&<div className="st-hardware-receipt-line"><span>Tax</span><span>0.00</span></div>}<div className="st-hardware-receipt-line"><b>Total</b><b>1,680.00</b></div>{Boolean(values[key("paymentDetails")]??true)&&<><div className="st-hardware-receipt-line"><span>Cash</span><span>2,000.00</span></div><div className="st-hardware-receipt-line"><span>Balance</span><span>320.00</span></div></>}<hr/><span>{footer}</span><small>{t("Sample transaction","උදාහරණ ගනුදෙනුව")}</small></div></div></div></DialogContent><DialogActions><button type="button" className="st-reset" onClick={()=>setReceipt(false)}>{t("Done","හරි")}</button></DialogActions></Dialog>}
 </section>;
}
