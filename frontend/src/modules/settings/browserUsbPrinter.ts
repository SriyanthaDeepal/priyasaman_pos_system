import { createBoundedDeviceEnumeration } from "./boundedDeviceEnumeration";
import { nativeUsbPresence, statusConnectorConfigured } from "./localDeviceStatus";
// Optional direct WebUSB for ESC/POS devices exposing a printer-class bulk OUT
// endpoint. Windows driver-bound printers should use the local driver connector.
type UsbEndpoint={endpointNumber:number;direction:"in"|"out";type:string};
type UsbAlternate={alternateSetting:number;interfaceClass:number;endpoints:UsbEndpoint[]};
type UsbInterface={interfaceNumber:number;alternate:UsbAlternate;alternates:UsbAlternate[]};
type UsbConfiguration={configurationValue:number;interfaces:UsbInterface[]};
type UsbDevice={
  vendorId:number;productId:number;serialNumber?:string;productName?:string;deviceClass?:number;
  configurations:UsbConfiguration[];configuration?:UsbConfiguration|null;opened:boolean;
  open():Promise<void>;close():Promise<void>;selectConfiguration(value:number):Promise<void>;
  claimInterface(value:number):Promise<void>;releaseInterface(value:number):Promise<void>;
  selectAlternateInterface(interfaceNumber:number,alternateSetting:number):Promise<void>;
  transferOut(endpoint:number,data:Uint8Array<ArrayBuffer>):Promise<{status:string;bytesWritten:number}>;
};
type UsbAccess=EventTarget & {getDevices():Promise<UsbDevice[]>;requestDevice(options:{filters:{classCode:number}[]}):Promise<UsbDevice>};
type Route={configuration:number;interfaceNumber:number;alternate:number;endpoint:number};
function route(device:UsbDevice):Route|undefined{
  for(const config of device.configurations)for(const iface of config.interfaces)for(const alt of iface.alternates){
    if(alt.interfaceClass!==7)continue;
    const endpoint=alt.endpoints.find(endpoint=>endpoint.direction==="out"&&endpoint.type==="bulk");
    if(endpoint)return {configuration:config.configurationValue,interfaceNumber:iface.interfaceNumber,alternate:alt.alternateSetting,endpoint:endpoint.endpointNumber};
  }
}
class UsbPrinterPort extends EventTarget {
  readonly connected=true;
  writable:WritableStream<Uint8Array>|null=null;
  private claimed?:number;
  private readonly device:UsbDevice;
  constructor(device:UsbDevice){super();this.device=device;}
  getInfo(){return {usbVendorId:this.device.vendorId,usbProductId:this.device.productId,usbSerialNumber:this.device.serialNumber||undefined};}
  async open(){
    const selected=route(this.device);
    if(!selected)throw new Error("No compatible USB printer-class bulk output endpoint.");
    try{
      await this.device.open();
      if(this.device.configuration?.configurationValue!==selected.configuration)await this.device.selectConfiguration(selected.configuration);
      await this.device.claimInterface(selected.interfaceNumber);
      this.claimed=selected.interfaceNumber;
      const iface=this.device.configuration?.interfaces.find(item=>item.interfaceNumber===selected.interfaceNumber);
      if(iface?.alternate.alternateSetting!==selected.alternate)await this.device.selectAlternateInterface(selected.interfaceNumber,selected.alternate);
      this.writable=new WritableStream<Uint8Array>({
        write:async bytes=>{
          const result=await this.device.transferOut(selected.endpoint,new Uint8Array(bytes));
          if(result.status!=="ok"||result.bytesWritten!==bytes.length)throw new Error("USB printer transfer incomplete. Check paper before retrying.");
        },
      });
    }catch(error){
      try{await this.close();}catch{/* preserve original error */}
      throw new Error("Direct USB access failed. If Windows owns the device, select USB / System printer (Default) in Device Connection. "+(error instanceof Error?error.message:String(error)));
    }
  }
  async close(){
    this.writable=null;
    try{if(this.claimed!==undefined&&this.device.opened)await this.device.releaseInterface(this.claimed);}
    finally{this.claimed=undefined;if(this.device.opened)await this.device.close();}
  }
}
const adapters=new WeakMap<UsbDevice,UsbPrinterPort>();
function port(device:UsbDevice){
  let result=adapters.get(device);
  if(!result){result=new UsbPrinterPort(device);adapters.set(device,result);}
  return result;
}
function access(){return window.isSecureContext?(navigator as Navigator & {usb?:UsbAccess}).usb:undefined;}
export function webUsbPrinterEvents():EventTarget|undefined{return access();}
export function webUsbPrinterSupported(){return Boolean(access());}
const enumerateUsb=createBoundedDeviceEnumeration<UsbDevice[]>(3000,"Unable to enumerate authorized USB devices.");
export async function listWebUsbPrinterPorts(){
  const usb=access();if(!usb)return [];
  return (await enumerateUsb(usb,()=>usb.getDevices())).filter(device=>Boolean(route(device))).map(port);
}
export async function chooseWebUsbPrinterPort(){
  const usb=access();if(!usb)throw new Error("WebUSB requires supported Chrome over HTTPS.");
  const selected=await usb.requestDevice({filters:[{classCode:7}]});
  if(!route(selected))throw new Error("Select a USB ESC/POS printer with a printer-class bulk output interface.");
  return port(selected);
}

// Passive monitor for a Windows-driver printer. Permission is for enumeration only;
// never open, claim or write to this device, so Windows retains its printer driver.
export const defaultUsbMonitorStoragePrefix="priyasaman-default-usb-monitor-v1:";
export const defaultUsbMonitorChanged="pos:default-usb-monitor-changed";
type MonitorIdentity={vendorId:number;productId:number;serialNumber?:string};
const monitorSelections=new Map<string,MonitorIdentity>();
function monitorIdentity(device:UsbDevice):MonitorIdentity{
  return {vendorId:device.vendorId,productId:device.productId,serialNumber:device.serialNumber||undefined};
}
function readMonitor(terminalId:string):MonitorIdentity|undefined{
  try{
    const value=JSON.parse(localStorage.getItem(defaultUsbMonitorStoragePrefix+terminalId)||"null") as MonitorIdentity|null;
    if(value&&Number.isInteger(value.vendorId)&&Number.isInteger(value.productId)&&(value.serialNumber===undefined||typeof value.serialNumber==="string"))return value;
  }catch{/* fall back to current-session selection */}
  return monitorSelections.get(terminalId);
}
function saveMonitor(terminalId:string,identity:MonitorIdentity){
  monitorSelections.set(terminalId,identity);
  try{const key=defaultUsbMonitorStoragePrefix+terminalId;const value=JSON.stringify(identity);if(localStorage.getItem(key)!==value)localStorage.setItem(key,value);}catch{/* current tab only */}
}
function previousDirectUsbMonitor(terminalId:string):MonitorIdentity|undefined{
  // Reuse the same terminal's explicitly selected WebUSB printer from earlier setups.
  try{
    const info=JSON.parse(localStorage.getItem("priyasaman-receipt-printer-v1:"+terminalId+":USB (WebUSB)")||"null")?.info;
    if(info&&Number.isInteger(info.usbVendorId)&&Number.isInteger(info.usbProductId))
      return {vendorId:info.usbVendorId,productId:info.usbProductId,serialNumber:typeof info.usbSerialNumber==="string"?info.usbSerialNumber||undefined:undefined};
  }catch{/* no previous USB selection */}
  return undefined;
}
// Presence monitoring does not require an ESC/POS bulk endpoint or access to
// the Windows-owned interface. Reuse printer-class USB authorisations.
function isPrinterClass(device:UsbDevice):boolean{
  return device.deviceClass===7||device.configurations.some(config=>config.interfaces.some(iface=>iface.alternates.some(alt=>alt.interfaceClass===7)));
}
export function savedUsbMonitorIdentity(terminalId:string):MonitorIdentity|undefined{
  return readMonitor(terminalId)||previousDirectUsbMonitor(terminalId);
}
export async function identifyDefaultUsbMonitor(terminalId:string):Promise<void>{
  const usb=access();if(!usb)throw new Error("USB monitoring requires supported Chrome over HTTPS.");
  const device=await usb.requestDevice({filters:[{classCode:7}]});
  saveMonitor(terminalId,monitorIdentity(device));
  window.dispatchEvent(new Event(defaultUsbMonitorChanged));
}
export async function detectDefaultUsbMonitor(terminalId:string):Promise<"connected"|"disconnected"|"unknown">{
  const usb=access();
  try{
    let identity=savedUsbMonitorIdentity(terminalId);
    // A saved identity can be checked by Windows even after Chrome revokes USB access.
    const nativeConfigured=statusConnectorConfigured();
    let nativeState:"connected"|"disconnected"|"unknown"="unknown";
    let enumerationSucceeded=false;
    const attached=usb?await enumerateUsb(usb,()=>usb.getDevices()).then(devices=>{enumerationSucceeded=true;return devices;}).catch(()=>[]):[];
    if(!identity){
      // No prompt on startup: reuse the prior explicit selection, or the sole
      // previously authorized printer-class device. This only monitors USB presence;
      // Windows still decides where receipts actually print.
      const candidates=attached.filter(isPrinterClass);
      if(candidates.length!==1)return "unknown";
      identity=monitorIdentity(candidates[0]);
    }
    const selected=identity;
    const matching=attached.filter(device=>device.vendorId===selected.vendorId&&device.productId===selected.productId&&(!selected.serialNumber||selected.serialNumber===device.serialNumber));
    // Prefer Chrome's already-authorized device. Upgrade an older model-only
    // binding after a firmware change (e.g. Fix USB enables a serial number).
    if(matching.length===1){
      saveMonitor(terminalId,monitorIdentity(matching[0]));
      return "connected";
    }
    saveMonitor(terminalId,identity);
    if(matching.length>1)return "unknown";
    if(nativeConfigured){
      try{nativeState=await nativeUsbPresence(identity);return nativeState;}catch{/* unavailable companion */}
    }
    // The saved identity remains intact so a later USB connect event can recover.
    return enumerationSucceeded&&!nativeConfigured?"disconnected":"unknown";
  }catch{return "unknown";}
}

