import {useRef,useState,type ReactNode,type TouchEvent,type KeyboardEvent} from "react";
import PosDropdown from "../../components/common/PosDropdown";
import type {ReportData, Row} from "./reportData";
import FinancialAmount from "../../components/common/FinancialAmount";
import {AssessmentOutlined, TrendingUpOutlined, InfoOutlined, PaidOutlined, AccountBalanceWalletOutlined, ReceiptLongOutlined, UndoOutlined, InventoryOutlined, EventBusyOutlined, WarningAmberOutlined, InboxOutlined, ShoppingCartOutlined, PeopleOutlined, LocalShippingOutlined, VerifiedUserOutlined} from "@mui/icons-material";

export type AnalyticsUnit="money"|"count"|"percent"|"decimal";
export type AnalyticsMetric={label:string;value:number|null;unit:AnalyticsUnit;notApplicable?:boolean};
export type AnalyticsPoint={label:string;value:number|null;unit?:AnalyticsUnit;detail?:string};
export type AnalyticsChart={title:string;kind:"bar"|"pie"|"summary"|"column";unit:AnalyticsUnit;points:AnalyticsPoint[]|null;total?:AnalyticsPoint;related?:AnalyticsPoint[];note?:string;context?:string;status?:"loading"|"error";error?:string};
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
   // Each sales KPI belongs to exactly one topic. No shared sales metric strip.
   const prior=finite(data.priorSales),net=finite(s?.netSales),discount=finite(s?.discount),refunds=finite(s?.refunds);
   const gross=finite(s?.grossSales),revenue=preview?null:finite(s?.salesRevenue),totalRevenue=preview?null:finite(s?.revenue);
   const grossProfit=preview?null:finite(s?.grossProfit),netProfit=preview?null:finite(s?.netProfit);
   const stat=(label:string,value:unknown,unit:AnalyticsUnit="money"):AnalyticsPoint=>({label,value:finite(value),unit});
   const ratio=(n:number|null,d:number|null)=>n!==null&&d!==null&&d>0?n/d*100:null;
   const completeTotal=(rows:AnalyticsPoint[]|null)=>rows&&rows.every(r=>r.value!==null)?rows.reduce((n,r)=>n+Number(r.value),0):null;
   const previousDetail=data.priorRange?data.priorRange.from+" – "+data.priorRange.to:undefined;
   const growth=prior!==null&&prior>0&&net!==null?(net/prior-1)*100:null;
   const otherIncome=totalRevenue!==null&&revenue!==null?totalRevenue-revenue:null;
   charts.push({title:"Sales & Profit Analysis",kind:"summary",unit:"money",points:[
     stat("Net Sales",net),stat("Gross Sales",gross),stat("Discount",discount),stat("Returns",refunds),
     stat("Net Profit",netProfit),stat("Sales Revenue (excl. tax)",revenue),
     stat("Cost of Goods Sold",preview?null:s?.costOfGoodsSold),stat("Gross Profit",grossProfit),
     ...(otherIncome!==null&&Math.abs(otherIncome)>=0.005?[stat("Other Income",otherIncome)]:[]),
     stat("Other Expenses",preview?null:s?.otherExpenses)
   ],related:[
     ...(previousDetail?[{...stat("Previous Period Net Sales",prior),detail:previousDetail},stat("Sales Growth",growth,"percent")]:[]),
     stat("Gross Profit Margin",ratio(grossProfit,revenue),"percent"),
     stat("Net Profit Margin",ratio(netProfit,totalRevenue),"percent")
   ],note:netProfit===null?"Profit data unavailable — ledger not reconciled":"Profit uses posted ledger amounts in the selected scope; unallocated expenses may be excluded"});

   const comparisonChart:AnalyticsChart=comparison??{title:"Sales Comparison",kind:"column",unit:"money",points:null};
   // The aggregate adds context when multiple periods or entities are shown.
   // Highest/lowest simply repeat the plotted values and can mislead for partial periods.
   charts.push({...comparisonChart,related:comparisonChart.points&&comparisonChart.points.length>1?
     [stat("Total Compared Sales",completeTotal(comparisonChart.points))]:undefined});
   const categories=s?.categorySales?.map(r=>({label:r.name??"Uncategorized",value:finite(r.sales)}))??null;
   charts.push({title:"Sales by Category",kind:"pie",unit:"money",points:categories,total:stat("Category Sales Total",completeTotal(categories)),
     note:"Category amounts use item-line sales and returns; invoice totals may differ"});

   const payments=s?.payments?.map(r=>({label:r.method,value:finite(r.amount)}))??null;
   const credit=finite(s?.outstanding),creditRows=t.creditRows;
   // Aged credit is a current balance of selected-period invoices, not a tender or cash refund.
   // Do not report an apparently complete aging breakdown if the detail total is missing or disagrees.
   const validDue=(due:unknown):due is string=>typeof due==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(due)&&Number.isFinite(Date.parse(due))&&new Date(Date.parse(due)).toISOString().slice(0,10)===due;
   const creditComplete=credit!==null&&creditRows!==undefined&&creditRows.every(r=>finite(r.outstanding)!==null&&Number(r.outstanding)>0)&&Math.abs(creditRows.reduce((n,r)=>n+Number(r.outstanding),0)-credit)<0.005;
   const agingComplete=creditComplete&&!preview&&validDue(data.today)&&creditRows.every(r=>r.due===null||r.due===""||validDue(r.due));
   const creditAmount=(predicate:(r:Row)=>boolean)=>agingComplete?creditRows.filter(predicate).reduce((n,r)=>n+Number(r.outstanding),0):null;
   charts.push({title:"Sales Receipts Before Refunds",kind:"pie",unit:"money",points:payments,total:stat("Payment Total Before Refunds",completeTotal(payments)),related:[
     stat("Outstanding Sales Credit",credit),
     stat("Open Credit Invoices",creditComplete?creditRows.length:null,"count"),
     stat("Overdue Credit",creditAmount(r=>validDue(r.due)&&r.due<data.today)),
     stat("Credit Without Due Date",creditAmount(r=>r.due===null||r.due===""))
   ],note:preview?"Preview due dates are unavailable. Credit is not included in payment receipts.":"Receipts are before refunds. Credit shows current unpaid balances for selected-period invoices; overdue as of"});

   const memberSales=finite(s?.loyaltyActivity?.sales);
   // A share is only meaningful when both member and remaining sales are non-negative.
   const share=memberSales!==null&&net!==null&&net>0&&memberSales>=0&&memberSales<=net?ratio(memberSales,net):null;
   c("Loyalty Performance","summary","count",[
     stat("Member Net Sales",memberSales),
     stat("Purchasing Members",s?.loyaltyActivity?.members,"count"),
     stat("Member Invoices",s?.loyaltyActivity?.bills,"count"),
     stat("Member Sales Contribution",share,"percent")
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
 const positive=Math.max(0,...rows.map(r=>r.value??0)),negative=Math.max(0,...rows.map(r=>-(r.value??0)));
 const raw=(positive+negative||1)/4,power=10**Math.floor(Math.log10(raw)),step=([1,2,2.5,5,10].find(n=>n*power>=raw)??10)*power;
 const high=positive||!negative?Math.ceil((positive||1)/step)*step:0,low=-Math.ceil(negative/step)*step,span=high-low||1;
 const ticks=Array.from({length:Math.round(span/step)+1},(_,i)=>Math.round((high-i*step)*1000000)/1000000);
 const above=high/span*100;
 return <div className="rpt-comparison-columns" aria-label={tr("Sales Comparison")}>
   <div className="rpt-comparison-axis" aria-hidden="true"><b>{ticks.map(money).sort((a,b)=>b.length-a.length)[0]}</b>{ticks.map((v,i)=><span key={i} style={{top:(high-v)/span*100+"%"}}>{money(v)}</span>)}</div>
   <div className="rpt-comparison-scroll" tabIndex={0} aria-label={tr("Sales Comparison")}>
    <div className="rpt-comparison-column-series" style={{gridTemplateColumns:`repeat(${rows.length},minmax(86px,1fr))`,minWidth:rows.length*86}}>
      <div className="rpt-comparison-gridlines" aria-hidden="true">{ticks.map((v,i)=><i key={i} className={v===0?"baseline":""} style={{top:(high-v)/span*100+"%"}}/>)}</div>
      {rows.map((r,i)=>{const amount=r.value??0;return <div key={i} className="rpt-comparison-column" title={tr(r.label)+": "+analyticsValue(r.value,"money",money,tr)}>
        <div className="rpt-comparison-plot">
          <div className="rpt-comparison-positive" style={{height:above+"%"}}>{amount>0&&<span style={{height:(high?amount/high*100:0)+"%"}}/>}</div>
          {low<0&&<div className="rpt-comparison-negative" style={{height:(100-above)+"%"}}>{amount<0&&<span style={{height:amount/low*100+"%"}}/>}</div>}
        </div>
        <span className="rpt-comparison-label">{tr(r.label)}</span><strong>{analyticsValue(r.value,"money",money,tr)}</strong>
      </div>})}
    </div>
   </div>
 </div>;
}
function SalesTopicMetric({point,tr,money,unit,tone}:{point:AnalyticsPoint;tr:(s:string)=>string;money:(n:number)=>string;unit:AnalyticsUnit;tone?:string}){
 return <div className={"rpt-sales-topic-metric"+(tone?" rpt-metric-"+tone:"")}><span>{tr(point.label)}</span><strong><FinancialAmount value={analyticsValue(point.value,point.unit??unit,money,tr)}/></strong>{point.detail&&<small>{point.detail}</small>}</div>;
}
function SalesDetailRows({rows,tr,money,unit}:{rows:AnalyticsPoint[];tr:(s:string)=>string;money:(n:number)=>string;unit:AnalyticsUnit}){
 return <div className="rpt-sales-detail-rows">{rows.map(r=><div key={r.label} className={"rpt-sales-summary-row"+(r.label==="Overdue Credit"&&r.value!==null&&r.value>0?" rpt-sales-overdue":"")}>
   <div className="rpt-analytics-point-label"><span>{tr(r.label)}{r.detail&&<small className="rpt-analytics-date">{r.detail}</small>}</span><strong><FinancialAmount value={analyticsValue(r.value,r.unit??unit,money,tr)}/></strong></div>
 </div>)}</div>;
}
function SalesSummary({chart,tr,money}:{chart:AnalyticsChart;tr:(s:string)=>string;money:(n:number)=>string}){
 const rows=chart.points??[],related=chart.related??[],financial=chart.title==="Sales & Profit Analysis";
 const details=(items:AnalyticsPoint[])=><SalesDetailRows rows={items} tr={tr} money={money} unit={chart.unit}/>;
 if(!financial){
   const memberSales=rows.find(r=>r.label==="Member Net Sales"),share=rows.find(r=>r.label==="Member Sales Contribution");
   return <div className="rpt-sales-loyalty-content">{memberSales&&<SalesTopicMetric point={memberSales} tr={tr} money={money} unit={chart.unit} tone="green"/>}
     {details(rows.filter(r=>r!==memberSales))}
     {share?.value!==null&&share?.value!==undefined&&<div className="rpt-analytics-track rpt-loyalty-share" aria-hidden="true"><span style={{width:Math.max(0,Math.min(100,share.value))+"%"}}/></div>}
   </div>;
 }
 const netSales=rows.find(r=>r.label==="Net Sales"),netProfit=rows.find(r=>r.label==="Net Profit");
 const sales=rows.filter(r=>["Gross Sales","Discount","Returns"].includes(r.label));
 const profit=rows.filter(r=>!["Net Sales","Net Profit","Gross Sales","Discount","Returns"].includes(r.label));
 return <div className="rpt-sales-summary-columns">
   <div className="rpt-sales-summary-group"><h3>{tr("Sales Breakdown")}</h3>{details(sales)}{netSales&&<SalesTopicMetric point={netSales} tr={tr} money={money} unit={chart.unit} tone="green"/>}{details(related.filter(r=>r.label==="Previous Period Net Sales"||r.label==="Sales Growth"))}
   {related.some(r=>r.label==="Sales Growth"&&r.value===null)&&<p className="rpt-sales-inline-note">{tr("Growth requires a positive previous-period sales total")}</p>}</div>
   <div className="rpt-sales-summary-group"><h3>{tr("Profit Breakdown")}</h3>{details(profit)}{netProfit&&<SalesTopicMetric point={netProfit} tr={tr} money={money} unit={chart.unit} tone="teal"/>}{details(related.filter(r=>r.label==="Gross Profit Margin"||r.label==="Net Profit Margin"))}</div>
 </div>;
}
function RelatedAnalytics({chart,tr,money}:{chart:AnalyticsChart;tr:(s:string)=>string;money:(n:number)=>string}){
 const rows=chart.related??[],credit=chart.title==="Sales Receipts Before Refunds",outstanding=rows.find(r=>r.label==="Outstanding Sales Credit");
 if(credit)return <div className="rpt-sales-related rpt-sales-credit"><h3>{tr("Credit Collection")}</h3>{outstanding&&<SalesTopicMetric point={outstanding} tr={tr} money={money} unit={chart.unit} tone="blue"/>}<SalesDetailRows rows={rows.filter(r=>r!==outstanding)} tr={tr} money={money} unit={chart.unit}/></div>;
 return <div className="rpt-sales-related">{rows.map(r=><SalesTopicMetric key={r.label} point={r} tr={tr} money={money} unit={chart.unit}/>)}</div>;
}
export function AnalyticsChartPanel({chart,tr,money,today,controls,sales=false,embedded=false,showHeading=true}:{chart:AnalyticsChart;tr:(s:string)=>string;money:(v:number)=>string;today:string;controls?:ReactNode;sales?:boolean;embedded?:boolean;showHeading?:boolean}){
 const rows=chart.points,valid=rows?.filter(r=>r.value!==null)??[],total=valid.reduce((n,r)=>n+Number(r.value),0);
 const pie=chart.kind==="pie"&&valid.length>0&&rows?.every(r=>r.value!==null&&r.value>=0)&&total>0;
 let offset=0;const stops=valid.map((r,i)=>{const start=offset;offset+=total>0?Number(r.value)/total*100:0;return palette[i%palette.length]+" "+start+"% "+offset+"%"});
 const comparison=chart.title==="Sales Comparison";
 const signed=valid.some(r=>Number(r.value)<0),max=Math.max(1,...valid.filter(r=>r.label!=="Sales Difference").map(r=>Math.abs(Number(r.value))));
 const visual=chart.status?<div className="rpt-analytics-empty" role={chart.status==="error"?"alert":"status"}><InfoOutlined/>{chart.status==="loading"?tr("Loading report…"):chart.error??tr("Unavailable")}</div>:chart.kind==="column"&&rows?.length?<ComparisonColumns rows={rows} tr={tr} money={money}/>:!rows||(!valid.length&&chart.kind!=="summary")||!rows.length?<div className="rpt-analytics-empty" role="status"><InfoOutlined/>{tr(rows===null||!!rows?.length?"Unavailable":"No records for this report.")}</div>:<div className={"rpt-analytics-chart"+(pie?" rpt-analytics-pie":"")}>
 {pie&&<div className="rpt-analytics-ring" role="img" aria-label={tr(chart.title)+": "+valid.map(r=>tr(r.label)+" "+(Number(r.value)/total*100).toFixed(1)+"%").join(", ")} style={{background:"conic-gradient("+stops.join(",")+")"}}><div><small>{tr("Total")}</small><FinancialAmount value={analyticsValue(total,chart.unit,money,tr)}/></div></div>}
 <div className="rpt-analytics-series" tabIndex={rows.length>6?0:undefined}>
 {rows.map((r,i)=><div className="rpt-analytics-point" key={i}><div className="rpt-analytics-point-label">{pie&&<i style={{background:palette[valid.indexOf(r)%palette.length]}}/>}<span title={tr(r.label)}>{tr(r.label)}{r.detail&&<small className="rpt-analytics-date">{r.detail}</small>}</span><strong><FinancialAmount value={analyticsValue(r.value,r.unit??chart.unit,money,tr)}/></strong>{pie&&<small>{(Number(r.value)/total*100).toFixed(1)}%</small>}</div>
 {!pie&&chart.kind==="bar"&&r.label!=="Sales Difference"&&r.value!==null&&<div className={"rpt-analytics-track"+(signed?" signed":"")}><span style={{width:Math.abs(r.value)/max*(signed?50:100)+"%",...(signed?r.value<0?{right:"50%",background:"#c67580"}:{left:"50%"}:{})}}/></div>}</div>)}
 </div></div>;
 return <section className={"rpt-analytics-panel"+(chart.kind==="summary"?" rpt-analytics-summary":"")+(comparison?" rpt-sales-comparison":"")+(embedded?" rpt-sales-embedded":"")}>{showHeading&&<h2><span>{pie?<AssessmentOutlined/>:<TrendingUpOutlined/>}{tr(chart.title)}</span></h2>}
 {sales&&comparison?<div className="rpt-sales-comparison-toolbar">{controls}{!!chart.related?.length&&<RelatedAnalytics chart={chart} tr={tr} money={money}/>}</div>:controls}
 {chart.context&&<p className="rpt-analytics-note rpt-comparison-context">{chart.context}</p>}
 {chart.note&&<p className="rpt-analytics-note">{tr(chart.note)}{(chart.note==="Current invoice aging as of"||chart.note==="Receipts are before refunds. Credit shows current unpaid balances for selected-period invoices; overdue as of")?" "+today:""}</p>}
 {sales&&chart.kind==="summary"&&rows?.length?<SalesSummary chart={chart} tr={tr} money={money}/>:sales?<div className={"rpt-sales-chart-content"+(chart.kind==="pie"&&!!chart.related?.length?" rpt-sales-pie-content":"")}><div className="rpt-sales-chart-primary">{chart.title==="Sales Receipts Before Refunds"&&<h3>{tr(chart.title)}</h3>}{chart.total&&!pie&&<SalesTopicMetric point={chart.total} tr={tr} money={money} unit={chart.unit} tone="green"/>}{visual}</div>{!comparison&&!!chart.related?.length&&<RelatedAnalytics chart={chart} tr={tr} money={money}/>}</div>:visual}
 </section>;
}

const salesPages=[
 {label:"Sales & Profit",titles:["Sales & Profit Analysis"]},
 {label:"Sales Comparison",titles:["Sales Comparison"]},
 {label:"Sales Composition",titles:["Sales by Category","Loyalty Performance"]},
 {label:"Payments & Credit",titles:["Sales Receipts Before Refunds"]}
] as const;
function SalesAnalyticsPager({model,tr,money,today,language,comparisonControls}:{model:AnalyticsModel;tr:(s:string)=>string;money:(n:number)=>string;today:string;language:"EN"|"SI";comparisonControls?:ReactNode}){
 const [page,setPage]=useState(0);
 const start=useRef<{x:number;y:number}|null>(null);
 const change=(i:number)=>{if(Number.isInteger(i))setPage(Math.max(0,Math.min(salesPages.length-1,i)))};
 const touchStart=(e:TouchEvent<HTMLDivElement>)=>{
   start.current=null;
   if(e.touches.length!==1||(e.target instanceof Element&&e.target.closest("button,input,select,textarea,a,[role=button],[role=combobox],.pos-date-filter,.rpt-comparison-columns")))return;
   start.current={x:e.touches[0].clientX,y:e.touches[0].clientY};
 };
 const touchEnd=(e:TouchEvent<HTMLDivElement>)=>{
   const first=start.current;start.current=null;
   if(!first||e.changedTouches.length!==1)return;
   const dx=e.changedTouches[0].clientX-first.x,dy=e.changedTouches[0].clientY-first.y;
   if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5)change(page+(dx<0?1:-1));
 };
 const keyboard=(e:KeyboardEvent<HTMLElement>)=>{
   if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
   e.preventDefault();change(page+(e.key==="ArrowRight"?1:-1));
 };
 const current=salesPages[page],composition=current.titles.length>1;
 return <section className="rpt-analytics-panel rpt-sales-compact-panel" aria-label={tr(current.label)}>
   <header className="rpt-sales-panel-header">
     <div className="rpt-sales-view-selector"><AssessmentOutlined aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Analytics Views")} value={page} onChange={e=>change(Number(e.target.value))}>{salesPages.map((item,i)=><option key={item.label} value={i}>{tr(item.label)}</option>)}</PosDropdown></div>
     <nav className="rpt-sales-header-arrows" aria-label={tr("Analytics Views")} onKeyDown={keyboard}>
       <button type="button" className="rpt-control" disabled={page===0} onClick={()=>change(page-1)} aria-label={language==="SI"?"පෙර පිටුව":"Previous view"}>‹</button>
       <button type="button" className="rpt-control" disabled={page===salesPages.length-1} onClick={()=>change(page+1)} aria-label={language==="SI"?"ඊළඟ පිටුව":"Next view"}>›</button>
     </nav>
   </header>
   <div className={"rpt-sales-analytics-surface"+(composition?" rpt-sales-composition":"")} onTouchStart={touchStart} onTouchEnd={touchEnd} onTouchCancel={()=>{start.current=null}}>
     {current.titles.map(title=>{const chart=model.charts.find(c=>c.title===title);return chart?<AnalyticsChartPanel key={title} chart={chart} sales embedded showHeading={composition} tr={tr} money={money} today={today} controls={title==="Sales Comparison"?comparisonControls:undefined}/>:<div key={title} className="rpt-analytics-empty" role="status">{tr(title)} · {tr("Unavailable")}</div>})}
   </div>
 </section>;
}
export function AnalyticsView({model,tr,money,today,section,language,comparisonControls}:{model:AnalyticsModel;tr:(s:string)=>string;money:(n:number)=>string;today:string;section:string;language:"EN"|"SI";comparisonControls?:ReactNode}){
 const tones=section==="inventory"?["blue","expiry","amber","rose"]:section==="purchases"?["green","blue","purple","rose"]:["green","blue","purple","amber","rose"];
 const icons=section==="inventory"?[PaidOutlined,EventBusyOutlined,WarningAmberOutlined,InboxOutlined]:section==="purchases"?[ShoppingCartOutlined,InventoryOutlined,ReceiptLongOutlined,UndoOutlined]:section==="customers"?[PaidOutlined,PeopleOutlined,AccountBalanceWalletOutlined,WarningAmberOutlined,ReceiptLongOutlined]:section==="suppliers"?[ReceiptLongOutlined,LocalShippingOutlined,AccountBalanceWalletOutlined,WarningAmberOutlined]:section==="financial"?[PaidOutlined,ReceiptLongOutlined,TrendingUpOutlined,AccountBalanceWalletOutlined,AssessmentOutlined]:[VerifiedUserOutlined,WarningAmberOutlined,UndoOutlined,InventoryOutlined];
 return <div className={"rpt-analytics-view"+(section==="sales"?" rpt-sales-analytics":"")}>
 {model.note&&<p className="rpt-analytics-context"><InfoOutlined/>{tr(model.note)}{(model.note==="Stock balances as of"||model.note==="Current invoice aging as of")?" "+today:""}</p>}
 {section!=="sales"&&<section className="rpt-summary-strip rpt-analytics-metrics">{model.metrics.map((m,i)=>{const Icon=icons[i]??AssessmentOutlined;return <div key={m.label} className={"rpt-metric-"+tones[i%tones.length]}><span className="rpt-metric-label"><Icon aria-hidden="true"/>{tr(m.label)}</span><strong><FinancialAmount value={analyticsValue(m.value,m.unit,money,tr,m.notApplicable)}/></strong></div>})}</section>}
 {section==="sales"?<SalesAnalyticsPager model={model} tr={tr} money={money} today={today} language={language} comparisonControls={comparisonControls}/>:<div className="rpt-analytics-grid">{model.charts.map(chart=><AnalyticsChartPanel chart={chart} key={chart.title} tr={tr} money={money} today={today}/>)}</div>}
 </div>;
}





