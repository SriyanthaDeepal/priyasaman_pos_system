import { previewKey } from "../../retailPreview";

export type ReceiptPaper = "58mm" | "80mm" | "A4";
export type InstalledPrinter = { name: string; displayName: string; isDefault: boolean };
export type ReceiptPrinterSettings = { deviceName: string; paperSize: ReceiptPaper; copies: number };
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
      paperSize: receiptPaper(values[key("paper")]), copies: receiptCopies(values[key("copies")]) };
  } catch {
    return { deviceName: "", paperSize: "80mm", copies: 1 };
  }
}
export async function testReceiptPrinter(settings: ReceiptPrinterSettings, language: "EN" | "SI") {
  if (!window.posPrinter || !settings.deviceName) throw new Error("Select an installed printer first.");
  const si = language === "SI";
  const html = '<div style="text-align:center"><b style="font-size:15px">PRIYASAMAN POS</b><p>' +
    (si ? "මුද්‍රණ පරීක්ෂාව" : "RECEIPT PRINTER TEST") + '</p><p>' + settings.paperSize +
    '</p><hr><div style="border:1px solid #000;padding:5px">0123456789<br>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>සිංහල මුද්‍රණ පරීක්ෂාව</div>' +
    '<p>1 × 100.00</p><hr><b>TOTAL: Rs. 100.00</b><p>TEST ONLY — NOT A SALE</p></div>';
  await window.posPrinter.printReceipt({ ...settings, copies: 1, html, styles: "", title: "Receipt printer test" });
}
