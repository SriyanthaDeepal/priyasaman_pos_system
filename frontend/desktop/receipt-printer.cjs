// Receipt jobs are isolated from the POS window and submitted to an installed OS printer.
const { BrowserWindow } = require("electron");

const paperWidths = { "58mm": 58000, "80mm": 80000, A4: 210000 };

async function listPrinters(window) {
  const printers = await window.webContents.getPrintersAsync();
  // These built-in virtual queues can open Save/Fax dialogs even in silent mode.
  const virtual=/^(Microsoft Print to PDF|Microsoft XPS Document Writer|Fax|OneNote(?: for Windows 10| \(Desktop\))?|Save as PDF)$/i;
  return printers.filter(printer=>!virtual.test(printer.name)&&!virtual.test(printer.displayName||"")).map(({ name, displayName, isDefault }) => ({
    name, displayName: displayName || name, isDefault: Boolean(isDefault),
  }));
}

async function printReceipt(window, job) {
  if (!job || typeof job !== "object" ||
      !Object.hasOwn(paperWidths, job.paperSize) ||
      typeof job.deviceName !== "string" || !job.deviceName.trim() || job.deviceName.length > 512 ||
      typeof job.html !== "string" || job.html.length > 4_000_000 ||
      typeof job.styles !== "string" || job.styles.length > 4_000_000 ||
      !Number.isInteger(job.copies) || job.copies < 1 || job.copies > 3) {
    throw new Error("Invalid receipt print request.");
  }
  if (!(await listPrinters(window)).some(p => p.name === job.deviceName)) {
    throw new Error("Selected printer is no longer installed. Reconnect it and refresh Device Connection.");
  }

  const width = paperWidths[job.paperSize];
  const roll = job.paperSize !== "A4";
  const printableWidth = job.paperSize === "58mm" ? 48 : job.paperSize === "80mm" ? 70 : 186;
  const title = String(job.title || "Priyasaman POS").replace(/[<>&"']/g, "").slice(0, 120);
  // An opaque, script-free document; no access to the POS session or network.
  const html = '<!doctype html><html><head><meta charset="UTF-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:">' +
    '<title>' + title + '</title><style>' +
    job.styles.replace(/<\/style/gi, "<\\/style") +
    '</style><style>*{box-sizing:border-box}html,body{margin:0;padding:0;background:white;color:black}' +
    'body{width:' + (width / 1000) + 'mm;font-family:Arial,"Nirmala UI",sans-serif;font-size:11px}' +
    '.print-content{width:' + printableWidth + 'mm;margin:0 auto;padding:2mm 0;overflow-wrap:anywhere}' +
    '.print-content>.MuiPaper-root{width:100%!important;padding:0!important;box-shadow:none!important}' +
    '.no-print{display:none!important}img,svg{max-width:100%;height:auto} @page{margin:0}' +
    '</style></head><body><main class="print-content">' + job.html + '</main></body></html>';
  const printWindow = new BrowserWindow({
    show: false, parent: window, width: Math.ceil(width * 96 / 25400), height: 600,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  printWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  printWindow.webContents.on("will-navigate", e => e.preventDefault());
  try {
    await printWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    const height = roll ? await printWindow.webContents.executeJavaScript(
      "document.fonts.ready.then(() => Math.ceil(document.querySelector('.print-content').getBoundingClientRect().height * 25400 / 96))"
    ) : 297000;
    if (!Number.isFinite(height) || height > 2_000_000) throw new Error("Receipt exceeds supported paper length.");
    await new Promise((resolve, reject) => {
      const timeout=setTimeout(()=>reject(new Error("Print completion uncertain. Check the paper before retrying.")),90000);
      try {printWindow.webContents.print({
        silent: true, deviceName: job.deviceName,
        printBackground: false, color: false, copies: job.copies,
        margins: { marginType: "none" }, pageSize: { width, height: Math.max(50000, height + (roll ? 2000 : 0)) },
      }, (success, reason) => {clearTimeout(timeout);success ? resolve() : reject(new Error(reason || "Printer rejected the job."));});}catch(error){clearTimeout(timeout);reject(error);}
    });
  } finally {
    if (!printWindow.isDestroyed()) printWindow.destroy();
  }
}

module.exports = { listPrinters, printReceipt };
