import { useMemo, useState } from "react";
import { rememberSinglish, suggestSinhala } from "../../modules/pos/singlishSearch";

type Props={value:string;onChange:(value:string)=>void;enabled:boolean;known?:string[];maxLength?:number};
// Keep raw input editable; only commit a conversion on explicit selection.
export default function SinglishSuggestions({value,onChange,enabled,known=[],maxLength}:Props){
 const [expanded,setExpanded]=useState(false);
 const token=value.match(/[a-zA-Z]+$/)?.[0]||"";
 const words=useMemo(()=>enabled&&token?suggestSinhala(token,known):[],[enabled,token,known]);
 if(!words.length)return null;
 return <div role="group" aria-label="Sinhala word suggestions" style={{display:"flex",flexWrap:"wrap",gap:4,marginTop:4,maxHeight:expanded?100:62,overflowY:"auto"}}>
 {words.slice(0,expanded?48:8).map(word=><button key={word} type="button" style={{fontSize:13,padding:"3px 7px",border:"1px solid #cbd5e1",borderRadius:5,background:"#f8fafc",color:"#064e3b",cursor:"pointer"}} onMouseDown={e=>e.preventDefault()} onClick={()=>{const next=value.slice(0,-token.length)+word;if(maxLength!==undefined&&next.length>maxLength)return;rememberSinglish(token,word);onChange(next);setExpanded(false);}}>{word}</button>)}
 {words.length>8&&<button type="button" onClick={()=>setExpanded(v=>!v)}>{expanded?"Less":"More"}</button>}
 </div>;
}
