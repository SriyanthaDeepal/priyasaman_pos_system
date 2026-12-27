import PosPageNavigation from "../../components/common/PosPageNavigation";
import FinancialAmount from "../../components/common/FinancialAmount";
import PosDateTimeFilter,{dateBounds,type DateFilterValue} from "../../components/common/PosDateTimeFilter";
import {retailPreviewEnabled} from "../../retailPreview";
import BusinessDocumentHeader from "../../components/common/BusinessDocumentHeader";
import { documentBusiness } from "../settings/businessProfile";
import PosDropdown from "../../components/common/PosDropdown";
import PrintButton from "../../components/common/PrintButton/PrintButton";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useId, useRef, useState } from "react";
import { ShoppingCartOutlined, InventoryOutlined, LocalShippingOutlined, PeopleOutlined, BusinessOutlined, DescriptionOutlined, VerifiedUserOutlined, RefreshOutlined, DownloadOutlined, ReceiptLongOutlined, AssessmentOutlined, InboxOutlined, InfoOutlined, StorefrontOutlined, PointOfSaleOutlined, UndoOutlined, SearchOutlined, WarehouseOutlined, FilterListOutlined, WarningAmberOutlined, EventBusyOutlined, CheckCircleOutlined, SwapHorizOutlined } from "@mui/icons-material";
import { AnalyticsView, createAnalytics, analyticsValue,type AnalyticsChart } from "./reportAnalytics";
import { requestMessage } from "../../retailApi";
import { loadReport, loadSalesComparison, loadSalesScopes, type ComparisonMode, type SalesComparison, loadInventoryScopes, loadPurchaseScopes, type PurchaseScopes, type PurchaseScope, type SalesScopes, type SalesScope, type InventoryScopes, type InventoryScope, type ReportData, type Row } from "./reportData";
import { reportTables } from "./reportTables";
import { auditRow } from "./auditPresentation";
import "./ReportsPage.css";

type Tab = "Sales Report"|"Inventory Report"|"Purchase Report"|"Customer Report"|"Supplier Report"|"Financial Statements"|"Audit Reports";
type Period = "today"|"week"|"month"|"last"|"all"|"custom";
const tabs:Tab[]=["Sales Report","Inventory Report","Purchase Report","Customer Report","Supplier Report","Financial Statements","Audit Reports"];
const tabIcons=[ShoppingCartOutlined,InventoryOutlined,LocalShippingOutlined,PeopleOutlined,BusinessOutlined,DescriptionOutlined,VerifiedUserOutlined];
const reportChoices:string[][]=[["Top Selling Products","Least Selling Products","Non-moving Products","Outstanding Sales Credit"],["Current Stock","Stock Movements"],["Purchase Orders","Goods Receipts","Supplier Invoices","Purchase Returns"],["Customer Sales Activity","Customer Receivables"],["Supplier Invoice Activity","Supplier Payables"],[],["Audit Activity Log"]];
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
"Sales & Profit":"විකුණුම් හා ලාභය",
"Sales Composition":"විකුණුම් සංයුතිය",
"Payments & Credit":"ගෙවීම් හා ණය",
"Sales Receipts":"විකුණුම් ලැබීම්",
"Analytics Views":"විශ්ලේෂණ දර්ශන",
"Sales Breakdown":"විකුණුම් විස්තර",
"Profit Breakdown":"ලාභ විස්තර",
"Member Performance":"සාමාජික ක්‍රියාකාරීත්වය",
"Loyalty Rewards":"පාරිභෝගික ප්‍රතිලාභ",
"Total Compared Sales":"සංසන්දිත විකුණුම් එකතුව",
"Member Sales Contribution":"සාමාජික විකුණුම් දායකත්වය",
"Previous Period Net Sales":"පෙර කාල සීමාවේ ශුද්ධ විකුණුම්",
"Growth requires a positive previous-period sales total":"වර්ධනය ගණනය කිරීමට පෙර කාල සීමාවේ ශුද්ධ විකුණුම් ධන විය යුතුය",
"Profit uses posted ledger amounts in the selected scope; unallocated expenses may be excluded":"තෝරාගත් පරාසයේ සටහන් කළ ගිණුම් අගයන් මත ලාභය ගණනය වේ; වෙන් නොකළ වියදම් ඇතුළත් නොවිය හැක",
"Category Sales Total":"කාණ්ඩ විකුණුම් එකතුව",
"Category amounts use item-line sales and returns; invoice totals may differ":"කාණ්ඩ අගයන් භාණ්ඩ පේළිවල විකුණුම් හා ආපසු භාර ගැනීම් මත ගණනය වේ; බිල්පත් එකතුව වෙනස් විය හැක",
"Credit Collection":"ණය අයකර ගැනීම",
"Open Credit Invoices":"ණය ශේෂ ඇති බිල්පත්",
"Overdue Credit":"ගෙවීම ප්‍රමාද වූ ණය",
"Credit Without Due Date":"ගෙවීමේ දිනයක් නොමැති ණය",
"Preview due dates are unavailable. Credit is not included in payment receipts.":"පෙරදසුනෙහි ණය ගෙවීමේ දින නොමැත. ගෙවීම් ලැබීම්වලට ණය ඇතුළත් නොවේ.",
"Receipts are before refunds. Credit shows current unpaid balances for selected-period invoices; overdue as of":"ලැබීම්වලින් ආපසු ගෙවීම් අඩු කර නැත. තෝරාගත් කාලයේ බිල්පත්වල වර්තමාන නොගෙවූ ශේෂ; ප්‍රමාද ණය ගණනය කළ දිනය",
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
  "Current Stock": "තොග සාරාංශය",
  "Stock Movements": "තොග චලනයන්",
  "Stock Summary": "තොග සාරාංශය",
  "Not applicable": "අදාළ නැත",
  "No expiry-dated batches in selected scope": "තෝරාගත් තොගයට කල් ඉකුත් වන දින සහිත කාණ්ඩ සටහන් වී නැත.",
  "Stock Value": "තොග වටිනාකම",
  "Expired Items": "කල් ඉකුත් වූ භාණ්ඩ",
  "Expired Quantity": "කල් ඉකුත් වූ ප්‍රමාණය",
  "Expired": "කල් ඉකුත් වී ඇත",
  "Expiry data unavailable": "කල් ඉකුත් වීමේ දත්ත නොමැත",
  "All Warehouses": "සියලු ගබඩා",
  "All Stock Statuses": "සියලු තොග තත්ත්ව",
  "In Stock": "තොග ඇත",
  "Stock Status": "තොග තත්ත්වය",
  "Search product or SKU": "භාණ්ඩය හෝ SKU අනුව සොයන්න",
  "Search stock movements": "තොග වෙනස්වීම් සොයන්න",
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
  "All Suppliers": "සියලු සැපයුම්කරුවන්",
  "Goods Received Value": "භාණ්ඩ ලැබීම් වටිනාකම",
  "Order Value": "ඇණවුම් වටිනාකම",
  "Receiving Status": "ලැබීම් තත්ත්වය",
  "Completed": "සම්පූර්ණයි",
  "Partially Received": "කොටසක් ලැබී ඇත",
  "Pending": "ලැබීමට ඇත",
  "Current receiving status": "වර්තමාන ලැබීම් තත්ත්වය",
  "All suppliers in selected period": "තෝරාගත් කාලයේ සියලු සැපයුම්කරුවන්",
  "Invoice Number": "බිල් අංකය",
  "Original Credit": "මුල් ණය මුදල",
  "Credit Collected": "ලැබුණු ණය මුදල",
  "Credit Adjustments": "ණය ගැලපීම්",
  "Invoice Total": "බිලේ මුළු මුදල",
  "Sales Efficiency": "විකුණුම් කාර්යක්ෂමතාව",
  "Average Sale Lines per Bill": "බිලක සාමාන්‍ය භාණ්ඩ පේළි",
  "Sale lines, not mixed-unit quantities": "භාණ්ඩ පේළි ගණන අනුව",
  "Profitability & Returns": "ලාභදායීතාව හා ආපසු භාර ගැනීම්",
  "Gross Profit Margin": "දළ ලාභ ප්‍රතිශතය",
  "Net Profit Margin": "ශුද්ධ ලාභ ප්‍රතිශතය",
  "Discount Rate": "වට්ටම් ප්‍රතිශතය",
  "Return Rate": "ආපසු භාර ගැනීමේ ප්‍රතිශතය",
  "Discount and return rates use gross sales": "දළ විකුණුම් මත ප්‍රතිශත ගණනය කර ඇත",
  "Loyalty Performance": "පාරිභෝගික ප්‍රතිලාභ",
  "Purchasing Members": "මිලදී ගත් සාමාජිකයන්",
  "Member Invoices": "සාමාජික බිල්පත්",
  "Member Net Sales": "සාමාජික ශුද්ධ විකුණුම්",
  "Points Earned": "උපයාගත් ලකුණු",
  "Points Redeemed": "භාවිත කළ ලකුණු",
  "Loyalty Discounts": "ප්‍රතිලාභ වට්ටම්",
  "Membership uses current customer status; rewards history is not connected": "වර්තමාන සාමාජික තත්ත්වය අනුව; ප්‍රතිලාභ ඉතිහාසය සම්බන්ධ කර නැත",
  "Sales by Branch": "ශාඛා අනුව විකුණුම්",
  "Sales by POS Terminal": "පර්යන්ත අනුව විකුණුම්",
  "Sales by Customer Type": "පාරිභෝගික වර්ගය අනුව විකුණුම්",
  "Customer classification, not the selling price type": "පාරිභෝගික වර්ගය අනුව මිස විකුණුම් මිල වර්ගය අනුව නොවේ",
  "Unassigned terminal": "පර්යන්තයක් නොමැත",
  "Current available stock without recorded sales in selected period": "තෝරාගත් කාලයේ විකුණුම් වාර්තා නොමැති දැනට ඇති තොග",
  "Current unpaid balances for invoices in selected period": "තෝරාගත් කාලයේ බිල්පත්වල වර්තමාන හිඟ ශේෂ",
  "Growth unavailable when prior sales are zero or negative": "පෙර විකුණුම් ශුන්‍ය හෝ ඍණ නම් වර්ධනය ගණනය කළ නොහැක",
  "Profit data unavailable — ledger not reconciled": "ලාභ දත්ත ලබා ගත නොහැක",
  "Net Profit by Branch":"ශාඛා අනුව ශුද්ධ ලාභය",
  "Invoices by POS Terminal":"පර්යන්ත අනුව බිල්පත් ගණන",
  "Monthly": "මාසික",
  "Yearly": "වාර්ෂික",
  "Comparison Type": "සංසන්දන වර්ගය",
  "All permitted businesses in selected currency": "තෝරාගත් මුදල් ඒකකයේ අවසර ඇති සියලු ව්‍යාපාර",
  "All permitted branches in selected business": "ව්‍යාපාරයේ අවසර ඇති සියලු ශාඛා",
  "All terminals in selected branches": "තෝරාගත් ශාඛාවල සියලු පර්යන්ත",
  "Selected business, branch and terminal": "තෝරාගත් ව්‍යාපාරය, ශාඛාව සහ පර්යන්තය",
  "Different-currency businesses excluded": "වෙනත් මුදල් ඒකකවල ව්‍යාපාර ඇතුළත් කර නැත",
  "Partial first or last periods follow selected dates": "මුල් හා අවසන් කාල කොටස් තෝරාගත් දින අනුවයි",
  "Analytics": "විශ්ලේෂණය",
  "Detailed Reports": "විස්තරාත්මක වාර්තා",
  "Stock Value by Category": "කාණ්ඩ අනුව තොග වටිනාකම",
  "Stock Value by Warehouse": "ගබඩා අනුව තොග වටිනාකම",
  "Current stock snapshot": "වර්තමාන තොග තත්ත්වය",
  "Stock lines, not mixed-unit quantities": "තොග පේළි ගණන",
  "Selected period": "තෝරාගත් කාල සීමාව",
  "Stock with No Recorded Sales": "විකුණුම් වාර්තා නොමැති තොග",
  "With sale movements": "විකුණුම් සහිත",
  "Without sale movements": "විකුණුම් රහිත",
  "Current positive stock lines; sale movements in selected period": "තෝරාගත් කාලයේ විකුණුම් අනුව දැනට ඉතිරි තොග පේළි",
  "Expiry Distribution": "කල් ඉකුත්වීම් අනුව තොග",
  "No recorded expired stock": "කල් ඉකුත් වූ තොග වාර්තා නැත",
  "Purchases by Supplier": "සැපයුම්කරුවන් අනුව මිලදී ගැනීම්",
  "Supplier invoice value": "සැපයුම්කරු බිල්පත් වටිනාකම",
  "Purchase Order Receiving Status": "ඇණවුම් ලැබීම් තත්ත්වය",
  "Current receiving status of orders in selected period": "තෝරාගත් කාලයේ ඇණවුම්වල වර්තමාන ලැබීම් තත්ත්වය",
  "Purchasing Trend": "මිලදී ගැනීමේ ප්‍රවණතාව",
  "Goods Received by Supplier": "සැපයුම්කරුවන් අනුව භාණ්ඩ ලැබීම්",
  "Purchase Returns by Supplier": "සැපයුම්කරුවන් අනුව ආපසු යැවීම්",
  "Active Customer Accounts": "සක්‍රිය පාරිභෝගික ගිණුම්",
  "Active Supplier Accounts": "සක්‍රිය සැපයුම්කරු ගිණුම්",
  "Overdue Balance": "කල් ඉකුත් වූ ශේෂය",
  "Top Customers": "වැඩිම මිලදී ගැනීම් කළ පාරිභෝගිකයන්",
  "Closing balances through selected end date": "තෝරාගත් අවසන් දිනය දක්වා ශේෂ",
  "Current Invoice Aging": "වර්තමාන බිල්පත් කාල විශ්ලේෂණය",
  "Not overdue": "කල් ඉකුත් වී නැත",
  "Customer Invoice Activity": "පාරිභෝගික බිල්පත් ක්‍රියාකාරකම්",
  "Income vs Expenses": "ආදායම් හා වියදම්",
  "Profit Comparison": "ලාභ සංසන්දනය",
  "Operating Expense Distribution": "මෙහෙයුම් වියදම් බෙදාහැරීම",
  "Cash Flow by Activity": "ක්‍රියාකාරකම් අනුව මුදල් ප්‍රවාහය",
  "Events by Module": "අංශ අනුව විගණන සිදුවීම්",
  "Risk Distribution": "අවදානම් අනුව වර්ගීකරණය",
  "Audit Activity Trend": "විගණන ක්‍රියාකාරකම් ප්‍රවණතාව",
  "All selected records": "තෝරාගත් කාලයේ සියලු වාර්තා",
  "Current branch": "වර්තමාන ශාඛාව",
  "Metric": "දර්ශකය",
  "Value": "අගය",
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
 const [reportChoice,setReportChoice]=useState("Top Selling Products");
 const [analytics,setAnalytics]=useState(false);
 const [comparisonMode,setComparisonMode]=useState<ComparisonMode>("monthly");
 const [comparisonDates,setComparisonDates]=useState<Partial<Record<ComparisonMode,DateFilterValue>>>({});
 const [comparisonResult,setComparisonResult]=useState<{key:string;data?:SalesComparison;error?:string}>();
 const [rankByProfit,setRankByProfit]=useState(false);
 const [selectedRow,setSelectedRow]=useState(-1);
 const [page,setPage]=useState(0);
 const [inventoryScopeResult,setInventoryScopeResult]=useState<{token:string;data?:InventoryScopes;error?:string}>();
 const [inventoryScopeSelection,setInventoryScopeSelection]=useState<{token:string;value:InventoryScope}>();
 const [inventoryStatus,setInventoryStatus]=useState("all");
 const [inventoryPageSize,setInventoryPageSize]=useState("auto");
 const [inventoryRows,setInventoryRows]=useState(12);
 const inventoryArea=useRef<HTMLDivElement>(null);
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
 const inventoryReport=section==="inventory";
 const inventoryCurrent=inventoryReport&&!analytics&&reportChoice==="Current Stock";
 const purchaseReport=section==="purchases";
 const selectReport=(choice:string)=>{if(section==="financial")setStatement(choice);else setReportChoice(choice);setRankByProfit(false);setQuery("");setPage(0);setSelectedRow(-1);};
 const toggleAnalytics=()=>{
   if(!analytics&&inventoryCurrent){setPeriod("today");setCustomFrom("");setCustomTo("");setTimeFrom("");setTimeTo("");}
   setAnalytics(v=>!v);
 };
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
 const inventoryScopes=inventoryScopeResult?.token===token?inventoryScopeResult.data:undefined;
 const selectedInventoryScope=inventoryScopeSelection?.token===token?inventoryScopeSelection.value:undefined;
 const inventoryBusiness=inventoryScopes?.businesses.find(b=>b.id===selectedInventoryScope?.business);
 const inventoryBranches=inventoryBusiness?.branches??[];
 const inventoryWarehouses=inventoryBranches.filter(b=>selectedInventoryScope?.branch==="all"||b.id===selectedInventoryScope?.branch).flatMap(b=>b.warehouses.map(w=>({...w,branchName:b.name})));
 useEffect(()=>{
   if(!inventoryReport)return;
   let active=true;
   void loadInventoryScopes(token).then(data=>{
     if(!active)return;
     setInventoryScopeResult({token,data});
     setInventoryScopeSelection(old=>{
       const previous=old?.token===token?old.value:undefined;
       const business=data.businesses.find(b=>b.id===previous?.business)??data.businesses.find(b=>b.id===data.currentBusiness)??data.businesses[0];
       if(!business)return undefined;
       const priorBranch=previous&&previous.business===business.id?previous.branch:undefined;
       const branch=priorBranch==="all"||business.branches.some(b=>b.id===priorBranch)?priorBranch!:business.id===data.currentBusiness&&business.branches.some(b=>b.id===data.currentBranch)?data.currentBranch:"all";
       const allowed=business.branches.filter(b=>branch==="all"||b.id===branch).flatMap(b=>b.warehouses);
       const warehouse=previous&&previous.business===business.id&&allowed.some(w=>w.id===previous.warehouse)?previous.warehouse:"all";
       return {token,value:{business:business.id,branch,warehouse}};
     });
   }).catch(e=>{if(active)setInventoryScopeResult({token,error:requestMessage(e)});});
   return ()=>{active=false;};
 },[token,inventoryReport,revision]);
 const inventoryReady=!inventoryReport||!!(inventoryScopes&&selectedInventoryScope&&inventoryBusiness);
 const [purchaseScopeResult,setPurchaseScopeResult]=useState<{token:string;data?:PurchaseScopes;error?:string}>();
 const [purchaseScopeSelection,setPurchaseScopeSelection]=useState<{token:string;value:PurchaseScope}>();
 const [purchaseSupplier,setPurchaseSupplier]=useState("");
 const purchaseScopes=purchaseScopeResult?.token===token?purchaseScopeResult.data:undefined;
 const selectedPurchaseScope=purchaseScopeSelection?.token===token?purchaseScopeSelection.value:undefined;
 const purchaseBusiness=purchaseScopes?.businesses.find(b=>b.id===selectedPurchaseScope?.business);
 const purchaseBranches=purchaseBusiness?.branches??[];
 useEffect(()=>{
   if(!purchaseReport)return;
   let active=true;
   void loadPurchaseScopes(token).then(data=>{
     if(!active)return;
     setPurchaseScopeResult({token,data});
     setPurchaseScopeSelection(old=>{
       const previous=old?.token===token?old.value:undefined;
       const business=data.businesses.find(b=>b.id===previous?.business)??data.businesses.find(b=>b.id===data.currentBusiness)??data.businesses[0];
       if(!business)return undefined;
       const priorBranch=previous&&previous.business===business.id?previous.branch:undefined;
       const branch=priorBranch==="all"||business.branches.some(b=>b.id===priorBranch)?priorBranch!:business.id===data.currentBusiness&&business.branches.some(b=>b.id===data.currentBranch)?data.currentBranch:"all";
       if(old?.token===token&&old.value.business===business.id&&old.value.branch===branch)return old;
       return {token,value:{business:business.id,branch}};
     });
   }).catch(e=>{if(active)setPurchaseScopeResult({token,error:requestMessage(e)});});
   return ()=>{active=false;};
 },[token,purchaseReport,revision]);
 const purchaseReady=!purchaseReport||!!(purchaseScopes&&selectedPurchaseScope&&purchaseBusiness);
 const setPurchaseScope=(value:PurchaseScope)=>{
   if(value.business!==selectedPurchaseScope?.business){setPeriod("today");setCustomFrom("");setCustomTo("");setTimeFrom("");setTimeTo("");}
   setPurchaseScopeSelection({token,value});setPurchaseSupplier("");setQuery("");setPage(0);setSelectedRow(-1);
 };
 const reportReady=salesReady&&inventoryReady&&purchaseReady;
 const setInventoryScope=(value:InventoryScope)=>{
   if(value.business!==selectedInventoryScope?.business){setPeriod("today");setCustomFrom("");setCustomTo("");setTimeFrom("");setTimeTo("");}
   setInventoryScopeSelection({token,value});setPage(0);setSelectedRow(-1);setInventoryStatus("all");setQuery("");
 };
 const [result, setResult] = useState<{ key: string; data?: ReportData; error?: string }>();
 const supportsTime=section!=="financial"&&(section!=="inventory"||analytics||reportChoice==="Stock Movements")&&!(section==="customers"&&reportChoice==="Customer Receivables"&&!analytics)&&!(section==="suppliers"&&reportChoice==="Supplier Payables"&&!analytics);
 const effectiveFrom=supportsTime?timeFrom:"",effectiveTo=supportsTime?timeTo:"";
 const requestPeriod=inventoryCurrent?"today":period;
 const requestFrom=inventoryCurrent?"":customFrom,requestTo=inventoryCurrent?"":customTo;
 const requestKey = JSON.stringify([token,section, requestPeriod, requestFrom, requestTo, effectiveFrom,effectiveTo,revision,section==="sales"?selectedScope:inventoryReport?selectedInventoryScope:purchaseReport?selectedPurchaseScope:null]);
 useEffect(() => {
   if(!reportReady)return;
   let active = true;
   void loadReport(token, section, requestPeriod, requestFrom, requestTo,effectiveFrom,effectiveTo,section==="sales"?selectedScope:undefined,inventoryReport?selectedInventoryScope:undefined,purchaseReport?selectedPurchaseScope:undefined)
     .then(data => { if (active) setResult({ key: requestKey, data }); })
     .catch(error => { if (active) setResult({ key: requestKey, error: requestMessage(error) }); });
   return () => { active = false; };
 }, [token, section, requestPeriod, requestFrom, requestTo,effectiveFrom,effectiveTo, revision, requestKey,reportReady,selectedScope,inventoryReport,selectedInventoryScope,purchaseReport,selectedPurchaseScope]);
 const data = reportReady&&result?.key === requestKey ? result.data : undefined;
 const comparisonToday=data?.today??dateBounds("today").end;
 const comparisonDefaults:DateFilterValue={period:"custom",start:comparisonMode==="yearly"?String(Number(comparisonToday.slice(0,4))-4)+"-01-01":comparisonMode==="monthly"?comparisonToday.slice(0,4)+"-01-01":comparisonToday.slice(0,7)+"-01",end:comparisonToday,from:"",to:""};
 const comparisonDate=comparisonDates[comparisonMode]??comparisonDefaults;
 const comparisonFrom=comparisonDate.start,comparisonTo=comparisonDate.end;
 const comparisonKey=JSON.stringify([token,comparisonMode,comparisonFrom,comparisonTo,selectedScope,revision]);
 useEffect(()=>{
   if(section!=="sales"||!analytics||!selectedScope||!data)return;
   let active=true;
   void loadSalesComparison(token,comparisonMode,comparisonFrom,comparisonTo,selectedScope)
     .then(value=>{if(active)setComparisonResult({key:comparisonKey,data:value});})
     .catch(e=>{if(active)setComparisonResult({key:comparisonKey,error:requestMessage(e)});});
   return ()=>{active=false;};
 },[token,section,analytics,selectedScope,data,comparisonMode,comparisonFrom,comparisonTo,comparisonKey]);
 const comparisonResponse=comparisonResult?.key===comparisonKey?comparisonResult.data:undefined;
 const comparisonError=comparisonResult?.key===comparisonKey?comparisonResult.error:undefined;
 const comparisonModes:{value:ComparisonMode;label:string}[]=[{value:"monthly",label:"Monthly"},{value:"yearly",label:"Yearly"},{value:"business",label:"Business"},{value:"branch",label:"Branch"},{value:"terminal",label:"Terminal"}];
 const modeLabel=comparisonModes.find(m=>m.value===comparisonMode)?.label??"Monthly";
 const comparisonScopeLabel=comparisonMode==="business"?tr("All permitted businesses in selected currency"):comparisonMode==="branch"?tr("All permitted branches in selected business"):comparisonMode==="terminal"?tr("All terminals in selected branches"):tr("Selected business, branch and terminal");
 const comparisonContext=[tr(modeLabel),comparisonFrom+" – "+comparisonTo,comparisonScopeLabel,...(comparisonResponse?.excludedBusinesses?[tr("Different-currency businesses excluded")+": "+comparisonResponse.excludedBusinesses]:[]),...(comparisonMode==="monthly"||comparisonMode==="yearly"?[tr("Partial first or last periods follow selected dates")]:[])].join(" · ");
 const salesComparisonChart:AnalyticsChart={title:"Sales Comparison",kind:comparisonMode==="monthly"||comparisonMode==="yearly"?"column":"bar",unit:"money",points:comparisonResponse?.points.map(p=>({label:p.label,value:p.value!==""&&Number.isFinite(Number(p.value))?Number(p.value):null}))??null,context:comparisonContext,status:comparisonResponse?undefined:comparisonError?"error":"loading",error:comparisonError};
 const comparisonControls=<div className="rpt-comparison-controls">
   <div className="rpt-comparison-type"><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Comparison Type")} value={comparisonMode} onChange={e=>{const mode=comparisonModes.find(m=>m.value===e.target.value);if(mode)setComparisonMode(mode.value)}}>{comparisonModes.map(m=><option key={m.value} value={m.value}>{tr(m.label)}</option>)}</PosDropdown></div>
   <PosDateTimeFilter language={language} mode="date" max={comparisonToday} value={comparisonDate} onChange={v=>setComparisonDates(old=>({...old,[comparisonMode]:{...v,from:"",to:""}}))} allowLast resetPeriod="month"/>
 </div>;
 const error = purchaseReport&&purchaseScopeResult?.token===token&&purchaseScopeResult.error?purchaseScopeResult.error:purchaseReport&&purchaseScopes&&!purchaseScopes.businesses.length?tr("No records for this report."):inventoryReport&&inventoryScopeResult?.token===token&&inventoryScopeResult.error?inventoryScopeResult.error:inventoryReport&&inventoryScopes&&!inventoryScopes.businesses.length?tr("No records for this report."):section==='sales'&&scopeResult?.token===token&&scopeResult.error?scopeResult.error:section==='sales'&&scopes&&!scopes.businesses.length?tr('No records for this report.'):result?.key === requestKey ? result.error : undefined;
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
 const rankingUnit=(unit:string)=>language==="SI"
   ? ({kg:"කිලෝ",g:"ග්‍රෑම්",gram:"ග්‍රෑම්",l:"ලීටර්",litre:"ලීටර්",liter:"ලීටර්",ml:"මිලිලීටර්",pack:"පැකට්",pcs:"ඒකක",piece:"ඒකක",bottle:"බෝතල්",bag:"බෑග්",tin:"ටින්",carton:"කාටන්",box:"පෙට්ටි"} as Record<string,string>)[unit.toLowerCase()]??tr(unit)
   : ({kg:"kg",g:"g",l:"L",ml:"ml",pack:"pack",pcs:"pcs",piece:"pcs"} as Record<string,string>)[unit.toLowerCase()]??unit;
 const knownNumber=(v:unknown)=>v!=null&&v!==""&&Number.isFinite(Number(v));
 const stockStatus=(row:Row)=>!knownNumber(row.available)?"Unavailable":Number(row.available)<=0?"Out of Stock":knownNumber(row.reorder)&&Number(row.available)<=Number(row.reorder)?"Low Stock":"In Stock";
 const reportSections = data && !(retailPreviewEnabled&&section==="financial") ? reportTables(data, section, statement) : [];
 const purchaseSuppliers=purchaseReport&&data?[...new Map<string,string>(["orders","receipts","invoices","returns"].flatMap(key=>(data.tables[key]??[]).filter(row=>row.supplierId!=null).map(row=>[String(row.supplierId),String(row.supplier)] as const))).entries()].sort((a,b)=>a[1].localeCompare(b[1])):[];
 const effectivePurchaseSupplier=purchaseSuppliers.some(([id])=>id===purchaseSupplier)?purchaseSupplier:"";
 const purchaseSupplierLabel=purchaseSuppliers.find(([id])=>id===effectivePurchaseSupplier)?.[1]??"";
 const search = query.trim().toLowerCase();
 const auditEvents = section === "audit" ? (data?.tables.audit ?? []).map(row => auditRow(row, tr, money)) : [];
 const visibleTables = reportSections.map(table => ({ ...table,
   rows: (section === "audit" ? auditEvents : table.rows).filter(row => {
   if (section === "audit" && ((auditModule && row.module !== auditModule) || (auditRisk && row.risk !== auditRisk))) return false;
   if(inventoryCurrent&&table.title==="Current Stock"){
     if(inventoryStatus==="Expired Items"&&(!knownNumber(row.expiredQuantity)||Number(row.expiredQuantity)<=0))return false;
     if(inventoryStatus!=="all"&&inventoryStatus!=="Expired Items"&&stockStatus(row)!==inventoryStatus)return false;
   }
   if(purchaseReport&&effectivePurchaseSupplier&&String(row.supplierId)!==effectivePurchaseSupplier)return false;
   if (!search) return true;
   const value = [...table.columns.map(([field,,kind]) => format(row[field], kind)),
     ...(section === "audit" ? [tr(String(row.module)), tr(String(row.risk))] : []),
     ...((section === "sales" || inventoryCurrent) && row.unit ? [rankingUnit(String(row.unit))] : []),
     ...(inventoryCurrent&&table.title==="Current Stock"?[tr(stockStatus(row)),Number(row.expiredQuantity)>0?tr("Expired"):""]:[])].join(" ");
   return value.toLowerCase().includes(search) || matchesSinglish(search, value);
 }) }));
 const reportTitle = analytics?tr(tab)+" · "+tr("Analytics"):section==="financial"?statement:inventoryCurrent?"Stock Summary":reportChoice;
 const chosenTables=(section==="financial"?visibleTables:visibleTables.filter(table=>table.title===reportChoice)).map(table=>rankByProfit&&section==="sales"&&table.title==="Top Selling Products"?{...table,rows:table.rows.filter(row=>row.profit!=null&&row.profit!==""&&Number.isFinite(Number(row.profit))).sort((a,b)=>Number(b.profit)-Number(a.profit))}:table);
 const screenTables=chosenTables;
 const analyticsModel=data&&analytics?createAnalytics(data,section,auditEvents,retailPreviewEnabled,section==="sales"?salesComparisonChart:undefined):undefined;
 const pageSize=inventoryPageSize==="auto"?inventoryRows:Number(inventoryPageSize);
 const pageCount=Math.max(1,Math.ceil(Math.max(0,...screenTables.map(t=>t.rows.length))/pageSize));
 useEffect(()=>{
   if(analytics||section==="financial"||inventoryPageSize!=="auto"||!data)return;
   const el=inventoryArea.current;
   if(!el)return;
   let width=0,tallest=0;
   const measure=()=>{
     const w=el.getBoundingClientRect().width;
     if(w<=0||el.clientHeight<=0)return;
     if(Math.abs(w-width)>1){width=w;tallest=0;}
     tallest=Math.max(tallest,...Array.from(el.querySelectorAll("tbody tr")).map(row=>row.getBoundingClientRect().height));
     const header=el.querySelector("thead")?.getBoundingClientRect().height??40;
     const titleHeight=el.querySelector(".rpt-card-title")?.getBoundingClientRect().height??0;
     const n=Math.max(1,Math.min(50,Math.floor((el.clientHeight-header-titleHeight-4)/Math.max(1,tallest||42))));
     setInventoryRows(old=>old===n?old:n);
   };
   measure();
   const observer=new ResizeObserver(measure);observer.observe(el);
   const table=el.querySelector("table");if(table)observer.observe(table);
   window.addEventListener("resize",measure);
   return ()=>{observer.disconnect();window.removeEventListener("resize",measure);};
 },[analytics,section,inventoryPageSize,data,reportChoice,query,selectedInventoryScope,inventoryStatus,selectedPurchaseScope,effectivePurchaseSupplier,auditModule,auditRisk,rankByProfit]);
 const currentPage=Math.min(page,pageCount-1);
 useEffect(()=>{if(page!==currentPage){setPage(currentPage);setSelectedRow(-1)}},[page,currentPage]);
 const isProfitLoss = !analytics&&section === "financial" && statement === statements[0];
 const asOf = !analytics&&section === "financial" && (statement === statements[1] || statement === statements[3] || statement === statements[4]);
 const timeCaption=effectiveFrom||effectiveTo?" · "+(effectiveFrom||"00:00")+" – "+(effectiveTo||"23:59"):"";
 const reportDates = data && (inventoryCurrent?tr("Stock balances as of")+" "+data.today:((asOf
   ? tr("As at") + " " + (statement === statements[4] ? data.today : data.range.to)
   : data.range.from ? tr("For the period") + " " + data.range.from + (data.range.from!==data.range.to?" – " + data.range.to:"") : tr("Through") + " " + data.range.to)+timeCaption));
 const business = documentBusiness(data ? tr(data.businessName) : "");
 const otherBusiness=(section==="sales"&&selectedScope?.business!==scopes?.currentBusiness)||(inventoryReport&&selectedInventoryScope?.business!==inventoryScopes?.currentBusiness)||(purchaseReport&&selectedPurchaseScope?.business!==purchaseScopes?.currentBusiness);
 const terminalLabel=section==="sales"?(selectedScope?.terminal==="all"?tr("All Terminals"):scopeTerminals.find(t=>t.id===selectedScope?.terminal)?.code??""):"";
 const masthead = data && <header className="rpt-document-heading">
   {otherBusiness?<div className="rpt-document-company">{data.businessName}</div>:<BusinessDocumentHeader business={business} language={language} />}
   {data.branchName && <div>{tr(data.branchName)}{terminalLabel?" · "+terminalLabel:""}{inventoryReport?" · "+tr(data.warehouseName??"All Warehouses"):""}</div>}
   <h2>{tr(reportTitle)}</h2>
   <p>{reportDates} · {tr("Currency")} {data.currency}</p>
   {!analytics&&purchaseReport&&purchaseSupplierLabel&&<p>{tr("Supplier")}: {purchaseSupplierLabel}</p>}
 {section==="sales"&&data.priorRange&&<p>{tr("Previous Range")}: {data.priorRange.from} – {data.priorRange.to}</p>}
   {isProfitLoss && <p>{data.priorRange
     ? tr("Prior Period") + " " + data.priorRange.from + " – " + data.priorRange.to
     : tr("No comparable prior period")}</p>}
 </header>;
 const renderTables = (source:typeof visibleTables,screen=false) => source.map(table => {
   // The on-screen product list follows the inventory quantity/unit pattern.
   // Printed reports and CSVs retain the existing individual fields.
   const ranking=screen&&section==="sales"&&["Top Selling Products","Least Selling Products","Non-moving Products"].includes(table.title);
   const stockTable=screen&&inventoryCurrent&&table.title==="Current Stock";
   const purchaseTable=screen&&purchaseReport;
   const columns=stockTable?table.columns.filter(([field])=>!["sku","unit","expiredQuantity"].includes(field)):ranking?table.columns.filter(([field])=>field!=="unit"):table.columns;
   return <section className="rpt-document-section" key={table.title}>
     {(!screen||source.length>1)&&table.title !== reportTitle && <h3>{tr(table.title)}</h3>}
     {table.rows.length ? <div className="rpt-table-scroll rpt-live-table" tabIndex={0} aria-label={tr(table.title)}>
       <table data-pos-columns="" data-pos-dynamic="" className={stockTable?"rpt-stock-report-table":ranking?"rpt-product-ranking-table"+(table.title==="Non-moving Products"?" rpt-product-nonmoving":""):purchaseTable?"rpt-purchase-report-table":undefined}>
         <thead><tr>{columns.map(([field,label,kind]) => <th className={kind === "money" || kind === "number" ? "rpt-number" : undefined} key={field} scope="col" title={purchaseTable&&field==="status"?tr("Current receiving status"):undefined}>{tr(label)}</th>)}{stockTable&&<th scope="col">{tr("Stock Status")}</th>}</tr></thead>
         <tbody>{(screen&&section!=="financial"?table.rows.slice(currentPage*pageSize,currentPage*pageSize+pageSize):table.rows).map((row,index) => row.style === "section"
           ? <tr className="rpt-ledger-section" key={index}><th scope="rowgroup" colSpan={columns.length}>{tr(String(row.metric))}</th></tr>
           : <tr className={row.style === "total" ? "rpt-ledger-total" : screen&&selectedRow===index?"rpt-selected-row":undefined} key={index} onClick={screen&&!inventoryReport&&!purchaseReport?()=>setSelectedRow(index):undefined}>{columns.map(([field,,kind]) => {
             const value=format(row[field],kind);
             const numeric=kind==="money"||kind==="number";
             const amount=Number(row[field]);
             const known=row[field]!=null&&row[field]!==""&&Number.isFinite(amount);
             const amountClass=ranking&&kind==="money"? !known?" rpt-ranking-unknown":amount<0?" rpt-ranking-negative":" rpt-ranking-positive":"";
             return <td className={(numeric?"rpt-number":"")+amountClass+(ranking&&field==="product"?" rpt-ranking-name":section==="sales"&&table.title==="Outstanding Sales Credit"&&field==="outstanding"?" rpt-ranking-negative":purchaseTable&&field==="reference"?" rpt-purchase-reference":purchaseTable&&kind==="money"&&known?" rpt-purchase-amount":"")||undefined} key={field}>
               {purchaseTable&&field==="status"&&row.status?<span className={"rpt-stock-status "+(row.status==="Completed"?"green":row.status==="Partially Received"?"blue":"amber")}>{row.status==="Completed"?<CheckCircleOutlined/>:row.status==="Partially Received"?<InfoOutlined/>:<WarningAmberOutlined/>}{value}</span>:stockTable&&field==="product"?<div className="rpt-stock-product"><strong>{value}</strong><small>{row.sku??"—"}</small></div>:stockTable&&["quantity","reserved","available","reorder"].includes(field)&&known?<span className="rpt-ranking-quantity"><strong>{value}</strong>{row.unit&&<small>{rankingUnit(String(row.unit))}</small>}</span>:ranking&&field==="quantity"&&known?<span className="rpt-ranking-quantity"><strong>{value}</strong>{row.unit&&<small>{rankingUnit(String(row.unit))}</small>}</span>:screen&&kind==="money"?<FinancialAmount value={value}/>:value}
             </td>;
           })}{stockTable&&<td><div className="rpt-stock-status-list"><span className={"rpt-stock-status "+(stockStatus(row)==="Out of Stock"?"red":stockStatus(row)==="Low Stock"?"amber":stockStatus(row)==="In Stock"?"green":"unknown")}>{stockStatus(row)==="In Stock"?<CheckCircleOutlined/>:stockStatus(row)==="Low Stock"||stockStatus(row)==="Out of Stock"?<WarningAmberOutlined/>:<InfoOutlined/>}{tr(stockStatus(row))}</span>{knownNumber(row.expiredQuantity)&&Number(row.expiredQuantity)>0&&<span className="rpt-stock-status red"><EventBusyOutlined/>{tr("Expired")}: {format(row.expiredQuantity,"number")} {rankingUnit(String(row.unit??""))}</span>}</div></td>}</tr>)}</tbody>
       </table>
     </div> : screen?<ReportEmpty message={tr("No records for this report.")}/>:<p>{tr("No records for this report.")}</p>}
   </section>;
 });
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
   {!analytics&&section==="sales"&&reportChoice==="Outstanding Sales Credit"&&<p>{tr("Current unpaid balances for invoices in selected period")} · {data.today}</p>}
   {!analytics&&section==="sales"&&reportChoice==="Non-moving Products"&&<p>{tr("Current available stock without recorded sales in selected period")} · {data.today}</p>}
   {analyticsModel?<>{analyticsModel.note&&<p>{tr(analyticsModel.note)}{(analyticsModel.note==="Stock balances as of"||analyticsModel.note==="Current invoice aging as of")?" "+data.today:""}</p>}{!!analyticsModel.metrics.length&&<section><h3>{tr("Analytics")}</h3><table><thead><tr><th>{tr("Metric")}</th><th>{tr("Value")}</th></tr></thead><tbody>{analyticsModel.metrics.map(m=><tr key={m.label}><td>{tr(m.label)}</td><td>{analyticsValue(m.value,m.unit,money,tr,m.notApplicable)}</td></tr>)}</tbody></table></section>}{analyticsModel.charts.map(chart=><section key={chart.title}><h3>{tr(chart.title)}</h3>{chart.context&&<p>{chart.context}</p>}{chart.note&&<p>{tr(chart.note)}{(chart.note==="Current invoice aging as of"||chart.note==="Receipts are before refunds. Credit shows current unpaid balances for selected-period invoices; overdue as of")?" "+data.today:""}</p>}{!chart.points?.length&&(!!chart.related?.length||!!chart.total)&&<p>{tr(chart.status==="loading"?"Loading report…":chart.status==="error"?chart.error??"Unavailable":chart.points===null?"Unavailable":"No records for this report.")}</p>}{(chart.points?.length||chart.related?.length||chart.total)?<table><tbody>{[...(chart.total?[chart.total]:[]),...(chart.points??[]),...(chart.related??[])].map((point,i)=><tr key={i}><td>{tr(point.label)}{point.detail?" · "+point.detail:""}</td><td>{analyticsValue(point.value,point.unit??chart.unit,money,tr)}</td></tr>)}</tbody></table>:<p>{tr(chart.status==="loading"?"Loading report…":chart.status==="error"?chart.error??"Unavailable":chart.points===null?"Unavailable":"No records for this report.")}</p>}</section>)}</>:renderTables(chosenTables)}
 </article>;
 const exportCsv = () => {
   if (!data) return;
   const rows = [[otherBusiness?data.businessName:business.name, data.branchName,terminalLabel,...(inventoryReport?[data.warehouseName??tr("All Warehouses")]:[])], ...(retailPreviewEnabled?[[tr("Preview records — not live accounting records")]]:[]), ...(!otherBusiness?[business.address, business.phone, business.email, business.website, business.taxRegistrationNumber].filter(Boolean).map(detail => [detail]):[]), [tr(reportTitle), reportDates ?? ""], [tr("Currency"), data.currency], ...(!analytics&&purchaseReport&&purchaseSupplierLabel?[[tr("Supplier"),purchaseSupplierLabel]]:[]),
     ...(section==="sales"&&data.priorRange?[[tr("Previous Range"),data.priorRange.from,data.priorRange.to]]:[]),
     ...(isProfitLoss ? [
       [tr("Current Period"), data.range.from ?? "", data.range.to],
       data.priorRange ? [tr("Prior Period"), data.priorRange.from, data.priorRange.to] : [tr("No comparable prior period")],
     ] : []),
     ...(!analytics&&section==="sales"&&reportChoice==="Outstanding Sales Credit"?[[tr("Current unpaid balances for invoices in selected period"),data.today]]:[]),
     ...(!analytics&&section==="sales"&&reportChoice==="Non-moving Products"?[[tr("Current available stock without recorded sales in selected period"),data.today]]:[]),
     ...(!analytics&&section === "financial" && statement === statements[4] ? [[tr("Current invoice aging as of"), data.today]] : []),
     ...(analyticsModel?[...(analyticsModel.metrics.length?[[tr("Metric"),tr("Value"),tr("Unit")]]:[]),...(analyticsModel.note?[[tr(analyticsModel.note),(analyticsModel.note==="Stock balances as of"||analyticsModel.note==="Current invoice aging as of")?data.today:""]]:[]),...analyticsModel.metrics.map(m=>[tr(m.label),m.notApplicable?tr("Not applicable"):m.value??"",m.unit==="money"?data.currency:m.unit==="percent"?"%":tr("Count")]),...analyticsModel.charts.flatMap(chart=>[[],[tr(chart.title)],...(chart.context?[[chart.context]]:[]),...(chart.note?[[tr(chart.note),(chart.note==="Current invoice aging as of"||chart.note==="Receipts are before refunds. Credit shows current unpaid balances for selected-period invoices; overdue as of")?data.today:""]]:[]),...(!chart.points?.length&&(chart.related?.length||chart.total)?[[tr(chart.status==="loading"?"Loading report…":chart.status==="error"?chart.error??"Unavailable":chart.points===null?"Unavailable":"No records for this report.")]]:[]),...((chart.points?.length||chart.related?.length||chart.total)?[...(chart.total?[chart.total]:[]),...(chart.points??[]),...(chart.related??[])].map(point=>[tr(point.label)+(point.detail?" · "+point.detail:""),point.value??"",(point.unit??chart.unit)==="money"?data.currency:(point.unit??chart.unit)==="percent"?"%":tr("Count")]):[[tr(chart.status==="loading"?"Loading report…":chart.status==="error"?chart.error??"Unavailable":chart.points===null?"Unavailable":"No records for this report.")]])])]:chosenTables.flatMap(table => [
       [], [tr(table.title)], table.columns.map(([,label]) => tr(label)),
       ...table.rows.map(row => table.columns.map(([field,,kind]) => {
         const value = row[field];
         return kind === "money" || kind === "number" ? value ?? "" : value == null ? "" : format(value, kind);
       })),
     ])),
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
   link.download = (retailPreviewEnabled?"preview-":"")+section + (analytics?"-analytics":"") + "-" + data.range.to + ".csv";
   link.click();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
   onNotice(tr("Report exported."));
 };
 const reportStatus = error
   ? <div role="alert"><p>{error}</p><button onClick={() => setRevision(value => value + 1)}>{tr("Refresh Report")}</button></div>
   : <p role="status">{tr("Loading report…")}</p>;
 const searchPlaceholder=section==="audit"?"Search user, action, reference...":section==="inventory"?(inventoryCurrent?"Search product or SKU":"Search stock movements"):section==="purchases"?"Search supplier or reference":section==="customers"?"Search customers":section==="suppliers"?"Search suppliers":section==="sales"&&reportChoice==="Outstanding Sales Credit"?"Search customer or invoice":"Search products";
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
       <tbody>{visibleTables[0]?.rows.slice(currentPage*pageSize,currentPage*pageSize+pageSize).map((row,index) => <tr key={index} className={selectedRow===index?"rpt-selected-row":undefined} onClick={()=>setSelectedRow(index)}>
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
   {screenTables.length?renderTables(screenTables,true):<ReportEmpty message={tr("No records for this report.")}/>}
 </article>;
 const choices=section==="financial"?statements:reportChoices[tabs.indexOf(tab)];
 const rowCount=screenTables.reduce((n,t)=>n+t.rows.length,0);

 return <div className={"rpt-page rpt-refined"+(section==="sales"?" rpt-sales-page":"")}>
 <nav className="rpt-tabs" aria-label={tr("Report types")}>{tabs.map((name,i)=>{const Icon=tabIcons[i];return <button key={name} className={tab===name?"active":""} aria-pressed={tab===name} onClick={()=>{setRankByProfit(false);setTab(name);setTimeFrom("");setTimeTo("");setReportChoice(reportChoices[i][0]??"Overview");setQuery("");setAuditModule("");setAuditRisk("");setPage(0);setSelectedRow(-1);setInventoryStatus("all");setPurchaseSupplier("")}}><Icon/>{tr(name)}</button>})}</nav>
 <div className="rpt-refined-workspace">
 <header className={"rpt-refined-toolbar "+(section==="audit"?"rpt-audit-toolbar":section==="sales"?"rpt-sales-toolbar":inventoryReport?"rpt-inventory-toolbar":purchaseReport?"rpt-purchase-toolbar":"")}>
 <div className="rpt-toolbar-filters">
 {section==="sales"&&<div className="rpt-sales-scopes">
    <div className="rpt-scope-filter"><BusinessOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Business")} value={selectedScope?.business??""} disabled={!scopes} onChange={e=>setSalesScope({business:e.target.value,branch:"all",terminal:"all"})}>{!selectedScope&&<option value="">—</option>}{scopes?.businesses.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
    <div className="rpt-scope-filter"><StorefrontOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Branch")} value={selectedScope?.branch??"all"} disabled={!selectedBusiness} onChange={e=>selectedScope&&setSalesScope({...selectedScope,branch:e.target.value,terminal:"all"})}><option value="all">{tr("All Branches")}</option>{scopeBranches.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
    <div className="rpt-scope-filter"><PointOfSaleOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Terminal")} value={selectedScope?.terminal??"all"} disabled={!selectedBusiness} onChange={e=>selectedScope&&setSalesScope({...selectedScope,terminal:e.target.value})}><option value="all">{tr("All Terminals")}</option>{scopeTerminals.map(t=><option key={t.id} value={t.id}>{selectedScope?.branch==="all"&&scopeBranches.length>1?t.branchName+" · ":""}{t.code}</option>)}</PosDropdown></div>
  </div>}{section==="audit"&&!analytics&&searchReport}
 {data&&!inventoryReport&&!purchaseReport&&section!=="sales"&&<div className="rpt-fixed-report-scope" title={tr("Current branch")}><BusinessOutlined/><span>{data.businessName}</span><StorefrontOutlined/><span>{data.branchName}</span></div>}
 {purchaseReport&&<div className="rpt-purchase-scopes">
   <div className="rpt-scope-filter"><BusinessOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Business")} value={selectedPurchaseScope?.business??""} disabled={!purchaseScopes} onChange={e=>setPurchaseScope({business:e.target.value,branch:"all"})}>{!selectedPurchaseScope&&<option value="">—</option>}{purchaseScopes?.businesses.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
   <div className="rpt-scope-filter"><StorefrontOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Branch")} value={selectedPurchaseScope?.branch??"all"} disabled={!purchaseBusiness} onChange={e=>selectedPurchaseScope&&setPurchaseScope({...selectedPurchaseScope,branch:e.target.value})}><option value="all">{tr("All Branches")}</option>{purchaseBranches.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
 </div>}
 {inventoryReport&&<>{!analytics&&<nav className="rpt-inventory-tabs" aria-label={tr("Report Type")}>{choices.map(choice=>{const Icon=choice==="Current Stock"?InventoryOutlined:SwapHorizOutlined;return <button key={choice} className={reportChoice===choice?"active":""} aria-pressed={reportChoice===choice} onClick={()=>{setReportChoice(choice);setQuery("");setPage(0);setSelectedRow(-1);setInventoryStatus("all");setTimeFrom("");setTimeTo("")}}><Icon/>{tr(choice==="Current Stock"?"Stock Summary":choice)}</button>})}</nav>}
 <div className="rpt-inventory-scopes">
   <div className="rpt-scope-filter"><BusinessOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Business")} value={selectedInventoryScope?.business??""} disabled={!inventoryScopes} onChange={e=>setInventoryScope({business:e.target.value,branch:"all",warehouse:"all"})}>{!selectedInventoryScope&&<option value="">—</option>}{inventoryScopes?.businesses.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
   <div className="rpt-scope-filter"><StorefrontOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Branch")} value={selectedInventoryScope?.branch??"all"} disabled={!inventoryBusiness} onChange={e=>selectedInventoryScope&&setInventoryScope({...selectedInventoryScope,branch:e.target.value,warehouse:"all"})}><option value="all">{tr("All Branches")}</option>{inventoryBranches.map(b=><option key={b.id} value={b.id}>{tr(b.name)}</option>)}</PosDropdown></div>
   <div className="rpt-scope-filter"><WarehouseOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} aria-label={tr("Warehouse")} value={selectedInventoryScope?.warehouse??"all"} disabled={!inventoryBusiness} onChange={e=>selectedInventoryScope&&setInventoryScope({...selectedInventoryScope,warehouse:e.target.value})}><option value="all">{tr("All Warehouses")}</option>{inventoryWarehouses.map(w=><option key={w.id} value={w.id}>{selectedInventoryScope?.branch==="all"&&inventoryBranches.length>1?tr(w.branchName)+" · ":""}{tr(w.name)}</option>)}</PosDropdown></div>
 </div>
 {inventoryCurrent&&<PosDateTimeFilter key="inventory-snapshot" language={language} mode="date" todayOnly value={{period:"today",start:data?.today??dateBounds("today").start,end:data?.today??dateBounds("today").end,from:"",to:""}} onChange={()=>{}}/>}
 </>}
 {!inventoryCurrent&&<PosDateTimeFilter key="report-period" language={language} mode={supportsTime?"datetime":"date"} resetPeriod="today" value={{period,...dateBounds(period,customFrom,customTo),from:effectiveFrom,to:effectiveTo}} onChange={v=>{setPeriod(v.period as Period);setCustomFrom(v.start);setCustomTo(v.end);setTimeFrom(v.from);setTimeTo(v.to);setPage(0);setSelectedRow(-1);if(purchaseReport)setPurchaseSupplier("")}}/>}
 </div>
 <div className="rpt-toolbar-actions">
 <button type="button" className={"rpt-control rpt-analytics-toggle"+(analytics?" active":"")} aria-pressed={analytics} onClick={toggleAnalytics}><AssessmentOutlined/>{tr(analytics?"Detailed Reports":"Analytics")}</button>
 <button className="rpt-control" aria-label={tr("Refresh Report")} onClick={()=>setRevision(v=>v+1)}><RefreshOutlined/></button>
 {data&&!(retailPreviewEnabled&&section==="financial")&&<PrintButton content={printContent} documentTitle={reportTitle+" "+data.range.to} paperSize="A4" showPaperMenu={false} label={tr("Print")} onError={error=>onNotice(error.message)}/>}
 <button className="rpt-primary" disabled={!data||retailPreviewEnabled&&section==="financial"} onClick={exportCsv}><DownloadOutlined/>{tr("⇩ Export").replace("⇩ ","")}</button>
 </div>
 </header>
 {data?<main className={"rpt-refined-body"+(analytics?" rpt-analytics-body":" rpt-inventory-body")}>
 {analytics&&analyticsModel?<AnalyticsView model={analyticsModel} tr={tr} money={money} today={data.today} section={section} language={language} comparisonControls={section==="sales"?comparisonControls:undefined}/>:<section className={"rpt-inventory-panel"+(purchaseReport?" rpt-purchase-panel":"")}>
 {purchaseReport?<div className="rpt-purchase-tools"><nav className="rpt-inventory-tabs rpt-purchase-tabs" aria-label={tr("Report Type")}>{choices.map((choice,i)=>{const Icon=[ShoppingCartOutlined,InventoryOutlined,ReceiptLongOutlined,UndoOutlined][i];return <button key={choice} className={reportChoice===choice?"active":""} aria-pressed={reportChoice===choice} onClick={()=>{setReportChoice(choice);setQuery("");setPage(0);setSelectedRow(-1)}}><Icon/>{tr(choice)}</button>})}</nav><div className="rpt-purchase-search">{searchReport}<div className="rpt-scope-filter"><LocalShippingOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu aria-label={tr("Supplier")} value={effectivePurchaseSupplier} onChange={e=>{setPurchaseSupplier(e.target.value);setPage(0)}}><option value="">{tr("All Suppliers")}</option>{purchaseSuppliers.map(([id,name])=><option key={id} value={id}>{name}</option>)}</PosDropdown></div></div></div>:inventoryReport?<div className="rpt-inventory-search">{searchReport}{inventoryCurrent&&<div className="rpt-scope-filter rpt-inventory-status-filter"><FilterListOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu aria-label={tr("Stock Status")} value={inventoryStatus} onChange={e=>{setInventoryStatus(e.target.value);setPage(0);setSelectedRow(-1)}}><option value="all">{tr("All Stock Statuses")}</option>{["In Stock","Low Stock","Out of Stock","Expired Items"].map(status=><option key={status} value={status} disabled={status==="Expired Items"&&data.expiryTracked!==true}>{tr(status)}</option>)}</PosDropdown></div>}</div>:section!=="audit"?<div className="rpt-generic-report-tools">
   {section==="financial"?<div className="rpt-scope-filter rpt-report-choice"><DescriptionOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu aria-label={tr("Report Type")} value={statement} onChange={e=>selectReport(e.target.value)}>{choices.map(choice=><option key={choice} value={choice}>{tr(choice)}</option>)}</PosDropdown></div>:<nav className={"rpt-inventory-tabs rpt-generic-report-tabs"+(section==="sales"?" rpt-sales-report-tabs":"")} aria-label={tr("Report Type")}>{choices.map(choice=><button key={choice} className={reportChoice===choice?"active":""} aria-pressed={reportChoice===choice} onClick={()=>selectReport(choice)}><DescriptionOutlined/>{tr(choice)}</button>)}</nav>}
   {section!=="financial"&&searchReport}
   {section==="sales"&&reportChoice==="Top Selling Products"&&<div className="rpt-scope-filter rpt-rank-filter"><FilterListOutlined className="rpt-scope-icon" aria-hidden="true"/><PosDropdown dashboardMenu aria-label={tr("Revenue")} value={rankByProfit?"profit":"sales"} onChange={e=>{setRankByProfit(e.target.value==="profit");setPage(0);setSelectedRow(-1)}}><option value="sales">{tr("Revenue")}</option><option value="profit">{tr("Profit")}</option></PosDropdown></div>}
 </div>:null}
 {section==="sales"&&reportChoice==="Non-moving Products"&&<div className="rpt-inventory-caption">{tr("Current available stock without recorded sales in selected period")}</div>}
 {section==="sales"&&reportChoice==="Outstanding Sales Credit"&&<div className="rpt-inventory-caption">{tr("Current unpaid balances for invoices in selected period")}</div>}
 {inventoryReport&&!inventoryCurrent&&<div className="rpt-inventory-caption">{reportDates}<span>{tr("Stock balances as of")} {data.today}</span></div>}
 <div className={"rpt-inventory-table-area"+(section==="audit"?" rpt-inline-audit-area":"")} ref={inventoryArea}>{section==="audit"?auditTable:reportDocument}</div>
 {section!=="financial"&&<footer className="rpt-refined-footer rpt-detail-pagination rpt-inventory-pagination"><span>{tr("Showing")} {rowCount?currentPage*pageSize+1:0}–{Math.min(rowCount,(currentPage+1)*pageSize)} / {rowCount}</span><PosPageNavigation language={language} page={currentPage} pageCount={pageCount} disabled={!rowCount} onChange={n=>{setPage(n);setSelectedRow(-1)}}/><label>{tr("Rows per page:")} <PosDropdown aria-label={tr("Rows per page:")} value={inventoryPageSize} onChange={e=>{setInventoryPageSize(e.target.value);setPage(0);setSelectedRow(-1)}}><option value="auto">{tr("Auto")}</option>{[8,12,20,50].map(n=><option key={n} value={n}>{n}</option>)}</PosDropdown></label></footer>}
 </section>}
 </main>:<main className="rpt-refined-body">{reportStatus}</main>}
</div></div>;
}

/** Neutral empty state shared by report tables, audit results and charts. */
function ReportEmpty({message,information=false}:{message:string;information?:boolean}){
 const Icon=information?InfoOutlined:InboxOutlined;
 return <div className="rpt-empty-state" role="status"><Icon aria-hidden="true"/><span>{message}</span></div>;
}





