import type {ReactNode} from "react";
import type {ReportData, Row} from "./reportData";
import FinancialAmount from "../../components/common/FinancialAmount";
import {AssessmentOutlined, TrendingUpOutlined, InfoOutlined, PaidOutlined, AccountBalanceWalletOutlined, ReceiptLongOutlined, UndoOutlined, InventoryOutlined, EventBusyOutlined, WarningAmberOutlined, InboxOutlined, ShoppingCartOutlined, PeopleOutlined, LocalShippingOutlined, VerifiedUserOutlined} from "@mui/icons-material";

export type AnalyticsUnit="money"|"count"|"percent"|"decimal";
export type AnalyticsMetric={label:string;value:number|null;unit:AnalyticsUnit;notApplicable?:boolean};
export type AnalyticsPoint={label:string;value:number|null;unit?:AnalyticsUnit;detail?:string};
export type AnalyticsChart={title:string;kind:"bar"|"pie"|"summary"|"column";unit:AnalyticsUnit;points:AnalyticsPoint[]|null;note?:string;context?:string;status?:"loading"|"error";error?:string};
export type AnalyticsModel={metrics:AnalyticsMetric[];charts:AnalyticsChart[];note?:string};
const finite=(v:unknown):number|null=>v==null||v===""||!Number.isFinite(Number(v))?null:Number(v);
const sum=(rows:Row[]|undefined,key:string):number|null=>!rows||rows.some(r=>finite(r[key])===null)?null:rows.reduce((n,r)=>n+Number(r[key]),0);
const group=(rows:Row[]|undefined,label:string,value?:string):AnalyticsPoint[]|null=>{
 if(!rows||rows.some(r=>r[label]==null||r[label]===""||(value&&finite(r[value])===null)))return null;
 const result=new Map<string,number>();
 for(const r of rows){const key=String(r[label]);result.set(key,(result.get(key)??0)+(value?Number(r[value]):1));}
 return [...result].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);
};
const points=(entries:[string,unknown][]):AnalyticsPoint[]=>entries.map(([label,v])=>({label,value:finite(v)}));
const ranked=(rows:Row[]|undefined,label:string,value:string,positiveOnly=false):AnalyticsPoint[]|null=>{
 if(!rows||rows.some(r=>finite(r[value])===null))return null;
 return rows.filter(r=>!positiveOnly||Number(r[value])>0).map(r=>({label:String(r[label]??"Uncategorized"),value:Number(r[value])})).sort((a,b)=>b.value-a.value);
};
const bucket=(rows:Row[]|undefined):AnalyticsPoint[]|null=>{
 if(!rows||rows.some(r=>finite(r.balance)===null))return null;
 const result=new Map<string,number>([["Not overdue",0],["1–30 Days",0],["31–60 Days",0],["61–90 Days",0],["Over 90 Days",0],["No Due Date",0]]);
 for(const row of rows){const days=finite(row.overdue);const key=!row.due||days===null?"No Due Date":days<=0?"Not overdue":days<=30?"1–30 Days":days<=60?"31–60 Days":days<=90?"61–90 Days":"Over 90 Days";result.set(key,(result.get(key)??0)+Math.max(0,Number(row.balance)));}
 return [...result].map(([label,value])=>({label,value}));
};
export function createAnalytics(data:ReportData,section:string,auditRows:Row[],preview:boolean,comparison?:AnalyticsChart):AnalyticsModel {
 const t=data.tables,s=data.summary;
 const metrics:AnalyticsMetric[]=[],charts:AnalyticsChart[]=[];
 const m=(label:string,value:unknown,unit:AnalyticsUnit="money",notApplicable=false)=>metrics.push({label,value:finite(value),unit,notApplicable});
 const c=(title:string,kind:AnalyticsChart["kind"],unit:AnalyticsUnit,points:AnalyticsPoint[]|null,note?:string)=>charts.push({title,kind,unit,points,note});
 const top=(p:AnalyticsPoint[]|null,n=6)=>p?.slice(0,n)??null;
 if(section==="sales"){
   const prior=finite(data.priorSales),net=finite(s?.netSales),discount=finite(s?.discount),refunds=finite(s?.refunds);
   m("Net Sales",net);m("Net Profit",s?.netProfit);m("Sales Growth",prior!==null&&prior>0&&net!==null?(net/prior-1)*100:null,"percent");m("Outstanding Sales Credit",s?.outstanding);m("Discounts & Returns",discount!==null&&refunds!==null?discount+refunds:null);
   const gross=finite(s?.grossSales),revenue=finite(s?.salesRevenue),grossProfit=finite(s?.grossProfit),netProfit=finite(s?.netProfit);
   const stat=(label:string,value:unknown,unit:AnalyticsUnit):AnalyticsPoint=>({label,value:finite(value),unit});
   c("Sales & Profit Analysis","summary","money",points([["Gross Sales",gross],["Discount",discount],["Returns",refunds],["Net Sales",net],["Sales Revenue (excl. tax)",revenue],["Cost of Goods Sold",s?.costOfGoodsSold],["Gross Profit",grossProfit],["Other Expenses",s?.otherExpenses],["Net Profit",netProfit]]),netProfit===null?"Profit data unavailable — ledger not reconciled":undefined);
   c("Sales by Category","pie","money",s?.categorySales?.map(r=>({label:r.name??"Uncategorized",value:finite(r.sales)}))??null);
   c("Sales Receipts Before Refunds","pie","money",s?.payments?.map(r=>({label:r.method,value:finite(r.amount)}))??null);
   charts.push(comparison??{title:"Sales Comparison",kind:"column",unit:"money",points:null});
   c("Loyalty Performance","summary","count",[
     stat("Purchasing Members",s?.loyaltyActivity?.members,"count"),
     stat("Member Invoices",s?.loyaltyActivity?.bills,"count"),
     stat("Member Net Sales",s?.loyaltyActivity?.sales,"money"),
     stat("Points Earned",null,"count"),stat("Points Redeemed",null,"count"),stat("Loyalty Discounts",null,"money")
   ],"Membership uses current customer status; rewards history is not connected");

 }else if(section==="inventory"){
   const stock=t.stock,available=stock?.filter(r=>finite(r.available)!==null),low=available?.filter(r=>Number(r.available)>0&&finite(r.reorder)!==null&&Number(r.available)<=Number(r.reorder));
   const zero=available?.filter(r=>Number(r.available)<=0),unknown=stock?.filter(r=>finite(r.available)===null||(Number(r.available)>0&&finite(r.reorder)===null));
   const expired=data.expiryTracked===true&&stock&&!stock.some(r=>finite(r.expiredQuantity)===null)?new Set(stock.filter(r=>Number(r.expiredQuantity)>0).map(r=>String(r.sku??r.product))).size:null;
   m("Stock Value",sum(stock,"value"));m("Expired Items",expired,"count",data.expiryTracked===false);m("Low Stock",low?.length,"count");m("Out of Stock",zero?.length,"count");
   c("Stock Value by Category","pie","money",group(stock,"category","value"),"Current stock snapshot");
   c("Stock Value by Warehouse","bar","money",group(stock,"warehouse","value"),"Current stock snapshot");
   c("Stock Status","pie","count",stock?points([["In Stock",stock.length-(low?.length??0)-(zero?.length??0)-(unknown?.length??0)],["Low Stock",low?.length],["Out of Stock",zero?.length],["Unavailable",unknown?.length]]):null,"Stock lines, not mixed-unit quantities");
   c("Stock Movements","bar","count",preview?null:group(t.movements,"type","count"),"Selected period");
   const positive=stock?.filter(r=>finite(r.quantity)!==null&&Number(r.quantity)>0);
   c("Stock with No Recorded Sales","pie","count",positive&&!positive.some(r=>finite(r.soldInPeriod)===null)?points([["With sale movements",positive.filter(r=>Number(r.soldInPeriod)>0).length],["Without sale movements",positive.filter(r=>Number(r.soldInPeriod)===0).length]]):null,"Current positive stock lines; sale movements in selected period");
   c("Expiry Distribution","pie","count",expired!==null&&stock?points([["Expired Items",expired],["No recorded expired stock",new Set(stock.map(r=>String(r.sku??r.product))).size-expired]]):null,"Current stock snapshot");
   return {metrics,charts,note:"Stock balances as of"};
 }else if(section==="purchases"){
   m("Purchase Orders",t.orders?.length,"count");m("Goods Received Value",sum(t.receipts,"value"));m("Supplier Invoices",sum(t.invoices,"total"));m("Purchase Returns",sum(t.returns,"total"));
   c("Purchases by Supplier","bar","money",top(group(t.invoices,"supplier","total")),"Supplier invoice value");
   c("Purchase Order Receiving Status","pie","count",group(t.orders,"status"),"Current receiving status of orders in selected period");
   const invoices=group(t.invoices,"date","total");
   c("Purchasing Trend","bar","money",invoices?.sort((a,b)=>a.label.localeCompare(b.label))??null,"Supplier invoice value");
   c("Goods Received by Supplier","bar","money",top(group(t.receipts,"supplier","value")));
   c("Purchase Returns by Supplier","bar","money",top(group(t.returns,"supplier","total")));
 }else if(section==="customers"||section==="suppliers"){
   const customer=section==="customers",activity=t.activity,ledger=t.ledger,aging=preview?undefined:t[customer?"receivables":"payables"];
   m(customer?"Net Sales":"Invoiced Total",sum(activity,"total"));
   m(customer?"Active Customer Accounts":"Active Supplier Accounts",activity?.filter(r=>Number(r.count)>0&&(!customer||r.contact!=="Walk-in Customer")).length,"count");
   m(customer?"Customer Receivables":"Supplier Payables",preview?null:sum(ledger?.filter(r=>Number(r.balance)>0),"balance"));
   m("Overdue Balance",preview?null:sum(aging?.filter(r=>Number(r.overdue)>0),"balance"));
   if(customer){const n=sum(activity,"count"),total=sum(activity,"total");m("Average Bill",n&&total!==null?total/n:null);}
   c(customer?"Top Customers":"Purchases by Supplier","bar","money",top(ranked(activity,"contact","total")));
   c(customer?"Customer Receivables":"Supplier Payables","bar","money",preview?null:top(ranked(ledger,"contact","balance",true)),"Closing balances through selected end date");
   c("Current Invoice Aging","pie","money",bucket(aging),"Current invoice aging as of");
   c(customer?"Customer Invoice Activity":"Supplier Invoice Activity","bar","count",top(ranked(activity,"contact","count",true)));
   return {metrics,charts,note:"Current invoice aging as of"};
 }else if(section==="financial"){
   if(preview)return {metrics:[{label:"Revenue",value:null,unit:"money"},{label:"Expenses",value:null,unit:"money"},{label:"Gross Profit",value:null,unit:"money"},{label:"Net Profit",value:null,unit:"money"},{label:"Net Cash Flow",value:null,unit:"money"}],charts:[],note:"Financial statements require reconciled ledger data before they can be exported."};
   const current=(key:string)=>finite(t.profitLoss?.find(r=>r.metric===key)?.current);
   const previous=(key:string)=>finite(t.profitLoss?.find(r=>r.metric===key)?.previous);
   m("Revenue",s?.revenue);m("Expenses",s?.expenses);m("Gross Profit",current("Gross Profit"));m("Net Profit",current("Net Profit / (Loss)"));m("Net Cash Flow",sum(t.cash,"net"));
   c("Income vs Expenses","bar","money",points([["Revenue",s?.revenue],["Expenses",s?.expenses]]));
   c("Profit Comparison","bar","money",points([["Previous Range",previous("Net Profit / (Loss)")],["Current Range",current("Net Profit / (Loss)")]]));
   const expenseStart=t.profitLoss?.findIndex(r=>r.metric==="Operating Expenses")??-1;
   const expenseEnd=t.profitLoss?.findIndex(r=>r.metric==="Total Operating Expenses")??-1;
   c("Operating Expense Distribution","pie","money",expenseStart>=0&&expenseEnd>expenseStart?t.profitLoss.slice(expenseStart+1,expenseEnd).map(r=>({label:String(r.metric),value:finite(r.current)===null?null:-Number(r.current)})):null);
   c("Cash Flow by Activity","bar","money",group(t.cash,"activity","net"));
 }else if(section==="audit"){
   m("Total Audit Events",auditRows.length,"count");m("High-Risk Events",auditRows.filter(r=>r.risk==="High").length,"count");m("Voided Transactions",auditRows.filter(r=>r.action==="Sale voided").length,"count");m("Stock Adjustments",auditRows.filter(r=>r.action==="Stock adjustment").length,"count");
   c("Events by Module","bar","count",group(auditRows,"module"));
   c("Risk Distribution","pie","count",group(auditRows,"risk"));
   const dated=auditRows.map(r=>{const stamp=new Date(String(r.date));return {...r,day:Number.isFinite(stamp.getTime())?new Intl.DateTimeFormat("en-CA",{timeZone:data.timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(stamp):null};});
   c("Audit Activity Trend","bar","count",group(dated,"day")?.sort((a,b)=>a.label.localeCompare(b.label))??null);
 }
 return {metrics,charts};
}
export function analyticsValue(value:number|null,unit:AnalyticsUnit,money:(n:number)=>string,tr:(s:string)=>string,notApplicable=false){
 if(notApplicable)return tr("Not applicable");
 if(value===null)return "—";
 return unit==="money"?money(value):unit==="percent"?value.toFixed(2)+"%":unit==="decimal"?value.toLocaleString("en-LK",{maximumFractionDigits:2}):value.toLocaleString("en-LK",{maximumFractionDigits:0});
}
const palette=["#31865c","#77a6ca","#a193c8","#dfb465","#76b9af","#c78b9e","#8a9ca6","#558c70"];
function ComparisonColumns({rows,tr,money}:{rows:AnalyticsPoint[];tr:(s:string)=>string;money:(n:number)=>string}){
 const positive=Math.max(0,...rows.map(r=>r.value??0)),negative=Math.max(0,...rows.map(r=>-(r.value??0))),span=positive+negative||1;
 const above=positive+negative===0?100:positive/span*100;
 return <div className="rpt-comparison-columns" tabIndex={0} aria-label={tr("Sales Comparison")}>
 <div className="rpt-comparison-column-series" style={{gridTemplateColumns:`repeat(${rows.length},minmax(78px,1fr))`}}>
 {rows.map((r,i)=>{const amount=r.value??0;return <div key={i} className="rpt-comparison-column" title={tr(r.label)+": "+analyticsValue(r.value,"money",money,tr)}>
   <div className="rpt-comparison-plot">
     <div className="rpt-comparison-positive" style={{height:above+"%"}}>{amount>0&&<span style={{height:(positive?amount/positive*100:0)+"%"}}/>}</div>
     {negative>0&&<div className="rpt-comparison-negative" style={{height:(100-above)+"%"}}>{amount<0&&<span style={{height:-amount/negative*100+"%"}}/>}</div>}
   </div>
   <span className="rpt-comparison-label">{tr(r.label)}</span><strong>{analyticsValue(r.value,"money",money,tr)}</strong>
 </div>})}
 </div></div>;
}
export function AnalyticsChartPanel({chart,tr,money,today,controls}:{chart:AnalyticsChart;tr:(s:string)=>string;money:(v:number)=>string;today:string;controls?:ReactNode}){
 const rows=chart.points,valid=rows?.filter(r=>r.value!==null)??[],total=valid.reduce((n,r)=>n+Number(r.value),0);
 const pie=chart.kind==="pie"&&valid.length>0&&rows?.every(r=>r.value!==null&&r.value>=0)&&total>0;
 let offset=0;const stops=valid.map((r,i)=>{const start=offset;offset+=total>0?Number(r.value)/total*100:0;return palette[i%palette.length]+" "+start+"% "+offset+"%"});
 const signed=valid.some(r=>Number(r.value)<0),max=Math.max(1,...valid.filter(r=>r.label!=="Sales Difference").map(r=>Math.abs(Number(r.value))));
 return <section className={"rpt-analytics-panel"+(chart.kind==="summary"?" rpt-analytics-summary":"")+(chart.title==="Sales Comparison"?" rpt-sales-comparison":"")}><h2><span>{pie?<AssessmentOutlined/>:<TrendingUpOutlined/>}{tr(chart.title)}</span></h2>
 {controls}
 {chart.context&&<p className="rpt-analytics-note rpt-comparison-context">{chart.context}</p>}
 {chart.note&&<p className="rpt-analytics-note">{tr(chart.note)}{chart.note==="Current invoice aging as of"?" "+today:""}</p>}
 {chart.status?<div className="rpt-analytics-empty" role={chart.status==="error"?"alert":"status"}><InfoOutlined/>{chart.status==="loading"?tr("Loading report…"):chart.error??tr("Unavailable")}</div>:chart.kind==="column"&&rows?.length?<ComparisonColumns rows={rows} tr={tr} money={money}/>:!rows||(!valid.length&&chart.kind!=="summary")||!rows.length?<div className="rpt-analytics-empty" role="status"><InfoOutlined/>{tr(rows===null||!!rows?.length?"Unavailable":"No records for this report.")}</div>:<div className={"rpt-analytics-chart"+(pie?" rpt-analytics-pie":"")}>
 {pie&&<div className="rpt-analytics-ring" role="img" aria-label={tr(chart.title)+": "+valid.map(r=>tr(r.label)+" "+(Number(r.value)/total*100).toFixed(1)+"%").join(", ")} style={{background:"conic-gradient("+stops.join(",")+")"}}><div><small>{tr("Total")}</small><FinancialAmount value={analyticsValue(total,chart.unit,money,tr)}/></div></div>}
 <div className="rpt-analytics-series" tabIndex={rows.length>6?0:undefined}>
 {rows.map((r,i)=><div className="rpt-analytics-point" key={i}><div className="rpt-analytics-point-label">{pie&&<i style={{background:palette[valid.indexOf(r)%palette.length]}}/>}<span title={tr(r.label)}>{tr(r.label)}{r.detail&&<small className="rpt-analytics-date">{r.detail}</small>}</span><strong><FinancialAmount value={analyticsValue(r.value,r.unit??chart.unit,money,tr)}/></strong>{pie&&<small>{(Number(r.value)/total*100).toFixed(1)}%</small>}</div>
 {!pie&&chart.kind==="bar"&&r.label!=="Sales Difference"&&r.value!==null&&<div className={"rpt-analytics-track"+(signed?" signed":"")}><span style={{width:Math.abs(r.value)/max*(signed?50:100)+"%",...(signed?r.value<0?{right:"50%",background:"#c67580"}:{left:"50%"}:{})}}/></div>}</div>)}
 </div></div>}
 </section>;
}
export function AnalyticsView({model,tr,money,today,section,comparisonControls}:{model:AnalyticsModel;tr:(s:string)=>string;money:(n:number)=>string;today:string;section:string;comparisonControls?:ReactNode}){
 const tones=section==="sales"?["green","teal","amber","blue","rose"]:section==="inventory"?["blue","expiry","amber","rose"]:section==="purchases"?["green","blue","purple","rose"]:["green","blue","purple","amber","rose"];
 const icons=section==="sales"?[PaidOutlined,AccountBalanceWalletOutlined,TrendingUpOutlined,ReceiptLongOutlined,UndoOutlined]:section==="inventory"?[PaidOutlined,EventBusyOutlined,WarningAmberOutlined,InboxOutlined]:section==="purchases"?[ShoppingCartOutlined,InventoryOutlined,ReceiptLongOutlined,UndoOutlined]:section==="customers"?[PaidOutlined,PeopleOutlined,AccountBalanceWalletOutlined,WarningAmberOutlined,ReceiptLongOutlined]:section==="suppliers"?[ReceiptLongOutlined,LocalShippingOutlined,AccountBalanceWalletOutlined,WarningAmberOutlined]:section==="financial"?[PaidOutlined,ReceiptLongOutlined,TrendingUpOutlined,AccountBalanceWalletOutlined,AssessmentOutlined]:[VerifiedUserOutlined,WarningAmberOutlined,UndoOutlined,InventoryOutlined];
 return <div className={"rpt-analytics-view"+(section==="sales"?" rpt-sales-analytics":"")}>
 {model.note&&<p className="rpt-analytics-context"><InfoOutlined/>{tr(model.note)}{(model.note==="Stock balances as of"||model.note==="Current invoice aging as of")?" "+today:""}</p>}
 <section className="rpt-summary-strip rpt-analytics-metrics">{model.metrics.map((m,i)=>{const Icon=icons[i]??AssessmentOutlined;return <div key={m.label} className={"rpt-metric-"+tones[i%tones.length]}><span className="rpt-metric-label"><Icon aria-hidden="true"/>{tr(m.label)}</span><strong><FinancialAmount value={analyticsValue(m.value,m.unit,money,tr,m.notApplicable)}/></strong></div>})}</section>
 <div className="rpt-analytics-grid">{model.charts.map(chart=><AnalyticsChartPanel chart={chart} key={chart.title} tr={tr} money={money} today={today} controls={chart.title==="Sales Comparison"?comparisonControls:undefined}/>)}</div>
 </div>;
}


