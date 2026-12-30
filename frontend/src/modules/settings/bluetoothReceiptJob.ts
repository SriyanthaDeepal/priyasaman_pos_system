// Per-job Bluetooth transport. No persistent serial API, events or timers.
export type BluetoothPortIdentity={usbVendorId?:number;usbProductId?:number;bluetoothServiceClassId?:string;usbSerialNumber?:string};
export type BluetoothReceiptJob={info:BluetoothPortIdentity;packets:Uint8Array[];copies:number;baudRate:number;openCashDrawer:boolean};
export type BluetoothReceiptEvent=
  | {kind:"stage";stage:"connecting"|"sending"|"closing"}
  | {kind:"drawer-start"}
  | {kind:"drawer-finish";success:boolean}
  | {kind:"done"}
  | {kind:"error";message:string};
type Port={getInfo():BluetoothPortIdentity;writable:WritableStream<Uint8Array>|null;open(options:{baudRate:number;dataBits:8;stopBits:1;parity:"none";flowControl:"none"}):Promise<void>;close():Promise<void>};
type Serial={getPorts():Promise<Port[]>};
const normalized=(info:BluetoothPortIdentity)=>info.bluetoothServiceClassId?.toLowerCase();
const currentWritable=(port:Port)=>port.writable;
function matches(a:BluetoothPortIdentity,b:BluetoothPortIdentity){
  return a.usbVendorId===b.usbVendorId&&a.usbProductId===b.usbProductId&&normalized(a)===normalized(b)&&a.usbSerialNumber===b.usbSerialNumber;
}
function deadline<T>(operation:Promise<T>,ms:number,message:string):Promise<T>{
  return new Promise<T>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error(message)),ms);
    operation.then(v=>{clearTimeout(timeout);resolve(v)},e=>{clearTimeout(timeout);reject(e)});
  });
}
export async function runBluetoothReceiptJob(serial:Serial|undefined,job:BluetoothReceiptJob,emit:(event:BluetoothReceiptEvent)=>void){
  let port:Port|undefined,writer:WritableStreamDefaultWriter<Uint8Array>|undefined;
  let opened=false,closeStarted=false;
  let stage:"connecting"|"sending"|"closing"="connecting";
  try{
    emit({kind:"stage",stage});
    if(!serial)throw new Error("Bluetooth printing in an isolated worker requires a supported Chrome version.");
    const ports=await deadline(serial.getPorts(),3000,"Unable to find authorized Bluetooth printer.");
    const identified=job.info.usbVendorId!==undefined||Boolean(normalized(job.info));
    const matching=ports.filter(p=>matches(p.getInfo(),job.info));
    if(matching.length!==1||(!identified&&ports.length!==1))throw new Error("The saved Bluetooth printer is unavailable or ambiguous. Select it again in Device Connection.");
    port=matching[0];
    if(currentWritable(port))throw new Error("Bluetooth printer is already open.");
    await deadline(port.open({baudRate:job.baudRate,dataBits:8,stopBits:1,parity:"none",flowControl:"none"}),8000,"Bluetooth port did not open within 8 seconds.");
    opened=true;
    const writable=currentWritable(port);
    if(!writable)throw new Error("The selected Bluetooth printer is not writable.");
    const activeWriter=writer=writable.getWriter();
    stage="sending";emit({kind:"stage",stage});
    const bytes=job.packets.reduce((sum,p)=>sum+p.length,0)*job.copies;
    const end=Date.now()+Math.min(180000,Math.max(12000,Math.ceil(bytes*10000/job.baudRate)+12000));
    for(let copy=0;copy<job.copies;copy++)for(const packet of job.packets){
      const remaining=end-Date.now();
      if(remaining<=0)throw new Error("Bluetooth printer stopped responding. Check the paper before retrying.");
      await deadline(activeWriter.write(packet),Math.min(8000,remaining),"Bluetooth printer did not accept data. Check the paper before retrying.");
      await new Promise<void>(resolve=>setTimeout(resolve,20));
    }
    if(job.openCashDrawer){
      emit({kind:"drawer-start"});
      try{
        await deadline(activeWriter.write(Uint8Array.of(0x1b,0x70,0x00,50,100)),8000,"Cash drawer signal timed out.");
        emit({kind:"drawer-finish",success:true});
      }catch{emit({kind:"drawer-finish",success:false})}
    }
    activeWriter.releaseLock();writer=undefined;
    stage="closing";emit({kind:"stage",stage});
    closeStarted=true;
    await deadline(port.close(),5000,"Bluetooth port did not close. Check the paper before retrying.");
    opened=false;
    emit({kind:"done"});
  }catch(error){
    if(writer){
      try{await deadline(writer.abort(),2000,"Bluetooth stream cleanup timed out.")}catch{/* disconnected or stalled */}
      try{writer.releaseLock()}catch{/* already released */}
    }
    if(opened&&!closeStarted&&port){
      try{await deadline(port.close(),5000,"Bluetooth port cleanup timed out.")}catch{/* terminate the worker; no automatic retry */}
    }
    emit({kind:"error",message:(stage==="connecting"?"Cannot open printer: ":stage==="sending"?"Print transfer failed: ":"Print completion uncertain: ")+(error instanceof Error?error.message:String(error))});
  }
}
