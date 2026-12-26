import FinancialAmount from "../../components/common/FinancialAmount";
import PosDateTimeFilter,{dateBounds,matchesDateTime,type DateFilterValue} from "../../components/common/PosDateTimeFilter";
import PosDialogCloseButton from "../../components/common/PosDialogCloseButton";
import { useState, useEffect, useRef } from "react";
import { Box, Dialog, DialogTitle, DialogContent, DialogActions, Typography, Paper, Alert } from "@mui/material";
import { AccountBalanceWalletOutlined, AccountBalanceOutlined, PaymentsOutlined, ReceiptLongOutlined, Add, ArrowDownward, ArrowUpward, ArrowForward, LockOutlined as LockedAccountIcon, CheckCircle, CheckCircleOutlined, ErrorOutlined, CalculateOutlined, HistoryOutlined, LockOpen, LockOutlined, Search, ChevronLeft, ChevronRight, FileDownloadOutlined, EditOutlined, } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import PosPageNavigation from "../../components/common/PosPageNavigation";
import { newRequestKey, requestMessage, retailRequest, RetailRequestError } from "../../retailApi";
import { drawer, loadCashDashboard, type Entry } from "./cashDashboard";
import DayEndDialog from "./DayEndDialog";
import "./cash.css";
import {expenseGroupFor,expenseGroups,expenseLabels} from "./expenseCategories";
function FitCashAmount({value}:{value:string}) {return <div className="cash-fit-amount"><strong><FinancialAmount value={value}/></strong></div>;}

type Action = "Open Register" | "Close Register" | "Cash In" | "Cash Withdrawal" | "New Expense" | "Cash Count" | "Fund Transfer" | "Session Summary";
type Store = Awaited<ReturnType<typeof loadCashDashboard>>;
type BankForm = { bankId: string; bank: string; holder: string; name: string; number: string; branch: string; kind: string; active: boolean };
const empty: Store = { sessions: [], entries: [], banks: [], accounts: [], registers: [], categories: [], owners: [] };
const labels:Record<string,string>={"Available Funds":"පවතින අරමුදල්","Cash Flow":"මුදල් ප්‍රවාහය","Cash Inflows":"මුදල් ලැබීම්","Cash Outflows":"මුදල් ගෙවීම්","All Transactions":"සියලු ගනුදෙනු","All Accounts":"සියලු ගිණුම්","Total Inflow":"මුළු ලැබීම්","Total Outflow":"මුළු ගෙවීම්","Net Movement":"ශුද්ධ මුදල් වෙනස","Transaction Details":"ගනුදෙනු විස්තර","Export":"අපනයනය","Previous":"පෙර","Next":"ඊළඟ","Opening":"ආරම්භය","Closing":"අවසන් කිරීම","Account":"ගිණුම","Search transactions":"ගනුදෙනු සොයන්න","Records":"වාර්තා","Not recorded":"සටහන් කර නැත","Bank Accounts":"බැංකු ගිණුම්","Bank Balance":"බැංකු ශේෂය","Total Available Funds":"මුළු පවතින මුදල්","Fund Transfer":"මුදල් මාරු කිරීම","Destination":"ගමනාන්ත ගිණුම","Select account":"ගිණුම තෝරන්න","Select different accounts":"වෙනස් ගිණුම් තෝරන්න","Add Account":"ගිණුමක් එක් කරන්න","Edit":"සංස්කරණය","Bank Name":"බැංකුව","Account Name":"ගිණුමේ නම","Account Number":"ගිණුම් අංකය","Branch":"ශාඛාව","Current":"ජංගම","Savings":"ඉතිරි කිරීමේ","Active":"සක්‍රීය","Inactive":"අක්‍රීය","Save Account":"ගිණුම සුරකින්න","Close":"වසන්න","Opening Balance":"ආරම්භක ශේෂය","Complete account details":"ගිණුම් විස්තර සම්පූර්ණ කරන්න","Duplicate account":"ගිණුම දැනටමත් පවතී","Cash & Expenses":"මුදල් හා වියදම්","Manage daily cash flow and business expenses":"දෛනික මුදල් හා වියදම් කළමනාකරණය","Open Register":"මුදල් ලාච්චුව විවෘත කරන්න","Close Register":"මුදල් ලාච්චුව වසන්න","Cash In":"මුදල් ඇතුළත් කිරීම","Cash Withdrawal":"මුදල් ලබා ගැනීම","New Expense":"නව වියදම","Cash Count":"මුදල් ගණනය","Bank Deposit":"බැංකු තැන්පතු","Session Summary":"සැසි සාරාංශය","Opening Cash":"ආරම්භක මුදල","Available Cash":"පවතින මුදල","Total Expenses":"මුළු වියදම්","Family Withdrawals":"පවුලේ මුදල් ලබා ගැනීම්","Cash Register":"මුදල් ලාච්චුව","Business Cash":"ව්‍යාපාරික මුදල්","Bank Account":"බැංකු ගිණුම","Register Open":"විවෘතයි","Register Closed":"වසා ඇත","Transaction History":"ගනුදෙනු ඉතිහාසය","All":"සියල්ල","Expense":"වියදම්","Today":"අද","This Week":"මෙම සතිය","This Month":"මෙම මාසය","All Dates":"සියලු දින","Custom Range":"වෙනත් දින පරාසයක්","Date Filter":"දින පෙරහන","Start Date":"ආරම්භක දිනය","End Date":"අවසන් දිනය","Reset":"යළි සකසන්න","Apply":"යොදන්න","Select a valid date range.":"වලංගු දින පරාසයක් තෝරන්න.","Specific date or date range":"දිනයක් හෝ කාල සීමාවක්","Search":"සොයන්න","Reference":"යොමුව","Date":"දිනය","Description":"විස්තරය","Type":"වර්ගය","Source":"මූලාශ්‍රය","Amount":"මුදල","Confirm":"තහවුරු කරන්න","Cancel":"අවලංගු කරන්න","Notes":"සටහන්","Actual Cash":"සැබෑ මුදල","Expected Cash":"අපේක්ෂිත මුදල","Difference":"වෙනස","Retained Cash":"ඉතිරි කරන මුදල","Expense Category":"වියදම් වර්ගය","Withdrawn By":"මුදල් ලබා ගත් අය","Business Family":"ව්‍යාපාරික පවුල","Business Owner":"ව්‍යාපාර හිමිකරු","Electricity":"විදුලිය","Water":"ජලය","Salary":"වැටුප්","Transport":"ප්‍රවාහන","Rent":"කුලී","Internet":"අන්තර්ජාලය","Maintenance":"නඩත්තු","Other":"වෙනත්","No records":"ගනුදෙනු නැත","Invalid amount":"වලංගු මුදලක් ඇතුළත් කරන්න","Insufficient cash":"ප්‍රමාණවත් මුදල් නැත","Enter a reason":"හේතුවක් ඇතුළත් කරන්න","Storage failed":"දත්ත සුරැකීමට නොහැකි විය","Cash Adjustment":"මුදල් ගැලපීම","Closing Transfer":"අවසන් මුදල් මාරුව"};

const formatCashAmountInput=(value:string)=>{
  const [whole,...fraction]=value.split(".");
  return /^\d+$/.test(whole)?whole.replace(/\B(?=(\d{3})+(?!\d))/g,",")+(fraction.length?"."+fraction.join("."):""):value;
};
const parse=(s:string)=>/^\d+(\.\d{1,2})?$/.test(s.trim())&&Number.isSafeInteger(Math.round(Number(s)*100))?Math.round(Number(s)*100):NaN;
Object.assign(labels, expenseLabels, {"From account":"මුදල් ගන්නා ගිණුම","To account":"මුදල් යවන ගිණුම","Current balance":"වත්මන් ශේෂය","Remaining balance":"ඉතිරි ශේෂය","Transfer out":"පිට කරන මුදල","Transfer in":"ලැබෙන මුදල","Cash balanced":"මුදල් ගැළපේ","Cash shortage":"මුදල් හිඟය","Cash surplus":"මුදල් අතිරික්තය","Notes / coins counted":"ගණන් කළ නෝට්ටු / කාසි","Confirm empty drawer":"ලාච්චුව හිස් බව තහවුරු කරන්න","Confirm Cash In":"මුදල් ඇතුළත් කිරීම තහවුරු කරන්න","Confirm Cash Out":"මුදල් පිට කිරීම තහවුරු කරන්න","Save Cash Count":"මුදල් ගණනය සුරකින්න","Cash sales":"මුදල් විකුණුම්","Customer payments":"පාරිභෝගික ගෙවීම්","Cash transferred in":"මාරු කළ ලැබීම්","Supplier payments":"සැපයුම්කරු ගෙවීම්","Owner withdrawals":"හිමිකරුගේ මුදල් ගැනීම්","Cash transferred out":"මාරු කළ ගෙවීම්","Not recorded":"වාර්තා කර නැත","Updated balance":"නව ශේෂය","Enter total":"මුළු මුදල ඇතුළත් කරන්න","Reason":"හේතුව","Transfer from":"මුදල් ලබා ගන්නා ගිණුම","Transfer to":"මුදල් යවන ගිණුම","Balances after transfer":"මාරුවෙන් පසු ශේෂ","Expense details":"වියදම් විස්තර","Payment details":"ගෙවීම් විස්තර","Confirm Withdrawal":"මුදල් ගැනීම තහවුරු කරන්න","Confirm Transfer":"මාරුව තහවුරු කරන්න"});
Object.assign(labels, {
  "Overview":"සාරාංශය", "Expenses":"වියදම්", "Transactions":"ගනුදෙනු", "Money Transactions":"මුදල් ගනුදෙනු", "Search money transactions":"මුදල් ගනුදෙනු සොයන්න", "Not Assigned":"පවරා නැත", "Cash Out":"මුදල් ලබා ගැනීම", "Owner Withdrawal":"හිමිකරුගේ මුදල් ගැනීම", "Open a register to begin cash operations.":"මුදල් ගනුදෙනු ආරම්භ කිරීමට ලාච්චුව විවෘත කරන්න.", "Status":"තත්ත්වය",
  "Day-End Summary": "දින අවසාන සාරාංශය",
  "Search expenses": "වියදම් සොයන්න", "No expenses found": "වියදම් හමු නොවීය", "Uncategorized": "වර්ගීකරණය කර නැත",
  Sale: "විකිණීම",
  "Sales Return": "ආපසු භාර ගැනීම",
  "Sale Cancellation": "විකිණීම අවලංගු කිරීම",
  Exchange: "භාණ්ඩ මාරුව",
  "Customer Payment": "පාරිභෝගික ගෙවීම",
  "Supplier Payment": "සැපයුම්කරුට ගෙවීම",
  "Account Holder": "ගිණුම් හිමියා",
  "Account Type": "ගිණුම් වර්ගය",
  "Total Bank Balance":"මුළු බැංකු ශේෂය", "Account Balance":"ගිණුමේ ශේෂය", "Bank Account Details":"බැංකු ගිණුම් විස්තර", "Edit Bank Account":"බැංකු ගිණුම සංස්කරණය කරන්න", "No bank accounts":"බැංකු ගිණුම් නැත",
  "Select a bank account to edit its details.": "විස්තර වෙනස් කිරීමට බැංකු ගිණුමක් තෝරන්න.",
  Refresh: "යාවත්කාලීන කරන්න",
  "Cash details": "මුදල් විස්තර",
  "Save": "සුරකින්න",
  "Loading cash and expenses...": "මුදල් හා වියදම් දත්ත පූරණය වෙමින් පවතී...",
  "This terminal has no active cash register.": "මෙම පර්යන්තයට සක්‍රිය මුදල් ලාච්චුවක් නැත.",
});
export default function CashExpensesPage({language, token}:{language:"EN"|"SI"; token:string}){
 const t=(s:string)=>language==="SI"?labels[s]??s:s;
 const money=(n:number)=>(language==="SI"?"රු. ":"Rs. ")+(n/100).toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});
 const [snapshot,setStore]=useState<Store>(),[action,setAction]=useState<Action|null>(null),[amount,setAmount]=useState(""),[notes,setNotes]=useState(""),[category,setCategory]=useState(""),[source,setSource]=useState("Cash Register"),[error,setError]=useState(""),[filter,setFilter]=useState("All"),[search,setSearch]=useState("");
 const [section,setSection]=useState<"Overview"|"Expenses"|"Transactions"|"Bank Accounts">("Overview");
 const [dayEndOpen,setDayEndOpen]=useState(false);
 const [bankNumbers,setBankNumbers]=useState<{token:string;revision:number;values:Map<string,string>}|null>(null);
 const [bankEdit,setBankEdit]=useState<BankForm|null>(null),[bankError,setBankError]=useState(""),[destination,setDestination]=useState("");
 const [bankSelectedId,setBankSelectedId]=useState(""),[bankPageSize,setBankPageSize]=useState("auto"),[bankAutoRows,setBankAutoRows]=useState(10);
 const bankTableRef=useRef<HTMLDivElement>(null);
 const previousBankIds=useRef<Set<string>|null>(null);
 const [loadError,setLoadError]=useState(""),[revision,refresh]=useState(0),[bankBusy,setBankBusy]=useState(false);
 const [busy,setBusy]=useState(false);
 const [expenseGroup,setExpenseGroup]=useState("");
 const [expenseFilter,setExpenseFilter]=useState("All");
 const [denominations,setDenominations]=useState<Record<number,string>>({});
 const [directCount,setDirectCount]=useState(false);
 const [cashOut,setCashOut]=useState(false);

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
 const availableGroups=Array.from(new Set(store.categories.map(c=>expenseGroupFor(c.name))));
 const categoryChoices=store.categories.filter(c=>expenseGroupFor(c.name)===expenseGroup);
 const expenseOptions=Array.from(new Map<string,{id:string;name:string}>([...store.categories,...store.entries.flatMap(e=>e.expenseCategoryId&&e.expenseCategoryName?[{id:e.expenseCategoryId,name:e.expenseCategoryName}]:[])].map(c=>[c.id,c] as const)).values());
 const expenseFilterGroups=expenseGroups.map(g=>({name:g.name,items:expenseOptions.filter(c=>expenseGroupFor(c.name)===g.name).sort((a,b)=>t(a.name).localeCompare(t(b.name)))})).filter(g=>g.items.length);
 const expenseCategoryName=(e:Entry)=>e.expenseCategoryName||expenseOptions.find(c=>c.id===e.expenseCategoryId)?.name||"Uncategorized";
 const bankBalance=(bank:Store["banks"][number])=>bank.balance;
 const bankTotal=store.banks.reduce((sum,bank)=>sum+bank.balance,0);
 const selectedBank=store.banks.find(b=>b.bankId===bankSelectedId)??store.banks[0];
 const bankPerPage=bankPageSize==="auto"?bankAutoRows:Number(bankPageSize);
 const bankPageCount=Math.max(1,Math.ceil(store.banks.length/bankPerPage));
 const bankPage=Math.floor(Math.max(0,store.banks.findIndex(b=>b.bankId===selectedBank?.bankId))/bankPerPage);
 const bankRows=store.banks.slice(bankPage*bankPerPage,(bankPage+1)*bankPerPage);
 const selectBankPage=(next:number)=>setBankSelectedId(store.banks[next*bankPerPage]?.bankId??"");
 const selectBank=(bankId:string)=>{if(!bankEdit&&!bankBusy){setBankSelectedId(bankId);setBankError("");}};
 const startBankAdd=()=>{setBankEdit({bankId:"",bank:"",holder:"",name:"",number:"",branch:"",kind:"Current",active:true});setBankError("");};
 const startBankEdit=()=>{if(selectedBank){setBankSelectedId(selectedBank.bankId);setBankEdit({...selectedBank});setBankError("");}};
 const cancelBankEdit=()=>{setBankEdit(null);setBankError("");};
 const displayBankNumber=(bank:BankForm)=>section==="Bank Accounts"&&bankNumbers?.token===token&&bankNumbers.revision===revision&&bankNumbers.values.has(bank.bankId)
   ? bankNumbers.values.get(bank.bankId)! : bank.number?"•••• "+bank.number.slice(-4):"—";
 useEffect(()=>{
   setBankNumbers(null);
   if(section!=="Bank Accounts")return;
   let active=true;
   void retailRequest<{id:string;accountNumber:string}[]>("/bank-accounts/numbers",token)
     .then(rows=>{if(active)setBankNumbers({token,revision,values:new Map(rows.map(row=>[row.id,row.accountNumber]))});})
     .catch(()=>{/* Unauthorized or unavailable: retain the masked account number. */});
   return ()=>{active=false;};
 },[token,revision,section]);
 useEffect(()=>{
   if(!snapshot||!previousBankIds.current)return;
   const created=snapshot.banks.find(bank=>!previousBankIds.current!.has(bank.bankId));
   if(created)setBankSelectedId(created.bankId);
   previousBankIds.current=null;
 },[snapshot]);
 useEffect(()=>{
   if(!snapshot||section!=="Bank Accounts"||bankPageSize!=="auto")return;
   const wrap=bankTableRef.current;
   if(!wrap)return;
   const measure=()=>{
     const header=wrap.querySelector("thead"),rows=Array.from(wrap.querySelectorAll<HTMLTableRowElement>("tbody tr[data-bank-row]"));
     if(!header||!rows.length||!wrap.clientHeight)return;
     const rowHeight=Math.max(...rows.map(row=>row.getBoundingClientRect().height));
     if(rowHeight<=0)return;
     const style=getComputedStyle(wrap);
     const innerHeight=Math.min(wrap.clientHeight+0.5,wrap.getBoundingClientRect().height-parseFloat(style.borderTopWidth)-parseFloat(style.borderBottomWidth));
     const count=Math.max(1,Math.min(100,Math.floor((innerHeight-header.getBoundingClientRect().height+0.01)/rowHeight)));
     setBankAutoRows(previous=>previous===count?previous:count);
   };
   measure();
   const observer=typeof ResizeObserver==="undefined"?undefined:new ResizeObserver(measure);
   observer?.observe(wrap);
   wrap.querySelectorAll("thead,tbody tr[data-bank-row]").forEach(row=>observer?.observe(row));
   window.addEventListener("resize",measure);
   return ()=>{observer?.disconnect();window.removeEventListener("resize",measure)};
 },[snapshot,section,bankPageSize,bankPage,bankRows.length,language]);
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
 const ledgerRegister=(e:Entry)=>e.source===drawer?store.registers.find(reg=>reg.id===store.sessions.find(session=>session.id===e.session)?.registerId):undefined;
 const ledgerAccountName=(e:Entry)=>ledgerRegister(e)?.name??sourceName(e.source);
 const ledgerFilterName=(id:string)=>store.registers.find(reg=>reg.accountId===id)?.name??sourceName(id);
 const ledgerAccountMatches=(e:Entry,id:string)=>id==="All"||e.source===id||ledgerRegister(e)?.accountId===id;
 const drawingOptions=store.owners.flatMap(owner=>[
   {id:owner.id,ownerId:owner.id,name:owner.name,familyMemberId:undefined},
   ...owner.familyMember_ownerId_list.map(member=>({id:member.id,ownerId:owner.id,name:member.name,familyMemberId:member.id})),
 ]);
 const [historyDate,setHistoryDate]=useState<DateFilterValue>(()=>({period:"today",...dateBounds("today"),from:"",to:""}));
 const [accountFilter,setAccountFilter]=useState("All"),[page,setPage]=useState(0),[detail,setDetail]=useState<string|null>(null);
 const [pageSize,setPageSize]=useState("auto"),[autoRows,setAutoRows]=useState(8);
 const tableRef=useRef<HTMLDivElement>(null);
 const rowMeasure=useRef({key:"",height:0});
 const events:Entry[]=store.sessions.flatMap(x=>[{id:x.id+"-open",session:x.id,date:x.opened,type:"Opening",description:"Open Register",source:"Cash Register",cents:x.opening},...(x.closed?[{id:x.id+"-close",session:x.id,date:x.closed,type:"Closing",description:"Close Register",source:"Cash Register",cents:x.retained??0}]:[])]);
 const ordered=[...store.entries,...events].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const groups:Entry[][]=[];const transferGroups=new Map<string,Entry[]>();
 for(const e of ordered){const legacy=e.type==="Fund Transfer"?e.description.match(/^([a-f0-9]{8}) · /i)?.[1]:undefined;const k=e.transferId??legacy;if(k){const g=transferGroups.get(k);if(g){g.push(e);continue;}const g2=[e];transferGroups.set(k,g2);groups.push(g2);}else groups.push([e]);}
 const prefixes:Record<string,string>={"Opening":"OPN","Closing":"CLS","Cash In":"CSH","Expense":"EXP","Cash Withdrawal":"WDL","Fund Transfer":"TRF","Cash Count":"CNT","Cash Adjustment":"ADJ","Closing Transfer":"TRF","Bank Deposit":"DEP"};
 const counters:Record<string,number>={};
 const ledger=groups.map(g=>{const e=g.find(x=>x.cents<0)??g[0];const prefix=prefixes[e.type]??"TXN";counters[prefix]=(counters[prefix]??0)+1;const ref=e.reference??prefix+"-"+String(counters[prefix]).padStart(5,"0");const paired=g.length===2&&g[0].cents+g[1].cents===0;const acc=paired?ledgerAccountName(e)+" → "+ledgerAccountName(g.find(x=>x!==e)!):ledgerAccountName(e);const neutral=["Opening","Closing","Cash Count"].includes(e.type);const expected=e.expected;return {e,g,ref,acc,paired,neutral,expected};}).reverse();
 const rows=ledger.filter(r=>{
   const expenseMatches=section!=="Expenses"||(r.e.type==="Expense"&&(expenseFilter==="All"||r.e.expenseCategoryId===expenseFilter||(expenseFilter.startsWith("group:")&&!!r.e.expenseCategoryId&&expenseGroupFor(expenseCategoryName(r.e))===expenseFilter.slice(6))||(expenseFilter==="uncategorized"&&!r.e.expenseCategoryId)));
   return matchesDateTime(r.e.date,historyDate)&&(section==="Expenses"?expenseMatches:filter==="All"||r.e.type===filter)&&r.g.some(e=>ledgerAccountMatches(e,accountFilter))&&[r.ref,r.e.id,r.e.description,t(r.e.description),r.e.type,t(r.e.type),r.e.type==="Expense"?expenseCategoryName(r.e):"",r.e.type==="Expense"?t(expenseCategoryName(r.e)):"",r.acc].join(" ").toLowerCase().includes(search.trim().toLowerCase());
 });
 const movements=rows.flatMap(r=>r.neutral?[]:r.g.filter(e=>ledgerAccountMatches(e,accountFilter))).filter(e=>accountFilter!=="All"||!["Fund Transfer","Closing Transfer"].includes(e.type));
 const inflow=movements.reduce((n,e)=>n+Math.max(0,e.cents),0),outflow=movements.reduce((n,e)=>n+Math.max(0,-e.cents),0);
 const perPage=pageSize==="auto"?autoRows:Number(pageSize);
 const pageCount=Math.max(1,Math.ceil(rows.length/perPage)),currentPage=Math.min(page,pageCount-1),visible=rows.slice(currentPage*perPage,(currentPage+1)*perPage);
 useEffect(()=>{if(page!==currentPage)setPage(currentPage)},[page,currentPage]);
 useEffect(()=>{rowMeasure.current={key:"",height:0}},[snapshot,section,pageSize,search,filter,expenseFilter,accountFilter,historyDate,language]);
 useEffect(()=>{
   if(!snapshot||pageSize!=="auto"||(section!=="Expenses"&&section!=="Transactions"))return;
   const wrap=tableRef.current;
   if(!wrap)return;
   const measure=()=>{
     if(!wrap.clientWidth||!wrap.clientHeight)return;
     const header=wrap.querySelector("thead");
     const dataRows=Array.from(wrap.querySelectorAll<HTMLTableRowElement>("tbody tr[tabindex]"));
     if(!dataRows.length||!header)return;
     const style=getComputedStyle(wrap);
     const rowStyle=getComputedStyle(dataRows[0].cells[0]);
     const key=[section,language,wrap.offsetWidth,rowStyle.fontSize,rowStyle.paddingTop,rowStyle.paddingBottom].join(":");
     const rowHeight=Math.max(...dataRows.map(row=>row.getBoundingClientRect().height));
     if(rowHeight<=0)return;
     // Wait for complete rows; keep the tallest measured row across pages at this width.
     const height=rowMeasure.current.key===key?Math.max(rowMeasure.current.height,rowHeight):rowHeight;
     rowMeasure.current={key,height};
     // clientHeight excludes borders and scrollbars. Use fractional content height where
     // possible to avoid losing a complete row to integer rounding or a duplicate border allowance.
     const innerHeight=Math.min(wrap.clientHeight+0.5,wrap.getBoundingClientRect().height-parseFloat(style.borderTopWidth)-parseFloat(style.borderBottomWidth));
     const available=innerHeight-header.getBoundingClientRect().height;
     const count=Math.max(1,Math.min(100,Math.floor((available+0.01)/height)));
     setAutoRows(previous=>previous===count?previous:count);
   };
   measure();
   const observer=typeof ResizeObserver==="undefined"?undefined:new ResizeObserver(measure);
   observer?.observe(wrap);
   wrap.querySelectorAll("thead, tbody tr[tabindex]").forEach(element=>observer?.observe(element));
   window.addEventListener("resize",measure);
   return ()=>{observer?.disconnect();window.removeEventListener("resize",measure)};
 },[snapshot,section,pageSize,currentPage,visible.length,search,filter,expenseFilter,accountFilter,historyDate,language]);
 const visiblePageCount=Math.min(5,pageCount),firstVisiblePage=Math.max(0,Math.min(currentPage-2,pageCount-visiblePageCount));
 const visiblePages=Array.from({length:visiblePageCount},(_,index)=>firstVisiblePage+index);
 const paginationLabel=language==="SI"?`පිටුව ${currentPage+1} / ${pageCount}`:`Page ${currentPage+1} of ${pageCount}`;
 const selectedDetail=ledger.find(r=>r.e.id===detail);
 const amountText=(r:typeof ledger[number])=>r.neutral||r.paired?money(Math.abs(r.e.cents)):(r.e.cents<0?"− ":"+ ")+money(Math.abs(r.e.cents));
 const exportRows=()=>{const cell=(v:string)=>'"'+(/^[=+@-]/.test(v)?"'":"")+v.replace(/"/g,'""')+'"';const csv=[["Reference","Date","Description",section==="Expenses"?"Expense Category":"Type","Account","Amount"],...rows.map(r=>[r.ref,new Date(r.e.date).toLocaleString("en-GB"),r.e.description,section==="Expenses"?expenseCategoryName(r.e):r.e.type,r.acc,String((r.paired?Math.abs(r.e.cents):r.e.cents)/100)])].map(row=>row.map(cell).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=section==="Expenses"?"expenses.csv":"cash-transactions.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 
 const begin=(next:Action)=>{
   if(pending.current)return;
   setAction(next);setCashOut(false);setDirectCount(next==="Open Register");
   setDenominations({});
   setExpenseGroup(store.categories[0]?expenseGroupFor(store.categories[0].name):"");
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
     if(bankEdit.bankId){await retailRequest(`/bank-accounts/${bankEdit.bankId}`,token,details,undefined,"PATCH");setBankSelectedId(bankEdit.bankId);}
     else {await retailRequest("/bank-accounts",token,{...details,accountNumber:bankEdit.number.trim()});previousBankIds.current=new Set(store.banks.map(bank=>bank.bankId));}
     setBankEdit(null);
     refresh(value=>value+1);
   }catch(failure){setBankError(requestMessage(failure));}
   finally{setBankBusy(false);}
 };
 const drawerBalance=session?balance:(last?.retained??0);
 const overviewFunds=[{id:"drawer",name:t("Cash Register"),balance:drawerBalance,color:"#168348"},{id:"reserve",name:t("Business Cash"),balance:businessBalance,color:"#e69b19"},...store.banks.map(b=>({id:b.id,name:(b.name.toLowerCase().includes(b.bank.toLowerCase())?b.name:b.bank+" · "+b.name)+" · •••• "+b.number.slice(-4),balance:bankBalance(b),color:"#1769d1"}))];
 const totalFunds=overviewFunds.reduce((n,f)=>n+f.balance,0);
 const [flowDate,setFlowDate]=useState<DateFilterValue>(()=>({period:"today",...dateBounds("today"),from:"",to:""}));
 const flowEntries=store.entries.filter(e=>{return matchesDateTime(e.date,flowDate)&&!["Cash Count","Fund Transfer","Closing Transfer","Bank Deposit","Cash Adjustment"].includes(e.type);});
 const breakdown=(positive:boolean)=>{const m=new Map<string,number>();for(const e of flowEntries){if(positive?e.cents<=0:e.cents>=0)continue;const n=e.type==="Expense"?"Total Expenses":e.type==="Cash Withdrawal"?"Family Withdrawals":e.type;m.set(n,(m.get(n)??0)+Math.abs(e.cents));}return Array.from(m,([n,v])=>({n,v}));};
 const flowCredits=breakdown(true),flowDebits=breakdown(false),flowIn=flowCredits.reduce((n,x)=>n+x.v,0),flowOut=flowDebits.reduce((n,x)=>n+x.v,0);
 const count=action==="Cash Count"||action==="Close Register";
 const selectedFunds=funds.find(f=>f.id===source);
 const entered=parse(amount);
 const denominationValues=[5000,2000,1000,500,100,50,20,10,5,2,1];
 const icons:Record<Action, typeof Add>={"Open Register":LockOpen,"Close Register":LockOutlined,"Cash In":ArrowDownward,"Cash Withdrawal":ArrowUpward,"New Expense":ReceiptLongOutlined,"Cash Count":CalculateOutlined,"Fund Transfer":AccountBalanceOutlined,"Session Summary":HistoryOutlined};
 const ActionIcon=action?icons[action]:AccountBalanceWalletOutlined;
 const counting=count||action==="Open Register";
 const transferring=action==="Fund Transfer"||action==="Cash In";
 const targetId=action==="Cash In"?register?.accountId:destination;
 const targetFunds=targetId===register?.accountId?{id:register?.accountId,name:register?.name??"",balance}:businessFunds.find(f=>f.id===targetId);
 const latestCount=entries.filter(e=>e.type==="Cash Count").sort((a,b)=>b.date.localeCompare(a.date))[0];
 const sessionMovements=entries.filter(e=>e.type!=="Cash Count"&&e.source===drawer);
 const operationTitle=cashOut?"Cash Out":action==="Cash Withdrawal"?"Owner Withdrawal":action??"";
 const canConfirm=!busy&&Number.isFinite(entered)&&(counting||entered>0)&&(!["New Expense","Cash Withdrawal","Cash In","Fund Transfer"].includes(action??"")||!!selectedFunds&&entered<=selectedFunds.balance)&&(!transferring||!!targetFunds&&source!==targetId)&&(action!=="New Expense"||!!category)&&(action!=="Cash Withdrawal"||!!category&&!!notes.trim())&&(action!=="Close Register"||entered===balance||!!notes.trim());
 const formattedAmountInput=transferring||(counting&&directCount)||action==="Cash Withdrawal";
 const amountField=<label className={`cash-permanent-field${transferring?" cash-transfer-amount":counting&&directCount?" cash-direct-amount":action==="Cash Withdrawal"?" cash-withdrawal-amount":action==="New Expense"?" cash-expense-amount":""}`}><span>{t(action==="Open Register"?"Opening Cash":counting?"Actual Cash":"Amount")} (Rs.) *</span><input autoFocus={action!=="New Expense"&&(!counting||directCount)} inputMode="decimal" value={formattedAmountInput?formatCashAmountInput(amount):amount} placeholder="0.00" onChange={e=>{
   if(!formattedAmountInput){setAmount(e.target.value);return;}
   const input=e.currentTarget;
   const raw=input.value.replace(/,/g,"");
   const offset=input.value.slice(0,input.selectionStart??input.value.length).replace(/,/g,"").length;
   setAmount(raw);
   const formatted=formatCashAmountInput(raw);
   window.requestAnimationFrame(()=>{
     if(document.activeElement!==input||input.value!==formatted)return;
     let caret=0,chars=0;
     while(caret<formatted.length&&chars<offset){if(formatted[caret]!==",")chars++;caret++;}
     input.setSelectionRange(caret,caret);
   });
 }}/></label>;
 const noteField=<label className="cash-permanent-field"><span>{t(action==="Cash Withdrawal"||action==="Close Register"&&entered!==balance?"Reason":"Notes")}{action==="Cash Withdrawal"||action==="Close Register"&&entered!==balance?" *":""}</span><textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)}/></label>;
 const balanceRow=(label:string,n:number,negative=false)=><div className={"cash-balance-preview "+(negative?"negative":"")}><span>{t(label)}</span><strong><FinancialAmount value={String(money(n))}/></strong></div>;
 const sourceField=<div className="cash-dropdown-field"><span>{t("Source")} *</span><PosDropdown disabled={cashOut} value={source} onChange={e=>{setSource(e.target.value);if(e.target.value===destination)setDestination("")}}>{funds.map(f=><option key={f.id} value={f.id}>{t(f.name)}</option>)}</PosDropdown>{balanceRow("Available balance",selectedFunds?.balance??0)}</div>;
 const expenseFields=<><div className="cash-dropdown-field"><span>{t("Expense group")} *</span><PosDropdown value={expenseGroup} onChange={e=>{const v=e.target.value;setExpenseGroup(v);setCategory(store.categories.find(c=>expenseGroupFor(c.name)===v)?.id??"")}}>{availableGroups.map(g=><option key={g} value={g}>{t(g)}</option>)}</PosDropdown></div><div className="cash-dropdown-field"><span>{t("Expense Category")} *</span><PosDropdown value={category} onChange={e=>setCategory(e.target.value)}>{categoryChoices.map(c=><option key={c.id} value={c.id}>{t(c.name)}</option>)}</PosDropdown></div></>;
 const amountKnown=Number.isFinite(entered);
 const projected=amountKnown?entered:0;
 const remaining=selectedFunds?<div className={"cash-approved-total "+(projected>selectedFunds.balance?"negative":"")}><span>{t(projected>selectedFunds.balance?"Insufficient cash":"Remaining balance")}</span><strong><FinancialAmount value={String(money(selectedFunds.balance-projected))}/></strong></div>:null;
 const accountSummary=(label:string,n:number)=><div className="cash-approved-plain"><span>{t(label)}</span><strong><FinancialAmount value={String(money(n))}/></strong></div>;
 const lockedAccount=(name:string)=><div className="cash-locked-account"><strong>{t(name)}</strong><LockedAccountIcon fontSize="small"/></div>;
 const countDifference=entered-balance;
 const countStatus=countDifference===0?"Cash balanced":countDifference<0?"Cash shortage":"Cash surplus";
 const countContext=action!=="Open Register"&&<>{accountSummary("Opening Cash",view?.opening??0)}<div className="cash-expected-amount"><span>{t("Expected Cash")}</span><strong><FinancialAmount value={String(money(balance))}/></strong></div></>;
 const countReconciliation=count&&amountKnown&&<div className={"cash-reconcile "+(countDifference===0?"balanced":countDifference<0?"shortage":"surplus")}><span>{countDifference===0?<CheckCircleOutlined/>:<ErrorOutlined/>}{t(countStatus)}</span><strong><FinancialAmount value={String(money(Math.abs(countDifference)))}/></strong></div>;
 const sessionGroups=[
   {label:"Cash Inflows",tone:"in",totalLabel:"Total Inflow",categories:[["Sale","Cash sales"],["Customer Payment","Customer payments"],["Fund Transfer","Cash transferred in"]]},
   {label:"Cash Outflows",tone:"out",totalLabel:"Total Outflow",categories:[["Supplier Payment","Supplier payments"],["Expense","Expenses"],["Cash Withdrawal","Owner withdrawals"],["Fund Transfer","Cash transferred out"]]},
 ].map(group=>{
   const movements=sessionMovements.filter(e=>group.tone==="in"?e.cents>0:e.cents<0);
   const fixedLines=group.categories.map(([type,label])=>({label,value:movements.filter(e=>e.type===type).reduce((n,e)=>n+e.cents,0)}));
   const additionalTypes=Array.from(new Set(movements.filter(e=>!group.categories.some(([type])=>type===e.type)).map(e=>e.type)));
   const additionalLines=additionalTypes.map(type=>({label:type,value:movements.filter(e=>e.type===type).reduce((n,e)=>n+e.cents,0)}));
   return {...group,lines:[...fixedLines,...additionalLines],total:Math.abs(movements.reduce((n,e)=>n+e.cents,0))};
 });
 return <Box className="cash-page cash-workspace">
<header className="cash-header cash-workspace-nav"><nav aria-label={t("Cash & Expenses")}>{(["Overview","Expenses","Transactions","Bank Accounts"] as const).map(v=>{const TabIcon=v==="Overview"?AccountBalanceWalletOutlined:v==="Expenses"?ReceiptLongOutlined:v==="Transactions"?HistoryOutlined:AccountBalanceOutlined;return <button key={v} type="button" className={"cash-button "+(section===v?"selected":"")} aria-pressed={section===v} disabled={bankBusy} onClick={()=>{setSection(v);setFilter(v==="Expenses"?"Expense":"All");setExpenseFilter("All");setSearch("");setAccountFilter("All");setPage(0);setBankEdit(null);setBankError("");}}><TabIcon aria-hidden="true"/>{t(v==="Transactions"?"Money Transactions":v)}</button>})}</nav>{snapshot&&section==="Transactions"&&<div className="cash-header-actions cash-transaction-totals">{[{n:"Total Inflow",v:inflow,c:"green"},{n:"Total Outflow",v:outflow,c:"red"},{n:"Net Movement",v:inflow-outflow,c:"blue"}].map(x=><div key={x.n} className={"cash-expense-total cash-transaction-total "+x.c}><span>{t(x.n)}</span><strong><FinancialAmount value={x.v<0?"− "+money(Math.abs(x.v)):money(x.v)}/></strong></div>)}</div>}{snapshot&&section==="Bank Accounts"&&<div className="cash-header-actions cash-bank-header-actions"><div className="cash-expense-total cash-bank-total"><span>{t("Total Bank Balance")}</span><strong><FinancialAmount value={money(bankTotal)}/></strong></div><button className="cash-button cash-primary" disabled={bankBusy||!!bankEdit} onClick={startBankAdd}><Add/>{t("Add Account")}</button></div>}{section!=="Transactions"&&section!=="Bank Accounts"&&<div className="cash-header-actions">{snapshot&&section==="Expenses"&&<div className="cash-expense-total"><span>{t("Total Expenses")}</span><strong><FinancialAmount value={money(outflow)}/></strong></div>}{snapshot&&!session&&register&&<button className="cash-button cash-primary" disabled={busy} onClick={()=>begin("Open Register")}><LockOpen/>{t("Open Register")}</button>}<button className={"cash-button "+(!snapshot||session||!register?"cash-primary":"")} disabled={!snapshot||busy||(!session&&!businessFunds.length)} onClick={()=>begin("New Expense")}><Add/>{t("New Expense")}</button></div>}</header>
{dayEndOpen&&<DayEndDialog token={token} language={language} onClose={()=>setDayEndOpen(false)}/>}
{loadError&&<Alert severity="error" action={<button className="cash-button" onClick={()=>refresh(v=>v+1)}>{t("Refresh")}</button>}>{loadError}</Alert>}
{!snapshot&&!loadError&&<Typography role="status">{t("Loading cash and expenses...")}</Typography>}
{snapshot&&section==="Overview"&&<div className="cash-overview-layout">
<Paper className="cash-panel cash-register-workspace" elevation={0}><div className="cash-overview-scroll">
<div className="cash-row"><h2 className="cash-panel-title"><AccountBalanceWalletOutlined/>{t("Cash Register")}</h2><span className={"cash-status "+(!register?"unassigned":session?"open":"closed")}>{session?<CheckCircle/>:register?<LockOutlined/>:<ErrorOutlined/>}{t(!register?"Not Assigned":session?"Register Open":"Register Closed")}</span></div>
{store.registers.length>1&&<PosDropdown aria-label={t("Cash Register")} value={register?.id??""} onChange={event=>setRegisterId(event.target.value)}>{store.registers.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</PosDropdown>}
{register&&<div className="cash-register-context cash-register-identity"><strong>{register.name}</strong>{session&&<span>{new Date(session.opened).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</span>}</div>}
{session?<div className="cash-workspace-lines">{[{n:"Opening Cash",v:session.opening,c:""},{n:"Total Inflow",v:entries.filter(e=>e.source===drawer&&e.type!=="Cash Count"&&e.cents>0).reduce((n,e)=>n+e.cents,0),c:"in"},{n:"Total Outflow",v:entries.filter(e=>e.source===drawer&&e.type!=="Cash Count"&&e.cents<0).reduce((n,e)=>n-e.cents,0),c:"out"}].map(x=><div key={x.n}><span>{t(x.n)}</span><strong className={x.c}><FinancialAmount value={String(money(x.v))}/></strong></div>)}</div>:<p className="cash-register-context">{t(register?"Open a register to begin cash operations.":"This terminal has no active cash register.")}</p>}
<div className="cash-workspace-highlight"><small>{t(session?"Expected Cash":register?"Retained Cash":"Available Cash")}</small><FitCashAmount value={register?money(drawerBalance):"—"}/></div>
<div className="cash-workspace-ops">{(["Cash In","Cash Withdrawal","Cash Count","Session Summary"] as Action[]).map(a=>{const Icon=icons[a];return <button key={a} className={`cash-quick cash-quick--${a==="Cash In"?"in":a==="Cash Withdrawal"?"out":a==="Cash Count"?"count":"history"}`} disabled={busy||(!session&&a!=="Session Summary")||(a==="Session Summary"&&!view)||(a==="Cash Withdrawal"&&!businessFunds.length)} onClick={()=>{if(a==="Cash Withdrawal"){begin("Fund Transfer");setCashOut(true);if(register)setSource(register.accountId);}else begin(a);}}><Icon/><span>{t(a==="Cash Withdrawal"?"Cash Out":a)}</span></button>})}</div>
</div><button className={"cash-button cash-pinned-action "+(session?"":"cash-primary")} disabled={!register||busy} onClick={()=>begin(session?"Close Register":"Open Register")}>{session?<LockOutlined/>:<LockOpen/>}{t(session?"Close Register":"Open Register")}</button>
</Paper>
<Paper className="cash-panel cash-business-workspace" elevation={0}><div className="cash-overview-scroll"><h2 className="cash-panel-title"><AccountBalanceOutlined/>{t("Available Funds")}</h2><div className="cash-workspace-lines">{overviewFunds.map(f=><div key={f.id}><span>{f.name}</span><strong><FinancialAmount value={String(money(f.balance))}/></strong></div>)}</div><div className="cash-workspace-highlight"><small>{t("Total Available Funds")}</small><FitCashAmount value={money(totalFunds)}/></div>
<div className="cash-workspace-ops"><button className="cash-quick cash-quick--count" disabled={busy} onClick={()=>begin("Fund Transfer")}><AccountBalanceOutlined/>{t("Fund Transfer")}</button><button className="cash-quick cash-quick--out" disabled={busy||!drawingOptions.length} onClick={()=>begin("Cash Withdrawal")}><ArrowUpward/>{t("Owner Withdrawal")}</button></div>
<div className="cash-workspace-activity"><div className="cash-row"><h2 className="cash-panel-title"><PaymentsOutlined/>{t("Cash Flow")}</h2><PosDateTimeFilter language={language} value={flowDate} onChange={v=>{setFlowDate(v);setPage(0)}}/></div><div className="cash-workspace-lines"><div><span>{t("Total Inflow")}</span><strong className="in"><FinancialAmount value={String(money(flowIn))}/></strong></div>{flowDebits.map(x=><div key={x.n}><span>{t(x.n)}</span><strong className="out"><FinancialAmount value={String(money(x.v))}/></strong></div>)}{!flowDebits.length&&<div><span>{t("Total Outflow")}</span><strong className="out"><FinancialAmount value={String(money(flowOut))}/></strong></div>}</div><div className={"cash-workspace-highlight cash-net "+(flowIn-flowOut<0?"negative":"")}><span>{t("Net Movement")}</span><FitCashAmount value={money(flowIn-flowOut)}/></div></div></div><button className="cash-button cash-pinned-action" onClick={()=>setDayEndOpen(true)}><ReceiptLongOutlined/>{t("Day-End Summary")}</button></Paper></div>}
{snapshot&&(section==="Expenses"||section==="Transactions")&&<><Paper className={"cash-panel cash-history cash-inline-history "+(section==="Expenses"?"cash-expense-history":"cash-transaction-history")} elevation={0}><div className="cash-row cash-filters"><label className="cash-search"><Search/><input aria-label={t(section==="Expenses"?"Search expenses":"Search money transactions")} placeholder={t(section==="Expenses"?"Search expenses":"Search money transactions")} value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label><div className="cash-ledger-filter cash-ledger-type-filter">{section==="Expenses"?<ReceiptLongOutlined className="cash-ledger-filter-icon" aria-hidden="true"/>:<HistoryOutlined className="cash-ledger-filter-icon" aria-hidden="true"/>}{section==="Expenses"?<PosDropdown className="cash-expense-selector" dashboardMenu menuMinWidth={260} aria-label={t("Expense Category")} value={expenseFilter} onChange={e=>{setExpenseFilter(e.target.value);setPage(0);}}><option value="All">{t("All categories")}</option>{expenseFilterGroups.flatMap(group=>[<option key={"group:"+group.name} value={"group:"+group.name}><strong>{t(group.name)}</strong></option>,...group.items.map(c=><option key={c.id} value={c.id}>{t(c.name)}</option>)])}{store.entries.some(e=>e.type==="Expense"&&!e.expenseCategoryId)&&<option value="uncategorized">{t("Uncategorized")}</option>}</PosDropdown>:<PosDropdown dashboardMenu aria-label={t("Type")} value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>{["All",...Array.from(new Set(ledger.map(row=>row.e.type))).sort((a,b)=>t(a).localeCompare(t(b)))].map(p=><option key={p} value={p}>{t(p==="All"?"All Transactions":p)}</option>)}</PosDropdown>}</div><div className="cash-ledger-filter cash-ledger-account-filter"><AccountBalanceOutlined className="cash-ledger-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu aria-label={t("Account")} value={accountFilter} onChange={e=>{setAccountFilter(e.target.value);setPage(0);}}>{Array.from(new Set(["All",drawer,...store.registers.map(reg=>reg.accountId),...store.accounts.map(account=>account.id)])).map(p=><option key={p} value={p}>{p==="All"?t("All Accounts"):ledgerFilterName(p)}</option>)}</PosDropdown></div><PosDateTimeFilter language={language} value={historyDate} onChange={v=>{setHistoryDate(v);setPage(0)}}/><button className="cash-button cash-expense-export cash-ledger-export" onClick={exportRows}><FileDownloadOutlined aria-hidden="true"/>{t("Export")}</button></div><div className="cash-table cash-ledger-table" ref={tableRef}><table data-pos-columns="" data-pos-numeric="6" aria-label={t(section==="Expenses"?"Expenses":"Money Transactions")}><thead><tr>{["Reference","Date","Description","Account",section==="Expenses"?"Expense Category":"Type","Amount"].map(n=><th key={n}>{t(n)}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.e.id} tabIndex={0} className={detail===r.e.id?"selected":""} onClick={()=>setDetail(r.e.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setDetail(r.e.id);}}}><td><strong>{r.ref}</strong></td><td>{new Date(r.e.date).toLocaleDateString("en-GB")}<small className="cash-time">{new Date(r.e.date).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</small></td><td>{t(r.e.description)||"—"}{r.e.type==="Cash Count"&&r.expected!==undefined&&<small className="cash-time">{t("Difference")}: {money(r.e.cents-r.expected)}</small>}</td><td>{r.acc}</td><td>{section==="Expenses"?<div className="cash-expense-category"><strong>{t(expenseCategoryName(r.e))}</strong>{r.e.expenseCategoryId&&<small>{t(expenseGroupFor(expenseCategoryName(r.e)))}</small>}</div>:<span className={"cash-type "+(r.neutral||r.paired?"neutral":r.e.cents<0?"out":"in")}>{t(r.e.type)}</span>}</td><td className={r.neutral||r.paired?"neutral":r.e.cents<0?"out":"in"}><strong><FinancialAmount value={section==="Expenses"?money(Math.abs(r.e.cents)):String(amountText(r))}/></strong></td></tr>)}{!rows.length&&<tr><td colSpan={6} className={section==="Expenses"?"cash-expense-empty":""}>{section==="Expenses"?<div><ReceiptLongOutlined/><strong>{t("No expenses found")}</strong></div>:t("No records")}</td></tr>}</tbody></table></div><div className="cash-pagination"><span>{t("Records")}: {rows.length?currentPage*perPage+1:0}–{Math.min((currentPage+1)*perPage,rows.length)} / {rows.length}</span><div className="cash-pagination-controls"><button className="cash-button" aria-label={t("Previous")} title={t("Previous")} disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}><ChevronLeft/></button><span className="cash-page-dots" role="img" aria-label={paginationLabel} title={paginationLabel}>{firstVisiblePage>0&&<span className="cash-page-dot-more" aria-hidden="true">…</span>}{visiblePages.map(value=><span key={value} className={"cash-page-dot"+(value===currentPage?" active":"")} aria-hidden="true"/>)}{firstVisiblePage+visiblePageCount<pageCount&&<span className="cash-page-dot-more" aria-hidden="true">…</span>}</span><button className="cash-button" aria-label={t("Next")} title={t("Next")} disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)}><ChevronRight/></button></div><label className="cash-page-size">{language==="SI"?"පිටුවකට පේළි:":"Rows per page:"} <PosDropdown aria-label={language==="SI"?"පිටුවකට පේළි":"Rows per page"} value={pageSize} onChange={e=>{setPageSize(e.target.value);setPage(0)}}><option value="auto">{language==="SI"?"ස්වයංක්‍රීය":"Auto"}</option>{[5,10,20,50].map(n=><option key={n} value={String(n)}>{n}</option>)}</PosDropdown></label></div></Paper></>}
{snapshot&&section==="Bank Accounts"&&<Paper className="cash-panel cash-bank-workspace" elevation={0}>
 <div className="cash-bank-grid">
  <section className="cash-bank-list">
   <div className="cash-table cash-bank-table" ref={bankTableRef}>
    <table data-pos-columns="" data-pos-numeric="6" aria-label={t("Bank Accounts")}>
     <thead><tr>{["Bank Name","Account Name","Account Number","Branch","Account Type","Bank Balance","Status"].map(n=><th key={n}>{t(n)}</th>)}</tr></thead>
     <tbody>{bankRows.map(b=><tr key={b.bankId} data-bank-row="" tabIndex={bankEdit||bankBusy?-1:0} className={selectedBank?.bankId===b.bankId&&(!bankEdit||!!bankEdit.bankId)?"selected":""} aria-selected={selectedBank?.bankId===b.bankId&&(!bankEdit||!!bankEdit.bankId)} onClick={()=>selectBank(b.bankId)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();selectBank(b.bankId);}}}>
      <td>{b.bank}</td><td><strong>{b.name}</strong></td><td>{displayBankNumber(b)}</td><td>{b.branch||"—"}</td><td>{b.kind?t(b.kind):"—"}</td><td><strong className="cash-bank-balance"><FinancialAmount value={money(bankBalance(b))}/></strong></td><td><span className={"cash-status "+(b.active?"open":"unassigned")}>{b.active?<CheckCircleOutlined/>:<ErrorOutlined/>}{t(b.active?"Active":"Inactive")}</span></td>
     </tr>)}{!store.banks.length&&<tr><td colSpan={7} className="cash-bank-no-records">{t("No bank accounts")}</td></tr>}</tbody>
    </table>
   </div>
   <div className="cash-pagination cash-bank-pagination"><span>{t("Records")}: {store.banks.length?bankPage*bankPerPage+1:0}–{Math.min((bankPage+1)*bankPerPage,store.banks.length)} / {store.banks.length}</span><PosPageNavigation language={language} page={bankPage} pageCount={bankPageCount} disabled={!!bankEdit||bankBusy} onChange={selectBankPage}/><label className="cash-page-size">{language==="SI"?"පිටුවකට පේළි:":"Rows per page:"} <PosDropdown aria-label={language==="SI"?"පිටුවකට පේළි":"Rows per page"} value={bankPageSize} disabled={!!bankEdit||bankBusy} onChange={e=>setBankPageSize(e.target.value)}><option value="auto">{language==="SI"?"ස්වයංක්‍රීය":"Auto"}</option>{[5,10,20,50].map(n=><option key={n} value={String(n)}>{n}</option>)}</PosDropdown></label></div>
  </section>
  <section className="cash-bank-editor" aria-label={t("Bank Account Details")}>
   {bankEdit?<><div className="cash-bank-editor-heading"><AccountBalanceOutlined aria-hidden="true"/>{t(bankEdit.bankId?"Edit Bank Account":"Add Account")}</div>
    <div className="cash-bank-editor-body">
     {(["bank","name","holder","number","branch"] as const).map(k=>{const masked=k==="number"&&!!bankEdit.bankId;return <label className="cash-permanent-field" key={k}><span>{t(({bank:"Bank Name",name:"Account Name",holder:"Account Holder",number:"Account Number",branch:"Branch"})[k])}{k==="branch"||masked?"":" *"}</span><input value={masked?displayBankNumber(bankEdit):bankEdit[k]} readOnly={masked} disabled={bankBusy} onChange={e=>{if(!masked)setBankEdit({...bankEdit,[k]:e.target.value});}} inputMode={k==="number"&&!masked?"numeric":"text"}/></label>})}
     <div className="cash-dropdown-field"><span>{t("Account Type")}</span><PosDropdown aria-label={t("Account Type")} value={bankEdit.kind} disabled={bankBusy} onChange={e=>setBankEdit({...bankEdit,kind:e.target.value})}><option value="">—</option>{Array.from(new Set(["Current","Savings",...(bankEdit.kind?[bankEdit.kind]:[])])).map(k=><option key={k} value={k}>{t(k)}</option>)}</PosDropdown></div>
     <div className="cash-dropdown-field"><span>{t("Status")}</span><PosDropdown aria-label={t("Status")} value={bankEdit.active?"Active":"Inactive"} disabled={bankBusy} onChange={e=>setBankEdit({...bankEdit,active:e.target.value==="Active"})}><option value="Active">{t("Active")}</option><option value="Inactive">{t("Inactive")}</option></PosDropdown></div>
     {bankError&&<Alert severity="warning">{t(bankError)}</Alert>}
    </div><div className="cash-bank-editor-footer"><button className="cash-button" disabled={bankBusy} onClick={cancelBankEdit}>{t("Cancel")}</button><button className="cash-button cash-bank-save" disabled={bankBusy} onClick={()=>void saveBank()}>{t("Save Account")}</button></div>
   </>:selectedBank?<><div className="cash-bank-identity"><AccountBalanceOutlined aria-hidden="true"/><div><strong>{selectedBank.name}</strong><small>{displayBankNumber(selectedBank)}</small></div><span className={"cash-status "+(selectedBank.active?"open":"unassigned")}>{selectedBank.active?<CheckCircleOutlined/>:<ErrorOutlined/>}{t(selectedBank.active?"Active":"Inactive")}</span></div>
    <div className="cash-bank-editor-body"><div className="cash-workspace-highlight cash-bank-selected-balance"><small>{t("Account Balance")}</small><FitCashAmount value={money(bankBalance(selectedBank))}/></div>
     <div className="cash-bank-detail-lines">{[["Bank Name",selectedBank.bank],["Account Holder",selectedBank.holder],["Account Number",displayBankNumber(selectedBank)],["Branch",selectedBank.branch],["Account Type",t(selectedBank.kind)]].map(([label,value])=><div className="cash-detail-line" key={label}><span>{t(label)}</span><strong>{value||"—"}</strong></div>)}</div>
    </div><div className="cash-bank-editor-footer"><button className="cash-button cash-bank-save" onClick={startBankEdit} disabled={bankBusy}><EditOutlined aria-hidden="true"/>{t("Edit")}</button></div>
   </>:<div className="cash-bank-empty"><AccountBalanceOutlined aria-hidden="true"/><strong>{t("No bank accounts")}</strong></div>}
  </section>
 </div>
</Paper>}
 <Dialog open={action!==null} onClose={closeAction} fullWidth maxWidth={(counting&&!directCount)||transferring||action==="New Expense"||action==="Session Summary"?"md":"sm"} className={"cash-dialog cash-operation-dialog cash-approved-dialog "+(counting?"cash-count-dialog":transferring?"cash-transfer-dialog":action==="Session Summary"?"cash-session-dialog":action==="Cash Withdrawal"?"cash-withdrawal-dialog":action==="New Expense"?"cash-expense-dialog":"")}><DialogTitle className="cash-dialog-title"><ActionIcon/><span>{t(operationTitle)}</span><PosDialogCloseButton label={t("Close")} onClick={closeAction} disabled={busy||!!pending.current}/></DialogTitle><DialogContent className="cash-dialog-content" onKeyDown={e=>{if(e.key==="F10"&&canConfirm&&action!=="Session Summary"){e.preventDefault();void confirm()}}}>
{action==="Session Summary"?<div className="cash-approved-session"><div className="cash-session-identity"><div><strong>{register?.name??"—"}</strong>{view&&<small>{new Date(view.opened).toLocaleString("en-GB",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false})}</small>}</div><span className={"cash-status "+(session?"open":"closed")}>{session?<CheckCircleOutlined/>:<LockOutlined/>}{t(session?"Register Open":"Register Closed")}</span></div>{accountSummary("Opening Cash",view?.opening??0)}<div className="cash-session-groups">{sessionGroups.map(group=><section key={group.label} className={`cash-session-group ${group.tone}`}><h3>{group.tone==="in"?<ArrowDownward aria-hidden="true"/>:<ArrowUpward aria-hidden="true"/>}{t(group.label)}</h3><div className="cash-session-group-lines">{group.lines.map(x=><div className="cash-approved-plain" key={x.label}><span>{t(x.label)}</span><strong><FinancialAmount value={String(money(Math.abs(x.value)))}/></strong></div>)}</div><div className="cash-session-subtotal"><span>{t(group.totalLabel)}</span><strong><FinancialAmount value={String(money(group.total))}/></strong></div></section>)}</div><div className="cash-approved-total"><span>{t("Expected Cash")}</span><strong><FinancialAmount value={String(money(view?.expected??balance))}/></strong></div>{latestCount&&<>{accountSummary("Actual Cash",latestCount.cents)}{accountSummary("Difference",latestCount.cents-(latestCount.expected??balance))}</>}<div className="cash-session-last-count"><span>{t("Last cash count")}</span><strong>{latestCount?new Date(latestCount.date).toLocaleString("en-GB",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}):t("Not recorded")}</strong></div></div>:counting?<><div className="cash-count-mode cash-approved-mode"><button className="cash-button" aria-pressed={!directCount} onClick={()=>{setDirectCount(false);setAmount(Object.keys(denominations).length?String(denominationValues.reduce((n,v)=>n+v*Number(denominations[v]||0),0)):"")}}>{t("Notes / coins")}</button><button className="cash-button" aria-pressed={directCount} onClick={()=>setDirectCount(true)}>{t("Enter total")}</button></div>{directCount?<section className="cash-final-panel cash-count-direct-panel"><h3 className="cash-count-heading">{t("Cash details")}</h3><div className="cash-count-direct-body">{countContext}{amountField}{countReconciliation}{action==="Close Register"&&noteField}</div></section>:<div className="cash-final-grid cash-approved-count"><section className="cash-final-panel cash-count-denomination-panel"><div className="cash-count-line cash-count-head"><span>{t("Notes / coins")}</span><span>{t("Qty.")}</span><span>{t("Total")}</span></div>{denominationValues.map(v=><label className={"cash-count-line "+(Number(denominations[v])>0?"counted":"")} key={v}><span>{v.toLocaleString("en-LK")}</span><input aria-label={money(v*100)+" "+t("Qty.")} inputMode="numeric" placeholder="0" value={denominations[v]??""} onChange={e=>{if(!/^\d*$/.test(e.target.value))return;const next={...denominations,[v]:e.target.value};setDenominations(next);setAmount(String(denominationValues.reduce((n,d)=>n+d*Number(next[d]||0),0)))}}/><strong>{(v*Number(denominations[v]||0)).toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></label>)}<div className="cash-approved-plain"><span>{t("Notes / coins counted")}</span><strong>{Object.values(denominations).reduce((n,v)=>n+Number(v||0),0)}</strong></div><button className="cash-button" onClick={()=>{setDenominations({});setAmount("0")}}>{t("Confirm empty drawer")}</button></section><section className="cash-final-panel cash-count-result"><h3 className="cash-count-heading">{t("Cash details")}</h3>{countContext}<div className="cash-approved-total cash-count-total"><span>{t(action==="Open Register"?"Opening Cash":"Actual Cash")}</span><strong><FinancialAmount value={String(amountKnown?money(entered):"—")}/></strong></div>{countReconciliation}{action==="Close Register"&&noteField}</section></div>}</>:transferring?<><div className="cash-approved-transfer"><section className="cash-final-panel cash-transfer-card"><h3 className="transfer-from">{t("From account")}</h3>{cashOut?lockedAccount(register?.name??"—"):<PosDropdown aria-label={t("From account")} value={source} onChange={e=>{setSource(e.target.value);if(e.target.value===destination)setDestination("")}}>{funds.filter(f=>action!=="Cash In"||f.id!==register?.accountId).map(f=><option key={f.id} value={f.id}>{t(f.name)}</option>)}</PosDropdown>}{accountSummary("Current balance",selectedFunds?.balance??0)}<div className="cash-approved-plain out"><span>{t("Transfer out")}</span><strong>− {money(projected)}</strong></div>{remaining}</section><div className="cash-transfer-arrow"><ArrowForward/></div><section className="cash-final-panel cash-transfer-card"><h3 className="transfer-to">{t("To account")}</h3>{action==="Cash In"?lockedAccount(register?.name??"—"):<PosDropdown aria-label={t("To account")} value={destination} onChange={e=>setDestination(e.target.value)}><option value="">{t("Select account")}</option>{funds.filter(f=>f.id!==source).map(f=><option key={f.id} value={f.id}>{t(f.name)}</option>)}</PosDropdown>}{accountSummary("Current balance",targetFunds?.balance??0)}<div className="cash-approved-plain in"><span>{t("Transfer in")}</span><strong>+ {money(projected)}</strong></div><div className="cash-approved-total"><span>{t("Updated balance")}</span><strong><FinancialAmount value={String(targetFunds?money(targetFunds.balance+projected):"—")}/></strong></div></section></div>{amountField}</>:<div className="cash-final-grid cash-approved-form"><section className="cash-final-panel"><h3 className="cash-form-heading">{t(action==="New Expense"?"Expense details":"Owner Withdrawal")}</h3>{action==="New Expense"?expenseFields:<div className="cash-dropdown-field"><span>{t("Withdrawn By")} *</span><PosDropdown value={category} onChange={e=>setCategory(e.target.value)}>{drawingOptions.map(c=><option key={c.id} value={c.id}>{t(c.name)}</option>)}</PosDropdown></div>}{noteField}</section><section className="cash-final-panel"><h3 className="cash-form-heading">{t("Payment details")}</h3>{sourceField}{amountField}{remaining}</section></div>}{error&&<Alert severity="warning">{t(error)}</Alert>}</DialogContent><DialogActions className="cash-dialog-footer"><button className="cash-button" disabled={busy} onClick={closeAction}>{t(action==="Session Summary"?"Close":"Cancel")}</button>{action!=="Session Summary"&&<button className="cash-button cash-primary" disabled={!canConfirm} onClick={()=>void confirm()}>{(transferring||counting)&&<CheckCircleOutlined aria-hidden="true"/>}{t(action==="New Expense"?"Save Expense":action==="Cash Withdrawal"?"Confirm Withdrawal":transferring?"Confirm":action==="Cash Count"?"Save":operationTitle)} (F10)</button>}</DialogActions></Dialog><Dialog open={!!selectedDetail} onClose={()=>setDetail(null)} fullWidth maxWidth="sm" className="cash-dialog"><DialogTitle className="cash-dialog-title"><ReceiptLongOutlined/><span>{t("Transaction Details")}</span><PosDialogCloseButton label={t("Close")} onClick={()=>setDetail(null)}/></DialogTitle>{selectedDetail&&<DialogContent className="cash-dialog-content"><div className={"cash-detail-amount "+(selectedDetail.neutral||selectedDetail.paired?"neutral":selectedDetail.e.cents<0?"out":"in")}><small>{t(selectedDetail.e.type)}</small><h2><FinancialAmount value={String(amountText(selectedDetail))}/></h2></div>{[[t("Reference"),selectedDetail.ref],[t("Date"),new Date(selectedDetail.e.date).toLocaleString("en-GB")],[t("Account"),selectedDetail.acc],[t("Description"),t(selectedDetail.e.description)||"—"],...(selectedDetail.e.type==="Expense"?[[t("Expense Category"),t(expenseCategoryName(selectedDetail.e))]]:[]),...(selectedDetail.e.type==="Cash Count"?[[t("Expected Cash"),selectedDetail.expected===undefined?t("Not recorded"):money(selectedDetail.expected)],[t("Difference"),selectedDetail.expected===undefined?t("Not recorded"):money(selectedDetail.e.cents-selectedDetail.expected)]]:[])].map(([k,v])=><div className="cash-detail-line" key={k}><span>{k}</span><strong>{v}</strong></div>)}</DialogContent>}<DialogActions className="cash-dialog-footer"><button className="cash-button" onClick={()=>setDetail(null)}>{t("Close")}</button></DialogActions></Dialog></Box>;
}
