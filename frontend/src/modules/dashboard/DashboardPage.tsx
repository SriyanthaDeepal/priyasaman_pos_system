import FinancialAmount from "../../components/common/FinancialAmount";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import {
  AddBoxOutlined,
  ArrowForwardOutlined,
  BoltOutlined,
  CalendarTodayOutlined,
  PaidOutlined,
  PercentOutlined,
  TrendingUpOutlined,
  AssessmentOutlined,
  CalendarMonthOutlined,
  KeyboardArrowDownOutlined,
  GroupsOutlined,
  Inventory2Outlined,
  LocalOfferOutlined,
  ReceiptLongOutlined,
  ShoppingCartOutlined,
  SwapHorizOutlined,
  WarningAmberOutlined,
  WbSunnyOutlined,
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
  "Quick Actions": "කෙටි මාර්ග",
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
type Tone = "green" | "orange" | "blue" | "purple";

interface DashboardPageProps {
  language?: "EN" | "SI";
  session?: RetailSession;
  lastSaleId?: string;
  onNavigate?: (path: string) => void;
}

type DashboardSummary = {
  transactionCount: number;
  saleLineCount: number;
  newCustomerCount: number;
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

const categoryColors = ["#4acc2c", "#0789f8", "#ff8500", "#963df0", "#f75b89", "#a3acba"];

function reportRange(period: Period, range: { start: string; end: string } | null) {
  if (period === "custom" && range) return range;
  const end = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo", dateStyle: "short" }).format(new Date());
  const start = new Date(end + "T00:00:00Z");
  if (period === "week") start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  if (period === "month") start.setUTCDate(1);
  return { start: start.toISOString().slice(0, 10), end };
}
const periodOptions: Record<Period, string> = {
  today: "Today",
  week: "This Week",
  month: "This Month",
  custom: "Custom Range",
};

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

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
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

function StatCard({
  label,
  value,

  icon,
  tone,
  onClick,
  destination,
}: {
  label: string;
  value: string;

  icon: ReactNode;
  tone: Tone;
  onClick: () => void;
  destination: string;
}) {
  const t = useTranslation();
  return (
    <button type="button" className={`pd-stat-card pd-stat-${tone}`} onClick={onClick} aria-label={`${label}: ${value}. ${t(`Open ${destination}`)}`} title={t(`Open ${destination}`)}>
      <div className="pd-stat-main">
        <div className="pd-stat-icon">{icon}</div>
        <div className="pd-stat-body">
          <span className="pd-stat-label">{label}</span>
          <strong className="pd-stat-value">{value}</strong>
        </div>
      </div>
    </button>
  );
}

function SalesChart({
  metric,
  series,
}: {
  metric: Metric;
  series: { date: string; value: number }[];
}) {
  const t = useTranslation();
  const { money, si } = useFormatting();
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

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
  const currency = si ? "රු." : "Rs.";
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
  const amount = (value: number) => metric === "transactions" ? value.toLocaleString(locale) : money(value);

  return (
    <div className="pd-chart-container">
      <svg className="pd-chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={chartName}
        onPointerLeave={() => setHoverIndex(null)}>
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
              fill={point.value < 0 ? "#b42318" : "#008e2d"} opacity={hoverIndex === index ? 1 : 0.84}
              onPointerEnter={() => setHoverIndex(index)} onClick={() => setHoverIndex(index)}>
              <title>{`${point.label}: ${amount(point.value)}`}</title>
            </rect>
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

function CategoryChart({ rows }: { rows: DashboardSummary["categorySales"] }) {
  const t = useTranslation();
  const positiveRows = rows.filter(row => Number(row.sales) > 0);
  const total = positiveRows.reduce((sum, row) => sum + Number(row.sales), 0);
  if (total <= 0) return <p className="pd-analytics-empty" role="status">{t("No category sales for this period.")}</p>;
  const categories = positiveRows.map((row, index) => ({
    id: row.id,
    name: row.name ?? "Uncategorized",
    share: Number(row.sales) * 100 / total,
    color: categoryColors[index % categoryColors.length],
  }));
  const gradient = categories
    .map((category, index) => {
      const start = categories
        .slice(0, index)
        .reduce((sum, item) => sum + item.share, 0);

      return `${category.color} ${start}% ${
        start + category.share
      }%`;
    })
    .join(", ");

  return (
    <div className="pd-category-content">
      <div
        className="pd-donut"
        style={{
          background: `conic-gradient(${gradient})`,
        }}
        role="img"
        aria-label={t("Sales by category distribution")}
      >
        <div className="pd-donut-center" aria-hidden="true" />
      </div>

      <div className="pd-category-legend" role="region" aria-label={t("Sales by Category")} tabIndex={categories.length > 3 ? 0 : undefined}>
        {categories.map((category) => (
          <div
            className="pd-legend-row"
            key={category.id ?? "uncategorized"}
          >
            <span
              className="pd-legend-dot"
              style={{ backgroundColor: category.color }}
            />
            <span className="pd-legend-name">
              {t(category.name)}
            </span>
            <strong>{category.share.toFixed(1)}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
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
  const [period, setPeriod] = useState<Period>("today");
  const [notice, setNotice] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draftPeriod, setDraftPeriod] = useState<Period>("today");
  const datePickerRef = useRef<HTMLDivElement>(null);
  const openCustomPicker = () => {
    setDraftPeriod(period);
    setCustomStart(appliedRange?.start ?? "");
    setCustomEnd(appliedRange?.end ?? "");
    setCustomOpen(true);
  };
  const closeCustomPicker = () => setCustomOpen(false);
  useEffect(() => {
    if (!customOpen) return;
    const outside = (event: PointerEvent) => { if (!datePickerRef.current?.contains(event.target as Node)) closeCustomPicker(); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") closeCustomPicker(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [customOpen]);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [appliedRange, setAppliedRange] = useState<{ start: string; end: string } | null>(null);

  const token = session?.token;
  const { start, end } = reportRange(period, appliedRange);
  const summaryPath = period === "today" ? "/dashboard/summary" : `/reports/summary?${new URLSearchParams({ from: start, to: end })}`;
  const [summary, setSummary] = useState<{ key: string; data?: DashboardSummary; error?: string }>();
  const [alerts, setAlerts] = useState<{ key: string; data?: StockAlert[]; error?: string }>();
  const [refresh, setRefresh] = useState(0);
  const alertsKey = `${token}:${lastSaleId ?? ""}:${refresh}`;
  const summaryKey = `${alertsKey}:${summaryPath}`;

  useEffect(() => {
    if (!token) return;
    let current = true;
    void retailRequest<DashboardSummary>(summaryPath, token).then(
      data => { if (current) setSummary({ key: summaryKey, data }); },
      error => { if (current) setSummary({ key: summaryKey, error: requestMessage(error) }); },
    );
    return () => { current = false; };
  }, [token, summaryPath, summaryKey]);

  useEffect(() => {
    if (!token) return;
    let current = true;
    void retailRequest<{ stockAlerts: StockAlert[] }>("/dashboard/alerts", token).then(
      ({ stockAlerts }) => { if (current) setAlerts({ key: alertsKey, data: stockAlerts }); },
      error => { if (current) setAlerts({ key: alertsKey, error: requestMessage(error) }); },
    );
    return () => { current = false; };
  }, [token, alertsKey]);

  const summaryResult = summary?.key === summaryKey ? summary : undefined;
  const alertResult = alerts?.key === alertsKey ? alerts : undefined;
  const summaryError = summaryResult?.error;
  const alertError = alertResult?.error;
  const data = summaryResult?.data;
  const netSales = Number(data?.netSales ?? 0);
  const profit = Number(data?.grossProfit ?? 0);
  const revenue = Number(data?.salesRevenue ?? 0);
  const showMoney = (value: number) => data ? money(value) : "—";
  const series = metric === "sales"
    ? (data?.salesByOriginalTime ?? []).map(row => ({ date: row.bucket, value: Number(row.sales) })).reverse()
    : period === "today"
      ? (data?.hourlyTrend ?? []).map(row => ({ date: row.hour, value: Number(row[metric]) }))
      : metric === "profit"
        ? (data?.profitTrend ?? []).map(row => ({ date: row.date, value: Number(row.profit) })).reverse()
        : (data?.salesTrend ?? []).map(row => ({ date: row.date, value: row.transactions })).reverse();

  const applyDateFilter = () => {
    if (draftPeriod === "custom") {
      if (!customStart || !customEnd || customStart > customEnd) return;
      setAppliedRange({ start: customStart, end: customEnd });
    }
    setPeriod(draftPeriod);
    closeCustomPicker();
  };

  const navigate = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      setNotice(
        si ? "මෙම පිටුව දැනට විවෘත කළ නොහැක." : `Connect your application router to open ${path}.`,
      );
    }
  };

  return (
    <div className="pd-dashboard">
      <div className="pd-dashboard-content">
        {/* WELCOME */}
        <div className="pd-welcome-row">
          <div className="pd-welcome-left">
            <WbSunnyOutlined className="pd-sun-icon" />
            <div>
              <h1>
                {t(greeting())}{session?.fullName ? `, ${session.fullName}` : ""}!
              </h1>
              <p>
                {t("Here's what's happening at Priyasaman POS today.")}
              </p>
            </div>
          </div>

          <div className="pd-date-picker-wrap" ref={datePickerRef}>
            <button type="button" className="pd-date-trigger" aria-expanded={customOpen} aria-haspopup="dialog" onClick={() => customOpen ? closeCustomPicker() : openCustomPicker()}>
              <CalendarMonthOutlined />
              <span>{t(periodOptions[period])}</span>
              <KeyboardArrowDownOutlined className="pd-date-chevron" aria-hidden="true" />
            </button>
            {customOpen && (
              <div className="pd-date-popover" role="dialog" aria-label={t("Dashboard date filter")}>
                <div className="pd-date-popover-heading">{t("Date Filter")}</div>
                <div className="pd-date-presets">
                  {(Object.entries(periodOptions) as [Period, string][]).map(([value, label]) => (
                    <button type="button" key={value} className={draftPeriod === value ? "selected" : ""} onClick={() => {setDraftPeriod(value);if(value!=="custom"){setPeriod(value);closeCustomPicker();}}}>{t(label)}</button>
                  ))}
                </div>
                {draftPeriod === "custom" && (
                  <>
                    <div className="pd-date-section-title"><CalendarMonthOutlined /> {t("Specific date or date range")}</div>
                    <div className="pd-date-inputs">
                      <label><span>{t("From date")}</span><input type="date" value={customStart} max={customEnd || undefined} onChange={(event) => setCustomStart(event.target.value)} /></label>
                      <label><span>{t("To date")}</span><input type="date" value={customEnd} min={customStart || undefined} onChange={(event) => setCustomEnd(event.target.value)} /></label>
                    </div>
                  </>
                )}
                <div className="pd-date-popover-actions">
                  <button type="button" className="pd-date-cancel" onClick={() => { setDraftPeriod(period); setCustomStart(appliedRange?.start ?? ""); setCustomEnd(appliedRange?.end ?? ""); }}>{t("Reset")}</button>
                  <button type="button" className="pd-date-apply" disabled={draftPeriod === "custom" && (!customStart || !customEnd || customStart > customEnd)} onClick={applyDateFilter}>{t("Apply")}</button>
                </div>
              </div>
            )}
            {period === "custom" && appliedRange && <span className="pd-date-range-caption">{appliedRange.start} – {appliedRange.end}</span>}
          </div>
        </div>

        {notice && (
          <div className="pd-notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              aria-label={t("Dismiss message")}
              onClick={() => setNotice(null)}
            >
              ×
            </button>
          </div>
        )}

        {token && (!summaryResult || !alertResult) && <p role="status">{si ? "තොරතුරු පූරණය වෙමින් පවතී…" : "Loading dashboard…"}</p>}
        {(summaryError || alertError) && (
          <div className="pd-notice" role="alert">
            <span>{[...new Set([summaryError, alertError].filter(Boolean))].join(" · ")}</span>
            <button type="button" onClick={() => setRefresh(previous => previous + 1)}>{si ? "නැවත උත්සාහ කරන්න" : "Retry"}</button>
          </div>
        )}

        {/* KPI CARDS */}
        <div className="pd-kpis">
          <StatCard
            label={t(period === "today" ? "Today's Sales" : "Total Sales")}
            onClick={() => navigate("/sales")}
            destination="Sales"
            value={showMoney(netSales)}
            icon={<ShoppingCartOutlined />}
            tone="green"
          />
          <StatCard
            label={t("Transactions")}
            onClick={() => navigate("/sales")}
            destination="Sales"
            value={data?.transactionCount.toLocaleString() ?? "—"}
            icon={<ReceiptLongOutlined />}
            tone="orange"
          />
          <StatCard
            label={si ? "විකුණුම් අයිතම" : "Sale Lines"}
            onClick={() => navigate("/products")}
            destination="Products"
            value={data?.saleLineCount.toLocaleString() ?? "—"}
            icon={<Inventory2Outlined />}
            tone="blue"
          />
          <StatCard
            label={t("New Customers")}
            onClick={() => navigate("/customers")}
            destination="Customers"
            value={data?.newCustomerCount.toLocaleString() ?? "—"}
            icon={<GroupsOutlined />}
            tone="purple"
          />
        </div>

        {/* ROW TWO: QUICK ACTIONS */}
        <div className="pd-action-row">
            <Panel
              title={t("Quick Actions")}
              icon={<BoltOutlined />}
              className="pd-quick-panel"
            >
              <div className="pd-quick-grid">
                <QuickAction
                  icon={<ShoppingCartOutlined />}
                  label="New Sale (F2)"
                  tone="green"
                  onClick={() => navigate("/pos")}
                />
                <QuickAction
                  icon={<AddBoxOutlined />}
                  label={t("Add Product")}
                  tone="orange"
                  onClick={() => navigate("/products/new")}
                />
                <QuickAction
                  icon={<Inventory2Outlined />}
                  label={t("Purchase Order")}
                  tone="purple"
                  onClick={() => navigate("/purchases/new")}
                />
                <QuickAction
                  icon={<SwapHorizOutlined />}
                  label={t("Stock Adjustment")}
                  tone="blue"
                  onClick={() =>
                    navigate("/inventory/adjustments")
                  }
                />
                <QuickAction
                  icon={<GroupsOutlined />}
                  label={t("Add Customer")}
                  tone="teal"
                  onClick={() => navigate("/customers/new")}
                />
                <QuickAction
                  icon={<AssessmentOutlined />}
                  label={t("View Reports")}
                  tone="pink"
                  onClick={() => navigate("/reports")}
                />
              </div>
            </Panel>

        </div>

        {/* ROW THREE: SUMMARY AND STOCK ALERTS */}
        <div className="pd-insights-row">
            <Panel
              title={period === "today" ? t("Today's Summary") : si ? "තෝරාගත් කාලයේ සාරාංශය" : "Selected Period Summary"}
              icon={<CalendarTodayOutlined />}
              className="pd-summary-panel"
            >
              <div className="pd-summary-list">
                <div className="pd-summary-row">
                  <span className="pd-summary-icon pd-summary-icon-sales"><PaidOutlined /></span>
                  <span className="pd-summary-details"><small>{t("Net Sales")}</small><strong><FinancialAmount value={String(showMoney(netSales))}/></strong></span>
                </div>
                <div className="pd-summary-row">
                  <span className="pd-summary-icon pd-summary-icon-profit"><TrendingUpOutlined /></span>
                  <span className="pd-summary-details"><small>{t("Gross Profit")}</small><strong><FinancialAmount value={String(showMoney(profit))}/></strong></span>
                </div>
                <div className="pd-summary-row">
                  <span className="pd-summary-icon pd-summary-icon-margin"><PercentOutlined /></span>
                  <span className="pd-summary-details"><small>{t("Profit Margin")}</small><strong>{data && revenue > 0 ? `${(profit / revenue * 100).toFixed(1)}%` : "—"}</strong></span>
                </div>
                <div className="pd-summary-row">
                  <span className="pd-summary-icon pd-summary-icon-average"><ReceiptLongOutlined /></span>
                  <span className="pd-summary-details"><small>{t("Avg. Sale Value")}</small><strong><FinancialAmount value={String(showMoney(Number(data?.averageSaleValue ?? 0)))}/></strong></span>
                </div>
              </div>
            </Panel>
          <Panel
            title={t("Low Stock Alerts")}
            icon={<WarningAmberOutlined />}
            className="pd-stock-panel"
            action={
              <ViewAll
                onClick={() =>
                  navigate("/inventory/low-stock")
                }
              />
            }
          >
            <div className="pd-stock-list" role="region" aria-label={t("Low Stock Alerts")} tabIndex={0}>
              {alertResult?.data?.length === 0 && <p>{si ? "අඩු තොග දැනුම්දීම් නැත." : "No low stock alerts."}</p>}
              {alertResult?.data?.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="pd-stock-row"
                  onClick={() =>
                    navigate("/inventory/low-stock")
                  }
                >
                  <span
                    className="pd-stock-image"
                    aria-hidden="true"
                  >
                    <ProductThumbnail id={item.thumbnailId} token={token} fallback="📦" />
                  </span>
                  <span className="pd-stock-info">
                    <strong>{item.productName}{item.variantName && !["default", item.productName.toLowerCase()].includes(item.variantName.toLowerCase()) ? ` ${item.variantName}` : ""}</strong>
                    <small>{item.sku} · {item.warehouseName}</small>
                  </span>
                  <span className={`pd-stock-quantity ${Number(item.available) <= 0 ? "out" : Number(item.available) <= Number(item.reorderLevel ?? 0) ? "low" : ""}`}>
                    {Number(item.available).toLocaleString("en-LK", { maximumFractionDigits: 6 })} {si ? "ඉතිරි" : "left"}
                  </span>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        {/* ROW FOUR: ANALYTICS */}
        <div className="pd-analytics-row">
            <Panel
              title={t("Sales Overview")}
              icon={<AssessmentOutlined />}
              className="pd-sales-panel"
              action={
                <div
                  className="pd-chart-tabs"
                  role="group"
                  aria-label={t("Sales chart metric")}
                >
                  {(
                    ["sales", "transactions", "profit"] as Metric[]
                  ).map((item) => (
                    <button
                      type="button"
                      key={item}
                      className={
                        metric === item ? "active" : ""
                      }
                      aria-pressed={metric === item}
                      onClick={() => setMetric(item)}
                    >
                      {t(item === "sales" ? "Net Sales" : item === "transactions" ? "Transactions" : "Profit")}
                    </button>
                  ))}
                </div>
              }
            >
              {data && <SalesChart
                metric={metric}
                series={series}
              />}
            </Panel>

            <Panel
              title={t("Sales by Category")}
              icon={<LocalOfferOutlined />}
              className="pd-category-panel"
            >
              {data && <CategoryChart rows={data.categorySales} />}
            </Panel>
        </div>
      </div>
    </div>
  );
}
