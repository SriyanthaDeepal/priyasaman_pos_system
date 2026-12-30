import { previewKey } from "../../retailPreview";
import type { BrowserPrinterAvailability, PrinterStage } from "./browserReceiptPrinter";
import { isBrowserDirect } from "./browserPrinterTransport";
import { getSystemPrinterBridge, type PrinterBridge } from "./localPrinterConnector";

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
export function normalizePrinterDetection(state: BrowserPrinterAvailability): ReceiptPrinterDetection {
  return state === "detected" ? "connected" : state === "disconnected" || state === "standby" ? "disconnected" : "unknown";
}

// Use the USB method already selected by the operator; never claim a
// Windows-driver device merely to check its physical presence.
async function usbRouteState(settings:ReceiptPrinterSettings):Promise<ReceiptPrinterDetection>{
  if(!settings.terminalId)return "unknown";
  const connection=receiptUsbConnection(settings.connection);
  try {
    const { detectBrowserPrinter, withPrinterDeadline } = await import("./browserReceiptPrinter");
    if(isBrowserDirect(connection))return normalizePrinterDetection(await detectBrowserPrinter(settings.terminalId,connection));
    if(isSystemDefaultPrinter(connection)||isDualReceiptPrinter(settings)){
      const { detectDefaultUsbMonitor } = await import("./browserUsbPrinter");
      const presence=await withPrinterDeadline(detectDefaultUsbMonitor(settings.terminalId),8000,"USB status check timed out.");
      if(presence!=="connected"||isSystemDefaultPrinter(connection))return presence;
    }
    const bridge=getSystemPrinterBridge();
    if(!bridge||!settings.deviceName)return "unknown";
    const rows=await withPrinterDeadline(bridge.list(),6000,"Unable to detect installed printer.");
    return rows.some(row=>row.name===settings.deviceName)?"connected":"disconnected";
  }catch{return "unknown";}
}
// Choose exactly one route before printing; never resend after an uncertain result.
export async function resolveAutomaticReceiptPrinter(settings:ReceiptPrinterSettings):Promise<ReceiptPrinterSettings>{
  if(!isDualReceiptPrinter(settings)||window.posPrinter)return settings;
  if(!settings.terminalId)throw new Error("Select a POS terminal.");
  const usbConnection=receiptUsbConnection(settings.connection);
  // A Windows print queue without a printing bridge cannot be used silently.
  // Do not mistake USB enumeration permission for access to a Windows printer.
  const usbDirect=isBrowserDirect(usbConnection);
  const canUseUsb=usbDirect?settings.paperSize!=="A4":Boolean(getSystemPrinterBridge());
  const usb=canUseUsb?await usbRouteState(settings):"unknown";
  if(usb==="connected")return {...settings,connection:usbConnection};
  if(settings.paperSize!=="A4"){
    const { browserPrinterLabel } = await import("./browserReceiptPrinter");
    if(browserPrinterLabel(settings.terminalId,"Bluetooth"))return {...settings,connection:"Bluetooth"};
  }
  throw new Error("Neither the USB receipt printer nor the saved Bluetooth printer is available. Connect the printer and try again.");
}

// Do not submit receipt jobs to known virtual queues that can open Save as
// PDF/XPS/file dialogs even when the connector uses silent native printing.
export function isVirtualReceiptPrinter(name: string): boolean {
  return /pdf|xps|onenote|\bfax\b|print to file|document writer/i.test(name);
}
export async function resolveInstalledReceiptPrinter(settings:ReceiptPrinterSettings,bridge:PrinterBridge):Promise<ReceiptPrinterSettings>{
  if(isSystemDefaultPrinter(settings.connection)){
    const selected=(await bridge.list()).find(printer=>printer.isDefault);
    if(!selected||isVirtualReceiptPrinter(selected.name+" "+selected.displayName))
      throw new Error("Set the physical receipt printer as the Windows default printer.");
    return {...settings,deviceName:selected.name};
  }
  if(!settings.deviceName||isVirtualReceiptPrinter(settings.deviceName))
    throw new Error("Select a physical installed receipt printer in Device Connection.");
  return settings;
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
// Only the explicit receipt-printer drawer preference authorizes a kick pulse.
export function readReceiptDrawerEnabled(terminalId?: string): boolean {
  if(!terminalId)return false;
  try {
    const values=JSON.parse(localStorage.getItem(hardwareSettingsKey)||"{}");
    return values[terminalId+":receipt:drawer"]===true
      && (values[terminalId+":drawer:connection"]??"Receipt printer")==="Receipt printer"
      && values[terminalId+":drawer:cash"]!==false;
  } catch { return false; }
}
export function receiptBaudRate(value: unknown): number {
  const rate = Number(value);
  return [9600,19200,38400,57600,115200].includes(rate) ? rate : 9600;
}
export async function testReceiptPrinter(settings: ReceiptPrinterSettings, language: "EN" | "SI", graphics = false, onStage?: (stage:PrinterStage)=>void) {
  if (!window.posPrinter && isBrowserDirect(settings.connection)) {
    if (!settings.terminalId) throw new Error("Select a POS terminal.");
    const { sampleReceiptCanvas, sendBrowserReceipt, sendBrowserTextTest } = await import("./browserReceiptPrinter");
    if(graphics)await sendBrowserReceipt(settings.terminalId, settings.connection, sampleReceiptCanvas(settings.paperSize, language), 1, receiptBaudRate(settings.baudRate),onStage);
    else await sendBrowserTextTest(settings.terminalId,settings.connection,settings.paperSize,receiptBaudRate(settings.baudRate),onStage);
    return;
  }
  const bridge=getSystemPrinterBridge();
  if (!bridge)throw new Error("Start and pair the local device connector in Device Connection.");
  settings=await resolveInstalledReceiptPrinter(settings,bridge);
  const si = language === "SI";
  const html = '<div style="text-align:center"><b style="font-size:15px">PRIYASAMAN POS</b><p>' +
    (si ? "මුද්‍රණ පරීක්ෂාව" : "RECEIPT PRINTER TEST") + '</p><p>' + settings.paperSize +
    '</p><hr><div style="border:1px solid #000;padding:5px">0123456789<br>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>සිංහල මුද්‍රණ පරීක්ෂාව</div>' +
    '<p>1 × 100.00</p><hr><b>TOTAL: Rs. 100.00</b><p>TEST ONLY — NOT A SALE</p></div>';
  await bridge.printReceipt({ ...settings, copies: 1, html, styles: "", title: "Receipt printer test" });
}




