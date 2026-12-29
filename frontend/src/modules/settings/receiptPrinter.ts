import { previewKey } from "../../retailPreview";
import { browserPrinterChanged, browserPrinterEvents, detectBrowserPrinter, withPrinterDeadline, isBrowserDirect, sampleReceiptCanvas, sendBrowserReceipt, sendBrowserTextTest, type PrinterStage } from "./browserReceiptPrinter";
import { createSystemPrintFrame } from "../../components/common/PrintButton/systemPrintFrame";

export type ReceiptPaper = "58mm" | "80mm" | "A4";
export type InstalledPrinter = { name: string; displayName: string; isDefault: boolean };
export type ReceiptPrinterSettings = { deviceName: string; paperSize: ReceiptPaper; copies: number; connection?: string; terminalId?: string; baudRate?: number };
type ReceiptPrintJob = ReceiptPrinterSettings & { html: string; styles: string; title: string };
declare global {
  interface Window {
    posPrinter?: {
      list(): Promise<InstalledPrinter[]>;
      printReceipt(job: ReceiptPrintJob): Promise<void>;
    };
  }
}
export const hardwareSettingsKey = previewKey("priyasaman-hardware-settings-v1");
export const hardwareSettingsChanged = "pos:hardware-settings-changed";
export type ReceiptPrinterDetection = "detected" | "standby" | "disconnected" | "checking" | "unknown";

// Monitor only the saved terminal's receipt printer. No port opens, test
// documents, device permission prompts or OS print dialogs are initiated here.
export function watchReceiptPrinter(terminalId:string,onState:(state:ReceiptPrinterDetection)=>void):()=>void {
  let stopped=false;
  let running=false;
  let pending=false;
  let last:ReceiptPrinterDetection="checking";
  const serial=browserPrinterEvents();
  onState(last);
  const publish=(state:ReceiptPrinterDetection)=>{
    if(!stopped&&state!==last){last=state;onState(state);}
  };
  async function scan(){
    if(stopped||document.hidden)return;
    if(running){pending=true;return;}
    running=true;
    try {
      const settings=readReceiptPrinter(terminalId);
      if(window.posPrinter){
        if(!settings.deviceName){publish("unknown");return;}
        const rows=await withPrinterDeadline(window.posPrinter.list(),3000,"Unable to detect installed receipt printer.");
        publish(rows.some(row=>row.name===settings.deviceName)?"detected":"disconnected");
      }else if(isBrowserDirect(settings.connection)){
        publish(await detectBrowserPrinter(terminalId,settings.connection));
      }else{
        // A system print dialog does not expose a selected OS printer to Chrome.
        publish("unknown");
      }
    }catch{publish("unknown");}
    finally {
      running=false;
      if(pending&&!stopped){pending=false;void scan();}
    }
  }
  const refresh=()=>{void scan();};
  const onStorage=(event:StorageEvent)=>{if(event.key===null||event.key===hardwareSettingsKey||event.key.startsWith("priyasaman-receipt-printer-v1:"))refresh();};
  window.addEventListener(hardwareSettingsChanged,refresh);
  window.addEventListener(browserPrinterChanged,refresh);
  window.addEventListener("storage",onStorage);
  window.addEventListener("focus",refresh);
  document.addEventListener("visibilitychange",refresh);
  serial?.addEventListener("connect",refresh);
  serial?.addEventListener("disconnect",refresh);
  const timer=window.setInterval(refresh,15000);
  refresh();
  return ()=>{
    stopped=true;
    window.clearInterval(timer);
    window.removeEventListener(hardwareSettingsChanged,refresh);
    window.removeEventListener(browserPrinterChanged,refresh);
    window.removeEventListener("storage",onStorage);
    window.removeEventListener("focus",refresh);
    document.removeEventListener("visibilitychange",refresh);
    serial?.removeEventListener("connect",refresh);
    serial?.removeEventListener("disconnect",refresh);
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
    return { deviceName: typeof values[key("device")] === "string" ? values[key("device")] : "",
      paperSize: receiptPaper(values[key("paper")]), copies: receiptCopies(values[key("copies")]),
      connection: String(values[key("connection")] ?? "System printer"), terminalId, baudRate: receiptBaudRate(values[key("baudRate")]) };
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
  if (!window.posPrinter) { await browserSystemTest(settings.paperSize, language); return; }
  if (!settings.deviceName) throw new Error("Select an installed printer first.");
  const si = language === "SI";
  const html = '<div style="text-align:center"><b style="font-size:15px">PRIYASAMAN POS</b><p>' +
    (si ? "මුද්‍රණ පරීක්ෂාව" : "RECEIPT PRINTER TEST") + '</p><p>' + settings.paperSize +
    '</p><hr><div style="border:1px solid #000;padding:5px">0123456789<br>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>සිංහල මුද්‍රණ පරීක්ෂාව</div>' +
    '<p>1 × 100.00</p><hr><b>TOTAL: Rs. 100.00</b><p>TEST ONLY — NOT A SALE</p></div>';
  await window.posPrinter.printReceipt({ ...settings, copies: 1, html, styles: "", title: "Receipt printer test" });
}

export async function browserSystemTest(paper: ReceiptPaper, language: "EN" | "SI") {
  const frame=createSystemPrintFrame();
  try{
  const width=paper==="58mm"?"48mm":paper==="80mm"?"70mm":"186mm";
  const si=language==="SI";
  frame.document.open();
  frame.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Priyasaman POS - printer test</title>'+
    '<style>@page{size:'+ (paper==="A4"?"A4":"auto") +';margin:0}body{margin:0;font:12px Arial,"Nirmala UI",sans-serif;color:black}.test{width:'+width+';margin:0 auto;padding:3mm 0;text-align:center;box-sizing:border-box}.pattern{border:1px solid black;padding:5px}</style></head><body>'+
    '<section class="test"><h3>PRIYASAMAN POS</h3><p>'+(si?"මුද්‍රණ පරීක්ෂාව":"PRINTER TEST")+'</p><p>'+paper+'</p>'+
    '<div class="pattern">0123456789 ABC<br>සිංහල මුද්‍රණ පරීක්ෂාව</div><hr><p>1 × 100.00</p><b>Rs. 100.00</b><hr><p>TEST ONLY — NOT A SALE</p></section></body></html>');
  frame.document.close();
  await frame.print();
  }finally{frame.dispose();}
}
