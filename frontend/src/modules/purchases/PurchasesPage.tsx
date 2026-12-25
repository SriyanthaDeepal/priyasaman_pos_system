import PosDateTimeFilter,{dateBounds} from "../../components/common/PosDateTimeFilter";
import FinancialAmount from "../../components/common/FinancialAmount";
import { retailPreviewEnabled } from "../../retailPreview";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { ensureRetailRegister } from "../../retailApi";
function demoPurchaseDate(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
type FinanceDate={period:string;start:string;end:string};
const allFinanceDates:FinanceDate={period:"all",start:"",end:""};
function financeRange(value:FinanceDate){if(value.period==="all")return {start:"",end:""};if(value.period==="custom")return {start:value.start,end:value.end};return {start:demoPurchaseDate(0),end:demoPurchaseDate(value.period==="today"?0:Number(value.period))}}
function financeMatches(date:string|undefined,value:FinanceDate,unresolved:boolean){if(value.period==="all")return true;if(!date)return false;const range=financeRange(value),day=date.slice(0,10);return day<=range.end&&(day>=range.start||(unresolved&&day<demoPurchaseDate(0)))}
function FinanceDatePicker({value,onChange,language,disabled}:{value:FinanceDate;onChange:(value:FinanceDate)=>void;language:"EN"|"SI";disabled:boolean}){
 return <PosDateTimeFilter language={language} mode="date" allowAll futurePresets resetPeriod="all" disabled={disabled} value={{...value,from:"",to:""}} onChange={v=>onChange({period:v.period,start:v.start,end:v.end})}/>;
}
function purchaseDateRange(period: string, custom: {start:string;end:string}) {
  const end = new Date(); const start = new Date(end);
  const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  if(period==="all") return {start:"",end:""};
  if(period==="custom") return custom;
  if(period==="yesterday"){start.setDate(start.getDate()-1);end.setDate(end.getDate()-1);}
  if(period==="week") start.setDate(start.getDate()-((start.getDay()+6)%7));
  if(period==="month") start.setDate(1);
  if(period==="lastmonth"){start.setMonth(start.getMonth()-1,1);end.setDate(0);}
  if(period==="year") start.setMonth(0,1);
  return {start:local(start),end:local(end)};
}
import PosDropdown from "../../components/common/PosDropdown";

import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccountBalanceOutlined, SwapHorizOutlined, Add, ArrowBack, ArrowBackIosNew, ArrowForwardIos, CalendarMonthOutlined, CheckCircleOutlined, CheckCircle, AccessTime, PauseCircleOutlined, PersonOutlined, Close, DescriptionOutlined, LocalShippingOutlined, PaymentsOutlined, Search, ShoppingCartCheckoutOutlined, KeyboardOutlined, QrCodeScannerOutlined } from "@mui/icons-material";
import ProductThumbnail from "../products/ProductThumbnail";
import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";

import "./PurchasesPage.css";
import { newRequestKey, requestMessage, RetailRequestError, retailPages, retailRequest } from "../../retailApi";
import { loadSuppliers, type SupplierRecord } from "../suppliers/supplierApi";
import { accepted, invoiceAmounts, invoiceReceiptOpen, loadPurchaseAccounts, loadPurchaseOrders, purchaseProducts, returnable, variantLabel, type PurchaseAccount, type PurchaseInvoice, type PurchaseOrder, type PurchaseProduct } from "./purchaseApi";
import PurchaseDocuments, { type PurchaseDocument } from "./PurchaseDocuments";
import PurchaseOrderActions from "./PurchaseOrderActions";
import type { ProductData } from "../products/productApi";

type Status = "Pending" | "Partially Received" | "Completed" | "Cancelled";
type Payment = "Pending" | "Partial" | "Paid";
type PurchaseLine = { productId: string; name: string; qty: number; unitPrice: number; receivedQty?: number; sellingPrice?: number; wholesalePrice?: number; originalWholesalePrice?: number; rejectedQty?: number; orderItemId?: string };
type Purchase = { id: string; supplier: string; date: string; expected: string; status: Status; lines: PurchaseLine[]; source: PurchaseOrder; invoices: PurchaseInvoice[] };
type Props = { token: string; language?: "EN" | "SI"; businessName: string; openNewOnMount?: boolean; productData: ProductData; onNotice: (message: string) => void; onStockChanged: () => Promise<void>; postingRef: { current: boolean } };
const subtotal = (p: Purchase) => p.invoices.reduce((sum, row) => sum + Number(row.total) + Number(row.discount) - Number(row.tax), 0);
const total = (p: Purchase) => p.invoices.reduce((sum, row) => sum + Number(row.total), 0);
const outstanding = (p: Purchase) => p.invoices.reduce((sum, row) => sum + invoiceAmounts(row).outstanding, 0);
const paymentStatus = (p: Purchase): Payment => !p.invoices.length ? "Pending" : p.invoices.every(row=>invoiceAmounts(row).payable===0) ? "Paid"
  : p.invoices.some(row => {const amounts=invoiceAmounts(row);return amounts.paid+amounts.pending>0}) ? "Partial" : "Pending";
type PlannedReturn = { receiptItemId: string; quantity: number; reason: string; unitPrice?: number };
const nearExpiryDays=30;
function expiryReturnReason(date?:string|null):"Expired"|"Near expiry"|undefined {
  const day=date?.slice(0,10);if(!day||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day)))return undefined;
  return day<demoPurchaseDate(0)?"Expired":day<=demoPurchaseDate(nearExpiryDays)?"Near expiry":undefined;
}
const validReturnUnitPrice=(price:number)=>Number.isFinite(price)&&price>=0&&price<=1e12&&Number(price.toFixed(4))===price;
const returnLineCredit=(quantity:number,price:number)=>Number((quantity*price).toFixed(4));
const newDraft = () => ({ returns: [] as PlannedReturn[], dismissedReturns: [] as string[], supplier: "", expected: demoPurchaseDate(0), warehouse: "", lines: [] as PurchaseLine[] });
const decimalText = (value: number, digits = 6) => value.toFixed(digits).replace(/\.?0+$/, "");

function ReceiptNumberInput({ id, label, value, min=0, max, step, invalid, describedBy, onChange }: {
  id?: string; label: string; value: number; min?: number; max?: number; step: string; invalid?: boolean; describedBy?: string; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return <input id={id} type="number" inputMode="decimal" aria-label={label} aria-invalid={invalid||undefined} aria-describedby={describedBy} min={min} max={max} step={step}
    value={draft ?? value} onFocus={() => setDraft("")} onBlur={() => setDraft(undefined)}
    onChange={event => {
      const input = event.currentTarget;
      setDraft(input.value);
      if (Number.isFinite(input.valueAsNumber)) onChange(input.valueAsNumber);
    }} />;
}

function toPurchase(source: PurchaseOrder, products: Map<string, PurchaseProduct>): Purchase {
  const orderLines = source.purchaseOrderItem_orderId_list;
  const invoices = [...new Map(orderLines.flatMap(line => line.receiptItem_orderItemId_list.flatMap(receipt =>
    receipt.receiptMatch_receiptItemId_list.map(({ invoiceItem }) => [invoiceItem.invoice.id, invoiceItem.invoice] as const)))).values()];
  const lines = orderLines.map(line => {
    const item = products.get(line.productUnitId);
    const received = line.receiptItem_orderItemId_list;
    const quantity = received.reduce((sum, row) => sum + accepted(row), 0);
    const unitCost = quantity > 0 ? received.reduce((sum, row) => sum + accepted(row) * Number(row.unitCost), 0) / quantity : 0;
    return { productId: line.productUnitId, name: item?.name ?? variantLabel(line.variant.product.name, line.variant.displayName),
      qty: Number(line.quantity), receivedQty: Number(quantity.toFixed(6)), unitPrice: unitCost, orderItemId: line.id,
      sellingPrice: item?.price,
    };
  });
  const status: Status = lines.every(line => (line.receivedQty ?? 0) >= line.qty) ? "Completed"
    : lines.some(line => (line.receivedQty ?? 0) > 0) ? "Partially Received" : "Pending";
  return { id: `PO-${source.document.number.padStart(6, "0")}`, supplier: source.supplier.name,
    date: source.document.businessDate.slice(0, 10), expected: source.expectedDate?.slice(0, 10) ?? "", status, lines, source, invoices };
}
function PurchaseStatusBadge({value,label,detail}:{value:string;label:string;detail?:string}){const key=value.toLowerCase().replaceAll(" ","-");return <span className={"pur-pill "+key} title={detail}>{["Completed","Paid","Cleared"].includes(value)?<CheckCircle/>:["Cancelled","Returned"].includes(value)?<Close/>:["Partial","Partially Received"].includes(value)?<PauseCircleOutlined/>:<AccessTime/>}<span>{label}</span></span>}
const purchaseLabels: Record<string,string> = {
  "Bank": "බැංකුව", "Outstanding": "ගෙවීමට ඉතිරි මුදල", "Cheque Details": "චෙක්පත් විස්තර", "Supplier Payment Details": "සැපයුම්කරුගේ ගෙවීම් විස්තර", "No cheque selected.": "චෙක්පතක් තෝරා නැත",
 "Back":"ආපසු",
 "Wholesale Price":"තොග මිල", "Retail Price":"සිල්ලර මිල", "Wholesale Price (Rs.)":"තොග මිල (රු.)", "Retail Price (Rs.)":"සිල්ලර මිල (රු.)",
 "Receive all":"සියල්ල ලැබුණි","Accepted Qty":"භාරගත් ප්‍රමාණය","Payment Covered":"ගෙවූ මුදල","Excess Payment":"වැඩිපුර ගෙවන මුදල","Buying":"ගැනුම් මිල","Selling":"විකුණුම් මිල","Receive":"ලැබුණි","Save (F10)":"සුරකින්න (F10)","Payment requires an accepted quantity.":"ගෙවීම සඳහා භාණ්ඩ භාරගත යුතුය.","Receive / Reject Qty":"ලැබුණු / ආපසු යවන ප්‍රමාණය",
 "Bank clearance not confirmed":"චෙක්පත බැංකුවෙන් මුදල් වූ බව තහවුරු කර නැත.",
 "Next 7 Days":"ඉදිරි දින 7","Next 14 Days":"ඉදිරි දින 14","Next 30 Days":"ඉදිරි දින 30","Specific date or date range":"දිනයක් හෝ කාල සීමාවක්","Select a valid date range.":"වලංගු දින පරාසයක් තෝරන්න.","Selected Period Total":"තෝරාගත් කාලයේ මුළු මුදල","Recorded Balance":"දැනට ඇති ශේෂය","Projected Balance":"අපේක්ෂිත ශේෂය","Additional Funds Required":"එක් කළ යුතු මුදල","Bank Account Forecast":"බැංකු ගිණුම් සාරාංශය","Supplier Payment Forecast":"සැපයුම්කරුවන්ට ගෙවීම් සාරාංශය","Unavailable":"ලබා ගත නොහැක","Unknown Due Date":"ගෙවිය යුතු දිනය නොදනී","Unassigned Bank":"බැංකු ගිණුමක් නොමැත","Includes unresolved earlier payments through the selected end date.":"අවසන් දිනය දක්වා පියවා නැති පෙර ගෙවීම් ද ඇතුළත් වේ.",
  "Pending Deliveries":"ලැබීමට ඇති ඇණවුම්","Supplier Credit":"සැපයුම්කරුවන්ට ගෙවීමට","All Suppliers":"සියලු සැපයුම්කරුවන්","All Payments":"සියලු ගෙවීම්","Automatic":"ස්වයංක්‍රීය","Pay Later":"පසුව ගෙවීම","Cheque Management":"චෙක්පත් කළමනාකරණය","All Cheques":"සියලු චෙක්පත්","All Bank Accounts":"සියලු බැංකු ගිණුම්","Due Today":"අද ගෙවීමට","Overdue":"කල් ඉකුත් වූ","Upcoming":"ඉදිරියේ ගෙවීමට","Awaiting Clearance":"මුදල් වීමට ඇත","Bank Account Commitments":"බැංකු ගිණුම් අනුව චෙක්පත්","Search supplier or invoice":"සැපයුම්කරු හෝ බිල් අංකය සොයන්න","All Invoices":"සියලු බිල්පත්","Unsaved changes":"සුරැකී නැති වෙනස්කම්","Discard this purchase draft? Unsaved changes will be lost.":"මෙම ඇණවුම ඉවත් කරන්නද? සුරැකී නැති වෙනස්කම් අහිමි වනු ඇත.","Discard":"ඉවත් කරන්න",
  "Total Purchases": "මුළු මිලදී ගැනීම්",
  "Posted supplier invoices": "සටහන් කළ සැපයුම්කරු බිල්පත්",
  "Posted orders": "සටහන් කළ ඇණවුම්",
  "Outstanding Supplier Balance": "සැපයුම්කරුවන්ට ගෙවීමට ඇති මුදල",
  "Selected products": "තෝරාගත් භාණ්ඩ",
  "Product lines": "භාණ්ඩ වර්ග",
  "Ordered product lines": "ඇණවුම් කරන භාණ්ඩ වර්ග",
  "Return product lines": "ආපසු යවන භාණ්ඩ වර්ග",
  "Order quantity": "ඇණවුම් ප්‍රමාණය",
  "Select the expected delivery date.": "භාණ්ඩ ලැබීමට අපේක්ෂිත දිනය තෝරන්න.",
  "A purchase order can contain at most 50 product lines.": "ඇණවුමකට එක් කළ හැකි උපරිම භාණ්ඩ වර්ග ගණන 50 කි.",
  "Enter valid quantities.": "වලංගු ප්‍රමාණ ඇතුළත් කරන්න.",
  "Received Items":"ලැබුණු භාණ්ඩ", "Return Items":"ආපසු යවන භාණ්ඩ", "Add return":"ආපසු යවන භාණ්ඩ එක් කරන්න", "Return credit":"ආපසු භාණ්ඩ බැර", "Net payable":"ශුද්ධ ගෙවිය යුතු මුදල", "No return items selected.":"ආපසු යවන භාණ්ඩ තෝරා නැත.", "Check return quantities and payment amount.":"ආපසු යවන ප්‍රමාණ සහ ගෙවීම් මුදල පරීක්ෂා කරන්න.", "Expired":"කල් ඉකුත් වූ", "Damaged":"හානි වූ", "Defective":"දෝෂ සහිත", "Near expiry":"කල් ඉකුත් වීමට ආසන්න", "Other":"වෙනත්",
  "No eligible return matches this barcode.":"මෙම බාර්කෝඩ් එකට ගැළපෙන ආපසු යැවිය හැකි භාණ්ඩයක් නොමැත.",
  "No eligible return products found.":"ආපසු යැවිය හැකි භාණ්ඩ හමු නොවීය.",
  "Select a supplier": "සැපයුම්කරුවෙකු තෝරන්න",
  "Warehouse": "ගබඩාව",
  "Loading purchase orders…": "මිලදී ගැනීම් ඇණවුම් පූරණය වෙමින් පවතී…",
  "Remaining Qty": "ලැබීමට ඉතිරි ප්‍රමාණය",
  "Presented Qty": "ලැබුණු මුළු ප්‍රමාණය",
  "Rejected Qty": "ප්‍රතික්ෂේප කළ ප්‍රමාණය",
  "Post Receipt": "භාණ්ඩ ලැබීම සටහන් කරන්න",
  "Only accepted quantities are added to inventory. Record the supplier invoice after posting the receipt.": "භාරගත් ප්‍රමාණය පමණක් තොගයට එක් වේ. භාණ්ඩ ලැබීම සටහන් කළ පසු සැපයුම්කරුගේ බිල්පත සටහන් කරන්න.",
  "Supplier Invoice": "සැපයුම්කරුගේ බිල්පත",
  "Due Date": "ගෙවිය යුතු දිනය",
  "Payment Account": "ගෙවීම් ගිණුම",
  "Available to Pay": "දැන් ගෙවිය හැකි මුදල",
  "Amount Due": "ගෙවිය යුතු මුදල",
  "This Payment": "මෙවර ගෙවන මුදල",
  "Balance After Payment": "ගෙවීමෙන් පසු ඉතිරි මුදල",
  "Cheque Number": "චෙක්පත් අංකය",
  "Reference": "යොමුව",
  "Bank Transfer Reference (Optional)": "බැංකු මාරු යොමු අංකය (අත්‍යවශ්‍ය නොවේ)",
  "Return to Supplier": "සැපයුම්කරුට ආපසු යවන්න",
  "Received Item": "ලැබුණු භාණ්ඩය",
  "Return Qty": "ආපසු යවන ප්‍රමාණය",
  "Supplier Credit Note": "සැපයුම්කරුගේ බැර සටහන",
  "Credit Note Line": "බැර සටහනේ පේළිය",
  "Net Credit": "ශුද්ධ බැර මුදල",
  "Tax Credit": "බදු බැර මුදල",
  "Return Reason": "ආපසු හැරවීමට හේතුව",
  "Confirm Cheque Return": "චෙක්පත ආපසු හැරවීම තහවුරු කරන්න",
  "Record Payment": "ගෙවීම සටහන් කරන්න",
  "No outstanding supplier invoices.": "ගෙවීමට ඇති සැපයුම්කරු බිල්පත් නැත.",
  "Purchase transaction posted.": "මිලදී ගැනීමේ ගනුදෙනුව සටහන් කළා.",
  "Retry Posting": "නැවත උත්සාහ කරන්න",
  "Retry the previous posting with the same details.": "පෙර ගනුදෙනුව එම විස්තර සමඟ නැවත උත්සාහ කරන්න.",
  "Posting could not be confirmed. Retry the same transaction.": "ගනුදෙනුව තහවුරු කළ නොහැකි විය. එම ගනුදෙනුව නැවත උත්සාහ කරන්න.",
  "Save": "සුරකින්න",
  "Receipt posted.": "භාණ්ඩ ලැබීම සටහන් කළා.",
  "Receipt and supplier invoice posted.": "භාණ්ඩ ලැබීම සහ සැපයුම්කරුගේ බිල්පත සටහන් කළා.",
  "Enter a valid supplier invoice date, discount and tax.": "වලංගු බිල්පත් ගෙවීම් දිනයක්, වට්ටමක් සහ බදු මුදලක් ඇතුළත් කරන්න.",
  "Enter valid payment amounts and payment accounts.": "වලංගු ගෙවීම් මුදල් සහ ගෙවීම් ගිණුම් ඇතුළත් කරන්න.",
  "Enter an invoice, valid payment amounts and payment accounts.": "බිල්පත, වලංගු ගෙවීම් මුදල් සහ ගෙවීම් ගිණුම් ඇතුළත් කරන්න.",
  "Purchases Management": "මිලදී ගැනීම් කළමනාකරණය",
  "Create, manage and track purchase orders from suppliers.": "සැපයුම්කරුවන්ගේ ඇණවුම් සහ භාණ්ඩ ලැබීම් කළමනාකරණය කරන්න.",
  "Pending Cheques": "මුදල් නොවූ චෙක්පත්",
  "Upcoming Cheques": "ඉදිරියේ ගෙවීමට ඇති චෙක්පත්",
  "Cheques Due Today": "අද ගෙවීමට ඇති චෙක්පත්",
  "Cleared / Assumed Cheques": "මුදල් වූ / අනුමාන චෙක්පත්",
  "Returned Cheques": "අගරු වූ චෙක්පත්",
  "Through": "දක්වා",
  "Confirm Clearance": "මුදල් වූ බව තහවුරු කරන්න",
  "Confirm actual bank clearance before posting.": "සටහන් කිරීමට පෙර චෙක්පත බැංකුවෙන් මුදල් වූ බව තහවුරු කරන්න.",
  "Enter return reason": "අගරු වීමට හේතුව ඇතුළත් කරන්න...",
  "Supplier Payments": "සැපයුම්කරුවන්ට ගෙවීම්",
  "New Purchase (F2)": "නව මිලදී ගැනීමක් (F2)",
  "Total Purchases (Demo)": "මුළු මිලදී ගැනීම් (ආදර්ශය)",
  "Across sample orders": "ආදර්ශ ඇණවුම් අනුව",
  "Total Purchase Orders": "මුළු ඇණවුම් ගණන",
  "Orders in this session": "මෙම සැසියේ ඇණවුම්",
  "Total Items Ordered": "ඇණවුම් කළ මුළු භාණ්ඩ ප්‍රමාණය",
  "Units across orders": "සියලු ඇණවුම්වල ඒකක ගණන",
  "Unpaid Order Value": "ගෙවීමට ඉතිරි මුදල",
  "Includes uncleared cheques": "මුදල් නොවූ චෙක්පත් ඇතුළුව",
  "All Purchases": "සියලු මිලදී ගැනීම්",
  "Pending": "ලැබීමට ඇත",
  "Partially Received": "කොටසක් ලැබී ඇත",
  "Completed": "සම්පූර්ණයි",
  "Cancelled": "අවලංගුයි",
  "Partial": "කොටසක් ගෙවා ඇත",
  "Paid": "ගෙවා අවසන්",
  "Cleared": "මුදල් වී ඇත",
  "Returned": "අගරු වී ඇත",
  "Search by PO no., supplier, or product...": "ඇණවුම් අංකය, සැපයුම්කරු හෝ භාණ්ඩය අනුව සොයන්න...",
  "Purchase date range": "මිලදී ගැනීම් කාල සීමාව",
  "All Dates": "සියලු දින",
  "Today": "අද", "This Week": "මේ සතිය", "Yesterday": "ඊයේ", "Last 7 Days": "පසුගිය දින 7", "Last Month": "පසුගිය මාසය", "Custom Range": "වෙනත් දින පරාසයක්", "Start Date": "ආරම්භක දිනය", "End Date": "අවසන් දිනය",
  "This Month": "මෙම මාසය",
  "This Year": "මෙම වසර",
  "Filter purchases by date": "දිනය අනුව මිලදී ගැනීම් තෝරන්න",
  "Date Filter": "දිනය අනුව තෝරන්න",
  "Reset": "යළි සකසන්න",
  "Apply": "යොදන්න",
  "PO No.": "ඇණවුම් අංකය",
  "Date": "දිනය",
  "Supplier": "සැපයුම්කරු",
  "Items": "භාණ්ඩ",
  "Total Amount": "මුළු මුදල",
  "Payment": "ගෙවීම",
  "Status": "තත්ත්වය",
  "Action": "ක්‍රියා",
  "Actions": "ක්‍රියා",
  "View purchase": "මිලදී ගැනීම බලන්න",
  "No purchase orders match your filters.": "ගැළපෙන ඇණවුම් හමු නොවීය.",
  "Previous page": "පෙර පිටුව",
  "Next page": "ඊළඟ පිටුව",
  "Rows": "පේළි",
  "Purchase Order Details": "මිලදී ගැනීමේ ඇණවුම් විස්තර",
  "Expected Date": "භාණ්ඩ ලැබීමට අපේක්ෂිත දිනය",
  "Payment Status": "ගෙවීම් තත්ත්වය",
  "Order Status": "ඇණවුමේ තත්ත්වය",
  "Product": "භාණ්ඩය",
  "Qty": "ප්‍රමාණය",
  "Unit Price": "ඒකක මිල",
  "Total": "එකතුව",
  "Subtotal": "උප එකතුව",
  "Discount": "වට්ටම්",
  "Tax": "බදු",
  "Print": "මුද්‍රණය",
  "Receive Items": "භාණ්ඩ භාර ගන්න",
  "No order selected.": "ඇණවුමක් තෝරා නැත.",
  "New Purchase Order": "නව මිලදී ගැනීමේ ඇණවුම",
  "Purchase Orders": "මිලදී ගැනීමේ ඇණවුම්",
  "Create New Purchase": "නව මිලදී ගැනීමක් එක් කරන්න",
  "Close": "වසන්න",
  "Supplier *": "සැපයුම්කරු *",
  "Supplier name": "සැපයුම්කරුගේ නම",
  "Expected Date *": "භාණ්ඩ ලැබීමට අපේක්ෂිත දිනය *",
  "Purchase Items": "ඇණවුම් කරන භාණ්ඩ",
  "Choose product": "භාණ්ඩයක් තෝරන්න",
  "Select a product": "භාණ්ඩයක් තෝරන්න",
  "Add": "එක් කරන්න",
  "Search products by name, SKU or barcode...": "නම, SKU හෝ බාර්කෝඩ් අනුව භාණ්ඩ සොයන්න...",
  "Search products": "භාණ්ඩ සොයන්න",
  "Sinhala / English touch keyboard": "සිංහල / ඉංග්‍රීසි යතුරු පුවරුව",
  "Open touch keyboard": "යතුරු පුවරුව විවෘත කරන්න",
  "Scan product barcode": "භාණ්ඩයේ බාර්කෝඩ් එක ස්කෑන් කරන්න",
  "Scan": "ස්කෑන් කරන්න",
  "No matching products found.": "ගැළපෙන භාණ්ඩ හමු නොවීය.",
  "Current Stock": "දැනට ඇති තොගය",
  "Requested Qty": "ඇණවුම් කරන ප්‍රමාණය",
  "Add at least one product to this purchase order.": "මෙම ඇණවුමට අවම වශයෙන් එක් භාණ්ඩයක් එක් කරන්න.",
  "Only requested products and quantities are recorded. Prices and invoice details can be entered when the supplier bill arrives.": "දැනට ඇණවුම් කරන භාණ්ඩ සහ ප්‍රමාණ පමණක් ඇතුළත් කරන්න. සැපයුම්කරුගේ බිල්පත ලැබුණු පසු මිල සහ බිල්පත් විස්තර ඇතුළත් කළ හැකිය.",
  "Product search keyboard": "භාණ්ඩ සෙවීමේ යතුරු පුවරුව",
  "Cancel": "අවලංගු කරන්න",
  "Create Purchase Order": "ඇණවුම සාදන්න",
  "Receive purchase items": "ඇණවුම් කළ භාණ්ඩ භාර ගන්න",
  "Receive Items & Supplier Bill": "භාණ්ඩ භාර ගැනීම සහ සැපයුම්කරුගේ බිල්පත",
  "Close receiving": "භාණ්ඩ භාර ගැනීමේ කවුළුව වසන්න",
  "Received": "ලැබුණු",
  "Return": "ආපසු යවන",
  "Ordered": "ඇණවුම් කළ ප්‍රමාණය",
  "Received / Return Qty": "ලැබුණු / ආපසු යවන ප්‍රමාණය",
  "Buying Price (Rs.)": "ගැනුම් මිල (රු.)",
  "Selling Price (Rs.)": "විකුණුම් මිල (රු.)",
  "Line Total": "භාණ්ඩයේ මුළු මිල",
  "Return this item to supplier": "මෙම භාණ්ඩය සැපයුම්කරුට ආපසු යවන්න",
  "Supplier Invoice No.": "සැපයුම්කරුගේ බිල්පත් අංකය",
  "Invoice reference (optional)": "බිල්පත් අංකය (අත්‍යවශ්‍ය නොවේ)",
  "Invoice Summary": "බිල්පත් සාරාංශය",
  "Discount (Rs.)": "වට්ටම් (රු.)",
  "Tax (Rs.)": "බදු (රු.)",
  "Total Bill": "බිල්පතේ මුළු මුදල",
  "Total Payable": "මුළු ගෙවිය යුතු මුදල",
  "Payment Allocated": "ගෙවීම් සඳහා වෙන් කළ මුදල",
  "Remaining Supplier Payable": "සැපයුම්කරුට ඉතිරි ගෙවීම",
  "Previously Paid": "කලින් ගෙවූ මුදල",
  "Recorded Payments": "සටහන් කළ ගෙවීම්",
  "Includes cleared payments and uncleared cheques": "නිෂ්කාශනය කළ ගෙවීම් සහ මුදල් නොවූ චෙක්පත් ඇතුළත් වේ.",
  "Payment Now (Cleared)": "දැන් ගෙවන මුදල (මුදල් / බැංකු)",
  "Remaining Balance": "ගෙවීමට ඉතිරි මුදල",
  "Supplier Payment": "සැපයුම්කරුට ගෙවීම",
  "Ordered Qty": "ඇණවුම් ප්‍රමාණය",
  "Received / Returned Qty": "ලැබුණු / ආපසු ප්‍රමාණය",
  "Item Total": "මුළු මිල",
  "Mixed Payment": "මිශ්‍ර ගෙවීම්",
  "Payment Method": "ගෙවීමේ ක්‍රමය",
  "Cash": "මුදල්",
  "Cheque": "චෙක්පත්",
  "Bank Transfer": "බැංකු මාරු",
  "Hybrid": "ක්‍රම කිහිපයකින් ගෙවීම",
  "Amount (Rs.)": "මුදල (රු.)",
  "Cheque Date": "චෙක්පතේ දිනය",
  "Save Receipt & Payment": "භාණ්ඩ ලැබීම සහ ගෙවීම සුරකින්න",
  "Scan Product Barcode": "භාණ්ඩයේ බාර්කෝඩ් එක ස්කෑන් කරන්න",
  "Close scanner": "ස්කෑනරය වසන්න",
  "Scan or enter product barcode": "භාණ්ඩයේ බාර්කෝඩ් එක ස්කෑන් කරන්න හෝ ඇතුළත් කරන්න",
  "Add Product": "භාණ්ඩයක් එක් කරන්න",
  "Pending supplier cheques": "සැපයුම්කරුවන්ගේ මුදල් නොවූ චෙක්පත්",
  "Cheque Clearance & Returns": "චෙක්පත් මුදල් වීම සහ අගරු වීම",
  "Close pending cheques": "චෙක්පත් කවුළුව වසන්න",
  "Cheque dates are reference dates only. A cheque remains outstanding until the bank confirms clearance. Mark a returned cheque to keep its amount unpaid.": "චෙක්පතේ දිනය සටහනක් පමණි. බැංකුව චෙක්පත මුදල් වූ බව තහවුරු කරන තෙක් එම මුදල ගෙවීමට ඉතිරිව පවතී. අගරු වූ චෙක්පත් සලකුණු කරන්න.",
  "Order": "ඇණවුම",
  "Amount": "මුදල",
  "Mark Cleared": "මුදල් වූ බව සලකුණු කරන්න",
  "Mark Returned": "අගරු වූ බව සලකුණු කරන්න",
  "Recorded": "සටහන් කර ඇත",
  "No supplier cheques recorded yet.": "තවම සැපයුම්කරුවන්ගේ චෙක්පත් සටහන් කර නැත.",
  "Supplier payments": "සැපයුම්කරුවන්ට ගෙවීම්",
  "Payment statuses for purchase orders in this demo. Payment recording and supplier balances will be connected in the next development stage.": "මෙහි දැක්වෙන්නේ ආදර්ශ ඇණවුම්වල ගෙවීම් තත්ත්වයයි. ගෙවීම් වාර්තා සහ සැපයුම්කරුවන්ට ගෙවීමට ඇති ශේෂ පසුව දත්ත පද්ධතියට සම්බන්ධ කෙරේ.",
  "Enter valid prices and received quantities (not greater than ordered).": "නිවැරදි මිල සහ ලැබුණු ප්‍රමාණ ඇතුළත් කරන්න. ලැබුණු ප්‍රමාණය ඇණවුම් කළ ප්‍රමාණයට වඩා වැඩි නොවිය යුතුය.",
  "Tick at least one received or returned item and enter its quantity.": "ලැබුණු හෝ ආපසු යවන අවම වශයෙන් එක් භාණ්ඩයක් සලකුණු කර ප්‍රමාණය ඇතුළත් කරන්න.",
  "Enter valid discount and tax amounts.": "නිවැරදි වට්ටම් සහ බදු මුදල් ඇතුළත් කරන්න.",
  "Payment amounts must be valid and cannot exceed the outstanding balance.": "නිවැරදි ගෙවීම් මුදල් ඇතුළත් කරන්න. ඒවා ගෙවීමට ඉතිරි මුදලට වඩා වැඩි නොවිය යුතුය.",
  "Enter the cheque date.": "චෙක්පතේ දිනය ඇතුළත් කරන්න.",
  "Receipt saved for this demo session. Inventory and supplier ledger are not yet connected.": "මෙම ආදර්ශ සැසියට භාණ්ඩ ලැබීම සුරකින ලදී. තොග සහ සැපයුම්කරුවන්ගේ ගිණුම් තවම සම්බන්ධ කර නැත.",
  "No active product matches this barcode.": "මෙම බාර්කෝඩ් එකට ගැළපෙන සක්‍රීය භාණ්ඩයක් හමු නොවීය.",
  "Enter a supplier, expected date, and valid product quantities.": "සැපයුම්කරු, භාණ්ඩ ලැබීමට අපේක්ෂිත දිනය සහ නිවැරදි භාණ්ඩ ප්‍රමාණ ඇතුළත් කරන්න.",
  "Download PDF": "PDF ගොනුව බාගන්න",
  "Purchase Order": "මිලදී ගැනීමේ ඇණවුම",
  "Unable to create the purchase PDF.": "මිලදී ගැනීමේ PDF ගොනුව සකස් කළ නොහැක.",
  "Cheque marked cleared for this demo session.": "මෙම ආදර්ශ සැසියේ චෙක්පත මුදල් වූ බව සටහන් කරන ලදී.",
  "Cheque marked returned. The balance remains outstanding.": "චෙක්පත අගරු වූ බව සටහන් කරන ලදී. එම මුදල තවම ගෙවීමට ඇත.",
  "Reason": "හේතුව",
  "Credit": "බැර මුදල",
  "Unit": "ඒකකය",
  "Remove": "ඉවත් කරන්න",
  "Maximum": "උපරිමය",
  "Return quantity exceeds eligible quantity.": "ආපසු යවන ප්‍රමාණය අවසර ඇති ප්‍රමාණයට වඩා වැඩිය.",
  "Enter a valid return quantity.": "වලංගු ආපසු යවන ප්‍රමාණයක් ඇතුළත් කරන්න.",
  "Enter a valid return price.": "වලංගු මිලක් ඇතුළත් කරන්න.",
  "Expiry Date": "කල් ඉකුත් වන දිනය", "No expired or near-expiry items.": "කල් ඉකුත් වූ හෝ කල් ඉකුත් වීමට ආසන්න භාණ්ඩ නොමැත.", "Check return quantities.": "ආපසු යවන ප්‍රමාණ පරීක්ෂා කරන්න.",
  "Price": "මිල", "Price (Rs.)": "මිල (රු.)",
};
export default function PurchasesPage({ token, productData, onNotice, onStockChanged, postingRef, businessName, openNewOnMount = false, language="EN" }: Props) {
 const t=(value:string)=>language==='SI'?(purchaseLabels[value]??value):value;
 const payText=(value:Payment)=>language==='SI'&&value==='Pending'?'ගෙවීමට ඇත':t(value);
 const creditDueText=(value:string)=>language==="SI"&&value==="Overdue"?"නොගෙවූ":t(value);
 const chequeText=(value:string)=>language==='SI'&&value==='Pending'?'මුදල් වී නැත':t(value);
 const formatMoney=(n:number)=>(language==='SI'?'රු. ':'Rs. ')+n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
 const dateLabel=(date:string)=>{const d=new Date(date+'T12:00:00');return Number.isNaN(d.getTime())?date:d.toLocaleDateString(language==='SI'?'si-LK':'en-US',{month:'short',day:'2-digit',year:'numeric'});};
  const [sourceOrders, setSourceOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [accounts, setAccounts] = useState<PurchaseAccount[]>([]);
  const [bankBalances,setBankBalances]=useState<Record<string,number>|null>(null);
  const [chequeDates,setChequeDates]=useState<FinanceDate>(allFinanceDates);
  const [creditDates,setCreditDates]=useState<FinanceDate>(allFinanceDates);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [accountsError, setAccountsError] = useState("");
  const products = useMemo(() => purchaseProducts(productData, language), [productData, language]);
  const productsById = useMemo(() => new Map(products.map(item => [item.id, item])), [products]);
  const orders = useMemo(() => sourceOrders.map(order => toPurchase(order, productsById)).sort((a, b) => b.source.document.createdAt.localeCompare(a.source.document.createdAt)), [sourceOrders, productsById]);
  const invoices = useMemo(() => [...new Map(orders.flatMap(order => order.invoices.map(invoice => [invoice.id, invoice] as const))).values()], [orders]);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const [postingError, setPostingError] = useState("");
  const [activeDocument, setDocument] = useState<PurchaseDocument>();
  const attempt = useRef<{ signature: string; key: string; path: string; body: object } | null>(null);
  const writing = useRef(false);

  useEffect(() => {
    let current = true;
    void Promise.all([loadPurchaseOrders(token), loadSuppliers(token)]).then(([orders, contacts]) => {
      if (!current) return;
      setSourceOrders(orders);
      setSuppliers(contacts);
      setLoadError("");
      setLoading(false);
    }, error => { if (current) { setLoadError(requestMessage(error)); setLoading(false); } });
    return () => { current = false; };
  }, [token, revision]);
  useEffect(() => {
    let current = true;
    void loadPurchaseAccounts(token).then(rows => { if (current) setAccounts(rows); },
      error => { if (current) setAccountsError(requestMessage(error)); });
    return () => { current = false; };
  }, [token]);

  const post = async <T,>(path: string, body: object): Promise<T | undefined> => {
    if (writing.current) return undefined;
    const signature = JSON.stringify({ path, body });
    if (attempt.current && attempt.current.signature !== signature) {
      setPostingError(t("Retry the previous posting with the same details."));
      return undefined;
    }
    const request = attempt.current ?? { signature, key: newRequestKey(), path, body };
    attempt.current = request;
    writing.current = true;
    postingRef.current = true;
    setBusy(true);
    setPostingError("");
    try {
      const result = await retailRequest<T>(request.path, token, request.body, request.key);
      attempt.current = null;
      setRetry(false);
      setRevision(value => value + 1);
      if (path.endsWith("/receipts") || path === "/purchases/returns") await onStockChanged().catch(error => onNotice(requestMessage(error)));
      onNotice(t("Purchase transaction posted."));
      return result;
    } catch (error) {
      if (error instanceof RetailRequestError && error.status >= 400 && error.status < 500 && error.status !== 408) attempt.current = null;
      setRetry(attempt.current !== null);
      setPostingError(attempt.current ? t("Posting could not be confirmed. Retry the same transaction.") : requestMessage(error));
      return undefined;
    } finally {
      writing.current = false;
      postingRef.current = attempt.current !== null;
      setBusy(false);
    }
  };

  const [filter, setFilter] = useState<"All Purchases" | Status>("All Purchases");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("today");
  const [customRange,setCustomRange]=useState({start:"",end:""});
  const [purchaseTime,setPurchaseTime]=useState({from:"",to:""});
  const [dateMenuOpen,setDateMenuOpen]=useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(0);
  const [autoSize,setAutoSize]=useState(8);
  const rowsPerPage=pageSize||autoSize;
  const tableRef=useRef<HTMLDivElement>(null);

  const [supplierFilter,setSupplierFilter]=useState("");
  const [paymentFilter,setPaymentFilter]=useState("");
  const [awaitingOnly,setAwaitingOnly]=useState(false);
  const [creditFilter,setCreditFilter]=useState("all");
  const [creditQuery,setCreditQuery]=useState("");
  const [creditId,setCreditId]=useState("");
  const [chequeFilter,setChequeFilter]=useState("pending");
  const [bankFilter,setBankFilter]=useState("");
  const [chequeId,setChequeId]=useState("");
  const [discardDraft,setDiscardDraft]=useState(false);
  const [today,setToday]=useState(()=>demoPurchaseDate(0));
  useEffect(()=>{const refresh=()=>setToday(demoPurchaseDate(0));const timer=window.setInterval(refresh,30000);window.addEventListener("focus",refresh);return()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh)}},[]);
  const dateStatus=(date?:string)=>!date?"Unknown":date.slice(0,10)<today?"Overdue":date.slice(0,10)===today?"Due Today":"Upcoming";
  const [selectedId, setSelectedId] = useState("");
  const [receiving, setReceiving] = useState(false);
  const filtered = useMemo(() => orders.filter(p => (filter === "All Purchases" || p.status === filter) && (!awaitingOnly||p.status==="Pending"||p.status==="Partially Received") && (!supplierFilter||p.source.supplierId===supplierFilter) && (!paymentFilter||paymentStatus(p)===paymentFilter) && (period === "all" || (()=>{const range=purchaseDateRange(period,customRange);const date=p.date.slice(0,10);return date>=range.start&&date<=range.end;})()) && ((!purchaseTime.from&&!purchaseTime.to)||(()=>{const stamp=new Date(p.source.document.createdAt);const clock=String(stamp.getHours()).padStart(2,"0")+":"+String(stamp.getMinutes()).padStart(2,"0");return (!purchaseTime.from||clock>=purchaseTime.from)&&(!purchaseTime.to||clock<=purchaseTime.to)})()) && ((p.id + " " + p.supplier + " " + p.lines.map(l => l.name).join(" ")).toLowerCase().includes(query.toLowerCase())||matchesSinglish(query,p.supplier+" "+p.lines.map(l=>l.name).join(" ")))).sort((a, b) => b.date.localeCompare(a.date)), [orders, filter, period, customRange, query, awaitingOnly,supplierFilter,paymentFilter,purchaseTime]);
  const pages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const visiblePageCount = Math.min(5, pages);
  const firstVisiblePage = Math.max(1, Math.min(currentPage - 2, pages - visiblePageCount + 1));
  const visiblePages = Array.from({length:visiblePageCount}, (_, i) => firstVisiblePage + i);
  const paginationLabel = language==="SI" ? `පිටුව ${currentPage} / ${pages}` : `Page ${currentPage} of ${pages}`;
  // A receipt must remain attached to the order it was opened for, even if
  // a refresh removes that order from the current filter after posting.
  const selected = receiving
    ? orders.find(p => p.source.id === selectedId)
    : visible.find(p => p.source.id === selectedId) ?? visible[0];
  const selectedOrderAmounts = (selected?.invoices ?? []).reduce((sum, invoice) => {
    const amounts = invoiceAmounts(invoice);
    return {discount:sum.discount+Number(invoice.discount),tax:sum.tax+Number(invoice.tax),recorded:sum.recorded+amounts.paid+amounts.pending,payable:sum.payable+amounts.payable};
  }, {discount:0,tax:0,recorded:0,payable:0});
  const [editorOpen, setEditorOpen] = useState(openNewOnMount);
  const [draft, setDraft] = useState(newDraft);
  const [otherWarehouse, setOtherWarehouse] = useState<{id: string; balances?: Map<string, number>; error?: string}>();
  const warehouseId = draft.warehouse || productData.catalog.warehouseId;
  const defaultWarehouse = warehouseId === productData.catalog.warehouseId;
  useEffect(() => {
    if (defaultWarehouse || !editorOpen) return;
    let current = true;
    void retailPages<{id: string; variantId: string; quantity: string}>(`/inventory/balances?warehouseId=${encodeURIComponent(warehouseId)}`, token, 100).then(rows => {
      if (current) setOtherWarehouse({ id: warehouseId, balances: new Map(rows.map(row => [row.variantId, Number(row.quantity)])) });
    }, error => { if (current) setOtherWarehouse({ id: warehouseId, error: requestMessage(error) }); });
    return () => { current = false; };
  }, [defaultWarehouse, editorOpen, token, warehouseId]);
  const draftStock = (productId: string) => {
    const product = productsById.get(productId);
    if (!product) return "—";
    if (defaultWarehouse) return product.stock;
    if (otherWarehouse?.id !== warehouseId || !otherWarehouse.balances) return "—";
    return Number(((otherWarehouse.balances.get(product.variantId) ?? 0) / product.conversion).toFixed(6));
  };
  const [paymentView, setPaymentView] = useState(false);
  const [chequeView, setChequeView] = useState(false);
  useEffect(()=>{if(!chequeView)return;let current=true;setBankBalances(null);void retailRequest<{accounts:{id:string}[];balances:{accountId:string;_sum:{amountDelta:string|null}}[]}>("/cash-registers/dashboard",token).then(data=>{if(current)setBankBalances(Object.fromEntries(data.accounts.map(a=>[a.id,Number(data.balances.find(b=>b.accountId===a.id)?._sum.amountDelta??0)])))},()=>{if(current)setBankBalances(null)});return()=>{current=false}},[chequeView,token,revision]);
  useEffect(()=>{const el=tableRef.current;if(!el)return;const update=()=>{const head=el.querySelector("thead")?.getBoundingClientRect().height??34;const row=el.querySelector("tbody tr")?.getBoundingClientRect().height??36;setAutoSize(Math.max(1,Math.floor((el.clientHeight-head)/Math.max(30,row))));};const observer=new ResizeObserver(update);observer.observe(el);update();return()=>observer.disconnect()},[chequeView,paymentView]);
  const [chequeAction, setChequeAction] = useState<{id:string;kind:"clear"|"return"}>();
  const [chequeReason, setChequeReason] = useState("");
  const [orderTab,setOrderTab]=useState<"items"|"returns">("items");
  const [selectedOrderProduct,setSelectedOrderProduct]=useState<string>();
  const [selectedOrderReturn,setSelectedOrderReturn]=useState<string>();
  const [receiveTab,setReceiveTab]=useState<"items"|"returns">("items");
  const [receiveReturns,setReceiveReturns]=useState<PlannedReturn[]>([]);
  useEffect(()=>{if(!editorOpen){setOrderTab("items");setSelectedOrderProduct(undefined);setSelectedOrderReturn(undefined);}},[editorOpen]);
  const returnChoices=(supplierId:string,warehouse:string)=>sourceOrders.filter(o=>o.supplierId===supplierId&&o.warehouseId===warehouse).flatMap(o=>o.purchaseOrderItem_orderId_list.flatMap(line=>line.receiptItem_orderItemId_list.flatMap(r=>{const invoice=r.receiptMatch_receiptItemId_list[0]?.invoiceItem.invoice;const amounts=invoice?invoiceAmounts(invoice):undefined;return invoice&&amounts&&amounts.paid>=Number(invoice.total)&&Number(invoice.tax)===0&&Number(invoice.discount)===0&&returnable(r)>0?[{id:r.id,productId:line.productUnitId,name:productsById.get(line.productUnitId)?.name??line.variant.product.name,unit:productsById.get(line.productUnitId)?.unit??line.productUnit.unit.name,max:returnable(r),cost:Number(r.unitCost),buyingPrice:Number((productsById.get(line.productUnitId)?.cost||Number(r.unitCost)).toFixed(4)),reference:invoice.invoiceNumber,expiryDate:r.expiryDate??null}]:[]})));
  const [receiptLines, setReceiptLines] = useState<PurchaseLine[]>([]);
  const [receiptError, setReceiptError] = useState("");
  const [receiptBill, setReceiptBill] = useState({ number: "", dueDate: "", discount: 0, tax: 0 });
  const [receiptPaymentMethod, setReceiptPaymentMethod] = useState("CASH");
  const [receiptTenders, setReceiptTenders] = useState<Record<string, { amount: number; accountId: string }>>({});
  const [receiptCheque, setReceiptCheque] = useState({ number: "", date: "" });
  const [receiptProgress, setReceiptProgress] = useState<{ receiptIds: string[]; invoiceId?: string; invoiceTotal?: number; appliedReturnCredit?: number }>();
  const [savingReceipt, setSavingReceipt] = useState(false);
  const openReceiving = () => {
    if (!selected || selected.status === "Completed" || busy || retry) return;
    setSelectedId(selected.source.id);
    setReceiptLines(selected.lines.filter(line => (line.receivedQty ?? 0) < line.qty).map(line => {
      const product=productsById.get(line.productId);
      const wholesale=product?.conversion===1?productData.products.find(row=>row.id===product.sku)?.wholesale:undefined;
      return {...line, qty: Number((line.qty - (line.receivedQty ?? 0)).toFixed(6)), receivedQty: 0, rejectedQty: 0,
        unitPrice: product?.cost ?? line.unitPrice, wholesalePrice: wholesale??0, originalWholesalePrice: wholesale??0};
    }));
    setReceiptError("");
    setPostingError("");
    setReceiptBill({ number: "", dueDate: demoPurchaseDate(selected.source.supplier.paymentTerms), discount: 0, tax: 0 });
    setReceiptPaymentMethod("CASH");
    setReceiptTenders({});
    setReceiptCheque({ number: "", date: "" });
    setReceiptProgress(undefined);
    setReceiveTab("items");
    setReceiveReturns(retailPreviewEnabled?(selected.source.plannedReturns??[]).map(r=>({...r,unitPrice:returnChoices(selected.source.supplierId,selected.source.warehouseId).find(c=>c.id===r.receiptItemId)?.buyingPrice??0})):[]);
    setReceiving(true);
  };
  const receiptCost = receiptLines.reduce((sum, line) => sum + Math.max(0, (line.receivedQty ?? 0) - (line.rejectedQty ?? 0)) * line.unitPrice, 0);
  const receiptTotal = receiptProgress?.invoiceTotal ?? Math.max(0, Number((receiptCost + receiptBill.tax - receiptBill.discount).toFixed(4)));
  const receiptMethods = [{ id: "CASH", label: "Cash" }, { id: "BANK_TRANSFER", label: "Bank Transfer" }, { id: "CHEQUE", label: "Cheque" }]
    .filter(method => receiptPaymentMethod === "HYBRID" || method.id === receiptPaymentMethod).map(method => {
      const choices = accounts.filter(row => row.type === (method.id === "CASH" ? "cash" : "bank"));
      const tender = receiptTenders[method.id];
      return { ...method, choices, amount: tender?.amount ?? 0, accountId: tender?.accountId || (choices.length === 1 ? choices[0].id : "") };
    });
  const paidNow = receiptMethods.filter(method => method.id !== "CHEQUE").reduce((sum, method) => sum + method.amount, 0);
  const chequeNow = receiptMethods.find(method => method.id === "CHEQUE")?.amount ?? 0;
  const receiptCovered=Number((paidNow+chequeNow).toFixed(4));
  const receiveChoices=returnChoices(selected?.source.supplierId??"",selected?.source.warehouseId??"");
  const returnCredit=receiptProgress?.appliedReturnCredit??(retailPreviewEnabled?Number(receiveReturns.reduce((n,r)=>{const c=receiveChoices.find(c=>c.id===r.receiptItemId),price=r.unitPrice??c?.buyingPrice??0;return n+(c&&Number.isFinite(r.quantity)&&r.quantity>=0&&r.quantity<=c.max&&validReturnUnitPrice(price)?returnLineCredit(r.quantity,price):0);},0).toFixed(4)):0);
  const returnInvalid=!receiptProgress?.invoiceId&&retailPreviewEnabled&&receiveReturns.some(r=>{const c=receiveChoices.find(c=>c.id===r.receiptItemId);return r.quantity!==0&&(!c||!Number.isFinite(r.quantity)||r.quantity<0||r.quantity>c.max||!validReturnUnitPrice(r.unitPrice??c.buyingPrice));});
  const receiptNet=Math.max(0,receiptTotal-returnCredit);
  const receiptOverpay=receiptCovered>receiptNet||returnCredit>receiptTotal||returnInvalid;
  const receiptHasItems=receiptLines.some(line=>(line.receivedQty??0)>0);
  const invalidReceiptWholesale=(line:PurchaseLine)=>{if((line.receivedQty??0)<=(line.rejectedQty??0))return false;const price=line.wholesalePrice??0;return !Number.isFinite(price)||price<0||price>1e12||(price>0&&Number(price.toFixed(4))<=0)||(price===0&&(line.originalWholesalePrice??0)>0);};
  const receiptInvalidLines=receiptLines.some(line=>invalidReceiptWholesale(line)||![line.receivedQty??0,line.rejectedQty??0,line.unitPrice,line.sellingPrice??0].every(n=>Number.isFinite(n)&&n>=0)||(line.receivedQty??0)>line.qty||(line.rejectedQty??0)>(line.receivedQty??0));
  const receiptInvalidBill=![receiptBill.discount,receiptBill.tax].every(n=>Number.isFinite(n)&&n>=0)||receiptBill.discount>receiptCost;
  const receiptNeedsInvoice=receiptTotal>0 || Boolean(receiptBill.number.trim());
  const receiptOutstanding=Math.max(0,receiptNet-receiptCovered);
  const receiptRequiresDueDate=receiptNeedsInvoice&&receiptOutstanding>0&&(receiptPaymentMethod==="CREDIT"||(receiptPaymentMethod==="HYBRID"&&receiptCovered>0));
  const receiptInvalidPayment=receiptMethods.some(m=>!Number.isFinite(m.amount)||m.amount<0||(m.amount>0&&!m.accountId))||(chequeNow>0&&(!receiptCheque.number.trim()||!receiptCheque.date));
  const receiptCanSave=!busy&&!savingReceipt&&(retry||((Boolean(receiptProgress)||receiptHasItems)&&!receiptInvalidLines&&!receiptInvalidBill&&!receiptOverpay&&!receiptInvalidPayment&&(!receiptNeedsInvoice||(receiptTotal>0&&(!receiptRequiresDueDate||Boolean(receiptBill.dueDate))))));
  useEffect(()=>{if(!receiving||!receiptCanSave||returnKeyboard||returnPopup||scannerOpen)return;const handler=(e:KeyboardEvent)=>{if(e.key==="F10"&&!e.repeat&&!e.defaultPrevented){e.preventDefault();void saveReceipt()}};window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler)});
  const saveReceipt = async () => {
    if (!selected || savingReceipt || writing.current) return;
    const active = receiptLines.filter(line => (line.receivedQty ?? 0) > 0 || (line.rejectedQty ?? 0) > 0);
    if (!receiptProgress && (!active.length || active.some(line => !line.orderItemId || invalidReceiptWholesale(line) || ![line.unitPrice, line.sellingPrice ?? 0, line.receivedQty, line.rejectedQty].every(value => Number.isFinite(value) && (value ?? 0) >= 0)
      || (line.receivedQty ?? 0) > line.qty || (line.rejectedQty ?? 0) > (line.receivedQty ?? 0)))) {
      setReceiptError(t("Enter valid prices and received quantities (not greater than ordered)."));
      return;
    }
    const supplierInvoiceNumber = receiptBill.number.trim();
    const tenders = receiptMethods.filter(method => method.amount > 0);
    if (receiptNeedsInvoice && !receiptProgress?.invoiceId && ((receiptRequiresDueDate && !receiptBill.dueDate) || receiptCost <= 0 || receiptBill.discount > receiptCost || receiptTotal <= 0 || receiptBill.tax < 0 || receiptBill.discount < 0)) {
      setReceiptError(t("Enter a valid supplier invoice date, discount and tax.")); return;
    }
    if (receiptMethods.some(method => method.amount < 0 || !Number.isFinite(method.amount)) || (tenders.length > 0 && (tenders.some(method => !method.accountId)
      || Number((paidNow + chequeNow).toFixed(4)) > receiptNet || (chequeNow > 0 && (!receiptCheque.number.trim() || !receiptCheque.date))))) {
      setReceiptError(t("Enter valid payment amounts and payment accounts.")); return;
    }
    if(receiptOverpay){setReceiptError(t("Check return quantities and payment amount."));return;}
    setReceiptError("");
    setSavingReceipt(true);
    try {
    if (receiptNeedsInvoice && !await ensureRetailRegister(token)) return;
    let progress = receiptProgress;
    if (!progress) {
    const saved = await post<{ receiptItem_receiptId_list: { id: string; quantity: string; rejectedQuantity: string }[] }>(`/purchases/orders/${selected.source.id}/receipts`, { items: active.map(line => ({
      orderItemId: line.orderItemId, quantity: decimalText(line.receivedQty ?? 0), rejectedQuantity: decimalText(line.rejectedQty ?? 0), unitCost: decimalText(line.unitPrice),
      ...((line.receivedQty??0)>(line.rejectedQty??0) && (line.wholesalePrice??0)>0 && line.wholesalePrice!==line.originalWholesalePrice && {wholesalePrice:decimalText(line.wholesalePrice!,4)}),
      ...((line.receivedQty??0)>(line.rejectedQty??0) && (line.sellingPrice ?? 0) > 0 && line.sellingPrice !== productsById.get(line.productId)?.price && { sellingPrice: decimalText(line.sellingPrice!, 4), priceListId: productData.catalog.priceListId }),
    })) });
      if (!saved) return;
      progress = { receiptIds: saved.receiptItem_receiptId_list.filter(item => Number(item.quantity) > Number(item.rejectedQuantity)).map(item => item.id) };
      setReceiptProgress(progress);
    }
    if (receiptNeedsInvoice && !progress.invoiceId) {
      // A receipt item UUID provides a stable unique reference across retries.
      const invoiceNumber = supplierInvoiceNumber || `INT-${progress.receiptIds[0]}`;
      const invoice = await post<{ id: string; total: string }>("/purchases/invoices", { supplierId: selected.source.supplierId, invoiceNumber, dueDate: (receiptRequiresDueDate ? receiptBill.dueDate : "") || demoPurchaseDate(selected.source.supplier.paymentTerms),
        receiptItemIds: progress.receiptIds, tax: decimalText(receiptBill.tax, 4), discount: decimalText(receiptBill.discount, 4), ...(retailPreviewEnabled&&receiveReturns.some(r=>r.quantity>0)?{existingReturns:receiveReturns.filter(r=>r.quantity>0).map(r=>({...r,unitPrice:r.unitPrice??receiveChoices.find(c=>c.id===r.receiptItemId)?.buyingPrice??0}))}:{}) });
      if (!invoice) return;
      progress = { ...progress, invoiceId: invoice.id, invoiceTotal: Number(invoice.total), appliedReturnCredit:returnCredit };
      setReceiptProgress(progress);
    }
    if (progress.invoiceId && tenders.length) {
      const paid = await post("/payments/suppliers", { invoiceId: progress.invoiceId, tenders: tenders.map(method => ({ method: method.id, accountId: method.accountId,
        amount: decimalText(method.amount, 4), ...(method.id === "CHEQUE" && { cheque: { ...receiptCheque, number: receiptCheque.number.trim() } }) })) });
      if (!paid) return;
    }
    // Refresh the selected purchase from the server after the final successful posting.
    try {
      const [freshOrders, freshSuppliers] = await Promise.all([loadPurchaseOrders(token), loadSuppliers(token)]);
      setSourceOrders(freshOrders);
      setSuppliers(freshSuppliers);
      setLoadError("");
    } catch (error) {
      setLoadError(requestMessage(error));
      onNotice(requestMessage(error));
    }
    setSelectedId(selected.source.id);
    setRevision(value => value + 1);
    setReceiptProgress(undefined);
    setReceiving(false);
    } finally { setSavingReceipt(false); }
  };
  const unbilled = (order: Purchase) => order.source.purchaseOrderItem_orderId_list.some(line => line.receiptItem_orderItemId_list.some(invoiceReceiptOpen));
  const hasReturnableItems = (order: Purchase) => order.source.purchaseOrderItem_orderId_list.some(line => line.receiptItem_orderItemId_list.some(item => returnable(item) > 0));
  const openDocument = (kind: PurchaseDocument["kind"], order: Purchase, invoice?: PurchaseInvoice) => {
    const receipts = order.source.purchaseOrderItem_orderId_list.flatMap((line, index) =>
      line.receiptItem_orderItemId_list.map(receipt => ({ receipt, name: order.lines[index].name })));
    setPostingError("");
    setDocument({ kind, receipts, invoices: invoice ? [invoice] : order.invoices, supplierId: order.source.supplierId,
      title: `${order.id} · ${order.supplier}`, supplierName: order.supplier, dueDate: demoPurchaseDate(order.source.supplier.paymentTerms) });
  };
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [returnSearch,setReturnSearch]=useState("");
  const [returnPopup,setReturnPopup]=useState(false);
  const [returnKeyboard,setReturnKeyboard]=useState(false);
  const returnInput=useRef<HTMLInputElement>(null);
  const returnAnchor=useRef<HTMLDivElement>(null);
  const returnMode=retailPreviewEnabled&&((receiving&&receiveTab==="returns")||(editorOpen&&orderTab==="returns"));
  useEffect(()=>{setReturnSearch("");setReturnPopup(false);setReturnKeyboard(false);},[returnMode,receiving,editorOpen]);
  useEffect(()=>{if(!returnPopup)return;const outside=(event:PointerEvent)=>{const target=event.target;if(target instanceof Element&&!returnAnchor.current?.contains(target)&&!target.closest(".pur-return-keyboard"))setReturnPopup(false);};document.addEventListener("pointerdown",outside);return()=>document.removeEventListener("pointerdown",outside);},[returnPopup]);
  const [catalogOpen,setCatalogOpen]=useState(false);
  const catalogAnchor=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(!editorOpen){setCatalogOpen(false);return;}if(!catalogOpen)return;const outside=(event:PointerEvent)=>{const target=event.target;if(target instanceof Element&&!catalogAnchor.current?.contains(target)&&!target.closest(".pur-new-modal > .pur-entry-keyboard-side"))setCatalogOpen(false);};document.addEventListener("pointerdown",outside);return()=>document.removeEventListener("pointerdown",outside);},[editorOpen,catalogOpen]);
  const searchRef = useRef<HTMLInputElement>(null);
  const addLine = (p: PurchaseProduct) => { setSelectedOrderProduct(p.id); setDraft(d => ({ ...d, lines: d.lines.some(l => l.productId === p.id) ? d.lines : [...d.lines, { productId: p.id, name: p.name, qty: 1, unitPrice: 0 }] })); setProductSearch(""); setCatalogOpen(false); };
  const scanProduct = (barcode: string) => { if(returnMode){scanReturn(barcode);setScannerOpen(false);return;} const p = products.find(x => x.barcodes.includes(barcode.trim())); if (!p) throw new Error(t("No active product matches this barcode.")); addLine(p); setScannerOpen(false); };
  useEffect(()=>{const listener=(event:Event)=>{if(busy||retry||scannerOpen||paymentView||chequeView||activeDocument||savingReceipt||receiptProgress)return;const code=(event as CustomEvent<string>).detail;try{if(returnMode){scanReturn(code);return;}if(receiving){const line=receiptLines.find(l=>productsById.get(l.productId)?.barcodes.includes(code));if(!line)throw new Error(t("No active product matches this barcode."));const row=Array.from(document.querySelectorAll<HTMLTableRowElement>(".pur-receipt-table tbody tr"))[receiptLines.indexOf(line)];row?.scrollIntoView({block:"nearest"});row?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();onNotice(line.name);return}if(editorOpen)scanProduct(code)}catch(error){onNotice(requestMessage(error))}};window.addEventListener("pos:hardware-barcode",listener);return()=>window.removeEventListener("pos:hardware-barcode",listener)});
  const amount = useMemo(()=>invoices.reduce((sum, invoice) => sum + Number(invoice.total) - invoiceAmounts(invoice).credit, 0),[invoices]);
  const pending = useMemo(()=>invoices.reduce((sum, invoice) => sum + invoiceAmounts(invoice).payable, 0),[invoices]);
  const pendingOrders=useMemo(()=>orders.filter(p=>p.status==="Pending"||p.status==="Partially Received").length,[orders]);
  const cheques = useMemo(()=>invoices.flatMap(invoice => [...invoice.supplierAllocation_invoiceId_list,...(invoice.returnedChequeAllocations??[])].flatMap(allocation => allocation.paymentLine.cheque_paymentLineId_list.map(cheque => ({
    ...cheque, invoice, accountId:allocation.paymentLine.accountId, amount: Number(allocation.amount), supplier: suppliers.find(supplier => supplier.id === invoice.supplierId)?.name ?? "",
  })))),[invoices,suppliers]);
  const chequeState=(c:typeof cheques[number])=>c.status==="PENDING"?(dateStatus(c.chequeDate)==="Overdue"?"Paid":dateStatus(c.chequeDate)):c.status==="CLEARED"?"Paid":c.status==="RETURNED"?"Returned":c.status;
  const chequeAssumed=(c:typeof cheques[number])=>chequeState(c)==="Paid"&&c.status==="PENDING";
  const chequeStatusLabel=(c:typeof cheques[number])=>chequeAssumed(c)?t("Paid"):c.status==="CLEARED"?t("Cleared"):chequeText(chequeState(c));
  const chequeBadgeValue=(c:typeof cheques[number])=>chequeState(c);
  const chequeFilterLabel=(value:string)=>t(({all:"All Cheques",pending:"Pending Cheques",Upcoming:"Upcoming Cheques","Due Today":"Cheques Due Today",Paid:"Cleared / Assumed Cheques",Returned:"Returned Cheques"} as Record<string,string>)[value]??value);
  const pendingCheques=cheques.filter(c=>c.status==="PENDING");
  const chequeAmount=pendingCheques.reduce((sum,c)=>sum+c.amount,0);
  const creditBalances=useMemo(()=>{const orderByInvoice=new Map(orders.flatMap(o=>o.invoices.map(i=>[i.id,o] as const)));return invoices.map(i=>({invoice:i,order:orderByInvoice.get(i.id),amount:invoiceAmounts(i).payable})).filter(r=>r.amount>0)},[invoices,orders]);
  const credits=creditBalances.map(r=>({...r,due:dateStatus(r.invoice.dueDate)}));
  const creditRows=credits.filter(r=>financeMatches(r.invoice.dueDate,creditDates,false)&&(creditFilter==="all"||r.due===creditFilter)&&(r.invoice.invoiceNumber+" "+(r.order?.supplier??"")).toLowerCase().includes(creditQuery.toLowerCase()));
  const creditSelected=creditRows.find(r=>r.invoice.id===creditId)??creditRows[0];
  const chequeRows=cheques.filter(c=>financeMatches(c.chequeDate,chequeDates,false)&&(!bankFilter||c.accountId===bankFilter)&&(chequeFilter==="all"||(chequeFilter==="pending"?c.status==="PENDING":chequeState(c)===chequeFilter)));
  const chequeSelected=chequeRows.find(c=>c.id===chequeId)??chequeRows[0];
  const filteredChequeAmount=chequeRows.reduce((sum,row)=>sum+row.amount,0);
  const forecastEnd=financeRange(chequeDates).end;
  const forecastCheques=pendingCheques.filter(c=>(!forecastEnd||c.chequeDate.slice(0,10)<=forecastEnd)&&(!bankFilter||c.accountId===bankFilter));
  const forecastBanks=accounts.filter(a=>a.type==="bank"&&(!bankFilter||a.id===bankFilter)).map(a=>{const balance=bankBalances?.[a.id];const due=forecastCheques.filter(c=>c.accountId===a.id).reduce((sum,c)=>sum+c.amount,0);return {...a,balance,due,projected:balance===undefined||!Number.isFinite(balance)?undefined:balance-due}});
  const unassigned=forecastCheques.filter(c=>!forecastBanks.some(a=>a.id===c.accountId)).reduce((sum,c)=>sum+c.amount,0);
  const creditEnd=financeRange(creditDates).end;
  const forecastCredits=credits.filter(r=>!creditEnd||!r.invoice.dueDate||r.invoice.dueDate.slice(0,10)<=creditEnd);
  const filteredCreditAmount=creditRows.reduce((sum,r)=>sum+r.amount,0);

  const closeDraft=()=>{if(busy||retry)return;if(draft.lines.length||draft.supplier||draft.returns.length)setDiscardDraft(true);else{setEditorOpen(false);setKeyboardOpen(false)}};
  const [catalogPage,setCatalogPage]=useState(0);
  useEffect(()=>setCatalogPage(0),[productSearch,warehouseId]);
  const visibleProducts = useMemo(()=>products.filter(item => {
    const name = `${item.name} ${item.unit} ${item.brand??""}`;
    const query = productSearch.trim().toLowerCase();
    return [name, item.sku, ...item.barcodes].some(value => value.toLowerCase().includes(query)) || matchesSinglish(query, name);
  }),[products,productSearch]);
  const catalogPageSize=30;
  const catalogPageCount=Math.max(1,Math.ceil(visibleProducts.length/catalogPageSize));
  const currentCatalogPage=Math.min(catalogPage,catalogPageCount-1);
  useEffect(() => { const handler = (e: KeyboardEvent) => {
    if(returnMode&&!e.defaultPrevented&&!e.isComposing&&!busy&&!retry&&!scannerOpen&&!savingReceipt){if(e.key==="Escape"&&(returnPopup||returnKeyboard)){e.preventDefault();if(returnPopup)setReturnPopup(false);else setReturnKeyboard(false);return;}if(e.key==="F2"){e.preventDefault();returnInput.current?.focus();return;}}
    if(e.defaultPrevented || e.isComposing || busy || retry || activeDocument || scannerOpen || receiving || paymentView || chequeView || dateMenuOpen || window.document.querySelector('[role="listbox"]')) return;
    if(e.key==="F2"){e.preventDefault();if(returnMode)returnInput.current?.focus();else if(editorOpen)searchRef.current?.focus();else {setPostingError("");setEditorOpen(true);}}
    if(e.key==="Escape" && editorOpen){if(catalogOpen)setCatalogOpen(false);else if(keyboardOpen)setKeyboardOpen(false);else closeDraft();}
  }; window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler);},[scannerOpen,receiving,paymentView,chequeView,dateMenuOpen,editorOpen,keyboardOpen,busy,retry,activeDocument,catalogOpen,returnMode,returnPopup,returnKeyboard,savingReceipt]);
  const setDraftReturns=(change:(old:PlannedReturn[])=>PlannedReturn[])=>setDraft(old=>({...old,returns:change(old.returns)}));
  const draftReturnChoices=returnChoices(draft.supplier,warehouseId).map(c=>{
    const stock=draftStock(c.productId);
    return c.expiryDate&&typeof stock==="number"?{...c,max:Math.min(c.max,Math.max(0,stock))}:c;
  }).filter(c=>c.max>0);
  const suggestedReturns:PlannedReturn[]=draftReturnChoices.flatMap(c=>{
    const reason=expiryReturnReason(c.expiryDate);return reason?[{receiptItemId:c.id,quantity:0,reason}]:[];
  });
  const draftReturnRows=[...new Map([...suggestedReturns,...draft.returns].map(r=>[r.receiptItemId,r])).values()].filter(r=>!draft.dismissedReturns.includes(r.receiptItemId)).sort((a,b)=>{
    const date=(r:PlannedReturn)=>draftReturnChoices.find(c=>c.id===r.receiptItemId)?.expiryDate??"9999-12-31";
    return date(a).localeCompare(date(b));
  });
  const selectedDraftReturns=draft.returns.filter(r=>r.quantity>0);
  const activeReturnChoices=receiving?receiveChoices:draftReturnChoices;
  const eligibleReturnChoices=receiving?activeReturnChoices.filter(c=>!receiveReturns.some(r=>r.receiptItemId===c.id)):activeReturnChoices;
  const matchingReturns=eligibleReturnChoices.filter(c=>{const p=productsById.get(c.productId);const q=returnSearch.trim().toLowerCase();const name=[c.name,c.unit,c.reference,p?.sku??"",p?.brand??"",...(p?.barcodes??[])].join(" ");return name.toLowerCase().includes(q)||matchesSinglish(q,name);});
  const addReturnChoice=(c:typeof activeReturnChoices[number])=>{
    if(busy||retry||savingReceipt||receiptProgress)return;
    const change=(old:PlannedReturn[])=>old.some(r=>r.receiptItemId===c.id)?old:[...old,{receiptItemId:c.id,quantity:Math.min(1,c.max),reason:"Expired",...(receiving?{unitPrice:c.buyingPrice}:{})}];
    if(receiving)setReceiveReturns(change);else {
      setSelectedOrderReturn(c.id);
      setDraft(d=>({...d,dismissedReturns:d.dismissedReturns.filter(id=>id!==c.id),returns:d.returns.some(r=>r.receiptItemId===c.id)?d.returns:[...d.returns,{receiptItemId:c.id,quantity:0,reason:expiryReturnReason(c.expiryDate)??"Expired"}]}));
      requestAnimationFrame(()=>{const input=document.getElementById("draft-return-qty-"+c.id);input?.scrollIntoView({block:"nearest"});input?.focus();});
    }
    setReturnSearch("");setReturnPopup(false);
  };
  const scanReturn=(barcode:string)=>{
    const code=barcode.trim().toLowerCase();
    const matches=eligibleReturnChoices.filter(c=>{const p=productsById.get(c.productId);return p?.sku.toLowerCase()===code||p?.barcodes.some(b=>b.toLowerCase()===code);});
    if(!matches.length)throw new Error(t("No eligible return matches this barcode."));
    if(matches.length===1)addReturnChoice(matches[0]);else{setReturnSearch(code);setReturnPopup(true);}
  };
  const renderReturnSearch=()=> <div className="pur-return-tools" ref={returnAnchor}>
    <div className="pur-product-search pur-return-search">
      <input ref={returnInput} value={returnSearch} onFocus={()=>setReturnPopup(true)} onClick={()=>setReturnPopup(true)} onChange={e=>{setReturnSearch(e.target.value);setReturnPopup(true);}} placeholder={t("Search products by name, SKU or barcode...")} aria-label={t("Search products by name, SKU or barcode...")} aria-expanded={returnPopup} aria-controls={returnPopup?"pur-return-results":undefined} onKeyDown={e=>{if(e.key==="Enter"&&matchingReturns.length===1){e.preventDefault();addReturnChoice(matchingReturns[0]);}}}/>
      <button type="button" title={t("Sinhala / English touch keyboard")} aria-label={t("Open touch keyboard")} onClick={()=>{setReturnKeyboard(v=>!v);setReturnPopup(true);returnInput.current?.focus();}}><KeyboardOutlined/></button>
      <button type="button" title={t("Scan product barcode")} aria-label={t("Scan product barcode")} onClick={()=>{setReturnKeyboard(false);setReturnPopup(false);setScannerOpen(true);}}><QrCodeScannerOutlined/> {t("Scan")}</button>
    </div>
    {returnPopup&&<div id="pur-return-results" className={"pur-catalog-popup pur-return-results"+(returnKeyboard?" keyboard-open":"")}><div className="pur-catalog-list">{matchingReturns.map(c=>{const p=productsById.get(c.productId);return <button key={c.id} type="button" className="pur-catalog-row" onClick={()=>addReturnChoice(c)}><span className="pur-catalog-image"><ProductThumbnail id={p?.thumbnailId} token={token} fallback={/rice|සහල්|හාල්/i.test(c.name)?"🍚":/sugar|සීනි/i.test(c.name)?"🧂":/milk|කිරි/i.test(c.name)?"🥛":"📦"}/></span><span className="pur-catalog-name"><strong>{c.name}</strong>{p?.brand?.trim()&&<small>{p.brand}</small>}<small>SKU: {p?.sku??"—"} · {c.reference}{!receiving&&c.expiryDate?` · ${dateLabel(c.expiryDate.slice(0,10))}`:""}</small></span><span className="pur-catalog-stock">{t("Return Qty")}: {c.max} {t(c.unit)}</span><span className="pur-catalog-add">+ {t("Add")}</span></button>})}{!matchingReturns.length&&<p className="pur-empty">{t(!receiving&&!draft.supplier?"Select a supplier": "No eligible return products found.")}</p>}</div></div>}
  </div>;
  const renderReturnKeyboard=()=>returnMode&&returnKeyboard&&<aside className="pur-entry-keyboard-side pur-return-keyboard" aria-label={t("Product search keyboard")}><div className="pur-keyboard"><SinhalaTouchKeyboard value={returnSearch} onChange={value=>{setReturnSearch(value);setReturnPopup(true);}} onClose={()=>setReturnKeyboard(false)} inputRef={returnInput}/></div></aside>;

  const draftReturnInvalid=draft.returns.some(r=>{const c=draftReturnChoices.find(c=>c.id===r.receiptItemId);return !Number.isFinite(r.quantity)||r.quantity<0||(r.quantity>0&&(!c||r.quantity>c.max));});
  const draftValidation = draftReturnInvalid ? t("Check return quantities.") : !draft.supplier ? t("Select a supplier") : !draft.expected ? t("Select the expected delivery date.") : !draft.lines.length ? t("Add at least one product to this purchase order.") : draft.lines.length>50 ? t("A purchase order can contain at most 50 product lines.") : draft.lines.some(line=>!Number.isFinite(line.qty)||line.qty<=0) ? t("Enter valid quantities.") : "";
  const create = async () => {
    if (draftReturnInvalid || !draft.supplier || !draft.expected || !draft.lines.length || draft.lines.length > 50 || draft.lines.some(line => !Number.isFinite(line.qty) || line.qty <= 0)) {
      setPostingError(t("Enter a supplier, expected date, and valid product quantities."));
      return;
    }
    const saved = await post<{ id: string }>("/purchases/orders", {
      supplierId: draft.supplier, warehouseId: draft.warehouse || productData.catalog.warehouseId, expectedDate: draft.expected,
      items: draft.lines.map(line => ({ productUnitId: line.productId, quantity: decimalText(line.qty) })),
      ...(retailPreviewEnabled?{plannedReturns:selectedDraftReturns}:{}),
    });
    if (saved) { setSelectedId(saved.id); setFilter("All Purchases"); setPeriod("today"); setQuery(""); setPage(1); setEditorOpen(false); setKeyboardOpen(false); setDraft(newDraft()); }
  };
  const changeCheque = async (id: string, action: "clear" | "return", reason?: string) => {
    if (await post(`/cheques/${id}/${action}`, action === "return" ? { reason } : {})) setChequeAction(undefined);
  };
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(editorOpen&&!busy&&!retry&&!discardDraft&&!scannerOpen&&!keyboardOpen&&!returnKeyboard&&!returnPopup&&e.key==="F10"&&!e.repeat&&!e.defaultPrevented){e.preventDefault();void create()}};window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler)});
  return <div className="pur-page" data-purchase-language={language==="SI"?"si":"en"} data-purchase-view={chequeView?"cheques":paymentView?"credit":"orders"}>
    <ConfirmDialog open={discardDraft} title={t("Unsaved changes")} message={t("Discard this purchase draft? Unsaved changes will be lost.")} confirmText={t("Discard")} cancelText={t("Cancel")} discardAction confirmColor="error" onCancel={()=>setDiscardDraft(false)} onConfirm={()=>{setDiscardDraft(false);setEditorOpen(false);setKeyboardOpen(false);setDraft(newDraft())}}/>
    {loadError && <p className="pur-receipt-error" role="alert">{loadError}</p>}
    <div className="pur-content">
      <div className="pur-left">
      <div className="pur-kpis">
      <button className="pur-kpi pur-green" aria-pressed={!chequeView&&!paymentView&&!awaitingOnly} disabled={busy||retry} onClick={()=>{setChequeView(false);setPaymentView(false);setChequeAction(undefined);setAwaitingOnly(false);setFilter("All Purchases");setPage(1)}}><ShoppingCartCheckoutOutlined/><div><small>{t("Total Purchases")}</small><strong><FinancialAmount value={String(formatMoney(amount))}/></strong></div></button>
      <button className="pur-kpi pur-blue" aria-pressed={!chequeView&&!paymentView&&awaitingOnly} disabled={busy||retry} onClick={()=>{setChequeView(false);setPaymentView(false);setChequeAction(undefined);setAwaitingOnly(true);setFilter("All Purchases");setPage(1)}}><LocalShippingOutlined/><div><small>{t("Pending Deliveries")}</small><strong>{pendingOrders}</strong></div></button>
      <button className="pur-kpi pur-purple" aria-pressed={chequeView} disabled={busy||retry} onClick={()=>{if(chequeView)return;setPaymentView(false);setChequeFilter("pending");setChequeAction(undefined);setChequeView(true)}}><PaymentsOutlined/><div><small>{chequeView?chequeFilterLabel(chequeFilter):t("Pending Cheques")}</small><strong><FinancialAmount value={String(formatMoney(chequeView?filteredChequeAmount:chequeAmount))}/></strong></div></button>
      <button className="pur-kpi pur-amber" aria-pressed={paymentView} disabled={busy||retry} onClick={()=>{setChequeView(false);setChequeAction(undefined);setPaymentView(true)}}><PaymentsOutlined/><div><small>{t("Supplier Credit")}</small><strong><FinancialAmount value={String(formatMoney(paymentView?filteredCreditAmount:pending))}/></strong></div></button>
      </div>
      {chequeView?<><div className="pur-inline-finance pur-cheque-workspace"><section className="pur-list-panel"><div className="pur-filters pur-cheque-filters"><div className="pur-dashboard-filter"><AccountBalanceOutlined className="pur-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("All Bank Accounts")} value={bankFilter} disabled={busy||retry} onChange={e=>{setBankFilter(e.target.value);setChequeAction(undefined)}}><option value="">{t("All Bank Accounts")}</option>{accounts.filter(a=>a.type==="bank").map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</PosDropdown></div><FinanceDatePicker value={chequeDates} disabled={busy||retry} onChange={v=>{setChequeDates(v);setChequeAction(undefined)}} language={language}/><div className="pur-dashboard-filter"><PaymentsOutlined className="pur-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("All Cheques")} value={chequeFilter} disabled={busy||retry} onChange={e=>{setChequeFilter(e.target.value);setChequeAction(undefined)}}>{["all","pending","Upcoming","Due Today","Paid","Returned"].map(v=><option key={v} value={v}>{chequeFilterLabel(v)}</option>)}</PosDropdown></div></div><div className="pur-table-wrap"><table data-pos-columns="" data-pos-numeric="5"><thead><tr>{["Cheque Number","Supplier","Bank","Cheque Date","Amount","Status"].map(v=><th key={v}>{t(v)}</th>)}</tr></thead><tbody>{chequeRows.map(c=><tr key={c.id} className={c.id===chequeSelected?.id?"pur-selected-row":""} onClick={()=>{if(!busy&&!retry){setChequeId(c.id);setChequeAction(undefined)}}}><td><button type="button" className="pur-link" disabled={busy||retry} onClick={()=>{setChequeId(c.id);setChequeAction(undefined)}}>{c.number??c.id.slice(0,8)}</button></td><td>{c.supplier}</td><td>{accounts.find(a=>a.id===c.accountId)?.name??c.bankName??"—"}</td><td>{dateLabel(c.chequeDate.slice(0,10))}</td><td className="pur-amount">{formatMoney(c.amount)}</td><td><PurchaseStatusBadge value={chequeBadgeValue(c)} label={chequeStatusLabel(c)} detail={chequeAssumed(c)?t("Bank clearance not confirmed"):undefined}/></td></tr>)}</tbody></table>{!chequeRows.length&&<p className="pur-empty">{t("No supplier cheques recorded yet.")}</p>}</div></section>
        <section className="pur-bank-commitments pur-cheque-forecast"><div className="pur-forecast-heading"><strong>{t("Bank Account Forecast")}</strong><small>{forecastEnd?(language==="SI"?`${dateLabel(forecastEnd)} ${t("Through")}`:`${t("Through")} ${dateLabel(forecastEnd)}`):t("All Dates")}</small></div><div className="pur-forecast-table"><table data-pos-columns="" data-pos-numeric="2 3 4"><thead><tr>{["Bank","Recorded Balance","Pending Cheques","Projected Balance"].map(k=><th key={k} title={k==="Projected Balance"?t("Includes unresolved earlier payments through the selected end date."):undefined}>{t(k)}</th>)}</tr></thead><tbody>{forecastBanks.map(a=><tr key={a.id}><td>{a.name}</td><td>{a.balance===undefined||!Number.isFinite(a.balance)?t("Unavailable"):formatMoney(a.balance)}</td><td>{formatMoney(a.due)}</td><td className={a.projected===undefined?"":a.projected<0?"pur-shortfall":"pur-surplus"}>{a.projected===undefined?t("Unavailable"):formatMoney(a.projected)}</td></tr>)}</tbody></table></div>{unassigned>0&&<div className="pur-balance-line"><span>{t("Unassigned Bank")}</span><strong><FinancialAmount value={String(formatMoney(unassigned))}/></strong></div>}</section></div></>:paymentView?<div className="pur-inline-finance pur-credit-workspace"><section className="pur-list-panel"><div className="pur-search-row"><label className="pur-search"><Search/><input value={creditQuery} onChange={e=>setCreditQuery(e.target.value)} placeholder={t("Search supplier or invoice")}/></label><FinanceDatePicker value={creditDates} disabled={busy||retry} onChange={setCreditDates} language={language}/><div className="pur-dashboard-filter"><DescriptionOutlined className="pur-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("All Invoices")} value={creditFilter} disabled={busy||retry} onChange={e=>setCreditFilter(e.target.value)}>{["all","Overdue","Due Today","Upcoming","Unknown"].map(v=><option key={v} value={v}>{creditDueText(v==="all"?"All Invoices":v)}</option>)}</PosDropdown></div></div><div className="pur-table-wrap"><table data-pos-columns="" data-pos-numeric="4"><thead><tr>{["Supplier Invoice No.","Supplier","Due Date","Outstanding","Status"].map(v=><th key={v}>{t(v)}</th>)}</tr></thead><tbody>{creditRows.map(r=><tr key={r.invoice.id} onClick={()=>setCreditId(r.invoice.id)} className={r.invoice.id===creditSelected?.invoice.id?"pur-selected-row":""}><td><button type="button" className="pur-link" onClick={()=>setCreditId(r.invoice.id)}>{r.invoice.invoiceNumber}</button></td><td>{r.order?.supplier}</td><td>{r.invoice.dueDate?dateLabel(r.invoice.dueDate.slice(0,10)):"—"}</td><td className="pur-amount">{formatMoney(r.amount)}</td><td><PurchaseStatusBadge value={r.due} label={creditDueText(r.due)}/></td></tr>)}</tbody></table>{!creditRows.length&&<p className="pur-empty">{t("No outstanding supplier invoices.")}</p>}</div></section><section className="pur-bank-commitments"><div className="pur-forecast-heading" title={t("Includes unresolved earlier payments through the selected end date.")}><strong>{t("Supplier Payment Forecast")}</strong><small>{creditEnd?dateLabel(creditEnd):t("All Dates")}</small></div><div className="pur-credit-forecast">{["Overdue","Due Today","Upcoming","Unknown"].filter(k=>k!=="Unknown"||forecastCredits.some(r=>r.due===k)).map(k=><div key={k} className={"pur-forecast-cell "+(k==="Overdue"?"pur-red":k==="Due Today"?"pur-amber":"pur-blue")}><small>{creditDueText(k==="Unknown"?"Unknown Due Date":k)}</small><strong><FinancialAmount value={String(formatMoney(forecastCredits.filter(r=>r.due===k).reduce((sum,r)=>sum+r.amount,0)))}/></strong></div>)}</div></section></div>:<section className="pur-list-panel">
        <div className="pur-search-row"><label className="pur-search"><Search /><input value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder={t("Search by PO no., supplier, or product...")} /></label><div className="pur-dashboard-filter"><LocalShippingOutlined className="pur-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("All Suppliers")} value={supplierFilter} onChange={e=>{setSupplierFilter(e.target.value);setPage(1)}}><option value="">{t("All Suppliers")}</option>{suppliers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</PosDropdown></div><PosDateTimeFilter language={language} value={{period,...dateBounds(period,customRange.start,customRange.end),...purchaseTime}} onOpenChange={setDateMenuOpen} onChange={v=>{setPeriod(v.period);setCustomRange({start:v.start,end:v.end});setPurchaseTime({from:v.from,to:v.to});setPage(1)}}/><button className="pur-primary pur-new" disabled={busy||retry} onClick={()=>{setPostingError("");setEditorOpen(true)}}><Add/>{t("New Purchase (F2)")}</button></div>
        <div className="pur-filters"><div className="pur-dashboard-filter"><DescriptionOutlined className="pur-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("All Purchases")} value={filter} onChange={e=>{setAwaitingOnly(false);setFilter(e.target.value as Status|"All Purchases");setPage(1)}}>{["All Purchases","Pending","Partially Received","Completed","Cancelled"].map(v=><option key={v} value={v}>{t(v)}</option>)}</PosDropdown></div><div className="pur-dashboard-filter"><PaymentsOutlined className="pur-filter-icon" aria-hidden="true"/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("All Payments")} value={paymentFilter} onChange={e=>{setPaymentFilter(e.target.value);setPage(1)}}><option value="">{t("All Payments")}</option>{["Pending","Partial","Paid"].map(v=><option key={v} value={v}>{payText(v as Payment)}</option>)}</PosDropdown></div></div>
        <div className="pur-table-wrap" ref={tableRef}><table data-pos-columns="" data-pos-numeric="4 5"><thead><tr><th>{t("PO No.")}</th><th>{t("Date")}</th><th>{t("Supplier")}</th><th>{t("Items")}</th><th>{t("Total Amount")}</th><th>{t("Payment")}</th><th>{t("Status")}</th></tr></thead><tbody>{visible.map(p => <tr key={p.id} onClick={()=>setSelectedId(p.source.id)} className={selected?.id === p.id ? "pur-selected-row" : ""}><td><button className="pur-link" onClick={() => setSelectedId(p.source.id)}>{p.id}</button></td><td>{dateLabel(p.date)}</td><td>{p.supplier}</td><td>{p.lines.length}</td><td className="pur-amount">{formatMoney(total(p))}</td><td><PurchaseStatusBadge value={paymentStatus(p)} label={payText(paymentStatus(p))}/></td><td><PurchaseStatusBadge value={p.status} label={t(p.status)}/></td></tr>)}</tbody></table>{!visible.length && <div className="pur-empty">{loading ? t("Loading purchase orders…") : t("No purchase orders match your filters.")}</div>}</div>
        <div className="pur-pagination"><span>{language==="SI"?"පෙන්වන ඇණවුම්":"Showing"} {filtered.length ? (Math.min(page, pages) - 1) * rowsPerPage + 1 : 0}–{Math.min(Math.min(page, pages) * rowsPerPage, filtered.length)} {language==="SI"?" / ":"of"} {filtered.length} {language==="SI"?"":"purchase orders"}</span><div className="pur-page-controls"><button aria-label={t("Previous page")} disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ArrowBackIosNew fontSize="small" /></button><span className="pur-page-dots" role="img" aria-label={paginationLabel} title={paginationLabel}>{firstVisiblePage>1&&<span aria-hidden="true">…</span>}{visiblePages.map(value=><span key={value} className={"pur-page-dot"+(value===currentPage?" active":"")} aria-hidden="true"/>)}{firstVisiblePage+visiblePageCount-1<pages&&<span aria-hidden="true">…</span>}</span><button aria-label={t("Next page")} disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}><ArrowForwardIos fontSize="small" /></button></div><label>{t("Rows")} <PosDropdown dashboardMenu className="pur-page-size-dropdown" aria-label={t("Rows")} value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}><option value={0}>{t("Automatic")}</option><option value={8}>8</option><option value={10}>10</option><option value={20}>20</option></PosDropdown></label></div>
      </section>}</div>
      {chequeView?<div className="pur-right pur-cheque-right"><section className="pur-detail-panel pur-cheque-details">{chequeSelected?<><div className="pur-detail-heading"><h2><DescriptionOutlined/>{t("Cheque Details")}</h2><PurchaseStatusBadge value={chequeBadgeValue(chequeSelected)} label={chequeStatusLabel(chequeSelected)} detail={chequeAssumed(chequeSelected)?t("Bank clearance not confirmed"):undefined}/></div><div className="pur-supplier-bar"><PersonOutlined/><span>{chequeSelected.supplier}</span><strong aria-label={`${t("Cheque Number")}: ${chequeSelected.number??"—"}`}>{chequeSelected.number??"—"}</strong></div><dl className="pur-details"><dt>{t("Supplier Invoice No.")}</dt><dd>{chequeSelected.invoice.invoiceNumber}</dd><dt>{t("Bank")}</dt><dd>{accounts.find(a=>a.id===chequeSelected.accountId)?.name??chequeSelected.bankName??"—"}</dd><dt>{t("Cheque Date")}</dt><dd>{dateLabel(chequeSelected.chequeDate.slice(0,10))}</dd>{chequeSelected.returnReason&&<><dt>{t("Return Reason")}</dt><dd>{chequeSelected.returnReason}</dd></>}</dl><div className="pur-totals"><div className="pur-grand"><span>{t("Amount")}</span><strong><FinancialAmount value={String(formatMoney(chequeSelected.amount))}/></strong></div></div></>:<><div className="pur-detail-heading"><h2><DescriptionOutlined/>{t("Cheque Details")}</h2></div><p className="pur-empty">{t("No cheque selected.")}</p></>}</section>{chequeSelected&&<div className="pur-detail-actions"><button disabled={busy||chequeSelected.status!=="PENDING"||(retry&&chequeAction?.kind!=="clear")} onClick={()=>{setChequeAction({id:chequeSelected.id,kind:"clear"})}}><CheckCircleOutlined/>{t("Mark Cleared")}</button><button className="pur-danger-action" disabled={busy||retry||chequeSelected.status==="RETURNED"} onClick={()=>{setChequeAction({id:chequeSelected.id,kind:"return"});setChequeReason("");setPostingError("")}}><SwapHorizOutlined/>{t("Mark Returned")}</button></div>}
        {chequeAction&&<section className="pur-bank-commitments pur-cheque-action-panel">
          {chequeAction.kind==="return"?<label className="pur-cheque-reason-label">{t("Return Reason")}<input disabled={busy||retry} value={chequeReason} maxLength={300} placeholder={t("Enter return reason")} onChange={e=>setChequeReason(e.target.value)}/></label>:<p className="pur-cheque-clear-notice">{t("Confirm actual bank clearance before posting.")}</p>}
          <div className="pur-cheque-confirm-actions">
            {!retry&&<button type="button" className="pur-cheque-cancel" disabled={busy} onClick={()=>setChequeAction(undefined)}><ArrowBack/>{t("Cancel")}</button>}
            {chequeAction.kind==="return"?<button type="button" className="pur-cheque-confirm pur-cheque-return-confirm" disabled={busy||!chequeReason.trim()} onClick={()=>void changeCheque(chequeAction.id,"return",chequeReason.trim())}><CheckCircleOutlined/>{t(retry?"Retry Posting":"Confirm Cheque Return")}</button>:<button type="button" className="pur-cheque-confirm" disabled={busy} onClick={()=>void changeCheque(chequeAction.id,"clear")}><CheckCircleOutlined/>{t(retry?"Retry Posting":"Confirm Clearance")}</button>}
          </div>
        </section>}</div>:paymentView?<div className="pur-right"><section className="pur-detail-panel">{creditSelected?<><div className="pur-detail-heading"><h2><PaymentsOutlined/>{t("Supplier Payment Details")}</h2><PurchaseStatusBadge value={creditSelected.due} label={creditDueText(creditSelected.due)}/></div><div className="pur-supplier-bar"><PersonOutlined/><span>{creditSelected.order?.supplier??"—"}</span><strong>{creditSelected.invoice.invoiceNumber}</strong></div><dl className="pur-details"><dt>{t("Total Bill")}</dt><dd><FinancialAmount value={String(formatMoney(Number(creditSelected.invoice.total)))}/></dd><dt>{t("Previously Paid")}</dt><dd><FinancialAmount value={String(formatMoney(invoiceAmounts(creditSelected.invoice).paid))}/></dd><dt>{t("Pending Cheques")}</dt><dd><FinancialAmount value={String(formatMoney(invoiceAmounts(creditSelected.invoice).pending))}/></dd><dt>{t("Due Date")}</dt><dd>{creditSelected.invoice.dueDate?dateLabel(creditSelected.invoice.dueDate.slice(0,10)):"—"}</dd></dl><div className="pur-totals"><div className="pur-grand"><span>{t("Supplier Credit")}</span><strong><FinancialAmount value={String(formatMoney(creditSelected.amount))}/></strong></div></div></>:<><div className="pur-detail-heading"><h2><PaymentsOutlined/>{t("Supplier Payment Details")}</h2></div><p className="pur-empty">{t("No outstanding supplier invoices.")}</p></>}</section><button className="pur-primary pur-new" disabled={!creditSelected?.order||busy||retry} onClick={()=>{if(creditSelected?.order)openDocument("payment",creditSelected.order,creditSelected.invoice)}}><PaymentsOutlined/>{t("Record Payment")}</button></div>:<div className="pur-right"><aside className="pur-detail-panel pur-order-detail-panel">{selected ? <><div className="pur-detail-heading"><h2><DescriptionOutlined /> {t("Purchase Order Details")}</h2><PurchaseStatusBadge value={selected.status} label={t(selected.status)}/></div><div className="pur-supplier-bar"><PersonOutlined/><span>{selected.supplier}</span><strong>{selected.id}</strong></div><dl className="pur-details"><dt>{t("Date")}</dt><dd>{dateLabel(selected.date)}</dd><dt>{t("Expected Date")}</dt><dd>{dateLabel(selected.expected)}</dd><dt>{t("Payment Status")}</dt><dd><PurchaseStatusBadge value={paymentStatus(selected)} label={payText(paymentStatus(selected))}/></dd></dl><div className="pur-detail-table pur-order-detail-items" role="region" tabIndex={0} aria-label={t("Items")}><table data-pos-columns="" data-pos-numeric="2 3 4 5"><thead><tr><th>{t("Product")}</th><th>{t("Qty")}</th><th>{t("Received")}</th><th>{t("Unit Price")}</th><th>{t("Total")}</th></tr></thead><tbody>{selected.lines.map((line, i) => {
  const unit=t(productsById.get(line.productId)?.unit??"");
  const received=line.receivedQty??0;
  const receivedState=received<=0?"none":received>=line.qty?"complete":"partial";
  return <tr key={line.productId + i}><td className="pur-order-product-name">{line.name}</td><td className="pur-order-item-qty">{line.qty}{unit&&<small className="pur-order-qty-unit"> {unit}</small>}</td><td className={`pur-order-item-received pur-order-received-${receivedState}`}>{received}</td><td className="pur-detail-money pur-order-unit-price">{formatMoney(line.unitPrice)}</td><td className="pur-detail-money">{formatMoney(received*line.unitPrice)}</td></tr>;
})}</tbody></table></div><div className="pur-totals pur-order-financial-summary">{(selectedOrderAmounts.discount!==0||selectedOrderAmounts.tax!==0)&&<div><span>{t("Subtotal")}</span><strong><FinancialAmount value={String(formatMoney(subtotal(selected)))}/></strong></div>}{selectedOrderAmounts.discount!==0&&<div><span>{t("Discount")}</span><strong>− {formatMoney(selectedOrderAmounts.discount)}</strong></div>}{selectedOrderAmounts.tax!==0&&<div><span>{t("Tax")}</span><strong><FinancialAmount value={String(formatMoney(selectedOrderAmounts.tax))}/></strong></div>}<div className="pur-order-total-line"><span>{t("Total Amount")}</span><strong><FinancialAmount value={String(formatMoney(total(selected)))}/></strong></div><div className="pur-order-recorded-line" title={t("Includes cleared payments and uncleared cheques")}><span>{t("Recorded Payments")}</span><strong><FinancialAmount value={String(formatMoney(selectedOrderAmounts.recorded))}/></strong></div><div className="pur-order-remaining-line"><span>{t("Remaining Supplier Payable")}</span><strong><FinancialAmount value={String(formatMoney(selectedOrderAmounts.payable))}/></strong></div></div></> : <><div className="pur-detail-heading"><h2><DescriptionOutlined/>{t("Purchase Order Details")}</h2></div><p className="pur-empty">{t("No order selected.")}</p></>}</aside>{selected&&<div className="pur-detail-actions pur-order-actions"><PurchaseOrderActions key={selected.source.id} order={{...selected, warehouse:productData.catalog.warehouses.find(row=>row.id===selected.source.warehouseId)?.name ?? "—", billedTotal:selected.invoices.length ? total(selected) : undefined, outstanding:outstanding(selected)}} language={language} businessName={businessName} t={t} money={formatMoney} dateLabel={dateLabel} onError={onNotice} /><button onClick={openReceiving} disabled={selected.status === "Cancelled" || selected.status === "Completed" || busy || retry}><LocalShippingOutlined /> {t("Receive Items")}</button>{unbilled(selected)&&<button className="pur-invoice-action" disabled={busy || retry} onClick={()=>openDocument("invoice",selected)}><DescriptionOutlined/>{t("Supplier Invoice")}</button>}<button disabled={!selected.invoices.some(invoice=>invoiceAmounts(invoice).payable>0) || busy || retry} onClick={()=>openDocument("payment",selected)}><PaymentsOutlined/>{t("Supplier Payment")}</button><button className="pur-danger-action" disabled={!hasReturnableItems(selected) || busy || retry} onClick={()=>openDocument("return",selected)}><SwapHorizOutlined/>{t("Return to Supplier")}</button></div>}</div>}
    </div>
    {chequeView&&postingError&&<p className="pur-receipt-error" role="alert">{postingError}</p>}
    {paymentView&&accountsError&&!accountsError.includes("Live data is unavailable in UI preview")&&<p className="pur-receipt-error" role="alert">{accountsError}</p>}
    {editorOpen && <div className="pur-overlay" onMouseDown={e => { if (e.target === e.currentTarget) closeDraft(); }}><div className="pur-modal pur-new-modal" data-pos-hardware-scan="purchase" data-pos-shortcut-protected="true" role="dialog" aria-modal="true" aria-label={t("New Purchase Order")}><header><div className="pur-receipt-context"><ShoppingCartCheckoutOutlined/><strong>{t("New Purchase Order")}</strong></div><button type="button" disabled={busy||retry} aria-label={t("Close")} onClick={closeDraft}><Close/></button></header><div className="pur-modal-body"><div className="pur-new-layout"><div className={`pur-entry-layout${keyboardOpen ? " pur-entry-layout-keyboard" : ""}`}><section className="pur-entry-main" inert={busy||retry}>{retailPreviewEnabled&&<div className="pur-return-tabs"><button type="button" className={"pur-purchase-tab"+(orderTab==="items"?" active":"")} aria-pressed={orderTab==="items"} onClick={()=>setOrderTab("items")}>{t("Purchase Items")}</button><button type="button" className={"pur-return-tab"+(orderTab==="returns"?" active":"")} aria-pressed={orderTab==="returns"} onClick={()=>{setCatalogOpen(false);setKeyboardOpen(false);setOrderTab("returns");}}>{t("Return Items")} ({selectedDraftReturns.length})</button></div>}{orderTab==="items"?<><div className="pur-new-toolbar"><strong>{t("Items")} ({draft.lines.length})</strong></div><div className="pur-product-tools" ref={catalogAnchor}>
  <div className="pur-product-search">
    <input className="pur-catalog-search" ref={searchRef} value={productSearch} onFocus={()=>setCatalogOpen(true)} onClick={()=>setCatalogOpen(true)} onChange={e=>{setProductSearch(e.target.value);setCatalogOpen(true);}} aria-expanded={catalogOpen} aria-controls={catalogOpen?"pur-catalog-popup":undefined} placeholder={t("Search products by name, SKU or barcode...")} aria-label={t("Search products by name, SKU or barcode...")} onKeyDown={e=>{if(e.key==="Enter"&&visibleProducts.length===1){e.preventDefault();const p=visibleProducts[0];setSelectedOrderProduct(p.id);setDraft(d=>({...d,lines:d.lines.some(l=>l.productId===p.id)?d.lines.map(l=>l.productId===p.id?{...l,qty:l.qty+1}:l):[...d.lines,{productId:p.id,name:p.name,qty:1,unitPrice:0}]}));setProductSearch("");setCatalogOpen(false);}}}/>
    <button title={t("Sinhala / English touch keyboard")} aria-label={t("Open touch keyboard")} onClick={()=>{setKeyboardOpen(value=>!value);setCatalogOpen(true);searchRef.current?.focus();}}><KeyboardOutlined/></button>
    <button title={t("Scan product barcode")} aria-label={t("Scan product barcode")} onClick={()=>{setKeyboardOpen(false);setCatalogOpen(false);setScannerOpen(true);}}><QrCodeScannerOutlined/> {t("Scan")}</button>
  </div>
{catalogOpen&&<div id="pur-catalog-popup" className={"pur-catalog-popup"+(keyboardOpen?" keyboard-open":"")}><div className="pur-catalog-list" aria-label={t("Products")}>
{visibleProducts.slice(currentCatalogPage*catalogPageSize,(currentCatalogPage+1)*catalogPageSize).map(p=>{const stock=draftStock(p.id);return <button type="button" key={p.id} className="pur-catalog-row" onClick={()=>{setSelectedOrderProduct(p.id);setDraft(d=>({...d,lines:d.lines.some(l=>l.productId===p.id)?d.lines.map(l=>l.productId===p.id?{...l,qty:l.qty+1}:l):[...d.lines,{productId:p.id,name:p.name,qty:1,unitPrice:0}]}));setProductSearch("");setCatalogOpen(false);}}><span className="pur-catalog-image"><ProductThumbnail id={p.thumbnailId} token={token} fallback={/rice|සහල්|හාල්/i.test(p.name)?"🍚":/sugar|සීනි/i.test(p.name)?"🧂":/oil|තෙල්/i.test(p.name)?"🫗":/milk|කිරි/i.test(p.name)?"🥛":"📦"}/></span><span className="pur-catalog-name"><strong>{p.name}</strong>{p.brand?.trim()&&<small>{p.brand}</small>}<small>SKU: {p.sku}</small></span><span className={"pur-catalog-stock"+(stock===0?" out":"")}>{language==="SI"?"තොගය":"Stock"}: {stock} {t(p.unit)}</span><span className="pur-catalog-add">+ {t("Add")}</span></button>})}
{!visibleProducts.length&&<p className="pur-empty">{t("No matching products found.")}</p>}</div>{catalogPageCount>1&&<div className="pur-catalog-pagination"><button type="button" disabled={currentCatalogPage===0} onClick={()=>setCatalogPage(currentCatalogPage-1)} aria-label={language==="SI"?"පෙර පිටුව":"Previous page"}><ArrowBackIosNew/></button><span>{currentCatalogPage+1} / {catalogPageCount}</span><button type="button" disabled={currentCatalogPage>=catalogPageCount-1} onClick={()=>setCatalogPage(currentCatalogPage+1)} aria-label={language==="SI"?"ඊළඟ පිටුව":"Next page"}><ArrowForwardIos/></button></div>}</div>}
</div>
<div className="pur-draft-lines pur-request-list"><div className="pur-request-head"><span>{t("Product")}</span><span>{t("Current Stock")}</span><span>{t("Requested Qty")}</span><span>{t("Unit")}</span><span/></div>{draft.lines.map(line => <div key={line.productId} className={"pur-draft-line pur-request-line"+(selectedOrderProduct===line.productId?" pur-order-product-selected":"")} tabIndex={0} onClick={()=>setSelectedOrderProduct(line.productId)} onFocus={()=>setSelectedOrderProduct(line.productId)}><strong>{line.name}</strong><span>{draftStock(line.productId)}</span><label><ReceiptNumberInput label={t("Requested Qty")+" · "+line.name} min={0.000001} step="any" value={line.qty} onChange={qty=>setDraft(d=>({...d,lines:d.lines.map(l=>l.productId===line.productId?{...l,qty}:l)}))}/></label><span>{t(productsById.get(line.productId)?.unit??"")}</span><button className="pur-remove-item" title={(language==="SI"?"ඉවත් කරන්න: ":"Remove ") + line.name} aria-label={(language==="SI"?"ඉවත් කරන්න: ":"Remove ") + line.name} onClick={e=>{e.stopPropagation();setSelectedOrderProduct(old=>old===line.productId?undefined:old);setDraft(d=>({...d,lines:d.lines.filter(l=>l.productId!==line.productId)}));}}><Close /></button></div>)}{!draft.lines.length && <p className="pur-empty">{t("Add at least one product to this purchase order.")}</p>}</div>{otherWarehouse?.id===warehouseId && otherWarehouse.error && <p className="pur-receipt-error" role="alert">{otherWarehouse.error}</p>}<div className="pur-new-counts"><span>{t("Selected products")}</span><strong>{draft.lines.length}</strong></div></>:<>{renderReturnSearch()}<div className="pur-return-table pur-order-return-table"><table data-pos-columns="" data-pos-numeric="3" data-pos-center="5"><colgroup><col className="pur-order-return-product"/><col className="pur-order-return-date"/><col className="pur-order-return-qty"/><col className="pur-order-return-reason"/><col className="pur-order-return-action"/></colgroup><thead><tr><th>{t("Product")}</th><th>{t("Expiry Date")}</th><th>{t("Return Qty")}</th><th>{t("Reason")}</th><th/></tr></thead><tbody>{draftReturnRows.map(r=>{
      const c=draftReturnChoices.find(x=>x.id===r.receiptItemId);
      const update=(patch:Partial<PlannedReturn>)=>setDraftReturns(old=>old.some(x=>x.receiptItemId===r.receiptItemId)?old.map(x=>x.receiptItemId===r.receiptItemId?{...x,...patch}:x):[...old,{...r,...patch}]);
      const invalid=!Number.isFinite(r.quantity)||r.quantity<0||(r.quantity>0&&(!c||r.quantity>c.max));
      const message=r.quantity>(c?.max??0)?t("Return quantity exceeds eligible quantity."):t("Enter a valid return quantity.");
      const expiryReason=expiryReturnReason(c?.expiryDate);
      return <tr key={r.receiptItemId} className={invalid?"pur-return-invalid":selectedOrderReturn===r.receiptItemId?"pur-order-return-selected":""} tabIndex={0} onClick={()=>setSelectedOrderReturn(r.receiptItemId)} onFocus={()=>setSelectedOrderReturn(r.receiptItemId)}>
        <td><div className="pur-order-return-cell"><strong>{c?.name??r.receiptItemId}</strong>{c?.reference&&<small>{c.reference}</small>}</div></td>
        <td><div className={"pur-order-return-cell "+(expiryReason==="Expired"?"pur-expired-date":expiryReason==="Near expiry"?"pur-near-expiry-date":"")}>{c?.expiryDate?dateLabel(c.expiryDate.slice(0,10)):"—"}</div></td>
        <td><div className="pur-return-qty-field"><div className={"pur-return-qty-control"+(invalid?" invalid":"")}><ReceiptNumberInput id={"draft-return-qty-"+r.receiptItemId} label={t("Return Qty")+" · "+(c?.name??"")} invalid={invalid} describedBy={"draft-return-limit-"+r.receiptItemId+(invalid?" draft-return-error-"+r.receiptItemId:"")} max={c?.max??0} step="any" value={r.quantity} onChange={quantity=>update({quantity})}/><span className="pur-return-limit" id={"draft-return-limit-"+r.receiptItemId}>{t("Maximum")}: {c?.max??0} {t(c?.unit??"")}</span></div>{invalid&&<small id={"draft-return-error-"+r.receiptItemId} className="pur-return-warning" role="alert">{message}</small>}</div></td>
        <td><PosDropdown className="pur-order-return-reason-select" aria-label={t("Reason")+" · "+(c?.name??"")} value={r.reason} onChange={e=>update({reason:e.target.value})}>{["Expired","Damaged","Defective","Near expiry","Other"].map(reason=><option key={reason} value={reason}>{t(reason)}</option>)}</PosDropdown></td>
        <td><button type="button" className="pur-remove-item" title={t("Remove")} aria-label={t("Remove")+" "+(c?.name??"")} onClick={e=>{e.stopPropagation();setSelectedOrderReturn(old=>old===r.receiptItemId?undefined:old);setDraft(d=>({...d,returns:d.returns.filter(x=>x.receiptItemId!==r.receiptItemId),dismissedReturns:[...d.dismissedReturns,r.receiptItemId]}));}}><Close/></button></td>
      </tr>;
    })}</tbody></table>{!draftReturnRows.length&&<p className="pur-empty">{draft.supplier?t(draft.dismissedReturns.length?"No return items selected.":"No expired or near-expiry items."):t("Select a supplier")}</p>}</div></>}</section></div><aside className="pur-new-side"><div className="pur-new-side-scroll" inert={busy||retry}><section className="pur-new-card"><div className="pur-form-grid"><label>{t("Supplier *")}<PosDropdown value={draft.supplier} onChange={e=>{setSelectedOrderReturn(undefined);setDraft(d=>({...d,supplier:e.target.value,returns:[],dismissedReturns:[]}));}}><option value="">{t("Select a supplier")}</option>{suppliers.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name} · {s.code}</option>)}</PosDropdown></label><label>{t("Expected Date *")}<input type="date" value={draft.expected} onChange={e => setDraft(d => ({ ...d, expected: e.target.value }))} /></label>{productData.catalog.warehouses.length>1 && <label>{t("Warehouse")}<PosDropdown value={draft.warehouse || productData.catalog.warehouseId} onChange={e=>{setSelectedOrderReturn(undefined);setDraft(d=>({...d,warehouse:e.target.value,returns:[],dismissedReturns:[]}));}}>{productData.catalog.warehouses.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</PosDropdown></label>}</div></section><section className="pur-new-card pur-new-summary"><dl><dt>{t("Supplier")}</dt><dd>{suppliers.find(row=>row.id===draft.supplier)?.name??"—"}</dd><dt>{t("Expected Date")}</dt><dd>{draft.expected?dateLabel(draft.expected):"—"}</dd></dl><div className="pur-new-summary-counts"><div className="pur-new-summary-count pur-new-summary-ordered"><span>{t("Ordered product lines")}</span><strong>{draft.lines.length}</strong></div>{retailPreviewEnabled&&<div className="pur-new-summary-count pur-new-summary-return"><span>{t("Return product lines")}</span><strong>{selectedDraftReturns.length}</strong></div>}</div></section>{!retry&&draftValidation&&<p className="pur-new-validation" role="status">{draftValidation}</p>}</div><div className="pur-new-actions"><button disabled={busy||retry} onClick={closeDraft}><ArrowBack/>{t("Back")}</button><button className="pur-primary" disabled={busy||(!retry&&Boolean(draftValidation))} onClick={()=>void create()}><CheckCircleOutlined/> {t(retry?"Retry Posting":"Create Purchase Order")} (F10)</button></div></aside></div>{postingError && <p className="pur-receipt-error" role="alert">{postingError}</p>}</div>{keyboardOpen && <aside className="pur-entry-keyboard-side" aria-label={t("Product search keyboard")}><div className="pur-keyboard"><SinhalaTouchKeyboard value={productSearch} onChange={value=>{setProductSearch(value);setCatalogOpen(true);}} onClose={() => setKeyboardOpen(false)} inputRef={searchRef}/></div></aside>}{renderReturnKeyboard()}</div></div>}
    {receiving && selected && <div className="pur-overlay">
      <div className="pur-modal pur-receipt-modal" data-pos-hardware-scan="purchase" role="dialog" aria-modal="true" aria-label={t("Receive Items & Supplier Bill")}>
        <header><div className="pur-receipt-context"><LocalShippingOutlined/><strong>{selected.id}</strong><span>{selected.supplier}</span></div><button disabled={busy || retry || savingReceipt} aria-label={t("Close receiving")} onClick={()=>setReceiving(false)}><Close/></button></header>
        <div className="pur-modal-body">
          <div className="pur-receipt-layout">
            <section className="pur-receipt-items-panel">
{retailPreviewEnabled&&<div className="pur-return-tabs"><button type="button" className={"pur-purchase-tab"+(receiveTab==="items"?" active":"")} aria-pressed={receiveTab==="items"} onClick={()=>setReceiveTab("items")}>{t("Received Items")}</button><button type="button" className={"pur-return-tab"+(receiveTab==="returns"?" active":"")} aria-pressed={receiveTab==="returns"} onClick={()=>setReceiveTab("returns")}>{t("Return Items")} ({receiveReturns.length})</button></div>}{receiveTab==="items"?<><div className="pur-receipt-toolbar"><strong>{t("Items")} ({receiptLines.length})</strong><div className="pur-receipt-toolbar-actions"><label className="pur-receive-all"><input type="checkbox" disabled={busy||retry||savingReceipt||Boolean(receiptProgress)} checked={receiptLines.length>0&&receiptLines.every(l=>l.receivedQty===l.qty&&!l.rejectedQty)} onChange={e=>setReceiptLines(old=>old.map(l=>({...l,receivedQty:e.target.checked?l.qty:0,rejectedQty:0})))}/>{t("Receive all")}</label></div></div><div className="pur-receipt-table-wrap" inert={busy || retry || savingReceipt || Boolean(receiptProgress)}><table data-pos-columns="" data-pos-numeric="4 5 6 7 8 9" data-pos-center="1 2" className="pur-receipt-table">
                <thead><tr>{["Receive","Return","Product","Ordered Qty","Received / Returned Qty","Buying","Wholesale Price","Retail Price","Item Total"].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
                <tbody>{receiptLines.map((line, index) => {
                  const update = (patch: Partial<PurchaseLine>) => setReceiptLines(old => old.map((row, i) => i === index ? {...row,...patch} : row));
                  const rejected = (line.rejectedQty ?? 0) > 0;
                  const acceptedQty=Math.max(0,(line.receivedQty??0)-(line.rejectedQty??0));
                  const received = acceptedQty>0;
                  const product=productsById.get(line.productId);
                  return <tr key={line.productId} className={rejected?"pur-rejected-row":received?"pur-received-row":""}>
                    <td><input aria-label={`${t("Received")} · ${line.name}`} type="checkbox" checked={received&&!rejected} onChange={e=>update({receivedQty:e.target.checked?line.qty:0,rejectedQty:0})}/></td>
                    <td><input className="pur-return-checkbox" aria-label={`${t("Return")} · ${line.name}`} type="checkbox" checked={rejected} onChange={e=>update({receivedQty:e.target.checked?line.qty:0,rejectedQty:e.target.checked?line.qty:0})}/></td>
                    <td><strong>{line.name}</strong><small className="pur-line-unit">{productsById.get(line.productId)?.unit??""}</small></td><td>{line.qty}</td>
                    <td><ReceiptNumberInput label={`${t("Received / Return Qty")} · ${line.name}`} max={line.qty} step="any" value={rejected?line.rejectedQty??0:line.receivedQty??0} onChange={qty=>update({receivedQty:rejected?line.qty:qty,rejectedQty:rejected?qty:0})}/></td>
                    <td><ReceiptNumberInput label={`${t("Buying Price (Rs.)")} · ${line.name}`} step="0.01" value={line.unitPrice} onChange={unitPrice=>update({unitPrice})}/></td>
                    <td className="pur-receipt-wholesale">{product?.conversion===1?<ReceiptNumberInput label={`${t("Wholesale Price (Rs.)")} · ${line.name}`} step="0.01" max={1e12} invalid={invalidReceiptWholesale(line)} value={line.wholesalePrice??0} onChange={wholesalePrice=>update({wholesalePrice})}/>:<span title={t("Wholesale Price")}>—</span>}</td>
                    <td><ReceiptNumberInput label={`${t("Retail Price (Rs.)")} · ${line.name}`} step="0.01" value={line.sellingPrice ?? 0} onChange={sellingPrice=>update({sellingPrice})}/></td>
                    <td><strong><FinancialAmount value={String(formatMoney(acceptedQty*line.unitPrice))}/></strong>{rejected&&<small className="pur-line-unit">{t("Accepted Qty")}: {acceptedQty}</small>}</td>
                  </tr>;
                })}</tbody>
              </table></div>
              <div className="pur-receipt-counts">{(["Accepted Qty","Rejected Qty","Remaining Qty"] as const).map(label=>{const quantities=new Map<string,number>();for(const l of receiptLines){const unit=productsById.get(l.productId)?.unit??"";const quantity=label==="Accepted Qty"?Math.max(0,(l.receivedQty??0)-(l.rejectedQty??0)):label==="Rejected Qty"?(l.rejectedQty??0):Math.max(0,l.qty-(l.receivedQty??0));quantities.set(unit,(quantities.get(unit)??0)+quantity)}return <span key={label} className={label==="Rejected Qty"?"pur-shortfall":undefined}>{t(label)}: <strong>{[...quantities].map(([unit,qty])=>`${Number(qty.toFixed(6))} ${unit}`.trim()).join(" · ")||"0"}</strong></span>})}</div>
              </>:<div className="pur-return-content" inert={busy||retry||savingReceipt||Boolean(receiptProgress)}>{renderReturnSearch()}<div className="pur-return-table pur-receipt-return-table"><table data-pos-columns="" data-pos-numeric="2 4 5" data-pos-center="6"><colgroup><col className="pur-return-col-product"/><col className="pur-return-col-qty"/><col className="pur-return-col-reason"/><col className="pur-return-col-price"/><col className="pur-return-col-credit"/><col className="pur-return-col-remove"/></colgroup><thead><tr><th>{t("Product")}</th><th>{t("Return Qty")}</th><th>{t("Reason")}</th><th>{t("Price")}</th><th>{t("Credit")}</th><th/></tr></thead><tbody>{receiveReturns.map((r,i)=>{const c=receiveChoices.find(x=>x.id===r.receiptItemId);const update=(patch:Partial<PlannedReturn>)=>setReceiveReturns(old=>old.map((x,j)=>j===i?{...x,...patch}:x));const price=r.unitPrice??c?.buyingPrice??0;const invalidQty=!c||!Number.isFinite(r.quantity)||r.quantity<0||r.quantity>(c?.max??0);const invalidPrice=!validReturnUnitPrice(price);const invalid=invalidQty||invalidPrice;const message=r.quantity>(c?.max??0)?t("Return quantity exceeds eligible quantity."):t("Enter a valid return quantity.");return <tr key={r.receiptItemId} className={invalid?"pur-return-invalid":undefined}><td><div className="pur-return-cell-main"><strong>{c?.name??r.receiptItemId}</strong>{c?.reference&&<small>{c.reference}</small>}</div></td><td><div className="pur-return-qty-field"><div className={"pur-return-qty-control"+(invalidQty?" invalid":"")}><ReceiptNumberInput label={t("Return Qty")+" · "+(c?.name??"")} invalid={invalidQty} describedBy={"return-limit-"+r.receiptItemId+(invalidQty?" return-error-"+r.receiptItemId:"")} max={c?.max??0} step="any" value={r.quantity} onChange={quantity=>update({quantity})}/><span className="pur-return-limit" id={"return-limit-"+r.receiptItemId}>{t("Maximum")}: {c?.max??0} {t(c?.unit??"")}</span></div>{invalidQty&&<small id={"return-error-"+r.receiptItemId} className="pur-return-warning" role="alert">{message}</small>}</div></td><td><PosDropdown className="pur-return-reason-select" aria-label={t("Reason")+" · "+(c?.name??"")} value={r.reason} onChange={e=>update({reason:e.target.value})}>{["Expired","Damaged","Defective","Near expiry","Other"].map(reason=><option key={reason} value={reason}>{t(reason)}</option>)}</PosDropdown></td><td><div className="pur-return-qty-field"><ReceiptNumberInput label={t("Price (Rs.)")+" · "+(c?.name??"")} value={price} max={1e12} step="0.01" invalid={invalidPrice} describedBy={invalidPrice?"return-price-error-"+r.receiptItemId:undefined} onChange={unitPrice=>update({unitPrice})}/>{invalidPrice&&<small id={"return-price-error-"+r.receiptItemId} className="pur-return-warning" role="alert">{t("Enter a valid return price.")}</small>}</div></td><td><div className="pur-return-cell-main"><strong><FinancialAmount value={String(invalid?"—":formatMoney(returnLineCredit(r.quantity,price)))}/></strong></div></td><td><button className="pur-remove-item" type="button" title={t("Remove")} aria-label={t("Remove")+" "+(c?.name??"")} onClick={()=>setReceiveReturns(old=>old.filter((_,j)=>j!==i))}><Close/></button></td></tr>})}</tbody></table>{!receiveReturns.length&&<p className="pur-empty">{t("No return items selected.")}</p>}</div><div className="pur-return-credit">{t("Return credit")}: {formatMoney(returnCredit)}</div></div>}
              <div className="pur-receipt-invoice" inert={busy || retry || savingReceipt || Boolean(receiptProgress?.invoiceId)}>
                <label>{t("Supplier Invoice No.")}<input className="pur-receipt-invoice-number" value={receiptBill.number} maxLength={100} onChange={e=>setReceiptBill(old=>({...old,number:e.target.value}))} placeholder={t("Invoice reference (optional)")}/></label>
              </div>
            </section>
            <div className="pur-receipt-side-wrap"><aside className="pur-receipt-side">
              <section className="pur-receipt-summary-panel">
                
                <div className="pur-receipt-payment-grid" inert={busy || retry || savingReceipt || Boolean(receiptProgress?.invoiceId)}>
                  <label>{t("Discount (Rs.)")}<ReceiptNumberInput label={t("Discount (Rs.)")} step="0.01" value={receiptBill.discount} onChange={discount=>setReceiptBill(old=>({...old,discount}))}/></label>
                  <label>{t("Tax (Rs.)")}<ReceiptNumberInput label={t("Tax (Rs.)")} step="0.01" value={receiptBill.tax} onChange={tax=>setReceiptBill(old=>({...old,tax}))}/></label>
                </div>
                <dl className="pur-receipt-summary">
                  <dt>{t("Subtotal")}</dt><dd><FinancialAmount value={String(formatMoney(receiptCost))}/></dd>
                  <dt>{t("Discount")}</dt><dd>− {formatMoney(receiptBill.discount)}</dd>
                  <dt>{t("Tax")}</dt><dd><FinancialAmount value={String(formatMoney(receiptBill.tax))}/></dd>
                  {retailPreviewEnabled&&returnCredit>0&&<><dt>{t("Return credit")}</dt><dd className="pur-shortfall">− {formatMoney(returnCredit)}</dd></>}
                </dl>
                <div className="pur-receipt-grand"><span>{t("Total Payable")}</span><strong><FinancialAmount value={String(formatMoney(receiptNet))}/></strong></div>
                <dl className="pur-receipt-summary pur-receipt-coverage">
                  <dt>{t("Payment Allocated")}</dt><dd><FinancialAmount value={String(formatMoney(receiptCovered))}/></dd>
                  <dt className="pur-receipt-payable-label"><strong>{t("Remaining Supplier Payable")}</strong></dt>
                  <dd className={"pur-receipt-payable-value "+(receiptOutstanding>0?"due":"settled")}><strong><FinancialAmount value={String(formatMoney(receiptOutstanding))}/></strong></dd>
                </dl>{receiptOverpay&&<p className="pur-receipt-error" role="alert">{t("Excess Payment")}: {formatMoney(Math.max(0,receiptCovered-receiptNet))}</p>}
              </section>
              <section className="pur-receipt-payment-panel" inert={busy || retry || savingReceipt}>
                <h3 className="pur-receipt-method-heading"><PaymentsOutlined/>{t("Payment Method")}</h3>
                <div className="pur-receipt-methods">{[{id:"CASH",label:"Cash",Icon:PaymentsOutlined},{id:"CHEQUE",label:"Cheque",Icon:DescriptionOutlined},{id:"BANK_TRANSFER",label:"Bank Transfer",Icon:AccountBalanceOutlined},{id:"HYBRID",label:"Mixed Payment",Icon:SwapHorizOutlined},{id:"CREDIT",label:"Pay Later",Icon:CalendarMonthOutlined}].map(({id,label,Icon})=><button type="button" key={id} aria-pressed={receiptPaymentMethod===id} disabled={receiptTotal<=0&&id!=="CREDIT"} className={receiptPaymentMethod===id?"selected":""} onClick={()=>{setReceiptPaymentMethod(id);setReceiptTenders({})}}><Icon aria-hidden="true"/><span className="pur-method-label">{t(label)}</span>{receiptPaymentMethod===id&&<span className="pur-method-tick" aria-hidden="true"><CheckCircle/></span>}</button>)}</div>
                <div className="pur-receipt-tender-list">
                {receiptMethods.map(method=><div className={"pur-receipt-tender"+(method.amount>0?" has-account":"")} key={method.id}>
                  <label>{t(method.label)} {t("Amount (Rs.)")}<fieldset disabled={receiptTotal<=0} className="pur-receipt-fieldset"><ReceiptNumberInput label={t(method.label)+" "+t("Amount (Rs.)")} step="0.01" value={method.amount} onChange={amount=>setReceiptTenders(old=>({...old,[method.id]:{amount,accountId:old[method.id]?.accountId??""}}))}/></fieldset></label>
                  {method.amount > 0 && <label>{t("Payment Account")}<PosDropdown value={method.accountId} onChange={e=>{const accountId=e.target.value;setReceiptTenders(old=>({...old,[method.id]:{amount:method.amount,accountId}}));}}>
                    <option value="">—</option>{method.choices.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
                  </PosDropdown></label>}
                </div>)}
                </div>
                {chequeNow > 0 && <div className="pur-receipt-payment-grid">
                  <label>{t("Cheque Number")}<input maxLength={100} value={receiptCheque.number} onChange={e=>setReceiptCheque(old=>({...old,number:e.target.value}))}/></label>
                  <label>{t("Cheque Date")}<input type="date" value={receiptCheque.date} onChange={e=>setReceiptCheque(old=>({...old,date:e.target.value}))}/></label>
                </div>}
                {receiptRequiresDueDate && <div className="pur-receipt-payment-grid">
                  <label>{t("Due Date")}<input type="date" required disabled={Boolean(receiptProgress?.invoiceId)} value={receiptBill.dueDate} onChange={e=>setReceiptBill(old=>({...old,dueDate:e.target.value}))}/></label>
                </div>}
              </section>
            </aside><div className="pur-receipt-actions"><button disabled={busy||retry||savingReceipt} onClick={()=>setReceiving(false)}><ArrowBack/>{t("Back")}</button><button className="pur-primary" disabled={!receiptCanSave} onClick={()=>void saveReceipt()}><CheckCircleOutlined/>{t(retry?"Retry Posting":"Save (F10)")}</button></div></div>
          </div>
          {receiptProgress && <p role="status">{t(receiptProgress.invoiceId ? "Receipt and supplier invoice posted." : "Receipt posted.")}</p>}
          {(receiptError || postingError || accountsError) && <p className="pur-receipt-error" role="alert">{receiptError || postingError || accountsError}</p>}
        </div>
        {renderReturnKeyboard()}
      </div>
    </div>}
    <BarcodeScannerDialog open={scannerOpen} title={t("Scan Product Barcode")} language={language} disabled={busy||retry} onClose={()=>setScannerOpen(false)} onScan={scanProduct} label={t("Scan or enter product barcode")} submitLabel={t("Add Product")} />
    {activeDocument && <PurchaseDocuments document={activeDocument} NumberInput={ReceiptNumberInput} accounts={accounts} t={t} money={formatMoney} busy={busy} retry={retry}
      error={postingError || (activeDocument.kind === "payment" ? accountsError : "")} onPost={async (path, body) => Boolean(await post(path, body))}
      onClose={()=>setDocument(undefined)}/>}
  </div>;
}
