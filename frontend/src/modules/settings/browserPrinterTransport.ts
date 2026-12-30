// Pure connection metadata. Safe to import in the POS shell without loading hardware code.
export type BrowserPrinterTransport = "Bluetooth" | "USB" | "USB (WebUSB)";
export function isBrowserDirect(connection?: string): connection is BrowserPrinterTransport {
  return connection === "Bluetooth" || connection === "USB" || connection === "USB (WebUSB)";
}
