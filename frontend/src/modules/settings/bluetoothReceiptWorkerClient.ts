import {beginDeviceActivity} from "./deviceActivity";
import type {BluetoothReceiptJob,BluetoothReceiptEvent} from "./bluetoothReceiptJob";

// New dedicated context only for the duration of a real job. No service
// worker, persistent device watcher, or automatic retry of uncertain output.
let active=false;
export async function sendIsolatedBluetoothReceipt(job:BluetoothReceiptJob,onStage?:(stage:"connecting"|"sending"|"closing")=>void){
  if(active)throw new Error("A Bluetooth receipt is already being sent.");
  active=true;
  let worker:Worker|undefined;
  let finishDrawer:ReturnType<typeof beginDeviceActivity>|undefined;
  try{
    worker=new Worker(new URL("./bluetoothReceiptWorker.ts",import.meta.url),{type:"module"});
    const instance=worker;
    await new Promise<void>((resolve,reject)=>{
      let settled=false;
      const finish=(error?:Error)=>{
        if(settled)return;
        settled=true;
        window.clearTimeout(timer);
        if(error)reject(error);else resolve();
      };
      const timer=window.setTimeout(()=>finish(new Error("Bluetooth print completion uncertain. Check the receipt before retrying.")),220000);
      instance.onmessage=(event:MessageEvent<BluetoothReceiptEvent>)=>{
        const message=event.data;
        if(message.kind==="stage")onStage?.(message.stage);
        else if(message.kind==="drawer-start")finishDrawer=beginDeviceActivity("cashDrawer");
        else if(message.kind==="drawer-finish"){finishDrawer?.(message.success?"success":"failed");finishDrawer=undefined;}
        else if(message.kind==="done")finish();
        else if(message.kind==="error")finish(new Error(message.message));
      };
      instance.onerror=()=>finish(new Error("Bluetooth print worker stopped. Check the printer before retrying."));
      instance.onmessageerror=()=>finish(new Error("Bluetooth print response could not be read. Check the printer before retrying."));
      try{instance.postMessage(job)}catch(error){finish(error instanceof Error?error:new Error(String(error)))}
    });
  }finally{
    worker?.terminate();
    finishDrawer?.("failed");
    active=false;
  }
}
