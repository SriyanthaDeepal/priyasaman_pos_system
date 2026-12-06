import BusinessDocumentHeader from "../../components/common/BusinessDocumentHeader";
import { documentBusiness } from "../settings/businessProfile";
import PosDropdown from "../../components/common/PosDropdown";
import PrintButton from "../../components/common/PrintButton/PrintButton";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useId, useRef, useState } from "react";
import { AssessmentOutlined, CalendarMonthOutlined, FactCheckOutlined, HighlightOffOutlined, InventoryOutlined, KeyboardArrowDownOutlined, WarningAmberOutlined } from "@mui/icons-material";
import { requestMessage } from "../../retailApi";
import { loadReport, type ReportData, type Summary } from "./reportData";
import { reportTables } from "./reportTables";
import { auditRow } from "./auditPresentation";
import "./ReportsPage.css";

type Tab = "Sales Report"|"Inventory Report"|"Purchase Report"|"Customer Report"|"Supplier Report"|"Financial Statements"|"Audit Reports";
type Period = "today"|"week"|"month"|"last"|"all"|"custom";
const tabs:Tab[]=["Sales Report","Inventory Report","Purchase Report","Customer Report","Supplier Report","Financial Statements","Audit Reports"];
const tabIcons=["🛒","📦","🚚","👥","🏪","📑","🛡️"];
const sectionKeys = ["sales", "inventory", "purchases", "customers", "suppliers", "financial", "audit"] as const;
const statements = ["Profit & Loss Statement", "Balance Sheet", "Cash Flow Statement", "Trial Balance", "Receivables & Payables Aging"];
const reportLabels: Record<string,string> = {
  "Cash & Expenses": "මුදල් හා වියදම්",
  "Accounting": "ගිණුම්කරණය",
  "Administration": "පරිපාලනය",
  "Customers": "පාරිභෝගිකයන්",
  "Print": "මුද්‍රණය කරන්න",
  "Currency": "මුදල් ඒකකය",
  "As at": "දිනට",
  "For the period": "කාල සීමාව",
  "Through": "දින දක්වා",
  "Description": "විස්තරය",
  "Amount": "මුදල",
  "Trading Results": "වෙළෙඳ ප්‍රතිඵල",
  "Sales Revenue": "විකුණුම් ආදායම",
  "Sales Returns": "විකුණුම් ආපසු භාර ගැනීම්",
  "Sales Discounts": "විකුණුම් වට්ටම්",
  "Net Sales Revenue": "ශුද්ධ විකුණුම් ආදායම",
  "Cost of Goods Sold": "විකුණූ භාණ්ඩවල පිරිවැය",
  "Other Income": "වෙනත් ආදායම්",
  "Total Other Income": "මුළු වෙනත් ආදායම්",
  "Operating Expenses": "මෙහෙයුම් වියදම්",
  "Total Operating Expenses": "මුළු මෙහෙයුම් වියදම්",
  "Net Profit / (Loss)": "ශුද්ධ ලාභය / (අලාභය)",
  "Profit Before Income Tax": "ආදායම් බද්දට පෙර ලාභය",
  "Income Tax Expense": "ආදායම් බදු වියදම",
  "Current Period": "වත්මන් කාල සීමාව",
  "Prior Period": "පෙර කාල සීමාව",
  "No comparable prior period": "සැසඳිය හැකි පෙර කාල සීමාවක් නැත",
  "Assets": "වත්කම්",
  "Total Assets": "මුළු වත්කම්",
  "Liabilities": "වගකීම්",
  "Total Liabilities": "මුළු වගකීම්",
  "Equity": "හිමිකම",
  "Total Equity": "මුළු හිමිකම",
  "Accumulated Earnings": "සමුච්චිත ඉපැයීම්",
  "Total Liabilities and Equity": "මුළු වගකීම් සහ හිමිකම",
  "Operating Activities": "මෙහෙයුම් කටයුතු",
  "Investing Activities": "ආයෝජන කටයුතු",
  "Financing Activities": "මූල්‍යකරණ කටයුතු",
  "Drawer Reconciliation": "මුදල් ලාච්චු සැසඳීම",
  "Cash Reconciliation": "මුදල් ශේෂ සැසඳීම",
  "Other Cash Movements": "වෙනත් මුදල් වෙනස්වීම්",
  "Other Cash Ledger Movements": "වෙනත් ලෙජර් මුදල් වෙනස්වීම්",
  "Net Change in Cash": "මුදල්වල ශුද්ධ වෙනස",
  "Opening Cash and Bank": "ආරම්භක මුදල් හා බැංකු ශේෂය",
  "Closing Cash and Bank": "අවසන් මුදල් හා බැංකු ශේෂය",
  "Account Code": "ගිණුම් කේතය",
  "Account": "ගිණුම",
  "Expected Cash": "අපේක්ෂිත මුදල",
  "Counted Cash": "ගණන් කළ මුදල",
  "Variance": "වෙනස",
  "Subtotal": "උප එකතුව",
  "Final Total": "අවසාන එකතුව",
  "Customer request": "පාරිභෝගිකයාගේ ඉල්ලීම",
  "Wrong item": "වැරදි භාණ්ඩයක්",
  "Damaged": "හානි වූ",
  "Defective": "දෝෂ සහිත",
  "New Stock Purchase": "අලුතින් තොග මිලදී ගැනීම",
  "Expired Goods": "කල් ඉකුත් වූ භාණ්ඩ",
  "Damaged Goods": "හානි වූ භාණ්ඩ",
  "Stock Count Correction": "ගණන් කළ තොගයට අනුව නිවැරදි කිරීම",
  "Main warehouse": "ප්‍රධාන ගබඩාව",
  "System Administrator": "පද්ධති පරිපාලක",
  "Priyasaman Store": "ප්‍රියසමන් වෙළඳසැල",
  "Credit Enabled": "ණය සක්‍රියයි",
  "Credit Disabled": "ණය අක්‍රියයි",
  "Role updated": "භූමිකාව යාවත්කාලීන කළා",
  "Cash register": "මුදල් ලාච්චුව",
  "Business cash": "ව්‍යාපාරික මුදල්",
  "Bank": "බැංකුව",
  "Receivables": "ලැබිය යුතු මුදල්",
  "Inventory": "තොග",
  "Payables": "ගෙවිය යුතු මුදල්",
  "Capital": "ප්‍රාග්ධනය",
  "Drawings": "හිමිකරු ලබාගැනීම්",
  "Sales": "විකුණුම්",
  "Cost of goods sold": "විකුණූ භාණ්ඩවල පිරිවැය",
  "Operating expenses": "මෙහෙයුම් වියදම්",
  "Other income": "වෙනත් ආදායම්",
  "Cash overages": "මුදල් අතිරික්ත",
  "Cash shortages": "මුදල් හිඟ",
  "Digital payment clearing": "ඩිජිටල් ගෙවීම් නිෂ්කාශනය",
  "Cheques receivable": "ලැබිය යුතු චෙක්පත්",
  "Goods received not invoiced": "බිල්පත් නොලැබුණු භාණ්ඩ ලැබීම්",
  "Recoverable input tax": "අයකරගත හැකි යෙදවුම් බදු",
  "Output tax payable": "ගෙවිය යුතු නිමැවුම් බදු",
  "Retained earnings": "රඳවාගත් ඉපැයීම්",
  "Inventory losses": "තොග අලාභ",
  "Payment processing fees": "ගෙවීම් සැකසුම් ගාස්තු",
  "SALE": "විකිණීම්",
  "SALES RETURN": "විකුණුම් ආපසු භාර ගැනීම්",
  "SALE CANCEL": "විකුණුම් අවලංගු කිරීම්",
  "EXCHANGE": "භාණ්ඩ මාරු",
  "PAYMENT": "ගෙවීම්",
  "SUPPLIER INVOICE": "සැපයුම්කරු බිල්පත්",
  "EXPENSE": "වියදම්",
  "OWNER DRAWING": "හිමිකරු මුදල් ලබා ගැනීම්",
  "CASH CLOSE": "ලාච්චු වෙනස්කම්",
  "FUND TRANSFER": "අරමුදල් මාරු",
  "CHEQUE CLEAR": "චෙක්පත් නිෂ්කාශනය",
  "CHEQUE RETURN": "ආපසු ලැබුණු චෙක්පත්",
  "Loading report…": "වාර්තාව පූරණය වෙමින් පවතී…",
  "Report exported.": "වාර්තාව අපනයනය කළා.",
  "No records for this report.": "මෙම වාර්තාව සඳහා වාර්තාගත දත්ත නැත.",
  "Search report": "වාර්තාව සොයන්න",
  "All Actions": "සියලු ක්‍රියා",
  "Audit Activity Log": "විගණන ක්‍රියා සටහන",
  "Terminal": "පර්යන්තය",
  "Details": "විස්තර",
  "Manual discount": "අතින් යෙදූ වට්ටම",
  "Sale returned": "භාණ්ඩ ආපසු භාර ගැනීම",
  "Sale exchanged": "භාණ්ඩ මාරු කිරීම",
  "Sale voided": "බිල්පත අවලංගු කිරීම",
  "Stock adjustment": "තොග යාවත්කාලීන කිරීම",
  "Stock count variance": "ගණන් කළ තොග වෙනස",
  "Drawer variance": "මුදල් ලාච්චු වෙනස",
  "Owner withdrawal": "හිමිකරු මුදල් ලබා ගැනීම",
  "Customer credit changed": "පාරිභෝගික ණය සැකසුම් වෙනස් කිරීම",
  "User access changed": "පරිශීලක අවසර වෙනස් කිරීම",
  "Day end finalized": "දින අවසානය තහවුරු කිරීම",
  "Payment reversed": "ගෙවීම ආපසු හැරවීම",
  "Posting reversed": "ගනුදෙනු සටහන ආපසු හැරවීම",
  "Net Sales": "ශුද්ධ විකුණුම්",
  "Average Bill": "සාමාන්‍ය බිල් අගය",
  "Daily Sales": "දෛනික විකුණුම්",
  "Sales Summary": "විකුණුම් සාරාංශය",
  "Sales by Category": "කාණ්ඩ අනුව විකුණුම්",
  "Top Selling Products": "වැඩිම විකුණුම් ඇති භාණ්ඩ",
  "Net Quantity Sold": "ශුද්ධ විකුණුම් ප්‍රමාණය",
  "Current Stock": "දැනට ඇති තොග",
  "Stock Movements": "තොග වෙනස්වීම්",
  "Stock Value": "තොග වටිනාකම",
  "Stock Lines": "තොග පේළි",
  "Low Stock": "තොග අඩු",
  "Out of Stock": "තොග අවසන්",
  "On Hand": "දැනට ඇති තොග",
  "Reserved": "වෙන් කළ තොග",
  "Available": "ලබා ගත හැකි තොග",
  "Reorder Level": "නැවත ඇණවුම් මට්ටම",
  "Average Cost": "සාමාන්‍ය පිරිවැය",
  "Warehouse": "ගබඩාව",
  "Purchase Orders": "මිලදී ගැනීමේ ඇණවුම්",
  "Goods Receipts": "භාණ්ඩ ලැබීම්",
  "Supplier Invoices": "සැපයුම්කරු බිල්පත්",
  "Purchase Returns": "සැපයුම්කරුට ආපසු යැවීම්",
  "Customer Sales Activity": "පාරිභෝගික විකුණුම්",
  "Supplier Invoice Activity": "සැපයුම්කරු බිල්පත් ක්‍රියාකාරකම්",
  "Customer Receivables": "පාරිභෝගිකයන්ගෙන් ලැබිය යුතු මුදල්",
  "Supplier Payables": "සැපයුම්කරුවන්ට ගෙවිය යුතු මුදල්",
  "Closing Balance": "අවසන් ශේෂය",
  "Current invoice aging as of": "දින අනුව හිඟ බිල්පත්",
  "Stock balances as of": "දිනට තොග ශේෂ",
  "Days Overdue": "ප්‍රමාද දින",
  "Due Date": "ගෙවිය යුතු දිනය",
  "Outstanding": "හිඟ මුදල",
  "Debit": "හර",
  "Credit": "බැර",
  "Received": "ලැබුණු මුදල",
  "Paid": "ගෙවූ මුදල",
  "Net Cash Flow": "ශුද්ධ මුදල් ප්‍රවාහය",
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
  "Search user, action, reference...": "පරිශීලකයා, ක්‍රියාව හෝ යොමු අංකය අනුව සොයන්න...",
  "All Modules": "සියලු අංශ",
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
  "Supplier payment recorded": "සැපයුම්කරුට ගෙවීම සටහන් කරන ලදී",
  "No matching audit events.": "ගැළපෙන විගණන සටහන් හමු නොවීය.",
  "Report Period": "වාර්තා කාල සීමාව",
  "Report Type": "වාර්තා වර්ගය",
  "Data Source": "දත්ත මූලාශ්‍රය",
  "Demo": "ආදර්ශ දත්ත",
  "Refresh Report": "වාර්තාව යාවත්කාලීන කරන්න",
  "Financial statements require reconciled ledger data before they can be exported.": "මූල්‍ය ප්‍රකාශන ලබා ගැනීමට පෙර ගිණුම් ශේෂ සසඳා තහවුරු කළ යුතුය.",
  "Financial statement generation is unavailable until accounting records are connected and reconciled.": "ගිණුම් වාර්තා සම්බන්ධ කර ශේෂ තහවුරු කරන තෙක් මූල්‍ය ප්‍රකාශන සකස් කළ නොහැක.",
  "Report data integration is not yet configured.": "වාර්තා සඳහා දත්ත සම්බන්ධ කිරීම තවම සකස් කර නැත.",
};
export default function ReportsPage({token,onNotice,language="EN"}:{token:string;language?:"EN"|"SI";onNotice:(message:string)=>void}) {
 const tr=(v:string)=>language==='SI'?(reportLabels[v]??v):v;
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
 const auditDetailsGroup = useId();
 const [auditModule, setAuditModule] = useState("");
 const [auditRisk, setAuditRisk] = useState("");
 const [statement,setStatement]=useState("Profit & Loss Statement");
 const openDatePicker=()=>{setDraftPeriod(period);setDraftFrom(customFrom);setDraftTo(customTo);setDateMenuOpen(true)};
 const closeDatePicker=()=>setDateMenuOpen(false);
 const invalidDraft=draftPeriod==="custom"&&(!draftFrom||!draftTo||draftTo<draftFrom);
 const applyDatePicker=()=>{if(invalidDraft)return;setPeriod(draftPeriod);setCustomFrom(draftFrom);setCustomTo(draftTo);closeDatePicker()};
 useEffect(()=>{if(!dateMenuOpen)return;const outside=(event:PointerEvent)=>{if(!datePickerRef.current?.contains(event.target as Node))closeDatePicker()};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")closeDatePicker()};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape)}},[dateMenuOpen]);
 const dateLabel={today:"Today",week:"This Week",month:"This Month",last:"Last Month",all:"All Time",custom:customFrom&&customTo?`${customFrom} – ${customTo}`:"Custom Range"}[period];

 const section = sectionKeys[tabs.indexOf(tab)];
 const [revision, setRevision] = useState(0);
 const [result, setResult] = useState<{ key: string; data?: ReportData; error?: string }>();
 const requestKey = JSON.stringify([section, period, customFrom, customTo, revision]);
 useEffect(() => {
   let active = true;
   void loadReport(token, section, period, customFrom, customTo)
     .then(data => { if (active) setResult({ key: requestKey, data }); })
     .catch(error => { if (active) setResult({ key: requestKey, error: requestMessage(error) }); });
   return () => { active = false; };
 }, [token, section, period, customFrom, customTo, revision, requestKey]);
 const data = result?.key === requestKey ? result.data : undefined;
 const error = result?.key === requestKey ? result.error : undefined;
 const money = (value: number) => {
   const currency = data?.currency ?? "LKR";
   const amount = Math.abs(value).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
   const formatted = (currency === "LKR" ? language === "SI" ? "රු." : "Rs." : currency) + " " + amount;
   return value < 0 ? "(" + formatted + ")" : formatted;
 };
 const format = (value: string | number | null | undefined, kind?: string) => {
   if (value == null || value === "") return "—";
   if (kind === "money") return money(Number(value));
   if (kind === "number") return Number(value).toLocaleString("en-LK", { maximumFractionDigits: 6 });
   if (kind === "time") return new Intl.DateTimeFormat(language === "SI" ? "si-LK" : "en-LK", {
     day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: data?.timezone,
   }).format(new Date(String(value)));
   if (kind === "label") return tr(String(value).replaceAll("_", " "));
   return String(value);
 };
 const reportSections = data ? reportTables(data, section, statement) : [];
 const search = query.trim().toLowerCase();
 const auditEvents = section === "audit" ? (data?.tables.audit ?? []).map(row => auditRow(row, tr, money)) : [];
 const visibleTables = reportSections.map(table => ({ ...table,
   rows: (section === "audit" ? auditEvents : table.rows).filter(row => {
   if (section === "audit" && ((auditModule && row.module !== auditModule) || (auditRisk && row.risk !== auditRisk))) return false;
   if (!search) return true;
   const value = [...table.columns.map(([field,,kind]) => format(row[field], kind)),
     ...(section === "audit" ? [tr(String(row.module)), tr(String(row.risk))] : [])].join(" ");
   return value.toLowerCase().includes(search) || matchesSinglish(search, value);
 }) }));
 const reportTitle = section === "financial" ? statement : tab;
 const isProfitLoss = section === "financial" && statement === statements[0];
 const asOf = section === "financial" && (statement === statements[1] || statement === statements[3] || statement === statements[4]);
 const reportDates = data && (asOf
   ? tr("As at") + " " + (statement === statements[4] ? data.today : data.range.to)
   : data.range.from ? tr("For the period") + " " + data.range.from + " – " + data.range.to : tr("Through") + " " + data.range.to);
 const business = documentBusiness(data ? tr(data.businessName) : "");
 const masthead = data && <header className="rpt-document-heading">
   <BusinessDocumentHeader business={business} language={language} />
   {data.branchName && <div>{tr(data.branchName)}</div>}
   <h2>{tr(reportTitle)}</h2>
   <p>{reportDates} · {tr("Currency")} {data.currency}</p>
   {isProfitLoss && <p>{data.priorRange
     ? tr("Prior Period") + " " + data.priorRange.from + " – " + data.priorRange.to
     : tr("No comparable prior period")}</p>}
 </header>;
 const tables = visibleTables.map(table => <section className="rpt-document-section" key={table.title}>
   {table.title !== reportTitle && <h3>{tr(table.title)}</h3>}
   {table.rows.length ? <div className="rpt-table-scroll rpt-live-table" tabIndex={0} aria-label={tr(table.title)}>
     <table><thead><tr>{table.columns.map(([field,label,kind]) => <th className={kind === "money" || kind === "number" ? "rpt-number" : undefined}
       key={field}>{tr(label)}</th>)}</tr></thead>
     <tbody>{table.rows.map((row,index) => row.style === "section"
       ? <tr className="rpt-ledger-section" key={index}><th scope="rowgroup" colSpan={table.columns.length}>{tr(String(row.metric))}</th></tr>
       : <tr className={row.style === "total" ? "rpt-ledger-total" : undefined} key={index}>{table.columns.map(([field,,kind]) => <td
         className={kind === "money" || kind === "number" ? "rpt-number" : undefined} key={field}>{format(row[field],kind)}</td>)}</tr>)}</tbody></table>
   </div> : <p>{tr("No records for this report.")}</p>}
 </section>);
 const printContent = data && <article className="rpt-print">
   <style>{`
     .rpt-print { font: 11px/1.4 "Noto Sans Sinhala", "Nirmala UI", Arial, sans-serif; }
     .rpt-print section { margin-top: 16px; }
     .rpt-print table { width: 100%; border-collapse: collapse; }
     .rpt-print th, .rpt-print td { padding: 5px; border-bottom: 1px solid #bbb; text-align: left; overflow-wrap: anywhere; }
     .rpt-print thead th { background: #ecf1f5; }
     .rpt-print .rpt-number { text-align: right; white-space: nowrap; }
     .rpt-print thead { display: table-header-group; }
     .rpt-print tr { break-inside: avoid; }
     .rpt-print .rpt-document-heading { text-align: center; border-bottom: 1px solid #444; padding-bottom: 8px; }
     .rpt-print .rpt-document-heading h2, .rpt-print .rpt-document-heading p { margin: 4px 0; }
     .rpt-print .rpt-document-company { font-weight: 700; font-size: 15px; }
     .rpt-print .rpt-ledger-total td { border-top: 1px solid #444; font-weight: 700; }
     .rpt-print .rpt-ledger-section th { font-weight: 700; background: #eff2f2; }
   `}</style>
   {masthead}
   {section === "inventory" && <p>{tr("Stock balances as of")} {data.today}</p>}
   {tables}
 </article>;
 const exportCsv = () => {
   if (!data) return;
   const rows = [[business.name, data.branchName], ...[business.address, business.phone, business.email, business.website, business.taxRegistrationNumber].filter(Boolean).map(detail => [detail]), [tr(reportTitle), reportDates ?? ""], [tr("Currency"), data.currency],
     ...(isProfitLoss ? [
       [tr("Current Period"), data.range.from ?? "", data.range.to],
       data.priorRange ? [tr("Prior Period"), data.priorRange.from, data.priorRange.to] : [tr("No comparable prior period")],
     ] : []),
     ...(section === "inventory" ? [[tr("Stock balances as of"), data.today]] : []),
     ...(section === "financial" && statement === statements[4] ? [[tr("Current invoice aging as of"), data.today]] : []),
     ...visibleTables.flatMap(table => [
       [], [tr(table.title)], table.columns.map(([,label]) => tr(label)),
       ...table.rows.map(row => table.columns.map(([field,,kind]) => {
         const value = row[field];
         return kind === "money" || kind === "number" ? value ?? "" : value == null ? "" : format(value, kind);
       })),
     ]),
   ];
   const csv = rows.map(row => row.map(value => {
     const text = String(value);
     const numeric = /^-?\d+(\.\d+)?$/.test(text);
     const safe = !numeric && (/^\s*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) ? "'" + text : text;
     return '"' + safe.replaceAll('"', '""') + '"';
   }).join(",")).join("\r\n");
   const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
   const link = document.createElement("a");
   link.href = url;
   link.download = section + "-" + data.range.to + ".csv";
   link.click();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
   onNotice(tr("Report exported."));
 };
 const cards: [string, string][] = [];
 const summary = data?.summary;
 const sum = (table: string, field: string) => data?.tables[table]?.reduce((total, row) => total + Number(row[field] ?? 0), 0) ?? 0;
 if (section === "sales" && summary) {
   cards.push(["Total Sales",money(Number(summary.netSales))], ["Gross Profit",money(Number(summary.grossProfit))],
     ["Profit Margin", Number(summary.salesRevenue) ? (Number(summary.grossProfit) / Number(summary.salesRevenue) * 100).toFixed(1) + "%" : "—"],
     ["Total Invoices",String(summary.transactionCount)], ["Average Bill",money(Number(summary.averageSaleValue))]);
 } else if (data && section === "inventory") {
   const stock = data.tables.stock;
   cards.push(["Stock Value",money(sum("stock","value"))], ["Stock Lines",String(stock.length)],
     ["Low Stock",String(stock.filter(row => Number(row.available) > 0 && row.reorder != null && Number(row.available) <= Number(row.reorder)).length)],
     ["Out of Stock",String(stock.filter(row => Number(row.available) <= 0).length)]);
 } else if (data && section === "purchases") {
   cards.push(["Purchase Orders",String(data.tables.orders.length)], ["Supplier Invoices",money(sum("invoices","total"))],
     ["Purchase Returns",money(sum("returns","total"))]);
 } else if (data && (section === "customers" || section === "suppliers")) {
   cards.push([section === "customers" ? "Net Sales" : "Invoiced Total",money(sum("activity","total"))],
     ["Closing Balance",money(sum("ledger","balance"))]);
 } else if (data && section === "audit") {
   const events = visibleTables[0]?.rows ?? [];
   cards.push(["Total Audit Events",String(events.length)], ["High-Risk Events",String(events.filter(row => row.risk === "High").length)],
     ["Voided Transactions",String(events.filter(row => row.action === "Sale voided").length)],
     ["Stock Adjustments",String(events.filter(row => row.action === "Stock adjustment").length)]);
 }
 const reportStatus = error
   ? <div role="alert"><p>{error}</p><button onClick={() => setRevision(value => value + 1)}>{tr("Refresh Report")}</button></div>
   : <p role="status">{tr("Loading report…")}</p>;
 const searchReport = <div className="rpt-filters">
   <input type="search" aria-label={tr("Search report")} placeholder={tr(section === "audit" ? "Search user, action, reference..." : "Search report")}
     value={query} onChange={event => setQuery(event.target.value)} />
   {section === "audit" && <>
     <PosDropdown aria-label={tr("Module")} value={auditModule} onChange={event => setAuditModule(event.target.value)}>
       <option value="">{tr("All Modules")}</option>
       {[...new Set(auditEvents.map(row => String(row.module)))].sort().map(module => <option key={module} value={module}>{tr(module)}</option>)}
     </PosDropdown>
     <PosDropdown aria-label={tr("Risk")} value={auditRisk} onChange={event => setAuditRisk(event.target.value)}>
       <option value="">{tr("All Risks")}</option>
       {["High","Medium","Low"].map(risk => <option key={risk} value={risk}>{tr(risk)}</option>)}
     </PosDropdown>
   </>}
 </div>;
 const auditTable = <section className="rpt-card rpt-audit-screen" aria-labelledby="rpt-audit-heading">
   <div className="rpt-card-title">
     <h2 id="rpt-audit-heading">{tr("🛡️ Audit Activity Log")}</h2>
     <span className="rpt-note">{reportDates}</span>
   </div>
   {searchReport}
   <div className="rpt-table-scroll rpt-live-table" tabIndex={0} aria-labelledby="rpt-audit-heading">
     <table>
       <thead><tr>{["Date & Time","User","Module","Action","Reference","Risk"].map(label => <th key={label}>{tr(label)}</th>)}</tr></thead>
       <tbody>{visibleTables[0]?.rows.map((row,index) => <tr key={index}>
         <td>{format(row.date,"time")}</td><td>{format(row.actor)}</td><td>{format(row.module,"label")}</td>
         <td>{row.details && row.details !== "—" ? <details className="rpt-audit-event" name={auditDetailsGroup}>
           <summary>{format(row.action,"label")}</summary>
           <div>{row.terminal && <p>{tr("Terminal")} {row.terminal}</p>}<p>{row.details}</p></div>
         </details> : format(row.action,"label")}</td>
         <td>{format(row.reference)}</td>
         <td><span className={"rpt-risk " + String(row.risk).toLowerCase()}>{format(row.risk,"label")}</span></td>
       </tr>)}</tbody>
     </table>
     {!visibleTables[0]?.rows.length && <p>{tr("No matching audit events.")}</p>}
   </div>
 </section>;
 const reportDocument = <article className={"rpt-document" + (section === "financial" ? " rpt-document-financial" : "")}>
   {masthead}
   {section === "inventory" && data && <p className="rpt-note">{tr("Stock balances as of")} {data.today}</p>}
   {tables}
 </article>;
 return <div className={"rpt-page" + (section === "financial" ? " rpt-financial-page" : "")}>
 <header className="rpt-heading"><div className="rpt-heading-name"><span className="rpt-logo" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><rect x="4" y="27" width="10" height="17" rx="2" fill="#ff9500"/><rect x="19" y="17" width="10" height="27" rx="2" fill="#ff9500"/><rect x="34" y="5" width="10" height="39" rx="2" fill="#ff9500"/></svg></span><div><h1>{tr("Reports")}</h1><p>{tr("View business performance, sales, inventory, financial and audit reports.")}</p></div></div><div className="rpt-actions"><div className="rpt-date-picker" ref={datePickerRef}><button type="button" className="rpt-date-trigger" aria-expanded={dateMenuOpen} aria-haspopup="dialog" onClick={()=>dateMenuOpen?closeDatePicker():openDatePicker()}><CalendarMonthOutlined/><span>{tr(period==="custom"?"Custom Range":dateLabel)}</span><KeyboardArrowDownOutlined/></button>{dateMenuOpen&&<div className="rpt-date-menu" role="dialog" aria-label={tr("Filter reports by date")}><div className="rpt-date-menu-title">{tr("Date Filter")}</div><div className="rpt-date-presets">{([["today","Today"],["week","This Week"],["month","This Month"],["last","Last Month"],["all","All Time"],["custom","Custom Range"]] as const).map(([value,label])=><button type="button" key={value} className={draftPeriod===value?"selected":""} onClick={()=>{setDraftPeriod(value);if(value!=="custom"){setPeriod(value);closeDatePicker()}}}>{tr(label)}</button>)}</div>{draftPeriod==="custom"&&<><div className="rpt-date-section-title"><CalendarMonthOutlined/> {tr("Specific date or date range")}</div><div className="rpt-date-fields"><label>{tr("From date")}<input type="date" value={draftFrom} onChange={e=>setDraftFrom(e.target.value)}/></label><label>{tr("To date")}<input type="date" min={draftFrom||undefined} value={draftTo} onChange={e=>setDraftTo(e.target.value)}/></label></div>{invalidDraft&&<p className="rpt-date-error" role="alert">{tr(!draftFrom||!draftTo?"Select both dates.":"End date must not be earlier than start date.")}</p>}</>}<div className="rpt-date-menu-actions"><button type="button" onClick={()=>{setDraftPeriod("month");setPeriod("month");setDraftFrom("");setDraftTo("");setCustomFrom("");setCustomTo("");closeDatePicker()}}>{tr("Reset")}</button><button type="button" disabled={invalidDraft} onClick={applyDatePicker}>{tr("Apply")}</button></div></div>}</div>{data&&<PrintButton content={printContent} documentTitle={reportTitle+" "+data.range.to} paperSize="A4" showPaperMenu={false} label={tr("Print")} onError={error=>onNotice(error.message)}/>}<button className="rpt-primary" disabled={!data} onClick={exportCsv}>{tr("⇩ Export")}</button></div></header>
 <nav className="rpt-tabs" aria-label={tr("Report types")}>{tabs.map((t,i)=><button key={t} className={tab===t?"active":""} onClick={()=>{setTab(t);setQuery("");setAuditModule("");setAuditRisk("");}}><span>{tabIcons[i]}</span>{tr(t)}</button>)}</nav>
 {section === "financial" ? <section className="rpt-card rpt-financial-workspace" aria-labelledby="rpt-financial-heading">
   <h2 id="rpt-financial-heading">{tr("Financial Statements")}</h2>
   <div className="rpt-financial-layout">
     <nav className="rpt-financial-choices" aria-label={tr("Financial Statements")}>
       {statements.map(name => <button key={name} type="button" className={name === statement ? "selected" : ""}
         aria-pressed={name === statement} aria-controls="rpt-selected-statement"
         onClick={() => { setStatement(name); setQuery(""); }}>{tr(name)}</button>)}
     </nav>
     <div className="rpt-financial-detail" id="rpt-selected-statement">
       <div className="rpt-statement-scroll" key={statement} tabIndex={0} role="region" aria-label={tr(statement)}>
         {data ? reportDocument : reportStatus}
       </div>
     </div>
   </div>
 </section> : data ? <>
   {cards.length > 0 && <section className="rpt-kpis rpt-audit-kpis">{cards.map(([name,value],index) => {
     const Icon = section === "audit" ? [FactCheckOutlined, WarningAmberOutlined, HighlightOffOutlined, InventoryOutlined][index] : AssessmentOutlined;
     const colors = section === "audit" ? ["blue","pink","amber","green"] : ["green","blue","amber","pink"];
     return <div className={"rpt-kpi " + colors[index % 4]} key={name}>
       <span className="rpt-kpi-icon"><Icon fontSize="inherit" /></span>
       <div><b>{tr(name)}</b><strong>{value}</strong></div>
     </div>;
   })}</section>}
   {section === "sales" && summary && <SalesTrend rows={summary.salesTrend} title={tr("▥ Sales Trend")}
     empty={tr("No records for this report.")} money={money} />}
   {section === "audit" ? auditTable : <>{searchReport}{reportDocument}</>}
 </> : <section className="rpt-card">{reportStatus}</section>}
 </div>;
}

function SalesTrend({ rows, title, empty, money }: { rows: Summary["salesTrend"]; title: string; empty: string; money: (value: number) => string }) {
 const days = [...rows].sort((a,b) => a.date.localeCompare(b.date));
 const amounts = days.map(row => Number(row.sales));
 const low = Math.min(0,...amounts), high = Math.max(1,...amounts);
 const chartY = (value: number) => 190 - 165 * (value-low) / (high-low);
 const chartX = (index: number) => 40 + (index+.5) * 600 / days.length;
 return <section className="rpt-card rpt-trend rpt-live-trend"><h2>{title}</h2>
   {!days.length ? <p>{empty}</p> : <svg viewBox="0 0 680 220" role="img" aria-label={title}>
     <line x1="40" x2="640" y1={chartY(0)} y2={chartY(0)} stroke="#aebcca" />
     <polyline points={amounts.map((value,index) => chartX(index)+","+chartY(value)).join(" ")} fill="none" stroke="#07851e" strokeWidth="3" />
     {days.map((day,index) => <circle key={day.date} cx={chartX(index)} cy={chartY(Number(day.sales))} r={days.length < 40 ? 4 : 2} fill="#07851e">
       <title>{day.date} · {money(Number(day.sales))}</title>
     </circle>)}
     <text x="40" y="211" fill="#4a5668">{days[0].date}</text>
     {days.length > 1 && <text x="640" y="211" textAnchor="end" fill="#4a5668">{days[days.length-1].date}</text>}
   </svg>}
 </section>;
}
