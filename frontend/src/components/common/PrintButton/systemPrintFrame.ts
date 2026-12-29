// One system-print document per POS tab. No extra browser windows/tabs.
let activeFrame: HTMLIFrameElement | undefined;
export function createSystemPrintFrame() {
  if(activeFrame?.isConnected)throw new Error("Another print dialog is open. Close it before printing again.");
  const frame=document.createElement("iframe");
  frame.title="POS print document";
  frame.setAttribute("aria-hidden","true");
  frame.style.cssText="position:fixed;left:-10000px;top:0;width:900px;height:700px;border:0;pointer-events:none;";
  document.body.append(frame);
  activeFrame=frame;
  const printWindow=frame.contentWindow;
  if(!printWindow||!frame.contentDocument){frame.remove();activeFrame=undefined;throw new Error("Cannot initialize system print.");}
  function dispose(){frame.remove();if(activeFrame===frame)activeFrame=undefined;}
  return {
    document:frame.contentDocument,
    dispose,
    print:()=>new Promise<void>((resolve,reject)=>{
      let settled=false;
      const finish=(error?:Error)=>{
        if(settled)return;settled=true;
        window.clearTimeout(timer);
        printWindow.removeEventListener("afterprint",afterPrint);
        window.removeEventListener("afterprint",afterPrint);
        if(error)reject(error);else resolve();
      };
      const afterPrint=()=>finish();
      // Chrome fires afterprint when the preview closes, including cancel.
      const timer=window.setTimeout(()=>finish(new Error("Print dialog did not complete. Check the system print queue.")),180000);
      printWindow.addEventListener("afterprint",afterPrint,{once:true});
      window.addEventListener("afterprint",afterPrint,{once:true});
      try{printWindow.focus();printWindow.print();}
      catch(error){finish(error instanceof Error?error:new Error(String(error)));}
    }),
  };
}
