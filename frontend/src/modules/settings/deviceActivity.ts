// UI activity only: no device queries or recurring checks.
export type DeviceActivity = "not-active" | "active" | "disconnected";
export type ActivityDevice = "receiptPrinter" | "barcodeScanner" | "cashDrawer" | "localDatabase";
type State = Record<ActivityDevice, DeviceActivity>;
type Outcome = "success" | "failed" | "idle";
const initial: State = { receiptPrinter: "not-active", barcodeScanner: "not-active", cashDrawer: "not-active", localDatabase: "not-active" };
let snapshot = initial;
const subscribers = new Set<() => void>();
const running: Record<ActivityDevice, number> = { receiptPrinter: 0, barcodeScanner: 0, cashDrawer: 0, localDatabase: 0 };
const expiry = new Map<ActivityDevice, ReturnType<typeof setTimeout>>();
const failed = new Set<ActivityDevice>();
const holdMs = 6000;

export function getDeviceActivity() { return snapshot; }
export function subscribeDeviceActivity(notify: () => void) {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
}

function publish(device: ActivityDevice, state: DeviceActivity) {
  if (snapshot[device] === state) return;
  snapshot = { ...snapshot, [device]: state };
  subscribers.forEach(notify => notify());
}
function cancelExpiry(device: ActivityDevice) {
  const timer = expiry.get(device);
  if (timer !== undefined) clearTimeout(timer);
  expiry.delete(device);
}
function flash(device: ActivityDevice) {
  publish(device, "active");
  cancelExpiry(device);
  // A one-shot visual hold. The hardware operation has already ended.
  expiry.set(device, setTimeout(() => {
    expiry.delete(device);
    if (!running[device]) publish(device, "not-active");
  }, holdMs));
}

// Multiple simultaneous API requests or scans share a status without flicker.
export function beginDeviceActivity(device: ActivityDevice): (outcome: Outcome) => void {
  cancelExpiry(device);
  if (!running[device]) failed.delete(device);
  running[device]++;
  publish(device, "active");
  let finished = false;
  return outcome => {
    if (finished) return;
    finished = true;
    if (outcome === "failed") failed.add(device);
    // Actual subsequent successful use demonstrates recovery.
    if (outcome === "success") failed.delete(device);
    if (--running[device]) return;
    if (failed.has(device)) publish(device, "disconnected");
    else if (outcome === "success") flash(device);
    else publish(device, "not-active");
  };
}

// A received hardware barcode is evidence of activity, not persistent connectivity.
export function noteDeviceActivity(device: ActivityDevice) {
  const finish = beginDeviceActivity(device);
  finish("success");
}
