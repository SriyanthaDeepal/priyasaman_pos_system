import { previewKey } from "../../retailPreview";
import { browserPrinterChanged, browserPrinterEvents, detectBrowserPrinter, monitorBluetoothPrinter, releaseBluetoothPrinterMonitor, withPrinterDeadline, isBrowserDirect, sampleReceiptCanvas, sendBrowserReceipt, sendBrowserTextTest, type PrinterStage } from "./browserReceiptPrinter";
import { statusConnectorConfigured, statusConnectorStorageKey } from "./localDeviceStatus";
import { detectDefaultUsbMonitor, defaultUsbMonitorChanged, defaultUsbMonitorStoragePrefix } from "./browserUsbPrinter";
import { getSystemPrinterBridge, connectorStorageKey, printerConnectorChanged, type PrinterBridge } from "./localPrinterConnector";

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
    const presence=await withPrinterDeadline(detectDefaultUsbMonitor(settings.terminalId),8000,"USB status check timed out.");
    if(presence!=="connected"||isSystemDefaultPrinter(connection))return presence;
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

// Monitor only the saved terminal’s receipt printer. Bluetooth keeps its
// authorized serial link open; no test data or permission prompts are sent.
export function watchReceiptPrinter(terminalId:string,onState:(state:ReceiptPrinterDetection)=>void):()=>void {
  let stopped=false;
  let running=false;
  let pending=false;
  let last:ReceiptPrinterDetection="unknown";
  const deviceRetryTimers=new Set<number>();
  const events=browserPrinterEvents();
  onState(last);
  const publish=(state:ReceiptPrinterDetection)=>{
    if(!stopped&&!pending&&state!==last){last=state;onState(state);}
  };
  async function scan(){
    if(stopped||document.hidden)return;
    if(running){pending=true;return;}
    running=true;
    try {
      const settings=readReceiptPrinter(terminalId);
      if((settings.connection!=="Bluetooth"&&!isDualReceiptPrinter(settings))||window.posPrinter)releaseBluetoothPrinterMonitor(terminalId);
      if(!window.posPrinter&&settings.usbEnabled===false&&settings.bluetoothEnabled===false){publish("disconnected");return;}
      if(isDualReceiptPrinter(settings)&&!window.posPrinter){
        publish(await detectAutomaticPrinter(settings,true,()=>!stopped&&isDualReceiptPrinter(readReceiptPrinter(terminalId))));
        return;
      }
      if(isSystemDefaultPrinter(settings.connection)){
        // Chrome cannot inspect the Windows print queue. A separately authorized USB device
        // can be observed without taking over its driver or sending print data.
        const defaultBridge=window.posPrinter;
        if(!defaultBridge){
          try{publish(await withPrinterDeadline(detectDefaultUsbMonitor(terminalId),8000,"USB status check timed out."));}catch{publish("unknown");}
          return;
        }
        const rows=await withPrinterDeadline(defaultBridge.list(),6000,"Unable to detect default receipt printer.");
        publish(rows.some(row=>row.isDefault)?"connected":"disconnected");return;
      }
      const bridge=window.posPrinter || (!isBrowserDirect(settings.connection)?getSystemPrinterBridge():undefined);
      if(bridge){
        if(!settings.deviceName){publish("unknown");return;}
        const rows=await withPrinterDeadline(bridge.list(),6000,"Unable to detect installed receipt printer.");
        publish(rows.some(row=>row.name===settings.deviceName)?"connected":"disconnected");
      }else if(isBrowserDirect(settings.connection)){
        const state=settings.connection==="Bluetooth"
          ?await monitorBluetoothPrinter(terminalId,settings.baudRate??9600,()=>!stopped&&readReceiptPrinter(terminalId).connection==="Bluetooth")
          :await detectBrowserPrinter(terminalId,settings.connection);
        publish(normalizePrinterDetection(state));
      }else{
        publish(settings.deviceName?"disconnected":"unknown");
      }
    }catch{publish("disconnected");}
    finally {
      running=false;
      if(pending&&!stopped){pending=false;void scan();}
    }
  }
  const refresh=()=>{void scan();};
  // A hardware event can arrive before Chrome finishes enumerating the USB
  // printer. Recheck briefly after the event; no device open, print or prompt.
  const clearDeviceRetries=()=>{
    for(const retry of deviceRetryTimers)window.clearTimeout(retry);
    deviceRetryTimers.clear();
  };
  const onDeviceChange=()=>{
    clearDeviceRetries();
    refresh();
    for(const delay of [150,500,1200,2500]){
      const retry=window.setTimeout(()=>{
        deviceRetryTimers.delete(retry);
        if(!running)refresh();
      },delay);
      deviceRetryTimers.add(retry);
    }
  };
  const onStorage=(event:StorageEvent)=>{if(event.key===null||event.key===hardwareSettingsKey||event.key===connectorStorageKey||event.key===statusConnectorStorageKey||event.key.startsWith("priyasaman-receipt-printer-v1:")||event.key.startsWith(defaultUsbMonitorStoragePrefix))refresh();};
  window.addEventListener(hardwareSettingsChanged,refresh);
  window.addEventListener(printerConnectorChanged,refresh);
  window.addEventListener(browserPrinterChanged,refresh);
  window.addEventListener(defaultUsbMonitorChanged,refresh);
  window.addEventListener("storage",onStorage);
  window.addEventListener("focus",refresh);
  document.addEventListener("visibilitychange",refresh);
  for(const source of events){source.addEventListener("connect",onDeviceChange);source.addEventListener("disconnect",onDeviceChange);}
  const timer=window.setInterval(()=>{if(!running)refresh();},5000);
  // Recover promptly even if Chrome misses a connect event. Only use the
  // fast fallback for browser device monitoring, not native print queues.
  const usbRecoveryTimer=window.setInterval(()=>{
    if(running||window.posPrinter)return;
    const settings=readReceiptPrinter(terminalId);
    const connection=settings.connection;
    if(isDualReceiptPrinter(settings)||(isSystemDefaultPrinter(connection)&&(last!=="connected"||statusConnectorConfigured()))||(isBrowserDirect(connection)&&last!=="connected"))refresh();
  },1000);
  refresh();
  return ()=>{
    stopped=true;
    releaseBluetoothPrinterMonitor(terminalId);
    window.clearInterval(timer);
    window.clearInterval(usbRecoveryTimer);
    clearDeviceRetries();
    window.removeEventListener(hardwareSettingsChanged,refresh);
    window.removeEventListener(printerConnectorChanged,refresh);
    window.removeEventListener(browserPrinterChanged,refresh);
    window.removeEventListener(defaultUsbMonitorChanged,refresh);
    window.removeEventListener("storage",onStorage);
    window.removeEventListener("focus",refresh);
    document.removeEventListener("visibilitychange",refresh);
    for(const source of events){source.removeEventListener("connect",onDeviceChange);source.removeEventListener("disconnect",onDeviceChange);}
  };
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
    const connection=window.posPrinter?storedConnection===legacyCombinedConnection?systemDefaultPrinterConnection:storedConnection:checks.usbEnabled?receiptUsbConnection(storedConnection):checks.bluetoothEnabled?"Bluetooth":"";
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


