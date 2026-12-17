import { useState } from "react";
import type { WheelEvent } from "react";
import "./BoundedTimePicker.css";

type Props = { language?:"EN"|"SI"; label: string; value: string; onChange: (value: string) => void; expanded?: boolean; onExpandedChange?: (open:boolean)=>void; singleEditor?: boolean; clearOnFocus?: boolean };
const hours = [12,1,2,3,4,5,6,7,8,9,10,11];
function parse(value:string){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return {hour:12,minute:0,period:"AM" as const};
  const [h,m]=value.split(":").map(Number);
  return {hour:h%12||12,minute:m,period:h>=12?"PM" as const:"AM" as const};
}
export default function BoundedTimePicker({label,value,onChange,language="EN",expanded,onExpandedChange,singleEditor=false,clearOnFocus=false}:Props){
  const translations:Record<string,string>={"Any time":"ඕනෑම වේලාවක්","Hour":"පැය","Minute":"මිනිත්තු","Period":"පෙ.ව. / ප.ව.","AM":"පෙ.ව.","PM":"ප.ව.","Clear":"ඉවත් කරන්න","Done":"තහවුරු කරන්න","Previous hour":"පෙර පැය","Next hour":"ඊළඟ පැය","Previous minute":"පෙර මිනිත්තුව","Next minute":"ඊළඟ මිනිත්තුව","Scroll to adjust hours; stops at 12 and 11":"පැය වෙනස් කිරීමට ස්ක්‍රෝල් කරන්න","Scroll to adjust minutes; stops at 00 and 59":"මිනිත්තු වෙනස් කිරීමට ස්ක්‍රෝල් කරන්න"};
  const t=(v:string)=>language==="SI"?translations[v]??v:v;
  const [localOpen,setLocalOpen]=useState(false);
  const [editing,setEditing]=useState<{unit:"hour"|"minute";text:string}|null>(null);
  const open=expanded??localOpen;
  const setOpen=(next:boolean)=>{if(expanded===undefined)setLocalOpen(next);onExpandedChange?.(next)};
  const time=parse(value);
  const update=(hour:number,minute:number,period:"AM"|"PM")=>onChange(String(hour%12+(period==="PM"?12:0)).padStart(2,"0")+":"+String(minute).padStart(2,"0"));
  // Clear only the visible draft on focus; never clear the committed filter.
  const editNumber=(unit:"hour"|"minute",raw:string)=>{
    if(clearOnFocus&&raw===""){setEditing({unit,text:""});return;}
    const n=Number(raw),min=unit==="hour"?1:0,max=unit==="hour"?12:59;
    if(!Number.isInteger(n)||n<min||n>max)return;
    if(clearOnFocus)setEditing({unit,text:raw});
    if(unit==="hour")update(n,time.minute,time.period);
    else update(time.hour,n,time.period);
  };
  const hourIndex=hours.indexOf(time.hour);
  const adjustHour=(delta:number)=>{const next=hours[Math.max(0,Math.min(11,hourIndex+delta))];if(editing?.unit==="hour")setEditing({unit:"hour",text:String(next)});update(next,time.minute,time.period);};
  const adjustMinute=(delta:number)=>{const next=Math.max(0,Math.min(59,time.minute+delta));if(editing?.unit==="minute")setEditing({unit:"minute",text:String(next)});update(time.hour,next,time.period);};
  const wheel=(event:WheelEvent<HTMLDivElement>,unit:"hour"|"minute")=>{event.stopPropagation();if(event.deltaY===0)return;const step=event.deltaY>0?1:-1;if(unit==="hour")adjustHour(step);else adjustMinute(step);};
  return <div className={"sales-bounded-time"+(singleEditor?" single-editor":"")+(open?" expanded":"")}><span className="sales-bounded-label">{label}</span><div className="sales-bounded-field"><button type="button" className="sales-bounded-trigger" aria-expanded={open} onClick={()=>setOpen(!open)}>{value?time.hour+":"+String(time.minute).padStart(2,"0")+" "+t(time.period):t("Any time")} <span>▾</span></button>{singleEditor&&value&&<button type="button" className="sales-bounded-clear" aria-label={label+" "+t("Clear")} title={t("Clear")} onClick={()=>{onChange("");setOpen(false)}}>×</button>}</div>{open&&<div className="sales-bounded-panel"><div className="sales-bounded-columns"><div className="sales-bounded-unit sales-bounded-wheel" onWheel={e=>wheel(e,"hour")} title={t("Scroll to adjust hours; stops at 12 and 11")}><span>{t("Hour")}</span><button type="button" disabled={hourIndex===0} onClick={()=>adjustHour(-1)} aria-label={t("Previous hour")}>▲</button><input aria-label={label+" "+t("Hour")} type="number" inputMode="numeric" min={1} max={12} value={editing?.unit==="hour"?editing.text:time.hour} onFocus={()=>{if(clearOnFocus)setEditing({unit:"hour",text:""})}} onBlur={()=>setEditing(null)} onChange={e=>editNumber("hour",e.target.value)}/><button type="button" disabled={hourIndex===11} onClick={()=>adjustHour(1)} aria-label={t("Next hour")}>▼</button></div><div className="sales-bounded-unit sales-bounded-wheel" onWheel={e=>wheel(e,"minute")} title={t("Scroll to adjust minutes; stops at 00 and 59")}><span>{t("Minute")}</span><button type="button" disabled={time.minute===0} onClick={()=>adjustMinute(-1)} aria-label={t("Previous minute")}>▲</button><input aria-label={label+" "+t("Minute")} type="number" inputMode="numeric" min={0} max={59} value={editing?.unit==="minute"?editing.text:time.minute} onFocus={()=>{if(clearOnFocus)setEditing({unit:"minute",text:""})}} onBlur={()=>setEditing(null)} onChange={e=>editNumber("minute",e.target.value)}/><button type="button" disabled={time.minute===59} onClick={()=>adjustMinute(1)} aria-label={t("Next minute")}>▼</button></div><div className="sales-bounded-unit sales-bounded-period"><span>{t("Period")}</span><button type="button" className={time.period==="AM"?"chosen":""} onClick={()=>update(time.hour,time.minute,"AM")}>{t("AM")}</button><button type="button" className={time.period==="PM"?"chosen":""} onClick={()=>update(time.hour,time.minute,"PM")}>{t("PM")}</button></div></div>{!singleEditor&&<div className="sales-bounded-actions"><button type="button" onClick={()=>{onChange("");setOpen(false)}}>{t("Clear")}</button><button type="button" onClick={()=>{if(!value)update(time.hour,time.minute,time.period);setOpen(false)}}>{t("Done")}</button></div>}</div>}</div>;
}
