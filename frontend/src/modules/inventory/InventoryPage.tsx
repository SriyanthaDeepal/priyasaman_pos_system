import ProductThumbnail from '../products/ProductThumbnail';
import { pluCategoryLabel } from '../products/pluTemplate';
import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Autocomplete, TextField, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, Button, InputAdornment } from "@mui/material";
import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import BarcodeDisplay from "../../components/common/BarcodeDisplay/BarcodeDisplay";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import { ArrowBack, CheckCircle, DeleteOutlined, Inventory2Outlined, Search, SwapHoriz, Tune, BusinessOutlined, StorefrontOutlined, WarehouseOutlined, PaidOutlined, WarningAmberOutlined, RefreshOutlined, QrCodeScannerOutlined, LayersOutlined, FilterListOutlined, ReceiptLongOutlined, CancelOutlined } from "@mui/icons-material";
import "./InventoryPage.css";
import FinancialAmount from "../../components/common/FinancialAmount";
import { retailPreviewEnabled } from "../../retailPreview";
import { requestMessage, retailPages, retailRequest, type CatalogItem } from "../../retailApi";

export type InventoryView = "overview" | "adjustment" | "transfer";
export type InventoryProduct = { sellingUnits?: import("../products/sellingUnits").SellingUnit[]; wholesale?: number; pricingRules?: import("../products/PricingRules").PricingRule[]; id: string; name: string; category: string; barcode: string; generatedPlu?: boolean; unit: string; stock: number; availableStock?: number; buy: number; sell: number; reorder: number; emoji: string; brand?: string; description?: string; maxStock?: number; active?: boolean; images?: string[]; thumbnailId?: string; imagesChanged?: boolean; familyId?: string; variantId?: string; variantName?: string; supplierOffers?: { id: string; supplier: string; cost: number; preferred: boolean; supplierSku?: string }[] };
type Props = { catalogItems?: CatalogItem[]; thumbnailToken?: string; language?:"EN"|"SI"; view: InventoryView; adjustmentProductId?: string; onNavigate: (view: InventoryView, productId?: string) => void; products: InventoryProduct[]; setProducts: Dispatch<SetStateAction<InventoryProduct[]>>; onNotice: (message: string) => void;
  stockEditorNavigationRef?: { current: StockEditorNavigation | null }; onStockPosted: () => void;
  live?: { warehouses: { id: string; name: string }[]; defaultWarehouseId: string; needsConfirmation?: boolean;
    post: (operation: StockOperation) => Promise<void> } };
type Line = { id: string; qty: number; remarks: string; increase: boolean; reason: string; notes: string; reference: string };
export type StockOperation = { lines: { id: string; qty: number; remarks: string; increase?: boolean; reason?: string }[]; from?: string; to?: string };
export type StockEditorNavigation = { hasItems: boolean; canSave: boolean; isPosting: () => boolean; save: () => Promise<boolean> };
// Match the product editor's barcode format for saved EAN-13 and internal codes.
const inventoryBarcodeFormat = (value: string): "EAN13" | "CODE128" => {
  if (!/^\d{13}$/.test(value)) return "CODE128";
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(value[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - sum % 10) % 10 === Number(value[12]) ? "EAN13" : "CODE128";
};
const defaultAdjustmentReason = "Stock Count Correction";
const newLine = (id: string): Line => ({ id, qty: 1, remarks: "", increase: true, reason: defaultAdjustmentReason, notes: "", reference: "" });
function StockQuantity({ label, value, measured, invalid, onChange }: { label: string; value: number; measured: boolean; invalid: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string>();
  const step = measured ? 0.001 : 1;
  const increment = measured ? 0.25 : 1;
  const stepBy = (delta: number) => {
    setDraft(undefined);
    onChange(Math.max(step, Math.round((value + delta) * 1000) / 1000));
  };
  return <div className={"inv-qty"+(invalid?" inv-qty-invalid":"")}>
    <button type="button" aria-label={`− ${label}`} onClick={() => stepBy(-increment)}>−</button>
    <input type="number" aria-label={label} aria-invalid={invalid || undefined} min={step} step={step} inputMode={measured ? "decimal" : "numeric"}
      value={draft ?? value} onFocus={() => setDraft("")} onBlur={() => setDraft(undefined)}
      onChange={event => {
        const input = event.currentTarget;
        setDraft(input.value);
        if (input.value !== "") onChange(input.valueAsNumber);
      }} />
    <button type="button" aria-label={`+ ${label}`} onClick={() => stepBy(increment)}>+</button>
  </div>;
}
// A transfer can use only the sellable precision of its source balance.
function transferQuantityLimit(stock: number | undefined, measured: boolean): number | undefined {
  if(stock===undefined||!Number.isFinite(stock))return undefined;
  const factor=measured?1000:1;
  const available=Math.max(0,stock);
  const rounded=Math.floor(available*factor+1e-9)/factor;
  return rounded<=available?rounded:Math.floor(available*factor)/factor;
}
function TransferQuantity({label,value,measured,invalid,limit,locked,language,onChange}:{
  label:string;value:number;measured:boolean;invalid:boolean;limit?:number;locked:boolean;language:"EN"|"SI";onChange:(value:number)=>void;
}){
  const [draft,setDraft]=useState<string>();
  const [notice,setNotice]=useState(false);
  const noticeTimer=useRef<number|undefined>(undefined);
  const step=measured?0.001:1;
  const increment=measured?0.25:1;
  const unavailable=limit===0;
  const notifyLimit=()=>{
    if(noticeTimer.current!==undefined)window.clearTimeout(noticeTimer.current);
    setNotice(true);
    noticeTimer.current=window.setTimeout(()=>{setNotice(false);noticeTimer.current=undefined},2000);
  };
  useEffect(()=>()=>{if(noticeTimer.current!==undefined)window.clearTimeout(noticeTimer.current)},[]);
  const applyMaximum=(quantity:number)=>{
    if(limit!==undefined&&Number.isFinite(quantity)&&quantity>limit){
      onChange(limit);
      if(limit>0)notifyLimit();
    }else onChange(quantity);
  };
  // Also handle default quantities or balances that change when the source
  // warehouse changes, but never edit the pending idempotent posting request.
  useEffect(()=>{
    if(!locked&&draft===undefined&&limit!==undefined&&Number.isFinite(value)&&value>limit){
      onChange(limit);
      if(limit>0)notifyLimit();
    }
  },[locked,draft,limit,value,onChange]);
  const commit=(input:HTMLInputElement)=>{
    const quantity=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:value;
    setDraft(undefined);
    if(!locked&&limit!==undefined&&quantity>limit)applyMaximum(quantity);
  };
  const stepBy=(delta:number)=>{
    if(locked||unavailable)return;
    setDraft(undefined);
    const current=Number.isFinite(value)?value:0;
    applyMaximum(Math.max(step,Math.round((current+delta)*1000)/1000));
  };
  const showInvalid=invalid&&!unavailable;
  return <>
    <div className={"inv-qty"+(showInvalid?" inv-qty-invalid":"")}>
      <button type="button" aria-label={`− ${label}`} disabled={locked||unavailable} onClick={()=>stepBy(-increment)}>−</button>
      <input type="number" aria-label={label} aria-invalid={showInvalid||undefined} min={step} max={limit} step={step}
        inputMode={measured?"decimal":"numeric"} disabled={locked||unavailable}
        value={unavailable?0:(draft??value)} onFocus={()=>setDraft("")}
        onChange={event=>{
          const input=event.currentTarget;
          setDraft(input.value);
          if(input.value!==""&&Number.isFinite(input.valueAsNumber))onChange(input.valueAsNumber);
        }}
        onBlur={event=>commit(event.currentTarget)}
        onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur()}}}/>
      <button type="button" aria-label={`+ ${label}`} disabled={locked||unavailable||(limit!==undefined&&value>=limit)} onClick={()=>stepBy(increment)}>+</button>
    </div>
    {unavailable?<small className="inv-transfer-quantity-notice" role="status">{language==="SI"?"මාරු කිරීමට තොග නැත":"No available stock"}</small>
      :notice?<small className="inv-transfer-quantity-notice" role="status">{language==="SI"?"පවතින තොගය ඉක්මවයි.":"Exceeds available stock."}</small>:null}
  </>;
}
type StockMovement = { id: string; variantId?: string; warehouseId?: string; createdAt: string; quantityDelta: string; movementType: string; document: { id?: string; number: string; businessDate: string; documentType: string } };
type WarehouseBalance = { id: string; variantId: string; quantity: string; reserved: string; averageCost?: string; reorderLevel?: string };
type InventoryScope = {currentBusiness:string;currentBranch:string;businesses:{id:string;name:string;nameSi?:string;branches:{id:string;name:string;nameSi?:string}[]}[]};
const stockStatus = (p:InventoryProduct) => p.stock===0?"Out of Stock":p.stock<=p.reorder?"Low Stock":"In Stock";
function ProductName({product, token, compact=false, displayName}:{product:InventoryProduct;token?:string;compact?:boolean;displayName?:string}) {return <span className="inv-product-name"><span className="inv-emoji">{compact&&<Inventory2Outlined className="inv-thumbnail-fallback" aria-hidden="true"/>}<ProductThumbnail id={product.thumbnailId} token={token} fallback={compact?"":product.emoji} style={{width:compact?28:32,height:compact?28:32,objectFit:"contain"}} /></span><strong>{displayName ?? product.name}</strong></span>}
const inventoryTranslations: Record<string,string> = {
  "Warehouse stock unavailable":"ගබඩා තොග දත්ත නොමැත","No warehouses available":"ගබඩා නොමැත","Business":"ව්‍යාපාරය","Branch":"ශාඛාව","Warehouse":"ගබඩාව","All Warehouses":"සියලු ගබඩා","All Statuses":"සියලු තත්ත්ව","On Hand":"දැනට ඇති තොගය","Reserved":"වෙන් කළ තොගය","Available":"පවතින තොගය","Stock by Warehouse":"ගබඩා අනුව තොගය","Refresh":"යාවත්කාලීන කරන්න","No product selected":"භාණ්ඩයක් තෝරා නැත","Loading stock…":"තොග දත්ත පූරණය වෙමින් පවතී…",
  "Clear Items":"භාණ්ඩ ඉවත් කරන්න","Clear transfer items?":"තොග මාරුවේ භාණ්ඩ ඉවත් කරන්නද?","Clear adjustment items?":"තොග ගැලපීමේ භාණ්ඩ ඉවත් කරන්නද?","All products will be removed from this draft.":"මෙම කෙටුම්පතේ සියලු භාණ්ඩ ඉවත් කරනු ලැබේ.","Transfer Details":"තොග මාරු විස්තර","Adjustment Details":"තොග ගැලපීමේ විස්තර","Transfer Summary":"තොග මාරු සාරාංශය","Adjustment Summary":"තොග ගැලපීමේ සාරාංශය","Source Stock":"මූලාශ්‍ර තොගය","From":"යවන","To":"ලබන","Selected Product":"තෝරාගත් භාණ්ඩය","Source Balance After":"මාරුවෙන් පසු ඉතිරි තොගය","No products added":"භාණ්ඩ එක් කර නැත","Search or scan a product to begin.":"භාණ්ඩයක් සොයන්න හෝ ස්කෑන් කරන්න.","Products added":"එක් කළ භාණ්ඩ","Invalid quantity":"වලංගු නොවන ප්‍රමාණය",
  "Transfer History":"තොග මාරු ඉතිහාසය","No transfers recorded":"තොග මාරු සටහන් නොමැත","Transfer history unavailable":"තොග මාරු ඉතිහාසය නොමැත","Loading transfer history…":"තොග මාරු ඉතිහාසය පූරණය වෙමින් පවතී…","Reference":"යොමුව","Date":"දිනය","Direction":"දිශාව","Outgoing":"යැවූ","Incoming":"ලැබුණු",
  "Inventory Management": "තොග කළමනාකරණය",
  "Stock Adjustment": "තොග යාවත්කාලීන කිරීම",
  "Stock Transfer": "තොග මාරු කිරීම",
  "Track stock levels, manage adjustments, and monitor inventory movement.": "තොග මට්ටම්, තොග වෙනස්කම් සහ තොග මාරු කිරීම් නිරීක්ෂණය කරන්න.",
  "Increase or decrease stock quantity with a valid reason.": "නිසි හේතුවක් සහිතව තොග ප්‍රමාණය වැඩි හෝ අඩු කරන්න.",
  "Move stock between stores or warehouses.": "වෙළඳසැල් හෝ ගබඩා අතර තොග මාරු කරන්න.",
  "Back to Inventory": "ආපසු තොග වෙත",
  "Total Products": "මුළු භාණ්ඩ වර්ග ගණන",
  "Total Stock Value": "මුළු තොග වටිනාකම",
  "Low Stock Items": "තොග අඩු භාණ්ඩ",
  "Out of Stock": "තොග අවසන්",
  "In Stock": "තොග ඇත",
  "Low Stock": "තොග අඩුයි",
  "Category": "කාණ්ඩය",
  "Product category": "භාණ්ඩ කාණ්ඩය",
  "Stock availability": "තොග තත්ත්වය",
  "All Products": "සියලු භාණ්ඩ",
  "Groceries": "සිල්ලර භාණ්ඩ",
  "Beverages": "පාන වර්ග",
  "Household": "ගෘහ භාණ්ඩ",
  "Personal Care": "පුද්ගලික සත්කාර භාණ්ඩ",
  "Snacks": "කෙටි කෑම",
  "Others": "වෙනත්",
  "Search products by name, barcode or SKU...": "නම, බාර්කෝඩ් හෝ SKU අනුව සොයන්න...",
  "Keyboard": "යතුරු පුවරුව",
  "Scan (F2)": "ස්කෑන් කරන්න (F2)",
  "▣ Scan (F2)": "▣ ස්කෑන් කරන්න (F2)",
  "Product": "භාණ්ඩය",
  "SKU / Barcode": "SKU / බාර්කෝඩ්",
  "Stock": "තොග ප්‍රමාණය",
  "Unit": "ඒකකය",
  "Buy Price": "ගැනුම් මිල",
  "Sell Price": "විකුණුම් මිල",
  "Status": "තත්ත්වය",
  "No matching products.": "ගැළපෙන භාණ්ඩ හමු නොවීය.",
  "Rows per page:": "පිටුවකට පේළි:",
  "Overview": "සාරාංශය",
  "Stock History": "තොග ඉතිහාසය",
  "Details": "විස්තර",
  "Current Stock": "දැනට ඇති තොගය",
  "Reorder Level": "නැවත ඇණවුම් කළ යුතු තොග මට්ටම",
  "Recent Stock Movements": "මෑත තොග වෙනස්වීම්",
  "Loading stock history…": "තොග ඉතිහාසය පූරණය වෙමින් පවතී…",
  "No stock movements recorded.": "තොග වෙනස්වීම් සටහන් වී නැත.",
  "Loading source stock…": "මූලාශ්‍ර තොගය පූරණය වෙමින් පවතී…",
  "A destination warehouse is required.": "තොගය ලබන ගබඩාවක් අවශ්‍යයි.",
  "Exceeds available stock.": "පවතින තොගය ඉක්මවයි.",
  "Assigned when posted": "සටහන් කරන විට පවරනු ලැබේ",
  
  "Movement": "තොග වෙනස්වීම",
  "Quantity": "ප්‍රමාණය",
  "ADJUSTMENT": "තොග ගැලපීම",
  "SALE": "විකිණීම",
  "SALE_RETURN": "විකිණීම ආපසු භාර ගැනීම",
  "EXCHANGE_SALE": "භාණ්ඩ මාරුව",
  "TRANSFER_IN": "තොග මාරුව ලැබීම",
  "TRANSFER_OUT": "තොග මාරුව යැවීම",
  "STOCK_COUNT": "තොග ගණනය",
  "▤ Adjustment Details": "▤ තොග යාවත්කාලීන කිරීමේ විස්තර",
  "▤ Transfer Details": "▤ තොග මාරු කිරීමේ විස්තර",
  "Adjustment Type *": "තොග වෙනස් කරන ආකාරය *",
  "↑ Increase Stock": "↑ තොග වැඩි කරන්න",
  "↓ Decrease Stock": "↓ තොග අඩු කරන්න",
  "Adjustment Date *": "යාවත්කාලීන කරන දිනය *",
  "Reason *": "හේතුව *",
  "Stock Count Correction": "ගණන් කළ තොගයට අනුව නිවැරදි කිරීම",
  "New Stock Purchase": "අලුතින් තොග මිලදී ගැනීම",
  "Select an item to edit its adjustment.": "තොග වෙනස්වීම සංස්කරණය කිරීමට භාණ්ඩයක් තෝරන්න.",
  "Damaged Goods": "හානි වූ භාණ්ඩ",
  "Expired Goods": "කල් ඉකුත් වූ භාණ්ඩ",
  "Supplier Correction": "සැපයුම්කරු සම්බන්ධ තොග නිවැරදි කිරීම",
  "Other": "වෙනත්",
  "Reference No. (Optional)": "යොමු අංකය (අත්‍යවශ්‍ය නොවේ)",
  "Notes (Optional)": "සටහන් (අත්‍යවශ්‍ය නොවේ)",
  "Reason or details for this adjustment": "තොගය යාවත්කාලීන කිරීමට හේතුව හෝ විස්තර",
  "Transfer No.": "තොග මාරු අංකය",
  "Transfer Date *": "මාරු කරන දිනය *",
  "From Location *": "තොග යවන ස්ථානය *",
  "To Location *": "තොග ලබන ස්ථානය *",
  "Main Store (Ja-Ela)": "ප්‍රධාන ගබඩාව (ජා-ඇල)",
  "Branch Store (Gampaha)": "ශාඛා ගබඩාව (ගම්පහ)",
  "Main Store": "ප්‍රධාන ගබඩාව",
  "Main Warehouse": "ප්‍රධාන ගබඩාව",
  "Branch Store": "ශාඛා ගබඩාව",
  "Remarks (Optional)": "සටහන් (අත්‍යවශ්‍ය නොවේ)",
  "Purpose of transfer": "තොග මාරු කිරීමට හේතුව",
  "▥ Adjustment Summary": "▥ තොග යාවත්කාලීන කිරීමේ සාරාංශය",
  "▥ Transfer Summary": "▥ මාරු කිරීමේ සාරාංශය",
  "Products": "භාණ්ඩ වර්ග ගණන",
  "Total Items": "මුළු භාණ්ඩ වර්ග ගණන",
  "Total Quantity Change": "තොග ප්‍රමාණයේ මුළු වෙනස",
  "Total Transfer Quantity": "මාරු කරන මුළු ප්‍රමාණය",
  "Adjustment Type": "තොග වෙනස් කරන ආකාරය",
  "Increase Stock": "තොග වැඩි කිරීම",
  "Decrease Stock": "තොග අඩු කිරීම",
  "Reason": "හේතුව",
  "▣ Products": "▣ භාණ්ඩ",
  "▣ Transfer Items": "▣ මාරු කරන භාණ්ඩ",
  "Search product by name, SKU or barcode...": "නම, SKU හෝ බාර්කෝඩ් අනුව සොයන්න...",
  "Adjustment Qty": "වෙනස් කරන ප්‍රමාණය",
  "Transfer Qty": "මාරු කරන ප්‍රමාණය",
  "New Stock": "යාවත්කාලීන වූ තොගය",
  "Balance After": "මාරු කිරීමෙන් පසු ඉතිරි තොගය",
  "Remarks": "සටහන්",
  "Action": "ක්‍රියා",
  "Optional remark": "අමතර සටහන",
  "✕ Cancel": "✕ අවලංගු කරන්න",
  "Apply Adjustment (F10)": "තොගය යාවත්කාලීන කරන්න (F10)",
  "Transfer Stock (F10)": "තොග මාරු කරන්න (F10)",
  "Add Product": "භාණ්ඩයක් එක් කරන්න",
  "Select product": "භාණ්ඩය තෝරන්න",
  "Cancel": "අවලංගු කරන්න",
  "Scan Product Barcode": "භාණ්ඩයේ බාර්කෝඩ් එක ස්කෑන් කරන්න",
  "Product barcode or SKU": "භාණ්ඩයේ බාර්කෝඩ් එක හෝ SKU",
  "Scan or enter product barcode / SKU": "බාර්කෝඩ් / SKU ස්කෑන් කරන්න හෝ ඇතුළත් කරන්න",
  "Find Product": "භාණ්ඩය සොයන්න",
  "No inventory product matches this barcode or SKU.": "මෙම බාර්කෝඩ් හෝ SKU සඳහා භාණ්ඩයක් හමු නොවීය.",
  "Check adjustment quantities, available stock and reason.": "වෙනස් කරන ප්‍රමාණ, දැනට ඇති තොගය සහ හේතුව පරීක්ෂා කරන්න.",
  "Stock adjustment applied to demo inventory.": "ආදර්ශ තොගය යාවත්කාලීන කරන ලදී.",
  "Choose different locations and valid quantities within available stock.": "තොග යවන සහ ලබන ස්ථාන වෙනස් විය යුතුය. මාරු කරන ප්‍රමාණය පවතින තොගයට වඩා වැඩි නොවිය යුතු අතර භාණ්ඩයේ ඒකකයට ගැළපෙන ධන ප්‍රමාණයක් විය යුතුය.",
  "Demo source stock updated. Destination ledger requires backend integration.": "ආදර්ශ පද්ධතියේ යවන ස්ථානයේ තොගය අඩු කරන ලදී. ලබන ස්ථානයේ තොගය යාවත්කාලීන කිරීමට දත්ත පද්ධතිය සම්බන්ධ කළ යුතුය.",
  "Bag": "බෑගය",
  "Bottle": "බෝතලය",
  "Pack": "පැකට්ටුව",
  "Tin": "ටින් එක",
  "Carton": "කාඩ්බෝඩ් ඇසුරුම",
  "Box": "පෙට්ටිය",
  "Piece": "තනි භාණ්ඩය"
};
export default function InventoryPage({view,onNavigate,products,setProducts,onNotice,language="EN",live,thumbnailToken,catalogItems,adjustmentProductId,stockEditorNavigationRef,onStockPosted}:Props){
  const t = (value:string) => language==="SI" ? (inventoryTranslations[value] ?? pluCategoryLabel(value, language)) : value;
  const money = (n:number) => (language==="SI"?"රු. ":"Rs. ") + n.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});
  // Use the same saved product names as billing while retaining English names.
  const overviewNames = useMemo(() => {
    const byVariant = new Map<string,string>();
    const bySku = new Map<string,string>();
    for(const item of catalogItems ?? []) {
      if(item.alternativeUnit || Number(item.conversion)!==1 || !item.sinhalaName?.trim()) continue;
      byVariant.set(item.variantId,item.sinhalaName.trim());
      bySku.set(item.sku,item.sinhalaName.trim());
    }
    return {byVariant,bySku};
  },[catalogItems]);
  const inventorySinhalaName = (p:InventoryProduct) => (p.variantId ? overviewNames.byVariant.get(p.variantId) : undefined) ?? overviewNames.bySku.get(p.id);
  const inventoryDisplayName = (p:InventoryProduct) => language==="SI" ? inventorySinhalaName(p) ?? p.name : p.name;
  const [search,setSearch]=useState("");
  const [category,setCategory]=useState("All Products");
  const [stockFilter,setStockFilter]=useState("All");
  const [keyboardOpen,setKeyboardOpen]=useState(false);
  const inventorySearchRef=useRef<HTMLInputElement|null>(null);
  const [selected,setSelected]=useState<string>();
  const [detailTab,setDetailTab]=useState("Overview");
  const [openedAt] = useState(() => new Date());
  const [transferClock,setTransferClock] = useState(() => new Date());
  useEffect(()=>{
    if(view!=="transfer")return;
    const refresh=()=>setTransferClock(new Date());
    refresh();
    const timer=window.setInterval(refresh,15000);
    return ()=>window.clearInterval(timer);
  },[view]);
  const stockDateTimeFormat = new Intl.DateTimeFormat(language === "SI" ? "si-LK" : "en-LK", {
    timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short",
  });
  const liveDate = stockDateTimeFormat.format(view==="transfer"?transferClock:openedAt);
  const localTimestamp = new Date(openedAt.getTime() - openedAt.getTimezoneOffset() * 60000).toISOString();
  const [source,setFrom]=useState<string>();
  const [destination,setTo]=useState<string>();
  const from=source ?? (live ? live.defaultWarehouseId : "Main Store (Ja-Ela)");
  const warehouses = live?.warehouses ?? [{ id: "Main Store (Ja-Ela)", name: "Main Store (Ja-Ela)" }, { id: "Branch Store (Gampaha)", name: "Branch Store (Gampaha)" }];
  const [overviewWarehouse,setOverviewWarehouse]=useState("all");
  const [overviewRevision,setOverviewRevision]=useState(0);
  const [scope,setScope]=useState<InventoryScope>();
  const [overviewStock,setOverviewStock]=useState<{key:string;rows?:{warehouseId:string;balance:WarehouseBalance}[];error?:string}>();
  const overviewIds=warehouses.filter(w=>overviewWarehouse==="all"||w.id===overviewWarehouse).map(w=>w.id);
  const overviewKey=JSON.stringify([thumbnailToken,overviewIds,overviewRevision]);
  const useBalances=!!live&&!!thumbnailToken&&!retailPreviewEnabled;
  useEffect(()=>{if(view!=="overview"||!thumbnailToken)return;let active=true;void retailRequest<InventoryScope>("/dashboard/scopes",thumbnailToken).then(value=>{if(active)setScope(value)},()=>{if(active)setScope(undefined)});return()=>{active=false}},[view,thumbnailToken]);
  useEffect(()=>{if(view!=="overview"||!useBalances||!thumbnailToken)return;let active=true;const ids=JSON.parse(overviewKey)[1] as string[];void Promise.all(ids.map(async warehouseId=>(await retailPages<WarehouseBalance>(`/inventory/balances?warehouseId=${encodeURIComponent(warehouseId)}`,thumbnailToken,100)).map(balance=>({warehouseId,balance})))).then(rows=>{if(active)setOverviewStock({key:overviewKey,rows:rows.flat()})},error=>{if(active)setOverviewStock({key:overviewKey,error:requestMessage(error)})});return()=>{active=false}},[view,useBalances,thumbnailToken,overviewKey]);
  const scopedResult=overviewStock?.key===overviewKey?overviewStock:undefined;
  const scopedRows=scopedResult?.rows;
  const overviewProducts=useMemo(()=>!useBalances?(retailPreviewEnabled?products.map(p=>({...p,availableStock:p.availableStock??p.stock})):products):!scopedRows?[]:products.map(p=>{const rows=scopedRows.filter(r=>r.balance.variantId===p.variantId);const stock=rows.reduce((n,r)=>n+Number(r.balance.quantity),0);const reserved=rows.reduce((n,r)=>n+Number(r.balance.reserved),0);return {...p,stock,availableStock:stock-reserved,reorder:rows.reduce((n,r)=>n+Number(r.balance.reorderLevel??0),0),buy:stock?rows.reduce((n,r)=>n+Number(r.balance.quantity)*Number(r.balance.averageCost??0),0)/stock:0}}),[products,useBalances,scopedRows]);
  const formatQuantity=(value:number|undefined,unit:string)=>value===undefined?"—":`${Number(value.toFixed(6)).toLocaleString("en-LK",{maximumFractionDigits:6})} ${t(unit)}`;
  const overviewUnit = (unit: string) => language === "SI"
    ? ({kg:"කිලෝ",g:"ග්‍රෑම්",gram:"ග්‍රෑම්",l:"ලීටර්",litre:"ලීටර්",liter:"ලීටර්",ml:"මිලිලීටර්",pack:"පැකට්",pcs:"ඒකක",piece:"ඒකක",bottle:"බෝතල්",bag:"බෑග්",tin:"ටින්",carton:"කාටන්",box:"පෙට්ටි"} as Record<string,string>)[unit.toLowerCase()] ?? t(unit)
    : ({kg:"kg",g:"g",l:"L",ml:"ml",pack:"pack",pcs:"pcs",piece:"pcs"} as Record<string,string>)[unit.toLowerCase()] ?? unit;
  const overviewQuantity = (value: number | undefined, unit: string) => value === undefined ? "—" :
    <span className="inv-stock-quantity"><strong>{Number(value.toFixed(6)).toLocaleString("en-LK",{maximumFractionDigits:6})}</strong><small>{overviewUnit(unit)}</small></span>;
  const overviewStatus = (product: InventoryProduct) => {
    const status = stockStatus(product);
    const StatusIcon = status === "In Stock" ? CheckCircle : status === "Low Stock" ? WarningAmberOutlined : CancelOutlined;
    return <span className={"inv-status " + (status === "In Stock" ? "green" : status === "Low Stock" ? "amber" : "red")}><StatusIcon aria-hidden="true"/><span>{t(status)}</span></span>;
  };
  const currentBusiness=scope?.businesses.find(b=>b.id===scope.currentBusiness);
  const currentBranch=currentBusiness?.branches.find(b=>b.id===scope?.currentBranch);
  const to=destination ?? warehouses.find(row=>row.id!==from)?.id ?? "";
  const [posting, setPosting] = useState(false);
  const stockActionPosting = useRef(false);
  const [transferRemarks,setTransferRemarks]=useState("");
  const [adjustLines,setAdjustLines]=useState<Line[]>(() => adjustmentProductId ? [newLine(adjustmentProductId)] : []);
  const [selectedLineId,setSelectedLineId]=useState(adjustmentProductId);
  const [transferLines,setTransferLines]=useState<Line[]>([]);
  const [sourceStock,setSourceStock]=useState<{ warehouse: string; balances?: Map<string, number>; error?: string }>();
  const [sourceRevision,setSourceRevision]=useState(0);
  const [transferHistory,setTransferHistory]=useState<{key:string;entries?:StockMovement[];error?:string}>();
  const transferHistoryKey=JSON.stringify([thumbnailToken,from,sourceRevision]);
  useEffect(()=>{if(view!=="transfer"||!thumbnailToken||!from||retailPreviewEnabled)return;let active=true;void retailPages<StockMovement>(`/inventory/movements?warehouseId=${encodeURIComponent(from)}`,thumbnailToken,100).then(rows=>{if(active)setTransferHistory({key:transferHistoryKey,entries:rows.filter(r=>r.movementType==="TRANSFER_OUT"||r.movementType==="TRANSFER_IN").sort((a,b)=>b.document.businessDate.localeCompare(a.document.businessDate)||b.createdAt.localeCompare(a.createdAt))})},error=>{if(active)setTransferHistory({key:transferHistoryKey,error:requestMessage(error)})});return()=>{active=false}},[view,thumbnailToken,from,transferHistoryKey]);
  const recentTransfers=transferHistory?.key===transferHistoryKey?transferHistory:undefined;
  const [stockHistory,setStockHistory]=useState<{ key: string; entries?: StockMovement[]; error?: string }>();

  const [scanOpen,setScanOpen]=useState(false);
  const applyStockRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (view === "overview" || scanOpen || keyboardOpen) return;
    const applyOnKey = (event: KeyboardEvent) => {
      if (event.key !== "F10" || event.repeat) return;
      event.preventDefault();
      applyStockRef.current?.click();
    };
    window.addEventListener("keydown", applyOnKey);
    return () => window.removeEventListener("keydown", applyOnKey);
  }, [view, scanOpen, keyboardOpen]);
  const handleInventoryScan=(code:string)=>{
    const match=products.find(p=>p.barcode===code.trim()||p.id.toLowerCase()===code.trim().toLowerCase());
    if(!match) throw new Error(t("No inventory product matches this barcode or SKU."));
    if(view==="overview"){setCategory("All Products");setStockFilter("All");setSearch(match.barcode||match.id);setKeyboardOpen(false);setSelected(match.id);setPage(1);}
    else addLine(match.id);
    setScanOpen(false);
    onNotice(language==="SI"?inventoryDisplayName(match)+" හමු විය.":match.name+" found.");
  };

  useEffect(()=>{if(view==="overview")return;const listener=(event:Event)=>{if(scanOpen||keyboardOpen||stockEditorNavigationRef?.current?.isPosting())return;try{handleInventoryScan((event as CustomEvent<string>).detail)}catch(error){onNotice(error instanceof Error?error.message:"Product not found")}};const open=()=>{if(!stockEditorNavigationRef?.current?.isPosting())setScanOpen(true)};window.addEventListener("pos:hardware-barcode",listener);window.addEventListener("pos:open-scanner",open);return()=>{window.removeEventListener("pos:hardware-barcode",listener);window.removeEventListener("pos:open-scanner",open)}});
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState("auto");
  const [autoRows,setAutoRows]=useState(8);
  const overviewTableRef=useRef<HTMLDivElement|null>(null);
  const measuredRowRef=useRef({width:0,height:44});
  const perPage=pageSize==="auto"?autoRows:Number(pageSize);
  const activeLines=view==="adjustment"?adjustLines:transferLines;
  const setActiveLines=view==="adjustment"?setAdjustLines:setTransferLines;
  const productById=(id:string)=>products.find(p=>p.id===id);
  const measured=(id:string)=>/^(kg|litre|liter|gram|g|l|ml)$/i.test(productById(id)?.unit??"");
  const validQty=(line:Line)=>Boolean(productById(line.id))&&Number.isFinite(line.qty)&&line.qty>0&&(measured(line.id)?Math.abs(line.qty*1000-Math.round(line.qty*1000))<1e-7:Number.isInteger(line.qty));
  const updateLine=(id:string,patch:Partial<Line>)=>setActiveLines(old=>old.map(line=>line.id===id?{...line,...patch}:line));
  const addLine = (id: string) => {
    setActiveLines(old => old.some(line => line.id === id) ? old : [...old, newLine(id)]);
    setSelectedLineId(id);
    setSearch("");
  };
  const selectedAdjustment = adjustLines.find(line => line.id === selectedLineId) ?? adjustLines[0];
  const selectedLine = activeLines.find(line => line.id === selectedLineId) ?? activeLines[0];
  const summaryProduct = selectedLine ? productById(selectedLine.id) : undefined;
  const updateAdjustment = (patch: Partial<Line>) => { if (selectedAdjustment) updateLine(selectedAdjustment.id, patch); };
  const adjustmentReasons = [defaultAdjustmentReason, ...(selectedAdjustment?.increase ? ["New Stock Purchase"] : []), "Damaged Goods", "Expired Goods", "Supplier Correction", "Other"];
  const filtered=useMemo(()=>overviewProducts.filter(p=>{
    const localized=(p.variantId ? overviewNames.byVariant.get(p.variantId) : undefined) ?? overviewNames.bySku.get(p.id) ?? "";
    return (category==="All Products"||p.category===category)&&(stockFilter==="All"||stockStatus(p)===stockFilter)&&
      ((p.name+" "+localized+" "+p.id+" "+p.barcode).toLowerCase().includes(search.toLowerCase())||matchesSinglish(search,p.name)||(Boolean(localized) && matchesSinglish(search,localized)));
  }),[overviewProducts,overviewNames,category,stockFilter,search]);
  const pages=Math.max(1,Math.ceil(filtered.length/perPage));
  const currentPage = Math.min(page,pages);
  const pageRows = filtered.slice((currentPage-1)*perPage,currentPage*perPage);
  const visiblePageCount = Math.min(5,pages);
  const firstVisiblePage = Math.max(1,Math.min(currentPage-2,pages-visiblePageCount+1));
  const visiblePages = Array.from({length:visiblePageCount},(_,index)=>firstVisiblePage+index);
  const paginationLabel = language==="SI" ? `පිටුව ${currentPage} / ${pages}` : `Page ${currentPage} of ${pages}`;
  const chosen = pageRows.find(p=>p.id===selected)??pageRows[0];
  // Match Sales: fit complete rows into the available table space.
  useEffect(()=>{
    if(view!=="overview"||pageSize!=="auto")return;
    const wrap=overviewTableRef.current;
    if(!wrap)return;
    const measure=()=>{
      const header=wrap.querySelector("thead");
      const rows=Array.from(wrap.querySelectorAll("tbody tr"));
      const width=wrap.clientWidth;
      if(width<=0)return;
      const measured=Math.max(44,...rows.map(row=>row.getBoundingClientRect().height));
      // Keep the tallest observed row at this width, preventing a taller row
      // at the page boundary from repeatedly expanding/shrinking pagination.
      const previous=measuredRowRef.current;
      const rowHeight=previous.width===width?Math.max(previous.height,measured):measured;
      measuredRowRef.current={width,height:rowHeight};
      // Stacked mobile panels have natural height; use a viewport-based budget
      // instead of measuring the current page's own content height.
      const availableHeight=window.matchMedia("(max-width: 850px)").matches
        ? Math.floor(window.innerHeight*0.45)
        : wrap.clientHeight;
      if(availableHeight<=0)return;
      const available=availableHeight-(header?.getBoundingClientRect().height??40)-2;
      const count=Math.max(1,Math.min(100,Math.floor(available/rowHeight)));
      setAutoRows(previous=>previous===count?previous:count);
    };
    measure();
    const observer=typeof ResizeObserver==="undefined"?undefined:new ResizeObserver(measure);
    observer?.observe(wrap);
    const header=wrap.querySelector("thead");
    if(header)observer?.observe(header);
    wrap.querySelectorAll("tbody tr").forEach(row=>observer?.observe(row));
    window.addEventListener("resize",measure);
    return ()=>{observer?.disconnect();window.removeEventListener("resize",measure)};
  },[view,pageSize,currentPage,pageRows.length,filtered,language]);
  useEffect(()=>{if(page>pages)setPage(pages)},[page,pages]);
  const warehouseId = overviewWarehouse==="all"?live?.defaultWarehouseId:overviewWarehouse;
  const variantId = chosen?.variantId;
  const historyKey = view === "overview" && warehouseId && variantId ? `${overviewKey}:${warehouseId}:${variantId}` : undefined;
  useEffect(() => {
    if (!thumbnailToken || !historyKey || !warehouseId || !variantId) return;
    let active = true;
    const ids=overviewWarehouse==="all"?(live?.warehouses.map(w=>w.id)??[warehouseId]):[warehouseId];
    void Promise.all(ids.map(id=>retailPages<StockMovement>(`/inventory/movements?${new URLSearchParams({warehouseId:id,variantId})}`,thumbnailToken,100))).then(results => {const entries=results.flat();
      if (active) setStockHistory({ key: historyKey, entries: entries.sort((a, b) => b.document.businessDate.localeCompare(a.document.businessDate) || b.createdAt.localeCompare(a.createdAt)) });
    }, error => { if (active) setStockHistory({ key: historyKey, error: requestMessage(error) }); });
    return () => { active = false; };
  }, [thumbnailToken, historyKey, warehouseId, variantId, overviewWarehouse, live?.warehouses]);
  useEffect(() => {
    if (!thumbnailToken || view !== "transfer" || !from || retailPreviewEnabled) return;
    let active = true;
    void retailPages<WarehouseBalance>(`/inventory/balances?warehouseId=${encodeURIComponent(from)}`, thumbnailToken, 100).then(rows => {
      if (active) setSourceStock({ warehouse: from, balances: new Map(rows.map(row => [row.variantId, Number(row.quantity) - Number(row.reserved)])) });
    }, error => { if (active) setSourceStock({ warehouse: from, error: requestMessage(error) }); });
    return () => { active = false; };
  }, [thumbnailToken, view, from, sourceRevision]);
  const sourceBalances = retailPreviewEnabled && warehouses.length===1 && warehouses[0].id===from ? new Map(products.filter(p=>p.variantId).map(p=>[p.variantId!,p.availableStock??p.stock])) : sourceStock?.warehouse === from ? sourceStock.balances : undefined;
  const currentStock = (product: InventoryProduct) => live && view === "transfer"
    ? retailPreviewEnabled && warehouses.length===1 && warehouses[0].id===from ? product.availableStock??product.stock : sourceBalances && (sourceBalances.get(product.variantId ?? "") ?? 0)
    : product.stock;
  const availableStock = (product: InventoryProduct | undefined) => product
    ? (view === "transfer" ? currentStock(product) : product.availableStock ?? product.stock) ?? 0
    : 0;
  const exceedsStock = (line: Line) => (view === "transfer" ? Boolean(sourceBalances) || !live : !line.increase)
    && line.qty > availableStock(productById(line.id));
  const hasStockError = activeLines.some(exceedsStock);
  const history = historyKey && stockHistory?.key === historyKey ? stockHistory : undefined;
  const dateFormat = new Intl.DateTimeFormat(language === "SI" ? "si-LK" : "en-LK", { dateStyle: "medium", timeZone: "UTC" });
  const movementList = (limit?: number) => history?.error ? <p className="inv-muted" role="alert">{history.error}</p>
    : historyKey && !history ? <p className="inv-muted" role="status">{t("Loading stock history…")}</p>
    : history?.entries?.length ? <div className="inv-movement-scroll" tabIndex={0} role="region" aria-label={t("Stock History")}><table data-pos-columns="" data-pos-numeric="3" className="inv-table">
      <thead><tr><th scope="col">{t("Date")}</th><th scope="col">{t("Movement")}</th><th scope="col">{t("Quantity")}</th></tr></thead>
      <tbody>{history.entries.slice(0, limit ?? history.entries.length).map(row => {
        const qty = Number(row.quantityDelta);
        return <tr key={row.id}>
          <td>{dateFormat.format(new Date(row.document.businessDate))}</td>
          <td>{inventoryTranslations[row.movementType] && language === "SI" ? t(row.movementType) : row.movementType.charAt(0) + row.movementType.slice(1).toLowerCase().replaceAll("_", " ")}<small>#{row.document.number}</small></td>
          <td><span className={`inv-stock ${qty < 0 ? "red" : "green"}`}>{qty > 0 ? "+" : ""}{qty.toLocaleString("en-LK", { maximumFractionDigits: 6 })}</span></td>
        </tr>;
      })}</tbody>
    </table></div> : <p className="inv-muted">{t("No stock movements recorded.")}</p>;
  const isIncrease = (line: Line) => view === "adjustment" && line.increase;
  const stockAfter = (stock: number, line: Line) => Math.round((stock + (isIncrease(line) ? line.qty : -line.qty)) * 1e6) / 1e6;
  const direction = (line: Line) => t(line.increase ? "Increase Stock" : "Decrease Stock");
  const summaryQuantity = (unit: string, quantity: string) => {
    const label = unit === "Pack" ? "පැකට්" : unit === "Kg" ? "කිලෝ" : t(unit);
    return language === "SI" ? `${label} ${quantity}`.trim() : `${quantity} ${unit}`.trim();
  };
  const commitAdjustment=async()=>{
    if(stockActionPosting.current)return false;
    if(!adjustLines.length||(!live?.needsConfirmation && adjustLines.some(l=>!l.reason||!validQty(l)||(!l.increase&&l.qty>availableStock(productById(l.id)))))){onNotice(t("Check adjustment quantities, available stock and reason."));return false;}
    if(live){
      stockActionPosting.current = true;
      setPosting(true);
      const lines = adjustLines.map(({ id, qty, remarks, increase, reason, reference, notes }) => ({ id, qty, remarks, increase, reason: [reason, reference.trim(), notes.trim()].filter(Boolean).join(" · ") }));
      try { await live.post({ lines }); setAdjustLines([]);onNotice("Stock adjustment posted.");return true; }
      catch(error){
        if (error instanceof Error && "postedLineCount" in error && typeof error.postedLineCount === "number") {
          const postedIds = new Set(lines.slice(0, error.postedLineCount).map(line => line.id));
          setAdjustLines(previous => previous.filter(line => !postedIds.has(line.id)));
        }
        onNotice(error instanceof Error ? error.message : "Stock adjustment could not be posted.");
        return false;
      }
      finally{stockActionPosting.current = false;setPosting(false);}
    }
    setProducts(old=>old.map(p=>{const l=adjustLines.find(item=>item.id===p.id);return l?{...p,stock:stockAfter(p.stock,l)}:p;}));
    setAdjustLines([]);onNotice(t("Stock adjustment applied to demo inventory."));
    return true;
  };
  const commitTransfer=async()=>{
    if(stockActionPosting.current)return false;
    if(!from||!to||from===to||!activeLines.length||(!live?.needsConfirmation&&activeLines.some(l=>!validQty(l)||l.qty>availableStock(productById(l.id))))){onNotice(t("Choose different locations and valid quantities within available stock."));return false;}
    if(live){
      stockActionPosting.current = true;
      setPosting(true);
      const lines = activeLines.map(({ id, qty, remarks }) => ({ id, qty, remarks: remarks || transferRemarks }));
      try { await live.post({lines,from,to}); setTransferLines([]);onNotice("Stock transfer posted.");return true; }
      catch(error){
        if (error instanceof Error && "postedLineCount" in error && typeof error.postedLineCount === "number") {
          const postedIds = new Set(lines.slice(0, error.postedLineCount).map(line => line.id));
          setTransferLines(previous => previous.filter(line => !postedIds.has(line.id)));
        }
        setSourceRevision(value => value + 1);onNotice(error instanceof Error ? error.message : "Stock transfer could not be posted.");return false;
      }
      finally{stockActionPosting.current=false;setPosting(false);}
    }
    // This demo represents stock at the source location only. Destination balances require location-specific backend inventory.
    setProducts(old=>old.map(p=>{const l=activeLines.find(item=>item.id===p.id);return l?{...p,stock:Math.round((p.stock-l.qty)*1000)/1000}:p;}));
    setTransferLines([]);onNotice(t("Demo source stock updated. Destination ledger requires backend integration."));return true;
  };
  const saveStock = view === "adjustment" ? commitAdjustment : commitTransfer;
  const canSaveStock = Boolean(activeLines.length) && (Boolean(live?.needsConfirmation) || (!activeLines.some(line=>!validQty(line)) && !hasStockError && (view==="adjustment" ? !activeLines.some(line=>!line.reason) : Boolean(from && to && from!==to && (!live || sourceBalances)))));
  useEffect(() => {
    if (!stockEditorNavigationRef || view === "overview") return;
    stockEditorNavigationRef.current = { hasItems: activeLines.length > 0, canSave: canSaveStock, isPosting: () => stockActionPosting.current, save: saveStock };
    return () => { stockEditorNavigationRef.current = null; };
  });
  const [clearItemsOpen,setClearItemsOpen]=useState(false);
  const invalidDraft=activeLines.some(line=>!validQty(line));
  const itemList = (
    <section className="inv-panel inv-lines"><div className="inv-lines-head"><Autocomplete<InventoryProduct> sx={{flex:1,minWidth:0}} size="small" options={products.filter(p=>!activeLines.some(l=>l.id===p.id))} value={null} inputValue={search} onInputChange={(_,v,reason)=>{if(reason==="input"||reason==="clear")setSearch(v)}} onChange={(_,p)=>{if(p)addLine(p.id)}} getOptionLabel={inventoryDisplayName} filterOptions={(options,{inputValue})=>options.filter(p=>{const localized=inventorySinhalaName(p)??"";return (p.name+" "+localized+" "+p.id+" "+p.barcode).toLowerCase().includes(inputValue.trim().toLowerCase())||matchesSinglish(inputValue,p.name)||(Boolean(localized)&&matchesSinglish(inputValue,localized));}).slice(0,50)} noOptionsText={t("No matching products.")} renderOption={(props,p)=>{const {key,...rest}=props;return <li key={key} {...rest}><div><strong>{inventoryDisplayName(p)}</strong><div style={{fontSize:12,opacity:.75}}>{p.id} · {p.barcode} · {t("Stock")}: {currentStock(p) ?? "—"} {t(p.unit)}</div></div></li>}} renderInput={params=><TextField {...params} inputRef={inventorySearchRef} placeholder={t("Search product by name, SKU or barcode...")} slotProps={{...params.slotProps,input:{...params.slotProps.input,startAdornment:<><InputAdornment position="start"><Search fontSize="small"/></InputAdornment>{params.slotProps.input?.startAdornment}</>}}} />} /><button type="button" className="inv-soft-green inv-search-scan" onClick={()=>{setKeyboardOpen(false);setScanOpen(true)}}><QrCodeScannerOutlined/>{t("Scan (F2)")}</button><button type="button" className="inv-soft-green inv-search-language" onClick={()=>{setKeyboardOpen(v=>!v);inventorySearchRef.current?.focus()}} aria-pressed={keyboardOpen} aria-label={language==="SI"?"සිංහල යතුරු පුවරුව":"Toggle Sinhala touch keyboard"}>සිංහල</button></div><div className="inv-table-scroll"><table data-pos-columns="" data-pos-numeric="1 4 5 6" data-pos-center="7" className="inv-table"><thead><tr><th>#</th><th>{t("Product")}</th><th>{t("SKU / Barcode")}</th><th>{t(view==="adjustment"?"Current Stock":"Source Stock")}</th><th>{t(view==="adjustment"?"Adjustment Qty":"Transfer Qty")}</th><th>{t(view==="adjustment"?"New Stock":"Balance After")}</th><th>{t("Action")}</th></tr></thead><tbody>{activeLines.map((l,i)=>{const p=productById(l.id);if(!p)return null;const stock=currentStock(p);const stockError=exceedsStock(l);const quantityError=!validQty(l);const transferLimit=view==="transfer"?transferQuantityLimit(stock,measured(l.id)):undefined;const result=stock===undefined||stockError||quantityError?undefined:stockAfter(stock,l);return <tr key={l.id} className={selectedLine?.id===l.id ? "inv-selected-row" : undefined} onClick={()=>setSelectedLineId(l.id)} onFocus={()=>setSelectedLineId(l.id)}><td>{i+1}</td><td><ProductName token={thumbnailToken} product={p} compact displayName={inventoryDisplayName(p)}/></td><td><strong>{p.id}</strong>{p.barcode&&<small>{p.barcode}</small>}</td><td className="inv-editor-number">{formatQuantity(stock,p.unit)}</td><td className="inv-editor-quantity">{view==="transfer"?<TransferQuantity label={`${t("Transfer Qty")} · ${inventoryDisplayName(p)}`} value={l.qty} measured={measured(l.id)} invalid={quantityError||Boolean(live?.needsConfirmation&&stockError)} limit={transferLimit} locked={posting||!!live?.needsConfirmation} language={language} onChange={qty=>updateLine(l.id,{qty})}/>:<StockQuantity label={`${t("Adjustment Qty")} · ${inventoryDisplayName(p)}`} value={l.qty} measured={measured(l.id)} invalid={stockError||quantityError} onChange={qty=>updateLine(l.id,{qty})}/>}{view==="adjustment" && <small className={l.increase ? "inv-green-text" : "inv-decrease-text"}>{l.increase ? "+" : "−"} {direction(l)}</small>}{stockError&&(view==="adjustment"||!!live?.needsConfirmation)&&<small className="inv-decrease-text" role="status">{t("Exceeds available stock.")}</small>}{quantityError&&(view==="adjustment"||transferLimit!==0)&&<small className="inv-decrease-text" role="status">{t("Invalid quantity")}</small>}</td><td className="inv-editor-number">{formatQuantity(result,p.unit)}</td><td className="inv-editor-delete"><IconButton size="small" color="error" aria-label={language==="SI"?inventoryDisplayName(p)+" ඉවත් කරන්න":"Remove "+p.name} onClick={()=>setActiveLines(old=>old.filter(item=>item.id!==l.id))}><DeleteOutlined/></IconButton></td></tr>})}</tbody></table>{!activeLines.length&&<div className="inv-editor-empty" role="status"><Inventory2Outlined/><strong>{t("No products added")}</strong><span>{t("Search or scan a product to begin.")}</span></div>}</div><footer className="inv-editor-footer"><span>{t("Products added")}: {activeLines.length}</span></footer></section>
  );
  return <div className={"inventory-page"+(view==="overview"?" inventory-overview-page":" inventory-stock-editor")} data-inventory-language={language==="SI"?"si":"en"}>
    {view==="overview"?<>
      <div className="inv-kpis">{[[ "Total Products",overviewProducts.length.toLocaleString(),"green",Inventory2Outlined],["Total Stock Value",money(overviewProducts.reduce((n,p)=>n+p.stock*p.buy,0)),"blue",PaidOutlined],["Low Stock Items",String(overviewProducts.filter(p=>stockStatus(p)==="Low Stock").length),"amber",WarningAmberOutlined],["Out of Stock",String(overviewProducts.filter(p=>stockStatus(p)==="Out of Stock").length),"red",Inventory2Outlined]].map(([label,value,tone,Icon])=>{const MetricIcon=Icon as typeof Inventory2Outlined;return <div className={"inv-kpi "+tone} key={String(label)} title={label==="Total Stock Value" ? (language==="SI" ? "තොග ප්‍රමාණය × සාමාන්‍ය ගැනුම් පිරිවැය" : "Stock quantity × average acquisition cost") : undefined}><div className="inv-kpi-label"><MetricIcon aria-hidden="true"/>{language==="SI" ? ({"Total Products":"මුළු භාණ්ඩ වර්ග","Total Stock Value":"තොග වටිනාකම","Low Stock Items":"අඩු තොග","Out of Stock":"තොග අවසන්"} as Record<string,string>)[String(label)] : String(label)}</div><strong><FinancialAmount value={useBalances&&!scopedRows?"—":String(value)}/></strong></div>})}</div>
      <div className="inv-overview-filters">
      <div className="inv-scope"><BusinessOutlined/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("Business")} value="current" disabled onChange={()=>{}}><option value="current">{(language==="SI"?currentBusiness?.nameSi:undefined) || currentBusiness?.name || t("Business")}</option></PosDropdown></div>
      <div className="inv-scope"><StorefrontOutlined/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("Branch")} value="current" disabled onChange={()=>{}}><option value="current">{(language==="SI"?currentBranch?.nameSi:undefined) || currentBranch?.name || t("Branch")}</option></PosDropdown></div>
      <div className="inv-scope"><WarehouseOutlined/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("Warehouse")} value={overviewWarehouse} disabled={!useBalances&&!(retailPreviewEnabled&&warehouses.length===1)} onChange={e=>{setOverviewWarehouse(e.target.value);setPage(1);setSelected(undefined)}}><option value="all">{t("All Warehouses")}</option>{warehouses.map(w=><option key={w.id} value={w.id}>{t(w.name)}</option>)}</PosDropdown></div>
      <div className="inv-scope"><LayersOutlined/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("Product category")} value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}}>{["All Products",...new Set(products.map(p=>p.category))].map(c=><option key={c} value={c}>{t(c)}</option>)}</PosDropdown></div>
      <div className="inv-scope"><FilterListOutlined/><PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} aria-label={t("Stock availability")} value={stockFilter} onChange={e=>{setStockFilter(e.target.value);setPage(1)}}>{["All","In Stock","Low Stock","Out of Stock"].map(status=><option key={status} value={status}>{t(status==="All"?"All Statuses":status)}</option>)}</PosDropdown></div>
      <button className="inv-overview-refresh" title={t("Refresh")} aria-label={t("Refresh")} onClick={()=>setOverviewRevision(v=>v+1)}><RefreshOutlined/></button></div>
      <div className="inv-overview-grid"><section className="inv-panel inv-catalog"><div className="inv-search-row"><label className="inv-search"><Search/><input ref={inventorySearchRef} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder={t("Search products by name, barcode or SKU...")} /></label><button type="button" className="inv-soft-green inv-search-scan" onClick={()=>{setKeyboardOpen(false);setScanOpen(true)}}><QrCodeScannerOutlined/>{t("Scan (F2)")}</button><button type="button" className="inv-soft-green inv-search-language" onClick={()=>setKeyboardOpen(v=>!v)} aria-pressed={keyboardOpen} aria-label={language==="SI"?"සිංහල යතුරු පුවරුව":"Toggle Sinhala touch keyboard"}>සිංහල</button></div><div className="inv-table-scroll" ref={overviewTableRef}><table data-pos-columns="" data-pos-numeric="3" className="inv-table"><thead><tr><th>{t("Product")}</th><th>{t("SKU / Barcode")}</th><th>{t("Stock")}</th><th>{t("Status")}</th></tr></thead><tbody>{pageRows.map(p=><tr key={p.id} className={chosen?.id===p.id?"inv-selected-row":""} tabIndex={0} onClick={()=>setSelected(p.id)} onDoubleClick={()=>onNavigate("adjustment",p.id)} onKeyDown={event=>{if(event.key==="Enter")onNavigate("adjustment",p.id);else if(event.key===" "){event.preventDefault();setSelected(p.id);}}}><td><ProductName token={thumbnailToken} product={p} compact displayName={inventoryDisplayName(p)}/></td><td className="inv-overview-sku"><span>{p.id}</span>{p.barcode&&<small>{p.barcode}</small>}</td><td>{overviewQuantity(p.stock,p.unit)}</td><td>{overviewStatus(p)}</td></tr>)}</tbody></table>{filtered.length===0&&<p className="inv-empty" role="status">{scopedResult?.error??(useBalances&&!scopedRows?t("Loading stock…"):t("No matching products."))}</p>}</div>
      
      <footer className="inv-table-footer"><span>{language==="SI"?`භාණ්ඩ ${filtered.length} න් ${filtered.length?((currentPage-1)*perPage+1):0}–${Math.min(currentPage*perPage,filtered.length)} පෙන්වයි`:`Showing ${filtered.length?((currentPage-1)*perPage+1):0}–${Math.min(currentPage*perPage,filtered.length)} of ${filtered.length} products`}</span>{pages>1&&<div className="inv-page-navigation"><button aria-label={language==="SI"?"පෙර පිටුව":"Previous page"} disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>‹</button><span className="inv-page-dots" role="img" aria-label={paginationLabel} title={paginationLabel}>{firstVisiblePage>1&&<span className="inv-dot-more" aria-hidden="true">…</span>}{visiblePages.map(value=><span key={value} className={"inv-page-dot"+(value===currentPage?" active":"")} aria-hidden="true"/>)}{firstVisiblePage+visiblePageCount-1<pages&&<span className="inv-dot-more" aria-hidden="true">…</span>}</span><button aria-label={language==="SI"?"ඊළඟ පිටුව":"Next page"} disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>›</button></div>}<label>{t("Rows per page:")} <PosDropdown value={pageSize} onChange={e=>{setPageSize(e.target.value);setPage(1)}}><option value="auto">{language==="SI"?"ස්වයංක්‍රීය":"Auto"}</option><option value="5">5</option><option value="10">10</option><option value="20">20</option></PosDropdown></label></footer></section>
      <div className="inv-overview-side"><aside className="inv-panel inv-detail">{chosen&&<><div className="inv-detail-head"><span className="inv-detail-emoji"><Inventory2Outlined className="inv-thumbnail-fallback" aria-hidden="true"/><ProductThumbnail id={chosen.thumbnailId} token={thumbnailToken} fallback="" style={{width:44,height:44,objectFit:"contain"}} /></span><div><h2>{inventoryDisplayName(chosen)}</h2><p>SKU: {chosen.id}</p>{chosen.barcode&&<p>{language==="SI"?"බාර්කෝඩ්":"Barcode"}: {chosen.barcode}</p>}</div>{overviewStatus(chosen)}</div><div className="inv-detail-tabs">{["Overview","Stock History","Details"].map(tab=><button key={tab} className={detailTab===tab?"selected":""} aria-pressed={detailTab===tab} onClick={()=>setDetailTab(tab)}>{t(tab)}</button>)}</div>{detailTab==="Overview"?<><div className="inv-detail-kpis"><div className="green"><span>{language==="SI"?"පවතින තොගය":t("Current Stock")}</span>{overviewQuantity(chosen.stock,chosen.unit)}</div><div className="amber"><span>{language==="SI"?"නැවත ඇණවුම් මට්ටම":t("Reorder Level")}</span>{overviewQuantity(chosen.reorder,chosen.unit)}</div></div><fieldset className="inv-warehouse-summary"><legend><WarehouseOutlined aria-hidden="true"/>{t("Stock by Warehouse")}</legend>{warehouses.filter(w=>overviewIds.includes(w.id)).map(w=><div key={w.id}><span>{t(w.name)}</span><div className="inv-warehouse-quantity">{overviewQuantity(scopedRows?scopedRows.filter(r=>r.warehouseId===w.id&&r.balance.variantId===chosen.variantId).reduce((n,r)=>n+Number(r.balance.quantity),0):retailPreviewEnabled&&warehouses.length===1?chosen.stock:undefined,chosen.unit)}</div></div>)}{!overviewIds.length&&<p className="inv-muted">{t("No warehouses available")}</p>}{!scopedRows&&!(retailPreviewEnabled&&warehouses.length===1)&&overviewIds.length>0&&<p className="inv-muted" role="status">{t("Warehouse stock unavailable")}</p>}</fieldset></>:detailTab==="Details"?<div className="inv-detail-facts"><dl className="inv-detail-facts-list"><dt>{t("Category")}</dt><dd>{t(chosen.category)}</dd><dt>{t("Unit")}</dt><dd>{overviewUnit(chosen.unit)}</dd></dl><div className="inv-detail-barcode"><span>{language==="SI"?"බාර්කෝඩ්":"Barcode"}</span>{chosen.barcode?.trim()?<><BarcodeDisplay key={chosen.barcode} value={chosen.barcode.trim()} format={inventoryBarcodeFormat(chosen.barcode.trim())} height={54} width={1.5} margin={10} displayValue={false} showDownload={false}/><strong className="inv-detail-barcode-value">{chosen.barcode.trim()}</strong></>:<strong className="inv-detail-barcode-value">{language==="SI"?"බාර්කෝඩ් එකක් එක් කර නැත":"No barcode added"}</strong>}</div></div>:movementList()}</>}{!chosen&&<p className="inv-empty">{t("No product selected")}</p>}</aside><div className="inv-overview-actions"><button type="button" className="inv-soft-green inv-overview-adjust" onClick={()=>onNavigate("adjustment")}><Tune/>{language==="SI"?"තොග සංශෝධනය":t("Stock Adjustment")}</button><button type="button" className="inv-soft-green inv-overview-transfer" onClick={()=>onNavigate("transfer")}><SwapHoriz/>{language==="SI"?"තොග මාරුව":t("Stock Transfer")}</button></div></div></div>
    </>:<>
      <div className="inv-stock-workspace" inert={posting || live?.needsConfirmation}>
      {itemList}
      <div className={"inv-form-top inv-editor-side"+(view==="adjustment"?" inv-adjustment-side":" inv-transfer-side")}><section className="inv-form inv-editor-group"><h2>{view==="adjustment"?<Tune/>:<SwapHoriz/>}{t(view==="adjustment"?"Adjustment Details":"Transfer Details")}</h2>{view==="adjustment"?<>{selectedAdjustment?<div className="inv-editing-product" aria-hidden="true" style={{minHeight:"1.35em"}}/>:<p className="inv-editing-product">{t("Select an item to edit its adjustment.")}</p>}<fieldset className="inv-adjustment-fields" disabled={!selectedAdjustment || posting}><div className="inv-form-grid"><div><label>{t("Adjustment Type *")}</label><div className="inv-choice-row"><button className={selectedAdjustment?.increase?"active":""} aria-pressed={selectedAdjustment?.increase===true} onClick={()=>updateAdjustment({increase:true})}>{t("↑ Increase Stock")}</button><button className={selectedAdjustment?.increase===false?"active":""} aria-pressed={selectedAdjustment?.increase===false} onClick={()=>updateAdjustment({increase:false, reason:selectedAdjustment?.reason==="New Stock Purchase"?defaultAdjustmentReason:selectedAdjustment?.reason})}>{t("↓ Decrease Stock")}</button></div></div><div><label>{t("Adjustment Date *")}</label>{live ? <input readOnly value={liveDate} /> : <input type="datetime-local" defaultValue={localTimestamp.slice(0,16)} />}</div><div><label>{t("Reason *")}</label><PosDropdown className="inv-adjustment-reason" menuFontWeight={language==="SI"?600:undefined} disabled={!selectedAdjustment || posting} value={selectedAdjustment?.reason ?? ""} onChange={e=>updateAdjustment({reason:e.target.value})}>{!selectedAdjustment && <option value="">—</option>}{adjustmentReasons.map(r=><option key={r} value={r}>{t(r)}</option>)}</PosDropdown></div><div><label>{t("Reference No. (Optional)")}</label><input value={selectedAdjustment?.reference ?? ""} onChange={e=>updateAdjustment({reference:e.target.value})}/></div></div><label>{t("Notes (Optional)")}</label><textarea maxLength={250} value={selectedAdjustment?.notes ?? ""} onChange={e=>updateAdjustment({notes:e.target.value})} /><SinglishSuggestions enabled={language==="SI" && Boolean(selectedAdjustment) && !posting} value={selectedAdjustment?.notes ?? ""} maxLength={250} onChange={notes=>updateAdjustment({notes})}/></fieldset></>:<><div className="inv-form-grid"><div><label>{t("Transfer No.")}</label><input readOnly value={live?t("Assigned when posted"):"TRF-"+localTimestamp.slice(0,4)+"-001"}/></div><div><label>{t("Transfer Date *")}</label><input readOnly value={liveDate} /></div><div><label>{t("From Location *")}</label><PosDropdown className="inv-transfer-location" menuFontWeight={language==="SI"?600:undefined} value={from} onChange={e=>{setFrom(e.target.value);setTo(undefined)}}>{warehouses.map(row=><option key={row.id} value={row.id}>{t(row.name)}</option>)}</PosDropdown></div><div><label>{t("To Location *")}</label><PosDropdown className="inv-transfer-location" menuFontWeight={language==="SI"?600:undefined} value={to} onChange={e=>setTo(e.target.value)}>{warehouses.filter(row=>row.id!==from).map(row=><option key={row.id} value={row.id}>{t(row.name)}</option>)}</PosDropdown></div></div>{live && (!to || (from && !sourceBalances)) && <p className="inv-muted" role="status">{!to ? t("A destination warehouse is required.") : (sourceStock?.warehouse===from && sourceStock.error) || t("Loading source stock…")}</p>}<label>{t("Remarks (Optional)")}</label><textarea maxLength={250} value={transferRemarks} onChange={e=>setTransferRemarks(e.target.value)} placeholder={t("Purpose of transfer")}/><SinglishSuggestions enabled={language==="SI"} value={transferRemarks} maxLength={250} onChange={setTransferRemarks}/></>}</section>
      {view==="adjustment"&&<aside className="inv-summary inv-editor-group">
        <h2><ReceiptLongOutlined/>{t("Adjustment Summary")}</h2><div className="inv-adjustment-summary-metrics"><div className="inv-adjustment-metric current"><span>{t("Current Stock")}</span><strong>{summaryProduct?formatQuantity(summaryProduct.stock,summaryProduct.unit):"—"}</strong></div><div className="inv-adjustment-metric next"><span>{t("New Stock")}</span><strong>{selectedAdjustment&&summaryProduct&&validQty(selectedAdjustment)&&!exceedsStock(selectedAdjustment)?formatQuantity(stockAfter(summaryProduct.stock,selectedAdjustment),summaryProduct.unit):"—"}</strong></div></div>
          <div className="inv-summary-line"><span>{t("Product")}</span><strong>{summaryProduct?inventoryDisplayName(summaryProduct):"—"}</strong></div>
          <div className="inv-summary-line">
            <span>{t("Quantity")}</span>
            {selectedAdjustment && summaryProduct ? <strong className={selectedAdjustment.increase ? "inv-green-text" : "inv-decrease-text"}>
              {summaryQuantity(summaryProduct.unit, `${selectedAdjustment.increase ? "+" : "−"}${selectedAdjustment.qty}`)}
              {exceedsStock(selectedAdjustment)&&<small className="inv-summary-stock-range">{t("Exceeds available stock.")}</small>}
            </strong> : <strong>—</strong>}
          </div>
          <div className="inv-summary-line"><span>{t("Adjustment Type")}</span><strong>{selectedAdjustment ? direction(selectedAdjustment) : "—"}</strong></div>
          <div className="inv-summary-line"><span>{t("Reason")}</span><strong>{selectedAdjustment ? t(selectedAdjustment.reason) : "—"}</strong></div>
      </aside>}{view==="transfer"&&<section className="inv-editor-group inv-transfer-history"><h2><ReceiptLongOutlined/>{t("Transfer History")}</h2>{recentTransfers?.entries?.length?<div className="inv-transfer-history-scroll" tabIndex={0} role="region" aria-label={t("Transfer History")}><table data-pos-columns="" data-pos-numeric="4" className="inv-table"><thead><tr><th>{t("Reference")}</th><th>{language==="SI"?"දිනය හා වේලාව":"Date & time"}</th><th>{t("Product")}</th><th>{t("Quantity")}</th></tr></thead><tbody>{recentTransfers.entries.map(row=>{const product=products.find(p=>p.variantId===row.variantId);return <tr key={row.id}><td>{row.document.number}<small>{t(row.movementType==="TRANSFER_OUT"?"Outgoing":"Incoming")}</small></td><td>{stockDateTimeFormat.format(new Date(row.createdAt))}</td><td>{product?inventoryDisplayName(product):row.variantId??"—"}</td><td className="inv-editor-number">{Number(row.quantityDelta)>0?"+":""}{formatQuantity(Number(row.quantityDelta),product?.unit??"")}</td></tr>})}</tbody></table></div>:<div className="inv-transfer-history-empty" role="status"><ReceiptLongOutlined/><span>{recentTransfers?.error??(retailPreviewEnabled||!thumbnailToken||!from?t("Transfer history unavailable"):!recentTransfers?t("Loading transfer history…"):t("No transfers recorded"))}</span></div>}</section>}</div>

      </div>
      <div className={"inv-editor-confirm inv-editor-bottom-actions"+(view==="adjustment"?" inv-adjustment-actions":" inv-transfer-actions")}><button type="button" className="inv-editor-neutral" disabled={posting||!!live?.needsConfirmation} onClick={()=>onNavigate("overview")}><ArrowBack/>{language==="SI"?"ආපසු යන්න":"Back"}</button><button type="button" className="inv-editor-neutral" disabled={!activeLines.length||posting||!!live?.needsConfirmation} onClick={()=>setClearItemsOpen(true)}><DeleteOutlined/>{language==="SI"?"සියල්ල ඉවත් කරන්න":"Clear all"}</button><button ref={applyStockRef} type="button" className="inv-primary" disabled={posting || !!live?.needsConfirmation || invalidDraft || !activeLines.length || (hasStockError && !live?.needsConfirmation) || (view==="transfer" && (!from || !to || from===to || Boolean(live && !sourceBalances && !live.needsConfirmation)))} onClick={() => { void saveStock().then(saved => { if (saved) onStockPosted(); }); }}>{view==="adjustment" ? <CheckCircle/> : <SwapHoriz/>} {view==="adjustment"?(language==="SI"?"තොගය ගලපන්න (F10)":"Adjust stock (F10)"):(language==="SI"?"මාරු කරන්න (F10)":"Transfer (F10)")}</button></div>

    </>}
    <Dialog open={clearItemsOpen} onClose={()=>setClearItemsOpen(false)} maxWidth="xs" fullWidth><DialogTitle>{t(view==="adjustment"?"Clear adjustment items?":"Clear transfer items?")}</DialogTitle><DialogContent>{t("All products will be removed from this draft.")}</DialogContent><DialogActions><Button onClick={()=>setClearItemsOpen(false)}>{t("Cancel")}</Button><Button color="error" onClick={()=>{setActiveLines([]);setSelectedLineId(undefined);setClearItemsOpen(false)}}>{t("Clear Items")}</Button></DialogActions></Dialog>
    <BarcodeScannerDialog open={scanOpen} onClose={()=>setScanOpen(false)} title={t("Scan Product Barcode")} language={language} label={t("Product barcode or SKU")} placeholder={t("Scan or enter product barcode / SKU")} submitLabel={t("Find Product")} onScan={handleInventoryScan}/>
    {keyboardOpen&&<div className="inv-pos-keyboard-overlay"><SinhalaTouchKeyboard value={search} onChange={value=>{setSearch(value);setPage(1)}} inputRef={inventorySearchRef} onDone={()=>setKeyboardOpen(false)} onClose={()=>setKeyboardOpen(false)}/></div>}
    <div className="inv-bottom-wave" aria-hidden="true"/>
  </div>;
}
