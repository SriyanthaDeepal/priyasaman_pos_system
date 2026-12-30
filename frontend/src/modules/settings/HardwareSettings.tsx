import { pairStatusConnector, statusConnectorConfigured, unpairStatusConnector } from "./localDeviceStatus";
import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Dialog, DialogTitle, DialogContent, DialogActions } from "@mui/material";
import { PrintOutlined, QrCodeOutlined, QrCodeScannerOutlined, PointOfSaleOutlined, MonitorOutlined, ScaleOutlined, CreditCardOutlined, SettingsOutlined, TuneOutlined } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { retailRequest } from "../../retailApi";
import { hardwareSettingsKey, hardwareSettingsChanged, receiptPaper, receiptBaudRate, testReceiptPrinter, isSystemDefaultPrinter, systemDefaultPrinterConnection, receiptConnectionChecks, receiptUsbConnection, detectAutomaticPrinter, normalizePrinterDetection, type ReceiptPrinterDetection, type InstalledPrinter } from "./receiptPrinter";
import { browserPrinterChanged, browserPrinterEvents, withPrinterDeadline, browserPrinterLabel, browserPrinterSupported, chooseBrowserPrinter, isBrowserDirect, detectBrowserPrinter, type PrinterStage } from "./browserReceiptPrinter";
import { detectDefaultUsbMonitor, identifyDefaultUsbMonitor, defaultUsbMonitorChanged, webUsbPrinterSupported } from "./browserUsbPrinter";
import { connectorConfigured, getSystemPrinterBridge, pairPrinterConnector, printerConnectorChanged, unpairPrinterConnector } from "./localPrinterConnector";
import { printDocument } from "../../components/common/PrintButton/printDocument";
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
// Normal USB/Windows printing comes first; named installed queues remain an optional connector route.
const receiptConnections=[systemDefaultPrinterConnection,"Bluetooth","USB","USB (WebUSB)","System printer"];
const usbConnections=receiptConnections.filter(value=>value!=="Bluetooth");
function receiptConnectionOption(value:string){return value==="USB (Windows driver)"||value==="Network"?"System printer":value;}
const receiptConnectionLabel=(value:string)=>value===systemDefaultPrinterConnection?"USB / System printer (Default)":value==="System printer"?"Specific installed printer (Connector)":value==="USB"?"USB (Serial / COM only)":value==="USB (WebUSB)"?"USB (Direct WebUSB)":value;
const configs=[
 {key:"receipt",en:"Receipt Printer",si:"රිසිට්පත් මුද්‍රණ යන්ත්‍රය",Icon:PrintOutlined,test:"Test print",fields:[connection(receiptConnections),device,field("paper","Paper size","කඩදාසි ප්‍රමාණය",["80 mm","58 mm","A4"]),field("copies","Receipt copies","රිසිට්පත් පිටපත්",["1","2","3"])],checks:[pref("auto","Automatically print after payment","ගෙවීමෙන් පසු ස්වයංක්‍රීයව මුද්‍රණය"),pref("drawer","Open cash drawer after cash payment","මුදල් ගෙවීමෙන් පසු ලාච්චුව විවෘත කරන්න",false),pref("logo","Print business logo","ව්‍යාපාර ලාංඡනය මුද්‍රණය"),pref("cashier","Print cashier name","මුදල් අයකැමිගේ නම මුද්‍රණය"),pref("discount","Print discount details","වට්ටම් විස්තර මුද්‍රණය"),pref("tax","Print tax breakdown","බදු විස්තර මුද්‍රණය")]},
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
 const [stage,setStage]=useState<PrinterStage|undefined>();
 const [directStatus,setDirectStatus]=useState<ReceiptPrinterDetection>("unknown");
 const [printerNotice,setPrinterNotice]=useState<{message:string;error:boolean}>();
 const nativeDesktop=window.posPrinter;
 const [connectorCode,setConnectorCode]=useState("");
 const [pairing,setPairing]=useState(false);
 const cfg=configs[area];const Icon=cfg.Icon;const key=(k:string)=>terminal+":"+cfg.key+":"+k;
 const get=(k:string,fallback:string)=>String(values[key(k)]??fallback);
 const set=(k:string,v:string|boolean)=>setValues(p=>({...p,[key(k)]:v}));
 const isReceipt=cfg.key==="receipt";
 const selectedPrinter=get("device","");
 const storedTransport=get("connection","");
 const checks=receiptConnectionChecks(storedTransport,values[key("usbEnabled")],values[key("bluetoothEnabled")]);
 const usbMethod=receiptUsbConnection(values[key("usbConnection")]??storedTransport);
 const {usbEnabled,bluetoothEnabled}=checks;
 const webReceipt=isReceipt&&!nativeDesktop;
 const transport=webReceipt?(usbEnabled?usbMethod:bluetoothEnabled?"Bluetooth":""):isReceipt&&nativeDesktop&& !receiptConnections.includes(storedTransport)&&storedTransport?receiptUsbConnection(storedTransport):storedTransport;
 const changeReceiptConnection=(next:string)=>{
   setValues(p=>({...p,[key("connection")]:next,[key("device")]:"",...(webReceipt?{[key("usbConnection")]:next,[key("usbEnabled")]:true,[key("bluetoothEnabled")]:bluetoothEnabled}:{})}));setPrinterNotice(undefined);
 };
 const toggleReceiptConnection=(kind:"USB"|"Bluetooth",enabled:boolean)=>{
   const usb=kind==="USB"?enabled:usbEnabled;
   const bluetooth=kind==="Bluetooth"?enabled:bluetoothEnabled;
   setValues(p=>({...p,[key("usbEnabled")]:usb,[key("bluetoothEnabled")]:bluetooth,[key("usbConnection")]:usbMethod,[key("connection")]:usb?usbMethod:bluetooth?"Bluetooth":""}));
   setPrinterNotice(undefined);
 };
 const systemDefault=isReceipt&&isSystemDefaultPrinter(transport);
 const browserDefault=systemDefault&&!nativeDesktop;
 const automatic=webReceipt&&usbEnabled&&bluetoothEnabled;
 const direct=!nativeDesktop&&isBrowserDirect(transport);
 const desktop=!transport||direct||browserDefault?undefined:getSystemPrinterBridge();
 const webSupported=direct&&isBrowserDirect(transport)&&browserPrinterSupported(transport);
 const [,setBrowserVersion]=useState(0);
 useEffect(()=>{
   const update=()=>setBrowserVersion(v=>v+1);
   window.addEventListener(browserPrinterChanged,update);
   window.addEventListener(printerConnectorChanged,update);
   window.addEventListener(defaultUsbMonitorChanged,update);
   return()=>{window.removeEventListener(browserPrinterChanged,update);window.removeEventListener(printerConnectorChanged,update);window.removeEventListener(defaultUsbMonitorChanged,update);};
 },[]);
 async function identifyBluetooth(manualCom=false){
   if(detecting||!terminal)return;
   setDetecting(true);setPrinterNotice(undefined);
   try{
     await chooseBrowserPrinter(terminal,"Bluetooth",manualCom);
   }catch(error){if(!(error instanceof DOMException&&error.name==="NotFoundError"))setPrinterNotice({message:error instanceof Error?error.message:String(error),error:true});}
   finally{setDetecting(false);}
 }
 async function detectPrinters(manualCom=false){
   if(detecting||!terminal)return;
   if(browserDefault){
     if(!webUsbPrinterSupported())return;
     setDetecting(true);setPrinterNotice(undefined);
     try{await identifyDefaultUsbMonitor(terminal);}
     catch(error){if(!(error instanceof DOMException&&error.name==="NotFoundError"))setPrinterNotice({message:error instanceof Error?error.message:String(error),error:true});}
     finally{setDetecting(false);}
     return;
   }
   if(!direct&&!desktop){setPrinterNotice({message:t("Start and pair the local device connector first.","පළමුව උපාංග සම්බන්ධකය ආරම්භ කර සම්බන්ධ කරන්න."),error:true});return;}
   if(!desktop){
     if(!isBrowserDirect(transport)||!webSupported)return;
     setDetecting(true);setPrinterNotice(undefined);
     try{
       // In the click handler, Chrome shows its own permission/device chooser.
       const label=await chooseBrowserPrinter(terminal,transport,manualCom);
       set("device",label);
       setPrinterNotice({message:t("Printer selected. Save settings to use automatic receipt printing. Test print is optional.","මුද්‍රණ යන්ත්‍රය තෝරා ඇත. ස්වයංක්‍රීය මුද්‍රණය සඳහා සැකසුම් සුරකින්න. පරීක්ෂණ මුද්‍රණය අත්‍යවශ්‍ය නොවේ."),error:false});
     }catch(error){
       if(error instanceof DOMException&&error.name==="NotFoundError"){
         setPrinterNotice({message:t("No printer selected. Pair it in Windows first. If the Bluetooth list is empty, try the outgoing COM port.","මුද්‍රණ යන්ත්‍රයක් තෝරා නැත. Windows තුළ සම්බන්ධ කර නැවත හඳුනාගන්න."),error:false});
       }else if(error instanceof DOMException&&error.name==="SecurityError"){
         setPrinterNotice({message:t("Chrome blocked device access. Open the POS website directly in a Chrome tab over HTTPS, not inside a preview frame.","Chrome උපාංග ප්‍රවේශය අවහිර කළේය. POS වෙබ් අඩවිය HTTPS හරහා Chrome ටැබ් එකක විවෘත කරන්න."),error:true});
       }else{
         setPrinterNotice({message:error instanceof Error?error.message:String(error),error:true});
       }
     }finally{setDetecting(false);}
     return;
   }
   setDetecting(true);setPrinterNotice(undefined);
   try{setPrinters(await desktop.list());setPrinterScanned(true);}
   catch(error){setPrinterScanned(false);setPrinterNotice({message:error instanceof Error?error.message:t("Unable to detect printers","මුද්‍රණ යන්ත්‍ර හඳුනාගත නොහැක"),error:true});}
   finally{setDetecting(false);}
 }
 useEffect(()=>{setPrinters([]);setPrinterScanned(false);if(area!==0||!desktop)return;let live=true,running=false,pending=false;setDetecting(true);
   const check=async()=>{if(!live)return;if(running){pending=true;return;}running=true;
     try{const rows=await withPrinterDeadline(desktop.list(),6000,"Unable to detect installed printers.");if(live&&!pending){setPrinters(rows);setPrinterScanned(true);}}
     catch{if(live&&!pending){setPrinters([]);setPrinterScanned(false);}}
     finally{running=false;if(live){setDetecting(false);if(pending){pending=false;void check();}}}
   };
   const refresh=()=>void check();const events=browserPrinterEvents();
   window.addEventListener("focus",refresh);
   for(const source of events){source.addEventListener("connect",refresh);source.addEventListener("disconnect",refresh);}
   const timer=window.setInterval(refresh,5000);void check();
   return()=>{live=false;window.clearInterval(timer);window.removeEventListener("focus",refresh);for(const source of events){source.removeEventListener("connect",refresh);source.removeEventListener("disconnect",refresh);}setDetecting(false);};
 },[area,desktop]);
 const dirty=JSON.stringify(saved)!==JSON.stringify(values);
 useEffect(()=>onDirtyChange(dirty),[dirty,onDirtyChange]);
 useEffect(()=>{let live=true;void retailRequest<Branch[]>("/branches",token).then(rows=>{if(live)setTerminals(rows.flatMap(b=>(b.terminal_branchId_list??[]).filter(x=>x.active).map(x=>({id:x.id,label:x.code+" · "+x.name+" · "+b.name}))));}).catch(()=>{if(live)setTerminals([]);});return()=>{live=false;};},[token]);
 useImperativeHandle(editorRef,()=>({validate(){},async save(){if(!dirty)return;localStorage.setItem(storageKey,JSON.stringify(values));setSaved(values);window.dispatchEvent(new Event(hardwareSettingsChanged));}}));
 const selectedAvailable=printerScanned && printers.some(p=>p.name===selectedPrinter);
 useEffect(()=>{
   setDirectStatus("unknown");
   if(!isReceipt||!terminal||(!automatic&&!browserDefault&&(!webSupported||!isBrowserDirect(transport))))return;
   let live=true,running=false,pending=false;
   const check=async()=>{
     if(!live)return;if(running){pending=true;return;}running=true;
     try{
       const result=automatic?await detectAutomaticPrinter({terminalId:terminal,connection:transport,deviceName:selectedPrinter,paperSize:receiptPaper(get("paper","80 mm")),copies:1,baudRate:receiptBaudRate(get("baudRate","9600")),usbEnabled,bluetoothEnabled}):browserDefault?await withPrinterDeadline(detectDefaultUsbMonitor(terminal),8000,"USB status check timed out."):isBrowserDirect(transport)?normalizePrinterDetection(await detectBrowserPrinter(terminal,transport)):"unknown";
       if(live&&!pending)setDirectStatus(result);
     }catch{if(live&&!pending)setDirectStatus("unknown");}
     finally{running=false;if(pending&&live){pending=false;void check();}}
   };
   const refresh=()=>void check();const events=browserPrinterEvents();
   window.addEventListener(browserPrinterChanged,refresh);
   window.addEventListener(defaultUsbMonitorChanged,refresh);
   window.addEventListener("focus",refresh);
   for(const source of events){source.addEventListener("connect",refresh);source.addEventListener("disconnect",refresh);}
   const timer=window.setInterval(()=>{if(!running)refresh();},browserDefault||automatic?1000:5000);void check();
   return()=>{live=false;window.clearInterval(timer);window.removeEventListener(browserPrinterChanged,refresh);window.removeEventListener(defaultUsbMonitorChanged,refresh);window.removeEventListener("focus",refresh);for(const source of events){source.removeEventListener("connect",refresh);source.removeEventListener("disconnect",refresh);}};
 },[isReceipt,webSupported,browserDefault,automatic,terminal,transport,selectedPrinter]);
 const browserLabel=direct&&isBrowserDirect(transport)?browserPrinterLabel(terminal,transport):undefined;
 const paper=receiptPaper(get("paper","80 mm"));
 const connectionStatus:ReceiptPrinterDetection=!isReceipt||!transport||detecting?"unknown":browserDefault||direct||automatic?directStatus:systemDefault?(printerScanned?(printers.some(p=>p.isDefault)?"connected":"disconnected"):"unknown"):selectedAvailable?"connected":printerScanned&&selectedPrinter?"disconnected":"unknown";
 const statusLabel=connectionStatus==="connected"?t("Connected","සම්බන්ධයි"):connectionStatus==="disconnected"?t("Disconnected","සම්බන්ධ නැත"):t("Not checked","පරීක්ෂා කර නැත");
 const canTest=Boolean(terminal&&transport)&&(automatic?(directStatus==="connected"||Boolean(browserPrinterLabel(terminal,"Bluetooth"))&&paper!=="A4"):systemDefault?(browserDefault||printers.some(p=>p.isDefault)):direct?Boolean(browserLabel)&&paper!=="A4":Boolean(desktop)&&selectedAvailable);
 async function pairConnector(){
   if(pairing||!connectorCode.trim())return;
   setPairing(true);setPrinterNotice(undefined);
   try{
     if(browserDefault){await pairStatusConnector(connectorCode);setConnectorCode("");return;}
     const rows=await pairPrinterConnector(connectorCode);
     setConnectorCode("");setPrinters(rows);setPrinterScanned(true);
     setPrinterNotice({message:t("Connector paired. Select the installed printer and save settings.","සම්බන්ධකය යුගල කර ඇත. මුද්‍රණ යන්ත්‍රය තෝරා සැකසුම් සුරකින්න."),error:false});
   }catch(error){setPrinterNotice({message:error instanceof Error?error.message:String(error),error:true});}
   finally{setPairing(false);}
 }
 async function runTest(connectionOnly=false){
   if(!canTest||testing)return;
   setTesting(true);setStage("connecting");setPrinterNotice(undefined);
   try{
     const settings={deviceName:systemDefault?"":selectedPrinter,paperSize:paper,copies:1,connection:transport,terminalId:terminal,...(webReceipt?checks:{}),baudRate:receiptBaudRate(get("baudRate","9600"))};
     if(connectionOnly)await testReceiptPrinter(settings,language,false,setStage);
     else await printDocument({content:sampleReceipt,documentTitle:"Receipt test - sample",paperSize:paper,receiptPrinter:settings,onStage:setStage});
     setPrinterNotice({message:browserDefault||automatic?t("Print request completed. Check the paper; Chrome cannot confirm printing or cancellation.","මුද්‍රණ ඉල්ලීම අවසන්. බිල්පත පරීක්ෂා කරන්න. Chrome මඟින් මුද්‍රණය තහවුරු කළ නොහැක."):t("Data sent. Check the paper before printing again.","පරීක්ෂණ මුද්‍රණය යවන ලදී. මුද්‍රිත බිල්පත පරීක්ෂා කරන්න."),error:false});}
   catch(error){setPrinterNotice({message:error instanceof Error?error.message:t("Test print failed","පරීක්ෂණ මුද්‍රණය අසාර්ථකයි"),error:true});}
   finally{setTesting(false);setStage(undefined);}
 }
 const testingLabel=stage==="connecting"?t("Connecting to printer…","මුද්‍රණ යන්ත්‍රයට සම්බන්ධ වෙමින්…"):stage==="sending"?t("Sending data…","දත්ත යවමින්…"):stage==="closing"?t("Finishing print…","මුද්‍රණය අවසන් කරමින්…"):t("Sending receipt…","බිල්පත යවමින්…");
 const checked=(p:Preference)=>Boolean(values[key(p[0])]??p[3]);
 const check=(p:Preference)=><label key={p[0]} className="st-security-check"><input type="checkbox" checked={checked(p)} disabled={!terminal} onChange={e=>set(p[0],e.target.checked)}/><span>{t(p[1],p[2])}</span></label>;
 const business=loadBusinessProfile();
 const receiptPrefs=[cfg.checks[2],pref("address","Business address","ව්‍යාපාර ලිපිනය"),pref("phone","Contact number","දුරකථන අංකය"),cfg.checks[3],pref("customer","Customer details","පාරිභෝගික විස්තර",false),cfg.checks[4],cfg.checks[5],pref("paymentDetails","Payment details","ගෙවීම් විස්තර")].filter(Boolean);
 const receiptLang=get("receiptLanguage","English");
 const footer=get("footer",t("Thank you for shopping with us!","ඔබට ස්තුතියි!"));
 const sampleLine=(label:string,amount:string,bold=false)=><div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:5,fontWeight:bold?700:400}}><span style={{minWidth:0}}>{label}</span><span style={{whiteSpace:"nowrap"}}>{amount}</span></div>;
 const sampleRule=<hr style={{width:"100%",border:0,borderTop:"1px dashed #555",margin:"4px 0"}}/>;
 const sampleLabel=(en:string,si:string)=>receiptLang==="Sinhala"?si:receiptLang==="Bilingual"?en+" / "+si:en;
 // The preview and every full test print use this exact same sample component.
 // Inline styles work in Chromium raster capture, Electron and system printing.
 const sampleReceipt=isReceipt?<div style={{display:"flex",flexDirection:"column",gap:5,width:"100%",boxSizing:"border-box",padding:0,background:"#fff",color:"#000",fontFamily:'"Courier New","Nirmala UI",monospace',fontSize:paper==="58mm"?13:14,lineHeight:1.4,overflowWrap:"anywhere"}}>
   {checked(receiptPrefs[0])&&business.logo&&<img src={business.logo} alt={business.name} style={{display:"block",maxWidth:92,maxHeight:62,width:"auto",height:"auto",objectFit:"contain",alignSelf:"center"}}/>}
   <strong style={{textAlign:"center"}}>{business.name}</strong>
   {Boolean(values[key("address")]??true)&&business.address&&<span style={{textAlign:"center",whiteSpace:"pre-line"}}>{business.address}</span>}
   {Boolean(values[key("phone")]??true)&&business.phone&&<span style={{textAlign:"center"}}>{business.phone}</span>}
   {sampleRule}<span style={{textAlign:"center"}}>{sampleLabel("Sales receipt","විකුණුම් බිල්පත")}</span><span style={{textAlign:"center"}}>INV-00001</span>
   {Boolean(values[key("cashier")]??true)&&<span style={{textAlign:"center"}}>{sampleLabel("Cashier","මුදල් අයකැමි")}: Operator</span>}
   {Boolean(values[key("customer")]??false)&&<span style={{textAlign:"center"}}>{sampleLabel("Customer","පාරිභෝගිකයා")}: Walk-in</span>}
   {sampleRule}{[["Rice 1kg","සහල් 1kg","250.00"],["Sugar 1kg","සීනි 1kg","280.00"],["Milk Powder","කිරිපිටි","1,150.00"]].map(([en,si,v])=><div key={en}>{sampleLine(sampleLabel(en,si),v)}</div>)}
   {sampleRule}{Boolean(values[key("discount")]??true)&&sampleLine(sampleLabel("Discount","වට්ටම"),"0.00")}
   {Boolean(values[key("tax")]??true)&&sampleLine(sampleLabel("Tax","බදු"),"0.00")}
   {sampleLine(sampleLabel("Total","එකතුව"),"1,680.00",true)}
   {Boolean(values[key("paymentDetails")]??true)&&<>{sampleLine(sampleLabel("Cash","මුදල්"),"2,000.00")}{sampleLine(sampleLabel("Balance","ඉතිරිය"),"320.00")}</>}
   {sampleRule}<span style={{textAlign:"center",whiteSpace:"pre-line"}}>{footer}</span><small style={{textAlign:"center",fontSize:paper==="58mm"?11:12}}>{sampleLabel("Sample transaction","උදාහරණ ගනුදෙනුව")} · TEST ONLY</small>
 </div>:null;
 return <section className="st-panel st-security st-hardware"><section className="st-profile-card st-security-detail">
 <div className="st-hardware-selectors">
 <label className="st-security-field">{t("POS terminal","POS පර්යන්තය")}<PosDropdown compactMenu value={terminal} aria-label={t("POS terminal","POS පර්යන්තය")} disabled={detecting||testing} onChange={e=>{setTerminal(e.target.value);setPrinterNotice(undefined);}}>{!terminals.some(x=>x.id===terminalId)&&terminalId&&<option value={terminalId}>{t("Current terminal","වත්මන් පර්යන්තය")}</option>}{!terminal&&<option value="">{t("Select terminal","පර්යන්තය තෝරන්න")}</option>}{terminals.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</PosDropdown></label>
 <label className="st-security-field">{t("Hardware category","උපාංග වර්ගය")}<PosDropdown compactMenu value={String(area)} aria-label={t("Hardware category","උපාංග වර්ගය")} disabled={detecting||testing} onChange={e=>{setArea(Number(e.target.value));setPrinterNotice(undefined);}}>{configs.map((c,i)=><option key={c.key} value={String(i)}>{t(c.en,c.si)}</option>)}</PosDropdown></label>
 </div>
 <div className="st-profile-fields st-security-fields">
 <div className="st-hardware-status"><Icon aria-hidden="true"/><div><strong>{t(cfg.en,cfg.si)}</strong><small role="status">{statusLabel}</small></div>{automatic?<div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="st-reset" disabled={!terminal||detecting||testing||(browserDefault?!webUsbPrinterSupported():!desktop&&!webSupported)} onClick={()=>void detectPrinters()}>{t("Identify USB","USB හඳුනාගන්න")}</button><button type="button" className="st-reset" disabled={!terminal||detecting||testing||!browserPrinterSupported("Bluetooth")} onClick={()=>void identifyBluetooth()}>{t("Identify Bluetooth","Bluetooth හඳුනාගන්න")}</button></div>:Boolean(transport)&&<button type="button" className="st-reset" disabled={!isReceipt||!terminal||(browserDefault?!webUsbPrinterSupported():!desktop&&!webSupported)||detecting||testing||pairing} onClick={()=>void detectPrinters()}>{detecting&&isReceipt?t("Detecting…","සොයමින්…"):t("Identify devices","උපාංග හඳුනාගන්න")}</button>}</div>
 <div className="st-security-policy-grid">
 <section className="st-security-policy-group"><h4><SettingsOutlined/>{t("Device Configuration","උපාංග සැකසුම්")}</h4>
 {webReceipt?<div className="st-security-field"><span>{t("Connection type","සම්බන්ධතා වර්ගය")}</span><div style={{display:"flex",gap:24,flexWrap:"wrap"}}>
 <label className="st-security-check"><input type="checkbox" checked={usbEnabled} disabled={!terminal||detecting||testing||pairing} onChange={e=>toggleReceiptConnection("USB",e.target.checked)}/><span>USB</span></label>
 <label className="st-security-check"><input type="checkbox" checked={bluetoothEnabled} disabled={!terminal||detecting||testing||pairing} onChange={e=>toggleReceiptConnection("Bluetooth",e.target.checked)}/><span>Bluetooth</span></label>
 </div>{usbEnabled&&<label className="st-security-field">{t("USB method","USB ක්‍රමය")}<PosDropdown compactMenu aria-label={t("USB method","USB ක්‍රමය")} value={receiptConnectionOption(usbMethod)} disabled={!terminal||detecting||testing||pairing} onChange={e=>changeReceiptConnection(e.target.value)}>{usbConnections.map(value=><option key={value} value={value}>{receiptConnectionLabel(value)}</option>)}</PosDropdown></label>}</div>:isReceipt&&<label className="st-security-field">{t("Connection type","සම්බන්ධතා වර්ගය")}<PosDropdown compactMenu aria-label={t("Connection type","සම්බන්ධතා වර්ගය")} disabled={!terminal||detecting||testing||pairing} value={receiptConnectionOption(transport)} onChange={e=>changeReceiptConnection(e.target.value)}><option value="" disabled>{t("Select connection","සම්බන්ධතාව තෝරන්න")}</option>{receiptConnections.map(value=><option key={value} value={value}>{receiptConnectionLabel(value)}</option>)}</PosDropdown></label>}

 {isReceipt&&!nativeDesktop&&((Boolean(transport)&&!direct&&!systemDefault&&!automatic&&!desktop)||transport==="USB (WebUSB)"||transport==="USB")&&<button type="button" className="st-reset" disabled={!terminal||detecting||testing||pairing} onClick={()=>changeReceiptConnection(systemDefaultPrinterConnection)}>{t("Use normal USB / Windows printer","සාමාන්‍ය USB / Windows මුද්‍රණ යන්ත්‍රය භාවිත කරන්න")}</button>}
 {!nativeDesktop&&isReceipt&&Boolean(transport)&&!direct&&<div style={{display:"flex",flexDirection:"column",gap:8}}>
   <label className="st-security-field">{t("Local device connector","උපාංග සම්බන්ධකය")}<input type="password" autoComplete="off" value={connectorCode} disabled={pairing||testing} placeholder={(browserDefault?statusConnectorConfigured():connectorConfigured())?t("Paired · enter new code to reconnect","යුගල කර ඇත"):t("Pairing code from connector","සම්බන්ධකයේ යුගල කේතය")} onChange={e=>setConnectorCode(e.target.value)}/></label>
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="st-reset" type="button" disabled={pairing||testing||!connectorCode.trim()} onClick={()=>void pairConnector()}>{pairing?t("Pairing…","සම්බන්ධ වෙමින්…"):t("Pair connector","සම්බන්ධකය යුගල කරන්න")}</button>{(browserDefault?statusConnectorConfigured():connectorConfigured())&&<button className="st-reset" type="button" disabled={pairing||testing||detecting} onClick={()=>{if(browserDefault)unpairStatusConnector();else{unpairPrinterConnector();setPrinters([]);setPrinterScanned(false);}setConnectorCode("");}}>{t("Unpair","යුගල කිරීම ඉවත් කරන්න")}</button>}</div>
   {!browserDefault&&<small>{t("Start Priyasaman Device Connector on this PC, then enter its code once. Chrome may ask for local network access.","මෙම පරිගණකයේ උපාංග සම්බන්ධකය ආරම්භ කර කේතය එක් වරක් ඇතුළත් කරන්න.")}</small>}
 </div>}
 {cfg.fields.filter(f=>!isReceipt||f.key!=="connection").map(f=>systemDefault&&f.key==="device"?<label className="st-security-field" key={f.key}>{t("Printer","මුද්‍රණ යන්ත්‍රය")}<input readOnly value={browserDefault?t("Windows default printer","Windows පෙරනිමි මුද්‍රණ යන්ත්‍රය"):printers.find(p=>p.isDefault)?.displayName??t("Default printer not detected","පෙරනිමි මුද්‍රණ යන්ත්‍රය හමු නොවීය")} /></label>:browserDefault&&f.key==="copies"?<label className="st-security-field" key={f.key}>{t(f.en,f.si)}<input readOnly value={t("System print defaults","පද්ධතියේ පෙරනිමි මුද්‍රණ සැකසුම්")} /></label>:isReceipt&&f.key==="device"&&direct?<label className="st-security-field" key={f.key}>{t("Browser printer","බ්‍රවුසර මුද්‍රණ යන්ත්‍රය")}<input readOnly value={direct?(browserLabel??t("Identify device first","පළමුව උපාංගය හඳුනාගන්න")):t("Choose in print dialog","මුද්‍රණ කවුළුවෙන් තෝරන්න")} aria-label={t("Browser printer","බ්‍රවුසර මුද්‍රණ යන්ත්‍රය")}/></label>:<label className="st-security-field" key={f.key}>{isReceipt&&f.key==="device"?t("Installed printer","ස්ථාපිත මුද්‍රණ යන්ත්‍රය"):t(f.en,f.si)}<PosDropdown compactMenu aria-label={t(f.en,f.si)} disabled={!terminal||(testing||detecting)&&isReceipt||f.key==="device"&&(isReceipt?!desktop||detecting:f.options.length===1)} value={get(f.key,f.options[0])} onChange={e=>{set(f.key,e.target.value);setPrinterNotice(undefined);}}>{isReceipt&&f.key==="device"?[<option key="empty" value="">{t("Select printer","මුද්‍රණ යන්ත්‍රය තෝරන්න")}</option>,selectedPrinter&&!printers.some(p=>p.name===selectedPrinter)?<option key={selectedPrinter} value={selectedPrinter}>{selectedPrinter} · {t("Not detected","හඳුනාගෙන නැත")}</option>:null,...printers.map(p=><option key={p.name} value={p.name}>{p.displayName}{p.isDefault?" · "+t("Default","පෙරනිමි"):""}</option>)]:f.options.map(v=><option key={v} value={v}>{isReceipt&&f.key==="connection"&&v==="USB"?"USB (Serial / COM)":isReceipt&&f.key==="connection"&&isSystemDefaultPrinter(v)?t("System default printer","පද්ධතියේ පෙරනිමි මුද්‍රණ යන්ත්‍රය"):v||t("Select device","උපාංගය තෝරන්න")}</option>)}</PosDropdown></label>)}
 {isReceipt&&direct&&transport==="USB"&&<label className="st-security-field">{t("Serial baud rate","සීරියල් දත්ත වේගය")}<PosDropdown compactMenu value={String(receiptBaudRate(get("baudRate","9600")))} disabled={!terminal||detecting||testing} onChange={e=>set("baudRate",e.target.value)}>{["9600","19200","38400","57600","115200"].map(v=><option key={v} value={v}>{v}</option>)}</PosDropdown></label>}
 {isReceipt&&Boolean(transport)&&!automatic&&<small style={{lineHeight:1.5,color:"var(--pos-text-muted,#526174)"}}>{browserDefault?t("Set the physical printer as the Windows default and set its paper size. For automatic printing without the Chrome dialog, enable Chrome silent printing (Chrome 144+). Test print is available without a connector. Chrome controls the destination and copies.","Windows පෙරනිමි මුද්‍රණ යන්ත්‍රය සහ කඩදාසි ප්‍රමාණය සකසන්න. කවුළුවකින් තොරව මුද්‍රණයට Chrome 144+ silent printing සක්‍රීය කරන්න. සම්බන්ධකයක් නොමැතිව පරීක්ෂණ මුද්‍රණය කළ හැක."):systemDefault?t("The operating system default printer is used automatically.","පද්ධතියේ පෙරනිමි මුද්‍රණ යන්ත්‍රය ස්වයංක්‍රීයව භාවිත වේ."):!desktop?(transport==="Bluetooth"?t("Pair in Windows, then identify the Bluetooth SPP printer. If absent, select its outgoing COM port. Save settings once. Test print is optional. BLE-only models need their specific protocol.","මුද්‍රණ යන්ත්‍රය Windows සමඟ සම්බන්ධ කර සීරියල් (SPP) පෝට් එක තෝරන්න. අනුකූල ESC/POS මුද්‍රණ යන්ත්‍ර සඳහාය. සැකසුම් සුරකින්න. පරීක්ෂණ මුද්‍රණය අත්‍යවශ්‍ය නොවේ."):transport==="USB"?t("Connect an ESC/POS printer with a USB serial/COM interface and select its port. For standard USB printers installed in Windows, select USB / System printer (Default).","USB සීරියල්/COM සහිත ESC/POS මුද්‍රණ යන්ත්‍රය සම්බන්ධ කර පෝට් එක තෝරන්න. සාමාන්‍ය USB මුද්‍රණයට USB / System printer (Default) තෝරන්න."):transport==="USB (WebUSB)"?t("Direct WebUSB requires a compatible ESC/POS printer with a printer-class USB interface. If Windows owns the device, use System default printer or USB (Windows driver).","WebUSB සඳහා අනුකූල ESC/POS මුද්‍රණ යන්ත්‍රයක් අවශ්‍යයි. Windows ධාවකය භාවිත කරන්නේ නම් USB / System printer (Default) තෝරන්න."):t("Start and pair the local connector to select installed printers and print directly.","ස්ථාපිත මුද්‍රණ යන්ත්‍ර තෝරා ගැනීමට දේශීය සම්බන්ධකය යුගල කරන්න.")):transport==="Bluetooth"?t("Pair the printer in your operating system and install its printer driver, then detect devices.","මෙහෙයුම් පද්ධතියෙන් Bluetooth සම්බන්ධ කර මුද්‍රණ ධාවකය ස්ථාපනය කර උපාංග සොයන්න."):transport==="USB"?t("Plug in the USB cable and install the printer driver, then detect devices.","USB කේබලය සම්බන්ධ කර මුද්‍රණ ධාවකය ස්ථාපනය කර උපාංග සොයන්න."):t("Select an installed printer. The operating system manages the connection.","ස්ථාපිත මුද්‍රණ යන්ත්‍රයක් තෝරන්න. සම්බන්ධතාව මෙහෙයුම් පද්ධතියෙන් පාලනය වේ.")}</small>}
 {cfg.key==="barcodePrinter"&&get("size","50 × 25 mm")==="Custom"&&<label className="st-security-field">{t("Custom label size (mm)","අභිරුචි ලේබල් ප්‍රමාණය (mm)")}<input value={get("customSize","")} onChange={e=>set("customSize",e.target.value)} placeholder="50 × 25"/></label>}
 <button className="st-reset st-hardware-bottom" type="button" disabled={!isReceipt||!canTest||detecting||testing} onClick={()=>void runTest()}>{isReceipt?(testing?testingLabel:t("Test print","පරීක්ෂණ මුද්‍රණය")):cfg.test}</button>
 {isReceipt&&automatic&&<button type="button" className="st-reset" disabled={!terminal||detecting||testing||!browserPrinterSupported("Bluetooth")} onClick={()=>void identifyBluetooth(true)}>{t("Choose Bluetooth COM port","Bluetooth COM පෝට් එක තෝරන්න")}</button>}
 {isReceipt&&direct&&!automatic&&<div style={{display:"flex",flexWrap:"wrap",gap:8}}>
 {transport==="Bluetooth"&&<button className="st-reset" type="button" disabled={!terminal||!webSupported||detecting||testing} onClick={()=>void detectPrinters(true)}>{t("Choose outgoing COM port","COM පෝට් එක තෝරන්න")}</button>}
 <button className="st-reset" type="button" disabled={!canTest||detecting||testing} onClick={()=>void runTest(true)}>{t("Test connection (text)","සම්බන්ධතා පරීක්ෂාව")}</button>
 </div>}
 {isReceipt&&printerNotice&&<small role={printerNotice.error?"alert":"status"} style={{lineHeight:1.5,color:printerNotice.error?"#b42318":"var(--pos-primary,#075838)"}}>{printerNotice.message}</small>}</section>
 <section className="st-security-policy-group"><h4><TuneOutlined/>{t("Device Preferences","උපාංග මනාප")}</h4>{cfg.checks.map(check)}
 {cfg.key==="receipt"&&<button type="button" className="st-reset st-hardware-bottom" disabled={!terminal} onClick={()=>setReceipt(true)}>{t("Configure receipt template","රිසිට්පත් ආකෘතිය සකසන්න")}</button>}</section>
 </div></div></section>
 {cfg.key==="receipt"&&<Dialog open={receipt} onClose={()=>setReceipt(false)} fullWidth maxWidth="md"><DialogTitle>{t("Receipt Configuration","රිසිට්පත් සැකසුම්")}</DialogTitle><DialogContent dividers><div className="st-hardware-receipt-grid"><section className="st-security st-security-policy-group"><h4>{t("Receipt Preferences","රිසිට්පත් මනාප")}</h4><label className="st-security-field">{t("Receipt language","රිසිට්පත් භාෂාව")}<PosDropdown value={receiptLang} onChange={e=>set("receiptLanguage",e.target.value)}>{["English","Sinhala","Bilingual"].map(v=><option key={v} value={v}>{v}</option>)}</PosDropdown></label>{receiptPrefs.map(check)}<label className="st-security-field">{t("Footer message","අවසන් පණිවිඩය")}<textarea value={footer} maxLength={200} onChange={e=>set("footer",e.target.value)}/></label></section>
 <div className="st-hardware-receipt-preview"><small>{t("Receipt layout","රිසිට්පත් ආකෘතිය")} · {get("paper","80 mm")}</small><div className="st-hardware-paper">{sampleReceipt}</div></div></div></DialogContent><DialogActions><button type="button" className="st-reset" disabled={!canTest||detecting||testing} onClick={()=>void runTest()}>{testing?testingLabel:t("Test print","පරීක්ෂණ මුද්‍රණය")}</button><button type="button" className="st-reset" onClick={()=>setReceipt(false)}>{t("Done","හරි")}</button></DialogActions></Dialog>}
 </section>;
}

