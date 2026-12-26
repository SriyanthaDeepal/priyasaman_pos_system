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
import { ShoppingCartOutlined, InventoryOutlined, LocalShippingOutlined, PeopleOutlined, BusinessOutlined, DescriptionOutlined, VerifiedUserOutlined, RefreshOutlined, DownloadOutlined, PaidOutlined, TrendingUpOutlined, ReceiptLongOutlined, AssessmentOutlined, LocalOfferOutlined, InboxOutlined, InfoOutlined, StorefrontOutlined, PointOfSaleOutlined, TrendingDownOutlined, AccountBalanceWalletOutlined, CalculateOutlined, UndoOutlined, CloseOutlined, OpenInNewOutlined, SearchOutlined } from "@mui/icons-material";
import { Dialog, DialogTitle, DialogContent, DialogActions } from "@mui/material";
import { requestMessage } from "../../retailApi";
import { loadReport, loadSalesScopes, type SalesScopes, type SalesScope, type ReportData, type Summary, type Row } from "./reportData";
import { reportTables } from "./reportTables";
import { auditRow } from "./auditPresentation";
import "./ReportsPage.css";

type Tab = "Sales Report"|"Inventory Report"|"Purchase Report"|"Customer Report"|"Supplier Report"|"Financial Statements"|"Audit Reports";
type Period = "today"|"week"|"month"|"last"|"all"|"custom";
const tabs:Tab[]=["Sales Report","Inventory Report","Purchase Report","Customer Report","Supplier Report","Financial Statements","Audit Reports"];
const tabIcons=[ShoppingCartOutlined,InventoryOutlined,LocalShippingOutlined,PeopleOutlined,BusinessOutlined,DescriptionOutlined,VerifiedUserOutlined];
const reportChoices:string[][]=[["Overview","Daily Sales","Top Selling Products","Least Selling Products","Non-moving Products","Sales by Category"],["Current Stock","Stock Movements"],["Purchase Orders","Goods Receipts","Supplier Invoices","Purchase Returns"],["Customer Sales Activity","Customer Receivables"],["Supplier Invoice Activity","Supplier Payables"],[],["Audit Activity Log"]];
const sectionKeys = ["sales", "inventory", "purchases", "customers", "suppliers", "financial", "audit"] as const;
const statements = ["Profit & Loss Statement", "Balance Sheet", "Cash Flow Statement", "Trial Balance", "Receivables & Payables Aging"];
const reportLabels: Record<string,string> = {
  "Discount": "වට්ටම්",
  "Returns": "ආපසු භාර ගැනීම්",
  "Sales Difference": "විකුණුම් වෙනස",
  "Sales Payments": "විකුණුම් ගෙවීම්",
  "Payment Total Before Refunds": "ආපසු ගෙවීම්වලට පෙර ගෙවීම් එකතුව",
  "Growth unavailable: no positive prior sales": "පෙර විකුණුම් ධන අගයක් නොමැති නිසා වර්ධන ප්‍රතිශතය ලබාගත නොහැක.",
  "No additional low-selling products": "වෙනත් අඩු විකුණුම් ඇති භාණ්ඩ නැත.",
  "Bottle": "බෝතල්",
  "bottle": "බෝතල්",
  "kg": "කිලෝ",
  "Kg": "කිලෝ",
  "L": "ලීටර්",
"Least Selling Products":"අඩුවෙන් අලෙවි වූ භාණ්ඩ",
"Non-moving Products":"විකුණුම් නොවූ භාණ්ඩ",
"Net Profit":"ශුද්ධ ලාභය",
"Other Expenses":"අනෙකුත් වියදම්",
"Outstanding Sales Credit":"නොලැබුණු විකුණුම් ණය",
"Discounts & Returns":"වට්ටම් හා ආපසු භාර ගැනීම්",
"Gross Sales":"මුළු විකුණුම්",
"Sales Revenue (excl. tax)":"විකුණුම් ආදායම (බදු රහිත)",
"Sales & Profit Analysis":"විකුණුම් හා ලාභ විශ්ලේෂණය",
"Sales Receipts Before Refunds":"ආපසු ගෙවීම්වලට පෙර විකුණුම් ලැබීම්",
"Direct Settlements":"සෘජු ගෙවීම් එකතුව",
"Sales Comparison":"විකුණුම් සංසන්දනය",
"Current Range":"වත්මන් කාල සීමාව",
"Previous Range":"පෙර කාල සීමාව",
"Unavailable":"ලබාගත නොහැක",
"All Branches":"සියලු ශාඛා",
"All Terminals":"සියලු පර්යන්ත",
"Business":"ව්‍යාපාරය",
"Branch":"ශාඛාව",
"Revenue":"විකුණුම් අගය",
"Profit":"ලාභය",
"Low sales":"අඩු විකුණුම්",
"No sales":"විකුණුම් නැති",
"Current Available Stock":"පවතින තොගය",
"View report":"වාර්තාව බලන්න",
"Sale Receipts":"විකුණුම් ලැබීම්",
"CASH":"මුදල්",
"CARD":"කාඩ්",
"MOBILE":"ජංගම ගෙවීම්",
"CHEQUE":"චෙක්පත්",
"BANK_TRANSFER":"බැංකු මාරු",
"GIFT_VOUCHER":"තෑගි වවුචර්",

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
  "Search products": "භාණ්ඩ සොයන්න...",
  "Search categories": "කාණ්ඩ සොයන්න...",
  "Search customers": "පාරිභෝගිකයන් සොයන්න...",
  "Search suppliers": "සැපයුම්කරුවන් සොයන්න...",
  "Search supplier or reference": "සැපයුම්කරු හෝ යොමු අංකය අනුව සොයන්න...",
  "Rows per page:": "පිටුවකට පේළි:",
  "Auto": "ස්වයංක්‍රීය",
  "Showing": "පෙන්වයි",
  "Sales Details": "විකුණුම් විස්තර",
  "Costs & Profit": "පිරිවැය හා ලාභය",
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
 const [detailOpen,setDetailOpen]=useState(false);
 const [rankByProfit,setRankByProfit]=useState(false);
 const [detailRows,setDetailRows]=useState(12);
 const [detailPageSize,setDetailPageSize]=useState("auto");
 const detailArea=useRef<HTMLDivElement>(null);
 const dialogTitleId=useId();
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
 const openReport=(choice:string)=>{if(section==="financial")setStatement(choice);else setReportChoice(choice);setRankByProfit(false);setQuery("");setPage(0);setSelectedRow(-1);setDetailOpen(true);};
 const closeReport=()=>{setDetailOpen(false);setRankByProfit(false);setQuery("");setPage(0);setSelectedRow(-1);if(section==="sales")setReportChoice("Overview");};
 const [revision, setRevision] = useState(0);
 const [scopeResult,setScopeResult]=useState<{token:string;data?:SalesScopes;error?:string}>();
 const [scopeSelection,setScopeSelection]=useState<{token:string;value:SalesScope}>();
 const scopes=scopeResult?.token===token?scopeResult.data:undefined;
 const selectedScope=scopeSelection?.token===token?scopeSelection.value:undefined;
 const selectedBusiness=scopes?.businesses.find(b=>b.id===selectedScope?.business);
 const scopeBranches=selectedBusiness?.branches??[];
 const scopeTerminals=scopeBranches.filter(b=>selectedScope?.branch==="all"||b.id===selectedScope?.branch).flatMap(b=>b.terminals.map(t=>({...t,branchName:b.name})));
 useEffect(()=>{
   if(section!=="sales")return;
   let active=true;
   void loadSalesScopes(token).then(data=>{
     if(!active)return;
     setScopeResult({token,data});
     setScopeSelection(old=>{
       if(old?.token===token&&data.businesses.some(b=>b.id===old.value.business))return old;
       const business=data.businesses.find(b=>b.id===data.currentBusiness)??data.businesses[0];
       return business?{token,value:{business:business.id,branch:business.branches.some(b=>b.id===data.currentBranch)?data.currentBranch:"all",terminal:"all"}}:undefined;
     });
   }).catch(e=>{if(active)setScopeResult({token,error:requestMessage(e)});});
   return ()=>{active=false;};
 },[token,section,revision]);
 const salesReady=section!=="sales"||!!(scopes&&selectedScope&&selectedBusiness);
 const setSalesScope=(value:SalesScope)=>{setScopeSelection({token,value});setPage(0);setSelectedRow(-1);};
 const [result, setResult] = useState<{ key: string; data?: ReportData; error?: string }>();
 const supportsTime=section!=="financial"&&(section!=="inventory"||reportChoice==="Stock Movements")&&!(section==="customers"&&reportChoice==="Customer Receivables")&&!(section==="suppliers"&&reportChoice==="Supplier Payables");
 const effectiveFrom=supportsTime?timeFrom:"",effectiveTo=supportsTime?timeTo:"";
 const requestKey = JSON.stringify([token,section, period, customFrom, customTo, effectiveFrom,effectiveTo,revision,section==='sales'?selectedScope:null]);
 useEffect(() => {
   if(!salesReady)return;
   let active = true;
   void loadReport(token, section, period, customFrom, customTo,effectiveFrom,effectiveTo,section==='sales'?selectedScope:undefined)
     .then(data => { if (active) setResult({ key: requestKey, data }); })
     .catch(error => { if (active) setResult({ key: requestKey, error: requestMessage(error) }); });
   return () => { active = false; };
 }, [token, section, period, customFrom, customTo,effectiveFrom,effectiveTo, revision, requestKey,salesReady,selectedScope]);
 const data = salesReady&&result?.key === requestKey ? result.data : undefined;
 const error = section==='sales'&&scopeResult?.token===token&&scopeResult.error?scopeResult.error:section==='sales'&&scopes&&!scopes.businesses.length?tr('No records for this report.'):result?.key === requestKey ? result.error : undefined;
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
 const chosenTables=(section==="financial"||reportChoice==="Overview"?visibleTables:visibleTables.filter(table=>table.title===reportChoice)).map(table=>rankByProfit&&section==="sales"&&table.title==="Top Selling Products"?{...table,rows:table.rows.filter(row=>row.profit!=null&&row.profit!==""&&Number.isFinite(Number(row.profit))).sort((a,b)=>Number(b.profit)-Number(a.profit))}:table);
 const salesOverview=section==="sales";
 const screenTables=salesOverview&&!detailOpen?[]:chosenTables;
 const summaryDetail=salesOverview&&["Sales & Profit Analysis","Sales Comparison","Sales Receipts Before Refunds","Outstanding Sales Credit","Discounts & Returns"].includes(reportChoice);
 const pageSize=detailOpen?(detailPageSize==="auto"?detailRows:Number(detailPageSize)):12;
 const pageCount=Math.max(1,Math.ceil(Math.max(0,...screenTables.map(t=>t.rows.length))/pageSize));
 useEffect(()=>{
   if(!detailOpen||summaryDetail||section==="financial"||detailPageSize!=="auto")return;
   const el=detailArea.current,paper=el?.closest(".rpt-detail-paper");
   if(!el||!paper)return;
   const measure=()=>{
     const header=el.querySelector("thead")?.getBoundingClientRect().height??40;
     const row=el.querySelector("tbody tr")?.getBoundingClientRect().height??42;
     const maxHeight=Math.min(window.innerHeight*.84,780,window.innerHeight-24);
     const chrome=Math.max(0,paper.getBoundingClientRect().height-el.getBoundingClientRect().height);
     const n=Math.max(1,Math.min(50,Math.floor((maxHeight-chrome-header-4)/Math.max(1,row))));
     setDetailRows(old=>old===n?old:n);
   };
   measure();
   const observer=new ResizeObserver(measure);observer.observe(paper);observer.observe(el);
   window.addEventListener("resize",measure);
   return ()=>{observer.disconnect();window.removeEventListener("resize",measure);};
 },[detailOpen,summaryDetail,section,detailPageSize,reportChoice,statement,query,rankByProfit,data]);
 const currentPage=Math.min(page,pageCount-1);
 useEffect(()=>{if(page!==currentPage){setPage(currentPage);setSelectedRow(-1)}},[page,currentPage]);
 const isProfitLoss = section === "financial" && statement === statements[0];
 const asOf = section === "financial" && (statement === statements[1] || statement === statements[3] || statement === statements[4]);
 const timeCaption=effectiveFrom||effectiveTo?" · "+(effectiveFrom||"00:00")+" – "+(effectiveTo||"23:59"):"";
 const reportDates = data && ((asOf
   ? tr("As at") + " " + (statement === statements[4] ? data.today : data.range.to)
   : data.range.from ? tr("For the period") + " " + data.range.from + (data.range.from!==data.range.to?" – " + data.range.to:"") : tr("Through") + " " + data.range.to)+timeCaption);
 const business = documentBusiness(data ? tr(data.businessName) : "");
 const otherBusiness=section==="sales"&&selectedScope?.business!==scopes?.currentBusiness;
 const terminalLabel=section==="sales"?(selectedScope?.terminal==="all"?tr("All Terminals"):scopeTerminals.find(t=>t.id===selectedScope?.terminal)?.code??""):"";
 const masthead = data && <header className="rpt-document-heading">
   {otherBusiness?<div className="rpt-document-company">{data.businessName}</div>:<BusinessDocumentHeader business={business} language={language} />}
   {data.branchName && <div>{tr(data.branchName)}{terminalLabel?" · "+terminalLabel:""}</div>}
   <h2>{tr(reportTitle)}</h2>
   <p>{reportDates} · {tr("Currency")} {data.currency}</p>
 {section==="sales"&&data.priorRange&&<p>{tr("Previous Range")}: {data.priorRange.from} – {data.priorRange.to}</p>}
   {isProfitLoss && <p>{data.priorRange
     ? tr("Prior Period") + " " + data.priorRange.from + " – " + data.priorRange.to
     : tr("No comparable prior period")}</p>}
 </header>;
 const renderTables = (source:typeof visibleTables,screen=false) => source.map(table => <section className="rpt-document-section" key={table.title}>
   {(!screen||source.length>1)&&table.title !== reportTitle && <h3>{tr(table.title)}</h3>}
   {table.rows.length ? <div className="rpt-table-scroll rpt-live-table" tabIndex={0} aria-label={tr(table.title)}>
     <table data-pos-columns="" data-pos-dynamic=""><thead><tr>{table.columns.map(([field,label,kind]) => <th className={kind === "money" || kind === "number" ? "rpt-number" : undefined}
       key={field} scope="col">{tr(label)}</th>)}</tr></thead>
     <tbody>{(screen&&section!=="financial"?table.rows.slice(currentPage*pageSize,currentPage*pageSize+pageSize):table.rows).map((row,index) => row.style === "section"
       ? <tr className="rpt-ledger-section" key={index}><th scope="rowgroup" colSpan={table.columns.length}>{tr(String(row.metric))}</th></tr>
       : <tr className={row.style === "total" ? "rpt-ledger-total" : screen&&selectedRow===index?"rpt-selected-row":undefined} key={index} onClick={screen?()=>setSelectedRow(index):undefined}>{table.columns.map(([field,,kind]) => <td
         className={kind === "money" || kind === "number" ? "rpt-number" : undefined} key={field}>{screen&&kind==="money"?<FinancialAmount value={format(row[field],kind)}/>:format(row[field],kind)}</td>)}</tr>)}</tbody></table>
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
   const rows = [[otherBusiness?data.businessName:business.name, data.branchName,terminalLabel], ...(retailPreviewEnabled?[[tr("Preview records — not live accounting records")]]:[]), ...(!otherBusiness?[business.address, business.phone, business.email, business.website, business.taxRegistrationNumber].filter(Boolean).map(detail => [detail]):[]), [tr(reportTitle), reportDates ?? ""], [tr("Currency"), data.currency],
     ...(section==="sales"&&data.priorRange?[[tr("Previous Range"),data.priorRange.from,data.priorRange.to]]:[]),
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
 const ownerAmount=(v:unknown)=>v!=null&&v!==""&&Number.isFinite(Number(v))?money(Number(v)):"—";
 const growth=summary&&data?.priorSales!=null&&Number(data.priorSales)>0?(Number(summary.netSales)/Number(data.priorSales)-1)*100:null;
 const growthText=growth==null?"—":(growth>=0?"+":"")+growth.toFixed(2)+"%";
 const sum = (table: string, field: string) => data?.tables[table]?.reduce((total, row) => total + Number(row[field] ?? 0), 0) ?? 0;
 if(salesOverview&&summary){cards.push(["Net Sales",ownerAmount(summary.netSales)],["Net Profit",ownerAmount(summary.netProfit)],["Sales Growth",growthText],["Outstanding Sales Credit",ownerAmount(summary.outstanding)],["Discounts & Returns",summary.discount!=null&&summary.refunds!=null?money(Number(summary.discount)+Number(summary.refunds)):"—"]);} else if (data && section === "inventory") {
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
 const detailMetric: [string,string]|null=section==="sales"&&summary?(
   reportChoice==="Daily Sales"?["Net Sales",ownerAmount(summary.netSales)]:
   reportChoice==="Sales & Profit Analysis"?["Net Profit",ownerAmount(summary.netProfit)]:
   reportChoice==="Sales Comparison"?["Sales Growth",growthText]:
   reportChoice==="Outstanding Sales Credit"?["Outstanding Sales Credit",ownerAmount(summary.outstanding)]:
   reportChoice==="Discounts & Returns"?["Discounts & Returns",summary.discount!=null&&summary.refunds!=null?money(Number(summary.discount)+Number(summary.refunds)):"—"]:
   reportChoice==="Sales Receipts Before Refunds"?["Payment Total Before Refunds",summary.payments?money(summary.payments.reduce((sum,row)=>sum+Number(row.amount),0)):"—"]:
   null):null;
 const reportStatus = error
   ? <div role="alert"><p>{error}</p><button onClick={() => setRevision(value => value + 1)}>{tr("Refresh Report")}</button></div>
   : <p role="status">{tr("Loading report…")}</p>;
 const showSearch=section!=="financial"&&!summaryDetail;
 const hasDetailTools=showSearch||section==="financial";
 const searchPlaceholder=section==="audit"?"Search user, action, reference...":section==="inventory"?"Search products":section==="purchases"?"Search supplier or reference":section==="customers"?"Search customers":section==="suppliers"?"Search suppliers":reportChoice==="Sales by Category"?"Search categories":reportChoice==="Daily Sales"?"Search report":"Search products";
 const searchInput=<input type="search" aria-label={tr("Search report")} placeholder={tr(searchPlaceholder)}
   value={query} onChange={event=>{setQuery(event.target.value);setPage(0);setSelectedRow(-1)}}/>;
 const searchReport = <div className={"rpt-filters "+(section==="audit"?"rpt-audit-filters":"")}>
   {section==="audit"?searchInput:<label className="rpt-search-field pos-search-field"><SearchOutlined aria-hidden="true"/>{searchInput}</label>}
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
 <nav className="rpt-tabs" aria-label={tr("Report types")}>{tabs.map((name,i)=>{const Icon=tabIcons[i];return <button key={name} className={tab===name?"active":""} aria-pressed={tab===name} onClick={()=>{setDetailOpen(false);setRankByProfit(false);setTab(name);setTimeFrom("");setTimeTo("");setReportChoice(reportChoices[i][0]??"Overview");setQuery("");setAuditModule("");setAuditRisk("");setPage(0);setSelectedRow(-1)}}><Icon/>{tr(name)}</button>})}</nav>
 <div className="rpt-refined-workspace">
 <header className={"rpt-refined-toolbar "+(section==="audit"?"rpt-audit-toolbar":section==="sales"?"rpt-sales-toolbar":"")}>

 {section==="sales"&&<div className="rpt-sales-scopes">
    <div className="rpt-scope-filter"><BusinessOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Business")} value={selectedScope?.business??""} disabled={!scopes} onChange={e=>setSalesScope({business:e.target.value,branch:"all",terminal:"all"})}>{!selectedScope&&<option value="">—</option>}{scopes?.businesses.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
    <div className="rpt-scope-filter"><StorefrontOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Branch")} value={selectedScope?.branch??"all"} disabled={!selectedBusiness} onChange={e=>selectedScope&&setSalesScope({...selectedScope,branch:e.target.value,terminal:"all"})}><option value="all">{tr("All Branches")}</option>{scopeBranches.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
    <div className="rpt-scope-filter"><PointOfSaleOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Terminal")} value={selectedScope?.terminal??"all"} disabled={!selectedBusiness} onChange={e=>selectedScope&&setSalesScope({...selectedScope,terminal:e.target.value})}><option value="all">{tr("All Terminals")}</option>{scopeTerminals.map(t=><option key={t.id} value={t.id}>{selectedScope?.branch==="all"&&scopeBranches.length>1?t.branchName+" · ":""}{t.code}</option>)}</PosDropdown></div>
  </div>}{section==="audit"&&searchReport}
 <div className="rpt-toolbar-spacer"/>
 <PosDateTimeFilter language={language} mode={supportsTime?"datetime":"date"} resetPeriod="today" value={{period,...dateBounds(period,customFrom,customTo),from:effectiveFrom,to:effectiveTo}} onChange={v=>{setPeriod(v.period as Period);setCustomFrom(v.start);setCustomTo(v.end);setTimeFrom(v.from);setTimeTo(v.to);setPage(0);setSelectedRow(-1)}}/>
 <button className="rpt-control" aria-label={tr("Refresh Report")} onClick={()=>setRevision(v=>v+1)}><RefreshOutlined/></button>
 {data&&!(retailPreviewEnabled&&section==="financial")&&<PrintButton content={printContent} documentTitle={reportTitle+" "+data.range.to} paperSize="A4" showPaperMenu={false} label={tr("Print")} onError={error=>onNotice(error.message)}/>}
 <button className="rpt-primary" disabled={!data||retailPreviewEnabled&&section==="financial"} onClick={exportCsv}><DownloadOutlined/>{tr("⇩ Export").replace("⇩ ","")}</button>
 </header>
 {data?<><section className={"rpt-summary-strip"+(salesOverview?" rpt-owner-metrics":"")} hidden={!cards.length}>{cards.map(([name,value],index)=>{const tone=salesOverview?["green","teal","amber","blue","rose"][index]:["green","blue","purple","amber","teal"][index%5];const Icon=salesOverview?[PaidOutlined,AccountBalanceWalletOutlined,TrendingUpOutlined,ReceiptLongOutlined,UndoOutlined][index]:[AssessmentOutlined,ReceiptLongOutlined,InventoryOutlined,DescriptionOutlined,PeopleOutlined][index%5];const target=salesOverview?["Daily Sales","Sales & Profit Analysis","Sales Comparison","Outstanding Sales Credit","Discounts & Returns"][index]:null;return <div key={name} className={"rpt-metric-"+tone}>{target?<button className="rpt-metric-open" onClick={()=>openReport(target)} aria-label={tr(name)+" · "+tr("View report")}><span className="rpt-metric-label"><Icon aria-hidden="true"/>{tr(name)}<OpenInNewOutlined className="rpt-metric-arrow" aria-hidden="true"/></span><strong title={value==="—"?tr(name==="Sales Growth"?(data.priorRange?"Growth unavailable: no positive prior sales":"No comparable prior period"):"Unavailable"):undefined}><FinancialAmount value={value}/></strong></button>:<><span className="rpt-metric-label"><Icon aria-hidden="true"/>{tr(name)}</span><strong><FinancialAmount value={value}/></strong></>}</div>})}</section>
 <main className={"rpt-refined-body"+(salesOverview?" rpt-owner-body":"")}>
 {salesOverview?summary&&<OwnerSalesOverview data={data} summary={summary} tr={tr} money={money} language={language} openReport={openReport}/>:section==="audit"?auditTable:<><div className="rpt-report-links">{choices.map(choice=><button key={choice} onClick={()=>openReport(choice)}><DescriptionOutlined/>{tr(choice)}<OpenInNewOutlined/></button>)}</div>{reportDocument}</>}
 </main>
 {!salesOverview&&<footer className="rpt-refined-footer"><span>{rowCount} {language==="SI"?"වාර්තා":"records"}</span>{section!=="financial"&&pageCount>1&&<PosPageNavigation language={language} page={currentPage} pageCount={pageCount} onChange={n=>{setPage(n);setSelectedRow(-1)}}/>}</footer>}</>:<main className="rpt-refined-body">{reportStatus}</main>}
 <Dialog open={detailOpen} onClose={closeReport} aria-labelledby={dialogTitleId} maxWidth={false} className="rpt-detail-dialog" slotProps={{paper:{className:"rpt-detail-paper "+(summaryDetail?"rpt-detail-summary":reportChoice==="Sales by Category"?"rpt-detail-category-list":"rpt-detail-list")+(summaryDetail&&reportChoice==="Sales & Profit Analysis"?" rpt-detail-finance":"")}}}>
    <DialogTitle id={dialogTitleId} className="rpt-detail-title"><DescriptionOutlined/>{tr(reportTitle)}<button className="rpt-detail-close" onClick={closeReport} aria-label={language==="SI"?"වසන්න":"Close"}><CloseOutlined/></button></DialogTitle>
    <DialogContent className="rpt-detail-content">
      {data?<><div className="rpt-detail-context"><span>{tr(data.businessName)} · {tr(data.branchName)}{terminalLabel?" · "+terminalLabel:""}</span><span>{reportDates}</span></div>
      {hasDetailTools&&<div className="rpt-detail-tools">{showSearch&&searchReport}
        {section==="sales"&&reportChoice==="Top Selling Products"&&<PosDropdown aria-label={tr("Revenue")} value={rankByProfit?"profit":"sales"} onChange={e=>{setRankByProfit(e.target.value==="profit");setPage(0);setSelectedRow(-1)}}><option value="sales">{tr("Revenue")}</option><option value="profit">{tr("Profit")}</option></PosDropdown>}
        {section==="sales"&&["Least Selling Products","Non-moving Products"].includes(reportChoice)&&<PosDropdown aria-label={tr("Report Type")} value={reportChoice} onChange={e=>openReport(e.target.value)}><option value="Least Selling Products">{tr("Low sales")}</option><option value="Non-moving Products">{tr("No sales")}</option></PosDropdown>}
        {section!=="sales"&&section!=="audit"&&<PosDropdown aria-label={tr("Report Type")} value={section==="financial"?statement:reportChoice} onChange={e=>openReport(e.target.value)}>{choices.map(choice=><option key={choice} value={choice}>{tr(choice)}</option>)}</PosDropdown>}
      </div>}
      {summaryDetail&&summary?<SalesSummaryDetail choice={reportChoice} data={data} summary={summary} tr={tr} amount={ownerAmount} growthText={growthText}/>:<>
        {detailMetric&&<div className="rpt-detail-total"><span>{tr(detailMetric[0])}</span><strong><FinancialAmount value={detailMetric[1]}/></strong></div>}
        <div className="rpt-detail-table-shell">
          <div className="rpt-detail-table-area" ref={detailArea}>{reportDocument}</div>
          {section!=="financial"&&<footer className="rpt-refined-footer rpt-detail-pagination">
            <span>{tr("Showing")} {rowCount?currentPage*pageSize+1:0}–{Math.min(rowCount,(currentPage+1)*pageSize)} / {rowCount}</span>
            <PosPageNavigation language={language} page={currentPage} pageCount={pageCount} disabled={!rowCount} onChange={n=>{setPage(n);setSelectedRow(-1)}}/>
            <label>{tr("Rows per page:")} <PosDropdown aria-label={tr("Rows per page:")} value={detailPageSize} onChange={e=>{setDetailPageSize(e.target.value);setPage(0);setSelectedRow(-1)}}><option value="auto">{tr("Auto")}</option>{[8,12,20,50].map(n=><option key={n} value={n}>{n}</option>)}</PosDropdown></label>
          </footer>}
        </div>
      </>}
      </>:reportStatus}
    </DialogContent>
    <DialogActions className="rpt-detail-actions"><button type="button" className="rpt-detail-action" onClick={closeReport}>{language==="SI"?"වසන්න":"Close"}</button>{data&&!(retailPreviewEnabled&&section==="financial")&&<><PrintButton content={printContent} documentTitle={reportTitle+" "+data.range.to} paperSize="A4" showPaperMenu={false} label={tr("Print")} onError={error=>onNotice(error.message)}/><button type="button" className="rpt-detail-action primary" onClick={exportCsv}><DownloadOutlined/>{tr("⇩ Export").replace("⇩ ","")}</button></>}</DialogActions>
  </Dialog>
</div></div>;
}

/** Compact summary views; existing report tables remain the source for print and export. */
function SalesSummaryDetail({choice,data,summary,tr,amount,growthText}:{choice:string;data:ReportData;summary:Summary;tr:(s:string)=>string;amount:(v:unknown)=>string;growthText:string}){
 const rows=(values:[string,unknown][])=> <div className="rpt-detail-summary-lines">{values.map(([label,value])=><div key={label} className={["Net Sales","Gross Profit"].includes(label)?"subtotal":""}><span>{tr(label)}</span><strong className={["Discount","Returns","Other Expenses"].includes(label)?"deduction":undefined}><FinancialAmount value={amount(value)}/></strong></div>)}</div>;
 const total=(label:string,value:string,tone="green")=><div className={"rpt-detail-total rpt-detail-total-"+tone}><span>{tr(label)}</span><strong><FinancialAmount value={value}/></strong></div>;
 const dateLabel=(range:ReportData["range"]|null|undefined)=>range?(range.from&&range.from!==range.to?range.from+" – "+range.to:range.from??("≤ "+range.to)):"—";
 if(choice==="Sales & Profit Analysis")return <div className="rpt-detail-analysis">
   <div className="rpt-detail-analysis-grid">
     <section className="rpt-detail-summary-card"><h3><ReceiptLongOutlined aria-hidden="true"/>{tr("Sales Details")}</h3>{rows([["Gross Sales",summary.grossSales],["Discount",summary.discount],["Returns",summary.refunds],["Net Sales",summary.netSales]])}</section>
     <section className="rpt-detail-summary-card"><h3><CalculateOutlined aria-hidden="true"/>{tr("Costs & Profit")}</h3>{rows([["Sales Revenue (excl. tax)",summary.salesRevenue],["Cost of Goods Sold",summary.costOfGoodsSold],["Gross Profit",summary.grossProfit],["Other Expenses",summary.otherExpenses]])}</section>
   </div>
   <div className="rpt-detail-analysis-grid">{total("Outstanding Sales Credit",amount(summary.outstanding),"blue")}{total("Net Profit",amount(summary.netProfit),"teal")}</div>
 </div>;
 if(choice==="Sales Comparison")return <div className="rpt-detail-analysis">
   <div className="rpt-detail-analysis-grid">{([{label:"Previous Range",range:data.priorRange,value:data.priorSales},{label:"Current Range",range:data.range,value:summary.netSales}]).map((period,index)=><section className={"rpt-detail-period"+(index?" current":"")} key={period.label}><h3>{tr(period.label)}</h3><small>{dateLabel(period.range)}</small><strong><FinancialAmount value={amount(period.value)}/></strong></section>)}</div>
   {total("Sales Growth",growthText,"amber")}
   {growthText==="—"&&<p className="rpt-detail-note">{tr(data.priorRange?"Growth unavailable: no positive prior sales":"No comparable prior period")}</p>}
 </div>;
 if(choice==="Outstanding Sales Credit")return total("Outstanding Sales Credit",amount(summary.outstanding),"blue");
 if(choice==="Discounts & Returns")return <div className="rpt-detail-analysis"><div className="rpt-detail-summary-card">{rows([["Discount",summary.discount],["Returns",summary.refunds]])}</div>{total("Discounts & Returns",summary.discount!=null&&summary.refunds!=null?amount(Number(summary.discount)+Number(summary.refunds)):"—","rose")}</div>;
 const payments=summary.payments??[];
 return <div className="rpt-detail-analysis"><section className="rpt-detail-summary-card"><h3><AccountBalanceWalletOutlined aria-hidden="true"/>{tr("Sales Payments")}</h3>{payments.length?rows(payments.map(p=>[p.method,p.amount])):<ReportEmpty message={tr(summary.payments?"No records for this report.":"Unavailable")}/>}</section>{total("Payment Total Before Refunds",summary.payments?amount(payments.reduce((n,p)=>n+Number(p.amount),0)):"—","blue")}</div>;
}

function OwnerSalesOverview({data,summary,tr,money,language,openReport}:{data:ReportData;summary:Summary;tr:(s:string)=>string;money:(v:number)=>string;language:"EN"|"SI";openReport:(choice:string)=>void}){
 const amount=(v:unknown)=>v!=null&&v!==""&&Number.isFinite(Number(v))?money(Number(v)):"—";
 const available=(data.tables.products??[]).filter(row=>row.total!=null&&Number(row.total)>0);
 const revenueOrder=[...available].sort((a,b)=>Number(b.total)-Number(a.total));
 // Keep the two previews disjoint and compact; the detail reports retain the full rankings.
 const count=Math.min(3,Math.max(1,Math.floor(revenueOrder.length/2)));
 const top=revenueOrder.slice(0,count),bottom=revenueOrder.slice(count).reverse().slice(0,count);
 const payments=summary.payments??[],settled=payments.reduce((n,p)=>n+Number(p.amount),0);
 const palette=["#80B99B","#86AECF","#80BFBB","#E3BD77","#AA9DCB","#D99CA7"];
 const heading=(title:string,Icon:typeof AssessmentOutlined,choice:string)=> <button type="button" className="rpt-owner-heading" onClick={()=>openReport(choice)} aria-label={tr(title)+" · "+tr("View report")}><Icon aria-hidden="true"/><span>{tr(title)}</span><OpenInNewOutlined className="rpt-heading-arrow" aria-hidden="true"/></button>;
 const financial:[string,unknown][]=[["Gross Sales",summary.grossSales],["Discount",summary.discount],["Returns",summary.refunds],["Net Sales",summary.netSales],["Sales Revenue (excl. tax)",summary.salesRevenue],["Cost of Goods Sold",summary.costOfGoodsSold],["Gross Profit",summary.grossProfit],["Other Expenses",summary.otherExpenses],["Net Profit",summary.netProfit]];
 const lines=(values:[string,unknown][])=> <div className="rpt-owner-lines">{values.map(([name,value])=><div key={name} className={name==="Net Sales"||name==="Net Profit"?"subtotal":name==="Gross Profit"?"gross-profit":""}><span>{tr(name)}</span><strong className={name==="Returns"||name==="Discount"||name==="Other Expenses"?"rpt-owner-deduction":undefined}><FinancialAmount value={amount(value)}/></strong></div>)}</div>;
 const dateLabel=(range:ReportData["range"]|null|undefined)=>range?(range.from&&range.from!==range.to?range.from+" – "+range.to:range.from??("≤ "+range.to)):"";
 const productTable=(rows:Row[],slow:boolean)=>rows.length?<div className="rpt-product-preview-table"><table><thead><tr><th scope="col">{tr("Product")}</th><th scope="col" className="rpt-number">{tr("Net Quantity Sold")}</th><th scope="col" className="rpt-number">{tr("Net Sales")}</th></tr></thead><tbody>{rows.map((row,i)=><tr key={i}><td><strong>{tr(String(row.product))}</strong></td><td className="rpt-number">{row.quantity!=null&&row.quantity!==""&&Number.isFinite(Number(row.quantity))?Number(row.quantity).toLocaleString("en-LK",{maximumFractionDigits:6})+" "+tr(String(row.unit??"")):"—"}</td><td className="rpt-number"><FinancialAmount value={amount(row.total)}/></td></tr>)}</tbody></table></div>:<ReportEmpty message={tr(slow&&available.length?"No additional low-selling products":"No records for this report.")}/>;
 const productPreview=(rows:Row[],slow:boolean)=>{
   const title=slow?"Least Selling Products":"Top Selling Products";
   return <section className={"rpt-owner-panel "+(slow?"rpt-owner-low":"rpt-owner-top")}>
    {heading(title,slow?TrendingDownOutlined:TrendingUpOutlined,title)}
    <div className="rpt-owner-panel-body rpt-owner-product-body">
      {productTable(rows,slow)}
      <button type="button" className="rpt-owner-view-report" onClick={()=>openReport(title)}>{tr("View report")}<OpenInNewOutlined aria-hidden="true"/></button>
    </div>
   </section>;
 };
 return <div className="rpt-owner-grid rpt-owner-desktop">
  <section className="rpt-owner-panel rpt-owner-finance">{heading("Sales & Profit Analysis",CalculateOutlined,"Sales & Profit Analysis")}<div className="rpt-owner-panel-body">
    <div className="rpt-owner-financial">
      <div><h3>{language==="SI"?"විකුණුම් විස්තර":"Sales Details"}</h3>{lines(financial.slice(0,4))}</div>
      <div><h3>{language==="SI"?"පිරිවැය හා ලාභය":"Costs & Profit"}</h3>{lines(financial.slice(4))}</div>
    </div>
    <button type="button" className="rpt-owner-compare-strip" onClick={()=>openReport("Sales Comparison")} aria-label={tr("Sales Comparison")+" · "+tr("View report")}>
      <span className="rpt-owner-compare-heading">{tr("Sales Comparison")}<OpenInNewOutlined aria-hidden="true"/></span>
      <span className="rpt-owner-compare-values">
        <span><span>{tr("Previous Range")}</span><small>{dateLabel(data.priorRange)||"—"}</small><strong><FinancialAmount value={amount(data.priorSales)}/></strong></span>
        <span><span>{tr("Current Range")}</span><small>{dateLabel(data.range)}</small><strong><FinancialAmount value={amount(summary.netSales)}/></strong></span>
      </span>
    </button>
  </div></section>
  <section className="rpt-owner-panel rpt-owner-payments">{heading("Sales Payments",AccountBalanceWalletOutlined,"Sales Receipts Before Refunds")}<div className="rpt-owner-panel-body">
    <div className="rpt-owner-payment-total"><span>{tr("Payment Total Before Refunds")}</span><strong><FinancialAmount value={summary.payments?money(settled):"—"}/></strong></div>
    {payments.length?<><div className="rpt-payment-stack" aria-label={tr("Sale Receipts")}>{payments.map((p,i)=><span key={p.method} style={{flex:Math.max(0,Number(p.amount)),background:palette[i%palette.length]}}/>)}</div><div className="rpt-owner-lines">{payments.map((p,i)=><div key={p.method}><span><i style={{background:palette[i%palette.length]}}/>{tr(p.method)}</span><strong><FinancialAmount value={amount(p.amount)}/></strong></div>)}</div></>:<ReportEmpty message={tr(summary.payments?"No records for this report.":"Unavailable")}/>}
  </div></section>
  <CategoryDonut rows={summary.categorySales??[]} title={tr("Sales by Category")} empty={tr("No records for this report.")} money={money} tr={tr} language={language} onOpen={()=>openReport("Sales by Category")}/>
  {productPreview(top,false)}
  {productPreview(bottom,true)}
 </div>;
}

/** Category contribution is a pie only when all net category values are non-negative. */
function CategoryDonut({rows,title,empty,money,tr,language,onOpen}:{rows:Summary["categorySales"];title:string;empty:string;money:(value:number)=>string;tr:(v:string)=>string;language:"EN"|"SI";onOpen:()=>void}){
 const values=rows.filter(row=>row.sales!==""&&Number.isFinite(Number(row.sales))).map(row=>({name:tr(row.name??"Uncategorized"),value:Number(row.sales)})).filter(row=>row.value!==0).sort((a,b)=>b.value-a.value);
 const total=values.reduce((sum,row)=>sum+row.value,0);
 const signed=values.some(row=>row.value<0);
 const shown=values.length>5&&!signed?[...values.slice(0,5),{name:tr("Others"),value:values.slice(5).reduce((sum,row)=>sum+row.value,0)}]:values;
 const palette=["#80B99B","#79A9D1","#A99ACD","#D6B16F","#70B5AA","#B4BCC4"];
 let offset=0;
 const stops=shown.map((row,i)=>{const start=offset;offset+=total>0?row.value/total*100:0;return palette[i%palette.length]+" "+start+"% "+offset+"%"});
 return <section className="rpt-owner-panel rpt-category-overview rpt-owner-category"><button type="button" className="rpt-owner-heading" onClick={onOpen} aria-label={title+" · "+tr("View report")}><LocalOfferOutlined aria-hidden="true"/><span>{title}</span><OpenInNewOutlined className="rpt-heading-arrow" aria-hidden="true"/></button>
 {!values.length?<ReportEmpty message={empty}/>:<div className={"rpt-category-overview-body"+(shown.length===1?" rpt-category-single":"")+(signed?" rpt-category-signed":"")}>
 {!signed&&total>0?<div className="rpt-overview-donut" role="img" aria-label={title+": "+shown.map(row=>row.name+" "+(row.value/total*100).toFixed(1)+"%").join(", ")} style={{background:"conic-gradient("+stops.join(",")+")"}}><div><small>{tr("Net Sales")}</small><strong><FinancialAmount value={money(total)}/></strong></div></div>:<p className="rpt-category-note">{language==="SI"?"ඍණ ශුද්ධ විකුණුම් ඇති නිසා කාණ්ඩ අගයන් පහත දැක්වේ.":"Signed category totals are listed below because negative sales cannot be shown accurately in a pie chart."}</p>}
 <div className="rpt-overview-legend">{shown.map((row,i)=><div key={i}><i style={{background:signed?(row.value<0?"#b42318":"#80B99B"):palette[i%palette.length]}}/><span>{row.name}</span><strong><FinancialAmount value={money(row.value)}/></strong><small>{!signed&&total>0?(row.value/total*100).toFixed(1)+"%":"—"}</small></div>)}</div></div>}</section>;
}

/** Neutral empty state shared by report tables, audit results and charts. */
function ReportEmpty({message,information=false}:{message:string;information?:boolean}){
 const Icon=information?InfoOutlined:InboxOutlined;
 return <div className="rpt-empty-state" role="status"><Icon aria-hidden="true"/><span>{message}</span></div>;
}
