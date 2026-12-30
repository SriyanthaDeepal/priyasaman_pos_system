import type { ReactNode } from "react";
import { receiptBaudRate, isSystemDefaultPrinter, isDualReceiptPrinter, resolveAutomaticReceiptPrinter, type ReceiptPrinterSettings } from "../../../modules/settings/receiptPrinter";
import { restoreBrowserPrinter, isBrowserDirect, sendBrowserReceipt, thermalDots, withPrinterDeadline, type PrinterStage } from "../../../modules/settings/browserReceiptPrinter";
import { getSystemPrinterBridge } from "../../../modules/settings/localPrinterConnector";
import { createSystemPrintFrame } from "./systemPrintFrame";

export type PrintPaperSize = "58mm" | "80mm" | "A4";
export type PrintOrientation = "portrait" | "landscape";

function getPageSize(
  paperSize: PrintPaperSize,
  orientation: PrintOrientation
): string {
  if (paperSize === "58mm") {
    return "auto";
  }

  if (paperSize === "80mm") {
    return "auto";
  }

  return `A4 ${orientation}`;
}

function getContentWidth(
  paperSize: PrintPaperSize
): string {
  switch (paperSize) {
    case "58mm":
      return "48mm";
    case "80mm":
      return "70mm";
    default:
      return "100%";
  }
}

async function printDesktopReceipt(content: ReactNode, settings: ReceiptPrinterSettings, title: string) {
  const bridge = getSystemPrinterBridge();
  if (!bridge) throw new Error("Start and pair the local device connector in Device Connection.");
  if(isSystemDefaultPrinter(settings.connection)){
    const defaultPrinter=(await bridge.list()).find(printer=>printer.isDefault);
    if(!defaultPrinter)throw new Error("Set a physical receipt printer as the operating system default first.");
    settings={...settings,deviceName:defaultPrinter.name};
  }
  if (!settings.deviceName) throw new Error("Select an installed receipt printer in Device Connection first.");
  const { createRoot } = await import("react-dom/client");
  const { flushSync } = await import("react-dom");
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;pointer-events:none;";
  host.style.width = getContentWidth(settings.paperSize);
  host.setAttribute("aria-hidden", "true");
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(content));
    await Promise.race([
      Promise.all(Array.from(host.querySelectorAll("img"), img => img.decode().catch(() => undefined))),
      new Promise<void>(resolve => window.setTimeout(resolve, 3000)),
    ]);
    const clone = host.cloneNode(true) as HTMLElement;
    // The isolated desktop print window can load embedded images only.
    // Inline same-origin logos when possible; otherwise preserve the alt text.
    const sourceImages = Array.from(host.querySelectorAll("img"));
    const clonedImages = Array.from(clone.querySelectorAll("img"));
    for (const [index, img] of sourceImages.entries()) {
      const target = clonedImages[index];
      if (img.currentSrc.startsWith("data:")) { target.src = img.currentSrc; continue; }
      try {
        if (!img.naturalWidth) throw new Error("Image unavailable");
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Image unavailable");
        ctx.drawImage(img, 0, 0);
        target.src = canvas.toDataURL("image/png");
      } catch {
        const fallback = document.createElement("strong");
        fallback.textContent = img.alt;
        target.replaceWith(fallback);
      }
    }
    const styles = Array.from(document.querySelectorAll<HTMLStyleElement>("style[data-emotion]"), style =>
      style.sheet ? Array.from(style.sheet.cssRules, rule => rule.cssText).join("\n") : style.textContent || ""
    ).join("\n");
    await bridge.printReceipt({ ...settings, title, html: clone.innerHTML, styles });
  } finally {
    root.unmount();
    host.remove();
  }
}

async function printBrowserSerialReceipt(content: ReactNode, settings: ReceiptPrinterSettings, onStage?: (stage:PrinterStage)=>void) {
  const terminalId = settings.terminalId;
  const transport = settings.connection;
  if (!terminalId || !isBrowserDirect(transport) || !await restoreBrowserPrinter(terminalId, transport)) {
    throw new Error("Receipt printer permission is unavailable. Reconnect it or configure Windows-driver printing in Device Connection.");
  }
  const dots = thermalDots(settings.paperSize);
  const { createRoot } = await import("react-dom/client");
  const { flushSync } = await import("react-dom");
  const { default: html2canvas } = await import("html2canvas");
  const host = document.createElement("div");
  // Render the same receipt component used by the preview at the actual printable width.
  host.style.cssText = "position:absolute;top:0;left:0;z-index:-1;pointer-events:none;background:#fff;color:#000;";
  host.style.width = getContentWidth(settings.paperSize);
  host.setAttribute("aria-hidden","true");
  document.body.append(host);
  const root = createRoot(host);
  let cloneFrame: Element | null = null;
  let disposed = false;
  try {
    flushSync(() => root.render(content));
    const paper = host.firstElementChild as HTMLElement | null;
    if (paper) { paper.style.width="100%";paper.style.padding="0";paper.style.boxShadow="none"; }
    await Promise.race([document.fonts.ready,new Promise<void>(resolve=>window.setTimeout(resolve,3000))]);
    await Promise.race([
      Promise.all(Array.from(host.querySelectorAll("img"), img => img.decode().catch(() => undefined))),
      new Promise<void>(resolve=>window.setTimeout(resolve,3000)),
    ]);
    const width=host.getBoundingClientRect().width;
    if (!width || host.scrollHeight * dots / width > 30000) throw new Error("Receipt exceeds supported thermal length.");
    const rendered=await withPrinterDeadline(html2canvas(host,{backgroundColor:"#ffffff",scale:dots/width,logging:false,useCORS:true,allowTaint:false,removeContainer:true,imageTimeout:5000,onclone:doc=>{cloneFrame=doc.defaultView?.frameElement??null;if(disposed)cloneFrame?.remove();}}),15000,"Receipt rendering timed out. Use system print or try again.");
    // Force the exact head width; raster dimensions must correspond to printer dots.
    const canvas=document.createElement("canvas");
    canvas.width=dots;canvas.height=Math.ceil(rendered.height*dots/rendered.width);
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Unable to render the receipt.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(rendered,0,0,canvas.width,canvas.height);
    await sendBrowserReceipt(terminalId,transport,canvas,settings.copies,receiptBaudRate(settings.baudRate),onStage);
  } finally {
    disposed=true;
    (cloneFrame as Element|null)?.remove();
    root.unmount();
    host.remove();
  }
}


// Shared by manual print, receipt template tests and payment-completion printing.
let printBusy=false;
export async function printDocument({content, receiptPrinter, documentTitle="Priyasaman POS", paperSize: selectedPaperSize="A4", orientation="portrait", onStage}:{
  content:ReactNode; receiptPrinter?:ReceiptPrinterSettings; documentTitle?:string;
  paperSize?:PrintPaperSize; orientation?:PrintOrientation; onStage?:(stage:PrinterStage)=>void;
}) {
  if(printBusy)throw new Error("Another print job is active. Wait before printing again.");
  printBusy=true;
  let frame: ReturnType<typeof createSystemPrintFrame> | undefined;
  let printRoot: { unmount(): void } | undefined;
  try {
      if(receiptPrinter&&isDualReceiptPrinter(receiptPrinter)&&!window.posPrinter)receiptPrinter=await resolveAutomaticReceiptPrinter({...receiptPrinter,paperSize:selectedPaperSize});
      if(receiptPrinter&&!window.posPrinter&&receiptPrinter.usbEnabled===false&&receiptPrinter.bluetoothEnabled===false)throw new Error("Enable a receipt printer connection in Device Connection.");
      const browserDefault=receiptPrinter && isSystemDefaultPrinter(receiptPrinter.connection) && !window.posPrinter;
      // The explicit browser-default mode delegates to Chrome, not WebUSB or the local connector.
      if (receiptPrinter && !browserDefault && (window.posPrinter || !isBrowserDirect(receiptPrinter.connection))) {
        await printDesktopReceipt(content, { ...receiptPrinter, paperSize: selectedPaperSize }, documentTitle);
        return;
      }
      if (receiptPrinter && isBrowserDirect(receiptPrinter.connection)) {
        await printBrowserSerialReceipt(content, { ...receiptPrinter, paperSize: selectedPaperSize },onStage);
          return;
      }
      frame = createSystemPrintFrame();

      const { createRoot } = await import("react-dom/client");
      const { flushSync } = await import("react-dom");

      const pageSize = getPageSize(
        selectedPaperSize,
        orientation
      );

      const contentWidth =
        getContentWidth(selectedPaperSize);

      const isThermal =
        selectedPaperSize !== "A4";

      const doc = frame.document;

      doc.open();

      doc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="UTF-8" />
            <title>${documentTitle.replace(/[<>&"']/g, "")}</title>
            <style>
              @page {
                size: ${pageSize};
                margin: ${isThermal ? "0" : "12mm"};
              }

              * {
                box-sizing: border-box;
              }

              html, body {
                margin: 0;
                padding: 0;
                color: #000;
                background: #fff;
                font-family: Arial, sans-serif;
                font-size: ${isThermal ? "11px" : "13px"};
              }

              .print-content {
                width: ${contentWidth};
                max-width: 100%;
                margin: 0 auto;
                padding: ${isThermal ? "3mm 0" : "0"};
              }

              ${isThermal ? ".print-content > .MuiPaper-root { width:100% !important; padding:0 !important; box-shadow:none !important; }" : ""}

              table {
                width: 100%;
                border-collapse: collapse;
              }

              th, td {
                padding: 5px;
                text-align: left;
              }

              @media print {
                body {
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }

                .no-print {
                  display: none !important;
                }
              }
            </style>
          </head>
          <body>
            <div id="print-root"></div>
          </body>
        </html>
      `);

      doc.close();

      const container =
        doc.getElementById("print-root");

      if (!container) {
        throw new Error(
          "Unable to create print content."
        );
      }

      const root = printRoot = createRoot(container);

      flushSync(() => {
        root.render(
          <div className="print-content">
            {content}
          </div>
        );
      });

      for (const source of document.querySelectorAll<HTMLStyleElement>("style[data-emotion]")) {
        const printStyle = doc.createElement("style");
        printStyle.textContent = source.sheet
          ? Array.from(source.sheet.cssRules, rule => rule.cssText).join("\n")
          : source.textContent;
        doc.head.append(printStyle);
      }

      await Promise.race([doc.fonts.ready,new Promise<void>(resolve=>window.setTimeout(resolve,3000))]);

      await Promise.race([
        Promise.all(Array.from(doc.images,img=>img.decode().catch(()=>undefined))),
        new Promise<void>(resolve=>window.setTimeout(resolve,3000)),
      ]);
      onStage?.("sending");
      // Chrome determines the physical destination, copies and silent-print policy.
      // afterprint means the dialog closed, not that a page was physically printed.
      await frame.print();
  } finally {
    try { printRoot?.unmount(); } finally { frame?.dispose(); printBusy=false; }
  }
}

