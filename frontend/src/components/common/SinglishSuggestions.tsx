import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box, Paper, Popper } from "@mui/material";
import { rememberSinglish, suggestSinhala } from "../../modules/pos/singlishSearch";

type Props={value:string;onChange:(value:string)=>void;enabled:boolean;known?:string[];maxLength?:number};
export default function SinglishSuggestions({value,onChange,enabled,known=[],maxLength}:Props){
 const marker=useRef<HTMLSpanElement>(null);
 const panel=useRef<HTMLDivElement>(null);
 const id=useId();
 const [anchor,setAnchor]=useState<HTMLInputElement|HTMLTextAreaElement|null>(null);
 const [focused,setFocused]=useState(false);
 const [dismissed,setDismissed]=useState<string|null>(null);
 const [active,setActive]=useState(0);
 const token=value.match(/[a-zA-Z]+$/)?.[0]||"";
 const words=useMemo(()=>enabled&&token?Array.from(new Set(suggestSinhala(token,known))).filter(w=>maxLength===undefined||value.length-token.length+w.length<=maxLength).slice(0,48):[],[enabled,token,known,maxLength,value]);
 useLayoutEffect(()=>{
   const node=marker.current;
   if(!node)return;
   let previous:Element|null=node.previousElementSibling;
   let field:HTMLInputElement|HTMLTextAreaElement|null=null;
   while(previous&&!field){
     field=previous.matches("input,textarea")?previous as HTMLInputElement|HTMLTextAreaElement:previous.querySelector("input,textarea");
     previous=previous.previousElementSibling;
   }
   if(!field){const candidates=node.parentElement?.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>("input,textarea");field=candidates?.length===1?candidates[0]:null;}
   setAnchor(field);
   setFocused(document.activeElement===field);
 },[enabled,value]);
 useEffect(()=>{setActive(0);setDismissed(null)},[value]);
 const open=Boolean(enabled&&anchor&&focused&&words.length&&dismissed!==value);
 const choose=(index:number)=>{
   const word=words[index];if(!word)return;
   const next=value.slice(0,-token.length)+word;
   if(maxLength!==undefined&&next.length>maxLength)return;
   rememberSinglish(token,word);setDismissed(value);onChange(next);setActive(0);anchor?.focus();
 };
 useEffect(()=>{
   if(!anchor||!enabled)return;
   const focus=()=>setFocused(true);
   const blur=(event:FocusEvent)=>{if(event.relatedTarget instanceof Node&&panel.current?.contains(event.relatedTarget))return;setFocused(false);};
   const outside=(e:PointerEvent)=>{const target=e.target as Node;if(!anchor.contains(target)&&!panel.current?.contains(target)){setDismissed(value);setFocused(false)}};
   const key:EventListener=(event)=>{
     if(!(event instanceof KeyboardEvent))return;
     const e=event;
     if(!open||e.isComposing)return;
     if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();e.stopPropagation();setActive(i=>(i+(e.key==="ArrowDown"?1:words.length-1))%words.length);}
     else if(e.key==="Enter"){e.preventDefault();e.stopPropagation();choose(active);}
     else if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setDismissed(value);}
   };
   anchor.addEventListener("focus",focus);anchor.addEventListener("blur",blur as EventListener);anchor.addEventListener("keydown",key,true);document.addEventListener("pointerdown",outside,true);
   return()=>{anchor.removeEventListener("focus",focus);anchor.removeEventListener("blur",blur as EventListener);anchor.removeEventListener("keydown",key,true);document.removeEventListener("pointerdown",outside,true)};
 });
 useEffect(()=>{if(open)panel.current?.querySelector('[data-active="true"]')?.scrollIntoView({block:"nearest"});},[active,open]);
 useEffect(()=>{
   if(!anchor||!open)return;
   const old=anchor.getAttribute("aria-controls");anchor.setAttribute("aria-controls",id);anchor.setAttribute("aria-expanded","true");anchor.setAttribute("aria-activedescendant",id+"-"+active);
   return()=>{if(old===null)anchor.removeAttribute("aria-controls");else anchor.setAttribute("aria-controls",old);anchor.removeAttribute("aria-expanded");anchor.removeAttribute("aria-activedescendant");};
 },[anchor,open,id,active]);
 return <><span ref={marker} style={{display:"none"}} aria-hidden="true"/><Popper open={open} anchorEl={anchor} placement="bottom-start" modifiers={[{name:"offset",options:{offset:[0,6]}},{name:"flip",enabled:true},{name:"preventOverflow",options:{padding:8}}]} sx={{zIndex:17000,width:anchor?Math.min(360,Math.max(220,anchor.getBoundingClientRect().width)):260,maxWidth:"calc(100vw - 16px)"}}>
 <Paper ref={panel} elevation={8} sx={{border:"1px solid #d5e0da",borderRadius:2,p:1,background:"#fff",color:"#23374b"}} onPointerDown={e=>{if(e.pointerType==="mouse"||e.pointerType==="pen")e.preventDefault()}} onMouseDown={e=>e.preventDefault()}>
 <Box sx={{display:"flex",alignItems:"center",justifyContent:"space-between",px:1,py:.5,fontSize:11,color:"#64748b"}}><span>සිංහල යෝජනා</span><button type="button" aria-label="යෝජනා වසන්න" onClick={()=>setDismissed(value)} style={{border:0,background:"transparent",cursor:"pointer",color:"#64748b",fontSize:18}}>×</button></Box>
 <Box id={id} role="listbox" aria-label="සිංහල වචන යෝජනා" sx={{maxHeight:"min(220px,35dvh)",overflowY:"auto",scrollbarWidth:"none","&::-webkit-scrollbar":{display:"none"}}}>
 {words.map((word,i)=><Box component="button" type="button" role="option" aria-selected={active===i} id={id+"-"+i} data-active={active===i} key={word} onMouseEnter={()=>setActive(i)} onClick={()=>choose(i)} sx={{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",minHeight:36,px:1.25,py:.75,mb:.5,borderRadius:1.5,border:"1px solid",borderColor:active===i?"#91cbaa":"#e2e8e5",background:active===i?"#ddf8e6":"#f8faf9",color:active===i?"#08712b":"#23374b",fontFamily:"inherit",fontSize:14,fontWeight:active===i?700:500,cursor:"pointer",textAlign:"left","&:hover":{background:"#e8f5ed"}}}><span>{word}</span>{active===i&&<span style={{fontSize:10}}>Enter ↵</span>}</Box>)}
 </Box>
 <Box component="button" type="button" onClick={()=>setDismissed(value)} sx={{display:"flex",justifyContent:"space-between",gap:1,width:"100%",border:0,borderTop:"1px solid #e2e8e5",background:"transparent",color:"#64748b",fontSize:11,p:1,cursor:"pointer"}}><span>“{token}” එලෙසම තබන්න</span><span>Esc</span></Box>
 </Paper></Popper></>;
}
