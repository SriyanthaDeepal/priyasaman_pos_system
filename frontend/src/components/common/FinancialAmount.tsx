import {useLayoutEffect,useRef} from "react";
import "./FinancialAmount.css";
/** Displays the existing formatted amount without changing precision or posting values. */
export default function FinancialAmount({value}:{value:string}){
 const host=useRef<HTMLSpanElement>(null),content=useRef<HTMLSpanElement>(null);
 useLayoutEffect(()=>{
  const box=host.current,node=content.current;if(!box||!node)return;
  let active=true;
  const fit=()=>{if(!active)return;node.style.fontSize="";const width=box.clientWidth;if(width<=0)return;const natural=node.getBoundingClientRect().width;const size=parseFloat(getComputedStyle(node).fontSize);if(natural>width&&Number.isFinite(size)&&natural>0){const fitted=Math.floor(size*width/natural*10)/10;node.style.fontSize=Math.max(12,Math.min(size,fitted))+"px";}};
  fit();const observer=new ResizeObserver(fit);observer.observe(box);void document.fonts?.ready.then(fit);
  return()=>{active=false;observer.disconnect();};
 },[value]);
 return <span className="pos-financial-amount" ref={host} title={value}><span className="pos-financial-amount-text" ref={content}>{value.replace(/\s+/g,"\u00a0")}</span></span>;
}
