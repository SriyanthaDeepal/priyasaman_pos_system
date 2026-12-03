import PosDropdown from "../../components/common/PosDropdown";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useMemo, useRef, useState } from "react";
import { ShoppingCartOutlined, PaidOutlined, PercentOutlined, TrendingUpOutlined, FactCheckOutlined, WarningAmberOutlined, HighlightOffOutlined, InventoryOutlined, CalendarMonthOutlined, KeyboardArrowDownOutlined } from "@mui/icons-material";
import "./ReportsPage.css";

type Tab = "Sales Report"|"Inventory Report"|"Purchase Report"|"Customer Report"|"Supplier Report"|"Financial Statements"|"Audit Reports";
type Period = "today"|"week"|"month"|"last"|"all"|"custom";
const tabs:Tab[]=["Sales Report","Inventory Report","Purchase Report","Customer Report","Supplier Report","Financial Statements","Audit Reports"];
const tabIcons=["🛒","📦","🚚","👥","🏪","📑","🛡️"];
const sales=[52,112,101,145,128,173,185,250,188,205,190];
const products=[["Basmati Rice 5 kg",320],["Sunflower Oil 1 L",186],["Tea 200 g",174],["Toothpaste 120 g",152],["Sugar 1 kg",148]] as const;
const audit=[{date:"Nov 03, 2026 09:42 AM",user:"Admin User",module:"Sales",action:"Discount approved",reference:"INV-002614",risk:"Medium"},{date:"Nov 03, 2026 09:21 AM",user:"Cashier 01",module:"Inventory",action:"Stock adjustment",reference:"STK-00018",risk:"High"},{date:"Nov 03, 2026 08:15 AM",user:"Admin User",module:"Purchases",action:"Supplier payment recorded",reference:"PO-000129",risk:"Low"},{date:"Nov 02, 2026 05:12 PM",user:"Cashier 02",module:"Sales",action:"Sale voided",reference:"INV-002608",risk:"High"}];
const reportLabels: Record<string,string> = {
  "Reports": "වාර්තා",
  "View business performance, sales, inventory, financial and audit reports.": "ව්‍යාපාරයේ විකුණුම්, තොග සහ මූල්‍ය වාර්තා බලන්න.",
  "Sales Report": "විකුණුම් වාර්තා",
  "Inventory Report": "තොග වාර්තා",
  "Purchase Report": "මිලදී ගැනීම් වාර්තා",
  "Customer Report": "පාරිභෝගික වාර්තා",
  "Supplier Report": "සැපයුම්කරු වාර්තා",
  "Financial Statements": "මූල්‍ය ප්‍රකාශන",
  "Audit Reports": "විගණන වාර්තා",
  "Today": "අද",
  "This Week": "මෙම සතිය",
  "This Month": "මෙම මාසය",
  "Last Month": "පසුගිය මාසය",
  "All Time": "සියලු දින",
  "Custom Range": "කාල සීමාවක් තෝරන්න",
  "Filter reports by date": "දිනය අනුව වාර්තා තෝරන්න",
  "Date Filter": "දිනය අනුව තෝරන්න",
  "Specific date or date range": "දිනයක් හෝ කාල සීමාවක්",
  "From date": "ආරම්භක දිනය",
  "To date": "අවසන් දිනය",
  "Select both dates.": "දින දෙකම තෝරන්න.",
  "End date must not be earlier than start date.": "අවසන් දිනය ආරම්භක දිනයට පෙර විය නොහැක.",
  "Reset": "යළි සකසන්න",
  "Apply": "යොදන්න",
  "▣ Print": "▣ මුද්‍රණය",
  "⇩ Export": "⇩ දත්ත ලබාගන්න",
  "Report types": "වාර්තා වර්ග",
  "Total Sales": "මුළු විකුණුම් ආදායම",
  "Gross Profit": "දළ ලාභය",
  "Profit Margin": "ලාභ ප්‍රතිශතය",
  "Sales Growth": "විකුණුම් වර්ධනය",
  "compared with last month": "පසුගිය මාසයට සාපේක්ෂව",
  "▥ Sales Trend": "▥ විකුණුම් ප්‍රවණතාව",
  "Illustrative sales trend line chart": "විකුණුම් ප්‍රවණතාව දැක්වෙන ආදර්ශ ප්‍රස්තාරය",
  "▥ Sales by Category": "▥ කාණ්ඩ අනුව විකුණුම්",
  "Groceries": "සිල්ලර භාණ්ඩ",
  "Beverages": "පාන වර්ග",
  "Household": "ගෘහ භාණ්ඩ",
  "Personal Care": "පුද්ගලික සත්කාර භාණ්ඩ",
  "Others": "වෙනත්",
  "🏆 Top Selling Products": "🏆 වැඩිපුරම අලෙවි වූ භාණ්ඩ",
  "Product": "භාණ්ඩය",
  "Qty Sold": "විකිණූ ප්‍රමාණය",
  "▤ Sales Summary": "▤ විකුණුම් සාරාංශය",
  "Period": "කාල සීමාව",
  "Total Invoices": "මුළු බිල්පත් ගණන",
  "Accounting data integration pending": "ගිණුම් දත්ත තවම සම්බන්ධ කර නැත",
  "Select a financial statement to view its purpose and data requirements. Financial values are not generated until the ledger and opening balances are verified.": "අරමුණ සහ අවශ්‍ය දත්ත බැලීමට මූල්‍ය ප්‍රකාශනයක් තෝරන්න. ගිණුම් ලේඛන සහ ආරම්භක ශේෂ තහවුරු කරන තෙක් මූල්‍ය අගයන් සකස් නොකෙරේ.",
  "Profit & Loss Statement": "ලාභ හා අලාභ ප්‍රකාශනය",
  "Balance Sheet": "මූල්‍ය තත්ත්ව ප්‍රකාශනය",
  "Cash Flow Statement": "මුදල් ප්‍රවාහ ප්‍රකාශනය",
  "Trial Balance": "ශේෂ පිරික්සුම",
  "Receivables & Payables Aging": "ලැබිය යුතු හා ගෙවිය යුතු මුදල්වල කාල විශ්ලේෂණය",
  "Revenue, cost of goods sold, operating expenses and net profit for the selected period.": "තෝරාගත් කාල සීමාවේ ආදායම, විකුණුම් පිරිවැය, මෙහෙයුම් වියදම් සහ ශුද්ධ ලාභය.",
  "Assets, liabilities and owner equity as of the reporting date.": "වාර්තා දිනයට පවතින වත්කම්, වගකීම් සහ හිමිකම්.",
  "Cash movements from operating, investing and financing activities.": "මෙහෙයුම්, ආයෝජන සහ මූල්‍යකරණ කටයුතුවල මුදල් ලැබීම් හා ගෙවීම්.",
  "Debit and credit balances from the general ledger.": "ප්‍රධාන ලෙජරයේ හර සහ බැර ශේෂ.",
  "Customer balances and supplier obligations grouped by days outstanding.": "පාරිභෝගිකයන්ගෙන් ලැබිය යුතු සහ සැපයුම්කරුවන්ට ගෙවිය යුතු මුදල් හිඟව ඇති දින ගණන අනුව වර්ග කිරීම.",
  "Generate Statement": "ප්‍රකාශනය සකස් කරන්න",
  "Total Audit Events": "මුළු විගණන සටහන්",
  "High-Risk Events": "ඉහළ අවදානම් සටහන්",
  "Voided Transactions": "අවලංගු කළ ගනුදෙනු",
  "Stock Adjustments": "තොග යාවත්කාලීන කිරීම්",
  "🛡️ Audit Activity Log": "🛡️ විගණන ක්‍රියාකාරකම් සටහන්",
  "Demonstration data · not connected to backend": "ආදර්ශ දත්ත · දත්ත පද්ධතියට සම්බන්ධ නැත",
  "Search user, action, reference...": "පරිශීලකයා, ක්‍රියාව හෝ යොමු අංකය අනුව සොයන්න...",
  "All Modules": "සියලු අංශ",
  "Sales": "විකුණුම්",
  "Inventory": "තොග",
  "Purchases": "මිලදී ගැනීම්",
  "All Risks": "සියලු අවදානම් මට්ටම්",
  "Low": "අඩු",
  "Medium": "මධ්‍යම",
  "High": "ඉහළ",
  "Date & Time": "දිනය හා වේලාව",
  "User": "පරිශීලකයා",
  "Module": "අංශය",
  "Action": "ක්‍රියාව",
  "Reference": "යොමු අංකය",
  "Risk": "අවදානම",
  "Discount approved": "වට්ටම අනුමත කරන ලදී",
  "Stock adjustment": "තොගය යාවත්කාලීන කරන ලදී",
  "Supplier payment recorded": "සැපයුම්කරුට ගෙවීම සටහන් කරන ලදී",
  "Sale voided": "විකිණීම අවලංගු කරන ලදී",
  "No matching audit events.": "ගැළපෙන විගණන සටහන් හමු නොවීය.",
  "Report Period": "වාර්තා කාල සීමාව",
  "Report Type": "වාර්තා වර්ගය",
  "Data Source": "දත්ත මූලාශ්‍රය",
  "Demo": "ආදර්ශ දත්ත",
  "Refresh Report": "වාර්තාව යාවත්කාලීන කරන්න",
  "Preview uses illustrative sample figures. Reports and audit events must be connected to verified backend records before operational use.": "මෙහි දැක්වෙන්නේ ආදර්ශ දත්තයි. භාවිතයට පෙර වාර්තා සහ විගණන සටහන් තහවුරු කළ දත්ත පද්ධතියට සම්බන්ධ කළ යුතුය.",
  "Financial statements require reconciled ledger data before they can be exported.": "මූල්‍ය ප්‍රකාශන ලබා ගැනීමට පෙර ගිණුම් ශේෂ සසඳා තහවුරු කළ යුතුය.",
  "Demo report exported.": "ආදර්ශ වාර්තාව ලබා දෙන ලදී.",
  "Financial statement generation is unavailable until accounting records are connected and reconciled.": "ගිණුම් වාර්තා සම්බන්ධ කර ශේෂ තහවුරු කරන තෙක් මූල්‍ය ප්‍රකාශන සකස් කළ නොහැක.",
  "Report data integration is not yet configured.": "වාර්තා සඳහා දත්ත සම්බන්ධ කිරීම තවම සකස් කර නැත.",
  "Today (Nov 03)": "අද (නොවැ. 03)",
  "This Week (Nov 01 – 07)": "මෙම සතිය (නොවැ. 01 – 07)",
  "This Month (Nov 01 – 30)": "මෙම මාසය (නොවැ. 01 – 30)",
  "Last Month (Oct 01 – 31)": "පසුගිය මාසය (ඔක්. 01 – 31)"
};
export default function ReportsPage({onNotice,language="EN"}:{language?:"EN"|"SI";onNotice:(message:string)=>void}) {
 const tr=(v:string)=>language==='SI'?(reportLabels[v]??v):v;
 const money=(v:number)=>(language==='SI'?'රු. ':'Rs. ')+v.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
 const [tab,setTab]=useState<Tab>("Sales Report");
 const [period,setPeriod]=useState<Period>("month");
 const [dateMenuOpen,setDateMenuOpen]=useState(false);
 const datePickerRef=useRef<HTMLDivElement>(null);
 const [draftPeriod,setDraftPeriod]=useState<Period>("month");
 const [draftFrom,setDraftFrom]=useState("");
 const [draftTo,setDraftTo]=useState("");
 const [customFrom,setCustomFrom]=useState("");
 const [customTo,setCustomTo]=useState("");
 const [query,setQuery]=useState("");
 const [statement,setStatement]=useState("Profit & Loss Statement");
 const [auditModule,setAuditModule]=useState("All Modules");
 const [auditRisk,setAuditRisk]=useState("All Risks");
 const openDatePicker=()=>{setDraftPeriod(period);setDraftFrom(customFrom);setDraftTo(customTo);setDateMenuOpen(true)};
 const closeDatePicker=()=>setDateMenuOpen(false);
 const invalidDraft=draftPeriod==="custom"&&(!draftFrom||!draftTo||draftTo<draftFrom);
 const applyDatePicker=()=>{if(invalidDraft)return;setPeriod(draftPeriod);setCustomFrom(draftFrom);setCustomTo(draftTo);closeDatePicker()};
 useEffect(()=>{if(!dateMenuOpen)return;const outside=(event:PointerEvent)=>{if(!datePickerRef.current?.contains(event.target as Node))closeDatePicker()};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")closeDatePicker()};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape)}},[dateMenuOpen]);
 const dateLabel={today:"Today",week:"This Week",month:"This Month",last:"Last Month",all:"All Time",custom:customFrom&&customTo?`${customFrom} – ${customTo}`:"Custom Range"}[period];

 const filteredAudit=useMemo(()=>audit.filter(a=>(auditModule==="All Modules"||a.module===auditModule)&&(auditRisk==="All Risks"||a.risk===auditRisk)&&(Object.values(a).join(" ").toLowerCase().includes(query.toLowerCase())||(language==="SI"&&matchesSinglish(query,Object.values(a).join(" "))))),[auditModule,auditRisk,query,language]);
 const exportCsv=()=>{if(tab==="Financial Statements"){onNotice(tr("Financial statements require reconciled ledger data before they can be exported."));return;}const rows=tab==="Audit Reports"?[["Date & Time","User","Module","Action","Reference","Risk"],...filteredAudit.map(a=>[a.date,a.user,a.module,a.action,a.reference,a.risk])]:[["Report","Period","Metric","Value"],[tab,dateLabel,"Total Sales","1245600"],[tab,dateLabel,"Gross Profit","268400"]];const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download=tab.toLowerCase().replaceAll(" ","-")+".csv";link.click();URL.revokeObjectURL(url);onNotice(tr("Demo report exported."));};
 const linePoints=sales.map((v,i)=>`${40+i*48},${245-v*.72}`).join(" ");
 return <div className="rpt-page">
 <header className="rpt-heading"><div className="rpt-heading-name"><span className="rpt-logo" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><rect x="4" y="27" width="10" height="17" rx="2" fill="#ff9500"/><rect x="19" y="17" width="10" height="27" rx="2" fill="#ff9500"/><rect x="34" y="5" width="10" height="39" rx="2" fill="#ff9500"/></svg></span><div><h1>{tr("Reports")}</h1><p>{tr("View business performance, sales, inventory, financial and audit reports.")}</p></div></div><div className="rpt-actions"><div className="rpt-date-picker" ref={datePickerRef}><button type="button" className="rpt-date-trigger" aria-expanded={dateMenuOpen} aria-haspopup="dialog" onClick={()=>dateMenuOpen?closeDatePicker():openDatePicker()}><CalendarMonthOutlined/><span>{tr(period==="custom"?"Custom Range":dateLabel)}</span><KeyboardArrowDownOutlined/></button>{dateMenuOpen&&<div className="rpt-date-menu" role="dialog" aria-label={tr("Filter reports by date")}><div className="rpt-date-menu-title">{tr("Date Filter")}</div><div className="rpt-date-presets">{([["today","Today"],["week","This Week"],["month","This Month"],["last","Last Month"],["all","All Time"],["custom","Custom Range"]] as const).map(([value,label])=><button type="button" key={value} className={draftPeriod===value?"selected":""} onClick={()=>{setDraftPeriod(value);if(value!=="custom"){setPeriod(value);closeDatePicker()}}}>{tr(label)}</button>)}</div>{draftPeriod==="custom"&&<><div className="rpt-date-section-title"><CalendarMonthOutlined/> {tr("Specific date or date range")}</div><div className="rpt-date-fields"><label>{tr("From date")}<input type="date" value={draftFrom} onChange={e=>setDraftFrom(e.target.value)}/></label><label>{tr("To date")}<input type="date" min={draftFrom||undefined} value={draftTo} onChange={e=>setDraftTo(e.target.value)}/></label></div>{invalidDraft&&<p className="rpt-date-error" role="alert">{tr(!draftFrom||!draftTo?"Select both dates.":"End date must not be earlier than start date.")}</p>}</>}<div className="rpt-date-menu-actions"><button type="button" onClick={()=>{setDraftPeriod("month");setPeriod("month");setDraftFrom("");setDraftTo("");setCustomFrom("");setCustomTo("");closeDatePicker()}}>{tr("Reset")}</button><button type="button" disabled={invalidDraft} onClick={applyDatePicker}>{tr("Apply")}</button></div></div>}</div><button onClick={()=>window.print()}>{tr("▣ Print")}</button><button className="rpt-primary" onClick={exportCsv}>{tr("⇩ Export")}</button></div></header>
 <nav className="rpt-tabs" aria-label={tr("Report types")}>{tabs.map((t,i)=><button key={t} className={tab===t?"active":""} onClick={()=>{setTab(t);setQuery("");}}><span>{tabIcons[i]}</span>{tr(t)}</button>)}</nav>
 {tab==="Sales Report"?<><section className="rpt-kpis">{[["Total Sales",money(1245600),"+14.8%","green","sales"],["Gross Profit",money(268400),"+16.1%","amber","profit"],["Profit Margin","21.5%","+1.9%","pink","margin"],["Sales Growth","+14.8%","compared with last month","blue","growth"]].map(([name,value,change,color,icon])=><div className={"rpt-kpi "+color} key={name}><span className="rpt-kpi-icon">{icon==="sales"?<ShoppingCartOutlined fontSize="inherit"/>:icon==="profit"?<PaidOutlined fontSize="inherit"/>:icon==="margin"?<PercentOutlined fontSize="inherit"/>:<TrendingUpOutlined fontSize="inherit"/>}</span><div><b>{tr(name)}</b><strong>{value}</strong><small>{name==="Sales Growth"?tr(change):language==="SI"?`▲ ${change} පසුගිය මාසයට සාපේක්ෂව`:`▲ ${change} vs last month`}</small></div></div>)}</section>
 <section className="rpt-charts"><article className="rpt-card rpt-trend"><h2>{tr("▥ Sales Trend")}</h2><svg viewBox="0 0 560 280" role="img" aria-label={tr("Illustrative sales trend line chart")}><defs><linearGradient id="salesShade" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#39c84a" stopOpacity=".45"/><stop offset="100%" stopColor="#39c84a" stopOpacity=".04"/></linearGradient></defs>{[50,100,150,200,250].map(v=><g key={v}><line x1="40" x2="530" y1={245-v*.72} y2={245-v*.72} stroke="#e3e9ed"/><text x="3" y={249-v*.72} fontSize="12" fill="#56657a">{v}K</text></g>)}<polygon points={`40,245 ${linePoints} 520,245`} fill="url(#salesShade)"/><polyline points={linePoints} fill="none" stroke="#07851e" strokeWidth="4" strokeLinejoin="round"/>{sales.map((v,i)=><circle key={i} cx={40+i*48} cy={245-v*.72} r="4" fill="#07851e"/>)}{["Nov 01","Nov 07","Nov 13","Nov 19","Nov 25","Nov 30"].map((d,i)=><text key={d} x={40+i*96} y="270" fontSize="12" fill="#4a5668">{language==="SI"?d.replace("Nov","නොවැ."):d}</text>)}</svg></article>
 <article className="rpt-card"><h2>{tr("▥ Sales by Category")}</h2><div className="rpt-category"><div className="rpt-donut"><span>{money(1245600)}<small>{tr("Total Sales")}</small></span></div><div className="rpt-legend">{[["Groceries","42.3%","#22bd34"],["Beverages","18.6%","#0c8cf0"],["Household","16.1%","#ffad16"],["Personal Care","12.4%","#b13df2"],["Others","10.6%","#aeb5bb"]].map(([n,v,c])=><div key={n}><i style={{background:c}}/><span className="rpt-legend-name">{tr(n)}</span><b>{v}</b></div>)}</div></div></article>
 <article className="rpt-card"><h2>{tr("🏆 Top Selling Products")}</h2><div className="rpt-table-scroll rpt-top-products"><table><thead><tr><th>#</th><th>{tr("Product")}</th><th>{tr("Qty Sold")}</th></tr></thead><tbody>{products.map(([p,q],i)=><tr key={p}><td>{i+1}</td><td>{p}</td><td><span className="rpt-pill">{q}</span></td></tr>)}</tbody></table></div></article></section>
 <section className="rpt-bottom rpt-summary-only"><article className="rpt-card"><h2>{tr("▤ Sales Summary")}</h2><div className="rpt-table-scroll"><table><thead><tr><th>{tr("Period")}</th><th>{tr("Total Sales")}</th><th>{tr("Total Invoices")}</th><th>{tr("Gross Profit")}</th><th>{tr("Profit Margin")}</th></tr></thead><tbody>{[["Today (Nov 03)","48,600","76","10,800","22.2%"],["This Week (Nov 01 – 07)","320,600","492","68,400","21.3%"],["This Month (Nov 01 – 30)","1,245,600","1,860","268,400","21.5%"],["Last Month (Oct 01 – 31)","1,084,200","1,620","221,600","20.4%"]].map((r,i)=><tr className={i===2?"rpt-highlight":""} key={i}><td>{tr(r[0])}</td><td>{language==='SI'?'රු. ':'Rs. '}{r[1]}</td><td>{r[2]}</td><td>{language==='SI'?'රු. ':'Rs. '}{r[3]}</td><td><span className="rpt-pill">{r[4]}</span></td></tr>)}</tbody></table></div></article></section></>:
 tab==="Financial Statements"?<section className="rpt-card rpt-financial"><div className="rpt-card-title"><h2>{tr("Financial Statements")}</h2><span className="rpt-note">{tr("Accounting data integration pending")}</span></div><p>{tr("Select a financial statement to view its purpose and data requirements. Financial values are not generated until the ledger and opening balances are verified.")}</p><div className="rpt-financial-layout"><div className="rpt-financial-choices">{["Profit & Loss Statement","Balance Sheet","Cash Flow Statement","Trial Balance","Receivables & Payables Aging"].map(name=><button key={name} className={statement===name?"selected":""} onClick={()=>setStatement(name)}>{tr(name)}</button>)}</div><div className="rpt-financial-detail"><h3>{tr(statement)}</h3><p>{tr(({"Profit & Loss Statement":"Revenue, cost of goods sold, operating expenses and net profit for the selected period.","Balance Sheet":"Assets, liabilities and owner equity as of the reporting date.","Cash Flow Statement":"Cash movements from operating, investing and financing activities.","Trial Balance":"Debit and credit balances from the general ledger.","Receivables & Payables Aging":"Customer balances and supplier obligations grouped by days outstanding."} as Record<string,string>)[statement])}</p><p className="rpt-note">{language==="SI"?`වාර්තා කාල සීමාව: ${tr(dateLabel)}. තහවුරු කළ ගනුදෙනු, ලෙජර් සටහන් සහ ආරම්භක ශේෂ අවශ්‍යයි.`:`Reporting period: ${dateLabel}. Requires validated transactions, ledger postings and applicable opening balances.`}</p><button onClick={()=>onNotice(tr("Financial statement generation is unavailable until accounting records are connected and reconciled."))}>{tr("Generate Statement")}</button></div></div></section>:
  tab==="Audit Reports"?<><section className="rpt-kpis rpt-audit-kpis">{[["Total Audit Events","4","blue","events"],["High-Risk Events","2","pink","risk"],["Voided Transactions","1","amber","void"],["Stock Adjustments","1","green","stock"]].map(([n,v,c,ic])=><div className={"rpt-kpi "+c} key={n}><span className="rpt-kpi-icon">{ic==="events"?<FactCheckOutlined fontSize="inherit"/>:ic==="risk"?<WarningAmberOutlined fontSize="inherit"/>:ic==="void"?<HighlightOffOutlined fontSize="inherit"/>:<InventoryOutlined fontSize="inherit"/>}</span><div><b>{tr(n)}</b><strong>{tr(v)}</strong></div></div>)}</section><section className="rpt-card rpt-audit"><div className="rpt-card-title"><h2>{tr("🛡️ Audit Activity Log")}</h2><span className="rpt-note">{tr("Demonstration data · not connected to backend")}</span></div><div className="rpt-filters"><input placeholder={tr("Search user, action, reference...")} value={query} onChange={e=>setQuery(e.target.value)}/><PosDropdown value={auditModule} onChange={e=>setAuditModule(e.target.value)}>{["All Modules","Sales","Inventory","Purchases"].map(x=><option key={x} value={x}>{tr(x)}</option>)}</PosDropdown><PosDropdown value={auditRisk} onChange={e=>setAuditRisk(e.target.value)}>{["All Risks","Low","Medium","High"].map(x=><option key={x} value={x}>{tr(x)}</option>)}</PosDropdown></div><div className="rpt-table-scroll"><table><thead><tr>{["Date & Time","User","Module","Action","Reference","Risk"].map(h=><th key={h}>{tr(h)}</th>)}</tr></thead><tbody>{filteredAudit.map((a,i)=><tr key={i}><td>{a.date}</td><td>{a.user}</td><td>{tr(a.module)}</td><td>{tr(a.action)}</td><td>{a.reference}</td><td><span className={"rpt-risk "+a.risk.toLowerCase()}>{tr(a.risk)}</span></td></tr>)}</tbody></table>{!filteredAudit.length&&<p>{tr("No matching audit events.")}</p>}</div></section></>:
 <><section className="rpt-kpis rpt-audit-kpis">{[["Report Period",dateLabel,"blue","▣"],["Report Type",tab,"green",tabIcons[tabs.indexOf(tab)]],["Data Source","Demo","amber","ⓘ"]].map(([n,v,c,ic])=><div className={"rpt-kpi "+c} key={n}><span className="rpt-kpi-icon">{ic}</span><div><b>{tr(n)}</b><strong>{tr(v)}</strong></div></div>)}</section><section className="rpt-card rpt-placeholder"><h2>{tr(tab)}</h2><p>{language==="SI"?`${tr(tab)} සඳහා සැබෑ ගනුදෙනු දත්ත සම්බන්ධ කළ යුතුය. එතෙක් සැබෑ මූල්‍ය අගයන් පෙන්වන්නේ නැත.`:`This report is ready for integration with actual ${tab.toLowerCase()} transactions. No live financial figures are shown until the underlying records are connected.`}</p><button onClick={()=>onNotice(tr("Report data integration is not yet configured."))}>{tr("Refresh Report")}</button></section></>}
 <p className="rpt-disclaimer">{tr("Preview uses illustrative sample figures. Reports and audit events must be connected to verified backend records before operational use.")}</p>
 </div>;
}