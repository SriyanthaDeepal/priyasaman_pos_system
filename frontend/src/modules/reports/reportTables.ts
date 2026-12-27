import type { ReportData, Row } from "./reportData";

export type Column = [field: string, label: string, format?: "money" | "number" | "time" | "label"];
export type ReportTable = { title: string; columns: Column[]; rows: Row[] };

const auditColumns: Column[] = [
  ["date", "Date & Time", "time"], ["actor", "User"], ["terminal", "Terminal"],
  ["action", "Action", "label"], ["reference", "Reference"], ["details", "Details"],
];
const contactColumns: Column[] = [
  ["contact", "Name"], ["debit", "Debit", "money"], ["credit", "Credit", "money"], ["balance", "Closing Balance", "money"],
];
const agingColumns: Column[] = [
  ["contact", "Name"], ["reference", "Reference"], ["due", "Due Date"],
  ["balance", "Outstanding", "money"], ["overdue", "Days Overdue", "number"],
];
const valueColumns: Column[] = [["metric", "Description", "label"], ["amount", "Amount", "money"]];
const line = (metric: string, amount: string | number | null = null, style = "line"): Row => ({ metric, amount, style });
const total = (metric: string, amount: string | number): Row => line(metric, amount, "total");
const group = (metric: string): Row => line(metric, null, "section");
const net = (row: Row) => Number(row.debit) - Number(row.credit);
const cashCodes = new Set(["1110", "1120", "1130"]);

function agingBuckets(rows: Row[]) {
  const buckets = new Map<string, number>([
    ["No Due Date", 0], ["Current", 0], ["1–30 Days", 0], ["31–60 Days", 0], ["61–90 Days", 0], ["Over 90 Days", 0],
  ]);
  for (const row of rows) {
    const days = Number(row.overdue);
    const bucket = row.overdue == null ? "No Due Date" : days === 0 ? "Current" :
      days <= 30 ? "1–30 Days" : days <= 60 ? "31–60 Days" : days <= 90 ? "61–90 Days" : "Over 90 Days";
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + Number(row.balance));
  }
  const rowsByBucket = [...buckets].map(([metric, amount]) => line(metric, amount));
  return [...rowsByBucket, total("Outstanding", rows.reduce((sum, row) => sum + Number(row.balance), 0))];
}

export function reportTables(data: ReportData, section: string, statement: string): ReportTable[] {
  const table = (title: string, columns: Column[], rows: Row[] = []): ReportTable => ({ title, columns, rows });
  const { tables, summary } = data;
  switch (section) {
    case "sales":
      return [
        table("Sales & Profit Analysis", [["metric","Description","label"],["value","Amount","money"]], summary ? [
          {metric:"Gross Sales",value:summary.grossSales??null},{metric:"Discount",value:summary.discount??null},
          {metric:"Returns",value:summary.refunds??null},{metric:"Net Sales",value:summary.netSales},
          {metric:"Sales Revenue (excl. tax)",value:summary.salesRevenue},{metric:"Cost of Goods Sold",value:summary.costOfGoodsSold},
          {metric:"Gross Profit",value:summary.grossProfit},{metric:"Other Expenses",value:summary.otherExpenses??null},
          {metric:"Net Profit",value:summary.netProfit},{metric:"Outstanding Sales Credit",value:summary.outstanding??null},
        ] : []),
        table("Sales Receipts Before Refunds", [["method","Payment Method","label"],["amount","Amount","money"]], summary?.payments),
        table("Outstanding Sales Credit", [["reference","Invoice Number"],["customer","Customer"],["date","Date"],["due","Due Date"],["total","Invoice Total","money"],["creditIssued","Original Credit","money"],["collected","Credit Collected","money"],["creditAdjustment","Credit Adjustments","money"],["outstanding","Outstanding","money"]], tables.creditRows),
        table("Discounts & Returns",valueColumns,summary?[line("Discount",summary.discount??null),line("Returns",summary.refunds??null),line("Discounts & Returns",summary.discount!=null&&summary.refunds!=null?Number(summary.discount)+Number(summary.refunds):null)]:[]),
        table("Sales Comparison", [["metric","Description","label"],["amount","Net Sales","money"]], summary?[{metric:"Previous Range",amount:data.priorSales??null},{metric:"Current Range",amount:summary.netSales}]:[]),
        table("Sales Summary", [
          ["sales", "Net Sales", "money"], ["profit", "Gross Profit", "money"],
          ["count", "Total Invoices", "number"], ["average", "Average Bill", "money"],
        ], summary ? [{ sales: summary.netSales, profit: summary.grossProfit, count: summary.transactionCount, average: summary.averageSaleValue }] : []),
        table("Top Selling Products", [["product", "Product"], ["unit", "Unit"], ["quantity", "Net Quantity Sold", "number"], ["total", "Net Sales", "money"], ["profit", "Gross Profit", "money"]], (tables.products??[]).filter(row=>Number(row.total)>0).sort((a,b)=>Number(b.total)-Number(a.total))),
        table("Least Selling Products", [["product","Product"],["unit","Unit"],["quantity","Net Quantity Sold","number"],["total","Net Sales","money"],["profit","Gross Profit","money"]], (tables.products??[]).filter(row=>Number(row.total)>0).sort((a,b)=>Number(a.total)-Number(b.total))),
        table("Non-moving Products", [["product","Product"],["unit","Unit"],["quantity","Available","number"]], tables.nonMoving),
        table("Sales by Category", [["name", "Category"], ["sales", "Net Sales", "money"]], summary?.categorySales.map(row => ({...row, name:row.name ?? "Uncategorized"}))),
        table("Daily Sales", [["date", "Date"], ["transactions", "Total Invoices", "number"], ["sales", "Net Sales", "money"]], summary?.salesTrend),
      ];
    case "inventory":
      return [
        table("Current Stock", [
          ["product", "Product"], ["sku", "SKU"], ["warehouse", "Warehouse"], ["unit", "Unit"], ["quantity", "On Hand", "number"],
          ["reserved", "Reserved", "number"], ["available", "Available", "number"], ["reorder", "Reorder Level", "number"],
          ["cost", "Average Cost", "money"], ["value", "Stock Value", "money"], ["expiredQuantity", "Expired Quantity", "number"],
        ], tables.stock),
        table("Stock Movements", [["type", "Type", "label"], ["count", "Count", "number"]], tables.movements),
      ];
    case "purchases": {
      const base:Column[]=[["reference","Reference"],["date","Date"],["supplier","Supplier"],...(data.multipleBranches?[["branch","Branch"] as Column]:[])];
      return [
        table("Purchase Orders", [...base, ["warehouse", "Warehouse"], ["expected", "Expected Date"], ["total","Order Value","money"], ["receivedValue","Received Value","money"], ["status","Receiving Status","label"]], tables.orders),
        table("Goods Receipts", [...base, ["warehouse", "Warehouse"], ["value", "Received Value", "money"]], tables.receipts),
        table("Supplier Invoices", [...base, ["due", "Due Date"], ["tax", "Tax", "money"], ["total", "Total", "money"]], tables.invoices),
        table("Purchase Returns", [...base, ["total", "Supplier Credit", "money"]], tables.returns),
      ];
    }
    case "customers":
    case "suppliers":
      return [
        table(section === "customers" ? "Customer Sales Activity" : "Supplier Invoice Activity", [
          ["contact", "Name"], ["count", "Total Invoices", "number"], ["total", section === "customers" ? "Net Sales" : "Invoiced Total", "money"],
        ], tables.activity),
        table(section === "customers" ? "Customer Receivables" : "Supplier Payables", contactColumns, tables.ledger),
      ];
    case "audit":
      return [table("Audit Activity Log", auditColumns, tables.audit)];
    case "financial": {
      if (statement === "Profit & Loss Statement") return [table(statement, [
        ["metric", "Description", "label"],
        ["current", "Current Period", "money"],
        ["previous", "Prior Period", "money"],
      ], tables.profitLoss)];
      if (!summary) return [];
      const amounts = (rows: Row[]) => table(statement, valueColumns, rows);
      const ledger = summary.trialBalance;
      const balances = summary.accountBalances;
      if (statement === "Balance Sheet") {
        const accounts = (type: string, sign: number) => (balances ?? [])
          .filter(row => row.accountType === type).map(row => line(row.name, sign * Number(row.net)));
        const { assets, liabilities, equity, earnings } = summary.balanceSheet;
        return [amounts([
          group("Assets"), ...accounts("ASSET", 1), total("Total Assets", assets),
          group("Liabilities"), ...accounts("LIABILITY", -1), total("Total Liabilities", liabilities),
          group("Equity"), ...accounts("EQUITY", -1),
          line(balances ? "Accumulated Earnings" : "Equity Before Earnings", balances ? earnings : equity),
          ...(!balances ? [line("Accumulated Earnings", earnings)] : []),
          total("Total Equity", Number(equity) + Number(earnings)),
          total("Total Liabilities and Equity", Number(liabilities) + Number(equity) + Number(earnings)),
        ])];
      }
      if (statement === "Cash Flow Statement") {
        const cash = tables.cash;
        const changed = cash.reduce((sum, row) => sum + Number(row.net), 0);
        const closing = balances?.filter(row => cashCodes.has(row.code)).reduce((sum, row) => sum + Number(row.net), 0);
        const ledgerChange = ledger.filter(row => cashCodes.has(String(row.code))).reduce((sum, row) => sum + net(row), 0);
        const activities = [["Operating", "Operating Activities"], ["Investing", "Investing Activities"], ["Financing", "Financing Activities"],
          ["Drawer reconciliation", "Drawer Reconciliation"], ["Transfers", "Other Cash Movements"]];
        const rows = activities.flatMap(([key, label]) => {
          const activity = cash.filter(row => row.activity === key);
          if (!activity.length && (key === "Transfers" || key === "Drawer reconciliation")) return [];
          return [group(label), ...activity.map(row => line(String(row.type), Number(row.net))),
            total("Net Cash Flow", activity.reduce((sum, row) => sum + Number(row.net), 0))];
        });
        if (closing !== undefined && Math.abs(ledgerChange - changed) > 0.00005) {
          rows.push(line("Other Cash Ledger Movements", ledgerChange - changed));
        }
        return [amounts([
          ...rows, group("Cash Reconciliation"), total("Net Change in Cash", closing === undefined ? changed : ledgerChange),
          ...(closing === undefined ? [] : [line("Opening Cash and Bank", closing - ledgerChange), total("Closing Cash and Bank", closing)]),
        ])];
      }
      if (statement === "Trial Balance") {
        const rows: Row[] = balances?.map(row => ({
          ...row, debit: Math.max(0, Number(row.net)), credit: Math.max(0, -Number(row.net)),
        })) ?? ledger;
        return [table(statement, [
          ["code", "Account Code"], ["name", "Account", "label"], ["debit", "Debit", "money"], ["credit", "Credit", "money"],
        ], [...rows, { name: "Total", style: "total",
          debit: rows.reduce((sum, row) => sum + Number(row.debit), 0),
          credit: rows.reduce((sum, row) => sum + Number(row.credit), 0),
        }])];
      }
      return [
        table("Receivables Aging", valueColumns, agingBuckets(tables.receivables)),
        table("Payables Aging", valueColumns, agingBuckets(tables.payables)),
        table("Outstanding Customer Bills", agingColumns, tables.receivables),
        table("Outstanding Supplier Invoices", agingColumns, tables.payables),
      ];
    }
    default: return [];
  }
}

