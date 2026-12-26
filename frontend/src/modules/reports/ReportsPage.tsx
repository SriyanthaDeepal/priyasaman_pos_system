import PosPageNavigation from "../../components/common/PosPageNavigation";
import FinancialAmount from "../../components/common/FinancialAmount";
import PosDateTimeFilter,{dateBounds} from "../../components/common/PosDateTimeFilter";
import {retailPreviewEnabled} from "../../retailPreview";
import BusinessDocumentHeader from "../../components/common/BusinessDocumentHeader";
import { documentBusiness } from "../settings/businessProfile";
import PosDropdown from "../../components/common/PosDropdown";
import PrintButton from "../../components/common/PrintButton/PrintButton";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useId, useRef, useState } from "react";
import { ShoppingCartOutlined, InventoryOutlined, LocalShippingOutlined, PeopleOutlined, BusinessOutlined, DescriptionOutlined, VerifiedUserOutlined, RefreshOutlined, DownloadOutlined, PaidOutlined, TrendingUpOutlined, PercentOutlined, ReceiptLongOutlined, AssessmentOutlined, LocalOfferOutlined, InboxOutlined, InfoOutlined } from "@mui/icons-material";
import { requestMessage } from "../../retailApi";
import { loadReport, type ReportData, type Summary } from "./reportData";
import { reportTables } from "./reportTables";
import { auditRow } from "./auditPresentation";
import "./ReportsPage.css";

type Tab = "Sales Report"|"Inventory Report"|"Purchase Report"|"Customer Report"|"Supplier Report"|"Financial Statements"|"Audit Reports";
type Period = "today"|"week"|"month"|"last"|"all"|"custom";
const tabs:Tab[]=["Sales Report","Inventory Report","Purchase Report","Customer Report","Supplier Report","Financial Statements","Audit Reports"];
const tabIcons=[ShoppingCartOutlined,InventoryOutlined,LocalShippingOutlined,PeopleOutlined,BusinessOutlined,DescriptionOutlined,VerifiedUserOutlined];
const reportChoices:string[][]=[["Overview","Daily Sales","Top Selling Products"],["Current Stock","Stock Movements"],["Purchase Orders","Goods Receipts","Supplier Invoices","Purchase Returns"],["Customer Sales Activity","Customer Receivables"],["Supplier Invoice Activity","Supplier Payables"],[],["Audit Activity Log"]];
const sectionKeys = ["sales", "inventory", "purchases", "customers", "suppliers", "financial", "audit"] as const;
const statements = ["Profit & Loss Statement", "Balance Sheet", "Cash Flow Statement", "Trial Balance", "Receivables & Payables Aging"];
const reportLabels: Record<string,string> = {
"Preview records — not live accounting records":"පෙරදසුන් දත්ත — සත්‍ය ගිණුම් වාර්තා නොවේ",
"Date":"දිනය",
"Name":"නම",
"SKU":"භාණ්ඩ කේතය",
"Unit":"ඒකකය",
"Count":"ගණන",
"Type":"වර්ගය",
"Category":"කාණ්ඩය",
"Supplier":"සැපයුම්කරු",
"Expected Date":"අපේක්ෂිත දිනය",
"Tax":"බදු",
"Total":"එකතුව",
"Invoiced Total":"බිල්පත් එකතුව",
"Received Value":"ලැබුණු වටිනාකම",
"Supplier Credit":"සැපයුම්කරු බැර",
"Uncategorized":"කාණ්ඩයක් නැත",
"No Due Date":"නියමිත දිනයක් නැත",
"Current":"වත්මන්",
"1–30 Days":"දින 1–30",
"31–60 Days":"දින 31–60",
"61–90 Days":"දින 61–90",
"Over 90 Days":"දින 90 ඉක්මවූ",
"Receivables Aging":"ලැබිය යුතු මුදල් කාල විශ්ලේෂණය",
"Payables Aging":"ගෙවිය යුතු මුදල් කාල විශ්ලේෂණය",
"Outstanding Customer Bills":"හිඟ පාරිභෝගික බිල්පත්",
"Outstanding Supplier Invoices":"හිඟ සැපයුම්කරු බිල්පත්",
 "Overview":"සාරාංශය",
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
  "Hourly Sales": "පැය අනුව විකුණුම්",
  "Hourly data unavailable": "පැය අනුව දත්ත ලබාගත නොහැක.",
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
 const [period,setPeriod]=useState<Period>("today");
 const [reportChoice,setReportChoice]=useState("Overview");
 const [selectedRow,setSelectedRow]=useState(-1);
 const [page,setPage]=useState(0);
 const [customFrom,setCustomFrom]=useState("");
 const [customTo,setCustomTo]=useState("");
 const [timeFrom,setTimeFrom]=useState("");
 const [timeTo,setTimeTo]=useState("");
 const [query,setQuery]=useState("");
 const auditDetailsGroup = useId();
 const [auditModule, setAuditModule] = useState("");
 const [auditRisk, setAuditRisk] = useState("");
 const [statement,setStatement]=useState("Profit & Loss Statement");

 const section = sectionKeys[tabs.indexOf(tab)];
 const [revision, setRevision] = useState(0);
 const [result, setResult] = useState<{ key: string; data?: ReportData; error?: string }>();
 const supportsTime=section!=="financial"&&(section!=="inventory"||reportChoice==="Stock Movements")&&!(section==="customers"&&reportChoice==="Customer Receivables")&&!(section==="suppliers"&&reportChoice==="Supplier Payables");
 const effectiveFrom=supportsTime?timeFrom:"",effectiveTo=supportsTime?timeTo:"";
 const requestKey = JSON.stringify([section, period, customFrom, customTo, effectiveFrom,effectiveTo,revision]);
 useEffect(() => {
   let active = true;
   void loadReport(token, section, period, customFrom, customTo,effectiveFrom,effectiveTo)
     .then(data => { if (active) setResult({ key: requestKey, data }); })
     .catch(error => { if (active) setResult({ key: requestKey, error: requestMessage(error) }); });
   return () => { active = false; };
 }, [token, section, period, customFrom, customTo,effectiveFrom,effectiveTo, revision, requestKey]);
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
 const reportSections = data && !(retailPreviewEnabled&&section==="financial") ? reportTables(data, section, statement) : [];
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
 const reportTitle = section === "financial" ? statement : reportChoice==="Overview"?tab:reportChoice;
 const chosenTables=section==="financial"||reportChoice==="Overview"?visibleTables:visibleTables.filter(table=>table.title===reportChoice);
 const salesOverview=section==="sales"&&reportChoice==="Overview";
 const screenTables=salesOverview?[]:chosenTables;
 const pageCount=Math.max(1,Math.ceil(Math.max(0,...screenTables.map(t=>t.rows.length))/12));
 const currentPage=Math.min(page,pageCount-1);
 useEffect(()=>{if(page!==currentPage){setPage(currentPage);setSelectedRow(-1)}},[page,currentPage]);
 const isProfitLoss = section === "financial" && statement === statements[0];
 const asOf = section === "financial" && (statement === statements[1] || statement === statements[3] || statement === statements[4]);
 const timeCaption=effectiveFrom||effectiveTo?" · "+(effectiveFrom||"00:00")+" – "+(effectiveTo||"23:59"):"";
 const reportDates = data && ((asOf
   ? tr("As at") + " " + (statement === statements[4] ? data.today : data.range.to)
   : data.range.from ? tr("For the period") + " " + data.range.from + " – " + data.range.to : tr("Through") + " " + data.range.to)+timeCaption);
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
 const renderTables = (source:typeof visibleTables,screen=false) => source.map(table => <section className="rpt-document-section" key={table.title}>
   {(!screen||source.length>1)&&table.title !== reportTitle && <h3>{tr(table.title)}</h3>}
   {table.rows.length ? <div className="rpt-table-scroll rpt-live-table" tabIndex={0} aria-label={tr(table.title)}>
     <table data-pos-columns="" data-pos-dynamic=""><thead><tr>{table.columns.map(([field,label,kind]) => <th className={kind === "money" || kind === "number" ? "rpt-number" : undefined}
       key={field}>{tr(label)}</th>)}</tr></thead>
     <tbody>{(screen&&section!=="financial"?table.rows.slice(currentPage*12,currentPage*12+12):table.rows).map((row,index) => row.style === "section"
       ? <tr className="rpt-ledger-section" key={index}><th scope="rowgroup" colSpan={table.columns.length}>{tr(String(row.metric))}</th></tr>
       : <tr className={row.style === "total" ? "rpt-ledger-total" : screen&&selectedRow===index?"rpt-selected-row":undefined} key={index} onClick={screen?()=>setSelectedRow(index):undefined}>{table.columns.map(([field,,kind]) => <td
         className={kind === "money" || kind === "number" ? "rpt-number" : undefined} key={field}>{format(row[field],kind)}</td>)}</tr>)}</tbody></table>
   </div> : screen?<ReportEmpty message={tr("No records for this report.")}/>:<p>{tr("No records for this report.")}</p>}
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
   {retailPreviewEnabled&&<p>{tr("Preview records — not live accounting records")}</p>}
   {section === "inventory" && <p>{tr("Stock balances as of")} {data.today}</p>}
   {renderTables(chosenTables)}
 </article>;
 const exportCsv = () => {
   if (!data) return;
   const rows = [[business.name, data.branchName], ...(retailPreviewEnabled?[[tr("Preview records — not live accounting records")]]:[]), ...[business.address, business.phone, business.email, business.website, business.taxRegistrationNumber].filter(Boolean).map(detail => [detail]), [tr(reportTitle), reportDates ?? ""], [tr("Currency"), data.currency],
     ...(isProfitLoss ? [
       [tr("Current Period"), data.range.from ?? "", data.range.to],
       data.priorRange ? [tr("Prior Period"), data.priorRange.from, data.priorRange.to] : [tr("No comparable prior period")],
     ] : []),
     ...(section === "inventory" ? [[tr("Stock balances as of"), data.today]] : []),
     ...(section === "financial" && statement === statements[4] ? [[tr("Current invoice aging as of"), data.today]] : []),
     ...chosenTables.flatMap(table => [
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
   link.download = (retailPreviewEnabled?"preview-":"")+section + "-" + data.range.to + ".csv";
   link.click();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
   onNotice(tr("Report exported."));
 };
 const cards: [string, string][] = [];
 const summary = data?.summary;
 const hourly=!!data&&data.range.from===data.range.to;
 const hourRows=summary?.hourlyTrend;
 const hourlyAvailable=Array.isArray(hourRows)&&(hourRows.length>0||!summary?.salesTrend.length);
 const chartRows=hourly?(hourlyAvailable?Array.from({length:24},(_,hour)=>{const label=String(hour).padStart(2,"0")+":00";const matches=(hourRows??[]).filter(row=>row.hour.slice(11,16)===label);return {date:label,sales:String(matches.reduce((n,row)=>n+Number(row.sales),0)),transactions:matches.reduce((n,row)=>n+row.transactions,0)};}).filter(row=>(!effectiveFrom||row.date.slice(0,2)>=effectiveFrom.slice(0,2))&&(!effectiveTo||row.date.slice(0,2)<=effectiveTo.slice(0,2))):[]):summary?.salesTrend??[];
 const sum = (table: string, field: string) => data?.tables[table]?.reduce((total, row) => total + Number(row[field] ?? 0), 0) ?? 0;
 if (section === "sales" && summary) {
   cards.push(["Net Sales Revenue",money(Number(summary.netSales))], ["Gross Profit",retailPreviewEnabled?"—":money(Number(summary.grossProfit))],
     ["Profit Margin", !retailPreviewEnabled&&Number(summary.salesRevenue) ? (Number(summary.grossProfit) / Number(summary.salesRevenue) * 100).toFixed(1) + "%" : "—"],
     ["Total Invoices",String(summary.transactionCount)], ["Average Bill",money(Number(summary.averageSaleValue))]);
 } else if (data && section === "inventory") {
   const stock = data.tables.stock;
   cards.push(["Stock Value",retailPreviewEnabled&&stock.some(row=>row.value==null)?"—":money(sum("stock","value"))], ["Stock Lines",String(stock.length)],
     ["Low Stock",String(stock.filter(row => Number(row.available) > 0 && row.reorder != null && Number(row.available) <= Number(row.reorder)).length)],
     ["Out of Stock",String(stock.filter(row => Number(row.available) <= 0).length)]);
 } else if (data && section === "purchases") {
   cards.push(["Purchase Orders",String(data.tables.orders.length)], ["Supplier Invoices",money(sum("invoices","total"))],
     ["Purchase Returns",money(sum("returns","total"))]);
 } else if (data && (section === "customers" || section === "suppliers")) {
   cards.push([section === "customers" ? "Net Sales" : "Invoiced Total",money(sum("activity","total"))],
     ["Closing Balance",retailPreviewEnabled?"—":money(sum("ledger","balance"))]);
 } else if (data && section === "audit") {
   const events = visibleTables[0]?.rows ?? [];
   cards.push(["Total Audit Events",String(events.length)], ["High-Risk Events",String(events.filter(row => row.risk === "High").length)],
     ["Voided Transactions",String(events.filter(row => row.action === "Sale voided").length)],
     ["Stock Adjustments",String(events.filter(row => row.action === "Stock adjustment").length)]);
 }
 const reportStatus = error
   ? <div role="alert"><p>{error}</p><button onClick={() => setRevision(value => value + 1)}>{tr("Refresh Report")}</button></div>
   : <p role="status">{tr("Loading report…")}</p>;
 const showSearch=section!=="financial"&&(section!=="sales"||["Top Selling Products","Sales by Category"].includes(reportChoice));
 const searchReport = <div className={"rpt-filters "+(section==="audit"?"rpt-audit-filters":"")}>
   <input type="search" aria-label={tr("Search report")} placeholder={tr(section==="audit"?"Search user, action, reference...":section==="inventory"?"Search products":section==="purchases"?"Search supplier or reference":section==="customers"?"Search customers":section==="suppliers"?"Search suppliers":reportChoice==="Sales by Category"?"Search categories":"Search products")}
     value={query} onChange={event => {setQuery(event.target.value);setPage(0);setSelectedRow(-1)}} />
   {section === "audit" && <>
     <PosDropdown aria-label={tr("Module")} value={auditModule} onChange={event => {setAuditModule(event.target.value);setPage(0);setSelectedRow(-1)}}>
       <option value="">{tr("All Modules")}</option>
       {[...new Set(auditEvents.map(row => String(row.module)))].sort().map(module => <option key={module} value={module}>{tr(module)}</option>)}
     </PosDropdown>
     <PosDropdown aria-label={tr("Risk")} value={auditRisk} onChange={event => {setAuditRisk(event.target.value);setPage(0);setSelectedRow(-1)}}>
       <option value="">{tr("All Risks")}</option>
       {["High","Medium","Low"].map(risk => <option key={risk} value={risk}>{tr(risk)}</option>)}
     </PosDropdown>
   </>}
 </div>;
 const auditTable = <section className="rpt-card rpt-audit-screen" aria-label={tr("Audit Activity Log")}>
   <div className="rpt-card-title">
     <span className="rpt-note">{reportDates}</span>
   </div>
   <div className="rpt-table-scroll rpt-live-table" tabIndex={0} aria-label={tr("Audit Activity Log")}>
     <table data-pos-columns="">
       <thead><tr>{["Date & Time","User","Module","Action","Reference","Risk"].map(label => <th key={label}>{tr(label)}</th>)}</tr></thead>
       <tbody>{visibleTables[0]?.rows.slice(currentPage*12,currentPage*12+12).map((row,index) => <tr key={index} className={selectedRow===index?"rpt-selected-row":undefined} onClick={()=>setSelectedRow(index)}>
         <td>{format(row.date,"time")}</td><td>{format(row.actor)}</td><td>{format(row.module,"label")}</td>
         <td>{row.details && row.details !== "—" ? <details className="rpt-audit-event" name={auditDetailsGroup}>
           <summary>{format(row.action,"label")}</summary>
           <div>{row.terminal && <p>{tr("Terminal")} {row.terminal}</p>}<p>{row.details}</p></div>
         </details> : format(row.action,"label")}</td>
         <td>{format(row.reference)}</td>
         <td><span className={"rpt-risk " + String(row.risk).toLowerCase()}>{format(row.risk,"label")}</span></td>
       </tr>)}</tbody>
     </table>
     {!visibleTables[0]?.rows.length && <ReportEmpty message={tr("No matching audit events.")}/>}
   </div>
 </section>;
 const reportDocument = <article className={"rpt-document" + (section==="financial"?" rpt-document-financial":"")}>
   {section==="financial"&&masthead}{retailPreviewEnabled&&section==="financial"&&<p>{language==="SI"?"ගිණුම් ශේෂ තහවුරු කර නැත.":"Reconciled preview ledger is unavailable; statement amounts are not generated."}</p>}
   {section==="inventory"&&data&&<p className="rpt-note">{tr("Stock balances as of")} {data.today}</p>}
   {screenTables.length?renderTables(screenTables,true):<ReportEmpty message={tr("No records for this report.")}/>}
 </article>;
 const choices=section==="financial"?statements:reportChoices[tabs.indexOf(tab)];
 const rowCount=screenTables.reduce((n,t)=>n+t.rows.length,0);

 return <div className="rpt-page rpt-refined">
 <nav className="rpt-tabs" aria-label={tr("Report types")}>{tabs.map((name,i)=>{const Icon=tabIcons[i];return <button key={name} className={tab===name?"active":""} aria-pressed={tab===name} onClick={()=>{setTab(name);setTimeFrom("");setTimeTo("");setReportChoice(reportChoices[i][0]??"Overview");setQuery("");setAuditModule("");setAuditRisk("");setPage(0);setSelectedRow(-1)}}><Icon/>{tr(name)}</button>})}</nav>
 <div className="rpt-refined-workspace">
 <header className={"rpt-refined-toolbar "+(section==="audit"?"rpt-audit-toolbar":"")}>
 {section!=="audit"&&<PosDropdown aria-label={tr("Report Type")} value={section==="financial"?statement:reportChoice} onChange={e=>{setTimeFrom("");setTimeTo("");if(section==="financial")setStatement(e.target.value);else setReportChoice(e.target.value);setQuery("");setPage(0);setSelectedRow(-1)}}>{choices.map(n=><option key={n} value={n}>{tr(n)}</option>)}</PosDropdown>}
 {showSearch&&searchReport}
 <div className="rpt-toolbar-spacer"/>
 <PosDateTimeFilter language={language} mode={supportsTime?"datetime":"date"} resetPeriod="today" value={{period,...dateBounds(period,customFrom,customTo),from:effectiveFrom,to:effectiveTo}} onChange={v=>{setPeriod(v.period as Period);setCustomFrom(v.start);setCustomTo(v.end);setTimeFrom(v.from);setTimeTo(v.to);setPage(0);setSelectedRow(-1)}}/>
 <button className="rpt-control" aria-label={tr("Refresh Report")} onClick={()=>setRevision(v=>v+1)}><RefreshOutlined/></button>
 {data&&!(retailPreviewEnabled&&section==="financial")&&<PrintButton content={printContent} documentTitle={reportTitle+" "+data.range.to} paperSize="A4" showPaperMenu={false} label={tr("Print")} onError={error=>onNotice(error.message)}/>}
 <button className="rpt-primary" disabled={!data||retailPreviewEnabled&&section==="financial"} onClick={exportCsv}><DownloadOutlined/>{tr("⇩ Export").replace("⇩ ","")}</button>
 </header>
 {data?<><section className="rpt-summary-strip" hidden={!cards.length}>{cards.map(([name,value],index)=>{const tone=section==="sales"?["green","blue","teal","purple","amber"][index]:["green","blue","purple","amber","teal"][index%5];const Icon=section==="sales"?[PaidOutlined,TrendingUpOutlined,PercentOutlined,ReceiptLongOutlined,ReceiptLongOutlined][index]:[AssessmentOutlined,ReceiptLongOutlined,InventoryOutlined,DescriptionOutlined,PeopleOutlined][index%5];return <div key={name} className={"rpt-metric-"+tone}><span className="rpt-metric-label"><Icon aria-hidden="true"/>{tr(name)}</span><strong><FinancialAmount value={value}/></strong></div>})}</section>
 <main className="rpt-refined-body">
 {salesOverview?summary&&<div className="rpt-overview-charts"><SalesTrend rows={chartRows} hourly={hourly} title={tr(hourly?"Hourly Sales":"Daily Sales")} language={language} empty={tr(hourly&&!hourlyAvailable?"Hourly data unavailable":"No records for this report.")} money={money}/><CategoryDonut rows={summary.categorySales??[]} title={tr("Sales by Category")} empty={tr("No records for this report.")} money={money} tr={tr} language={language}/></div>:section==="audit"?auditTable:reportDocument}
 </main>
 {!salesOverview&&<footer className="rpt-refined-footer"><span>{rowCount} {language==="SI"?"වාර්තා":"records"}</span>{section!=="financial"&&pageCount>1&&<PosPageNavigation language={language} page={currentPage} pageCount={pageCount} onChange={n=>{setPage(n);setSelectedRow(-1)}}/>}</footer>}</>:<main className="rpt-refined-body">{reportStatus}</main>}
 </div></div>;
}

function SalesTrend({rows,title,empty,money,language,hourly}:{rows:Summary["salesTrend"];title:string;empty:string;money:(value:number)=>string;language:"EN"|"SI";hourly:boolean}){
 const days=[...rows].filter(row=>Number.isFinite(Number(row.sales))).sort((a,b)=>a.date.localeCompare(b.date));
 const plotHost=useRef<HTMLDivElement>(null);
 const [plotSize,setPlotSize]=useState({width:680,height:340});
 const hasDays=days.length>0;
 useEffect(()=>{
   const host=plotHost.current;if(!host)return;
   const observer=new ResizeObserver(([entry])=>{
     if(!entry)return;
     const width=Math.floor(entry.contentRect.width),height=Math.floor(entry.contentRect.height);
     if(width>0&&height>0)setPlotSize(old=>old.width===width&&old.height===height?old:{width,height});
   });
   observer.observe(host);return()=>observer.disconnect();
 },[hasDays]);
 const amounts=days.map(row=>Number(row.sales));
 const min=Math.min(0,...amounts),max=Math.max(0,...amounts),span=Math.max(1,max-min);
 const rough=span/4,scale=10**Math.floor(Math.log10(rough)),step=[1,2,2.5,5,10].map(n=>n*scale).find(n=>n>=rough)??scale*10;
 const low=Math.floor(min/step)*step,high=Math.max(low+step,Math.ceil(max/step)*step);
 const width=Math.max(plotSize.width,days.length*(hourly?24:32)+100,240),height=Math.max(240,plotSize.height),left=56,right=width-20,top=28,bottom=height-34;
 const y=(v:number)=>bottom-(v-low)/(high-low)*(bottom-top),space=(right-left)/Math.max(1,days.length);
 const ticks=Array.from({length:Math.round((high-low)/step)+1},(_,i)=>low+i*step);
 const tick=(v:number)=>new Intl.NumberFormat("en-LK",{notation:"compact",maximumFractionDigits:1}).format(v);
 const labelEvery=Math.max(1,Math.ceil(days.length/12));
 return <section className="rpt-card rpt-trend rpt-live-trend"><div className="rpt-chart-heading"><h2><AssessmentOutlined aria-hidden="true"/>{title}</h2><span>{language==="SI"?"රු.":"LKR"}</span></div>{!days.length?<ReportEmpty message={empty} information={hourly}/>:<div className="rpt-chart-scroll" ref={plotHost}><svg viewBox={`0 0 ${width} ${height}`} style={{width,height,minWidth:width,flexShrink:0}} role="img" aria-label={title}>
 {ticks.map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="#e0e7e3"/><text x={left-10} y={y(v)+4} textAnchor="end" fill="#52675b" fontSize="11">{tick(v)}</text></g>)}
 <line x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="#aebcca"/>
 {days.map((day,i)=>{const v=Number(day.sales),w=Math.min(days.length===1?140:64,space*(days.length===1?.22:.55)),x=left+(i+.5)*space;return <g key={day.date}><rect x={x-w/2} y={Math.min(y(0),y(v))} width={w} height={v===0?0:Math.max(1,Math.abs(y(v)-y(0)))} rx="2" fill="#80B99B"><title>{day.date} · {money(v)}</title></rect>{days.length<=12&&space>=money(v).length*7+8&&<text x={x} y={v>=0?y(v)-6:y(v)+13} textAnchor="middle" fill="#004535" fontSize="11">{money(v)}</text>}{(i%labelEvery===0||i===days.length-1)&&<text x={x} y={height-12} textAnchor="middle" fill="#52675b" fontSize="10">{hourly?day.date:day.date.slice(5)}</text>}</g>})}
 </svg></div>}</section>;
}

/** Category contribution is a pie only when all net category values are non-negative. */
function CategoryDonut({rows,title,empty,money,tr,language}:{rows:Summary["categorySales"];title:string;empty:string;money:(value:number)=>string;tr:(v:string)=>string;language:"EN"|"SI"}){
 const values=rows.filter(row=>row.sales!==""&&Number.isFinite(Number(row.sales))).map(row=>({name:tr(row.name??"Uncategorized"),value:Number(row.sales)})).filter(row=>row.value!==0).sort((a,b)=>b.value-a.value);
 const total=values.reduce((sum,row)=>sum+row.value,0);
 const signed=values.some(row=>row.value<0);
 const shown=values.length>5&&!signed?[...values.slice(0,5),{name:tr("Others"),value:values.slice(5).reduce((sum,row)=>sum+row.value,0)}]:values;
 const palette=["#80B99B","#79A9D1","#A99ACD","#D6B16F","#70B5AA","#B4BCC4"];
 let offset=0;
 const stops=shown.map((row,i)=>{const start=offset;offset+=total>0?row.value/total*100:0;return palette[i%palette.length]+" "+start+"% "+offset+"%"});
 return <section className="rpt-card rpt-category-overview"><div className="rpt-chart-heading"><h2><LocalOfferOutlined aria-hidden="true"/>{title}</h2></div>
 {!values.length?<ReportEmpty message={empty}/>:<div className="rpt-category-overview-body">
 {!signed&&total>0?<div className="rpt-overview-donut" role="img" aria-label={title+": "+shown.map(row=>row.name+" "+(row.value/total*100).toFixed(1)+"%").join(", ")} style={{background:"conic-gradient("+stops.join(",")+")"}}><div><small>{tr("Net Sales")}</small><strong><FinancialAmount value={money(total)}/></strong></div></div>:<p className="rpt-category-note">{language==="SI"?"ඍණ ශුද්ධ විකුණුම් ඇති නිසා කාණ්ඩ අගයන් පහත දැක්වේ.":"Signed category totals are listed below because negative sales cannot be shown accurately in a pie chart."}</p>}
 <div className="rpt-overview-legend">{shown.map((row,i)=><div key={i}><i style={{background:signed?(row.value<0?"#b42318":"#80B99B"):palette[i%palette.length]}}/><span>{row.name}</span><strong><FinancialAmount value={money(row.value)}/></strong><small>{!signed&&total>0?(row.value/total*100).toFixed(1)+"%":"—"}</small></div>)}</div></div>}</section>;
}

/** Neutral empty state shared by report tables, audit results and charts. */
function ReportEmpty({message,information=false}:{message:string;information?:boolean}){
 const Icon=information?InfoOutlined:InboxOutlined;
 return <div className="rpt-empty-state" role="status"><Icon aria-hidden="true"/><span>{message}</span></div>;
}
