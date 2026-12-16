import { retailRequest } from "../../retailApi";

export type Row = Record<string, string | number | null>;
type Details = {
  businessName: string;
  branchName: string;
  currency: string;
  timezone: string;
  today: string;
  range: { from: string | null; to: string };
  priorRange?: { from: string; to: string } | null;
  tables: Record<string, Row[]>;
};

export type Summary = {
  netSales: string;
  transactionCount: number;
  averageSaleValue: string;
  grossProfit: string;
  salesRevenue: string;
  salesTrend: { date: string; sales: string; transactions: number }[];
  hourlyTrend?: { hour: string; sales: string; transactions: number; profit: string }[];
  categorySales: { name: string | null; sales: string }[];
  revenue: string;
  expenses: string;
  costOfGoodsSold: string;
  netProfit: string;
  balanceSheet: { assets: string; liabilities: string; equity: string; earnings: string };
  accountBalances?: { code: string; name: string; accountType: string; net: string }[];
  trialBalance: Row[];
};

export async function loadReport(token: string, section: string, period: string, from: string, to: string,timeFrom="",timeTo="") {
  const query = new URLSearchParams({ section, period });
  if (period === "custom") {
    query.set("from", from);
    query.set("to", to);
  }
  if(timeFrom)query.set("timeFrom",timeFrom);
  if(timeTo)query.set("timeTo",timeTo);
  const details = await retailRequest<Details>(`/reports/details?${query}`, token);
  let summary: Summary | undefined;
  if (section === "sales" || section === "financial") {
    const range = new URLSearchParams({ to: details.range.to });
    if (details.range.from) range.set("from", details.range.from);
    if(timeFrom)range.set("timeFrom",timeFrom);
    if(timeTo)range.set("timeTo",timeTo);
    summary = await retailRequest<Summary>(`/reports/summary?${range}`, token);
  }
  return { ...details, summary };
}

export type ReportData = Awaited<ReturnType<typeof loadReport>>;
