import PosDropdown from "../../components/common/PosDropdown";
import PosDateTimeFilter,{dateBounds} from "../../components/common/PosDateTimeFilter";
import FinancialAmount from "../../components/common/FinancialAmount";

import { createContext, useContext, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";

import {
  AddBoxOutlined,
  BusinessOutlined,
  CheckCircleOutlined,
  FlashOnOutlined,
  RefreshOutlined,
  StorefrontOutlined,
  TrendingUpOutlined,
  PercentOutlined,
  PaidOutlined,
  ArrowForwardOutlined,
  AssessmentOutlined,
  GroupsOutlined,
  Inventory2Outlined,
  LocalOfferOutlined,
  ReceiptLongOutlined,
  ShoppingCartOutlined,
  SwapHorizOutlined,
  WarningAmberOutlined,
} from "@mui/icons-material";

import "./dashboard.css";
import { requestMessage, retailRequest, type RetailSession } from "../../retailApi";
import ProductThumbnail from "../products/ProductThumbnail";

const LanguageContext = createContext<"EN" | "SI">("EN");
const translations: Record<string,string> = {
  "Good Morning": "සුබ උදෑසනක්",
  "Good Afternoon": "සුබ දහවලක්",
  "Good Evening": "සුබ සැන්දෑවක්",
  "Admin": "පරිපාලක",
  "Here's what's happening at Priyasaman POS today.": "ඔබේ වෙළඳසැලේ අද දවසේ තොරතුරු මෙන්න.",
  "Today": "අද",
  "Yesterday": "ඊයේ",
  "This Week": "මේ සතිය",
  "Last 7 Days": "පසුගිය දින 7",
  "This Month": "මේ මාසය",
  "Custom Range": "වෙනත් දින පරාසයක්",
  "Date Filter": "දිනය තෝරන්න",
  "Specific date or date range": "දිනයක් හෝ දින පරාසයක් තෝරන්න",
  "From date": "ආරම්භක දිනය",
  "To date": "අවසාන දිනය",
  "Reset": "මුල් තත්වයට",
  "Apply": "තහවුරු කරන්න",
  "Today's Sales": "අද දින විකුණුම්",
  "Transactions": "ගනුදෙනු ගණන",
  "Items Sold": "විකුණූ භාණ්ඩ ගණන",
  "New Customers": "නව පාරිභෝගිකයින්",
  "vs yesterday": "ඊයේට සාපේක්ෂව",
  "Quick Actions": "ක්ෂණික ක්‍රියාකාරකම්",
  "New Sale": "නව බිල්පතක්",
  "Add Product": "භාණ්ඩයක් එක් කරන්න",
  "Purchase Order": "භාණ්ඩ ඇණවුම් කිරීම",
  "Stock Adjustment": "තොග සංශෝධනය",
  "Add Customer": "පාරිභෝගිකයෙකු එක් කරන්න",
  "View Reports": "වාර්තා බලන්න",
  "Today's Summary": "අද දවසේ සාරාංශය",
  "Gross Sales": "දළ විකුණුම්",
  "Net Sales": "ශුද්ධ විකුණුම්",
  "Gross Profit": "දළ ලාභය",
  "Profit Margin": "ලාභ ප්‍රතිශතය",
  "Avg. Sale Value": "බිලක සාමාන්‍ය වටිනාකම",
  "Low Stock Alerts": "තොග අඩු භාණ්ඩ",
  "View Inventory": "තොග විස්තර බලන්න",
  "Sales Overview": "විකුණුම් සාරාංශය",
  "Sales": "විකුණුම්",
  "Profit": "ලාභය",
  "Products": "භාණ්ඩ",
  "Customers": "පාරිභෝගිකයින්",
  "Sales by Category": "භාණ්ඩ වර්ග අනුව විකුණුම්",
  "Total Sales": "මුළු විකුණුම්",
  "Groceries": "සිල්ලර භාණ්ඩ",
  "Beverages": "බීම වර්ග",
  "Household": "ගෘහ භාණ්ඩ",
  "Personal Care": "පුද්ගලික සනීපාරක්ෂක භාණ්ඩ",
  "Snacks": "කෙටි ආහාර",
  "Others": "වෙනත්",
  "Sunflower Oil (1 L)": "සූරියකාන්ත තෙල් (ලීටර් 1)",
  "Basmati Rice (5 kg)": "බාස්මතී සහල් (කිලෝ 5)",
  "Toothpaste (120 g)": "දත් බෙහෙත් (ග්‍රෑම් 120)",
  "Dashboard date filter": "දිනය තෝරන්න",
  "Sales chart metric": "ප්‍රස්තාරයේ පෙන්වන තොරතුරු",
  "Sales by category distribution": "භාණ්ඩ වර්ග අනුව විකුණුම් ප්‍රස්තාරය",
  "Dismiss message": "පණිවිඩය වසන්න",
  "Open Sales": "විකුණුම් බලන්න",
  "Open Products": "භාණ්ඩ බලන්න",
  "Open Customers": "පාරිභෝගිකයින් බලන්න",
  "No activity for this period.": "මෙම කාලය තුළ ගනුදෙනු නැත.",
  "No category sales for this period.": "මෙම කාලය තුළ වර්ග අනුව විකුණුම් නැත."
};
function useTranslation() { const language = useContext(LanguageContext); return (value: string) => language === "SI" ? translations[value] ?? value : value; }
function useFormatting() { const si = useContext(LanguageContext) === "SI"; return { money: (v:number) => si ? money(v).replace("Rs.", "රු.") : money(v), compactMoney: (v:number) => si ? compactMoney(v).replace("Rs.", "රු.").replace(/K$/, " දහස").replace(/M$/, " මිලියන") : compactMoney(v), hour: (v:string) => si ? v.replace(/(\d+) AM/, "පෙ.ව. $1").replace(/(\d+) PM/, "ප.ව. $1") : v, si }; }

type Metric = "sales" | "transactions" | "profit";
type Period = "today" | "week" | "month" | "custom";

interface DashboardPageProps {
  language?: "EN" | "SI";
  session?: RetailSession;
  lastSaleId?: string;
  onNavigate?: (path: string) => void;
}

type DashboardScope={businesses:{id:string;name:string;currency:string;branches:{id:string;name:string}[]}[];currentBusiness:string;currentBranch:string};
type DashboardSummary = {
  currency?:string;
  transactionCount: number;
  saleLineCount: number;
  newCustomerCount: number | null;
  netSales: string;
  averageSaleValue: string;
  grossProfit: string;
  salesRevenue: string;
  salesTrend: { date: string; transactions: number; sales: string }[];
  salesByOriginalTime: { bucket: string; sales: string }[];
  profitTrend: { date: string; profit: string }[];
  hourlyTrend: { hour: string; transactions: number; sales: string; profit: string }[];
  categorySales: { id: string | null; name: string | null; sales: string }[];
};

type StockAlert = {
  id: string;
  thumbnailId?: string;
  productName: string;
  variantName: string | null;
  sku: string;
  warehouseName: string;
  available: string;
  reorderLevel: string | null;
};


function reportRange(period: Period, range: { start: string; end: string } | null) {
  if (period === "custom" && range) return range;
  const end = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo", dateStyle: "short" }).format(new Date());
  const start = new Date(end + "T00:00:00Z");
  if (period === "week") start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  if (period === "month") start.setUTCDate(1);
  return { start: start.toISOString().slice(0, 10), end };
}

function money(value: number): string {
  return `Rs. ${value.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function compactMoney(value: number): string {
  if (value >= 1_000_000) {
    return `Rs. ${(value / 1_000_000).toFixed(2)}M`;
  }
  if (value >= 1000) {
    return `Rs. ${(value / 1000).toFixed(1)}K`;
  }
  return money(value);
}


function Panel({
  title,
  icon,
  action,
  children,
  className = "",
}: {
  title: string;
  icon: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`pd-panel ${className}`}>
      <div className="pd-panel-header">
        <div className="pd-panel-heading">
          <span className="pd-panel-icon">{icon}</span>
          <h2>{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function SalesChart({
  metric,
  series,
  currencyCode,
}: {
  currencyCode?:string;
  metric: Metric;
  series: { date: string; value: number }[];
}) {
  const t = useTranslation();
  const { money, si } = useFormatting();
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const positiveGradientId = useId();

  if (!series.length) return <p className="pd-analytics-empty" role="status">{t("No activity for this period.")}</p>;

  const values = series.map(point => point.value);
  const highest = Math.max(0, ...values);
  const lowest = Math.min(0, ...values);
  const roughStep = highest === lowest ? 1 : Math.max((highest - lowest) / 6, metric === "transactions" ? 1 : 0.01);
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const tickStep = magnitude * ([1, 2, 5, 10].find(step => step >= roughStep / magnitude) ?? 10);
  const topTick = highest === lowest ? 1 : Math.ceil(highest / tickStep);
  const bottomTick = Math.floor(lowest / tickStep);
  const ticks = Array.from({ length: topTick - bottomTick + 1 }, (_, index) => (topTick - index) * tickStep);
  const max = topTick * tickStep;
  const min = bottomTick * tickStep;

  const hourly = series[0].date.includes("T");
  const times = series.map(point => Date.parse(point.date + (hourly ? "Z" : "T00:00:00Z")));
  const bucket = hourly ? 3_600_000 : 86_400_000;
  const timeSpan = times[times.length - 1] - times[0] + bucket;
  const locale = si ? "si-LK" : "en-LK";
  const dateFormat = new Intl.DateTimeFormat(locale, hourly
    ? { hour: "numeric", minute: "2-digit", timeZone: "UTC" }
    : { day: "numeric", month: "short", timeZone: "UTC" });
  const axisFormat = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 2 });
  const currency = currencyCode&&currencyCode!=="LKR"?currencyCode:si?"රු.":"Rs.";
  const chartName = metric === "sales" ? t("Net Sales") : t(metric === "profit" ? "Profit" : "Transactions");

  const width = 900;
  const height = 370;
  const left = 98;
  const right = 24;
  const top = 25;
  const plotHeight = 297;
  const plotWidth = width - left - right;
  const yFor = (value: number) => top + (max - value) / (max - min) * plotHeight;
  const zeroY = yFor(0);
  const slotWidth = plotWidth * bucket / timeSpan;
  const barWidth = Math.min(90, slotWidth * 0.64);
  const points = series.map((point, index) => ({
    ...point,
    x: left + (times[index] - times[0]) / timeSpan * plotWidth + slotWidth / 2,
    y: yFor(point.value),
    label: dateFormat.format(times[index]),
  }));
  const labelPositions = new Set<number>();
  let lastLabelX = -Infinity;
  for (const point of points) {
    if (point.x - lastLabelX >= 95) {
      labelPositions.add(point.x);
      lastLabelX = point.x;
    }
  }

  const active = hoverIndex === null ? undefined : points[hoverIndex];
  const tooltipX = active ? Math.max(110, Math.min(active.x, width - 110)) : 0;
  const tooltipY = active ? Math.max(2, Math.min(active.y, zeroY) - 70) : 0;
  const amount = (value: number) => metric === "transactions" ? value.toLocaleString(locale) : currencyCode&&currencyCode!=="LKR"?currencyCode+" "+value.toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2}):money(value);

  return (
    <div className="pd-chart-container">
      <svg className="pd-chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={chartName}
        onPointerLeave={() => setHoverIndex(null)}>
        <defs>
          <linearGradient id={positiveGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop className="pd-chart-gradient-start" offset="0%" stopColor="#40B844" />
            <stop className="pd-chart-gradient-end" offset="100%" stopColor="#17952A" />
          </linearGradient>
        </defs>
        {ticks.map(value => {
          const y = yFor(value);
          return <g key={value}>
            <line x1={left} x2={width - right} y1={y} y2={y}
              stroke={value === 0 ? "#64748b" : "#dfe7ee"} strokeWidth={value === 0 ? 2 : 1} />
            <text x={left - 12} y={y + 5} textAnchor="end" fontSize="15" fill="#475467">
              {metric === "transactions" ? axisFormat.format(value) : `${currency} ${axisFormat.format(value)}`}
            </text>
          </g>;
        })}
        {points.map((point, index) => (
          <g key={point.date}>
            <rect x={point.x - barWidth / 2} y={Math.min(point.y, zeroY)} width={barWidth}
              height={Math.max(1.5, Math.abs(point.y - zeroY))} rx={Math.min(4, barWidth / 2)}
              className={point.value >= 0 && hoverIndex !== index ? "pd-chart-bar-positive" : undefined}
              fill={point.value < 0 ? "#b42318" : hoverIndex === index ? "#004535" : `url(#${positiveGradientId})`} opacity={1}
              onPointerEnter={() => setHoverIndex(index)} onClick={() => setHoverIndex(index)}>
              <title>{`${point.label}: ${amount(point.value)}`}</title>
            </rect>
            {points.length===1&&point.value!==0&&<text x={point.x} y={point.value>0?Math.max(15,point.y-8):Math.min(height-30,point.y+15)} textAnchor="middle" fontSize="13" fontWeight="600" fill="#004535">{amount(point.value)}</text>}
            {labelPositions.has(point.x) && <text x={point.x} y={height - 13} textAnchor="middle" fontSize="13" fill="#344054">{point.label}</text>}
          </g>
        ))}
        {active && (
          <g pointerEvents="none">
            <rect x={tooltipX - 100} y={tooltipY} width="200" height="58" rx="8" fill="#1e293b" />
            <text x={tooltipX} y={tooltipY + 22} textAnchor="middle" fontSize="14" fill="#fff">{active.label}</text>
            <text x={tooltipX} y={tooltipY + 44} textAnchor="middle" fontSize="17" fontWeight="bold" fill="#fff">{amount(active.value)}</text>
          </g>
        )}
      </svg>
    </div>
  );
}

function CategoryChart({ rows,currency }: { rows: DashboardSummary["categorySales"];currency?:string }) {
 const t=useTranslation(),{money}=useFormatting();
 const categories=[...rows].filter(row=>Number.isFinite(Number(row.sales))&&Number(row.sales)!==0).sort((a,b)=>Number(b.sales)-Number(a.sales));
 const total=categories.reduce((sum,row)=>sum+Math.max(0,Number(row.sales)),0);
 const max=Math.max(1,...categories.map(row=>Math.abs(Number(row.sales))));
 if(!categories.length)return <p className="pd-analytics-empty" role="status">{t("No category sales for this period.")}</p>;
 return <div className="pd-refined-categories" role="region" aria-label={t("Sales by Category")} tabIndex={0}>{categories.map(row=>{const value=Number(row.sales);return <div className="pd-category-bar-row" key={row.id??row.name??"uncategorized"}><div className="pd-category-bar-label"><span>{t(row.name??"Uncategorized")}</span><strong><FinancialAmount value={currency&&currency!=="LKR"?currency+" "+value.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2}):money(value)}/></strong></div><div className="pd-category-bar-bottom"><div className="pd-category-track"><div style={{width:Math.abs(value)/max*100+"%",background:value<0?"#b42318":undefined}}/></div><small>{value>=0&&total>0?(value/total*100).toFixed(1)+"%":"—"}</small></div></div>})}</div>;
}

function QuickAction({
  icon,
  label,
  tone,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  tone: string;
  onClick: () => void;
}) {
  const t = useTranslation();
  return (
    <button
      type="button"
      className={`pd-quick-action pd-action-${tone}`}
      onClick={onClick}
    >
      <span className="pd-quick-icon">{icon}</span>
      <span className="pd-quick-label">{tone === "green" ? <>{t("New Sale")} <span className="pd-quick-shortcut">F2</span></> : label}</span>
    </button>
  );
}

function ViewAll({ onClick }: { onClick: () => void }) {
  const t = useTranslation();
  return (
    <button
      type="button"
      className="pd-view-all"
      onClick={onClick}
    >
      {t("View Inventory")}
      <ArrowForwardOutlined fontSize="small" />
    </button>
  );
}

export default function DashboardPage(props: DashboardPageProps) { return <LanguageContext.Provider value={props.language ?? "EN"}><DashboardContent {...props} /></LanguageContext.Provider>; }

function DashboardContent({
  session,
  lastSaleId,
  onNavigate,
}: DashboardPageProps) {
  const t = useTranslation();
  const { money, si } = useFormatting();
  const [metric, setMetric] = useState<Metric>("sales");
  const [stockFilter,setStockFilter]=useState<"all"|"low"|"out">("all");
  const [period, setPeriod] = useState<Period>("today");
  const [notice, setNotice] = useState<string | null>(null);
  const [dashboardTime,setDashboardTime]=useState({from:"",to:""});
  const [appliedRange, setAppliedRange] = useState<{ start: string; end: string } | null>(null);

  const token = session?.token;
  const [scopeResult,setScopeResult]=useState<{token:string;data?:DashboardScope;error?:string}>();
  const [scopeSelection,setScopeSelection]=useState<{token:string;business:string;branch:string}>();
  const scopes=scopeResult&&scopeResult.token===token?scopeResult.data:undefined;
  const scope=scopeSelection?.token===token?scopeSelection:undefined;
  const business=scope?.business??scopes?.currentBusiness??"";
  const branch=scope?.branch??scopes?.currentBranch??"";
  const selectedBusiness=scopes?.businesses.find(b=>b.id===business);
  const scopeReady=!!scopes&&!!business&&!!branch;
  useEffect(()=>{if(!token)return;let active=true;void retailRequest<DashboardScope>("/dashboard/scopes",token).then(data=>{if(!active)return;setScopeResult({token,data});setScopeSelection({token,business:data.businesses.some(b=>b.id===data.currentBusiness)?data.currentBusiness:data.businesses[0]?.id??"",branch:data.businesses.find(b=>b.id===data.currentBusiness)?.branches.some(b=>b.id===data.currentBranch)?data.currentBranch:"all"});},error=>{if(active)setScopeResult({token,error:requestMessage(error)});});return()=>{active=false;};},[token]);
  const { start, end } = reportRange(period, appliedRange);
  const summaryParams=new URLSearchParams({from:start,to:end});if(dashboardTime.from)summaryParams.set("timeFrom",dashboardTime.from);if(dashboardTime.to)summaryParams.set("timeTo",dashboardTime.to);
  const scopeParams=new URLSearchParams({business,branch});
  const summaryPath=`/dashboard/scoped-summary?${scopeParams}&${summaryParams}`;
  const alertsPath=`/dashboard/scoped-alerts?${scopeParams}`;
  const [summary, setSummary] = useState<{ key: string; data?: DashboardSummary; error?: string }>();
  const [alerts, setAlerts] = useState<{ key: string; data?: StockAlert[]; error?: string }>();
  const [refresh, setRefresh] = useState(0);
  const alertsKey = `${token}:${lastSaleId ?? ""}:${refresh}:${alertsPath}`;
  const summaryKey = `${alertsKey}:${summaryPath}`;

  useEffect(() => {
    if (!token||!scopeReady) return;
    let current = true;
    void retailRequest<DashboardSummary>(summaryPath, token).then(
      data => { if (current) setSummary({ key: summaryKey, data }); },
      error => { if (current) setSummary({ key: summaryKey, error: requestMessage(error) }); },
    );
    return () => { current = false; };
  }, [token, summaryPath, summaryKey,scopeReady]);

  useEffect(() => {
    if (!token||!scopeReady) return;
    let current = true;
    void retailRequest<{ stockAlerts: StockAlert[] }>(alertsPath, token).then(
      ({ stockAlerts }) => { if (current) setAlerts({ key: alertsKey, data: stockAlerts }); },
      error => { if (current) setAlerts({ key: alertsKey, error: requestMessage(error) }); },
    );
    return () => { current = false; };
  }, [token, alertsKey,alertsPath,scopeReady]);

  const summaryResult = summary?.key === summaryKey ? summary : undefined;
  const alertResult = alerts?.key === alertsKey ? alerts : undefined;
  const summaryError = scopeResult&&scopeResult.token===token?scopeResult.error??summaryResult?.error:summaryResult?.error;
  const alertError = alertResult?.error;
  const data = summaryResult?.data;
  const netSales = Number(data?.netSales ?? 0);
  const profit = Number(data?.grossProfit ?? 0);
  const revenue = Number(data?.salesRevenue ?? 0);
  const displayMoney=(value:number)=>data?.currency&&data.currency!=="LKR"?data.currency+" "+value.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2}):money(value);
  const showMoney = (value: number) => data && Number.isFinite(value) ? displayMoney(value) : "—";
  const hasProfit=!!data&&data.grossProfit!==""&&Number.isFinite(profit);
  const stockRows=alertResult?.data?.filter(item=>stockFilter==="all"||(stockFilter==="out"?Number(item.available)<=0:Number(item.available)>0))??[];
  const series = (metric==="sales"
    ? (data?.salesByOriginalTime?.length?data.salesByOriginalTime.map(row=>({date:row.bucket,value:Number(row.sales)})):(data?.salesTrend??[]).map(row=>({date:row.date,value:Number(row.sales)})))
    : period==="today"&&data?.hourlyTrend?.length
      ? data.hourlyTrend.map(row=>({date:row.hour,value:Number(row[metric])}))
      : metric==="profit"?(data?.profitTrend??[]).map(row=>({date:row.date,value:Number(row.profit)})):(data?.salesTrend??[]).map(row=>({date:row.date,value:row.transactions})))
    .filter(row=>Number.isFinite(row.value)).sort((a,b)=>a.date.localeCompare(b.date));

  const navigate = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      setNotice(
        si ? "මෙම පිටුව දැනට විවෘත කළ නොහැක." : `Connect your application router to open ${path}.`,
      );
    }
  };

  const stats=[
    {label:t("Net Sales"),value:showMoney(netSales),icon:<PaidOutlined/>,path:"/sales"},
    {label:t("Gross Profit"),value:hasProfit?displayMoney(profit):"—",icon:<TrendingUpOutlined/>,path:"/reports"},
    {label:t("Transactions"),value:data?.transactionCount?.toLocaleString()??"—",icon:<ReceiptLongOutlined/>,path:"/sales"},
    {label:t("Avg. Sale Value"),value:data?.averageSaleValue!=null?showMoney(Number(data.averageSaleValue)):"—",icon:<ReceiptLongOutlined/>,path:"/sales"},
    {label:t("Profit Margin"),value:hasProfit&&revenue>0?(profit/revenue*100).toFixed(1)+"%":"—",icon:<PercentOutlined/>,path:"/reports"},
    {label:t("New Customers"),value:data?.newCustomerCount?.toLocaleString()??"—",icon:<GroupsOutlined/>,path:"/customers"},
  ];
  const unavailableReason=(index:number)=>summaryError?(si?"තොරතුරු ලබාගත නොහැක.":"Unable to load dashboard data."):!data?(si?"තොරතුරු තවම ලබාගෙන නැත.":"Dashboard data is not yet available."):index===4&&hasProfit&&revenue<=0?(si?"ධන විකුණුම් ආදායමක් නොමැති නිසා ලාභ ප්‍රතිශතය ගණනය කළ නොහැක.":"Profit margin requires positive sales revenue."):index===1||index===4?(si?"ලාභ තොරතුරු ලබා ගත නොහැක.":"Profit data is unavailable for this selection."):(si?"මෙම අගය ලබා ගත නොහැක.":"This value is unavailable for this selection.");
  return <div className="pd-dashboard pd-refined"><div className="pd-dashboard-content">
    <header className="pd-refined-toolbar">
      <div className="pd-business-label"><StorefrontOutlined/><span>{si?"ව්‍යාපාර සාරාංශය":"Business Overview"}</span></div>
      <div className="pd-refined-toolbar-actions"><div className="pd-scope-filter pd-scope-business"><BusinessOutlined className="pd-scope-icon" aria-hidden="true"/><PosDropdown aria-label={si?"ව්‍යාපාරය":"Business"} disabled={!scopes} value={business} onChange={e=>{if(token)setScopeSelection({token,business:e.target.value,branch:"all"})}}>{!scopes&&<option value="">{si?"ව්‍යාපාරය":"Business"}</option>}{(scopes?.businesses.length??0)>1&&<option value="all">{si?"සියලු ව්‍යාපාර":"All Businesses"}</option>}{scopes?.businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</PosDropdown></div><div className="pd-scope-filter pd-scope-branch"><StorefrontOutlined className="pd-scope-icon" aria-hidden="true"/><PosDropdown aria-label={si?"ශාඛාව":"Branch"} disabled={!selectedBusiness} value={branch} onChange={e=>{if(token)setScopeSelection({token,business,branch:e.target.value})}}><option value="all">{si?"සියලු ශාඛා":"All Branches"}</option>{selectedBusiness?.branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</PosDropdown></div><PosDateTimeFilter language={si?"SI":"EN"} value={{period,...dateBounds(period,appliedRange?.start,appliedRange?.end),...dashboardTime}} onChange={v=>{setPeriod(v.period as Period);setDashboardTime({from:v.from,to:v.to});setAppliedRange(v.period==="custom"?{start:v.start,end:v.end}:null)}}/><button type="button" className="pd-refined-control" aria-label={si?"යාවත්කාලීන කරන්න":"Refresh dashboard"} onClick={()=>setRefresh(v=>v+1)}><RefreshOutlined/></button></div>
    </header>
    {notice&&<div className="pd-notice" role="status"><span>{notice}</span><button type="button" aria-label={t("Dismiss message")} onClick={()=>setNotice(null)}>×</button></div>}
    {token&&!summaryError&&(!summaryResult||!alertResult)&&<p className="pd-refined-status" role="status">{si?"තොරතුරු පූරණය වෙමින් පවතී…":"Loading dashboard…"}</p>}
    {(summaryError||alertError)&&<div className="pd-notice" role="alert"><span>{[...new Set([summaryError,alertError].filter(Boolean))].join(" · ")}</span><button type="button" onClick={()=>setRefresh(v=>v+1)}>{si?"නැවත උත්සාහ කරන්න":"Retry"}</button></div>}
    <section className="pd-refined-kpis" aria-label={si?"ව්‍යාපාර සාරාංශය":"Business summary"}>
      <div className="pd-refined-kpi-grid">{stats.map((stat,index)=><button key={stat.label} type="button" className={`pd-refined-kpi pd-kpi-${index}`} onClick={()=>navigate(stat.path)} title={stat.value==="—"?unavailableReason(index):stat.value} aria-label={stat.label+": "+(stat.value==="—"?unavailableReason(index):stat.value)}><span className="pd-refined-kpi-label">{stat.icon}{stat.label}</span><strong className={stat.value.startsWith("Rs. -")||stat.value.startsWith("රු. -")||stat.value.startsWith("-")?"negative":""}>{stat.value==="—"?<span aria-hidden="true">—</span>:<FinancialAmount value={stat.value}/>}</strong></button>)}</div>
    </section>
    <section className="pd-refined-quick" aria-labelledby="pd-quick-heading"><h2 id="pd-quick-heading" className="pd-refined-quick-heading"><FlashOnOutlined aria-hidden="true"/>{t("Quick Actions")}</h2><div className="pd-quick-grid">
      <QuickAction icon={<ShoppingCartOutlined/>} label={t("New Sale")} tone="green" onClick={()=>navigate("/pos")}/>
      <QuickAction icon={<AddBoxOutlined/>} label={t("Add Product")} tone="orange" onClick={()=>navigate("/products/new")}/>
      <QuickAction icon={<Inventory2Outlined/>} label={t("Purchase Order")} tone="purple" onClick={()=>navigate("/purchases/new")}/>
      <QuickAction icon={<SwapHorizOutlined/>} label={t("Stock Adjustment")} tone="blue" onClick={()=>navigate("/inventory/adjustments")}/>
      <QuickAction icon={<GroupsOutlined/>} label={t("Add Customer")} tone="teal" onClick={()=>navigate("/customers/new")}/>
      <QuickAction icon={<AssessmentOutlined/>} label={t("View Reports")} tone="pink" onClick={()=>navigate("/reports")}/>
    </div></section>
    <div className="pd-refined-workspace">
      <Panel title={t("Sales Overview")} icon={<AssessmentOutlined/>} className="pd-sales-panel" action={<div className="pd-chart-tabs" role="group" aria-label={t("Sales chart metric")}>{(["sales","transactions","profit"] as Metric[]).map(item=><button type="button" key={item} className={metric===item?"active":""} aria-pressed={metric===item} onClick={()=>setMetric(item)}>{t(item==="sales"?"Net Sales":item==="transactions"?"Transactions":"Profit")}</button>)}</div>}>
        {data&&<SalesChart metric={metric} series={series} currencyCode={data.currency}/>}
      </Panel>
      <div className="pd-refined-right">
        <Panel title={t("Sales by Category")} icon={<LocalOfferOutlined/>} className="pd-category-panel">{data&&<CategoryChart rows={data.categorySales??[]} currency={data.currency}/>}</Panel>
        <Panel title={si?"තොග දැනුම්දීම්":"Stock Alerts"} icon={<WarningAmberOutlined/>} className="pd-stock-panel" action={<ViewAll onClick={()=>navigate("/inventory/low-stock")}/>}>
          <div className="pd-stock-filters" role="group" aria-label={si?"තොග තත්ත්වය":"Stock status"}>{(["all","low","out"] as const).map(value=><button key={value} type="button" className={stockFilter===value?"active":""} aria-pressed={stockFilter===value} onClick={()=>setStockFilter(value)}>{value==="all"?(si?"සියල්ල":"All"):value==="low"?(si?"අඩු තොග":"Low stock"):(si?"තොග අවසන්":"Out of stock")}</button>)}</div>
          <div className="pd-stock-list" role="region" aria-label={t("Low Stock Alerts")} tabIndex={0}>
            {alertResult?.data&&stockRows.length===0&&<div className="pd-analytics-empty pd-stock-empty" role="status">{stockFilter==="all"&&!alertError&&alertResult.data.length===0?<><CheckCircleOutlined aria-hidden="true"/><strong>{si?"තොග දැනුම්දීම් නැත":"No stock alerts"}</strong><span>{si?"තෝරාගත් ව්‍යාපාරය හා ශාඛාව සඳහා තොග දැනුම්දීම් හමු නොවීය.":"No stock alerts for the selected business and branch."}</span></>:<span>{si?"ගැළපෙන තොග දැනුම්දීම් නැත.":"No matching stock alerts."}</span>}</div>}
            {stockRows.map(item=><button type="button" key={item.id} className="pd-stock-row" onClick={()=>navigate("/inventory/low-stock")}>
              <span className="pd-stock-image" aria-hidden="true"><ProductThumbnail id={item.thumbnailId} token={token} fallback="📦"/></span>
              <span className="pd-stock-info"><strong>{item.productName}{item.variantName&&!["default",item.productName.toLowerCase()].includes(item.variantName.toLowerCase())?" "+item.variantName:""}</strong><small>{item.sku} · {item.warehouseName}</small></span>
              <span className={"pd-stock-quantity "+(Number(item.available)<=0?"out":"low")}><strong>{Number(item.available).toLocaleString("en-LK",{maximumFractionDigits:6})}</strong><small>{Number(item.available)<=0?(si?"තොග අවසන්":"Out of stock"):(si?"අඩු තොග":"Low stock")}</small></span>
            </button>)}
          </div>
        </Panel>
      </div>
    </div>
  </div></div>;
}
