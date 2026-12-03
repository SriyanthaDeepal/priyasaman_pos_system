import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import { useMemo, useState } from "react";
import { Add, DownloadOutlined, UploadOutlined, GroupsOutlined, ShoppingCartOutlined, AccessTimeOutlined, PaidOutlined, WarningAmberOutlined, Search,  EditOutlined, PersonOutlined, PhoneOutlined, EmailOutlined, PlaceOutlined, BarChartOutlined, ReceiptLongOutlined, CreditCardOutlined, ArrowBackIosNew, ArrowForwardIos, Close } from "@mui/icons-material";
import "./SuppliersPage.css";

type Supplier = {id:string;name:string;category:string;contact:string;phone:string;email:string;address:string;active:boolean};
const seed:Supplier[]=[
{id:"SUP-0001",name:"Lanka Traders",category:"Groceries",contact:"Mr. Nishan Perera",phone:"077 123 4567",email:"nishan@lankatraders.lk",address:"No. 120, Negombo Rd, Ja-Ela, Sri Lanka",active:true},
{id:"SUP-0002",name:"Ceylon Groceries",category:"Groceries",contact:"Ms. Priya Silva",phone:"071 234 5678",email:"priya@ceylongroceries.lk",address:"Colombo, Sri Lanka",active:true},
{id:"SUP-0003",name:"Island Distributors",category:"Household",contact:"Mr. Ruwan Fernando",phone:"077 345 6789",email:"ruwan@islanddist.lk",address:"Gampaha, Sri Lanka",active:true},
{id:"SUP-0004",name:"Green Mart Suppliers",category:"Beverages",contact:"Ms. Sanduni Jayasinghe",phone:"071 456 7890",email:"sanduni@greenmart.lk",address:"Colombo, Sri Lanka",active:true},
{id:"SUP-0005",name:"Agri Supplies (Pvt) Ltd",category:"Groceries",contact:"Mr. Amal Wijesinghe",phone:"077 567 8901",email:"amal@agrisupplies.lk",address:"Kandy, Sri Lanka",active:true}
];
type Props={language?:"EN"|"SI";onNotice:(message:string)=>void};
const supplierLabels: Record<string,string> = {
  "Suppliers Management": "සැපයුම්කරුවන් කළමනාකරණය",
  "Manage supplier information, contacts, and purchase history.": "සැපයුම්කරුවන්ගේ විස්තර සහ මිලදී ගැනීම් කළමනාකරණය කරන්න.",
  "Import Suppliers": "ගොනුවකින් එක් කරන්න",
  "Export": "දත්ත ලබාගන්න",
  "Add Supplier (F2)": "සැපයුම්කරුවෙකු එක් කරන්න (F2)",
  "Total Suppliers": "මුළු සැපයුම්කරුවන්",
  "Active Suppliers": "සක්‍රීය සැපයුම්කරුවන්",
  "Pending Orders": "ලැබීමට ඇති ඇණවුම්",
  "Total Purchase Value": "මුළු ගැනුම් වටිනාකම",
  "Outstanding Payments": "ගෙවීමට ඇති මුදල",
  "All Suppliers": "සියලු සැපයුම්කරුවන්",
  "Active": "සක්‍රීය",
  "Inactive": "අක්‍රීය",
  "With Pending Orders": "ලැබීමට ඇති ඇණවුම් සහිත",
  "With Outstanding Payments": "ගෙවීමට මුදල් ඇති",
  "Search by supplier name, contact, or email...": "නම, දුරකථන අංකය හෝ ඊමේල් අනුව සොයන්න...",
  "Supplier Name": "සැපයුම්කරුගේ නම",
  "Contact Person": "සම්බන්ධ විය යුතු පුද්ගලයා",
  "Phone": "දුරකථන අංකය",
  "Email": "ඊමේල්",
  "Status": "තත්ත්වය",
  "✓ Active": "✓ සක්‍රීය",
  "No suppliers match your filters.": "ගැළපෙන සැපයුම්කරුවන් හමු නොවීය.",
  "Rows per page:": "පිටුවකට පේළි:",
  "Supplier Details": "සැපයුම්කරුගේ විස්තර",
  "Edit": "වෙනස් කරන්න",
  "Supplier ID:": "සැපයුම්කරුගේ අංකය:",
  "Address": "ලිපිනය",
  "Purchase Summary": "මිලදී ගැනීම් සාරාංශය",
  "Last 6 Months": "පසුගිය මාස 6",
  "Last 3 Months": "පසුගිය මාස 3",
  "Last 12 Months": "පසුගිය මාස 12",
  "Total Orders": "මුළු ඇණවුම්",
  "Total Value": "මුළු වටිනාකම",
  "Outstanding": "ගෙවීමට ඇති මුදල",
  "Purchase History": "මිලදී ගැනීම් ඉතිහාසය",
  "Payment History": "ගෙවීම් ඉතිහාසය",
  "Select a supplier to view details.": "විස්තර බැලීමට සැපයුම්කරුවෙකු තෝරන්න.",
  "Edit Supplier": "සැපයුම්කරුගේ විස්තර වෙනස් කරන්න",
  "Add Supplier": "සැපයුම්කරුවෙකු එක් කරන්න",
  "Active Supplier": "සක්‍රීය සැපයුම්කරුවෙකි",
  "Cancel": "අවලංගු කරන්න",
  "Save Supplier": "විස්තර සුරකින්න",
  "Close": "වසන්න",
  "Detailed supplier-specific transactions will appear here when supplier records are connected to purchase orders and payments.": "සැපයුම්කරුවන්ගේ වාර්තා ඇණවුම් සහ ගෙවීම් සමඟ සම්බන්ධ කළ පසු ගනුදෙනු විස්තර මෙහි පෙන්වනු ඇත.",
  "Supplier name is required.": "සැපයුම්කරුගේ නම ඇතුළත් කරන්න.",
  "Supplier updated.": "සැපයුම්කරුගේ විස්තර යාවත්කාලීන කරන ලදී.",
  "Supplier added.": "සැපයුම්කරු එක් කරන ලදී.",
  "Unable to read supplier CSV.": "සැපයුම්කරුවන්ගේ CSV ගොනුව කියවිය නොහැක."
};
export default function SuppliersPage({onNotice,language="EN"}:Props){
const tr=(v:string)=>language==='SI'?(supplierLabels[v]??v):v;
const money=(n:number)=>(language==='SI'?'රු. ':'Rs. ')+n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const [suppliers,setSuppliers]=useState<Supplier[]>(seed);
const [selectedId,setSelectedId]=useState("SUP-0001");
const [filter,setFilter]=useState("All Suppliers");
const [query,setQuery]=useState("");

const [page,setPage]=useState(1);
const [perPage,setPerPage]=useState(10);
const [dialog,setDialog]=useState(false);
const [editing,setEditing]=useState<string|null>(null);
const empty:Supplier={id:"",name:"",category:"Groceries",contact:"",phone:"",email:"",address:"",active:true};
const [draft,setDraft]=useState<Supplier>(empty);
const [period,setPeriod]=useState("Last 6 Months");
const [history,setHistory]=useState<"Purchase History"|"Payment History"|null>(null);
const selected=suppliers.find(s=>s.id===selectedId)??suppliers[0];

const filtered=useMemo(()=>suppliers.filter(s=>(filter==="All Suppliers"||(filter==="Active"&&s.active)||(filter==="Inactive"&&!s.active)||(filter==="With Pending Orders"&&s.id==="SUP-0001")||(filter==="With Outstanding Payments"&&s.id==="SUP-0001"))&&[s.name,s.contact,s.email,s.phone].some(x=>x.toLowerCase().includes(query.toLowerCase())||(language==="SI"&&matchesSinglish(query,x)))),[suppliers,filter,query,language]);
const pages=Math.max(1,Math.ceil(filtered.length/perPage));
const rows=filtered.slice((Math.min(page,pages)-1)*perPage,Math.min(page,pages)*perPage);
const edit=(s?:Supplier)=>{setEditing(s?.id??null);setDraft(s?{...s}:empty);setDialog(true)};
const save=()=>{if(!draft.name.trim()){onNotice(tr("Supplier name is required."));return}const id=editing??"SUP-"+String(Math.max(0,...suppliers.map(s=>Number(s.id.split("-")[1])||0))+1).padStart(4,"0");setSuppliers(old=>editing?old.map(s=>s.id===editing?{...draft,id}:s):[...old,{...draft,id}]);setSelectedId(id);setDialog(false);onNotice(tr(editing?"Supplier updated.":"Supplier added."))};
const exportCsv=()=>{const header=["Supplier ID","Supplier Name","Contact Person","Phone","Email","Address","Status"];const csv=[header,...suppliers.map(s=>[s.id,s.name,s.category,s.contact,s.phone,s.email,s.address,s.active?"Active":"Inactive"])].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="suppliers.csv";a.click();URL.revokeObjectURL(url)};
const importCsv=(file:File)=>{file.text().then(text=>{const lines=text.replace(/\r/g,"").split("\n").filter(Boolean);const parse=(line:string)=>Array.from(line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g),m=>(m[1]??m[2]??"").replaceAll('""','"'));const imported=lines.slice(1).map(parse).filter(c=>c.length>=8&&c[1]).map((c,i)=>({id:"SUP-"+String(1000+i).padStart(4,"0"),name:c[1],category:c[2],contact:c[3],phone:c[4],email:c[5],address:c[6],active:c[7]?.toLowerCase()!=="inactive"}));setSuppliers(old=>[...old,...imported]);onNotice(language==="SI"?`සැපයුම්කරුවන් ${imported.length}ක් එක් කරන ලදී.`:imported.length+" suppliers imported.");}).catch(()=>onNotice(tr("Unable to read supplier CSV.")))};
return <div className="sup-page">
<header className="sup-header"><div className="sup-title"><GroupsOutlined/><div><h1>{tr("Suppliers Management")}</h1><p>{tr("Manage supplier information, contacts, and purchase history.")}</p></div></div><div className="sup-header-actions"><label className="sup-button"><DownloadOutlined/> {tr("Import Suppliers")}<input hidden type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)importCsv(f);e.target.value=""}}/></label><button className="sup-button" onClick={exportCsv}><UploadOutlined/> {tr("Export")}</button><button className="sup-button sup-primary" onClick={()=>edit()}><Add/> {tr("Add Supplier (F2)")}</button></div></header>
<div className="sup-kpis">{[{label:"Total Suppliers",value:suppliers.length,icon:<GroupsOutlined/>,color:"green"},{label:"Active Suppliers",value:suppliers.filter(s=>s.active).length,icon:<ShoppingCartOutlined/>,color:"blue"},{label:"Pending Orders",value:"8",icon:<AccessTimeOutlined/>,color:"orange"},{label:"Total Purchase Value",value:money(5846200),icon:<PaidOutlined/>,color:"purple"},{label:"Outstanding Payments",value:money(320000),icon:<WarningAmberOutlined/>,color:"red"}].map(k=><div className={"sup-kpi "+k.color} key={k.label}><span className="sup-kpi-icon">{k.icon}</span><div><small>{tr(k.label)}</small><strong>{k.value}</strong></div></div>)}</div>
<div className="sup-content"><section className="sup-list-panel"><div className="sup-tabs">{["All Suppliers","Active","Inactive","With Pending Orders","With Outstanding Payments"].map(t=><button key={t} className={filter===t?"active":""} onClick={()=>{setFilter(t);setPage(1)}}>{tr(t)}</button>)}</div><div className="sup-searchbar"><div className="sup-search"><Search/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder={tr("Search by supplier name, contact, or email...")}/></div></div><div className="sup-table-scroll"><table><thead><tr>{["#","Supplier Name","Contact Person","Phone","Email","Status"].map(x=><th key={x}>{tr(x)}</th>)}</tr></thead><tbody>{rows.map((s,i)=><tr key={s.id} className={selectedId===s.id?"selected":""} onClick={()=>setSelectedId(s.id)}><td>{(Math.min(page,pages)-1)*perPage+i+1}</td><td><span className="sup-name">{s.name}</span></td><td>{s.contact}</td><td><PhoneOutlined fontSize="inherit"/> {s.phone}</td><td><EmailOutlined fontSize="inherit"/> {s.email}</td><td><span className={"sup-status "+(s.active?"yes":"no")}>{tr(s.active?"✓ Active":"Inactive")}</span></td></tr>)}</tbody></table>{rows.length===0&&<p className="sup-empty">{tr("No suppliers match your filters.")}</p>}</div><footer className="sup-pagination"><span>{language==="SI"?`සැපයුම්කරුවන් ${filtered.length} න් ${filtered.length?(Math.min(page,pages)-1)*perPage+1:0} – ${Math.min(page*perPage,filtered.length)} පෙන්වයි`:`Showing ${filtered.length?(Math.min(page,pages)-1)*perPage+1:0} – ${Math.min(page*perPage,filtered.length)} of ${filtered.length} suppliers`}</span><div className="sup-pages"><button disabled={page===1} onClick={()=>setPage(p=>p-1)}><ArrowBackIosNew fontSize="small"/></button>{Array.from({length:Math.min(pages,5)},(_,i)=><button className={page===i+1?"active":""} key={i} onClick={()=>setPage(i+1)}>{i+1}</button>)}<button disabled={page>=pages} onClick={()=>setPage(p=>p+1)}><ArrowForwardIos fontSize="small"/></button></div><label>{tr("Rows per page:")} <PosDropdown value={perPage} onChange={e=>{setPerPage(Number(e.target.value));setPage(1)}}><option>5</option><option>10</option><option>20</option></PosDropdown></label></footer></section>
<aside className="sup-detail-panel">{selected?<><div className="sup-detail-head"><h2><PersonOutlined/> {tr("Supplier Details")}</h2><button onClick={()=>edit(selected)}><EditOutlined/> {tr("Edit")}</button></div><div className="sup-detail-main"><div className="sup-identity"><span className="sup-avatar"><PersonOutlined/></span><div><h3>{selected.name}</h3><small>{tr("Supplier ID:")} {selected.id}</small></div><span className={"sup-status "+(selected.active?"yes":"no")}>{tr(selected.active?"✓ Active":"Inactive")}</span></div><div className="sup-facts">{[[<PersonOutlined/>,"Contact Person",selected.contact],[<PhoneOutlined/>,"Phone",selected.phone],[<EmailOutlined/>,"Email",selected.email],[<PlaceOutlined/>,"Address",selected.address]].map((r,i)=><div key={i}><span className="sup-fact-icon">{r[0]}</span><b>{tr(String(r[1]))}</b><span>:</span><span>{r[2]}</span></div>)}</div></div><div className="sup-summary-head"><h2><BarChartOutlined/> {tr("Purchase Summary")}</h2><PosDropdown value={period} onChange={e=>setPeriod(e.target.value)}><option value="Last 6 Months">{tr("Last 6 Months")}</option><option value="Last 3 Months">{tr("Last 3 Months")}</option><option value="Last 12 Months">{tr("Last 12 Months")}</option></PosDropdown></div><div className="sup-summary-cards"><div className="blue"><ShoppingCartOutlined/><small>{tr("Total Orders")}</small><strong>{selected.id==="SUP-0001"?"18":"—"}</strong></div><div className="green"><PaidOutlined/><small>{tr("Total Value")}</small><strong>{selected.id==="SUP-0001"?money(2456000):"—"}</strong></div><div className="orange"><AccessTimeOutlined/><small>{tr("Outstanding")}</small><strong>{selected.id==="SUP-0001"?money(75000):"—"}</strong></div></div><div className="sup-history-actions"><button onClick={()=>setHistory("Purchase History")}><ReceiptLongOutlined/> {tr("Purchase History")}</button><button onClick={()=>setHistory("Payment History")}><CreditCardOutlined/> {tr("Payment History")}</button></div></>:<p>{tr("Select a supplier to view details.")}</p>}</aside></div>
{dialog&&<div className="sup-dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setDialog(false)}}><div className="sup-dialog" role="dialog" aria-modal="true"><header><h2>{tr(editing?"Edit Supplier":"Add Supplier")}</h2><button onClick={()=>setDialog(false)}><Close/></button></header><div className="sup-dialog-fields">{([["name","Supplier Name"],["contact","Contact Person"],["phone","Phone"],["email","Email"],["address","Address"]] as const).map(([key,label])=><label key={key}>{tr(label)}<input value={draft[key]} onChange={e=>setDraft(s=>({...s,[key]:e.target.value}))}/>{(key==="name"||key==="contact"||key==="address")&&<SinglishSuggestions enabled={language==="SI"} value={draft[key]} known={suppliers.flatMap(s=>[s.name,s.contact])} onChange={v=>setDraft(d=>({...d,[key]:v}))}/>}</label>)}<label className="sup-check"><input type="checkbox" checked={draft.active} onChange={e=>setDraft(s=>({...s,active:e.target.checked}))}/> {tr("Active Supplier")}</label></div><footer><button onClick={()=>setDialog(false)}>{tr("Cancel")}</button><button className="sup-primary" onClick={save}>{tr("Save Supplier")}</button></footer></div></div>}
{history&&<div className="sup-dialog-backdrop" onMouseDown={()=>setHistory(null)}><div className="sup-dialog" role="dialog" aria-modal="true" onMouseDown={e=>e.stopPropagation()}><header><h2>{tr(history)} — {selected?.name}</h2><button onClick={()=>setHistory(null)}><Close/></button></header><p className="sup-history-note">{tr("Detailed supplier-specific transactions will appear here when supplier records are connected to purchase orders and payments.")}</p><footer><button onClick={()=>setHistory(null)}>{tr("Close")}</button></footer></div></div>}
</div>
}