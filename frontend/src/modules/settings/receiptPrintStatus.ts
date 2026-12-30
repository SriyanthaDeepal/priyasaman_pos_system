import { beginDeviceActivity } from "./deviceActivity";

// printDocument owns the real operation; the shared indicator holds green briefly
// after completion, without keeping the port or any other device connection open.
export function beginReceiptPrint(): (transportFailed: boolean, completed?: boolean) => void {
  const finish = beginDeviceActivity("receiptPrinter");
  return (transportFailed, completed = true) => finish(transportFailed ? "failed" : completed ? "success" : "idle");
}

// Distinguish a failed connection/submission from a local receipt rendering error.
export class ReceiptTransportError extends Error {
  constructor(error: unknown) {
    super(error instanceof Error ? error.message : String(error));
    this.name = "ReceiptTransportError";
  }
}

export async function receiptTransport<T>(operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) { throw new ReceiptTransportError(error); }
}
