import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useMemo, useRef, useState } from "react";
import { Add, DownloadOutlined, UploadOutlined, PeopleOutlined, GroupsOutlined, WorkspacePremiumOutlined, CreditCardOutlined, AccessTimeOutlined, ShoppingCartOutlined, Search, EditOutlined, DeleteOutlined, PersonOutlined, PhoneOutlined, EmailOutlined, PlaceOutlined, ArrowBackIosNew, ArrowForwardIos, Close, AccountBalanceWalletOutlined, HistoryOutlined } from "@mui/icons-material";
import "./CustomersPage.css";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import ConfirmDialog from "../../components/common/ConfirmDialog";

type CustomerType = "Retail" | "Wholesale" | "Credit";
type Customer = { id:string; name:string; phone:string; email:string; type:CustomerType; creditLimit:number; balance:number; address:string; active:boolean; loyal:boolean };
type Purchase = { date:string; invoice:string; amount:number };
const initial:Customer[] = [
{id:"CST-0001",name:"Kamal Perera",phone:"077 123 4567",email:"kamal.perera@gmail.com",type:"Retail",creditLimit:50000,balance:0,address:"No. 34, Main St, Ja-Ela, Sri Lanka",active:true,loyal:true},
{id:"CST-0002",name:"Nirmala Stores",phone:"071 234 5678",email:"nirmala@stores.lk",type:"Wholesale",creditLimit:500000,balance:125000,address:"Colombo, Sri Lanka",active:true,loyal:true},
{id:"CST-0003",name:"Saman Traders",phone:"077 345 6789",email:"saman@traders.lk",type:"Credit",creditLimit:250000,balance:220600,address:"Gampaha, Sri Lanka",active:true,loyal:false},
{id:"CST-0004",name:"Priya Enterprises",phone:"076 456 7890",email:"priya@enterprises.lk",type:"Wholesale",creditLimit:1000000,balance:0,address:"Negombo, Sri Lanka",active:true,loyal:true},
{id:"CST-0005",name:"Gayan Fernando",phone:"072 567 8901",email:"gayan@gmail.com",type:"Retail",creditLimit:50000,balance:24000,address:"Kandy, Sri Lanka",active:true,loyal:false}
];
const demoHistory:Record<string,Purchase[]> = {"CST-0001":[{date:"Oct 28, 2026",invoice:"INV-002614",amount:12500},{date:"Oct 20, 2026",invoice:"INV-002557",amount:8750},{date:"Oct 15, 2026",invoice:"INV-002491",amount:15000}]};
const blank:Customer={id:"",name:"",phone:"",email:"",type:"Retail",creditLimit:0,balance:0,address:"",active:true,loyal:false};
type Props={language?:"EN"|"SI";openNewOnMount?:boolean;onNotice:(message:string)=>void};
const customerLabels: Record<string,string> = {
  "Customers Management": "පාරිභෝගික කළමනාකරණය",
  "Manage customer information, credit accounts, and purchase history.": "පාරිභෝගික විස්තර, ණය සහ මිලදී ගැනීම් කළමනාකරණය කරන්න.",
  "Import Customers": "ගොනුවකින් එක් කරන්න",
  "Export": "දත්ත ලබාගන්න",
  "Add Customer (F2)": "පාරිභෝගිකයෙකු එක් කරන්න (F2)",
  "Total Customers": "මුළු පාරිභෝගිකයන්",
  "Loyal Customers": "නිත්‍ය පාරිභෝගිකයන්",
  "Credit Customers": "ණයට ගන්නා පාරිභෝගිකයන්",
  "Outstanding Balance": "ලැබීමට ඇති මුදල",
  "Total Purchases": "මුළු මිලදී ගැනීම්",
  "All Customers": "සියලු පාරිභෝගිකයන්",
  "Retail": "සිල්ලර",
  "Wholesale": "තොග",
  "Credit": "ණය",
  "Active": "සක්‍රීය",
  "Inactive": "අක්‍රීය",
  "✓ Active": "✓ සක්‍රීය",
  "Search customers": "පාරිභෝගිකයන් සොයන්න",
  "Search by customer name or phone...": "නම හෝ දුරකථන අංකය අනුව සොයන්න...",
  "⌨ Sinhala Keyboard": "⌨ සිංහල යතුරු පුවරුව",
  "Customer Name": "පාරිභෝගිකයාගේ නම",
  "Phone": "දුරකථන අංකය",
  "Type": "වර්ගය",
  "Credit Limit": "ණය සීමාව",
  "Balance": "ලැබීමට ඇති මුදල",
  "Status": "තත්ත්වය",
  "Action": "ක්‍රියා",
  "No customers match your search.": "ගැළපෙන පාරිභෝගිකයන් හමු නොවීය.",
  "Rows per page:": "පිටුවකට පේළි:",
  "Customer Details": "පාරිභෝගික විස්තර",
  "Edit": "වෙනස් කරන්න",
  "Customer ID:": "පාරිභෝගික අංකය:",
  "Email": "ඊමේල්",
  "Outstanding": "ලැබීමට ඇති මුදල",
  "Address": "ලිපිනය",
  "Purchase History": "මිලදී ගැනීම් ඉතිහාසය",
  "View All": "සියල්ල බලන්න",
  "Date": "දිනය",
  "Invoice No.": "බිල්පත් අංකය",
  "Amount": "මුදල",
  "No purchases recorded.": "මිලදී ගැනීම් සටහන් කර නැත.",
  "Select a customer to view details.": "විස්තර බැලීමට පාරිභෝගිකයෙකු තෝරන්න.",
  "Delete Customer": "පාරිභෝගිකයා ඉවත් කරන්න",
  "Cancel": "අවලංගු කරන්න",
  "Edit customer": "පාරිභෝගික විස්තර වෙනස් කරන්න",
  "Add customer": "පාරිභෝගිකයෙකු එක් කරන්න",
  "Edit Customer": "පාරිභෝගික විස්තර වෙනස් කරන්න",
  "Add Customer": "පාරිභෝගිකයෙකු එක් කරන්න",
  "Close": "වසන්න",
  "Customer Name *": "පාරිභෝගිකයාගේ නම *",
  "Phone *": "දුරකථන අංකය *",
  "Credit Limit (Rs.)": "ණය සීමාව (රු.)",
  "Opening Outstanding (Rs.)": "කලින් ලැබීමට තිබූ මුදල (රු.)",
  "Customer Type": "පාරිභෝගික වර්ගය",
  "Loyal Customer": "නිත්‍ය පාරිභෝගිකයෙකි",
  "Save Customer": "විස්තර සුරකින්න",
  "Purchase history": "මිලදී ගැනීම් ඉතිහාසය",
  "No purchases recorded for this customer.": "මෙම පාරිභෝගිකයාගේ මිලදී ගැනීම් සටහන් කර නැත.",
  "Customer name and phone are required.": "පාරිභෝගිකයාගේ නම සහ දුරකථන අංකය ඇතුළත් කරන්න.",
  "Credit limit and balance must be valid non-negative amounts.": "ණය සීමාව සහ ලැබීමට ඇති මුදල සඳහා නිවැරදි, ඍණ නොවන අගයන් ඇතුළත් කරන්න.",
  "Customer updated.": "පාරිභෝගික විස්තර යාවත්කාලීන කරන ලදී.",
  "Customer added.": "පාරිභෝගිකයා එක් කරන ලදී.",
  "Customer deleted.": "පාරිභෝගිකයා ඉවත් කරන ලදී.",
  "Could not read customer CSV.": "පාරිභෝගික CSV ගොනුව කියවිය නොහැක."
};
export default function CustomersPage({onNotice,openNewOnMount=false,language="EN"}:Props){
const tr=(v:string)=>language==='SI'?(customerLabels[v]??v):v;
const money=(n:number)=>(language==='SI'?'රු. ':'Rs. ')+n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const [customers,setCustomers]=useState<Customer[]>(initial);
const [selectedId,setSelectedId]=useState("CST-0001");
const [filter,setFilter]=useState("All Customers");
const [query,setQuery]=useState("");
const [keyboardOpen,setKeyboardOpen]=useState(false);
const searchRef=useRef<HTMLInputElement>(null);
const [page,setPage]=useState(1);
const [perPage,setPerPage]=useState(10);
const [dialog,setDialog]=useState(openNewOnMount);
const [editing,setEditing]=useState<string|null>(null);
const [customerToDelete,setCustomerToDelete]=useState<Customer|null>(null);
const [draft,setDraft]=useState<Customer>(blank);
const [showHistory,setShowHistory]=useState(false);
const [history]=useState<Record<string,Purchase[]>>(demoHistory);
const selected=customers.find(c=>c.id===selectedId)??customers[0];
const filtered=useMemo(()=>customers.filter(c=>(filter==="All Customers"||filter===c.type||(filter==="Active"&&c.active)||(filter==="Inactive"&&!c.active))&&[c.id,c.name,c.phone,c.email].some(v=>v.toLowerCase().includes(query.toLowerCase())||(language==="SI"&&matchesSinglish(query,v)))),[customers,filter,query,language]);
const pages=Math.max(1,Math.ceil(filtered.length/perPage));
const currentPage=Math.min(page,pages);
const rows=filtered.slice((currentPage-1)*perPage,currentPage*perPage);
const openEditor=(c?:Customer)=>{setEditing(c?.id??null);setDraft(c?{...c}:{...blank});setDialog(true)};
const save=()=>{if(!draft.name.trim()||!draft.phone.trim()){onNotice(tr("Customer name and phone are required."));return}if(!Number.isFinite(draft.creditLimit)||draft.creditLimit<0||!Number.isFinite(draft.balance)||draft.balance<0){onNotice(tr("Credit limit and balance must be valid non-negative amounts."));return}const id=editing??"CST-"+String(Math.max(0,...customers.map(c=>Number(c.id.split("-")[1])||0))+1).padStart(4,"0");setCustomers(old=>editing?old.map(c=>c.id===editing?{...draft,id}:c):[...old,{...draft,id}]);setSelectedId(id);setDialog(false);onNotice(tr(editing?"Customer updated.":"Customer added."))};
const remove=(c:Customer)=>{setCustomers(old=>old.filter(x=>x.id!==c.id));if(selectedId===c.id)setSelectedId(customers.find(x=>x.id!==c.id)?.id??"");setCustomerToDelete(null);onNotice(tr("Customer deleted."))};
const csvEscape=(v:unknown)=>'"'+String(v??"").replaceAll('"','""')+'"';
const exportCsv=()=>{const data=[["Customer ID","Customer Name","Phone","Email","Type","Credit Limit","Balance","Address","Status","Loyal"],...customers.map(c=>[c.id,c.name,c.phone,c.email,c.type,c.creditLimit,c.balance,c.address,c.active?"Active":"Inactive",c.loyal?"Yes":"No"])];const csv=data.map(row=>row.map(csvEscape).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="customers.csv";a.click();URL.revokeObjectURL(url)};
const parseCsv=(line:string)=>Array.from(line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g),m=>(m[1]??m[2]??"").replaceAll('""','"'));
const importCsv=(file:File)=>{file.text().then(content=>{const data=content.replace(/\r/g,"").split("\n").filter(Boolean).slice(1).map(parseCsv);let next=Math.max(0,...customers.map(c=>Number(c.id.split("-")[1])||0));const imported:Customer[]=data.filter(row=>row.length>=10&&row[1]?.trim()).map(row=>({id:"CST-"+String(++next).padStart(4,"0"),name:row[1],phone:row[2],email:row[3],type:(["Retail","Wholesale","Credit"].includes(row[4])?row[4]:"Retail") as CustomerType,creditLimit:Math.max(0,Number(row[5])||0),balance:Math.max(0,Number(row[6])||0),address:row[7],active:row[8]?.toLowerCase()!=="inactive",loyal:row[9]?.toLowerCase()==="yes"}));setCustomers(old=>[...old,...imported]);onNotice(language==="SI"?`පාරිභෝගිකයන් ${imported.length}ක් එක් කරන ලදී.`:imported.length+" customers imported.");}).catch(()=>onNotice(tr("Could not read customer CSV.")))};
useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="F2"&&!dialog){e.preventDefault();openEditor()}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[dialog]);
const totalBalance=customers.reduce((sum,c)=>sum+c.balance,0);
return <div className="cus-page">
<header className="cus-header"><div className="cus-title"><PeopleOutlined/><div><h1>{tr("Customers Management")}</h1><p>{tr("Manage customer information, credit accounts, and purchase history.")}</p></div></div><div className="cus-actions"><label className="cus-button"><DownloadOutlined/> {tr("Import Customers")}<input hidden type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)importCsv(f);e.target.value=""}}/></label><button className="cus-button" onClick={exportCsv}><UploadOutlined/> {tr("Export")}</button><button className="cus-button cus-primary" onClick={()=>openEditor()}><Add/> {tr("Add Customer (F2)")}</button></div></header>
<div className="cus-kpis">{[
{label:"Total Customers",value:String(customers.length),icon:<GroupsOutlined/>,color:"green"},
{label:"Loyal Customers",value:String(customers.filter(c=>c.loyal).length),icon:<WorkspacePremiumOutlined/>,color:"blue"},
{label:"Credit Customers",value:String(customers.filter(c=>c.type==="Credit").length),icon:<CreditCardOutlined/>,color:"purple"},
{label:"Outstanding Balance",value:money(totalBalance),icon:<AccessTimeOutlined/>,color:"orange"},
{label:"Total Purchases",value:money(Object.values(history).flat().reduce((s,p)=>s+p.amount,0)),icon:<ShoppingCartOutlined/>,color:"red"}
].map(k=><div className={"cus-kpi "+k.color} key={k.label}><span className="cus-kpi-icon">{k.icon}</span><div><small>{tr(k.label)}</small><strong>{k.value}</strong></div></div>)}</div>
<div className="cus-content"><section className="cus-list-panel">
<div className="cus-tabs">{["All Customers","Retail","Wholesale","Credit","Active","Inactive"].map(f=><button key={f} className={filter===f?"active":""} onClick={()=>{setFilter(f);setPage(1)}}>{tr(f)}</button>)}</div>
<div className="cus-searchbar"><label className="cus-search"><Search/><input ref={searchRef} aria-label={tr("Search customers")} value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder={tr("Search by customer name or phone...")}/></label><button type="button" className="cus-keyboard-toggle" aria-expanded={keyboardOpen} onClick={()=>setKeyboardOpen(open=>!open)}>{tr("⌨ Sinhala Keyboard")}</button></div>
{keyboardOpen&&<div className="cus-keyboard-panel"><SinhalaTouchKeyboard value={query} onChange={value=>{setQuery(value);setPage(1)}} inputRef={searchRef} onClose={()=>setKeyboardOpen(false)}/></div>}
<div className="cus-table-scroll"><table><thead><tr>{["Customer Name","Phone","Type","Credit Limit","Balance","Status","Action"].map(h=><th key={h}>{tr(h)}</th>)}</tr></thead><tbody>{rows.map(c=><tr key={c.id} className={selected?.id===c.id?"selected":""} onClick={()=>setSelectedId(c.id)}><td className="cus-name"><PersonOutlined/> {c.name}</td><td><PhoneOutlined/> {c.phone}</td><td><span className={"cus-type "+c.type.toLowerCase()}>{tr(c.type)}</span></td><td>{money(c.creditLimit)}</td><td className={c.balance>0?"cus-balance-owing":"cus-balance-clear"}>{money(c.balance)}</td><td><span className={"cus-status "+(c.active?"yes":"no")}>{tr(c.active?"✓ Active":"Inactive")}</span></td><td><div className="cus-row-actions"><button aria-label={language==="SI"?c.name+" — වෙනස් කරන්න":"Edit "+c.name} onClick={e=>{e.stopPropagation();openEditor(c)}}><EditOutlined/></button><button className="delete" aria-label={language==="SI"?c.name+" — ඉවත් කරන්න":"Delete "+c.name} onClick={e=>{e.stopPropagation();setCustomerToDelete(c)}}><DeleteOutlined/></button></div></td></tr>)}</tbody></table>{rows.length===0&&<p className="cus-empty">{tr("No customers match your search.")}</p>}</div>
<footer className="cus-pagination"><span>{language==="SI"?`පාරිභෝගිකයන් ${filtered.length} න් ${filtered.length?(currentPage-1)*perPage+1:0} – ${Math.min(currentPage*perPage,filtered.length)} පෙන්වයි`:`Showing ${filtered.length?(currentPage-1)*perPage+1:0} – ${Math.min(currentPage*perPage,filtered.length)} of ${filtered.length} customers`}</span><div className="cus-pages"><button disabled={currentPage<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}><ArrowBackIosNew fontSize="inherit"/></button>{Array.from({length:Math.min(5,pages)},(_,i)=>i+Math.max(1,Math.min(currentPage-2,pages-4))).map(n=><button key={n} className={currentPage===n?"active":""} onClick={()=>setPage(n)}>{n}</button>)}{pages>5&&<span>… {pages}</span>}<button disabled={currentPage>=pages} onClick={()=>setPage(p=>Math.min(pages,p+1))}><ArrowForwardIos fontSize="inherit"/></button></div><label>{tr("Rows per page:")} <PosDropdown value={perPage} onChange={e=>{setPerPage(Number(e.target.value));setPage(1)}}>{[5,10,20,50].map(n=><option key={n} value={n}>{n}</option>)}</PosDropdown></label></footer>
</section><aside className="cus-detail-panel"><div className="cus-detail-head"><h2><PersonOutlined/> {tr("Customer Details")}</h2><button disabled={!selected} onClick={()=>selected&&openEditor(selected)}><EditOutlined/> {tr("Edit")}</button></div>{selected?<><div className="cus-detail-main"><div className="cus-identity"><span className="cus-avatar">{selected.name.charAt(0).toUpperCase()}</span><div><h3>{selected.name}</h3><small>{tr("Customer ID:")} {selected.id}</small></div><span className={"cus-status "+(selected.active?"yes":"no")}>{tr(selected.active?"✓ Active":"Inactive")}</span></div><div className="cus-facts">{[
{icon:<PhoneOutlined/>,label:"Phone",value:selected.phone},
{icon:<EmailOutlined/>,label:"Email",value:selected.email||"—"},
{icon:<PeopleOutlined/>,label:"Type",value:tr(selected.type)},
{icon:<CreditCardOutlined/>,label:"Credit Limit",value:money(selected.creditLimit)},
{icon:<AccountBalanceWalletOutlined/>,label:"Outstanding",value:money(selected.balance)},
{icon:<PlaceOutlined/>,label:"Address",value:selected.address||"—"}
].map(f=><div key={f.label}><span>{f.icon}</span><b>{tr(f.label)}</b><span>:</span><span>{f.value}</span></div>)}</div></div><div className="cus-history-head"><h2><HistoryOutlined/> {tr("Purchase History")}</h2><button onClick={()=>setShowHistory(true)}>{tr("View All")}</button></div><div className="cus-history-scroll"><table><thead><tr><th>{tr("Date")}</th><th>{tr("Invoice No.")}</th><th>{tr("Amount")}</th></tr></thead><tbody>{(history[selected.id]??[]).slice(0,3).map(p=><tr key={p.invoice}><td>{p.date}</td><td>{p.invoice}</td><td>{money(p.amount)}</td></tr>)}</tbody></table>{!(history[selected.id]??[]).length&&<p className="cus-empty">{tr("No purchases recorded.")}</p>}</div></>:<p className="cus-empty">{tr("Select a customer to view details.")}</p>}</aside></div>
<ConfirmDialog open={customerToDelete!==null} title={tr("Delete Customer")} message={language==="SI"?`${customerToDelete?.name ?? "මෙම පාරිභෝගිකයා"} ඉවත් කරන්නද? මෙම ක්‍රියාව ආපසු හැරවිය නොහැක.`:`Are you sure you want to delete ${customerToDelete?.name ?? "this customer"}? This action cannot be undone.`} confirmText={tr("Delete Customer")} cancelText={tr("Cancel")} confirmColor="error" onCancel={()=>setCustomerToDelete(null)} onConfirm={()=>{if(customerToDelete)remove(customerToDelete)}}/>
{dialog&&<div className="cus-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setDialog(false)}}><div className="cus-modal" role="dialog" aria-modal="true" aria-label={tr(editing?"Edit customer":"Add customer")}><header><h2>{tr(editing?"Edit Customer":"Add Customer")}</h2><button onClick={()=>setDialog(false)} aria-label={tr("Close")}><Close/></button></header><div className="cus-form">{([{key:"name",label:"Customer Name *",kind:"text"},{key:"phone",label:"Phone *",kind:"tel"},{key:"email",label:"Email",kind:"email"},{key:"address",label:"Address",kind:"text"},{key:"creditLimit",label:"Credit Limit (Rs.)",kind:"number"},{key:"balance",label:"Opening Outstanding (Rs.)",kind:"number"}] as const).map(f=><label key={f.key}>{tr(f.label)}<input type={f.kind} min={f.kind==="number"?0:undefined} value={draft[f.key]} onChange={e=>setDraft(d=>({...d,[f.key]:f.kind==="number"?Number(e.target.value):e.target.value}))}/>{(f.key==="name"||f.key==="address")&&<SinglishSuggestions enabled={language==="SI"} value={String(draft[f.key])} known={customers.map(c=>c.name)} onChange={v=>setDraft(d=>({...d,[f.key]:v}))}/>}</label>)}<label>{tr("Customer Type")}<PosDropdown value={draft.type} onChange={e=>setDraft(d=>({...d,type:e.target.value as CustomerType}))}><option value="Retail">{tr("Retail")}</option><option value="Wholesale">{tr("Wholesale")}</option><option value="Credit">{tr("Credit")}</option></PosDropdown></label><label className="cus-check"><input type="checkbox" checked={draft.active} onChange={e=>setDraft(d=>({...d,active:e.target.checked}))}/> {tr("Active")}</label><label className="cus-check"><input type="checkbox" checked={draft.loyal} onChange={e=>setDraft(d=>({...d,loyal:e.target.checked}))}/> {tr("Loyal Customer")}</label></div><footer><button onClick={()=>setDialog(false)}>{tr("Cancel")}</button><button className="cus-primary" onClick={save}>{tr("Save Customer")}</button></footer></div></div>}
{showHistory&&<div className="cus-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowHistory(false)}}><div className="cus-modal" role="dialog" aria-modal="true" aria-label={tr("Purchase history")}><header><h2>{tr("Purchase History")} — {selected?.name}</h2><button onClick={()=>setShowHistory(false)} aria-label={tr("Close")}><Close/></button></header><div className="cus-history-full">{(history[selected?.id??""]??[]).length?<table><thead><tr><th>{tr("Date")}</th><th>{tr("Invoice No.")}</th><th>{tr("Amount")}</th></tr></thead><tbody>{(history[selected?.id??""]??[]).map(p=><tr key={p.invoice}><td>{p.date}</td><td>{p.invoice}</td><td>{money(p.amount)}</td></tr>)}</tbody></table>:<p>{tr("No purchases recorded for this customer.")}</p>}</div><footer><button onClick={()=>setShowHistory(false)}>{tr("Close")}</button></footer></div></div>}
</div>;
}