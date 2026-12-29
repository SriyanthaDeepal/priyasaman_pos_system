// Chrome desktop Web Serial: paired Bluetooth Classic SPP and USB serial
// printers that accept ESC/POS raster commands. Browser permission is user-controlled.
export type BrowserPrinterTransport = "Bluetooth" | "USB";
type SerialInfo = { usbVendorId?: number; usbProductId?: number; bluetoothServiceClassId?: string };
type PrinterPort = EventTarget & {
  getInfo(): SerialInfo;
  open(options: { baudRate: number; dataBits: number; stopBits: number; parity: "none"; flowControl: "none" }): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
  close(): Promise<void>;
};
type SerialAccess = { requestPort(): Promise<PrinterPort> };
type Selection = { port: PrinterPort; label: string };
const selections = new Map<string, Selection>();
const busy = new Set<PrinterPort>();
export const browserPrinterChanged = "pos:browser-printer-changed";
const key = (terminalId: string, transport: BrowserPrinterTransport) => terminalId + ":" + transport;

export function browserPrinterSupported() {
  return window.isSecureContext && Boolean((navigator as Navigator & { serial?: SerialAccess }).serial);
}
export function isBrowserDirect(connection?: string): connection is BrowserPrinterTransport {
  return connection === "Bluetooth" || connection === "USB";
}
export function browserPrinterLabel(terminalId: string, transport: BrowserPrinterTransport) {
  return selections.get(key(terminalId, transport))?.label;
}
export async function chooseBrowserPrinter(terminalId: string, transport: BrowserPrinterTransport) {
  const serial = (navigator as Navigator & { serial?: SerialAccess }).serial;
  if (!window.isSecureContext || !serial) throw new Error("Web Serial requires a supported Chrome desktop browser and HTTPS.");
  // Must be invoked directly from a click. Paired SPP devices and USB serial
  // ports are shown by Chrome; the user must choose the actual receipt printer.
  const port = await serial.requestPort();
  const info = port.getInfo();
  if (transport === "USB" && info.bluetoothServiceClassId) throw new Error("Select a USB serial port, not a Bluetooth port.");
  if (transport === "Bluetooth" && info.usbVendorId !== undefined) throw new Error("Select the paired Bluetooth printer's serial port, not a USB serial port.");
  const label = info.usbVendorId !== undefined
    ? "USB serial " + info.usbVendorId.toString(16).padStart(4,"0") + ":" + (info.usbProductId ?? 0).toString(16).padStart(4,"0")
    : transport === "Bluetooth" ? "Bluetooth serial printer" : "USB serial printer";
  const id = key(terminalId, transport);
  selections.set(id, { port, label });
  port.addEventListener("disconnect", () => {
    if (selections.get(id)?.port === port) {
      selections.delete(id);
      window.dispatchEvent(new Event(browserPrinterChanged));
    }
  }, { once: true });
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

export async function sendBrowserReceipt(terminalId: string, transport: BrowserPrinterTransport, canvas: HTMLCanvasElement, copies: number, baudRate: number) {
  const selected=selections.get(key(terminalId,transport));
  if (!selected) throw new Error("No browser printer selected. Open Settings → Device Connection and identify your printer again.");
  if (busy.has(selected.port)) throw new Error("Printer is busy. Wait for the current receipt.");
  const context=canvas.getContext("2d");
  if (!context) throw new Error("Unable to render receipt.");
  const packets=rasterCommands(context.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
  busy.add(selected.port);
  let opened=false;
  let writer: WritableStreamDefaultWriter<Uint8Array> | undefined;
  try {
    await selected.port.open({baudRate,dataBits:8,stopBits:1,parity:"none",flowControl:"none"});
    opened=true;
    if (!selected.port.writable) throw new Error("The selected serial port is not writable.");
    writer=selected.port.writable.getWriter();
    for(let copy=0;copy<copies;copy++) {
      for (const packet of packets) {
        await writer.write(packet);
        // Give inexpensive Bluetooth printer buffers time to consume each strip.
        await new Promise<void>(resolve=>window.setTimeout(resolve,20));
      }
    }
  } finally {
    writer?.releaseLock();
    try { if(opened) await selected.port.close(); }
    finally { busy.delete(selected.port); }
  }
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
