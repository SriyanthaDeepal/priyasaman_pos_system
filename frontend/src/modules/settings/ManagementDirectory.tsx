import { useState } from "react";
import { Search, EditOutlined } from "@mui/icons-material";
type Row = { id: string; name: string; code: string; detail: string; status: string; active: boolean };
export default function ManagementDirectory({ rows, selected, onSelect, disabled, title, language }: {
 rows: Row[]; selected?: string; onSelect: (id: string) => void; disabled: boolean; title: string; language: "EN" | "SI";
}) {
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("all");
 const [page,setPage]=useState(1);
 const t=(en:string,si:string)=>language==="SI"?si:en;
 const filtered=rows.filter(r=>(filter==="all" || r.active===(filter==="active")) && [r.name,r.code,r.detail].join(" ").toLowerCase().includes(query.toLowerCase()));
 const pages=Math.max(1,Math.ceil(filtered.length/8)), current=Math.min(page,pages);
 return <section className="st-management-directory"><h3>{title}</h3>
 <div className="st-management-search"><Search/><input aria-label={t("Search records","වාර්තා සොයන්න")} placeholder={t("Search by name or code…","නම හෝ කේතය අනුව සොයන්න…")} value={query} onChange={event=>{setQuery(event.target.value);setPage(1)}}/></div>
 <div className="st-branch-tabs">{["all","active","inactive"].map((f,i)=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setPage(1)}}>{[t("All","සියල්ල"),t("Active / Ready","සක්‍රිය / සූදානම්"),t("Inactive / Setup","අක්‍රිය / සැකසීම")][i]}</button>)}</div>
 <div className="st-management-table"><table><thead><tr><th>{t("Name / Code","නම / කේතය")}</th><th>{t("Assignment","අනුයුක්තිය")}</th><th>{t("Status","තත්ත්වය")}</th></tr></thead><tbody>{filtered.slice((current-1)*8,current*8).map(r=><tr key={r.id} className={selected===r.id?"selected":""}><td><button type="button" disabled={disabled} onClick={()=>onSelect(r.id)}><strong>{r.name}</strong><small>{r.code}</small></button></td><td>{r.detail}</td><td><span className={r.active?"ready":"inactive"}>{r.status}</span></td></tr>)}</tbody></table>{!filtered.length&&<p>{t("No matching records","ගැළපෙන වාර්තා නැත")}</p>}</div>
 <footer><small>{filtered.length} / {rows.length}</small><button type="button" disabled={current===1} onClick={()=>setPage(current-1)}>‹</button><span>{current} / {pages}</span><button type="button" disabled={current===pages} onClick={()=>setPage(current+1)}>›</button></footer></section>;
}
export function ManagementEdit({onClick,language}:{onClick:()=>void;language:"EN"|"SI"}) {return <button className="st-reset st-management-edit" type="button" onClick={onClick}><EditOutlined/>{language==="SI"?"සංස්කරණය":"Edit"}</button>}
