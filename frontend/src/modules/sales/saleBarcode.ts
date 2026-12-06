const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// A fixed-width numeric payload lets CODE128 encode digit pairs on a thermal receipt.
export function saleBarcode(saleId: string): string {
  if (!uuidPattern.test(saleId)) throw new Error("Invalid sale ID");
  return "9" + BigInt("0x" + saleId.replaceAll("-", "")).toString().padStart(39, "0");
}

export function saleIdFromBarcode(value: string): string | undefined {
  if (!/^9\d{39}$/.test(value)) return undefined;
  const hex = BigInt(value.slice(1)).toString(16);
  if (hex.length > 32) return undefined;
  const id = hex.padStart(32, "0");
  return [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20)].join("-");
}

export function saleInvoice(document: { number: string; documentType: string }): string {
  const prefix = document.documentType === "SALE" ? "BIL" : document.documentType === "EXCHANGE" ? "EXC" : undefined;
  return prefix ? `${prefix}-${document.number.padStart(5, "0")}` : document.number;
}

export function parseSaleInvoice(value: string) {
  const match = /^(?:(BIL|EXC|EXCHANGE)-)?(\d+)$/i.exec(value.trim());
  if (!match) return undefined;
  return {
    documentType: !match[1] || match[1].toUpperCase() === "BIL" ? "SALE" : "EXCHANGE",
    number: match[2].replace(/^0+(?=\d)/, ""),
  };
}
