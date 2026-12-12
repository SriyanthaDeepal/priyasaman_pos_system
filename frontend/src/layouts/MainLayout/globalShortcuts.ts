import {useEffect,useRef} from "react";
export const shortcuts={b:"billing",r:"return",p:"purchase"} as const;
export type Shortcut=typeof shortcuts[keyof typeof shortcuts];
export const scanEvent="pos:hardware-barcode";
export const scannerOpenEvent="pos:open-scanner";
export function isTextTarget(target:EventTarget|null){return target instanceof Element&&!!target.closest("input,textarea,select,[contenteditable]:not([contenteditable='false']),[role='combobox'],[role='textbox']")}
export function visibleElement(selector:string){return Array.from(document.querySelectorAll<HTMLElement>(selector)).some(el=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden"&&!el.closest("[aria-hidden='true']"))}
export function useGlobalShortcuts({enabled,scope,onShortcut,onScan,onF2}:{enabled:boolean;scope:string;onShortcut:(key:Shortcut)=>void;onScan:(code:string)=>void;onF2:()=>void}){
 const callbacks=useRef({onShortcut,onScan,onF2});callbacks.current={onShortcut,onScan,onF2};
 useEffect(()=>{if(!enabled)return;let buffer="",last=0,timer:number|undefined;
 const reset=()=>{buffer="";last=0;if(timer!==undefined)window.clearTimeout(timer);timer=undefined};
 const blocked=()=>visibleElement("[role='listbox'],[role='menu'],.pos-keyboard-overlay,.rex-keyboard-dock,.catalogue-keyboard-overlay,.bulk-keyboard-overlay")||Array.from(document.querySelectorAll<HTMLElement>("[role='dialog']")).some(el=>el.getClientRects().length>0&&!el.closest("[aria-hidden='true']")&&!el.matches("[data-pos-hardware-scan='purchase']"));
 const keydown=(e:KeyboardEvent)=>{
 if(e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey||isTextTarget(e.target)||isTextTarget(document.activeElement)||blocked()){reset();return}
 if(e.key==="F2"){reset();if(scope!=="pos"&&scope!=="purchase"){e.preventDefault();e.stopImmediatePropagation();callbacks.current.onF2()}return}
 const now=performance.now();
 if(e.key==="Enter"){if(buffer.length>=4&&now-last<=140){const code=buffer;reset();e.preventDefault();e.stopImmediatePropagation();callbacks.current.onScan(code);return}reset();return}
 if(!/^[A-Za-z0-9._-]$/.test(e.key)){reset();return}
 if(now-last>100)reset();buffer+=e.key;last=now;if(timer!==undefined)window.clearTimeout(timer);
 timer=window.setTimeout(()=>{const value=buffer.toLowerCase();reset();if(value.length===1&&Object.hasOwn(shortcuts,value)&&!isTextTarget(document.activeElement)&&!blocked()&&!visibleElement("[data-pos-shortcut-protected]"))callbacks.current.onShortcut(shortcuts[value as keyof typeof shortcuts])},160);
 };
 window.addEventListener("keydown",keydown,true);window.addEventListener("blur",reset);document.addEventListener("focusin",reset);
 return()=>{reset();window.removeEventListener("keydown",keydown,true);window.removeEventListener("blur",reset);document.removeEventListener("focusin",reset)};
 },[enabled,scope]);
}