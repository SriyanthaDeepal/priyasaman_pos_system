import { ensureRetailRegister } from "../../retailApi";
function demoPurchaseDate(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
const purchaseDateOptions = [["all","All Dates"],["today","Today"],["week","This Week"],["month","This Month"],["custom","Custom Range"]] as const;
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
import { Add, ArrowBackIosNew, ArrowForwardIos, CalendarMonthOutlined, KeyboardArrowDownOutlined, CheckCircleOutlined, Close, DescriptionOutlined, LocalShippingOutlined, PaymentsOutlined, Search, ShoppingCartCheckoutOutlined, VisibilityOutlined, KeyboardOutlined, QrCodeScannerOutlined } from "@mui/icons-material";
import { Autocomplete, Dialog, DialogContent, DialogTitle, IconButton, TextField } from "@mui/material";
import BarcodeScanner from "../../components/common/BarcodeScanner/BarcodeScanner";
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
type PurchaseLine = { productId: string; name: string; qty: number; unitPrice: number; receivedQty?: number; sellingPrice?: number; rejectedQty?: number; orderItemId?: string };
type Purchase = { id: string; supplier: string; date: string; expected: string; status: Status; lines: PurchaseLine[]; source: PurchaseOrder; invoices: PurchaseInvoice[] };
type Props = { token: string; language?: "EN" | "SI"; businessName: string; openNewOnMount?: boolean; productData: ProductData; onNotice: (message: string) => void; onStockChanged: () => Promise<void>; postingRef: { current: boolean } };
const subtotal = (p: Purchase) => p.invoices.reduce((sum, row) => sum + Number(row.total) + Number(row.discount) - Number(row.tax), 0);
const total = (p: Purchase) => p.invoices.reduce((sum, row) => sum + Number(row.total), 0);
const outstanding = (p: Purchase) => p.invoices.reduce((sum, row) => sum + invoiceAmounts(row).outstanding, 0);
const paymentStatus = (p: Purchase): Payment => !p.invoices.length ? "Pending" : outstanding(p) === 0 ? "Paid"
  : p.invoices.some(row => invoiceAmounts(row).paid > 0) ? "Partial" : "Pending";
const newDraft = () => ({ supplier: "", expected: demoPurchaseDate(0), warehouse: "", lines: [] as PurchaseLine[] });
const decimalText = (value: number, digits = 6) => value.toFixed(digits).replace(/\.?0+$/, "");

function ReceiptNumberInput({ label, value, max, step, onChange }: {
  label: string; value: number; max?: number; step: string; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return <input type="number" inputMode="decimal" aria-label={label} min="0" max={max} step={step}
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
const purchaseLabels: Record<string,string> = {
  "Total Purchases": "මුළු මිලදී ගැනීම්",
  "Posted supplier invoices": "සටහන් කළ සැපයුම්කරු බිල්පත්",
  "Posted orders": "සටහන් කළ ඇණවුම්",
  "Outstanding Supplier Balance": "සැපයුම්කරුවන්ට ගෙවීමට ඇති මුදල",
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
  "Cheque Number": "චෙක්පත් අංකය",
  "Reference": "යොමුව",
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
  "Enter an invoice, valid payment amounts and payment accounts.": "බිල්පත, වලංගු ගෙවීම් මුදල් සහ ගෙවීම් ගිණුම් ඇතුළත් කරන්න.",
  "Purchases Management": "මිලදී ගැනීම් කළමනාකරණය",
  "Create, manage and track purchase orders from suppliers.": "සැපයුම්කරුවන්ගේ ඇණවුම් සහ භාණ්ඩ ලැබීම් කළමනාකරණය කරන්න.",
  "Pending Cheques": "මුදල් නොවූ චෙක්පත්",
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
  "Previously Paid": "කලින් ගෙවූ මුදල",
  "Payment Now (Cleared)": "දැන් ගෙවන මුදල (මුදල් / බැංකු)",
  "Remaining Balance": "ගෙවීමට ඉතිරි මුදල",
  "Supplier Payment": "සැපයුම්කරුට ගෙවීම",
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
  "Cheque marked returned. The balance remains outstanding.": "චෙක්පත අගරු වූ බව සටහන් කරන ලදී. එම මුදල තවම ගෙවීමට ඇත."
};
export default function PurchasesPage({ token, productData, onNotice, onStockChanged, postingRef, businessName, openNewOnMount = false, language="EN" }: Props) {
 const t=(value:string)=>language==='SI'?(purchaseLabels[value]??value):value;
 const payText=(value:Payment)=>language==='SI'&&value==='Pending'?'ගෙවීමට ඇත':t(value);
 const chequeText=(value:string)=>language==='SI'&&value==='Pending'?'මුදල් වී නැත':t(value);
 const formatMoney=(n:number)=>(language==='SI'?'රු. ':'Rs. ')+n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
 const dateLabel=(date:string)=>{const d=new Date(date+'T12:00:00');return Number.isNaN(d.getTime())?date:d.toLocaleDateString(language==='SI'?'si-LK':'en-US',{month:'short',day:'2-digit',year:'numeric'});};
  const [sourceOrders, setSourceOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [accounts, setAccounts] = useState<PurchaseAccount[]>([]);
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
  const [period, setPeriod] = useState("all");
  const [draftPeriod, setDraftPeriod] = useState("all");
  const [customRange,setCustomRange] = useState({start:"",end:""});
  const [draftRange,setDraftRange] = useState({start:"",end:""});
  const invalidDraft = draftPeriod === "custom" && (!draftRange.start || !draftRange.end || draftRange.start > draftRange.end);
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const openDatePicker = () => { setDraftPeriod(period); setDraftRange(customRange); setDateMenuOpen(true); };
  const closeDatePicker = () => setDateMenuOpen(false);
  useEffect(() => { if (!dateMenuOpen) return; const outside = (event: PointerEvent) => { if (!datePickerRef.current?.contains(event.target as Node)) closeDatePicker(); }; const escape = (event: KeyboardEvent) => { if (event.key === "Escape") closeDatePicker(); }; document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape); return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); }; }, [dateMenuOpen]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(7);
  const [selectedId, setSelectedId] = useState("");
  const selected = orders.find(p => p.source.id === selectedId) ?? orders[0];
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
  const [chequeAction, setChequeAction] = useState<{id:string;kind:"clear"|"return"}>();
  const [chequeReason, setChequeReason] = useState("");
  const [receiving, setReceiving] = useState(false);
  const [receiptLines, setReceiptLines] = useState<PurchaseLine[]>([]);
  const [receiptError, setReceiptError] = useState("");
  const [receiptBill, setReceiptBill] = useState({ number: "", dueDate: "", discount: 0, tax: 0 });
  const [receiptPaymentMethod, setReceiptPaymentMethod] = useState("CASH");
  const [receiptTenders, setReceiptTenders] = useState<Record<string, { amount: number; accountId: string }>>({});
  const [receiptCheque, setReceiptCheque] = useState({ number: "", date: "" });
  const [receiptProgress, setReceiptProgress] = useState<{ receiptIds: string[]; invoiceId?: string; invoiceTotal?: number }>();
  const [savingReceipt, setSavingReceipt] = useState(false);
  const openReceiving = () => {
    if (!selected || selected.status === "Completed" || busy || retry) return;
    setSelectedId(selected.source.id);
    setReceiptLines(selected.lines.filter(line => (line.receivedQty ?? 0) < line.qty).map(line => ({
      ...line, qty: Number((line.qty - (line.receivedQty ?? 0)).toFixed(6)), receivedQty: 0, rejectedQty: 0,
      unitPrice: productsById.get(line.productId)?.cost ?? line.unitPrice,
    })));
    setReceiptError("");
    setPostingError("");
    setReceiptBill({ number: "", dueDate: demoPurchaseDate(selected.source.supplier.paymentTerms), discount: 0, tax: 0 });
    setReceiptPaymentMethod("CASH");
    setReceiptTenders({});
    setReceiptCheque({ number: "", date: "" });
    setReceiptProgress(undefined);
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
  const saveReceipt = async () => {
    if (!selected || savingReceipt || writing.current) return;
    const active = receiptLines.filter(line => (line.receivedQty ?? 0) > 0 || (line.rejectedQty ?? 0) > 0);
    if (!receiptProgress && (!active.length || active.some(line => !line.orderItemId || ![line.unitPrice, line.sellingPrice ?? 0, line.receivedQty, line.rejectedQty].every(value => Number.isFinite(value) && (value ?? 0) >= 0)
      || (line.receivedQty ?? 0) > line.qty || (line.rejectedQty ?? 0) > (line.receivedQty ?? 0)))) {
      setReceiptError(t("Enter valid prices and received quantities (not greater than ordered)."));
      return;
    }
    const invoiceNumber = receiptBill.number.trim();
    const tenders = receiptMethods.filter(method => method.amount > 0);
    if (invoiceNumber && !receiptProgress?.invoiceId && (!receiptBill.dueDate || receiptCost <= 0 || receiptBill.discount > receiptCost || receiptTotal <= 0 || receiptBill.tax < 0 || receiptBill.discount < 0)) {
      setReceiptError(t("Enter a valid supplier invoice date, discount and tax.")); return;
    }
    if (receiptMethods.some(method => method.amount < 0 || !Number.isFinite(method.amount)) || (tenders.length > 0 && (!invoiceNumber || tenders.some(method => !method.accountId)
      || Number((paidNow + chequeNow).toFixed(4)) > receiptTotal || (chequeNow > 0 && (!receiptCheque.number.trim() || !receiptCheque.date))))) {
      setReceiptError(t("Enter an invoice, valid payment amounts and payment accounts.")); return;
    }
    setReceiptError("");
    setSavingReceipt(true);
    try {
    if (invoiceNumber && !await ensureRetailRegister(token)) return;
    let progress = receiptProgress;
    if (!progress) {
    const saved = await post<{ receiptItem_receiptId_list: { id: string; quantity: string; rejectedQuantity: string }[] }>(`/purchases/orders/${selected.source.id}/receipts`, { items: active.map(line => ({
      orderItemId: line.orderItemId, quantity: decimalText(line.receivedQty ?? 0), rejectedQuantity: decimalText(line.rejectedQty ?? 0), unitCost: decimalText(line.unitPrice),
      ...((line.sellingPrice ?? 0) > 0 && line.sellingPrice !== productsById.get(line.productId)?.price && { sellingPrice: decimalText(line.sellingPrice!, 4), priceListId: productData.catalog.priceListId }),
    })) });
      if (!saved) return;
      progress = { receiptIds: saved.receiptItem_receiptId_list.filter(item => Number(item.quantity) > Number(item.rejectedQuantity)).map(item => item.id) };
      setReceiptProgress(progress);
    }
    if (invoiceNumber && !progress.invoiceId) {
      const invoice = await post<{ id: string; total: string }>("/purchases/invoices", { supplierId: selected.source.supplierId, invoiceNumber, dueDate: receiptBill.dueDate,
        receiptItemIds: progress.receiptIds, tax: decimalText(receiptBill.tax, 4), discount: decimalText(receiptBill.discount, 4) });
      if (!invoice) return;
      progress = { ...progress, invoiceId: invoice.id, invoiceTotal: Number(invoice.total) };
      setReceiptProgress(progress);
    }
    if (progress.invoiceId && tenders.length) {
      const paid = await post("/payments/suppliers", { invoiceId: progress.invoiceId, tenders: tenders.map(method => ({ method: method.id, accountId: method.accountId,
        amount: decimalText(method.amount, 4), ...(method.id === "CHEQUE" && { cheque: { ...receiptCheque, number: receiptCheque.number.trim() } }) })) });
      if (!paid) return;
    }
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
      title: `${order.id} · ${order.supplier}`, dueDate: demoPurchaseDate(order.source.supplier.paymentTerms) });
  };
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const addLine = (p: PurchaseProduct) => { setDraft(d => ({ ...d, lines: d.lines.some(l => l.productId === p.id) ? d.lines : [...d.lines, { productId: p.id, name: p.name, qty: 1, unitPrice: 0 }] })); setProductSearch(""); };
  const scanProduct = (barcode: string) => { const p = products.find(x => x.barcodes.includes(barcode.trim())); if (!p) throw new Error(t("No active product matches this barcode.")); addLine(p); setScannerOpen(false); };
  useEffect(()=>{const listener=(event:Event)=>{if(busy||retry||scannerOpen||paymentView||chequeView||activeDocument||savingReceipt||receiptProgress)return;const code=(event as CustomEvent<string>).detail;try{if(receiving){const line=receiptLines.find(l=>productsById.get(l.productId)?.barcodes.includes(code));if(!line)throw new Error(t("No active product matches this barcode."));const row=Array.from(document.querySelectorAll<HTMLTableRowElement>(".pur-receipt-table tbody tr"))[receiptLines.indexOf(line)];row?.scrollIntoView({block:"nearest"});row?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();onNotice(line.name);return}if(editorOpen)scanProduct(code)}catch(error){onNotice(requestMessage(error))}};window.addEventListener("pos:hardware-barcode",listener);return()=>window.removeEventListener("pos:hardware-barcode",listener)});
  const filtered = useMemo(() => orders.filter(p => (filter === "All Purchases" || p.status === filter) && (period === "all" || (()=>{const range=purchaseDateRange(period,customRange);const date=p.date.slice(0,10);return date>=range.start&&date<=range.end;})()) && ((p.id + " " + p.supplier + " " + p.lines.map(l => l.name).join(" ")).toLowerCase().includes(query.toLowerCase())||matchesSinglish(query,p.supplier+" "+p.lines.map(l=>l.name).join(" ")))).sort((a, b) => b.date.localeCompare(a.date)), [orders, filter, period, customRange, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize);
  const amount = invoices.reduce((sum, invoice) => sum + Number(invoice.total) - invoiceAmounts(invoice).credit, 0);
  const pending = invoices.reduce((sum, invoice) => sum + invoiceAmounts(invoice).outstanding, 0);
  const itemCount = orders.reduce((sum, p) => sum + p.lines.reduce((n, l) => n + l.qty, 0), 0);
  const cheques = invoices.flatMap(invoice => invoice.supplierAllocation_invoiceId_list.flatMap(allocation => allocation.paymentLine.cheque_paymentLineId_list.map(cheque => ({
    ...cheque, invoice, amount: Number(allocation.amount), supplier: suppliers.find(supplier => supplier.id === invoice.supplierId)?.name ?? "",
  }))));
  const visibleProducts = products.filter(item => {
    if (draft.lines.some(line => line.productId === item.id)) return false;
    const name = `${item.name} ${item.unit}`;
    const query = productSearch.trim().toLowerCase();
    return [name, item.sku, ...item.barcodes].some(value => value.toLowerCase().includes(query)) || matchesSinglish(query, name);
  });
  useEffect(() => { const handler = (e: KeyboardEvent) => {
    if(e.defaultPrevented || e.isComposing || busy || retry || activeDocument || scannerOpen || receiving || paymentView || chequeView || dateMenuOpen || window.document.querySelector('[role="listbox"]')) return;
    if(e.key==="F2"){e.preventDefault();if(editorOpen)searchRef.current?.focus();else {setPostingError("");setEditorOpen(true);}}
    if(e.key==="Escape" && editorOpen){if(keyboardOpen)setKeyboardOpen(false);else setEditorOpen(false);}
  }; window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler);},[scannerOpen,receiving,paymentView,chequeView,dateMenuOpen,editorOpen,keyboardOpen,busy,retry,activeDocument]);
  const create = async () => {
    if (!draft.supplier || !draft.expected || !draft.lines.length || draft.lines.length > 50 || draft.lines.some(line => !Number.isFinite(line.qty) || line.qty <= 0)) {
      setPostingError(t("Enter a supplier, expected date, and valid product quantities."));
      return;
    }
    const saved = await post<{ id: string }>("/purchases/orders", {
      supplierId: draft.supplier, warehouseId: draft.warehouse || productData.catalog.warehouseId, expectedDate: draft.expected,
      items: draft.lines.map(line => ({ productUnitId: line.productId, quantity: decimalText(line.qty) })),
    });
    if (saved) { setSelectedId(saved.id); setFilter("All Purchases"); setPeriod("today"); setQuery(""); setPage(1); setEditorOpen(false); setKeyboardOpen(false); setDraft(newDraft()); }
  };
  const changeCheque = async (id: string, action: "clear" | "return", reason?: string) => {
    if (await post(`/cheques/${id}/${action}`, action === "return" ? { reason } : {})) setChequeAction(undefined);
  };
  return <div className="pur-page">
    <div className="pur-heading"><div><div className="pur-title"><LocalShippingOutlined /><div><h1>{t("Purchases Management")}</h1><p>{t("Create, manage and track purchase orders from suppliers.")}</p></div></div></div><div className="pur-heading-actions"><button onClick={() => setChequeView(true)}><PaymentsOutlined /> {t("Pending Cheques")} ({cheques.filter(cheque => cheque.status === "PENDING").length})</button><button onClick={() => setPaymentView(true)}><PaymentsOutlined /> {t("Supplier Payments")}</button><button className="pur-primary" disabled={busy || retry} onClick={() => {setPostingError("");setEditorOpen(true);}}><Add /> {t("New Purchase (F2)")}</button></div></div>
    {loadError && <p className="pur-receipt-error" role="alert">{loadError}</p>}
    <div className="pur-kpis">
      <div className="pur-kpi pur-green"><ShoppingCartCheckoutOutlined /><div><small>{t("Total Purchases")}</small><strong>{formatMoney(amount)}</strong><span>{t("Posted supplier invoices")}</span></div></div>
      <div className="pur-kpi pur-blue"><DescriptionOutlined /><div><small>{t("Total Purchase Orders")}</small><strong>{orders.length}</strong><span>{t("Posted orders")}</span></div></div>
      <div className="pur-kpi pur-purple"><LocalShippingOutlined /><div><small>{t("Total Items Ordered")}</small><strong>{itemCount.toLocaleString()}</strong><span>{t("Units across orders")}</span></div></div>
      <div className="pur-kpi pur-amber"><PaymentsOutlined /><div><small>{t("Outstanding Supplier Balance")}</small><strong>{formatMoney(pending)}</strong><span>{t("Includes uncleared cheques")}</span></div></div>
    </div>
    <div className="pur-content">
      <section className="pur-list-panel">
        <div className="pur-filters">{(["All Purchases", "Pending", "Partially Received", "Completed", "Cancelled"] as const).map(item => <button key={item} className={filter === item ? "selected" : ""} onClick={() => { setFilter(item); setPage(1); }}>{t(item)}</button>)}</div>
        <div className="pur-search-row"><label className="pur-search"><Search /><input value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder={t("Search by PO no., supplier, or product...")} /></label><div className="pur-sales-date-picker" ref={datePickerRef}><style>{".pur-sales-date-picker{position:relative;flex:0 0 auto}\n.pur-sales-date-trigger{height:var(--sales-control,36px);min-height:var(--sales-control,36px);display:flex;align-items:center;gap:7px;border:1px solid #cbd7e6;border-radius:12px;background:linear-gradient(#fff,#f5f8fc);color:#142b42;padding:5px 10px;font:inherit;font-size:var(--sales-text,12px);font-weight:750;cursor:pointer;box-shadow:0 3px 9px #1e293b0d;white-space:nowrap}\n.pur-sales-date-trigger svg{font-size:19px}\n.pur-sales-date-trigger svg:last-child{font-size:17px;transition:transform .18s}\n.pur-sales-date-trigger[aria-expanded=\"true\"] svg:last-child{transform:rotate(180deg)}\n.pur-sales-date-trigger:hover{background:#edf8f1;border-color:#9dd9b3}\n.pur-sales-date-trigger:focus-visible,.pur-sales-date-menu button:focus-visible,.pur-sales-date-menu input:focus-visible{outline:2px solid #72bd92;outline-offset:2px}\n.pur-sales-date-menu{position:absolute;right:0;top:calc(100% + 7px);z-index:100;width:min(330px,calc(100vw - 30px));padding:14px;background:white;border:1px solid #d5e0ea;border-radius:14px;box-shadow:0 12px 35px #152c4640;color:#1d2b3e}\n.pur-sales-date-menu-title{font-size:14px;font-weight:800;margin-bottom:10px}\n.pur-sales-date-presets{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}\n.pur-sales-date-presets button{min-height:34px;border-radius:9px;background:#f6f8fb;border:1px solid #d8e0e8;color:#23374b;font-size:11px;font-weight:700;cursor:pointer}\n.pur-sales-date-presets button.selected{background:#ddf8e6;border-color:#75c995;color:#08712b}\n.pur-sales-time-title{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:750;margin:14px 0 8px}\n.pur-sales-time-title svg{font-size:18px;color:#14803d}\n.pur-sales-time-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}\n.pur-sales-time-fields label{display:grid;gap:5px;font-size:11px;font-weight:700;color:#44556a}\n.pur-sales-time-fields input{min-width:0;width:100%;border:1px solid #d3deeb;border-radius:8px;padding:8px 6px;background:white;color:#1d2b3e;font:inherit;font-size:12px}\n.pur-sales-date-hint{font-size:10px;line-height:1.45;color:#637487;margin:11px 0}\n.pur-sales-date-menu-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}\n.pur-sales-date-menu-actions button{border:1px solid #cbd7e6;border-radius:9px;background:#f5f8fc;padding:8px 13px;font-size:12px;font-weight:750;cursor:pointer}\n.pur-sales-date-menu-actions button:last-child{background:#e1f8e9;border-color:#8bd3a5;color:#08732b}\n.pur-sales-date-presets{grid-template-columns:repeat(2,minmax(0,1fr))}\n.pur-sales-date-presets button{min-width:0}\n.pur-sales-date-menu{max-height:min(480px,75dvh);overflow-y:auto}\n.pur-sales-time-fields input[type=\"date\"],.pur-sales-time-fields input[type=\"time\"]{color-scheme:light}\n.pur-sales-date-error{margin:8px 0;color:#b42318;font-size:11px;font-weight:700}.pur-sales-date-menu-actions button:disabled{opacity:.45;cursor:not-allowed}\n.pur-sales-date-menu{box-sizing:border-box;scrollbar-width:none}.pur-sales-date-menu *{box-sizing:border-box}.pur-sales-date-menu::-webkit-scrollbar{display:none}"}</style><button type="button" className="pur-sales-date-trigger" aria-expanded={dateMenuOpen} aria-haspopup="dialog" onClick={()=>dateMenuOpen?closeDatePicker():openDatePicker()}><CalendarMonthOutlined/><span>{t(purchaseDateOptions.find(o=>o[0]===period)?.[1]??"All Dates")}</span><KeyboardArrowDownOutlined/></button>{dateMenuOpen&&<div className="pur-sales-date-menu" role="dialog" aria-label={t("Filter purchases by date")}><div className="pur-sales-date-menu-title">{t("Date Filter")}</div><div className="pur-sales-date-presets">{purchaseDateOptions.map(([value,label])=><button type="button" key={value} className={draftPeriod===value?"selected":""} onClick={()=>{setDraftPeriod(value);if(value==="custom"){setDraftRange(purchaseDateRange(draftPeriod,draftRange));}else{setPeriod(value);setPage(1);closeDatePicker()}}}>{t(label)}</button>)}</div>{<><div className="pur-sales-time-title"><CalendarMonthOutlined/> {language==="SI"?"දිනයක් හෝ කාල සීමාවක්":"Specific date or date range"}</div><div className="pur-sales-time-fields"><label>{t("Start Date")}<input type="date" value={purchaseDateRange(draftPeriod,draftRange).start} onChange={e=>{setDraftRange({...purchaseDateRange(draftPeriod,draftRange),start:e.target.value});setDraftPeriod("custom")}}/></label><label>{t("End Date")}<input type="date" min={purchaseDateRange(draftPeriod,draftRange).start||undefined} value={purchaseDateRange(draftPeriod,draftRange).end} onChange={e=>{setDraftRange({...purchaseDateRange(draftPeriod,draftRange),end:e.target.value});setDraftPeriod("custom")}}/></label></div>{invalidDraft&&<p className="pur-sales-date-error" role="alert">{language==="SI"?"වලංගු දින පරාසයක් තෝරන්න.":"Select a valid date range."}</p>}</>}<div className="pur-sales-date-menu-actions"><button type="button" onClick={()=>{setDraftPeriod("today");setDraftRange(purchaseDateRange("today",customRange));setPeriod("today");setPage(1);closeDatePicker()}}>{t("Reset")}</button><button type="button" disabled={invalidDraft} onClick={()=>{setCustomRange(draftRange);setPeriod(draftPeriod);setPage(1);closeDatePicker()}}>{t("Apply")}</button></div></div>}</div></div>
        <div className="pur-table-wrap"><table><thead><tr><th>{t("PO No.")}</th><th>{t("Date")}</th><th>{t("Supplier")}</th><th>{t("Items")}</th><th>{t("Total Amount")}</th><th>{t("Payment")}</th><th>{t("Status")}</th><th>{t("Action")}</th></tr></thead><tbody>{visible.map(p => <tr key={p.id} className={selected?.id === p.id ? "pur-selected-row" : ""}><td><button className="pur-link" onClick={() => setSelectedId(p.source.id)}>{p.id}</button></td><td>{dateLabel(p.date)}</td><td>{p.supplier}</td><td>{p.lines.reduce((n, l) => n + l.qty, 0)}</td><td className="pur-amount">{formatMoney(total(p))}</td><td><span className={"pur-pill " + paymentStatus(p).toLowerCase()}>{payText(paymentStatus(p))}</span></td><td><span className={"pur-pill " + p.status.toLowerCase().replaceAll(" ", "-")}>{t(p.status)}</span></td><td><button className="pur-icon-button" title={t("View purchase")} aria-label={(language==="SI"?"බලන්න: ":"View ") + p.id} onClick={() => setSelectedId(p.source.id)}><VisibilityOutlined /></button></td></tr>)}</tbody></table>{!visible.length && <div className="pur-empty">{loading ? t("Loading purchase orders…") : t("No purchase orders match your filters.")}</div>}</div>
        <div className="pur-pagination"><span>{language==="SI"?"පෙන්වන ඇණවුම්":"Showing"} {filtered.length ? (Math.min(page, pages) - 1) * pageSize + 1 : 0}–{Math.min(Math.min(page, pages) * pageSize, filtered.length)} {language==="SI"?" / ":"of"} {filtered.length} {language==="SI"?"":"purchase orders"}</span><div className="pur-page-controls"><button aria-label={t("Previous page")} disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ArrowBackIosNew fontSize="small" /></button><span>{Math.min(page, pages)} / {pages}</span><button aria-label={t("Next page")} disabled={page >= pages} onClick={() => setPage(p => p + 1)}><ArrowForwardIos fontSize="small" /></button></div><label>{t("Rows")} <PosDropdown value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}><option value={5}>5</option><option value={7}>7</option><option value={10}>10</option><option value={20}>20</option></PosDropdown></label></div>
      </section>
      <aside className="pur-detail-panel">{selected ? <><div className="pur-detail-heading"><h2><DescriptionOutlined /> {t("Purchase Order Details")}</h2><span className={"pur-pill " + selected.status.toLowerCase().replaceAll(" ", "-")}>{t(selected.status)}</span></div><dl className="pur-details"><dt>{t("PO No.")}</dt><dd>{selected.id}</dd><dt>{t("Supplier")}</dt><dd>{selected.supplier}</dd><dt>{t("Date")}</dt><dd>{dateLabel(selected.date)}</dd><dt>{t("Expected Date")}</dt><dd>{dateLabel(selected.expected)}</dd><dt>{t("Payment Status")}</dt><dd><span className={"pur-pill " + paymentStatus(selected).toLowerCase()}>{payText(paymentStatus(selected))}</span></dd><dt>{t("Order Status")}</dt><dd><span className={"pur-pill " + selected.status.toLowerCase().replaceAll(" ", "-")}>{t(selected.status)}</span></dd></dl><h3>{t("Items")} ({selected.lines.length})</h3><div className="pur-detail-table"><table><thead><tr><th>{t("Product")}</th><th>{t("Qty")}</th><th>{t("Unit Price")}</th><th>{t("Total")}</th></tr></thead><tbody>{selected.lines.map((line, i) => <tr key={line.productId + i}><td>{line.name}</td><td>{line.qty}</td><td>{formatMoney(line.unitPrice)}</td><td>{formatMoney(line.qty * line.unitPrice)}</td></tr>)}</tbody></table></div><div className="pur-totals"><div><span>{t("Subtotal")}</span><strong>{formatMoney(subtotal(selected))}</strong></div><div><span>{t("Discount")}</span><strong>− {formatMoney(selected.invoices.reduce((sum, invoice) => sum + Number(invoice.discount), 0))}</strong></div><div><span>{t("Tax")}</span><strong>{formatMoney(selected.invoices.reduce((sum, invoice) => sum + Number(invoice.tax), 0))}</strong></div><div className="pur-grand"><span>{t("Total Amount")}</span><strong>{formatMoney(total(selected))}</strong></div></div><div className="pur-detail-actions"><PurchaseOrderActions key={selected.source.id} order={{...selected, warehouse:productData.catalog.warehouses.find(row=>row.id===selected.source.warehouseId)?.name ?? "—", billedTotal:selected.invoices.length ? total(selected) : undefined, outstanding:outstanding(selected)}} language={language} businessName={businessName} t={t} money={formatMoney} dateLabel={dateLabel} onError={onNotice} /><button onClick={openReceiving} disabled={selected.status === "Cancelled" || selected.status === "Completed" || busy || retry}><LocalShippingOutlined /> {t("Receive Items")}</button><button disabled={!unbilled(selected) || busy || retry} onClick={()=>openDocument("invoice",selected)}>{t("Supplier Invoice")}</button><button disabled={!selected.invoices.some(invoice=>invoiceAmounts(invoice).payable>0) || busy || retry} onClick={()=>openDocument("payment",selected)}>{t("Supplier Payment")}</button><button disabled={!hasReturnableItems(selected) || busy || retry} onClick={()=>openDocument("return",selected)}>{t("Return to Supplier")}</button></div></> : <p>{t("No order selected.")}</p>}</aside>
    </div>
    {editorOpen && <div className="pur-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !busy && !retry) setEditorOpen(false); }}><div className="pur-modal" data-pos-hardware-scan="purchase" data-pos-shortcut-protected="true" role="dialog" aria-modal="true" aria-label={t("New Purchase Order")}><header><div><small>{t("Purchase Orders")}</small><h2>{t("Create New Purchase")}</h2></div><button aria-label={t("Close")} disabled={busy || retry} onClick={() => setEditorOpen(false)}><Close /></button></header><div className="pur-modal-body" inert={busy || retry}><div className="pur-form-grid"><label>{t("Supplier *")}<PosDropdown value={draft.supplier} onChange={e => setDraft(d => ({ ...d, supplier: e.target.value }))}><option value="">{t("Select a supplier")}</option>{suppliers.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name} · {s.code}</option>)}</PosDropdown></label><label>{t("Expected Date *")}<input type="date" value={draft.expected} onChange={e => setDraft(d => ({ ...d, expected: e.target.value }))} /></label>{productData.catalog.warehouses.length>1 && <label>{t("Warehouse")}<PosDropdown value={draft.warehouse || productData.catalog.warehouseId} onChange={e=>setDraft(d=>({...d, warehouse:e.target.value}))}>{productData.catalog.warehouses.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</PosDropdown></label>}</div><div className={`pur-entry-layout${keyboardOpen ? " pur-entry-layout-keyboard" : ""}`}><section className="pur-entry-main"><h3>{t("Purchase Items")}</h3><div className="pur-product-tools">
  <div className="pur-product-search">
    <Autocomplete
      options={visibleProducts}
      value={null}
      disabled={busy || retry}
      inputValue={productSearch}
      openOnFocus
      filterOptions={options=>options}
      getOptionLabel={item=>item.name}
      getOptionKey={item=>item.id}
      onInputChange={(_, value, reason)=>{if(reason==="input"||reason==="clear")setProductSearch(value);}}
      onChange={(_, item)=>{if(item)addLine(item);}}
      noOptionsText={t("No matching products found.")}
      size="small"
      sx={{ flex:1, minWidth:0 }}
      slotProps={{ popper: { sx: { zIndex: 1700 } } }}
      renderOption={(props, item)=>{const {key,...rest}=props;return <li key={key} {...rest}><div><strong>{item.name}</strong><div><small>{t(item.unit)} · {item.sku}</small></div></div></li>;}}
      renderInput={params=><TextField {...params} inputRef={searchRef} placeholder={t("Search products by name, SKU or barcode...")} />}
    />
    <button title={t("Sinhala / English touch keyboard")} aria-label={t("Open touch keyboard")} onClick={()=>{setKeyboardOpen(value=>!value);searchRef.current?.focus();}}><KeyboardOutlined/></button>
    <button title={t("Scan product barcode")} aria-label={t("Scan product barcode")} onClick={()=>setScannerOpen(true)}><QrCodeScannerOutlined/> {t("Scan")}</button>
  </div>
</div>
<div className="pur-draft-lines pur-request-list">{draft.lines.map(line => <div key={line.productId} className="pur-draft-line pur-request-line"><strong>{line.name}<small style={{display:"block",fontWeight:500,marginTop:4,color:"#536b60"}}>{t("Current Stock")}: {draftStock(line.productId)} {products.find(p=>p.id===line.productId)?.unit ? t(products.find(p=>p.id===line.productId)!.unit) : ""}</small></strong><label>{t("Requested Qty")}<input type="number" min="0.000001" step="any" value={line.qty} onChange={e => setDraft(d => ({ ...d, lines: d.lines.map(l => l.productId === line.productId ? { ...l, qty: Number(e.target.value) } : l) }))} /></label><button className="pur-remove-item" title={(language==="SI"?"ඉවත් කරන්න: ":"Remove ") + line.name} aria-label={(language==="SI"?"ඉවත් කරන්න: ":"Remove ") + line.name} onClick={() => setDraft(d => ({ ...d, lines: d.lines.filter(l => l.productId !== line.productId) }))}><Close /></button></div>)}{!draft.lines.length && <p className="pur-empty">{t("Add at least one product to this purchase order.")}</p>}</div>{otherWarehouse?.id===warehouseId && otherWarehouse.error && <p className="pur-receipt-error" role="alert">{otherWarehouse.error}</p>}<p className="pur-order-hint">{t("Only requested products and quantities are recorded. Prices and invoice details can be entered when the supplier bill arrives.")}</p></section>{keyboardOpen && <aside className="pur-entry-keyboard-side" aria-label={t("Product search keyboard")}><div className="pur-keyboard"><SinhalaTouchKeyboard value={productSearch} onChange={setProductSearch} onClose={() => setKeyboardOpen(false)} inputRef={searchRef}/></div></aside>}</div></div>{postingError && <p className="pur-receipt-error" role="alert">{postingError}</p>}<footer><button disabled={busy || retry} onClick={() => setEditorOpen(false)}>{t("Cancel")}</button><button className="pur-primary" disabled={busy || (!retry && (!draft.lines.length || !draft.supplier))} onClick={()=>void create()}><CheckCircleOutlined /> {t(retry?"Retry Posting":"Create Purchase Order")}</button></footer></div></div>}
    {receiving && selected && <div className="pur-overlay">
      <div className="pur-modal pur-receipt-modal" role="dialog" aria-modal="true" aria-label={t("Receive Items & Supplier Bill")}>
        <header><div><small>{selected.id} · {selected.supplier}</small><h2>{t("Receive Items & Supplier Bill")}</h2></div><button disabled={busy || retry || savingReceipt} aria-label={t("Close receiving")} onClick={()=>setReceiving(false)}><Close/></button></header>
        <div className="pur-modal-body">
          <div className="pur-receipt-layout">
            <section className="pur-receipt-items-panel">
              <div className="pur-receipt-table-wrap" inert={busy || retry || savingReceipt || Boolean(receiptProgress)}><table className="pur-receipt-table">
                <thead><tr>{["Received","Return","Product","Ordered","Received / Return Qty","Buying Price (Rs.)","Selling Price (Rs.)","Line Total"].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
                <tbody>{receiptLines.map((line, index) => {
                  const update = (patch: Partial<PurchaseLine>) => setReceiptLines(old => old.map((row, i) => i === index ? {...row,...patch} : row));
                  const rejected = (line.rejectedQty ?? 0) > 0;
                  const received = (line.receivedQty ?? 0) > 0 && !rejected;
                  return <tr key={line.productId}>
                    <td><input aria-label={`${t("Received")} · ${line.name}`} type="checkbox" checked={received} onChange={e=>update({receivedQty:e.target.checked?line.qty:0,rejectedQty:0})}/></td>
                    <td><input className="pur-return-checkbox" aria-label={`${t("Return")} · ${line.name}`} type="checkbox" checked={rejected} onChange={e=>update({receivedQty:e.target.checked?line.qty:0,rejectedQty:e.target.checked?line.qty:0})}/></td>
                    <td><strong>{line.name}</strong></td><td>{line.qty}</td>
                    <td><ReceiptNumberInput label={`${t("Received / Return Qty")} · ${line.name}`} max={line.qty} step="any" value={line.receivedQty ?? 0} onChange={qty=>update({receivedQty:qty,rejectedQty:rejected?qty:0})}/></td>
                    <td><ReceiptNumberInput label={`${t("Buying Price (Rs.)")} · ${line.name}`} step="0.01" value={line.unitPrice} onChange={unitPrice=>update({unitPrice})}/></td>
                    <td><ReceiptNumberInput label={`${t("Selling Price (Rs.)")} · ${line.name}`} step="0.01" value={line.sellingPrice ?? 0} onChange={sellingPrice=>update({sellingPrice})}/></td>
                    <td>{formatMoney(received ? (line.receivedQty ?? 0) * line.unitPrice : 0)}</td>
                  </tr>;
                })}</tbody>
              </table></div>
              <div className="pur-receipt-invoice" inert={busy || retry || savingReceipt || Boolean(receiptProgress?.invoiceId)}>
                <label>{t("Supplier Invoice No.")}<input value={receiptBill.number} maxLength={100} onChange={e=>setReceiptBill(old=>({...old,number:e.target.value}))} placeholder={t("Invoice reference (optional)")}/></label>
                {receiptBill.number.trim() && <label>{t("Due Date")}<input type="date" value={receiptBill.dueDate} onChange={e=>setReceiptBill(old=>({...old,dueDate:e.target.value}))}/></label>}
              </div>
            </section>
            <div className="pur-receipt-side-wrap"><aside className="pur-receipt-side">
              <section className="pur-receipt-summary-panel">
                <h3>{t("Invoice Summary")}</h3>
                <div className="pur-receipt-payment-grid" inert={busy || retry || savingReceipt || Boolean(receiptProgress?.invoiceId)}>
                  <label>{t("Discount (Rs.)")}<input type="number" min="0" step="0.01" value={receiptBill.discount} onChange={e=>setReceiptBill(old=>({...old,discount:Number(e.target.value)}))}/></label>
                  <label>{t("Tax (Rs.)")}<input type="number" min="0" step="0.01" value={receiptBill.tax} onChange={e=>setReceiptBill(old=>({...old,tax:Number(e.target.value)}))}/></label>
                </div>
                <dl className="pur-receipt-summary">
                  <dt>{t("Subtotal")}</dt><dd>{formatMoney(receiptCost)}</dd>
                  <dt>{t("Total Bill")}</dt><dd>{formatMoney(receiptTotal)}</dd>
                  <dt>{t("Previously Paid")}</dt><dd>{formatMoney(selected.invoices.reduce((sum, invoice)=>sum+invoiceAmounts(invoice).paid,0))}</dd>
                  <dt>{t("Payment Now (Cleared)")}</dt><dd>{formatMoney(paidNow)}</dd>
                  <dt>{t("Pending Cheques")}</dt><dd>{formatMoney(chequeNow)}</dd>
                  <dt><strong>{t("Remaining Balance")}</strong></dt><dd><strong>{formatMoney(Math.max(0, receiptTotal-paidNow))}</strong></dd>
                </dl>
              </section>
              <section className="pur-receipt-payment-panel" inert={busy || retry || savingReceipt}>
                <h3>{t("Supplier Payment")}</h3>
                <label>{t("Payment Method")}<PosDropdown value={receiptPaymentMethod} onChange={e=>setReceiptPaymentMethod(e.target.value)}>
                  <option value="CASH">{t("Cash")}</option><option value="CHEQUE">{t("Cheque")}</option><option value="BANK_TRANSFER">{t("Bank Transfer")}</option><option value="HYBRID">{t("Hybrid")}</option>
                </PosDropdown></label>
                {receiptMethods.map(method=><div className="pur-receipt-payment-grid" key={method.id}>
                  <label>{t(method.label)} {t("Amount (Rs.)")}<input type="number" min="0" step="0.01" value={method.amount} onChange={e=>{const amount=Number(e.target.value);setReceiptTenders(old=>({...old,[method.id]:{amount,accountId:old[method.id]?.accountId ?? ""}}));}}/></label>
                  {method.amount > 0 && <label>{t("Payment Account")}<PosDropdown value={method.accountId} onChange={e=>{const accountId=e.target.value;setReceiptTenders(old=>({...old,[method.id]:{amount:method.amount,accountId}}));}}>
                    <option value="">—</option>{method.choices.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
                  </PosDropdown></label>}
                </div>)}
                {chequeNow > 0 && <div className="pur-receipt-payment-grid">
                  <label>{t("Cheque Number")}<input maxLength={100} value={receiptCheque.number} onChange={e=>setReceiptCheque(old=>({...old,number:e.target.value}))}/></label>
                  <label>{t("Cheque Date")}<input type="date" value={receiptCheque.date} onChange={e=>setReceiptCheque(old=>({...old,date:e.target.value}))}/></label>
                </div>}
              </section>
            </aside></div>
          </div>
          {receiptProgress && <p role="status">{t(receiptProgress.invoiceId ? "Receipt and supplier invoice posted." : "Receipt posted.")}</p>}
          {(receiptError || postingError || accountsError) && <p className="pur-receipt-error" role="alert">{receiptError || postingError || accountsError}</p>}
        </div>
        <footer><button disabled={busy || retry || savingReceipt} onClick={()=>setReceiving(false)}>{t("Cancel")}</button><button className="pur-primary" disabled={busy || savingReceipt} onClick={()=>void saveReceipt()}><CheckCircleOutlined/>{t(retry?"Retry Posting":"Save Receipt & Payment")}</button></footer>
      </div>
    </div>}
    <Dialog open={scannerOpen} onClose={() => setScannerOpen(false)} fullWidth maxWidth="sm"><DialogTitle>{t("Scan Product Barcode")} <IconButton onClick={() => setScannerOpen(false)} sx={{float:"right"}} aria-label={t("Close scanner")}><Close /></IconButton></DialogTitle><DialogContent><BarcodeScanner language={language} onScan={scanProduct} label={t("Scan or enter product barcode")} submitLabel={t("Add Product")} /></DialogContent></Dialog>
    {chequeView && <div className="pur-overlay"><div className="pur-modal pur-cheque-modal" role="dialog" aria-modal="true" aria-label={t("Pending supplier cheques")}>
      <header><h2>{t("Cheque Clearance & Returns")}</h2><button aria-label={t("Close")} disabled={busy || retry} onClick={()=>setChequeView(false)}><Close/></button></header>
      <div className="pur-modal-body">
        <div className="pur-cheque-table-wrap"><table className="pur-cheque-table">
          <thead><tr>{["Supplier Invoice No.","Supplier","Cheque Date","Amount","Status","Actions"].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
          <tbody>{cheques.map(cheque => <tr key={cheque.id}>
            <td>{cheque.invoice.invoiceNumber}</td><td>{cheque.supplier}</td><td>{dateLabel(cheque.chequeDate.slice(0,10))}</td><td>{formatMoney(cheque.amount)}</td>
            <td>{chequeText(cheque.status === "CLEARED" ? "Cleared" : cheque.status === "RETURNED" ? "Returned" : "Pending")}</td>
            <td><div className="pur-cheque-actions">{cheque.status === "PENDING" && <button disabled={busy || (retry && (chequeAction?.id !== cheque.id || chequeAction.kind !== "clear"))} onClick={()=>{setChequeAction({id:cheque.id,kind:"clear"});void changeCheque(cheque.id,"clear");}}>{t(retry && chequeAction?.id === cheque.id && chequeAction.kind === "clear" ? "Retry Posting" : "Mark Cleared")}</button>}
              {cheque.status !== "RETURNED" && <button disabled={busy || retry} onClick={()=>{setChequeAction({id:cheque.id,kind:"return"});setChequeReason("");setPostingError("");}}>{t("Mark Returned")}</button>}
            </div></td>
          </tr>)}{!cheques.length && <tr><td colSpan={6}>{t("No supplier cheques recorded yet.")}</td></tr>}</tbody>
        </table></div>
        {chequeAction?.kind === "return" && <div className="pur-form-grid"><label>{t("Return Reason")}<input disabled={busy || retry} value={chequeReason} maxLength={300} onChange={e=>setChequeReason(e.target.value)}/></label><button disabled={busy || !chequeReason.trim()} onClick={()=>void changeCheque(chequeAction.id,"return",chequeReason.trim())}>{t(retry?"Retry Posting":"Confirm Cheque Return")}</button></div>}
        {postingError && <p className="pur-receipt-error" role="alert">{postingError}</p>}
      </div>
      <footer><button disabled={busy || retry} onClick={()=>setChequeView(false)}>{t("Close")}</button></footer>
    </div></div>}
    {paymentView && !activeDocument && <div className="pur-overlay"><div className="pur-modal pur-payment-modal" role="dialog" aria-modal="true" aria-label={t("Supplier Payments")}>
      <header><h2>{t("Supplier Payments")}</h2><button aria-label={t("Close")} onClick={()=>setPaymentView(false)}><Close/></button></header>
      <div className="pur-modal-body">
        {accountsError && <p className="pur-receipt-error" role="alert">{accountsError}</p>}
        {invoices.filter(invoice => invoiceAmounts(invoice).outstanding > 0).map(invoice => {
          const order = orders.find(row => row.invoices.some(item => item.id === invoice.id));
          if (!order) return null;
          return <div className="pur-payment-row" key={invoice.id}><span>{invoice.invoiceNumber} · {order.supplier}</span>
            <strong>{formatMoney(invoiceAmounts(invoice).outstanding)}</strong>
            <button disabled={invoiceAmounts(invoice).payable <= 0} onClick={()=>openDocument("payment",order,invoice)}>{t("Record Payment")}</button></div>;
        })}
        {!invoices.some(invoice => invoiceAmounts(invoice).outstanding > 0) && <p>{t("No outstanding supplier invoices.")}</p>}
      </div>
      <footer><button onClick={()=>setPaymentView(false)}>{t("Close")}</button></footer>
    </div></div>}
    {activeDocument && <PurchaseDocuments document={activeDocument} accounts={accounts} t={t} money={formatMoney} busy={busy} retry={retry}
      error={postingError || (activeDocument.kind === "payment" ? accountsError : "")} onPost={async (path, body) => Boolean(await post(path, body))}
      onClose={()=>setDocument(undefined)}/>}
  </div>;
}
