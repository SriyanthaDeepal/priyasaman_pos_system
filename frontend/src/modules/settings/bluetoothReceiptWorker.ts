import {runBluetoothReceiptJob,type BluetoothReceiptJob,type BluetoothReceiptEvent} from "./bluetoothReceiptJob";
const scope=globalThis as unknown as {
  navigator:{serial?:Parameters<typeof runBluetoothReceiptJob>[0]};
  onmessage:((event:MessageEvent<BluetoothReceiptJob>)=>void)|null;
  postMessage(event:BluetoothReceiptEvent):void;
};
scope.onmessage=event=>{
  scope.onmessage=null;
  void runBluetoothReceiptJob(scope.navigator.serial,event.data,message=>scope.postMessage(message));
};
