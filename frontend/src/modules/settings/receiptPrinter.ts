import { previewKey } from "../../retailPreview";
import { browserPrinterChanged, browserPrinterEvents, detectBrowserPrinter, monitorBluetoothPrinter, releaseBluetoothPrinterMonitor, withPrinterDeadline, isBrowserDirect, sampleReceiptCanvas, sendBrowserReceipt, sendBrowserTextTest, type PrinterStage } from "./browserReceiptPrinter";
import { detectDefaultUsbMonitor, defaultUsbMonitorChanged, defaultUsbMonitorStoragePrefix, webUsbPrinterEvents } from "./browserUsbPrinter";
import { statusConnectorStorageKey } from "./localDeviceStatus";
import { getSystemPrinterBridge, printerConnectorChanged, connectorStorageKey, type PrinterBridge } from "./localPrinterConnector";

export type ReceiptPaper = "58mm" | "80mm" | "A4";
export type InstalledPrinter = { name: string; displayName: string; isDefault: boolean };
export type ReceiptPrinterSettings = { deviceName: string; paperSize: ReceiptPaper; copies: number; connection?: string; terminalId?: string; baudRate?: number; usbEnabled?: boolean; bluetoothEnabled?: boolean };
declare global {
  interface Window {
    posPrinter?: PrinterBridge;
  }
}
export const hardwareSettingsKey = previewKey("priyasaman-hardware-settings-v1");
export const hardwareSettingsChanged = "pos:hardware-settings-changed";
export const systemDefaultPrinterConnection = "System default printer";
export const isSystemDefaultPrinter = (connection: unknown) => connection === systemDefaultPrinterConnection;
// Migrate the former combined option without asking users to configure again.
const legacyCombinedConnection = "USB + Bluetooth (Automatic)";
export function receiptConnectionChecks(connection:unknown,usb:unknown,bluetooth:unknown){
  const combined=connection===legacyCombinedConnection;
  return {
    usbEnabled:typeof usb==="boolean"?usb:combined||Boolean(connection&&connection!=="Bluetooth"),
    bluetoothEnabled:typeof bluetooth==="boolean"?bluetooth:combined||connection==="Bluetooth",
  };
}
export function receiptUsbConnection(connection:unknown):string{
  return typeof connection==="string"&&connection!==""&&connection!=="Bluetooth"&&connection!==legacyCombinedConnection?connection:systemDefaultPrinterConnection;
}
export function isDualReceiptPrinter(settings:ReceiptPrinterSettings):boolean{
  const checks=receiptConnectionChecks(settings.connection,settings.usbEnabled,settings.bluetoothEnabled);
  return checks.usbEnabled&&checks.bluetoothEnabled;
}
export type ReceiptPrinterDetection = "connected" | "disconnected" | "unknown";
export function normalizePrinterDetection(state: Awaited<ReturnType<typeof detectBrowserPrinter>>): ReceiptPrinterDetection {
  return state === "detected" ? "connected" : state === "disconnected" || state === "standby" ? "disconnected" : "unknown";
}

// Use the USB method already selected by the operator; never claim a
// Windows-driver device merely to check its physical presence.
async function usbRouteState(settings:ReceiptPrinterSettings):Promise<ReceiptPrinterDetection>{
  if(!settings.terminalId)return "unknown";
  const connection=receiptUsbConnection(settings.connection);
  try {
    if(isBrowserDirect(connection))return normalizePrinterDetection(await detectBrowserPrinter(settings.terminalId,connection));
    if(isSystemDefaultPrinter(connection)||isDualReceiptPrinter(settings)){
      const presence=await withPrinterDeadline(detectDefaultUsbMonitor(settings.terminalId),8000,"USB status check timed out.");
      if(presence!=="connected"||isSystemDefaultPrinter(connection))return presence;
    }
    const bridge=getSystemPrinterBridge();
    if(!bridge||!settings.deviceName)return "unknown";
    const rows=await withPrinterDeadline(bridge.list(),6000,"Unable to detect installed printer.");
    return rows.some(row=>row.name===settings.deviceName)?"connected":"disconnected";
  }catch{return "unknown";}
}
export async function detectAutomaticPrinter(settings:ReceiptPrinterSettings,maintain=false,isActive:()=>boolean=()=>true):Promise<ReceiptPrinterDetection>{
  if(!settings.terminalId)return "unknown";
  const [usb,bluetooth]=await Promise.all([
    usbRouteState(settings),
    maintain?monitorBluetoothPrinter(settings.terminalId,settings.baudRate??9600,isActive):detectBrowserPrinter(settings.terminalId,"Bluetooth")
  ]);
  if(usb==="connected"||bluetooth==="detected")return "connected";
  return usb==="disconnected"||bluetooth==="disconnected"||bluetooth==="standby"?"disconnected":"unknown";
}
// Choose exactly one route before printing; never resend after an uncertain result.
export async function resolveAutomaticReceiptPrinter(settings:ReceiptPrinterSettings):Promise<ReceiptPrinterSettings>{
  if(!isDualReceiptPrinter(settings)||window.posPrinter)return settings;
  if(!settings.terminalId)throw new Error("Select a POS terminal.");
  const usb=await usbRouteState(settings);
  const usbConnection=receiptUsbConnection(settings.connection);
  if(usb==="connected"&&(!isBrowserDirect(usbConnection)||settings.paperSize!=="A4"))return {...settings,connection:usbConnection};
  const bluetooth=await detectBrowserPrinter(settings.terminalId,"Bluetooth");
  if(settings.paperSize!=="A4"&&(bluetooth==="detected"||bluetooth==="standby"))
    return {...settings,connection:"Bluetooth"};
  throw new Error("Neither the USB receipt printer nor the saved Bluetooth printer is available. Connect the printer and try again.");
}

export type WebReceiptConnectionStates={usb:ReceiptPrinterDetection;bluetooth:ReceiptPrinterDetection};
export function combinedReceiptStatus(states:WebReceiptConnectionStates):ReceiptPrinterDetection{
  return states.usb==="connected"||states.bluetooth==="connected"?"connected":states.usb==="disconnected"||states.bluetooth==="disconnected"?"disconnected":"unknown";
}
type PrinterRouteKind=keyof WebReceiptConnectionStates;
type RouteSubscriber={settings:ReceiptPrinterSettings;maintain:boolean;notify:(state:ReceiptPrinterDetection)=>void};
type SharedRoute={subscribe:(subscriber:RouteSubscriber)=>()=>void};
// Header and Device Connection share monitoring for an identical printer route.
// Hardware events run immediately; slower polling is only a missed-event fallback.
const sharedPrinterRoutes=new Map<string,SharedRoute>();
const printerBindingPrefix="priyasaman-receipt-printer-v1:";
function routeKey(settings:ReceiptPrinterSettings,kind:PrinterRouteKind){
  const method=receiptUsbConnection(settings.connection);
  const installed=method!==systemDefaultPrinterConnection&&!isBrowserDirect(method);
  return JSON.stringify([settings.terminalId,kind,kind==="usb"?method:"Bluetooth",kind==="usb"&&installed?settings.deviceName:"",kind==="usb"&&installed?isDualReceiptPrinter(settings):false]);
}
function relevantPrinterStorage(event:StorageEvent){
  return event.key===null||event.key===hardwareSettingsKey||event.key===connectorStorageKey||event.key===statusConnectorStorageKey||event.key.startsWith(printerBindingPrefix)||event.key.startsWith(defaultUsbMonitorStoragePrefix);
}
function subscribePrinterRoute(settings:ReceiptPrinterSettings,kind:PrinterRouteKind,maintain:boolean,notify:(state:ReceiptPrinterDetection)=>void):()=>void{
  const key=routeKey(settings,kind);
  let shared=sharedPrinterRoutes.get(key);
  if(!shared){
    const terminal=settings.terminalId!;
    const listeners=new Set<RouteSubscriber>();
    let state:ReceiptPrinterDetection="unknown",running=false,pending=false,disposed=false;
    let timer:number|undefined;
    let lastStarted=0;
    let missedChecks=0;
    // Hardware events remain prompt. Poll only as a safety net for drivers
    // that fail to emit events; back off when devices stay unavailable.
    const fallbackDelay=()=>state==="connected"?(kind==="usb"?30000:20000):Math.min(15000,3000*2**Math.min(missedChecks-1,3));
    const clear=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;};
    const publish=(value:ReceiptPrinterDetection)=>{
      if(disposed||state===value)return;
      state=value;for(const listener of listeners)listener.notify(state);
    };
    function schedule(delay:number){clear();if(!disposed&&!document.hidden&&listeners.size)timer=window.setTimeout(scan,delay);}
    function scan(){
      clear();
      if(disposed||document.hidden||!listeners.size)return;
      if(running){pending=true;return;}
      running=true;lastStarted=Date.now();
      const preferred=Array.from(listeners).find(listener=>listener.maintain)??listeners.values().next().value!;
      const active=()=>!disposed&&Array.from(listeners).some(listener=>listener.maintain);
      const work=kind==="usb"?usbRouteState(preferred.settings):
        (preferred.maintain?monitorBluetoothPrinter(terminal,preferred.settings.baudRate??9600,active):detectBrowserPrinter(terminal,"Bluetooth")).then(normalizePrinterDetection);
      void work.then(publish,()=>publish("unknown")).finally(()=>{
        running=false;
        if(disposed)return;
        // Coalesce notifications that occurred during a driver query. No tight
        // self-triggered scan loops from a re-created USB device object.
        const retry=pending;pending=false;
        missedChecks=state==="connected"?0:Math.min(missedChecks+1,4);
        schedule(retry?Math.max(150,750-(Date.now()-lastStarted)):fallbackDelay());
      });
    }
    const refresh=()=>{
      if(disposed)return;
      if(document.hidden){clear();return;}
      if(running){pending=true;return;}
      // Preserve the immediate first hardware event, collapse bursts.
      const elapsed=Date.now()-lastStarted;
      if(elapsed<250)schedule(250-elapsed);else scan();
    };
    const storage=(event:StorageEvent)=>{if(relevantPrinterStorage(event))refresh();};
    const focus=()=>{if(Date.now()-lastStarted>=2000)refresh();};
    const serialOnly=kind==="bluetooth"||receiptUsbConnection(settings.connection)==="USB";
    const usbEvents=webUsbPrinterEvents();
    const events=browserPrinterEvents().filter(source=>serialOnly?source!==usbEvents:source===usbEvents);
    const changes=kind==="usb"?[browserPrinterChanged,defaultUsbMonitorChanged,printerConnectorChanged]:[browserPrinterChanged];
    window.addEventListener("focus",focus);
    for(const event of changes)window.addEventListener(event,refresh);
    window.addEventListener("storage",storage);
    for(const source of events){source.addEventListener("connect",refresh);source.addEventListener("disconnect",refresh);}
    document.addEventListener("visibilitychange",refresh);
    shared={subscribe(subscriber){
      const first=!listeners.size;
      listeners.add(subscriber);
      subscriber.notify(state);
      if(first)scan();else if(subscriber.maintain)refresh();
      return ()=>{
        listeners.delete(subscriber);
        if(kind==="bluetooth"&&subscriber.maintain&&!Array.from(listeners).some(listener=>listener.maintain))releaseBluetoothPrinterMonitor(terminal);
        if(listeners.size)return;
        disposed=true;clear();
        for(const event of changes)window.removeEventListener(event,refresh);
        window.removeEventListener("focus",focus);
        window.removeEventListener("storage",storage);
        for(const source of events){source.removeEventListener("connect",refresh);source.removeEventListener("disconnect",refresh);}
        document.removeEventListener("visibilitychange",refresh);
        sharedPrinterRoutes.delete(key);
      };
    }};
    sharedPrinterRoutes.set(key,shared);
  }
  return shared.subscribe({settings,maintain,notify});
}
export function watchWebReceiptConnections(getSettings:()=>ReceiptPrinterSettings,onState:(states:WebReceiptConnectionStates)=>void,maintain=false):()=>void{
  let live=true,signature="";
  let states:WebReceiptConnectionStates={usb:"unknown",bluetooth:"unknown"};
  let subscriptions:(()=>void)[]=[];
  const clear=()=>{for(const stop of subscriptions)stop();subscriptions=[];};
  const configure=()=>{
    if(!live)return;
    const settings=getSettings();
    const checks=receiptConnectionChecks(settings.connection,settings.usbEnabled,settings.bluetoothEnabled);
    const next=JSON.stringify([routeKey(settings,"usb"),settings.terminalId,settings.baudRate??9600,checks]);
    if(next===signature)return;
    signature=next;clear();
    states=checks.usbEnabled||checks.bluetoothEnabled?{usb:"unknown",bluetooth:"unknown"}:{usb:"disconnected",bluetooth:"disconnected"};
    onState(states);
    if(!settings.terminalId)return;
    const notify=(kind:PrinterRouteKind,value:ReceiptPrinterDetection)=>{
      if(live&&states[kind]!==value){states={...states,[kind]:value};onState(states);}
    };
    if(checks.usbEnabled)subscriptions.push(subscribePrinterRoute(settings,"usb",false,value=>notify("usb",value)));
    if(checks.bluetoothEnabled)subscriptions.push(subscribePrinterRoute(settings,"bluetooth",maintain,value=>notify("bluetooth",value)));
  };
  const storage=(event:StorageEvent)=>{if(event.key===null||event.key===hardwareSettingsKey)configure();};
  window.addEventListener(hardwareSettingsChanged,configure);
  window.addEventListener("storage",storage);
  configure();
  return ()=>{live=false;clear();window.removeEventListener(hardwareSettingsChanged,configure);window.removeEventListener("storage",storage);};
}

// Desktop keeps its existing installed-printer queue detection. Browser USB
// and Bluetooth have their own independent physical connection monitor.
export function watchReceiptPrinter(terminalId:string,onState:(state:ReceiptPrinterDetection)=>void):()=>void {
  if(!window.posPrinter)return watchWebReceiptConnections(()=>readReceiptPrinter(terminalId),states=>onState(combinedReceiptStatus(states)),true);
  let live=true,running=false,pending=false;
  let last:ReceiptPrinterDetection="unknown";
  onState(last);
  const publish=(state:ReceiptPrinterDetection)=>{if(live&&state!==last){last=state;onState(state);}};
  const scan=async()=>{
    if(!live||document.hidden)return;
    if(running){pending=true;return;}
    running=true;
    try{
      const settings=readReceiptPrinter(terminalId);
      const bridge=window.posPrinter;
      if(!bridge){publish("unknown");return;}
      if(!isSystemDefaultPrinter(settings.connection)&&!settings.deviceName){publish("unknown");return;}
      const rows=await withPrinterDeadline(bridge.list(),6000,"Unable to detect installed receipt printer.");
      publish(rows.some(row=>isSystemDefaultPrinter(settings.connection)?row.isDefault:row.name===settings.deviceName)?"connected":"disconnected");
    }catch{publish("disconnected");}
    finally{running=false;if(pending&&live){pending=false;void scan();}}
  };
  const refresh=()=>void scan();
  const changes=[hardwareSettingsChanged,printerConnectorChanged,"storage","focus"];
  for(const event of changes)window.addEventListener(event,refresh);
  document.addEventListener("visibilitychange",refresh);
  const timer=window.setInterval(refresh,5000);
  refresh();
  return ()=>{live=false;window.clearInterval(timer);for(const event of changes)window.removeEventListener(event,refresh);document.removeEventListener("visibilitychange",refresh);};
}
export function receiptPaper(value: unknown): ReceiptPaper {
  return value === "58 mm" ? "58mm" : value === "A4" ? "A4" : "80mm";
}
export function receiptCopies(value: unknown): number {
  const copies = Number(value);
  return Number.isInteger(copies) && copies >= 1 && copies <= 3 ? copies : 1;
}
export function readReceiptPrinter(terminalId?: string): ReceiptPrinterSettings {
  try {
    const values = JSON.parse(localStorage.getItem(hardwareSettingsKey) || "{}");
    const key = (field: string) => terminalId + ":receipt:" + field;
    const storedConnection=String(values[key("connection")] ?? "System printer");
    const checks=receiptConnectionChecks(storedConnection,values[key("usbEnabled")],values[key("bluetoothEnabled")]);
    const connection=window.posPrinter?storedConnection===legacyCombinedConnection?systemDefaultPrinterConnection:storedConnection:checks.usbEnabled?receiptUsbConnection(values[key("usbConnection")]??storedConnection):checks.bluetoothEnabled?"Bluetooth":"";
    return { ...checks, deviceName: typeof values[key("device")] === "string" ? values[key("device")] : "",
      paperSize: receiptPaper(values[key("paper")]), copies: receiptCopies(values[key("copies")]),
      connection, terminalId, baudRate: receiptBaudRate(values[key("baudRate")]) };
  } catch {
    return { deviceName: "", paperSize: "80mm", copies: 1 };
  }
}
export function readReceiptAutoPrint(terminalId?: string): boolean {
  try { return JSON.parse(localStorage.getItem(hardwareSettingsKey)||"{}")[terminalId+":receipt:auto"] !== false; }
  catch { return true; }
}
export function receiptBaudRate(value: unknown): number {
  const rate = Number(value);
  return [9600,19200,38400,57600,115200].includes(rate) ? rate : 9600;
}
export async function testReceiptPrinter(settings: ReceiptPrinterSettings, language: "EN" | "SI", graphics = false, onStage?: (stage:PrinterStage)=>void) {
  if (!window.posPrinter && isBrowserDirect(settings.connection)) {
    if (!settings.terminalId) throw new Error("Select a POS terminal.");
    if(graphics)await sendBrowserReceipt(settings.terminalId, settings.connection, sampleReceiptCanvas(settings.paperSize, language), 1, receiptBaudRate(settings.baudRate),onStage);
    else await sendBrowserTextTest(settings.terminalId,settings.connection,settings.paperSize,receiptBaudRate(settings.baudRate),onStage);
    return;
  }
  const bridge=getSystemPrinterBridge();
  if (!bridge)throw new Error("Start and pair the local device connector in Device Connection.");
  if (!settings.deviceName) throw new Error("Select an installed printer first.");
  const si = language === "SI";
  const html = '<div style="text-align:center"><b style="font-size:15px">PRIYASAMAN POS</b><p>' +
    (si ? "මුද්‍රණ පරීක්ෂාව" : "RECEIPT PRINTER TEST") + '</p><p>' + settings.paperSize +
    '</p><hr><div style="border:1px solid #000;padding:5px">0123456789<br>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>සිංහල මුද්‍රණ පරීක්ෂාව</div>' +
    '<p>1 × 100.00</p><hr><b>TOTAL: Rs. 100.00</b><p>TEST ONLY — NOT A SALE</p></div>';
  await bridge.printReceipt({ ...settings, copies: 1, html, styles: "", title: "Receipt printer test" });
}




