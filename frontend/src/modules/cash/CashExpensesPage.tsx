import { useState, useEffect, useRef } from "react";
import { Box, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Typography, Paper, Alert } from "@mui/material";
import { AccountBalanceWalletOutlined, AccountBalanceOutlined, PaymentsOutlined, ReceiptLongOutlined, GroupsOutlined, Add, ArrowDownward, ArrowUpward, CalculateOutlined, HistoryOutlined, LockOpen, LockOutlined, Close, Search, CalendarMonthOutlined, KeyboardArrowDownOutlined } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { newRequestKey, requestMessage, retailRequest, RetailRequestError } from "../../retailApi";
import { drawer, loadCashDashboard, type Entry } from "./cashDashboard";
import DayEndDialog from "./DayEndDialog";
import "./cash.css";
function FitCashAmount({value}:{value:string}) {
 const host=useRef<HTMLDivElement>(null), amount=useRef<HTMLElement>(null);
 useEffect(()=>{const box=host.current,node=amount.current;if(!box||!node)return;
 const fit=()=>{node.style.fontSize="";const max=parseFloat(getComputedStyle(node).fontSize);const available=box.clientWidth;if(!available)return;const width=node.getBoundingClientRect().width;if(width>available)node.style.fontSize=Math.max(1,Math.floor(max*available/width*10)/10)+"px";};
 fit();const observer=new ResizeObserver(fit);observer.observe(box);return()=>observer.disconnect();},[value]);
 return <div className="cash-fit-amount" ref={host} title={value}><strong ref={amount}>{value}</strong></div>;
}
const localDate=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const rangeFor=(p:string)=>{const end=new Date(),start=new Date(end);if(p==="This Week")start.setDate(start.getDate()-(start.getDay()+6)%7);if(p==="This Month")start.setDate(1);return {start:localDate(start),end:localDate(end)};};

type Action = "Open Register" | "Close Register" | "Cash In" | "Cash Withdrawal" | "New Expense" | "Cash Count" | "Fund Transfer" | "Session Summary";
type Store = Awaited<ReturnType<typeof loadCashDashboard>>;
type BankForm = { bankId: string; bank: string; holder: string; name: string; number: string; branch: string; kind: string; active: boolean };
const empty: Store = { sessions: [], entries: [], banks: [], accounts: [], registers: [], categories: [], owners: [] };
const labels:Record<string,string>={"Available Funds":"පවතින අරමුදල්","Cash Flow":"මුදල් ප්‍රවාහය","Cash Inflows":"මුදල් ලැබීම්","Cash Outflows":"මුදල් ගෙවීම්","All Transactions":"සියලු ගනුදෙනු","All Accounts":"සියලු ගිණුම්","Total Inflow":"මුළු ලැබීම්","Total Outflow":"මුළු ගෙවීම්","Net Movement":"ශුද්ධ මුදල් වෙනස","Transaction Details":"ගනුදෙනු විස්තර","Export":"අපනයනය","Previous":"පෙර","Next":"ඊළඟ","Opening":"ආරම්භය","Closing":"අවසන් කිරීම","Account":"ගිණුම","Search transactions":"ගනුදෙනු සොයන්න","Records":"වාර්තා","Not recorded":"සටහන් කර නැත","Bank Accounts":"බැංකු ගිණුම්","Bank Balance":"බැංකු ශේෂය","Total Available Funds":"මුළු පවතින මුදල්","Fund Transfer":"මුදල් මාරු කිරීම","Destination":"ගමනාන්ත ගිණුම","Select account":"ගිණුම තෝරන්න","Select different accounts":"වෙනස් ගිණුම් තෝරන්න","Add Account":"ගිණුමක් එක් කරන්න","Edit":"සංස්කරණය","Bank Name":"බැංකුව","Account Name":"ගිණුමේ නම","Account Number":"ගිණුම් අංකය","Branch":"ශාඛාව","Current":"ජංගම","Savings":"ඉතිරි කිරීමේ","Active":"සක්‍රීය","Inactive":"අක්‍රීය","Save Account":"ගිණුම සුරකින්න","Close":"වසන්න","Opening Balance":"ආරම්භක ශේෂය","Complete account details":"ගිණුම් විස්තර සම්පූර්ණ කරන්න","Duplicate account":"ගිණුම දැනටමත් පවතී","Cash & Expenses":"මුදල් හා වියදම්","Manage daily cash flow and business expenses":"දෛනික මුදල් හා වියදම් කළමනාකරණය","Open Register":"මුදල් ලාච්චුව විවෘත කරන්න","Close Register":"මුදල් ලාච්චුව වසන්න","Cash In":"මුදල් ඇතුළත් කිරීම","Cash Withdrawal":"මුදල් ලබා ගැනීම","New Expense":"නව වියදම","Cash Count":"මුදල් ගණනය","Bank Deposit":"බැංකු තැන්පතු","Session Summary":"සැසි සාරාංශය","Opening Cash":"ආරම්භක මුදල","Available Cash":"පවතින මුදල","Total Expenses":"මුළු වියදම්","Family Withdrawals":"පවුලේ මුදල් ලබා ගැනීම්","Cash Register":"මුදල් ලාච්චුව","Business Cash":"ව්‍යාපාරික මුදල්","Bank Account":"බැංකු ගිණුම","Register Open":"විවෘතයි","Register Closed":"වසා ඇත","Transaction History":"ගනුදෙනු ඉතිහාසය","All":"සියල්ල","Expense":"වියදම්","Today":"අද","This Week":"මෙම සතිය","This Month":"මෙම මාසය","All Dates":"සියලු දින","Custom Range":"වෙනත් දින පරාසයක්","Date Filter":"දින පෙරහන","Start Date":"ආරම්භක දිනය","End Date":"අවසන් දිනය","Reset":"යළි සකසන්න","Apply":"යොදන්න","Select a valid date range.":"වලංගු දින පරාසයක් තෝරන්න.","Specific date or date range":"දිනයක් හෝ කාල සීමාවක්","Search":"සොයන්න","Reference":"යොමුව","Date":"දිනය","Description":"විස්තරය","Type":"වර්ගය","Source":"මූලාශ්‍රය","Amount":"මුදල","Confirm":"තහවුරු කරන්න","Cancel":"අවලංගු කරන්න","Notes":"සටහන්","Actual Cash":"සැබෑ මුදල","Expected Cash":"අපේක්ෂිත මුදල","Difference":"වෙනස","Retained Cash":"ඉතිරි කරන මුදල","Expense Category":"වියදම් වර්ගය","Withdrawn By":"මුදල් ලබා ගත් අය","Business Family":"ව්‍යාපාරික පවුල","Business Owner":"ව්‍යාපාර හිමිකරු","Electricity":"විදුලිය","Water":"ජලය","Salary":"වැටුප්","Transport":"ප්‍රවාහන","Rent":"කුලී","Internet":"අන්තර්ජාලය","Maintenance":"නඩත්තු","Other":"වෙනත්","No records":"ගනුදෙනු නැත","Invalid amount":"වලංගු මුදලක් ඇතුළත් කරන්න","Insufficient cash":"ප්‍රමාණවත් මුදල් නැත","Enter a reason":"හේතුවක් ඇතුළත් කරන්න","Storage failed":"දත්ත සුරැකීමට නොහැකි විය","Cash Adjustment":"මුදල් ගැලපීම","Closing Transfer":"අවසන් මුදල් මාරුව"};

const parse=(s:string)=>/^\d+(\.\d{1,2})?$/.test(s.trim())&&Number.isSafeInteger(Math.round(Number(s)*100))?Math.round(Number(s)*100):NaN;
Object.assign(labels, {
  "Day-End Summary": "දින අවසාන සාරාංශය",
  Sale: "විකිණීම",
  "Sales Return": "ආපසු භාර ගැනීම",
  "Sale Cancellation": "විකිණීම අවලංගු කිරීම",
  Exchange: "භාණ්ඩ මාරුව",
  "Customer Payment": "පාරිභෝගික ගෙවීම",
  "Supplier Payment": "සැපයුම්කරුට ගෙවීම",
  "Account Holder": "ගිණුම් හිමියා",
  Refresh: "යාවත්කාලීන කරන්න",
  "Loading cash and expenses...": "මුදල් හා වියදම් දත්ත පූරණය වෙමින් පවතී...",
  "This terminal has no active cash register.": "මෙම පර්යන්තයට සක්‍රිය මුදල් ලාච්චුවක් නැත.",
});
export default function CashExpensesPage({language, token}:{language:"EN"|"SI"; token:string}){
 const t=(s:string)=>language==="SI"?labels[s]??s:s;
 const money=(n:number)=>(language==="SI"?"රු. ":"Rs. ")+(n/100).toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});
 const [snapshot,setStore]=useState<Store>(),[action,setAction]=useState<Action|null>(null),[amount,setAmount]=useState(""),[notes,setNotes]=useState(""),[category,setCategory]=useState(""),[source,setSource]=useState("Cash Register"),[error,setError]=useState(""),[filter,setFilter]=useState("All"),[period,setPeriod]=useState("Today"),[search,setSearch]=useState("");
 const [historyOpen,setHistoryOpen]=useState(false);
 const [dayEndOpen,setDayEndOpen]=useState(false);
 const [bankOpen,setBankOpen]=useState(false),[bankEdit,setBankEdit]=useState<BankForm|null>(null),[bankError,setBankError]=useState(""),[destination,setDestination]=useState("");
 const [loadError,setLoadError]=useState(""),[revision,refresh]=useState(0),[bankBusy,setBankBusy]=useState(false);
 const [busy,setBusy]=useState(false);
 const pending=useRef<{ request:string; key:string } | null>(null);
 const posting=useRef(false);
 const [registerId,setRegisterId]=useState("");
 useEffect(()=>{
   let active=true;
   void loadCashDashboard(token).then(data=>{if(active){setStore(data);setLoadError("");}})
     .catch(failure=>{if(active)setLoadError(requestMessage(failure));});
   return ()=>{active=false;};
 },[token,revision]);
 const store=snapshot??empty;
 const bankBalance=(bank:Store["banks"][number])=>bank.balance;
 const bankTotal=store.banks.reduce((sum,bank)=>sum+bank.balance,0);
 const register=store.registers.find(row=>row.id===registerId)
   ??store.registers.find(row=>store.sessions.some(session=>session.registerId===row.id&&!session.closed))
   ??store.registers[0];
 const session=store.sessions.find(row=>row.registerId===register?.id&&!row.closed);
 const last=store.sessions.filter(row=>row.registerId===register?.id).at(-1),view=session??last;
 const entries=store.entries.filter(e=>e.session===view?.id);
 const balance=(view?.opening??0)+entries.filter(e=>e.source===drawer&&e.type!=="Cash Count").reduce((sum,e)=>sum+e.cents,0);
 const businessBalance=store.accounts.filter(account=>account.bankAccount_accountId_list.length===0&&account.accountType!=="BANK").reduce((sum,account)=>sum+account.balance,0);
 const businessFunds=store.accounts.filter(account=>account.active).map(account=>({id:account.id,name:account.name,balance:account.balance}));
 const funds=session&&register&&action!=="Cash In"
   ?[{id:register.accountId,name:register.name,balance},...businessFunds]
   :businessFunds;
 const sourceName=(id:string)=>id===drawer?t(drawer):store.accounts.find(account=>account.id===id)?.name??t(id);
 const drawingOptions=store.owners.flatMap(owner=>[
   {id:owner.id,ownerId:owner.id,name:owner.name,familyMemberId:undefined},
   ...owner.familyMember_ownerId_list.map(member=>({id:member.id,ownerId:owner.id,name:member.name,familyMemberId:member.id})),
 ]);
 const [custom,setCustom]=useState(()=>rangeFor("Today")),[draft,setDraft]=useState(()=>rangeFor("Today")),[draftPeriod,setDraftPeriod]=useState("Today"),[dateOpen,setDateOpen]=useState(false);
 const dateRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!dateOpen)return;const outside=(e:PointerEvent)=>{if(!dateRef.current?.contains(e.target as Node))setDateOpen(false);};const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setDateOpen(false);};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};},[dateOpen]);
 const range=period==="Custom Range"?custom:rangeFor(period);
 const invalidDraft=!draft.start||!draft.end||draft.start>draft.end;
 const [accountFilter,setAccountFilter]=useState("All"),[page,setPage]=useState(0),[detail,setDetail]=useState<string|null>(null);
 const events:Entry[]=store.sessions.flatMap(x=>[{id:x.id+"-open",session:x.id,date:x.opened,type:"Opening",description:"Open Register",source:"Cash Register",cents:x.opening},...(x.closed?[{id:x.id+"-close",session:x.id,date:x.closed,type:"Closing",description:"Close Register",source:"Cash Register",cents:x.retained??0}]:[])]);
 const ordered=[...store.entries,...events].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const groups:Entry[][]=[];const transferGroups=new Map<string,Entry[]>();
 for(const e of ordered){const legacy=e.type==="Fund Transfer"?e.description.match(/^([a-f0-9]{8}) · /i)?.[1]:undefined;const k=e.transferId??legacy;if(k){const g=transferGroups.get(k);if(g){g.push(e);continue;}const g2=[e];transferGroups.set(k,g2);groups.push(g2);}else groups.push([e]);}
 const prefixes:Record<string,string>={"Opening":"OPN","Closing":"CLS","Cash In":"CSH","Expense":"EXP","Cash Withdrawal":"WDL","Fund Transfer":"TRF","Cash Count":"CNT","Cash Adjustment":"ADJ","Closing Transfer":"TRF","Bank Deposit":"DEP"};
 const counters:Record<string,number>={};
 const ledger=groups.map(g=>{const e=g.find(x=>x.cents<0)??g[0];const prefix=prefixes[e.type]??"TXN";counters[prefix]=(counters[prefix]??0)+1;const ref=e.reference??prefix+"-"+String(counters[prefix]).padStart(5,"0");const paired=g.length===2&&g[0].cents+g[1].cents===0;const acc=paired?sourceName(e.source)+" → "+sourceName(g.find(x=>x!==e)!.source):sourceName(e.source);const neutral=["Opening","Closing","Cash Count"].includes(e.type);const expected=e.expected;return {e,g,ref,acc,paired,neutral,expected};}).reverse();
 const rows=ledger.filter(r=>{const day=localDate(new Date(r.e.date));return (period==="All Dates"||(day>=range.start&&day<=range.end))&&(filter==="All"||r.e.type===filter)&&(accountFilter==="All"||r.g.some(e=>e.source===accountFilter))&&[r.ref,r.e.id,r.e.description,r.e.type,t(r.e.type),r.acc].join(" ").toLowerCase().includes(search.toLowerCase());});
 const movements=rows.flatMap(r=>r.neutral?[]:r.g.filter(e=>accountFilter==="All"||e.source===accountFilter)).filter(e=>accountFilter!=="All"||!["Fund Transfer","Closing Transfer"].includes(e.type));
 const inflow=movements.reduce((n,e)=>n+Math.max(0,e.cents),0),outflow=movements.reduce((n,e)=>n+Math.max(0,-e.cents),0);
 const pageCount=Math.max(1,Math.ceil(rows.length/10)),currentPage=Math.min(page,pageCount-1),visible=rows.slice(currentPage*10,currentPage*10+10);
 const selectedDetail=ledger.find(r=>r.e.id===detail);
 const amountText=(r:typeof ledger[number])=>r.neutral||r.paired?money(Math.abs(r.e.cents)):(r.e.cents<0?"− ":"+ ")+money(Math.abs(r.e.cents));
 const exportRows=()=>{const cell=(v:string)=>'"'+(/^[=+@-]/.test(v)?"'":"")+v.replace(/"/g,'""')+'"';const csv=[["Reference","Date","Description","Type","Account","Amount"],...rows.map(r=>[r.ref,new Date(r.e.date).toLocaleString("en-GB"),r.e.description,r.e.type,r.acc,String((r.paired?Math.abs(r.e.cents):r.e.cents)/100)])].map(row=>row.map(cell).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="cash-transactions.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const expenses=store.entries.filter(e=>localDate(new Date(e.date))===localDate(new Date())).filter(e=>e.type==="Expense").reduce((s,e)=>s-e.cents,0),drawings=store.entries.filter(e=>localDate(new Date(e.date))===localDate(new Date())).filter(e=>e.type==="Cash Withdrawal").reduce((s,e)=>s-e.cents,0);
 const begin=(next:Action)=>{
   if(pending.current)return;
   setAction(next);
   setAmount(next==="Open Register"?String((last?.retained??0)/100):"");
   setNotes("");
   setCategory(next==="New Expense"?store.categories[0]?.id??"":next==="Cash Withdrawal"?drawingOptions[0]?.id??"":"");
   setSource(next!=="Cash In"&&session&&register?register.accountId:businessFunds[0]?.id??"");
   setDestination("");
   setError("");
 };
 const confirm=async()=>{
   if(!action||posting.current)return;
   const value=parse(amount);
   const countAction=action==="Cash Count"||action==="Close Register";
   if(!Number.isFinite(value)||(!countAction&&action!=="Open Register"&&value===0)){
     setError("Invalid amount");return;
   }
   const amountValue=(value/100).toFixed(2);
   const reason=notes.trim();
   let path:string;
   let body:Record<string,string|undefined>;
   switch(action){
     case "Open Register":
       if(!register||session)return;
       path="/cash-registers/sessions";
       body={registerId:register.id,openingAmount:amountValue};
       break;
     case "Close Register":
     case "Cash Count":
       if(!session)return;
       if(action==="Close Register"&&value!==balance&&!reason){setError("Enter a reason");return;}
       path=`/cash-registers/sessions/${session.id}/${action==="Cash Count"?"count":"close"}`;
       body={counted:amountValue,reason:reason||undefined};
       break;
     case "New Expense":
       if(!category||!source){setError("Select an expense category and account.");return;}
       path="/expenses";
       body={categoryId:category,accountId:source,amount:amountValue,description:reason||store.categories.find(row=>row.id===category)?.name,
         cashSessionId:source===register?.accountId?session?.id:undefined};
       break;
     case "Cash Withdrawal": {
       const recipient=drawingOptions.find(row=>row.id===category);
       if(!recipient||!source){setError("Select an owner or family member and account.");return;}
       if(!reason){setError("Enter a reason");return;}
       path="/owner-drawings/cash";
       body={ownerId:recipient.ownerId,familyMemberId:recipient.familyMemberId,accountId:source,amount:amountValue,reason,
         cashSessionId:source===register?.accountId?session?.id:undefined};
       break;
     }
     case "Cash In":
     case "Fund Transfer": {
       const target=action==="Cash In"?register?.accountId:destination;
       if(!source||!target||source===target){setError("Select different accounts");return;}
       if(action==="Cash In"&&!session)return;
       path="/fund-transfers";
       body={sourceId:source,destinationId:target,amount:amountValue,
         cashSessionId:source===register?.accountId||target===register?.accountId?session?.id:undefined};
       break;
     }
     default:return;
   }
   if(body.accountId||body.sourceId){
     if(value>(funds.find(account=>account.id===source)?.balance??0)){setError("Insufficient cash");return;}
   }
   const request=JSON.stringify({path,body});
   if(pending.current&&pending.current.request!==request){setError("Retry the previous posting with the same details first.");return;}
   pending.current??={request,key:newRequestKey()};
   posting.current=true;
   setBusy(true);
   setError("");
   try{
     await retailRequest(path,token,body,pending.current.key);
     pending.current=null;
     setAction(null);
     refresh(value=>value+1);
   }catch(failure){
     if(failure instanceof RetailRequestError&&failure.status>=400&&failure.status<500)pending.current=null;
     setError(requestMessage(failure));
   }finally{
     posting.current=false;
     setBusy(false);
   }
 };
 const closeAction=()=>{if(!posting.current&&!pending.current)setAction(null);};
 const saveBank=async()=>{
   if(!bankEdit||bankBusy)return;
   const name=bankEdit.name.trim(), bankName=bankEdit.bank.trim(), holder=bankEdit.holder.trim();
   if(!name||!bankName||!holder||(!bankEdit.bankId&&!/^\d{4,40}$/.test(bankEdit.number.trim()))){
     setBankError("Complete account details");return;
   }
   const details={name,bankName,holder,bankBranch:bankEdit.branch.trim()||undefined,accountType:bankEdit.kind||undefined,active:bankEdit.active};
   setBankBusy(true);
   setBankError("");
   try{
     if(bankEdit.bankId)await retailRequest(`/bank-accounts/${bankEdit.bankId}`,token,details,undefined,"PATCH");
     else await retailRequest("/bank-accounts",token,{...details,accountNumber:bankEdit.number.trim()});
     setBankEdit(null);
     refresh(value=>value+1);
   }catch(failure){setBankError(requestMessage(failure));}
   finally{setBankBusy(false);}
 };
 const drawerBalance=session?balance:(last?.retained??0);
 const overviewFunds=[{id:"drawer",name:t("Cash Register"),balance:drawerBalance,color:"#168348"},{id:"reserve",name:t("Business Cash"),balance:businessBalance,color:"#e69b19"},...store.banks.map(b=>({id:b.id,name:b.bank+" · "+b.name+" · •••• "+b.number.slice(-4),balance:bankBalance(b),color:"#1769d1"}))];
 const totalFunds=overviewFunds.reduce((n,f)=>n+f.balance,0),positiveFunds=overviewFunds.reduce((n,f)=>n+Math.max(0,f.balance),0);
 const [flowPeriod,setFlowPeriod]=useState("Today"),[flowCustom,setFlowCustom]=useState(()=>rangeFor("Today")),[flowDraft,setFlowDraft]=useState(()=>rangeFor("Today")),[flowDraftPeriod,setFlowDraftPeriod]=useState("Today"),[flowDateOpen,setFlowDateOpen]=useState(false);
 const flowDateRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!flowDateOpen)return;const outside=(e:PointerEvent)=>{if(!flowDateRef.current?.contains(e.target as Node))setFlowDateOpen(false);};const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setFlowDateOpen(false);};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};},[flowDateOpen]);
 const flowRange=flowPeriod==="Custom Range"?flowCustom:rangeFor(flowPeriod),invalidFlowDraft=!flowDraft.start||!flowDraft.end||flowDraft.start>flowDraft.end;
 const flowEntries=store.entries.filter(e=>{const day=localDate(new Date(e.date));return (flowPeriod==="All Dates"||(day>=flowRange.start&&day<=flowRange.end))&&!["Cash Count","Fund Transfer","Closing Transfer","Bank Deposit","Cash Adjustment"].includes(e.type);});
 const breakdown=(positive:boolean)=>{const m=new Map<string,number>();for(const e of flowEntries){if(positive?e.cents<=0:e.cents>=0)continue;const n=e.type==="Expense"?"Total Expenses":e.type==="Cash Withdrawal"?"Family Withdrawals":e.type;m.set(n,(m.get(n)??0)+Math.abs(e.cents));}return Array.from(m,([n,v])=>({n,v}));};
 const flowCredits=breakdown(true),flowDebits=breakdown(false),flowIn=flowCredits.reduce((n,x)=>n+x.v,0),flowOut=flowDebits.reduce((n,x)=>n+x.v,0);
 const count=action==="Cash Count"||action==="Close Register";
 const icons:Record<Action, typeof Add>={"Open Register":LockOpen,"Close Register":LockOutlined,"Cash In":ArrowDownward,"Cash Withdrawal":ArrowUpward,"New Expense":ReceiptLongOutlined,"Cash Count":CalculateOutlined,"Fund Transfer":AccountBalanceOutlined,"Session Summary":HistoryOutlined};
 const ActionIcon=action?icons[action]:AccountBalanceWalletOutlined;
 return <Box className="cash-page"><header className="cash-header"><div className="cash-title"><AccountBalanceWalletOutlined/><div><h1>{t("Cash & Expenses")}</h1><p>{t("Manage daily cash flow and business expenses")}</p></div></div><button className="cash-button" onClick={()=>setDayEndOpen(true)}><ReceiptLongOutlined/>{t("Day-End Summary")}</button><button className="cash-button" onClick={()=>setHistoryOpen(true)}><HistoryOutlined/>{t("Transaction History")}</button><button className="cash-button" onClick={()=>{setBankOpen(true);setBankEdit(null);setBankError("");}}><AccountBalanceOutlined/>{t("Bank Accounts")}</button><button className="cash-button cash-primary" disabled={!snapshot} onClick={()=>begin("New Expense")}><Add/>{t("New Expense")}</button></header>
 {dayEndOpen&&<DayEndDialog token={token} language={language} onClose={()=>setDayEndOpen(false)}/>}
 {loadError&&<Alert severity="error" action={<button className="cash-button" onClick={()=>refresh(value=>value+1)}>{t("Refresh")}</button>}>{loadError}</Alert>}
 {snapshot&&!register&&<Alert severity="info">{t("This terminal has no active cash register.")}</Alert>}
 {!snapshot&&!loadError&&<Typography role="status">{t("Loading cash and expenses...")}</Typography>}
 <Paper className="cash-panel" elevation={0}><div className="cash-row"><h2 className="cash-panel-title"><AccountBalanceWalletOutlined/>{t("Cash Register")}</h2><Box sx={{display:"flex",gap:1,alignItems:"center"}}>{store.registers.length>1&&<PosDropdown aria-label={t("Cash Register")} value={register?.id??""} onChange={event=>setRegisterId(event.target.value)}>{store.registers.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</PosDropdown>}<span className={"cash-status "+(session?"open":"closed")}>{t(session?"Register Open":"Register Closed")}</span><button className={"cash-button "+(session?"":"cash-primary")} disabled={!register} onClick={()=>begin(session?"Close Register":"Open Register")}>{session?<LockOutlined/>:<LockOpen/>}{t(session?"Close Register":"Open Register")}</button></Box></div><div className="cash-actions">{(["Cash In","Cash Withdrawal","Cash Count","Fund Transfer","Session Summary"] as Action[]).map(a=>{const Icon=icons[a];return <button className="cash-quick" key={a} disabled={!snapshot||(!session&&["Cash In","Cash Count"].includes(a))||(a==="Cash Withdrawal"&&!drawingOptions.length)} onClick={()=>begin(a)}><Icon/><span>{t(a)}</span></button>})}</div></Paper>
<div className="cash-dashboard-grid"><div className="cash-dashboard-left"> <div className="cash-kpis">{[{n:"Opening Cash",v:session?.opening??0,color:"blue",Icon:AccountBalanceWalletOutlined},{n:"Available Cash",v:drawerBalance,color:"green",Icon:PaymentsOutlined},{n:"Total Expenses",v:expenses,color:"orange",Icon:ReceiptLongOutlined},{n:"Family Withdrawals",v:drawings,color:"purple",Icon:GroupsOutlined}].map(({n,v,color,Icon})=><div key={n} className={"cash-kpi "+color}><span className="cash-kpi-icon"><Icon/></span><div className="cash-kpi-content"><small>{t(n)}</small><FitCashAmount value={money(v)}/></div></div>)}</div>
<Paper className="cash-panel cash-funds-panel" elevation={0}><h2 className="cash-panel-title"><AccountBalanceOutlined/>{t("Available Funds")}</h2><div className="cash-funds-list">{overviewFunds.map(f=><div className="cash-fund-item" key={f.id}><div className="cash-fund-line"><span>{f.name}</span><FitCashAmount value={money(f.balance)}/></div><div className="cash-fund-track"><div style={{width:positiveFunds?Math.max(0,f.balance)/positiveFunds*100+"%":"0%",background:f.color}}/></div></div>)}</div><div className="cash-fund-total"><strong>{t("Total Available Funds")}</strong><FitCashAmount value={money(totalFunds)}/></div></Paper></div><Paper className="cash-panel cash-dashboard-flow" elevation={0}><div className="cash-row"><h2 className="cash-panel-title"><PaymentsOutlined/>{t("Cash Flow")}</h2><div className="cash-sales-date-picker" ref={flowDateRef}><button type="button" className="cash-sales-date-trigger" aria-expanded={flowDateOpen} aria-haspopup="dialog" onClick={()=>{if(flowDateOpen){setFlowDateOpen(false);return;}setFlowDraft(flowRange);setFlowDraftPeriod(flowPeriod);setFlowDateOpen(true);}}><CalendarMonthOutlined/><span>{t(flowPeriod)}</span><KeyboardArrowDownOutlined/></button>{flowDateOpen&&<div className="cash-sales-date-menu" role="dialog" aria-label={t("Date Filter")}><div className="cash-sales-date-menu-title">{t("Date Filter")}</div><div className="cash-sales-date-presets">{["Today","This Week","This Month","Custom Range"].map(p=><button type="button" key={p} className={flowDraftPeriod===p?"selected":""} onClick={()=>{setFlowDraftPeriod(p);if(p!=="Custom Range"){setFlowPeriod(p);setFlowDateOpen(false);}}}>{t(p)}</button>)}</div><div className="cash-sales-time-title"><CalendarMonthOutlined/>{t("Specific date or date range")}</div><div className="cash-sales-time-fields"><label>{t("Start Date")}<input type="date" value={flowDraft.start} onChange={e=>{setFlowDraft({...flowDraft,start:e.target.value});setFlowDraftPeriod("Custom Range");}}/></label><label>{t("End Date")}<input type="date" min={flowDraft.start||undefined} value={flowDraft.end} onChange={e=>{setFlowDraft({...flowDraft,end:e.target.value});setFlowDraftPeriod("Custom Range");}}/></label></div>{invalidFlowDraft&&<p className="cash-sales-date-error" role="alert">{t("Select a valid date range.")}</p>}<div className="cash-sales-date-menu-actions"><button type="button" onClick={()=>{setFlowPeriod("Today");setFlowDateOpen(false);}}>{t("Reset")}</button><button type="button" disabled={invalidFlowDraft} onClick={()=>{setFlowCustom(flowDraft);setFlowPeriod(flowDraftPeriod);setFlowDateOpen(false);}}>{t("Apply")}</button></div></div>}</div></div><div className="cash-dashboard-flow-totals">{[{n:"Total Inflow",v:flowIn,c:"green"},{n:"Total Outflow",v:flowOut,c:"red"}].map(x=><div className={x.c} key={x.n}><small>{t(x.n)}</small><FitCashAmount value={money(x.v)}/></div>)}</div><div className="cash-flow-chart" aria-label={t("Cash Flow")} >{[{n:"Total Inflow",v:flowIn,c:"#20a15a"},{n:"Total Outflow",v:flowOut,c:"#e65b5b"}].map(x=><div key={x.n}><div className="cash-chart-track"><div style={{height:Math.max(flowIn,flowOut)?x.v/Math.max(flowIn,flowOut)*100+"%":"0%",background:x.c}}/></div><small>{t(x.n)}</small></div>)}</div><div className="cash-flow-breakdown">{[{title:"Cash Inflows",items:flowCredits,sign:"+"},{title:"Cash Outflows",items:flowDebits,sign:"−"}].map(g=><section key={g.title}><h3>{t(g.title)}</h3>{g.items.map(x=><div className="cash-flow-line" key={x.n}><span>{t(x.n)}</span><FitCashAmount value={g.sign+" "+money(x.v)}/></div>)}</section>)}</div><div className="cash-flow-net"><strong>{t("Net Movement")}</strong><FitCashAmount value={money(flowIn-flowOut)}/></div></Paper></div>
 <Dialog open={historyOpen} onClose={(_,reason)=>{if(reason==="escapeKeyDown"&&dateOpen){setDateOpen(false);return;}setDateOpen(false);setHistoryOpen(false);}} maxWidth={false} fullWidth className="cash-history-dialog" aria-labelledby="cash-history-title"><Paper className="cash-panel cash-history" elevation={0}><div className="cash-row"><h2 id="cash-history-title" className="cash-panel-title"><HistoryOutlined/>{t("Transaction History")}</h2><div className="cash-history-tools"><button className="cash-button" onClick={exportRows}>{t("Export")}</button><div className="cash-sales-date-picker" ref={dateRef}><button type="button" className="cash-sales-date-trigger" aria-expanded={dateOpen} aria-haspopup="dialog" onClick={()=>{if(dateOpen){setDateOpen(false);return;}setDraft(range);setDraftPeriod(period);setDateOpen(true);}}><CalendarMonthOutlined/><span>{t(period)}</span><KeyboardArrowDownOutlined/></button>{dateOpen&&<div className="cash-sales-date-menu" role="dialog" aria-label={t("Date Filter")}><div className="cash-sales-date-menu-title">{t("Date Filter")}</div><div className="cash-sales-date-presets">{["Today","This Week","This Month","Custom Range"].map(p=><button type="button" key={p} className={draftPeriod===p?"selected":""} onClick={()=>{setDraftPeriod(p);if(p!=="Custom Range"){setPeriod(p);setDateOpen(false);}}}>{t(p)}</button>)}</div><div className="cash-sales-time-title"><CalendarMonthOutlined/>{t("Specific date or date range")}</div><div className="cash-sales-time-fields"><label>{t("Start Date")}<input type="date" value={draft.start} onChange={e=>{setDraft({...draft,start:e.target.value});setDraftPeriod("Custom Range");}}/></label><label>{t("End Date")}<input type="date" min={draft.start||undefined} value={draft.end} onChange={e=>{setDraft({...draft,end:e.target.value});setDraftPeriod("Custom Range");}}/></label></div>{invalidDraft&&<p className="cash-sales-date-error" role="alert">{t("Select a valid date range.")}</p>}<div className="cash-sales-date-menu-actions"><button type="button" onClick={()=>{setPeriod("Today");setPage(0);setDateOpen(false);}}>{t("Reset")}</button><button type="button" disabled={invalidDraft} onClick={()=>{setCustom(draft);setPeriod(draftPeriod);setPage(0);setDateOpen(false);}}>{t("Apply")}</button></div></div>}</div><button className="cash-close" aria-label={t("Close")} onClick={()=>{setDateOpen(false);setHistoryOpen(false);}}><Close/></button></div></div><div className="cash-row cash-filters"><label className="cash-search"><Search/><input aria-label={t("Search transactions")} placeholder={t("Search transactions")} value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label><PosDropdown aria-label={t("Type")} value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>{["All",...Array.from(new Set(ledger.map(row=>row.e.type))).sort((a,b)=>t(a).localeCompare(t(b)))].map(p=><option key={p} value={p}>{t(p==="All"?"All Transactions":p)}</option>)}</PosDropdown><PosDropdown aria-label={t("Account")} value={accountFilter} onChange={e=>{setAccountFilter(e.target.value);setPage(0);}}>{["All",drawer,...store.accounts.map(account=>account.id)].map(p=><option key={p} value={p}>{p==="All"?t("All Accounts"):sourceName(p)}</option>)}</PosDropdown></div><div className="cash-flow-summary">{[{n:"Total Inflow",v:inflow,c:"green"},{n:"Total Outflow",v:outflow,c:"red"},{n:"Net Movement",v:inflow-outflow,c:"blue"}].map(x=><div key={x.n} className={x.c}><small>{t(x.n)}</small><FitCashAmount value={money(x.v)}/></div>)}</div><div className="cash-table"><table><thead><tr>{["Reference","Date","Description","Account","Type","Amount"].map(n=><th key={n}>{t(n)}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.e.id} tabIndex={0} onClick={()=>setDetail(r.e.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setDetail(r.e.id);}}}><td><strong>{r.ref}</strong></td><td>{new Date(r.e.date).toLocaleDateString("en-GB")}<small className="cash-time">{new Date(r.e.date).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</small></td><td>{t(r.e.description)||"—"}{r.e.type==="Cash Count"&&r.expected!==undefined&&<small className="cash-time">{t("Difference")}: {money(r.e.cents-r.expected)}</small>}</td><td>{r.acc}</td><td><span className={"cash-type "+(r.neutral||r.paired?"neutral":r.e.cents<0?"out":"in")}>{t(r.e.type)}</span></td><td className={r.neutral||r.paired?"neutral":r.e.cents<0?"out":"in"}><strong>{amountText(r)}</strong></td></tr>)}{!rows.length&&<tr><td colSpan={6}>{t("No records")}</td></tr>}</tbody></table></div><div className="cash-pagination"><span>{t("Records")}: {rows.length?currentPage*10+1:0}–{Math.min((currentPage+1)*10,rows.length)} / {rows.length}</span><button className="cash-button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>{t("Previous")}</button><span>{currentPage+1} / {pageCount}</span><button className="cash-button" disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)}>{t("Next")}</button></div></Paper></Dialog>
 <Dialog open={action!==null} onClose={closeAction} fullWidth maxWidth="sm" className="cash-dialog"><DialogTitle className="cash-dialog-title"><ActionIcon/><span>{t(action??"")}</span><button className="cash-close" aria-label={t("Cancel")} onClick={closeAction}><Close/></button></DialogTitle><DialogContent className="cash-dialog-content" sx={{display:"flex",flexDirection:"column",gap:2,pt:"20px !important"}}>{action==="Session Summary"?<><Typography>{t("Opening Cash")}: {money(view?.opening??0)}</Typography><Typography>{t("Expected Cash")}: {money(view?.expected??balance)}</Typography>{view?.actual!==undefined&&<Typography>{t("Actual Cash")}: {money(view.actual)}</Typography>}</>:<>{action==="New Expense"&&<><div className="cash-dropdown-field"><span>{t("Expense Category")}</span><PosDropdown aria-label={t("Expense Category")} value={category} onChange={e=>setCategory(e.target.value)}>{store.categories.map(c=><option key={c.id} value={c.id}>{t(c.name)}</option>)}</PosDropdown></div></>}{action==="Cash Withdrawal"&&<div className="cash-dropdown-field"><span>{t("Withdrawn By")}</span><PosDropdown aria-label={t("Withdrawn By")} value={category} onChange={e=>setCategory(e.target.value)}>{drawingOptions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</PosDropdown></div>}{action&&["New Expense","Cash Withdrawal","Fund Transfer","Cash In"].includes(action)&&<div className="cash-dropdown-field"><span>{t("Source")}</span><PosDropdown value={source} onChange={e=>setSource(e.target.value)}>{funds.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</PosDropdown><Typography>{money(funds.find(f=>f.id===source)?.balance??0)}</Typography></div>}{action==="Fund Transfer"&&<div className="cash-dropdown-field"><span>{t("Destination")}</span><PosDropdown value={destination} onChange={e=>setDestination(e.target.value)}><option value="">{t("Select account")}</option>{funds.filter(f=>f.id!==source).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</PosDropdown></div>}<TextField autoFocus label={t(count?"Actual Cash":action==="Open Register"?"Opening Cash":"Amount")} value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal"/>{!["Fund Transfer","Cash In","Open Register","Cash Count"].includes(action??"")&&<TextField multiline minRows={2} label={t("Notes")} value={notes} onChange={e=>setNotes(e.target.value)}/>}{count&&<Typography>{t("Expected Cash")}: {money(balance)} · {t("Difference")}: {money((parse(amount)||0)-balance)}</Typography>}{error&&<Alert severity="warning">{t(error)}</Alert>}</>}</DialogContent><DialogActions className="cash-dialog-footer"><button className="cash-button" onClick={closeAction}>{t("Cancel")}</button>{action!=="Session Summary"&&<button className="cash-button cash-primary" disabled={busy} onClick={()=>void confirm()}>{t("Confirm")}</button>}</DialogActions></Dialog><Dialog open={bankOpen} onClose={()=>setBankOpen(false)} fullWidth maxWidth="sm" className="cash-dialog"><DialogTitle className="cash-dialog-title"><AccountBalanceOutlined/><span>{t("Bank Accounts")}</span><button className="cash-close" onClick={()=>setBankOpen(false)} aria-label={t("Cancel")}><Close/></button></DialogTitle><DialogContent className="cash-dialog-content" sx={{display:"flex",flexDirection:"column",gap:2,pt:"20px !important"}}><Typography sx={{fontWeight:700}}>{t("Bank Balance")}: {money(bankTotal)}</Typography>{store.banks.map(b=><Paper key={b.id} variant="outlined" sx={{p:2}}><div className="cash-row"><div><strong>{b.bank} · {b.name}</strong><div>•••• {b.number.slice(-4)} · {b.kind} · {b.branch}</div><strong>{money(bankBalance(b))}</strong></div><button className="cash-button" onClick={()=>{setBankEdit(b);setBankError("");}}>{t("Edit")}</button></div></Paper>)}<button className="cash-button" disabled={bankBusy||!snapshot} onClick={()=>{setBankEdit({bankId:"",bank:"",holder:"",name:"",number:"",branch:"",kind:"Current",active:true});setBankError("");}}><Add/>{t("Add Account")}</button>{bankEdit&&<>{(["bank","name","holder","number","branch"] as const).filter(k=>k!=="number"||!bankEdit.bankId).map(k=><TextField key={k} label={t(({bank:"Bank Name",name:"Account Name",holder:"Account Holder",number:"Account Number",branch:"Branch"})[k])} value={bankEdit[k]} onChange={e=>setBankEdit({...bankEdit,[k]:e.target.value})}/>)}<PosDropdown value={bankEdit.kind} onChange={e=>setBankEdit({...bankEdit,kind:e.target.value})}><option value="">?</option>{["Current","Savings"].map(k=><option key={k} value={k}>{t(k)}</option>)}</PosDropdown><PosDropdown aria-label={t("Active")} value={bankEdit.active?"Active":"Inactive"} onChange={e=>setBankEdit({...bankEdit,active:e.target.value==="Active"})}><option value="Active">{t("Active")}</option><option value="Inactive">{t("Inactive")}</option></PosDropdown>{bankError&&<Alert severity="warning">{t(bankError)}</Alert>}<button className="cash-button cash-primary" disabled={bankBusy} onClick={()=>void saveBank()}>{t("Save Account")}</button></>}</DialogContent><DialogActions className="cash-dialog-footer"><button className="cash-button" onClick={()=>setBankOpen(false)}>{t("Close")}</button></DialogActions></Dialog><Dialog open={!!selectedDetail} onClose={()=>setDetail(null)} fullWidth maxWidth="sm" className="cash-dialog"><DialogTitle className="cash-dialog-title"><ReceiptLongOutlined/><span>{t("Transaction Details")}</span><button className="cash-close" onClick={()=>setDetail(null)} aria-label={t("Close")}><Close/></button></DialogTitle>{selectedDetail&&<DialogContent className="cash-dialog-content"><div className="cash-detail-amount"><small>{t(selectedDetail.e.type)}</small><h2>{amountText(selectedDetail)}</h2></div>{[[t("Reference"),selectedDetail.ref],[t("Date"),new Date(selectedDetail.e.date).toLocaleString("en-GB")],[t("Account"),selectedDetail.acc],[t("Description"),t(selectedDetail.e.description)||"—"],...(selectedDetail.e.type==="Cash Count"?[[t("Expected Cash"),selectedDetail.expected===undefined?t("Not recorded"):money(selectedDetail.expected)],[t("Difference"),selectedDetail.expected===undefined?t("Not recorded"):money(selectedDetail.e.cents-selectedDetail.expected)]]:[])].map(([k,v])=><div className="cash-detail-line" key={k}><span>{k}</span><strong>{v}</strong></div>)}</DialogContent>}<DialogActions className="cash-dialog-footer"><button className="cash-button cash-primary" onClick={()=>setDetail(null)}>{t("Close")}</button></DialogActions></Dialog></Box>;
}
