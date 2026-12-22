import {useRef,useState} from "react";
import {Add,Remove,LocalPrintshopOutlined} from "@mui/icons-material";
import {Dialog,DialogTitle,DialogContent,DialogActions,Button} from "@mui/material";
import BarcodeDisplay from "../../components/common/BarcodeDisplay/BarcodeDisplay";
import AppSnackbar from "../../components/common/AppSnackbar";
import "./BarcodePrintDialog.css";

const ean13=(v:string)=>/^\d{13}$/.test(v)&&((10-v.slice(0,12).split("").reduce((sum,d,i)=>sum+Number(d)*(i%2===0?1:3),0)%10)%10===Number(v[12]));
type Props={name:string;barcode:string;language:"EN"|"SI";onClose:()=>void};

// Mount only while open: quantity resets to one on each new print job.
export default function BarcodePrintDialog({name,barcode,language,onClose}:Props){
 const l=(en:string,si:string)=>language==="SI"?si:en;
 const [warning,setWarning]=useState("");
 const [printQuantity,setPrintQuantity]=useState("1");
 const previousPrintQuantity=useRef("1");
 const maxPrintQuantity=1000;
 const printCount=Number(printQuantity);
 const validPrintQuantity=/^\d+$/.test(printQuantity)&&Number.isInteger(printCount)&&printCount>=1&&printCount<=maxPrintQuantity;
 const adjustPrintQuantity=(delta:number)=>setPrintQuantity(String(Math.min(maxPrintQuantity,Math.max(1,(validPrintQuantity?printCount:1)+delta))));
 const printRef=useRef<HTMLDivElement>(null);
 const print=()=>{
   if(!validPrintQuantity)return;
   const label=printRef.current;
   const svg=label?.querySelector("svg[data-barcode],svg:not(.MuiSvgIcon-root)");
   if(!label||!svg?.childNodes.length){setWarning(l("Enter a valid barcode before printing.","වලංගු බාර්කෝඩ් එකක් අවශ්‍යයි."));return}
   // Keep the on-screen preview as one label; print only the requested copies.
   document.querySelector(".catalogue-print-job")?.remove();
   const job=document.createElement("div");
   job.className="catalogue-print-job";
   for(let index=0;index<printCount;index++){
     const copy=label.cloneNode(true) as HTMLDivElement;
     copy.classList.add("catalogue-print-copy");
     job.appendChild(copy);
   }
   document.body.appendChild(job);
   const cleanup=()=>job.remove();
   window.addEventListener("afterprint",cleanup,{once:true});
   try{window.print()}catch{
     window.removeEventListener("afterprint",cleanup);
     cleanup();
     setWarning(l("Printing could not start.","මුද්‍රණය ආරම්භ කළ නොහැකි විය."));
   }
 };

 return <>
 <Dialog className="catalogue-print-dialog" open onClose={onClose} maxWidth="xs" fullWidth>
   <DialogTitle>{l("Print Barcode","බාර්කෝඩ් මුද්‍රණය")}</DialogTitle>
   <DialogContent>
     <div className="catalogue-print-label" ref={printRef}><strong>{name}</strong><BarcodeDisplay value={barcode.trim()} format={ean13(barcode.trim())?"EAN13":"CODE128"} showDownload={false} height={65} width={1.5}/></div>
     <div className="catalogue-print-quantity">
       <label htmlFor="catalogue-print-quantity-input">{l("Print quantity","මුද්‍රණය කරන ප්‍රමාණය")}</label>
       <div className="catalogue-print-stepper">
         <button type="button" aria-label={l("Decrease quantity","ප්‍රමාණය අඩු කරන්න")} disabled={validPrintQuantity&&printCount===1} onClick={()=>adjustPrintQuantity(-1)}><Remove/></button>
         <input id="catalogue-print-quantity-input" type="number" min={1} max={maxPrintQuantity} step={1} inputMode="numeric" value={printQuantity} onChange={e=>setPrintQuantity(e.target.value)} onFocus={()=>{if(validPrintQuantity)previousPrintQuantity.current=printQuantity;setPrintQuantity("")}} onBlur={e=>{if(e.target.value==="")setPrintQuantity(previousPrintQuantity.current)}} aria-invalid={printQuantity!==""&&!validPrintQuantity} aria-describedby={printQuantity!==""&&!validPrintQuantity?"catalogue-print-quantity-error":undefined}/>
         <button type="button" aria-label={l("Increase quantity","ප්‍රමාණය වැඩි කරන්න")} disabled={validPrintQuantity&&printCount===maxPrintQuantity} onClick={()=>adjustPrintQuantity(1)}><Add/></button>
       </div>
     </div>
     {printQuantity!==""&&!validPrintQuantity&&<p id="catalogue-print-quantity-error" className="catalogue-print-error" role="alert">{l("Enter a whole number from 1 to 1,000.","1 සිට 1,000 දක්වා පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න.")}</p>}
   </DialogContent>
   <DialogActions>
     <Button className="catalogue-print-close" onClick={onClose}>{l("Close","වසන්න")}</Button>
     <Button className="catalogue-print-submit" variant="contained" disabled={!validPrintQuantity} startIcon={<LocalPrintshopOutlined/>} onClick={print}>{l("Print","මුද්‍රණය")}{validPrintQuantity?` (${printCount})`:""}</Button>
   </DialogActions>
 </Dialog>
 <AppSnackbar open={!!warning} severity="warning" message={warning} onClose={()=>setWarning("")} autoHideDuration={2000}/>
 </>;
}
