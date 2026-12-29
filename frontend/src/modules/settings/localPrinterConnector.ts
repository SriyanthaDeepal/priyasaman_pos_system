import type { InstalledPrinter, ReceiptPrinterSettings } from "./receiptPrinter";
export type ReceiptPrintJob=ReceiptPrinterSettings & {html:string;styles:string;title:string};
export type PrinterBridge={list():Promise<InstalledPrinter[]>;printReceipt(job:ReceiptPrintJob):Promise<void>};
const endpoint="http://127.0.0.1:17654";
export const connectorStorageKey="priyasaman-device-connector-v1";
export const printerConnectorChanged="pos:printer-connector-changed";
const validToken=(value:string)=>/^[a-f0-9]{64}$/.test(value);
export function connectorConfigured(){
  try{return validToken(localStorage.getItem(connectorStorageKey)||"");}catch{return false;}
}
function savedToken(){
  try{return localStorage.getItem(connectorStorageKey)||"";}catch{return "";}
}
async function request<T>(token:string,path:"/printers"|"/receipt",job?:ReceiptPrintJob,interactive=false):Promise<T>{
  if(!validToken(token))throw new Error("Pair the local device connector first in Device Connection.");
  if(!window.isSecureContext)throw new Error("The local device connector requires HTTPS.");
  // If Chrome exposes a granular permission, never trigger a fresh prompt from
  // the background monitor. Pairing is initiated by the operator's button.
  if(!interactive&&navigator.permissions&&!["localhost","127.0.0.1","[::1]"].includes(window.location.hostname)){
    try{
      const state=await navigator.permissions.query({name:"loopback-network" as PermissionName});
      if(state.state!=="granted")throw new Error("Allow loopback network access by pairing the device connector again.");
    }catch(error){if(error instanceof Error&&error.message.startsWith("Allow loopback"))throw error;/* older Chrome does not expose this permission name */}
  }
  const controller=new AbortController();
  const timer=window.setTimeout(()=>controller.abort(),job?120000:5000);
  try{
    const response=await fetch(endpoint+path,{
      method:job?"POST":"GET",
      mode:"cors",cache:"no-store",credentials:"omit",redirect:"error",signal:controller.signal,
      headers:{Authorization:"Bearer "+token,...(job?{"Content-Type":"application/json"}:{})},
      ...(job?{body:JSON.stringify(job)}:{})
    });
    const data=await response.json() as T & {error?:string};
    if(!response.ok)throw new Error(data.error||"Device connector request failed.");
    return data;
  }catch(error){
    if(error instanceof TypeError)throw new Error("Cannot reach the device connector. Start it on this computer and allow Chrome local network access.");
    if(error instanceof DOMException&&error.name==="AbortError")throw new Error(job?"Printer response timed out. Check the paper before retrying.":"Device connector did not respond.");
    throw error;
  }finally{window.clearTimeout(timer);}
}
async function list(token:string,interactive=false){
  const data=await request<{printers:InstalledPrinter[]}>(token,"/printers",undefined,interactive);
  if(!Array.isArray(data.printers)||data.printers.some(p=>typeof p.name!=="string"||typeof p.displayName!=="string"||typeof p.isDefault!=="boolean"))throw new Error("Invalid printer list from connector.");
  return data.printers;
}
export async function pairPrinterConnector(code:string){
  const token=code.trim();
  const rows=await list(token,true);
  localStorage.setItem(connectorStorageKey,token);
  window.dispatchEvent(new Event(printerConnectorChanged));
  return rows;
}
export function unpairPrinterConnector(){
  localStorage.removeItem(connectorStorageKey);
  window.dispatchEvent(new Event(printerConnectorChanged));
}
const localBridge:PrinterBridge={
  list:()=>list(savedToken()),
  async printReceipt(job){
    const result=await request<{accepted:boolean}>(savedToken(),"/receipt",job);
    if(!result.accepted)throw new Error("Printer job was not accepted.");
  },
};
export function getSystemPrinterBridge():PrinterBridge|undefined{
  return window.posPrinter||(connectorConfigured()?localBridge:undefined);
}
