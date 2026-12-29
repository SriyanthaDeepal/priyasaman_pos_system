// Optional direct WebUSB for ESC/POS devices exposing a printer-class bulk OUT
// endpoint. Windows driver-bound printers should use the local driver connector.
type UsbEndpoint={endpointNumber:number;direction:"in"|"out";type:string};
type UsbAlternate={alternateSetting:number;interfaceClass:number;endpoints:UsbEndpoint[]};
type UsbInterface={interfaceNumber:number;alternate:UsbAlternate;alternates:UsbAlternate[]};
type UsbConfiguration={configurationValue:number;interfaces:UsbInterface[]};
type UsbDevice={
  vendorId:number;productId:number;serialNumber?:string;productName?:string;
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
export async function listWebUsbPrinterPorts(){
  const usb=access();if(!usb)return [];
  return (await usb.getDevices()).filter(device=>Boolean(route(device))).map(port);
}
export async function chooseWebUsbPrinterPort(){
  const usb=access();if(!usb)throw new Error("WebUSB requires supported Chrome over HTTPS.");
  const selected=await usb.requestDevice({filters:[{classCode:7}]});
  if(!route(selected))throw new Error("Select a USB ESC/POS printer with a printer-class bulk output interface.");
  return port(selected);
}
