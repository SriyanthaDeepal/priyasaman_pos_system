function demoPurchaseDate(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
const purchaseDateOptions = [["today","Today"],["week","This Week"],["month","This Month"],["custom","Custom Range"]] as const;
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
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useMemo, useRef, useState } from "react";
import { Add, ArrowBackIosNew, ArrowForwardIos, CalendarMonthOutlined, KeyboardArrowDownOutlined, CheckCircleOutlined, Close, DescriptionOutlined, LocalShippingOutlined, PaymentsOutlined, PictureAsPdfOutlined, PrintOutlined, Search, ShoppingCartCheckoutOutlined, VisibilityOutlined, KeyboardOutlined, QrCodeScannerOutlined } from "@mui/icons-material";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import BarcodeScanner from "../../components/common/BarcodeScanner/BarcodeScanner";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import type { InventoryProduct } from "../inventory/InventoryPage";
import "./PurchasesPage.css";

type Status = "Pending" | "Partially Received" | "Completed" | "Cancelled";
type Payment = "Pending" | "Partial" | "Paid";
type PurchaseLine = { productId: string; name: string; qty: number; unitPrice: number; receivedQty?: number; sellingPrice?: number; returnQty?: number };
type Purchase = { id: string; supplier: string; date: string; expected: string; status: Status; payment: Payment; lines: PurchaseLine[]; discount: number; tax: number; paidAmount?: number; invoiceNumber?: string; payments?: {method:string;amount:number;chequeDate?:string;status?:"Pending"|"Cleared"|"Returned"}[] };
type Props = { language?:"EN"|"SI"; openNewOnMount?: boolean; products: InventoryProduct[]; onNotice: (message: string) => void };
const subtotal = (p: Purchase) => p.lines.reduce((sum, line) => sum + line.qty * line.unitPrice, 0);
const total = (p: Purchase) => Math.max(0, subtotal(p) - p.discount + p.tax);
const sample: Purchase[] = [
  { id: "PO-000128", supplier: "Lanka Traders", date: demoPurchaseDate(0), expected: demoPurchaseDate(5), status: "Completed", payment: "Paid", discount: 22800, tax: 0, lines: [{ productId: "PRD-00127", name: "Basmati Rice 5 kg", qty: 50, unitPrice: 4500 }, { productId: "PRD-00456", name: "Sunflower Oil 1 L", qty: 20, unitPrice: 1300 }, { productId: "PRD-00741", name: "Tea 200 g", qty: 30, unitPrice: 580 }] },
  { id: "PO-000127", supplier: "Ceylon Groceries", date: demoPurchaseDate(0), expected: demoPurchaseDate(5), status: "Pending", payment: "Pending", discount: 0, tax: 0, lines: [{ productId: "PRD-00567", name: "Milk Powder 400 g", qty: 100, unitPrice: 2100 }, { productId: "PRD-00903", name: "Dhal 1 kg", qty: 100, unitPrice: 310 }] },
  { id: "PO-000126", supplier: "Island Distributors", date: demoPurchaseDate(0), expected: demoPurchaseDate(5), status: "Partially Received", payment: "Partial", discount: 0, tax: 0, lines: [{ productId: "PRD-00917", name: "Laundry Detergent 1 kg", qty: 80, unitPrice: 620 }, { productId: "PRD-00919", name: "Floor Cleaner 1 L", qty: 50, unitPrice: 540 }] },
  { id: "PO-000125", supplier: "Green Mart Suppliers", date: demoPurchaseDate(-1), expected: demoPurchaseDate(4), status: "Completed", payment: "Paid", discount: 0, tax: 0, lines: [{ productId: "PRD-00901", name: "Red Rice 5 kg", qty: 60, unitPrice: 1200 }, { productId: "PRD-00902", name: "Wheat Flour 1 kg", qty: 80, unitPrice: 185 }] },
  { id: "PO-000124", supplier: "Lanka Traders", date: demoPurchaseDate(-3), expected: demoPurchaseDate(2), status: "Completed", payment: "Paid", discount: 0, tax: 0, lines: [{ productId: "PRD-00904", name: "Coconut Oil 1 L", qty: 60, unitPrice: 780 }] },
  { id: "PO-000123", supplier: "Ceylon Groceries", date: demoPurchaseDate(-7), expected: demoPurchaseDate(-2), status: "Pending", payment: "Pending", discount: 0, tax: 0, lines: [{ productId: "PRD-00910", name: "Cream Crackers 200 g", qty: 100, unitPrice: 180 }] },
  { id: "PO-000122", supplier: "Agri Supplies (Pvt) Ltd", date: demoPurchaseDate(-14), expected: demoPurchaseDate(-9), status: "Completed", payment: "Paid", discount: 0, tax: 0, lines: [{ productId: "PRD-00905", name: "Salt 1 kg", qty: 100, unitPrice: 95 }] },
];
const clearedPaid = (p: Purchase) => p.payments?.length ? p.payments.reduce((n,x)=>n+(x.method!=="Cheque"||x.status==="Cleared"?x.amount:0),0) : (p.paidAmount??(p.payment==="Paid"?total(p):0));
const pendingCheques = (p: Purchase) => (p.payments??[]).filter(x=>x.method==="Cheque"&&(!x.status||x.status==="Pending")).reduce((n,x)=>n+x.amount,0);
const outstanding = (p: Purchase) => Math.max(0,total(p)-clearedPaid(p));
const paymentStatus = (p: Purchase): Payment => outstanding(p)<0.005?"Paid":clearedPaid(p)>0?"Partial":"Pending";
const newDraft = () => ({ supplier: "", expected: "", lines: [] as PurchaseLine[], discount: 0, tax: 0 });
const purchaseLabels: Record<string,string> = {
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
  "PDF export will be connected when the purchase document workflow is implemented.": "මිලදී ගැනීම් ලේඛන පහසුකම සකස් කළ පසු PDF ලබා ගැනීමට හැකි වේ.",
  "Cheque marked cleared for this demo session.": "මෙම ආදර්ශ සැසියේ චෙක්පත මුදල් වූ බව සටහන් කරන ලදී.",
  "Cheque marked returned. The balance remains outstanding.": "චෙක්පත අගරු වූ බව සටහන් කරන ලදී. එම මුදල තවම ගෙවීමට ඇත."
};
export default function PurchasesPage({ products, onNotice, openNewOnMount = false, language="EN" }: Props) {
 const t=(value:string)=>language==='SI'?(purchaseLabels[value]??value):value;
 const payText=(value:Payment)=>language==='SI'&&value==='Pending'?'ගෙවීමට ඇත':t(value);
 const chequeText=(value:string)=>language==='SI'&&value==='Pending'?'මුදල් වී නැත':t(value);
 const formatMoney=(n:number)=>(language==='SI'?'රු. ':'Rs. ')+n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
 const dateLabel=(date:string)=>{const d=new Date(date+'T12:00:00');return Number.isNaN(d.getTime())?date:d.toLocaleDateString(language==='SI'?'si-LK':'en-US',{month:'short',day:'2-digit',year:'numeric'});};
  const [orders, setOrders] = useState<Purchase[]>(sample);
  const [filter, setFilter] = useState<"All Purchases" | Status>("All Purchases");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("today");
  const [draftPeriod, setDraftPeriod] = useState("today");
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
  const [selectedId, setSelectedId] = useState("PO-000128");
  const selected = orders.find(p => p.id === selectedId) ?? orders[0];
  const [editorOpen, setEditorOpen] = useState(openNewOnMount);
  const [draft, setDraft] = useState(newDraft);
  const [addProduct, setAddProduct] = useState("");
  const [paymentView, setPaymentView] = useState(false);
  const [chequeView, setChequeView] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [receiptLines, setReceiptLines] = useState<PurchaseLine[]>([]);
  const [receiptMethod, setReceiptMethod] = useState("Cash");
  const [receiptAmounts, setReceiptAmounts] = useState({ cash: 0, cheque: 0, bank: 0 });
  const [chequeDate, setChequeDate] = useState("");
  const [receiptDiscount, setReceiptDiscount] = useState(0);
  const [receiptTax, setReceiptTax] = useState(0);
  const [receiptInvoice, setReceiptInvoice] = useState("");
  const [receiptError, setReceiptError] = useState("");
  const openReceiving = () => {
    if (!selected || selected.status === "Completed" || selected.status === "Cancelled") return;
    setReceiptLines(selected.lines.map(l => ({ ...l, receivedQty: l.receivedQty ?? 0, returnQty: 0, sellingPrice: l.sellingPrice ?? products.find(p => p.id === l.productId)?.sell ?? 0 })));
    setReceiptDiscount(selected.discount); setReceiptTax(selected.tax);
    setReceiptAmounts({cash:0,cheque:0,bank:0}); setReceiptMethod("Cash"); setChequeDate(""); setReceiptInvoice(selected.invoiceNumber ?? ""); setReceiptError(""); setReceiving(true);
  };
  const receiptSubtotal = receiptLines.reduce((n,l)=>n+l.qty*l.unitPrice,0);
  const receiptTotal = Math.max(0,receiptSubtotal-receiptDiscount+receiptTax);
  const receiptPaid = receiptAmounts.cash + receiptAmounts.cheque + receiptAmounts.bank;
  const receiptPreviouslyPaid = selected ? clearedPaid(selected) : 0;
  const receiptPendingCheques = selected ? pendingCheques(selected) : 0;
  const receiptBalance = Math.max(0,receiptTotal-receiptPreviouslyPaid-receiptAmounts.cash-receiptAmounts.bank);
  
  const saveReceipt = () => {
    if (!selected) return;
    if (receiptLines.some(l=>!Number.isFinite(l.unitPrice)||l.unitPrice<0||!Number.isFinite(l.sellingPrice)||(l.sellingPrice??0)<0||!Number.isInteger(l.receivedQty)||(l.receivedQty??0)<0||(l.receivedQty??0)>l.qty||!Number.isInteger(l.returnQty??0)||(l.returnQty??0)<0||(l.returnQty??0)>l.qty||(l.returnQty??0)>0&&(l.receivedQty??0)>0)) {setReceiptError(t("Enter valid prices and received quantities (not greater than ordered)."));return;}
    if (!receiptLines.some(l=>(l.receivedQty??0)>0||(l.returnQty??0)>0)) {setReceiptError(t("Tick at least one received or returned item and enter its quantity."));return;}
    if (![receiptDiscount,receiptTax].every(v=>Number.isFinite(v)&&v>=0)) {setReceiptError(t("Enter valid discount and tax amounts."));return;}
    if ([receiptAmounts.cash,receiptAmounts.cheque,receiptAmounts.bank].some(v=>!Number.isFinite(v)||v<0) || receiptPaid+receiptPendingCheques>receiptTotal-receiptPreviouslyPaid+0.001) {setReceiptError(t("Payment amounts must be valid and cannot exceed the outstanding balance."));return;}
    if (receiptAmounts.cheque>0&&!chequeDate) {setReceiptError(t("Enter the cheque date."));return;}
    const allReceived=receiptLines.every(l=>(l.receivedQty??0)>=l.qty && (l.returnQty??0)===0);
    const nextPayments=[...(selected.payments??[]),...([["Cash",receiptAmounts.cash],["Cheque",receiptAmounts.cheque],["Bank Transfer",receiptAmounts.bank]] as const).filter(([,amount])=>amount>0).map(([method,amount])=>({method,amount,chequeDate:method==="Cheque"?chequeDate:undefined,status:method==="Cheque"?"Pending" as const:"Cleared" as const}))];
    setOrders(old=>old.map(o=>o.id===selected.id?{...o,lines:receiptLines,discount:receiptDiscount,tax:receiptTax,invoiceNumber:receiptInvoice,paidAmount:receiptPreviouslyPaid+receiptAmounts.cash+receiptAmounts.bank,payments:nextPayments,status:allReceived?"Completed":"Partially Received",payment:receiptBalance<0.005?"Paid":receiptPreviouslyPaid+receiptAmounts.cash+receiptAmounts.bank>0?"Partial":"Pending"}:o));
    setReceiving(false);onNotice(t("Receipt saved for this demo session. Inventory and supplier ledger are not yet connected."));
  };
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const addLine = (p: InventoryProduct) => { setDraft(d => ({ ...d, lines: d.lines.some(l => l.productId === p.id) ? d.lines : [...d.lines, { productId: p.id, name: p.name, qty: 1, unitPrice: 0 }] })); setAddProduct(""); setProductSearch(""); };
  const scanProduct = (barcode: string) => { const p = products.find(x => x.barcode?.trim() === barcode.trim() && x.active !== false); if (!p) throw new Error(t("No active product matches this barcode.")); addLine(p); setScannerOpen(false); };
  const filtered = useMemo(() => orders.filter(p => (filter === "All Purchases" || p.status === filter) && (period === "all" || (()=>{const range=purchaseDateRange(period,customRange);const date=p.date.slice(0,10);return date>=range.start&&date<=range.end;})()) && ((p.id + " " + p.supplier + " " + p.lines.map(l => l.name).join(" ")).toLowerCase().includes(query.toLowerCase())||(language==="SI"&&matchesSinglish(query,p.supplier+" "+p.lines.map(l=>l.name).join(" "))))).sort((a, b) => b.date.localeCompare(a.date)), [orders, filter, period, customRange, query, language]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize);
  const amount = orders.reduce((sum, p) => sum + (p.status === "Cancelled" ? 0 : total(p)), 0);
  const pending = orders.filter(p => p.status !== "Cancelled").reduce((sum, p) => sum + outstanding(p), 0);
  const itemCount = orders.filter(p => p.status !== "Cancelled").reduce((sum, p) => sum + p.lines.reduce((n, l) => n + l.qty, 0), 0);
  useEffect(() => { const handler = (e: KeyboardEvent) => {
    if(e.defaultPrevented || e.isComposing || scannerOpen || receiving || paymentView || chequeView || dateMenuOpen || document.querySelector('[role="listbox"]')) return;
    if(e.key==="F2"){e.preventDefault();if(editorOpen)searchRef.current?.focus();else setEditorOpen(true);}
    if(e.key==="Escape" && editorOpen){if(keyboardOpen)setKeyboardOpen(false);else setEditorOpen(false);}
  }; window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler);},[scannerOpen,receiving,paymentView,chequeView,dateMenuOpen,editorOpen,keyboardOpen]);
  const create = () => {
    if (!draft.supplier.trim() || !draft.expected || !draft.lines.length || draft.lines.some(l => !Number.isInteger(l.qty) || l.qty <= 0)) { onNotice(t("Enter a supplier, expected date, and valid product quantities.")); return; }
    const nextNumber = Math.max(128, ...orders.map(o => Number(o.id.replace("PO-", "")) || 0)) + 1;
    const id = "PO-" + String(nextNumber).padStart(6, "0");
    const order: Purchase = { id, supplier: draft.supplier.trim(), expected: draft.expected, date: demoPurchaseDate(0), status: "Pending", payment: "Pending", lines: draft.lines, discount: draft.discount, tax: draft.tax };
    setOrders(old => [order, ...old]); setSelectedId(id); setFilter("All Purchases"); setPeriod("today"); setQuery(""); setPage(1); setEditorOpen(false); setKeyboardOpen(false); setDraft(newDraft()); onNotice(language==="SI"?id+" ඇණවුම මෙම ආදර්ශ සැසියට එක් කරන ලදී. ස්ථිර දත්ත ගබඩාව තවම සම්බන්ධ කර නැත.":id+" added to this demo session. Backend persistence is not connected.");
  };
  const print = () => { window.print(); };
  const exportPdf = () => { onNotice(t("PDF export will be connected when the purchase document workflow is implemented.")); };
  const receive = openReceiving;
  return <div className="pur-page">
    <div className="pur-heading"><div><div className="pur-title"><LocalShippingOutlined /><div><h1>{t("Purchases Management")}</h1><p>{t("Create, manage and track purchase orders from suppliers.")}</p></div></div></div><div className="pur-heading-actions"><button onClick={() => setChequeView(true)}><PaymentsOutlined /> {t("Pending Cheques")} ({orders.reduce((n,p)=>n+(p.payments??[]).filter(x=>x.method==="Cheque"&&(!x.status||x.status==="Pending")).length,0)})</button><button onClick={() => setPaymentView(true)}><PaymentsOutlined /> {t("Supplier Payments")}</button><button className="pur-primary" onClick={() => setEditorOpen(true)}><Add /> {t("New Purchase (F2)")}</button></div></div>
    <div className="pur-kpis">
      <div className="pur-kpi pur-green"><ShoppingCartCheckoutOutlined /><div><small>{t("Total Purchases (Demo)")}</small><strong>{formatMoney(amount)}</strong><span>{t("Across sample orders")}</span></div></div>
      <div className="pur-kpi pur-blue"><DescriptionOutlined /><div><small>{t("Total Purchase Orders")}</small><strong>{orders.length}</strong><span>{t("Orders in this session")}</span></div></div>
      <div className="pur-kpi pur-purple"><LocalShippingOutlined /><div><small>{t("Total Items Ordered")}</small><strong>{itemCount.toLocaleString()}</strong><span>{t("Units across orders")}</span></div></div>
      <div className="pur-kpi pur-amber"><PaymentsOutlined /><div><small>{t("Unpaid Order Value")}</small><strong>{formatMoney(pending)}</strong><span>{t("Includes uncleared cheques")}</span></div></div>
    </div>
    <div className="pur-content">
      <section className="pur-list-panel">
        <div className="pur-filters">{(["All Purchases", "Pending", "Partially Received", "Completed", "Cancelled"] as const).map(item => <button key={item} className={filter === item ? "selected" : ""} onClick={() => { setFilter(item); setPage(1); }}>{t(item)}</button>)}</div>
        <div className="pur-search-row"><label className="pur-search"><Search /><input value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder={t("Search by PO no., supplier, or product...")} /></label><div className="pur-sales-date-picker" ref={datePickerRef}><style>{".pur-sales-date-picker{position:relative;flex:0 0 auto}\n.pur-sales-date-trigger{height:var(--sales-control,36px);min-height:var(--sales-control,36px);display:flex;align-items:center;gap:7px;border:1px solid #cbd7e6;border-radius:12px;background:linear-gradient(#fff,#f5f8fc);color:#142b42;padding:5px 10px;font:inherit;font-size:var(--sales-text,12px);font-weight:750;cursor:pointer;box-shadow:0 3px 9px #1e293b0d;white-space:nowrap}\n.pur-sales-date-trigger svg{font-size:19px}\n.pur-sales-date-trigger svg:last-child{font-size:17px;transition:transform .18s}\n.pur-sales-date-trigger[aria-expanded=\"true\"] svg:last-child{transform:rotate(180deg)}\n.pur-sales-date-trigger:hover{background:#edf8f1;border-color:#9dd9b3}\n.pur-sales-date-trigger:focus-visible,.pur-sales-date-menu button:focus-visible,.pur-sales-date-menu input:focus-visible{outline:2px solid #72bd92;outline-offset:2px}\n.pur-sales-date-menu{position:absolute;right:0;top:calc(100% + 7px);z-index:100;width:min(330px,calc(100vw - 30px));padding:14px;background:white;border:1px solid #d5e0ea;border-radius:14px;box-shadow:0 12px 35px #152c4640;color:#1d2b3e}\n.pur-sales-date-menu-title{font-size:14px;font-weight:800;margin-bottom:10px}\n.pur-sales-date-presets{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}\n.pur-sales-date-presets button{min-height:34px;border-radius:9px;background:#f6f8fb;border:1px solid #d8e0e8;color:#23374b;font-size:11px;font-weight:700;cursor:pointer}\n.pur-sales-date-presets button.selected{background:#ddf8e6;border-color:#75c995;color:#08712b}\n.pur-sales-time-title{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:750;margin:14px 0 8px}\n.pur-sales-time-title svg{font-size:18px;color:#14803d}\n.pur-sales-time-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}\n.pur-sales-time-fields label{display:grid;gap:5px;font-size:11px;font-weight:700;color:#44556a}\n.pur-sales-time-fields input{min-width:0;width:100%;border:1px solid #d3deeb;border-radius:8px;padding:8px 6px;background:white;color:#1d2b3e;font:inherit;font-size:12px}\n.pur-sales-date-hint{font-size:10px;line-height:1.45;color:#637487;margin:11px 0}\n.pur-sales-date-menu-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}\n.pur-sales-date-menu-actions button{border:1px solid #cbd7e6;border-radius:9px;background:#f5f8fc;padding:8px 13px;font-size:12px;font-weight:750;cursor:pointer}\n.pur-sales-date-menu-actions button:last-child{background:#e1f8e9;border-color:#8bd3a5;color:#08732b}\n.pur-sales-date-presets{grid-template-columns:repeat(2,minmax(0,1fr))}\n.pur-sales-date-presets button{min-width:0}\n.pur-sales-date-menu{max-height:min(480px,75dvh);overflow-y:auto}\n.pur-sales-time-fields input[type=\"date\"],.pur-sales-time-fields input[type=\"time\"]{color-scheme:light}\n.pur-sales-date-error{margin:8px 0;color:#b42318;font-size:11px;font-weight:700}.pur-sales-date-menu-actions button:disabled{opacity:.45;cursor:not-allowed}\n.pur-sales-date-menu{box-sizing:border-box;scrollbar-width:none}.pur-sales-date-menu *{box-sizing:border-box}.pur-sales-date-menu::-webkit-scrollbar{display:none}"}</style><button type="button" className="pur-sales-date-trigger" aria-expanded={dateMenuOpen} aria-haspopup="dialog" onClick={()=>dateMenuOpen?closeDatePicker():openDatePicker()}><CalendarMonthOutlined/><span>{t(purchaseDateOptions.find(o=>o[0]===period)?.[1]??"All Dates")}</span><KeyboardArrowDownOutlined/></button>{dateMenuOpen&&<div className="pur-sales-date-menu" role="dialog" aria-label={t("Filter purchases by date")}><div className="pur-sales-date-menu-title">{t("Date Filter")}</div><div className="pur-sales-date-presets">{purchaseDateOptions.map(([value,label])=><button type="button" key={value} className={draftPeriod===value?"selected":""} onClick={()=>{setDraftPeriod(value);if(value==="custom"){setDraftRange(purchaseDateRange(draftPeriod,draftRange));}else{setPeriod(value);setPage(1);closeDatePicker()}}}>{t(label)}</button>)}</div>{<><div className="pur-sales-time-title"><CalendarMonthOutlined/> {language==="SI"?"දිනයක් හෝ කාල සීමාවක්":"Specific date or date range"}</div><div className="pur-sales-time-fields"><label>{t("Start Date")}<input type="date" value={purchaseDateRange(draftPeriod,draftRange).start} onChange={e=>{setDraftRange({...purchaseDateRange(draftPeriod,draftRange),start:e.target.value});setDraftPeriod("custom")}}/></label><label>{t("End Date")}<input type="date" min={purchaseDateRange(draftPeriod,draftRange).start||undefined} value={purchaseDateRange(draftPeriod,draftRange).end} onChange={e=>{setDraftRange({...purchaseDateRange(draftPeriod,draftRange),end:e.target.value});setDraftPeriod("custom")}}/></label></div>{invalidDraft&&<p className="pur-sales-date-error" role="alert">{language==="SI"?"වලංගු දින පරාසයක් තෝරන්න.":"Select a valid date range."}</p>}</>}<div className="pur-sales-date-menu-actions"><button type="button" onClick={()=>{setDraftPeriod("today");setDraftRange(purchaseDateRange("today",customRange));setPeriod("today");setPage(1);closeDatePicker()}}>{t("Reset")}</button><button type="button" disabled={invalidDraft} onClick={()=>{setCustomRange(draftRange);setPeriod(draftPeriod);setPage(1);closeDatePicker()}}>{t("Apply")}</button></div></div>}</div></div>
        <div className="pur-table-wrap"><table><thead><tr><th>{t("PO No.")}</th><th>{t("Date")}</th><th>{t("Supplier")}</th><th>{t("Items")}</th><th>{t("Total Amount")}</th><th>{t("Payment")}</th><th>{t("Status")}</th><th>{t("Action")}</th></tr></thead><tbody>{visible.map(p => <tr key={p.id} className={selected?.id === p.id ? "pur-selected-row" : ""}><td><button className="pur-link" onClick={() => setSelectedId(p.id)}>{p.id}</button></td><td>{dateLabel(p.date)}</td><td>{p.supplier}</td><td>{p.lines.reduce((n, l) => n + l.qty, 0)}</td><td className="pur-amount">{formatMoney(total(p))}</td><td><span className={"pur-pill " + paymentStatus(p).toLowerCase()}>{payText(paymentStatus(p))}</span></td><td><span className={"pur-pill " + p.status.toLowerCase().replaceAll(" ", "-")}>{t(p.status)}</span></td><td><button className="pur-icon-button" title={t("View purchase")} aria-label={(language==="SI"?"බලන්න: ":"View ") + p.id} onClick={() => setSelectedId(p.id)}><VisibilityOutlined /></button></td></tr>)}</tbody></table>{!visible.length && <div className="pur-empty">{t("No purchase orders match your filters.")}</div>}</div>
        <div className="pur-pagination"><span>{language==="SI"?"පෙන්වන ඇණවුම්":"Showing"} {filtered.length ? (Math.min(page, pages) - 1) * pageSize + 1 : 0}–{Math.min(Math.min(page, pages) * pageSize, filtered.length)} {language==="SI"?" / ":"of"} {filtered.length} {language==="SI"?"":"purchase orders"}</span><div className="pur-page-controls"><button aria-label={t("Previous page")} disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ArrowBackIosNew fontSize="small" /></button><span>{Math.min(page, pages)} / {pages}</span><button aria-label={t("Next page")} disabled={page >= pages} onClick={() => setPage(p => p + 1)}><ArrowForwardIos fontSize="small" /></button></div><label>{t("Rows")} <PosDropdown value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}><option value={5}>5</option><option value={7}>7</option><option value={10}>10</option><option value={20}>20</option></PosDropdown></label></div>
      </section>
      <aside className="pur-detail-panel">{selected ? <><div className="pur-detail-heading"><h2><DescriptionOutlined /> {t("Purchase Order Details")}</h2><span className={"pur-pill " + selected.status.toLowerCase().replaceAll(" ", "-")}>{t(selected.status)}</span></div><dl className="pur-details"><dt>{t("PO No.")}</dt><dd>{selected.id}</dd><dt>{t("Supplier")}</dt><dd>{selected.supplier}</dd><dt>{t("Date")}</dt><dd>{dateLabel(selected.date)}</dd><dt>{t("Expected Date")}</dt><dd>{dateLabel(selected.expected)}</dd><dt>{t("Payment Status")}</dt><dd><span className={"pur-pill " + paymentStatus(selected).toLowerCase()}>{payText(paymentStatus(selected))}</span></dd><dt>{t("Order Status")}</dt><dd><span className={"pur-pill " + selected.status.toLowerCase().replaceAll(" ", "-")}>{t(selected.status)}</span></dd></dl><h3>{t("Items")} ({selected.lines.length})</h3><div className="pur-detail-table"><table><thead><tr><th>{t("Product")}</th><th>{t("Qty")}</th><th>{t("Unit Price")}</th><th>{t("Total")}</th></tr></thead><tbody>{selected.lines.map((line, i) => <tr key={line.productId + i}><td>{line.name}</td><td>{line.qty}</td><td>{formatMoney(line.unitPrice)}</td><td>{formatMoney(line.qty * line.unitPrice)}</td></tr>)}</tbody></table></div><div className="pur-totals"><div><span>{t("Subtotal")}</span><strong>{formatMoney(subtotal(selected))}</strong></div><div><span>{t("Discount")}</span><strong>− {formatMoney(selected.discount)}</strong></div><div><span>{t("Tax")}</span><strong>{formatMoney(selected.tax)}</strong></div><div className="pur-grand"><span>{t("Total Amount")}</span><strong>{formatMoney(total(selected))}</strong></div></div><div className="pur-detail-actions"><button onClick={print}><PrintOutlined /> {t("Print")}</button><button onClick={exportPdf}><PictureAsPdfOutlined /> PDF</button><button onClick={receive} disabled={selected.status === "Cancelled" || selected.status === "Completed"}><LocalShippingOutlined /> {t("Receive Items")}</button></div></> : <p>{t("No order selected.")}</p>}</aside>
    </div>
    {editorOpen && <div className="pur-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setEditorOpen(false); }}><div className="pur-modal" role="dialog" aria-modal="true" aria-label={t("New Purchase Order")}><header><div><small>{t("Purchase Orders")}</small><h2>{t("Create New Purchase")}</h2></div><button aria-label={t("Close")} onClick={() => setEditorOpen(false)}><Close /></button></header><div className="pur-modal-body"><div className="pur-form-grid"><label>{t("Supplier *")}<input placeholder={t("Supplier name")} value={draft.supplier} onChange={e => setDraft(d => ({ ...d, supplier: e.target.value }))} /><SinglishSuggestions enabled={language==="SI"} value={draft.supplier} known={orders.map(o=>o.supplier)} onChange={v=>setDraft(d=>({...d,supplier:v}))}/></label><label>{t("Expected Date *")}<input type="date" value={draft.expected} onChange={e => setDraft(d => ({ ...d, expected: e.target.value }))} /></label></div><div className={`pur-entry-layout${keyboardOpen ? " pur-entry-layout-keyboard" : ""}`}><section className="pur-entry-main"><h3>{t("Purchase Items")}</h3><div className="pur-add-item"><PosDropdown aria-label={t("Choose product")} value={addProduct} onChange={e => setAddProduct(e.target.value)}><option value="">{t("Select a product")}</option>{products.filter(p => p.active !== false).map(p => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}</PosDropdown><button onClick={() => { const p = products.find(x => x.id === addProduct); if (p) addLine(p); }}><Add /> {t("Add")}</button></div><div className="pur-product-tools"><div className="pur-product-search"><input ref={searchRef} value={productSearch} onChange={e => setProductSearch(e.target.value)} placeholder={t("Search products by name, SKU or barcode...")} aria-label={t("Search products")}/><button title={t("Sinhala / English touch keyboard")} aria-label={t("Open touch keyboard")} onClick={() => setKeyboardOpen(v => !v)}><KeyboardOutlined /></button><button title={t("Scan product barcode")} aria-label={t("Scan product barcode")} onClick={() => setScannerOpen(true)}><QrCodeScannerOutlined /> {t("Scan")}</button></div>{productSearch.trim() && <div className="pur-product-matches">{products.filter(p => p.active !== false && ((p.name + " " + p.id + " " + p.barcode).toLowerCase().includes(productSearch.trim().toLowerCase())||(language==="SI"&&matchesSinglish(productSearch,p.name)))).slice(0,8).map(p => <button key={p.id} onClick={() => addLine(p)}>{p.name} <small>{p.id}</small><Add fontSize="small"/></button>)}{!products.some(p => p.active !== false && ((p.name + " " + p.id + " " + p.barcode).toLowerCase().includes(productSearch.trim().toLowerCase())||(language==="SI"&&matchesSinglish(productSearch,p.name)))) && <p>{t("No matching products found.")}</p>}</div>}</div><div className="pur-draft-lines pur-request-list">{draft.lines.map(line => <div key={line.productId} className="pur-draft-line pur-request-line"><strong>{line.name}<small style={{display:"block",fontWeight:500,marginTop:4,color:"#536b60"}}>{t("Current Stock")}: {products.find(p=>p.id===line.productId)?.stock ?? "—"} {products.find(p=>p.id===line.productId)?.unit ? t(products.find(p=>p.id===line.productId)!.unit) : ""}</small></strong><label>{t("Requested Qty")}<input type="number" min="1" step="1" value={line.qty} onChange={e => setDraft(d => ({ ...d, lines: d.lines.map(l => l.productId === line.productId ? { ...l, qty: Number(e.target.value) } : l) }))} /></label><button className="pur-remove-item" title={(language==="SI"?"ඉවත් කරන්න: ":"Remove ") + line.name} aria-label={(language==="SI"?"ඉවත් කරන්න: ":"Remove ") + line.name} onClick={() => setDraft(d => ({ ...d, lines: d.lines.filter(l => l.productId !== line.productId) }))}><Close /></button></div>)}{!draft.lines.length && <p className="pur-empty">{t("Add at least one product to this purchase order.")}</p>}</div><p className="pur-order-hint">{t("Only requested products and quantities are recorded. Prices and invoice details can be entered when the supplier bill arrives.")}</p></section>{keyboardOpen && <aside className="pur-entry-keyboard-side" aria-label={t("Product search keyboard")}><div className="pur-keyboard"><SinhalaTouchKeyboard value={productSearch} onChange={setProductSearch} onClose={() => setKeyboardOpen(false)} inputRef={searchRef}/></div></aside>}</div></div><footer><button onClick={() => setEditorOpen(false)}>{t("Cancel")}</button><button className="pur-primary" onClick={create}><CheckCircleOutlined /> {t("Create Purchase Order")}</button></footer></div></div>}
    {receiving && selected && <div className="pur-overlay"><div className="pur-modal pur-receipt-modal" role="dialog" aria-modal="true" aria-label={t("Receive purchase items")}><header><div><small>{selected.id} · {selected.supplier}</small><h2>{t("Receive Items & Supplier Bill")}</h2></div><button aria-label={t("Close receiving")} onClick={()=>setReceiving(false)}><Close /></button></header><div className="pur-modal-body"><div className="pur-receipt-layout"><section className="pur-receipt-items-panel"><div className="pur-receipt-table-wrap"><table className="pur-receipt-table"><thead><tr><th>{t("Received")}</th><th>{t("Return")}</th><th>{t("Product")}</th><th>{t("Ordered")}</th><th>{t("Received / Return Qty")}</th><th>{t("Buying Price (Rs.)")}</th><th>{t("Selling Price (Rs.)")}</th><th>{t("Line Total")}</th></tr></thead><tbody>{receiptLines.map((l,i)=><tr key={l.productId+i}><td><input aria-label={(language==="SI"?"ලැබුණු: ":"Received ")+l.name} type="checkbox" checked={(l.receivedQty??0)>0} onChange={e=>setReceiptLines(old=>old.map((x,j)=>j===i?{...x,receivedQty:e.target.checked?Math.max(1,x.receivedQty??0):0,returnQty:e.target.checked?0:x.returnQty}:x))}/></td><td><input className="pur-return-checkbox" aria-label={(language==="SI"?"ආපසු යවන: ":"Return ")+l.name} title={t("Return this item to supplier")} type="checkbox" checked={(l.returnQty??0)>0} onChange={e=>setReceiptLines(old=>old.map((x,j)=>j===i?{...x,returnQty:e.target.checked?Math.max(1,x.returnQty??0):0,receivedQty:e.target.checked?0:x.receivedQty}:x))}/></td><td><strong>{l.name}</strong></td><td>{l.qty}</td><td><input aria-label={(language==="SI"?"ලැබුණු ප්‍රමාණය: ":"Received quantity ")+l.name} type="number" min="0" max={l.qty} step="1" value={(l.returnQty??0)>0?l.returnQty??0:l.receivedQty??0} onChange={e=>setReceiptLines(old=>old.map((x,j)=>j===i?((x.returnQty??0)>0?{...x,returnQty:Number(e.target.value)}:{...x,receivedQty:Number(e.target.value)}):x))}/></td><td><input aria-label={(language==="SI"?"ගැනුම් මිල: ":"Buying price ")+l.name} type="number" min="0" step="0.01" value={l.unitPrice} onChange={e=>setReceiptLines(old=>old.map((x,j)=>j===i?{...x,unitPrice:Number(e.target.value)}:x))}/></td><td><input aria-label={(language==="SI"?"විකුණුම් මිල: ":"Selling price ")+l.name} type="number" min="0" step="0.01" value={l.sellingPrice??0} onChange={e=>setReceiptLines(old=>old.map((x,j)=>j===i?{...x,sellingPrice:Number(e.target.value)}:x))}/></td><td>{formatMoney(l.qty*l.unitPrice)}</td></tr>)}</tbody></table></div><div className="pur-receipt-invoice"><label>{t("Supplier Invoice No.")}<input value={receiptInvoice} onChange={e=>setReceiptInvoice(e.target.value)} placeholder={t("Invoice reference (optional)")}/></label></div></section><div className="pur-receipt-side-wrap"><aside className="pur-receipt-side"><section className="pur-receipt-summary-panel"><h3>{t("Invoice Summary")}</h3><div className="pur-receipt-payment-grid"><label>{t("Discount (Rs.)")}<input type="number" min="0" value={receiptDiscount} onChange={e=>setReceiptDiscount(Number(e.target.value))}/></label><label>{t("Tax (Rs.)")}<input type="number" min="0" value={receiptTax} onChange={e=>setReceiptTax(Number(e.target.value))}/></label></div><dl className="pur-receipt-summary"><dt>{t("Subtotal")}</dt><dd>{formatMoney(receiptSubtotal)}</dd><dt>{t("Total Bill")}</dt><dd>{formatMoney(receiptTotal)}</dd><dt>{t("Previously Paid")}</dt><dd>{formatMoney(receiptPreviouslyPaid)}</dd><dt>{t("Payment Now (Cleared)")}</dt><dd>{formatMoney(receiptAmounts.cash+receiptAmounts.bank)}</dd><dt>{t("Pending Cheques")}</dt><dd>{formatMoney(receiptPendingCheques+receiptAmounts.cheque)}</dd><dt><strong>{t("Remaining Balance")}</strong></dt><dd><strong>{formatMoney(receiptBalance)}</strong></dd></dl></section><section className="pur-receipt-payment-panel"><h3>{t("Supplier Payment")}</h3><label>{t("Payment Method")}<PosDropdown value={receiptMethod} onChange={e=>{setReceiptMethod(e.target.value);setReceiptAmounts({cash:0,cheque:0,bank:0});}}><option value="Cash">{t("Cash")}</option><option value="Cheque">{t("Cheque")}</option><option value="Bank Transfer">{t("Bank Transfer")}</option><option value="Hybrid">{t("Hybrid")}</option></PosDropdown></label><div className="pur-receipt-payment-grid">{(receiptMethod==="Hybrid"?["cash","cheque","bank"]:[receiptMethod==="Cash"?"cash":receiptMethod==="Cheque"?"cheque":"bank"]).map(method=><label key={method}>{t(method==="bank"?"Bank Transfer":method==="cheque"?"Cheque":"Cash")} {t("Amount (Rs.)")}<input type="number" min="0" step="0.01" value={receiptAmounts[method as keyof typeof receiptAmounts]} onChange={e=>setReceiptAmounts(old=>({...old,[method]:Number(e.target.value)}))}/></label>)}</div>{(receiptMethod==="Cheque"||(receiptMethod==="Hybrid"&&receiptAmounts.cheque>0))&&<label>{t("Cheque Date")}<input type="date" value={chequeDate} onChange={e=>setChequeDate(e.target.value)}/></label>}</section></aside></div></div>{receiptError&&<p className="pur-receipt-error" role="alert">{receiptError}</p>}</div><footer><button onClick={()=>setReceiving(false)}>{t("Cancel")}</button><button className="pur-primary" onClick={saveReceipt}><CheckCircleOutlined/> {t("Save Receipt & Payment")}</button></footer></div></div>}
    <Dialog open={scannerOpen} onClose={() => setScannerOpen(false)} fullWidth maxWidth="sm"><DialogTitle>{t("Scan Product Barcode")} <IconButton onClick={() => setScannerOpen(false)} sx={{float:"right"}} aria-label={t("Close scanner")}><Close /></IconButton></DialogTitle><DialogContent><BarcodeScanner language={language} onScan={scanProduct} label={t("Scan or enter product barcode")} submitLabel={t("Add Product")} /></DialogContent></Dialog>
    {chequeView && <div className="pur-overlay"><div className="pur-modal pur-cheque-modal" role="dialog" aria-modal="true" aria-label={t("Pending supplier cheques")}><header><div><small>{t("Supplier Payments")}</small><h2>{t("Cheque Clearance & Returns")}</h2></div><button aria-label={t("Close pending cheques")} onClick={()=>setChequeView(false)}><Close /></button></header><div className="pur-modal-body"><p>{t("Cheque dates are reference dates only. A cheque remains outstanding until the bank confirms clearance. Mark a returned cheque to keep its amount unpaid.")}</p><div className="pur-cheque-table-wrap"><table className="pur-cheque-table"><thead><tr><th>{t("Order")}</th><th>{t("Supplier")}</th><th>{t("Cheque Date")}</th><th>{t("Amount")}</th><th>{t("Status")}</th><th>{t("Actions")}</th></tr></thead><tbody>{orders.flatMap(o=>(o.payments??[]).map((p,i)=>({o,p,i}))).filter(({p})=>p.method==="Cheque").map(({o,p,i})=><tr key={o.id+"-"+i}><td>{o.id}</td><td>{o.supplier}</td><td>{p.chequeDate?dateLabel(p.chequeDate):"—"}</td><td>{formatMoney(p.amount)}</td><td><span className={"pur-pill "+(p.status==="Cleared"?"paid":p.status==="Returned"?"cancelled":"pending")}>{chequeText(p.status??"Pending")}</span></td><td>{(!p.status||p.status==="Pending")?<div className="pur-cheque-actions"><button onClick={()=>{setOrders(old=>old.map(x=>x.id!==o.id?x:(()=>{const payments=(x.payments??[]).map((v,j)=>j===i?{...v,status:"Cleared" as const}:v);const next={...x,payments};return {...next,paidAmount:clearedPaid(next),payment:paymentStatus(next)};})()));onNotice(t("Cheque marked cleared for this demo session."));}}>{t("Mark Cleared")}</button><button onClick={()=>{setOrders(old=>old.map(x=>x.id!==o.id?x:(()=>{const payments=(x.payments??[]).map((v,j)=>j===i?{...v,status:"Returned" as const}:v);const next={...x,payments};return {...next,paidAmount:clearedPaid(next),payment:paymentStatus(next)};})()));onNotice(t("Cheque marked returned. The balance remains outstanding."));}}>{t("Mark Returned")}</button></div>:<span>{t("Recorded")}</span>}</td></tr>)}{!orders.some(o=>(o.payments??[]).some(p=>p.method==="Cheque"))&&<tr><td colSpan={6}>{t("No supplier cheques recorded yet.")}</td></tr>}</tbody></table></div></div><footer><button onClick={()=>setChequeView(false)}>{t("Close")}</button></footer></div></div>}
    {paymentView && <div className="pur-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setPaymentView(false); }}><div className="pur-modal pur-payment-modal" role="dialog" aria-modal="true" aria-label={t("Supplier payments")}><header><h2>{t("Supplier Payments")}</h2><button aria-label={t("Close")} onClick={() => setPaymentView(false)}><Close /></button></header><div className="pur-modal-body"><p>{t("Payment statuses for purchase orders in this demo. Payment recording and supplier balances will be connected in the next development stage.")}</p>{orders.filter(o => o.payment !== "Paid").map(o => <div className="pur-payment-row" key={o.id}><span>{o.id} · {o.supplier}</span><strong>{formatMoney(total(o))}</strong><span className={"pur-pill " + o.payment.toLowerCase()}>{payText(o.payment)}</span></div>)}</div><footer><button onClick={() => setPaymentView(false)}>{t("Close")}</button></footer></div></div>}
  </div>;
}
