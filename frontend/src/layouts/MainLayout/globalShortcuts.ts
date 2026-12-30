import { noteDeviceActivity } from "../../modules/settings/deviceActivity";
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
 let inputCount=0,inputLast=0,inputTarget:EventTarget|null=null;
 const resetInput=()=>{inputCount=0;inputLast=0;inputTarget=null};
 const reset=()=>{buffer="";last=0;if(timer!==undefined)window.clearTimeout(timer);timer=undefined};
 const blocked=()=>visibleElement("[role='listbox'],[role='menu'],.pos-keyboard-overlay,.rex-keyboard-dock,.catalogue-keyboard-overlay,.bulk-keyboard-overlay")||Array.from(document.querySelectorAll<HTMLElement>("[role='dialog']")).some(el=>el.getClientRects().length>0&&!el.closest("[aria-hidden='true']")&&!el.matches("[data-pos-hardware-scan='purchase']"));
 const keydown=(e:KeyboardEvent)=>{
 // Observe the existing keyboard-wedge pattern in text fields without capturing
 // text, changing the input or adding another event listener.
 if(e.target instanceof Element&&isTextTarget(e.target)&&/barcode|sku|බාර්කෝඩ්|තීරු කේත/i.test([e.target.getAttribute("aria-label"),e.target.getAttribute("placeholder")].join(" "))&&!e.target.closest("input[type='password']")&&!e.defaultPrevented&&!e.isComposing&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey){
   const now=performance.now();
   if(e.target!==inputTarget||now-inputLast>140)resetInput();
   if(e.key==="Enter"){if(inputCount>=4)noteDeviceActivity("barcodeScanner");resetInput();}
   else if(/^[A-Za-z0-9._-]$/.test(e.key)){inputTarget=e.target;inputLast=now;inputCount++;}
   else resetInput();
 }else resetInput();
 if(e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey||isTextTarget(e.target)||isTextTarget(document.activeElement)||blocked()){reset();return}
 if(e.key==="F2"){reset();if(scope!=="pos"&&scope!=="purchase"){e.preventDefault();e.stopImmediatePropagation();callbacks.current.onF2()}return}
 const now=performance.now();
 if(e.key==="Enter"){if(buffer.length>=4&&now-last<=140){const code=buffer;reset();e.preventDefault();e.stopImmediatePropagation();noteDeviceActivity("barcodeScanner");callbacks.current.onScan(code);return}reset();return}
 if(!/^[A-Za-z0-9._-]$/.test(e.key)){reset();return}
 if(now-last>100)reset();buffer+=e.key;last=now;if(timer!==undefined)window.clearTimeout(timer);
 timer=window.setTimeout(()=>{const value=buffer.toLowerCase();reset();if(value.length===1&&Object.hasOwn(shortcuts,value)&&!isTextTarget(document.activeElement)&&!blocked()&&!visibleElement("[data-pos-shortcut-protected]"))callbacks.current.onShortcut(shortcuts[value as keyof typeof shortcuts])},160);
 };
 const resetAll=()=>{reset();resetInput()};
 window.addEventListener("keydown",keydown,true);window.addEventListener("blur",resetAll);document.addEventListener("focusin",resetAll);
 return()=>{resetAll();window.removeEventListener("keydown",keydown,true);window.removeEventListener("blur",resetAll);document.removeEventListener("focusin",resetAll)};
 },[enabled,scope]);
}