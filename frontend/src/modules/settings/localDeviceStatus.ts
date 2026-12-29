// Separate, read-only Windows status connector; never used for printing.
export const statusConnectorStorageKey="priyasaman-device-status-v1";
const changed="pos:default-usb-monitor-changed";
const base="http://127.0.0.1:17655";
const valid=(token:string)=>/^[a-f0-9]{64}$/.test(token);
function token(){try{return localStorage.getItem(statusConnectorStorageKey)||"";}catch{return "";}}
export function statusConnectorConfigured(){return valid(token());}
async function request<T>(code:string,path:string,interactive=false):Promise<T>{
  if(!valid(code)||!window.isSecureContext)throw new Error("Pair the Windows status connector over HTTPS.");
  if(!interactive&&navigator.permissions&&!["localhost","127.0.0.1","[::1]"].includes(window.location.hostname)){
    try{
      const permission=await navigator.permissions.query({name:"loopback-network" as PermissionName});
      if(permission.state!=="granted")throw new Error("Local network permission required.");
    }catch(error){if(error instanceof Error&&error.message==="Local network permission required.")throw error;}
  }
  const abort=new AbortController();
  const timeout=window.setTimeout(()=>abort.abort(),6500);
  try{
    const response=await fetch(base+path,{mode:"cors",cache:"no-store",credentials:"omit",redirect:"error",headers:{Authorization:"Bearer "+code},signal:abort.signal});
    if(!response.ok)throw new Error("Windows status connector unavailable.");
    return await response.json() as T;
  }finally{window.clearTimeout(timeout);}
}
export async function pairStatusConnector(code:string){
  const key=code.trim();
  const response=await request<{ready:boolean}>(key,"/health",true);
  if(response.ready!==true)throw new Error("Windows status connector unavailable.");
  localStorage.setItem(statusConnectorStorageKey,key);
  window.dispatchEvent(new Event(changed));
}
export function unpairStatusConnector(){
  localStorage.removeItem(statusConnectorStorageKey);
  window.dispatchEvent(new Event(changed));
}
export async function nativeUsbPresence(identity:{vendorId:number;productId:number;serialNumber?:string}):Promise<"connected"|"disconnected"|"unknown">{
  const query=new URLSearchParams({vid:String(identity.vendorId),pid:String(identity.productId)});
  if(identity.serialNumber)query.set("serial",identity.serialNumber);
  const result=await request<{state:string}>(token(),"/usb-presence?"+query.toString());
  return result.state==="connected"||result.state==="disconnected"?result.state:"unknown";
}
