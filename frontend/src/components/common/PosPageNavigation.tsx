import "./PosPageNavigation.css";

type Props={page:number; pageCount:number; onChange:(page:number)=>void; language?:"EN"|"SI"; className?:string; disabled?:boolean};

// Zero-based navigation shared by paginated tables; no change to page sizes or data.
export default function PosPageNavigation({page,pageCount,onChange,language="EN",className="",disabled=false}:Props){
 const count=Math.max(1,pageCount),current=Math.max(0,Math.min(page,count-1));
 const dotCount=Math.min(5,count),first=Math.max(0,Math.min(current-2,count-dotCount));
 const label=language==="SI"?`පිටුව ${current+1} / ${count}`:`Page ${current+1} of ${count}`;
 return <div className={`pos-page-navigation ${className}`}>
   <button type="button" aria-label={language==="SI"?"පෙර පිටුව":"Previous page"} disabled={disabled||current===0} onClick={()=>onChange(current-1)}>‹</button>
   <span className="pos-page-indicator" role="img" aria-label={label} title={label}>
     {first>0&&<span className="pos-page-more" aria-hidden="true">…</span>}
     {Array.from({length:dotCount},(_,i)=>first+i).map(n=><span key={n} className={"pos-page-indicator-dot"+(n===current?" active":"")} aria-hidden="true"/>)}
     {first+dotCount<count&&<span className="pos-page-more" aria-hidden="true">…</span>}
   </span>
   <button type="button" aria-label={language==="SI"?"ඊළඟ පිටුව":"Next page"} disabled={disabled||current===count-1} onClick={()=>onChange(current+1)}>›</button>
 </div>;
}
