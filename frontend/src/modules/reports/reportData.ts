import { retailRequest } from "../../retailApi";

export type Row = Record<string, string | number | null>;
type Details = {
  businessName: string;
  branchName: string;
  warehouseName?: string | null;
  multipleBranches?: boolean;
  expiryTracked?: boolean | null;
  currency: string;
  timezone: string;
  today: string;
  range: { from: string | null; to: string };
  priorSales?: string | null;
  priorRange?: { from: string; to: string } | null;
  tables: Record<string, Row[]>;
};

export type Summary = {
  netSales: string;
  grossSales?: string;
  discount?: string;
  refunds?: string;
  otherExpenses?: string;
  outstanding?: string;
  payments?: {method:string;amount:string}[];
  transactionCount: number;
  saleLineCount?: number;
  loyaltyActivity?: {members:number;bills:number;sales:string};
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

export type SalesScopes={businesses:{id:string;name:string;currency:string;branches:{id:string;name:string;terminals:{id:string;code:string;name:string}[]}[]}[];currentBusiness:string;currentBranch:string};
export type SalesScope={business:string;branch:string;terminal:string};
export type ComparisonMode="monthly"|"yearly"|"business"|"branch"|"terminal";
export type SalesComparison={mode:ComparisonMode;currency:string;range:{from:string;to:string};points:{label:string;value:string}[];excludedBusinesses:number};
export async function loadSalesComparison(token:string,mode:ComparisonMode,from:string,to:string,scope:SalesScope){
  const query=new URLSearchParams({section:"sales",period:"custom",mode,from,to,business:scope.business,branch:scope.branch,terminal:scope.terminal});
  return retailRequest<SalesComparison>(`/reports/sales-comparison?${query}`,token);
}

export type InventoryScopes={businesses:{id:string;name:string;currency:string;branches:{id:string;name:string;warehouses:{id:string;name:string}[]}[]}[];currentBusiness:string;currentBranch:string};
export type PurchaseScopes={businesses:{id:string;name:string;currency:string;branches:{id:string;name:string}[]}[];currentBusiness:string;currentBranch:string};
export type PurchaseScope={business:string;branch:string};
export async function loadPurchaseScopes(token:string){return retailRequest<PurchaseScopes>("/reports/purchase-scopes",token);}
export type InventoryScope={business:string;branch:string;warehouse:string};
export async function loadInventoryScopes(token:string){return retailRequest<InventoryScopes>("/reports/inventory-scopes",token);}
export async function loadSalesScopes(token:string){return retailRequest<SalesScopes>("/reports/sales-scopes",token);}
export async function loadReport(token: string, section: string, period: string, from: string, to: string,timeFrom="",timeTo="",scope?:SalesScope,inventoryScope?:InventoryScope,purchaseScope?:PurchaseScope) {
  const query = new URLSearchParams({ section, period });
  if (period === "custom") {
    query.set("from", from);
    query.set("to", to);
  }
  if(timeFrom)query.set("timeFrom",timeFrom);
  if(timeTo)query.set("timeTo",timeTo);
  if(section==="sales"){
    if(scope){query.set("business",scope.business);query.set("branch",scope.branch);query.set("terminal",scope.terminal);}
    return retailRequest<Details & {summary:Summary}>(`/reports/sales-overview?${query}`,token);
  }
  if(section==="inventory"&&inventoryScope){
    query.set("business",inventoryScope.business);query.set("branch",inventoryScope.branch);query.set("warehouse",inventoryScope.warehouse);
  }
  if(section==="purchases"&&purchaseScope){query.set("business",purchaseScope.business);query.set("branch",purchaseScope.branch);}
  const details = await retailRequest<Details>(`/reports/${section==="inventory"&&inventoryScope?"inventory-overview":section==="purchases"&&purchaseScope?"purchase-overview":"details"}?${query}`, token);
  let summary: Summary | undefined;
  if (section === "financial") {
    const range = new URLSearchParams({ to: details.range.to });
    if (details.range.from) range.set("from", details.range.from);
    if(timeFrom)range.set("timeFrom",timeFrom);
    if(timeTo)range.set("timeTo",timeTo);
    summary = await retailRequest<Summary>(`/reports/summary?${range}`, token);
  }
  return { ...details, summary };
}

export type ReportData = Awaited<ReturnType<typeof loadReport>>;


