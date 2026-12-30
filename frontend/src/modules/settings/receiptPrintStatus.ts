// In-memory print lifecycle only. No device queries, timers or connection listeners.
export type ReceiptPrintState = "not-active" | "active" | "disconnected";
let state: ReceiptPrintState = "not-active";
const subscribers = new Set<() => void>();

export function getReceiptPrintState(): ReceiptPrintState {
  return state;
}

export function subscribeReceiptPrintState(notify: () => void): () => void {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
}

function publish(next: ReceiptPrintState) {
  if (state === next) return;
  state = next;
  subscribers.forEach(notify => notify());
}

// printDocument serializes all jobs, so only the current receipt owns the status.
export function beginReceiptPrint(): (transportFailed: boolean) => void {
  publish("active");
  let finished = false;
  return transportFailed => {
    if (finished) return;
    finished = true;
    publish(transportFailed ? "disconnected" : "not-active");
  };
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
