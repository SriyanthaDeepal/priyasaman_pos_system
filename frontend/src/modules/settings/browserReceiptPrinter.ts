import { createBoundedDeviceEnumeration } from "./boundedDeviceEnumeration";
import { chooseWebUsbPrinterPort, listWebUsbPrinterPorts, webUsbPrinterEvents, webUsbPrinterSupported, savedUsbMonitorIdentity } from "./browserUsbPrinter";
// Chrome desktop Web Serial: paired Bluetooth Classic SPP and USB serial
// printers that accept ESC/POS raster commands. Browser permission is user-controlled.
export type BrowserPrinterTransport = "Bluetooth" | "USB" | "USB (WebUSB)";
type SerialInfo = { usbVendorId?: number; usbProductId?: number; bluetoothServiceClassId?: string; usbSerialNumber?: string };
type PrinterPort = EventTarget & {
  readonly connected?: boolean;
  getInfo(): SerialInfo;
  open(options: { baudRate: number; dataBits: number; stopBits: number; parity: "none"; flowControl: "none" }): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
  close(): Promise<void>;
};
type SerialAccess = EventTarget & { requestPort(options?: { filters?: { bluetoothServiceClassId: string }[] }): Promise<PrinterPort>; getPorts(): Promise<PrinterPort[]> };
const SPP_UUID = "00001101-0000-1000-8000-00805f9b34fb";
export type PrinterStage = "connecting" | "sending" | "closing";
type Selection = { port: PrinterPort; label: string };
const selections = new Map<string, Selection>();
const busy = new Set<PrinterPort>();
const observed = new WeakSet<PrinterPort>();
type Binding = { label: string; info: SerialInfo; manualCom: boolean; autoRestore?: boolean };
const bindingKey = (id: string) => "priyasaman-receipt-printer-v1:" + id;
function normalizedInfo(port: PrinterPort): SerialInfo {
  const info = port.getInfo();
  return { usbVendorId: info.usbVendorId, usbProductId: info.usbProductId, bluetoothServiceClassId: info.bluetoothServiceClassId===undefined?undefined:String(info.bluetoothServiceClassId).toLowerCase(), usbSerialNumber: info.usbSerialNumber };
}
function readBinding(id: string): Binding | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(bindingKey(id)) || "null") as Binding | null;
    return value && typeof value.label === "string" && value.info && typeof value.manualCom === "boolean" ? value : undefined;
  } catch { return undefined; }
}
function observe(port: PrinterPort) {
  if (observed.has(port)) return;
  observed.add(port);
  // A Bluetooth port can disconnect when its serial session is closed.
  const notify = () => window.dispatchEvent(new Event(browserPrinterChanged));
  port.addEventListener("connect", notify);
  port.addEventListener("disconnect", notify);
}
function serialAccess(): SerialAccess | undefined {
  return window.isSecureContext ? (navigator as Navigator & { serial?: SerialAccess }).serial : undefined;
}
export function browserPrinterEvents(): EventTarget[] { return [serialAccess(), webUsbPrinterEvents()].filter((item):item is EventTarget=>Boolean(item)); }
const enumerateSerial=createBoundedDeviceEnumeration<PrinterPort[]>(3000,"Unable to enumerate authorized serial devices.");
async function authorizedPorts(transport:BrowserPrinterTransport):Promise<PrinterPort[]> {
  if(transport==="USB (WebUSB)")return listWebUsbPrinterPorts();
  const serial=serialAccess();
  return serial?enumerateSerial(serial,()=>serial.getPorts()):[];
}
export type BrowserPrinterAvailability = "detected" | "standby" | "disconnected" | "unknown";
function sameInfo(a:SerialInfo,b:SerialInfo):boolean{
  return a.usbVendorId===b.usbVendorId&&a.usbProductId===b.usbProductId&&a.bluetoothServiceClassId===b.bluetoothServiceClassId&&a.usbSerialNumber===b.usbSerialNumber;
}
function hasIdentity(info:SerialInfo):boolean{
  return info.usbVendorId!==undefined||Boolean(info.bluetoothServiceClassId);
}
function restoreFromPorts(id:string, ports:PrinterPort[]): Selection | undefined {
  const current=selections.get(id);
  if(current&&ports.includes(current.port))return current;
  // Browser enumeration may create a new object after unplug/replug. Do not
  // keep a stale object forever when a unique, already-authorized binding exists.
  if(current&&busy.has(current.port))return current;
  let binding=readBinding(id);
  // A previously authorised Windows-driver USB monitor can also identify the
  // same printer if the operator explicitly switches to the direct WebUSB mode.
  const directUsb=id.endsWith(":USB (WebUSB)");
  if(!binding&&directUsb){
    const terminal=id.slice(0,-":USB (WebUSB)".length);
    const previous=savedUsbMonitorIdentity(terminal);
    if(previous)binding={label:"USB direct "+previous.vendorId.toString(16).padStart(4,"0")+":"+previous.productId.toString(16).padStart(4,"0"),info:{usbVendorId:previous.vendorId,usbProductId:previous.productId,usbSerialNumber:previous.serialNumber},manualCom:false,autoRestore:true};
  }
  if(!binding)return undefined;
  const info=binding.info;
  // If several indistinguishable ports were authorized when the operator chose
  // the printer, a later single result might be the wrong physical device.
  if(binding.autoRestore===false)return undefined;
  // Anonymous COM ports are only restorable when the explicit initial choice
  // was the sole authorized serial port and it is still the sole one.
  if(!hasIdentity(info)&&(binding.autoRestore!==true||ports.length!==1))return undefined;
  const matches=ports.filter(port=>{
    const candidate=normalizedInfo(port);
    return directUsb&&!info.usbSerialNumber
      ?candidate.usbVendorId===info.usbVendorId&&candidate.usbProductId===info.usbProductId
      :sameInfo(candidate,info);
  });
  if(matches.length!==1||busy.has(matches[0]))return undefined;
  const selected={port:matches[0],label:binding.label};
  selections.set(id,selected);
  if(directUsb){
    // Upgrade an old model-only binding after the printer acquires a stable serial.
    try{const storageKey=bindingKey(id);const value=JSON.stringify({...binding,info:normalizedInfo(selected.port),autoRestore:true});if(localStorage.getItem(storageKey)!==value)localStorage.setItem(storageKey,value);}catch{/* current session remains usable */}
  }
  observe(selected.port);
  if(!current||current.label!==selected.label)window.dispatchEvent(new Event(browserPrinterChanged));
  return selected;
}
// A configured Bluetooth printer uses one live session while the saved terminal
// is monitored. Opening a serial connection sends no receipt or test data.
// USB printing retains the previous open/write/close lifecycle.
type BluetoothSession={owners:Set<string>;baudRate:number;opening?:Promise<void>;closing?:Promise<void>;retryAt:number};
const bluetoothSessions=new Map<PrinterPort,BluetoothSession>();
const bluetoothOwners=new Map<string,PrinterPort>();
const notifyPrinter=()=>window.dispatchEvent(new Event(browserPrinterChanged));
function closeIdleBluetooth(port:PrinterPort,session:BluetoothSession){
  if(session.owners.size||session.opening||session.closing||busy.has(port))return;
  if(!port.writable){bluetoothSessions.delete(port);return;}
  busy.add(port);
  session.closing=Promise.resolve().then(()=>port.close()).catch(()=>{}).finally(()=>{
    session.closing=undefined;busy.delete(port);
    if(!session.owners.size)bluetoothSessions.delete(port);
    notifyPrinter();
  });
}
export function releaseBluetoothPrinterMonitor(terminalId:string){
  const port=bluetoothOwners.get(terminalId);
  if(!port)return;
  bluetoothOwners.delete(terminalId);
  const session=bluetoothSessions.get(port);
  if(session){session.owners.delete(terminalId);closeIdleBluetooth(port,session);}
}
function attachBluetooth(terminalId:string,port:PrinterPort,baudRate:number){
  if(bluetoothOwners.get(terminalId)!==port){
    releaseBluetoothPrinterMonitor(terminalId);
    bluetoothOwners.set(terminalId,port);
  }
  let session=bluetoothSessions.get(port);
  if(!session){session={owners:new Set(),baudRate,retryAt:0};bluetoothSessions.set(port,session);}
  session.owners.add(terminalId);
  session.baudRate=baudRate;
  return session;
}
function maintainBluetooth(port:PrinterPort,session:BluetoothSession){
  if(session.opening||session.closing||busy.has(port))return;
  if(Date.now()<session.retryAt)return;
  if(port.writable){
    if(port.connected!==false)return;
    // A wireless disconnect may leave an invalid stream until it is closed.
    session.retryAt=Date.now()+5000;
    busy.add(port);
    session.closing=Promise.resolve().then(()=>port.close()).catch(()=>{}).finally(()=>{
      session.closing=undefined;busy.delete(port);closeIdleBluetooth(port,session);notifyPrinter();
    });
    return;
  }
  session.retryAt=Date.now()+10000;
  // Keep one pending open, even if the driver takes a long time. No concurrent
  // opens, and a late completion is closed when the monitor has been released.
  session.opening=Promise.resolve().then(()=>port.open({baudRate:session.baudRate,dataBits:8,stopBits:1,parity:"none",flowControl:"none"}));
  void session.opening.then(()=>{},()=>{session.retryAt=Date.now()+10000;}).finally(()=>{
    session.opening=undefined;closeIdleBluetooth(port,session);notifyPrinter();
  });
}
export async function monitorBluetoothPrinter(terminalId:string,baudRate:number,isActive:()=>boolean=()=>true):Promise<BrowserPrinterAvailability>{
  const id=key(terminalId,"Bluetooth");
  if(!browserPrinterSupported("Bluetooth")||(!selections.has(id)&&!readBinding(id))){releaseBluetoothPrinterMonitor(terminalId);return "unknown";}
  try{
    const ports=await withPrinterDeadline(authorizedPorts("Bluetooth"),3000,"Unable to detect authorized Bluetooth printer.");
    if(!isActive())return "unknown";
    const selected=restoreFromPorts(id,ports);
    if(!selected||!ports.includes(selected.port)){releaseBluetoothPrinterMonitor(terminalId);return "disconnected";}
    const port=selected.port;
    const session=attachBluetooth(terminalId,port,baudRate);
    maintainBluetooth(port,session);
    return port.writable&&port.connected!==false?"detected":"standby";
  }catch{return "unknown";}
}

export async function detectBrowserPrinter(terminalId:string,transport:BrowserPrinterTransport):Promise<BrowserPrinterAvailability> {
  const id=key(terminalId,transport);
  if(!browserPrinterSupported(transport)||(!selections.has(id)&&!readBinding(id)&&!(transport==="USB (WebUSB)"&&savedUsbMonitorIdentity(terminalId))))return "unknown";
  try {
    const ports=await withPrinterDeadline(authorizedPorts(transport),3000,"Unable to detect authorized printer.");
    const selected=restoreFromPorts(id,ports);
    if(!selected||!ports.includes(selected.port))return "disconnected";
    if(transport==="Bluetooth")return selected.port.writable&&selected.port.connected!==false?"detected":"standby";
    if(selected.port.connected===false)return "disconnected";
    // Permission and logical availability do not prove physical printing success.
    return "detected";
  }catch{return "unknown";}
}
export async function restoreBrowserPrinter(terminalId: string, transport: BrowserPrinterTransport): Promise<string | undefined> {
  const id = key(terminalId, transport);
  const existing = selections.get(id);
  if(!browserPrinterSupported(transport)||(!existing&&!readBinding(id)&&!(transport==="USB (WebUSB)"&&savedUsbMonitorIdentity(terminalId))))return undefined;
  try {
    const ports=await withPrinterDeadline(authorizedPorts(transport),3000,"Unable to restore printer permission.");
    const restored=restoreFromPorts(id,ports);
    return restored&&ports.includes(restored.port)?restored.label:existing&&transport!=="USB (WebUSB)"?existing.label:undefined;
  } catch { return existing&&transport!=="USB (WebUSB)"?existing.label:undefined; }
}
export function reconnectBrowserPrinter(terminalId: string, transport: BrowserPrinterTransport, manualCom?: boolean) {
  return chooseBrowserPrinter(terminalId, transport, manualCom ?? readBinding(key(terminalId, transport))?.manualCom ?? false);
}
export const browserPrinterChanged = "pos:browser-printer-changed";
const key = (terminalId: string, transport: BrowserPrinterTransport) => terminalId + ":" + transport;

export function browserPrinterSupported(transport?:BrowserPrinterTransport) {
  return transport==="USB (WebUSB)"?webUsbPrinterSupported():Boolean(serialAccess());
}
export function isBrowserDirect(connection?: string): connection is BrowserPrinterTransport {
  return connection === "Bluetooth" || connection === "USB" || connection === "USB (WebUSB)";
}
export function browserPrinterLabel(terminalId: string, transport: BrowserPrinterTransport) {
  const id=key(terminalId,transport);
  return selections.get(id)?.label??readBinding(id)?.label;
}
export async function chooseBrowserPrinter(terminalId: string, transport: BrowserPrinterTransport, manualCom = false) {
  const serial = (navigator as Navigator & { serial?: SerialAccess }).serial;
  if (!browserPrinterSupported(transport)) throw new Error("This direct printer connection requires supported Chrome over HTTPS.");
  // Must be invoked directly from a click. Paired SPP devices and USB serial
  // ports are shown by Chrome; the user must choose the actual receipt printer.
  const port:PrinterPort = transport==="USB (WebUSB)"?await chooseWebUsbPrinterPort():await serial!.requestPort(transport === "Bluetooth" && !manualCom ? { filters: [{ bluetoothServiceClassId: SPP_UUID }] } : undefined);
  if (busy.has(port)) throw new Error("This printer port is still closing. Wait a moment or restart Chrome before reconnecting.");
  const info = port.getInfo();
  if (transport === "USB" && info.bluetoothServiceClassId) throw new Error("Select a USB serial port, not a Bluetooth port.");
  if (transport === "Bluetooth" && info.usbVendorId !== undefined) throw new Error("Select the paired Bluetooth printer's serial port, not a USB serial port.");
  const label = info.usbVendorId !== undefined
    ? (transport==="USB (WebUSB)"?"USB direct ":"USB serial ") + info.usbVendorId.toString(16).padStart(4,"0") + ":" + (info.usbProductId ?? 0).toString(16).padStart(4,"0")
    : transport === "Bluetooth" ? (info.bluetoothServiceClassId ? "Bluetooth SPP printer" : "Bluetooth COM port") : "USB serial printer";
  const id = key(terminalId, transport);
  selections.set(id, { port, label });
  observe(port);
  // Remember whether the explicit selection is distinguishable within this
  // origin's granted ports; never request new permission during startup.
  const identity=normalizedInfo(port);
  let autoRestore=false;
  try{
    const authorized=await withPrinterDeadline(authorizedPorts(transport),3000,"Unable to read authorized printer ports.");
    autoRestore=hasIdentity(identity)
      ?authorized.filter(candidate=>sameInfo(normalizedInfo(candidate),identity)).length===1
      :authorized.length===1&&authorized.includes(port);
  }catch{/* cannot safely infer uniqueness */}
  try { localStorage.setItem(bindingKey(id), JSON.stringify({ label, info: identity, manualCom, autoRestore } satisfies Binding)); } catch { /* current-tab selection still works */ }
  window.dispatchEvent(new Event(browserPrinterChanged));
  return label;
}
export function thermalDots(paper: "58mm" | "80mm" | "A4") {
  if (paper === "58mm") return 384;
  if (paper === "80mm") return 576;
  throw new Error("Direct thermal printing requires 58 mm or 80 mm paper. Use System printer for A4.");
}

// Encode in strips to stay within the receive buffer of small thermal printers.
// GS v 0 is supported by many ESC/POS-compatible 58 mm printers, but not all models.
export function rasterCommands(pixels: Uint8ClampedArray, width: number, height: number): Uint8Array[] {
  if (width <= 0 || width > 576 || height <= 0 || height > 30000 || pixels.length !== width * height * 4) {
    throw new Error("Invalid or oversized receipt image.");
  }
  const stride = Math.ceil(width / 8);
  const result: Uint8Array[] = [Uint8Array.of(0x1b,0x40)];
  for (let start = 0; start < height; start += 32) {
    const rows = Math.min(32, height - start);
    const packet = new Uint8Array(8 + stride * rows);
    packet.set([0x1d,0x76,0x30,0,stride & 255,stride >> 8,rows & 255,rows >> 8]);
    for (let y=0; y<rows; y++) for (let x=0; x<width; x++) {
      const i=((start+y)*width+x)*4;
      const alpha=pixels[i+3]/255;
      const gray=(pixels[i]*0.299 + pixels[i+1]*0.587 + pixels[i+2]*0.114)*alpha + 255*(1-alpha);
      if (gray < 160) packet[8+y*stride+(x>>3)] |= 0x80 >> (x&7);
    }
    result.push(packet);
  }
  result.push(Uint8Array.of(0x0a,0x0a,0x0a)); // feed only; no cut or drawer commands.
  return result;
}

// Bound driver operations without allowing a second job onto a still-open port.
export function withPrinterDeadline<T>(operation: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve,reject)=>{
    const timer=window.setTimeout(()=>reject(new Error(message)),ms);
    operation.then(value=>{window.clearTimeout(timer);resolve(value);},error=>{window.clearTimeout(timer);reject(error);});
  });
}
async function sendPackets(terminalId: string, transport: BrowserPrinterTransport, packets: Uint8Array[], copies: number, baudRate: number, onStage?: (stage:PrinterStage)=>void) {
  const restored=await restoreBrowserPrinter(terminalId, transport);
  const selected=restored?selections.get(key(terminalId,transport)):undefined;
  if (!selected) throw new Error("The saved receipt printer is unavailable. Reconnect the printer or use system print.");
  const port=selected.port;
  if (busy.has(port)) throw new Error("Printer is busy or finishing a previous job. Wait or restart Chrome before reconnecting.");
  busy.add(port);
  let opening: Promise<void> | undefined;
  let closing: Promise<void> | undefined;
  let writer: WritableStreamDefaultWriter<Uint8Array> | undefined;
  let complete=false;
  let stage: PrinterStage="connecting";
  try {
    onStage?.(stage);
    const session=transport==="Bluetooth"?bluetoothSessions.get(port):undefined;
    opening=session?.opening??(transport==="Bluetooth"&&port.writable?Promise.resolve():port.open({baudRate,dataBits:8,stopBits:1,parity:"none",flowControl:"none"}));
    await withPrinterDeadline(opening,8000,"Bluetooth/USB port did not open within 8 seconds. Check power, pairing and the outgoing serial port.");
    if (!port.writable) throw new Error("The selected serial port is not writable.");
    writer=port.writable.getWriter();
    stage="sending";onStage?.(stage);
    // Account for slow serial printers but never wait indefinitely.
    const bytes=packets.reduce((sum,packet)=>sum+packet.length,0)*copies;
    const deadline=Date.now()+Math.min(180000,Math.max(12000,Math.ceil(bytes*10000/baudRate)+12000));
    for(let copy=0;copy<copies;copy++) for (const packet of packets) {
      const remaining=deadline-Date.now();
      if(remaining<=0)throw new Error("Printer stopped responding while sending data. Check the paper before retrying.");
      await withPrinterDeadline(writer.write(packet),Math.min(8000,remaining),"Printer did not accept data within 8 seconds. Check paper before retrying.");
      await new Promise<void>(resolve=>window.setTimeout(resolve,20));
    }
    writer.releaseLock();writer=undefined;
    stage="closing";onStage?.(stage);
    if(transport!=="Bluetooth"||!bluetoothSessions.get(port)?.owners.size){
      closing=port.close();
      await withPrinterDeadline(closing,5000,"Printer port did not close. Data may have printed; check paper before retrying.");
    }
    complete=true;
  } catch(error) {
    const session=bluetoothSessions.get(port);
    if(session)session.retryAt=Date.now()+10000;
    // Retain the exact authorized port after a temporary driver failure; a
    // reconnect can reuse it, without going back to Settings or another chooser.
    window.dispatchEvent(new Event(browserPrinterChanged));
    // A pending open() cannot be cancelled by Web Serial. Don't wait for it in
    // the UI; clean up late completion and keep this port quarantined meanwhile.
    void (async()=>{
      try {
        if(!opening)return;
        await opening;
        if(writer) {
          try {await writer.abort();}catch{/* disconnected */}
          finally {writer.releaseLock();}
        }
        if(closing)await closing;
        else await port.close();
      } catch {/* the driver disconnected or rejected the request */}
      finally {busy.delete(port);const session=bluetoothSessions.get(port);if(session)closeIdleBluetooth(port,session);window.dispatchEvent(new Event(browserPrinterChanged));}
    })();
    const detail=error instanceof Error?error.message:String(error);
    throw new Error((stage==="connecting"?"Cannot open printer: ":stage==="sending"?"Print transfer failed: ":"Print completion uncertain: ")+detail);
  } finally {
    if(complete){busy.delete(port);const session=bluetoothSessions.get(port);if(session)closeIdleBluetooth(port,session);window.dispatchEvent(new Event(browserPrinterChanged));}
  }
}
export async function sendBrowserReceipt(terminalId: string, transport: BrowserPrinterTransport, canvas: HTMLCanvasElement, copies: number, baudRate: number, onStage?: (stage:PrinterStage)=>void) {
  const context=canvas.getContext("2d");
  if (!context) throw new Error("Unable to render receipt.");
  const packets=rasterCommands(context.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
  await sendPackets(terminalId,transport,packets,copies,baudRate,onStage);
}
export async function sendBrowserTextTest(terminalId: string, transport: BrowserPrinterTransport, paper: "58mm" | "80mm" | "A4", baudRate: number, onStage?: (stage:PrinterStage)=>void) {
  thermalDots(paper);
  // Tiny native text job isolates transport from raster/graphics support.
  const text=new TextEncoder().encode("PRIYASAMAN POS\nPRINTER CONNECTION TEST\nPaper: "+paper+"\n0123456789 ABC\nTEST ONLY - NOT A SALE\n\n\n");
  await sendPackets(terminalId,transport,[Uint8Array.of(0x1b,0x40),text],1,baudRate,onStage);
}

export function sampleReceiptCanvas(paper: "58mm" | "80mm" | "A4", language: "EN" | "SI") {
  const width=thermalDots(paper);
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=230;
  const ctx=canvas.getContext("2d");
  if(!ctx) throw new Error("Unable to create test receipt.");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,width,230);
  ctx.fillStyle="#000";ctx.textAlign="center";
  ctx.font='bold 24px Arial, sans-serif';ctx.fillText("PRIYASAMAN POS",width/2,28);
  ctx.font='18px Arial, "Nirmala UI", sans-serif';ctx.fillText(language==="SI"?"මුද්‍රණ පරීක්ෂාව":"PRINTER TEST",width/2,57);
  ctx.strokeStyle="#000";ctx.strokeRect(4,70,width-8,48);
  ctx.fillText("0123456789 ABC",width/2,91);
  ctx.fillText("සිංහල මුද්‍රණ පරීක්ෂාව",width/2,112);
  ctx.textAlign="left";ctx.fillText("1 × 100.00",8,149);
  ctx.textAlign="right";ctx.fillText("Rs. 100.00",width-8,149);
  ctx.fillRect(4,164,width-8,2);
  ctx.textAlign="center";ctx.fillText(paper+" — TEST ONLY",width/2,190);
  return canvas;
}


