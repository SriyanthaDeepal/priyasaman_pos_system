// Quick Sale is a terminal-local catalogue preference, not a payment mode.
const prefix = "priyasaman-pos:quick-sale:";
export const quickSaleChangeEvent = "priyasaman-pos:quick-sale-changed";
const fallback = new Map<string, Set<string>>();
const keyFor = (terminalId?: string) => prefix + (terminalId || "standalone");

export function readQuickSaleSkus(terminalId?: string): Set<string> {
  const key = keyFor(terminalId);
  if (fallback.has(key)) return new Set(fallback.get(key));
  try {
    const raw = localStorage.getItem(key);
    const values: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(values) && values.every(value => typeof value === "string")) {
      return new Set<string>(values);
    }
  } catch { /* Storage may be unavailable in some preview environments. */ }
  return new Set(fallback.get(key));
}

export function saveQuickSaleSkus(terminalId: string | undefined, updates: ReadonlyMap<string, boolean>): void {
  const key = keyFor(terminalId);
  const next = readQuickSaleSkus(terminalId);
  for (const [sku, enabled] of updates) {
    if (enabled) next.add(sku);
    else next.delete(sku);
  }
  try {
    localStorage.setItem(key, JSON.stringify([...next]));
    fallback.delete(key);
  } catch { fallback.set(key, next); }
  window.dispatchEvent(new Event(quickSaleChangeEvent));
}
