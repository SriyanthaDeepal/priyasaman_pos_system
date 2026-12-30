// A timeout must not start another OS enumeration while the original call is
// still outstanding. Share one bounded result per browser device API instance.
export function createBoundedDeviceEnumeration<T>(timeoutMs:number,message:string){
  const pending=new WeakMap<EventTarget,Promise<T>>();
  return (source:EventTarget,enumerate:()=>Promise<T>):Promise<T>=>{
    const existing=pending.get(source);
    if(existing)return existing;
    const operation=Promise.resolve().then(enumerate);
    const result=new Promise<T>((resolve,reject)=>{
      const timeout=window.setTimeout(()=>reject(new Error(message)),timeoutMs);
      const finish=()=>{window.clearTimeout(timeout);pending.delete(source);};
      void operation.then(value=>{finish();resolve(value);},error=>{finish();reject(error);});
    });
    // Retain even a timed-out result until the actual driver call finishes.
    // Repeated checks then fail quickly rather than adding new OS requests or
    // more handlers to a hung promise.
    pending.set(source,result);
    return result;
  };
}
