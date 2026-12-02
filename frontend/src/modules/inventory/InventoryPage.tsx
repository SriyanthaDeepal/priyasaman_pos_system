import PosDropdown from "../../components/common/PosDropdown";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import { useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Button, Dialog, DialogContent, DialogTitle, IconButton, MenuItem, Select } from "@mui/material";
import BarcodeScanner from "../../components/common/BarcodeScanner/BarcodeScanner";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import { Add, ArrowBack, ArrowForward, CheckCircle, DeleteOutlined, Inventory2Outlined, KeyboardOutlined, Search, SwapHoriz, Tune } from "@mui/icons-material";
import "./InventoryPage.css";

export type InventoryView = "overview" | "adjustment" | "transfer";
export type InventoryProduct = { id: string; name: string; category: string; barcode: string; unit: string; stock: number; buy: number; sell: number; reorder: number; emoji: string; brand?: string; description?: string; maxStock?: number; active?: boolean; images?: string[]; familyId?: string; variantName?: string; supplierOffers?: { id: string; supplier: string; cost: number; preferred: boolean; supplierSku?: string }[] };
export const initialInventory: InventoryProduct[] = [
  {id:"PRD-00127",name:"Basmati Rice 5 kg",category:"Groceries",barcode:"8901234567890",unit:"Bag",stock:72,buy:4500,sell:4900,reorder:20,emoji:"🍚"},
  {id:"PRD-00456",name:"Sunflower Oil 1 L",category:"Groceries",barcode:"8901234567891",unit:"Bottle",stock:48,buy:1300,sell:1450,reorder:20,emoji:"🧴"},
  {id:"PRD-00389",name:"Toothpaste 120 g",category:"Personal Care",barcode:"8901234567892",unit:"Pack",stock:96,buy:320,sell:380,reorder:20,emoji:"🪥"},
  {id:"PRD-00741",name:"Tea 200 g",category:"Beverages",barcode:"8901234567893",unit:"Pack",stock:36,buy:580,sell:640,reorder:40,emoji:"🍵"},
  {id:"PRD-00567",name:"Milk Powder 400 g",category:"Groceries",barcode:"8901234567894",unit:"Pack",stock:15,buy:2100,sell:2350,reorder:20,emoji:"🥛"},
  {id:"PRD-00611",name:"Sugar 1 kg",category:"Groceries",barcode:"8901234567895",unit:"Pack",stock:0,buy:260,sell:280,reorder:20,emoji:"🍬"},
  {id:"PRD-00823",name:"Dish Wash Liquid 500 ml",category:"Household",barcode:"8901234567896",unit:"Bottle",stock:58,buy:580,sell:650,reorder:20,emoji:"🧼"},
  {id:"PRD-00901",name:"Red Rice 5 kg",category:"Groceries",barcode:"8901234570000",unit:"Bag",stock:65,buy:1200,sell:1420,reorder:15,emoji:"🍚",active:true},
  {id:"PRD-00902",name:"Wheat Flour 1 kg",category:"Groceries",barcode:"8901234570001",unit:"Pack",stock:88,buy:185,sell:225,reorder:20,emoji:"🌾",active:true},
  {id:"PRD-00903",name:"Dhal 1 kg",category:"Groceries",barcode:"8901234570002",unit:"Pack",stock:54,buy:310,sell:375,reorder:15,emoji:"🫘",active:true},
  {id:"PRD-00904",name:"Coconut Oil 1 L",category:"Groceries",barcode:"8901234570003",unit:"Bottle",stock:42,buy:780,sell:920,reorder:12,emoji:"🥥",active:true},
  {id:"PRD-00905",name:"Salt 1 kg",category:"Groceries",barcode:"8901234570004",unit:"Pack",stock:110,buy:95,sell:125,reorder:25,emoji:"🧂",active:true},
  {id:"PRD-00906",name:"Chilli Powder 100 g",category:"Groceries",barcode:"8901234570005",unit:"Pack",stock:45,buy:165,sell:215,reorder:12,emoji:"🌶️",active:true},
  {id:"PRD-00907",name:"Curry Powder 100 g",category:"Groceries",barcode:"8901234570006",unit:"Pack",stock:62,buy:140,sell:185,reorder:15,emoji:"🍛",active:true},
  {id:"PRD-00908",name:"Canned Fish 425 g",category:"Groceries",barcode:"8901234570007",unit:"Tin",stock:38,buy:490,sell:575,reorder:10,emoji:"🐟",active:true},
  {id:"PRD-00909",name:"Instant Noodles 80 g",category:"Snacks",barcode:"8901234570008",unit:"Pack",stock:125,buy:105,sell:135,reorder:30,emoji:"🍜",active:true},
  {id:"PRD-00910",name:"Cream Crackers 200 g",category:"Snacks",barcode:"8901234570009",unit:"Pack",stock:77,buy:180,sell:230,reorder:20,emoji:"🍪",active:true},
  {id:"PRD-00911",name:"Chocolate Biscuits 100 g",category:"Snacks",barcode:"8901234570010",unit:"Pack",stock:82,buy:115,sell:155,reorder:20,emoji:"🍫",active:true},
  {id:"PRD-00912",name:"Potato Chips 100 g",category:"Snacks",barcode:"8901234570011",unit:"Pack",stock:29,buy:260,sell:330,reorder:12,emoji:"🥔",active:true},
  {id:"PRD-00913",name:"Bottled Water 1.5 L",category:"Beverages",barcode:"8901234570012",unit:"Bottle",stock:144,buy:95,sell:130,reorder:36,emoji:"💧",active:true},
  {id:"PRD-00914",name:"Orange Juice 1 L",category:"Beverages",barcode:"8901234570013",unit:"Carton",stock:32,buy:440,sell:520,reorder:12,emoji:"🧃",active:true},
  {id:"PRD-00915",name:"Soft Drink 1.5 L",category:"Beverages",barcode:"8901234570014",unit:"Bottle",stock:51,buy:310,sell:380,reorder:15,emoji:"🥤",active:true},
  {id:"PRD-00916",name:"Coffee 100 g",category:"Beverages",barcode:"8901234570015",unit:"Pack",stock:34,buy:490,sell:590,reorder:12,emoji:"☕",active:true},
  {id:"PRD-00917",name:"Laundry Detergent 1 kg",category:"Household",barcode:"8901234570016",unit:"Pack",stock:58,buy:620,sell:740,reorder:15,emoji:"🧺",active:true},
  {id:"PRD-00918",name:"Toilet Cleaner 500 ml",category:"Household",barcode:"8901234570017",unit:"Bottle",stock:40,buy:370,sell:450,reorder:12,emoji:"🧽",active:true},
  {id:"PRD-00919",name:"Floor Cleaner 1 L",category:"Household",barcode:"8901234570018",unit:"Bottle",stock:26,buy:540,sell:640,reorder:10,emoji:"🪣",active:true},
  {id:"PRD-00920",name:"Tissue Box 200 Sheets",category:"Household",barcode:"8901234570019",unit:"Box",stock:91,buy:260,sell:330,reorder:20,emoji:"🧻",active:true},
  {id:"PRD-00921",name:"Bath Soap 100 g",category:"Personal Care",barcode:"8901234570020",unit:"Piece",stock:102,buy:125,sell:165,reorder:25,emoji:"🧼",active:true},
  {id:"PRD-00922",name:"Shampoo 180 ml",category:"Personal Care",barcode:"8901234570021",unit:"Bottle",stock:43,buy:550,sell:680,reorder:12,emoji:"🧴",active:true},
  {id:"PRD-00923",name:"Toothbrush Medium",category:"Personal Care",barcode:"8901234570022",unit:"Piece",stock:73,buy:160,sell:210,reorder:18,emoji:"🪥",active:true},
  {id:"PRD-00924",name:"Hand Wash 250 ml",category:"Personal Care",barcode:"8901234570023",unit:"Bottle",stock:39,buy:320,sell:410,reorder:12,emoji:"🫧",active:true},
  {id:"PRD-00925",name:"Baby Diapers 10 Pack",category:"Personal Care",barcode:"8901234570024",unit:"Pack",stock:23,buy:950,sell:1150,reorder:10,emoji:"👶",active:true},
];
type Props = { language?:"EN"|"SI"; view: InventoryView; onNavigate: (view: InventoryView) => void; products: InventoryProduct[]; setProducts: Dispatch<SetStateAction<InventoryProduct[]>>; onNotice: (message: string) => void };
type Line = { id: string; qty: number; remarks: string };
const stockStatus = (p:InventoryProduct) => p.stock===0?"Out of Stock":p.stock<=p.reorder?"Low Stock":"In Stock";
function ProductName({product}:{product:InventoryProduct}) {return <span className="inv-product-name"><span className="inv-emoji">{product.emoji}</span><strong>{product.name}</strong></span>}
const inventoryTranslations: Record<string,string> = {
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
  "Stock Movement (Demo)": "තොග වෙනස්වීම් (ආදර්ශය)",
  "Movement history will appear when inventory transactions are connected.": "තොග ගනුදෙනු පද්ධතියට සම්බන්ධ කළ පසු තොග වෙනස්වීම් මෙහි පෙන්වනු ඇත.",
  "No persisted stock history is available yet.": "තොග වෙනස්වීම් පිළිබඳ සුරැකි වාර්තා තවම නැත.",
  "▤ Adjustment Details": "▤ තොග යාවත්කාලීන කිරීමේ විස්තර",
  "▤ Transfer Details": "▤ තොග මාරු කිරීමේ විස්තර",
  "Adjustment Type *": "තොග වෙනස් කරන ආකාරය *",
  "↑ Increase Stock": "↑ තොග වැඩි කරන්න",
  "↓ Decrease Stock": "↓ තොග අඩු කරන්න",
  "Adjustment Date *": "යාවත්කාලීන කරන දිනය *",
  "Reason *": "හේතුව *",
  "Stock Count Correction": "ගණන් කළ තොගයට අනුව නිවැරදි කිරීම",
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
export default function InventoryPage({view,onNavigate,products,setProducts,onNotice,language="EN"}:Props){
  const t = (value:string) => language==="SI" ? (inventoryTranslations[value] ?? value) : value;
  const money = (n:number) => (language==="SI"?"රු. ":"Rs. ") + n.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});
  const [search,setSearch]=useState("");
  const [category,setCategory]=useState("All Products");
  const [stockFilter,setStockFilter]=useState("All");
  const [keyboardOpen,setKeyboardOpen]=useState(false);
  const inventorySearchRef=useRef<HTMLInputElement|null>(null);
  const [selected,setSelected]=useState(initialInventory[0].id);
  const [detailTab,setDetailTab]=useState("Overview");
  const [adjustType,setAdjustType]=useState<"increase"|"decrease">("increase");
  const [reason,setReason]=useState("Stock Count Correction");
  const [notes,setNotes]=useState("");
  const [reference,setReference]=useState("ADJ-"+new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10).replaceAll("-","")+"-001");
  const [from,setFrom]=useState("Main Store (Ja-Ela)");
  const [to,setTo]=useState("Branch Store (Gampaha)");
  const [transferRemarks,setTransferRemarks]=useState("");
  const [adjustLines,setAdjustLines]=useState<Line[]>([]);
  const [transferLines,setTransferLines]=useState<Line[]>([]);
  const [addOpen,setAddOpen]=useState(false);
  const [scanOpen,setScanOpen]=useState(false);
  const handleInventoryScan=(code:string)=>{
    const match=products.find(p=>p.barcode===code.trim()||p.id.toLowerCase()===code.trim().toLowerCase());
    if(!match) throw new Error(t("No inventory product matches this barcode or SKU."));
    if(view==="overview"){setCategory("All Products");setStockFilter("All");setSearch(match.barcode);setSelected(match.id);setPage(1);}
    else {setActiveLines(old=>old.some(line=>line.id===match.id)?old:[...old,{id:match.id,qty:1,remarks:""}]);setSearch("");}
    setScanOpen(false);
    onNotice(language==="SI"?match.name+" හමු විය.":match.name+" found.");
  };
  const [addId,setAddId]=useState("");
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(10);
  const activeLines=view==="adjustment"?adjustLines:transferLines;
  const setActiveLines=view==="adjustment"?setAdjustLines:setTransferLines;
  const productById=(id:string)=>products.find(p=>p.id===id);
  const measured=(id:string)=>/^(kg|litre|liter|gram|g|l|ml)$/i.test(productById(id)?.unit??"");
  const validQty=(line:Line)=>Boolean(productById(line.id))&&Number.isFinite(line.qty)&&line.qty>0&&(measured(line.id)?Math.abs(line.qty*1000-Math.round(line.qty*1000))<1e-7:Number.isInteger(line.qty));
  const updateLine=(id:string,patch:Partial<Line>)=>setActiveLines(old=>old.map(line=>line.id===id?{...line,...patch}:line));
  const addLine=()=>{if(!addId)return;setActiveLines(old=>old.some(line=>line.id===addId)?old:[...old,{id:addId,qty:1,remarks:""}]);setAddOpen(false);setAddId("");};
  const filtered=useMemo(()=>products.filter(p=>(category==="All Products"||p.category===category)&&(stockFilter==="All"||stockStatus(p)===stockFilter)&&((p.name+" "+p.id+" "+p.barcode).toLowerCase().includes(search.toLowerCase())||(language==="SI"&&matchesSinglish(search,p.name)))),[products,category,stockFilter,search,language]);
  const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
  const chosen=productById(selected)??products[0];
  const totalQty=activeLines.reduce((sum,l)=>sum+l.qty,0);
  const commitAdjustment=()=>{
    if(!reason||!activeLines.length||activeLines.some(l=>!validQty(l)||(adjustType==="decrease"&&l.qty>(productById(l.id)?.stock??0)))){onNotice(t("Check adjustment quantities, available stock and reason."));return;}
    setProducts(old=>old.map(p=>{const l=activeLines.find(item=>item.id===p.id);return l?{...p,stock:Math.round((p.stock+(adjustType==="increase"?l.qty:-l.qty))*1000)/1000}:p;}));
    setAdjustLines([]);setNotes("");onNotice(t("Stock adjustment applied to demo inventory."));
    onNavigate("overview");
  };
  const commitTransfer=()=>{
    if(from===to||!activeLines.length||activeLines.some(l=>!validQty(l)||l.qty>(productById(l.id)?.stock??0))){onNotice(t("Choose different locations and valid quantities within available stock."));return;}
    // This demo represents stock at the source location only. Destination balances require location-specific backend inventory.
    setProducts(old=>old.map(p=>{const l=activeLines.find(item=>item.id===p.id);return l?{...p,stock:Math.round((p.stock-l.qty)*1000)/1000}:p;}));
    setTransferLines([]);onNotice(t("Demo source stock updated. Destination ledger requires backend integration."));onNavigate("overview");
  };
  const heading=view==="overview"?"Inventory Management":view==="adjustment"?"Stock Adjustment":"Stock Transfer";
  return <div className={"inventory-page"+(view==="overview"?" inventory-overview-page":"")}>
    <header className="inv-heading"><div className="inv-heading-title"><span className="inv-heading-icon">{view==="overview"?<Inventory2Outlined/>:view==="adjustment"?<Tune/>:<SwapHoriz/>}</span><div><h1>{t(heading)}</h1><p>{t(view==="overview"?"Track stock levels, manage adjustments, and monitor inventory movement.":view==="adjustment"?"Increase or decrease stock quantity with a valid reason.":"Move stock between stores or warehouses.")}</p></div></div><div className="inv-heading-actions">{view!=="overview"&&<button onClick={()=>onNavigate("overview")}><ArrowBack/> {t("Back to Inventory")}</button>}</div></header>
    {view==="overview"?<>
      <div className="inv-kpis"><div className="inv-kpi green"><span>📦</span><div>{t("Total Products")}<strong>{products.length.toLocaleString()}</strong></div></div><div className="inv-kpi blue"><span>🔷</span><div>{t("Total Stock Value")}<strong>{money(products.reduce((n,p)=>n+p.stock*p.buy,0))}</strong></div></div><div className="inv-kpi amber"><span>⚠️</span><div>{t("Low Stock Items")}<strong>{products.filter(p=>p.stock>0&&p.stock<=p.reorder).length}</strong></div></div><div className="inv-kpi red"><span>📦</span><div>{t("Out of Stock")}<strong>{products.filter(p=>p.stock===0).length}</strong></div></div></div>
      <div className="inv-overview-grid"><section className="inv-panel inv-catalog"><div className="inv-filter-row"><label className="inv-category-select"><span>{t("Category")}</span><PosDropdown aria-label={t("Product category")} value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}}>{["All Products","Groceries","Beverages","Household","Personal Care","Snacks","Others"].map(c=><option key={c} value={c}>{t(c)}</option>)}</PosDropdown></label><div className="inv-stock-filters" role="group" aria-label={t("Stock availability")}>{["In Stock","Low Stock","Out of Stock"].map(status=><button key={status} type="button" className={stockFilter===status?"selected "+status.toLowerCase().replaceAll(" ","-"):""} aria-pressed={stockFilter===status} onClick={()=>{setStockFilter(old=>old===status?"All":status);setPage(1)}}>{t(status)}</button>)}</div></div><div className="inv-search-row"><label className="inv-search"><Search/><input ref={inventorySearchRef} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder={t("Search products by name, barcode or SKU...")} /></label><button type="button" className={"inv-soft-green inv-keyboard-toggle"+(keyboardOpen?" selected":"")} onClick={()=>setKeyboardOpen(v=>!v)} aria-expanded={keyboardOpen}><KeyboardOutlined/> {t("Keyboard")}</button><button type="button" className="inv-soft-green" onClick={()=>setScanOpen(true)}>{t("▣ Scan (F2)")}</button></div><div className="inv-table-scroll"><table className="inv-table"><thead><tr><th>{t("Product")}</th><th>{t("SKU / Barcode")}</th><th>{t("Category")}</th><th>{t("Stock")}</th><th>{t("Unit")}</th><th>{t("Buy Price")}</th><th>{t("Sell Price")}</th><th>{t("Status")}</th></tr></thead><tbody>{filtered.slice((page-1)*pageSize,page*pageSize).map(p=><tr key={p.id} className={selected===p.id?"inv-selected-row":""} onClick={()=>setSelected(p.id)}><td><ProductName product={p}/></td><td><strong>{p.id}</strong><small>{p.barcode}</small></td><td>{t(p.category)}</td><td><span className={"inv-stock "+(p.stock===0?"red":p.stock<=p.reorder?"amber":"green")}>{p.stock}</span></td><td>{t(p.unit)}</td><td>{money(p.buy)}</td><td>{money(p.sell)}</td><td><span className={"inv-status "+(p.stock===0?"red":p.stock<=p.reorder?"amber":"green")}>{t(stockStatus(p))}</span></td></tr>)}</tbody></table>{filtered.length===0&&<p className="inv-empty">{t("No matching products.")}</p>}</div>
      
      <footer className="inv-table-footer"><span>{language==="SI"?`භාණ්ඩ ${filtered.length} න් ${filtered.length?((page-1)*pageSize+1):0}–${Math.min(page*pageSize,filtered.length)} පෙන්වයි`:`Showing ${filtered.length?((page-1)*pageSize+1):0}–${Math.min(page*pageSize,filtered.length)} of ${filtered.length} products`}</span><div><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>‹</button><span>{page} / {pages}</span><button disabled={page===pages} onClick={()=>setPage(p=>p+1)}>›</button></div><label>{t("Rows per page:")} <PosDropdown value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1)}}><option>5</option><option>10</option><option>20</option></PosDropdown></label></footer></section>
      <aside className="inv-panel inv-detail">{chosen&&<><div className="inv-detail-head"><span className="inv-detail-emoji">{chosen.emoji}</span><div><h2>{chosen.name}</h2><p>SKU: {chosen.id}</p><p>{language==="SI"?"බාර්කෝඩ්":"Barcode"}: {chosen.barcode}</p></div><span className={"inv-status "+(chosen.stock===0?"red":chosen.stock<=chosen.reorder?"amber":"green")}>{t(stockStatus(chosen))}</span></div><div className="inv-detail-tabs">{["Overview","Stock History","Details"].map(tab=><button key={tab} className={detailTab===tab?"selected":""} onClick={()=>setDetailTab(tab)}>{t(tab)}</button>)}</div>{detailTab==="Overview"?<><div className="inv-detail-kpis"><div className="green">{t("Current Stock")}<strong>{chosen.stock} {t(chosen.unit)}</strong></div><div className="amber">{t("Reorder Level")}<strong>{chosen.reorder} {t(chosen.unit)}</strong></div><div className="blue">{t("Buy Price")}<strong>{money(chosen.buy)}</strong></div><div className="purple">{t("Sell Price")}<strong>{money(chosen.sell)}</strong></div></div><h3>{t("Stock Movement (Demo)")}</h3><p className="inv-muted">{t("Movement history will appear when inventory transactions are connected.")}</p></>:detailTab==="Details"?<div className="inv-detail-facts"><p>{t("Category")}: {t(chosen.category)}</p><p>{language==="SI"?"බාර්කෝඩ්":"Barcode"}: {chosen.barcode}</p><p>{t("Unit")}: {t(chosen.unit)}</p></div>:<p className="inv-muted">{t("No persisted stock history is available yet.")}</p>}</>}</aside></div>
    </>:<>
      <div className="inv-form-top"><section className="inv-panel inv-form"><h2>{t(view==="adjustment"?"▤ Adjustment Details":"▤ Transfer Details")}</h2>{view==="adjustment"?<><div className="inv-form-grid"><div><label>{t("Adjustment Type *")}</label><div className="inv-choice-row"><button className={adjustType==="increase"?"active":""} onClick={()=>setAdjustType("increase")}>{t("↑ Increase Stock")}</button><button className={adjustType==="decrease"?"active":""} onClick={()=>setAdjustType("decrease")}>{t("↓ Decrease Stock")}</button></div></div><div><label>{t("Adjustment Date *")}</label><input type="datetime-local" defaultValue={new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)} /></div><div><label>{t("Reason *")}</label><PosDropdown value={reason} onChange={e=>setReason(e.target.value)}>{["Stock Count Correction","Damaged Goods","Expired Goods","Supplier Correction","Other"].map(r=><option key={r} value={r}>{t(r)}</option>)}</PosDropdown></div><div><label>{t("Reference No. (Optional)")}</label><input value={reference} onChange={e=>setReference(e.target.value)}/></div></div><label>{t("Notes (Optional)")}</label><textarea maxLength={250} value={notes} onChange={e=>setNotes(e.target.value)} placeholder={t("Reason or details for this adjustment")}/><SinglishSuggestions enabled={language==="SI"} value={notes} maxLength={250} onChange={setNotes}/></>:<><div className="inv-form-grid"><div><label>{t("Transfer No.")}</label><input readOnly value={"TRF-"+new Date().getFullYear()+"-001"}/></div><div><label>{t("Transfer Date *")}</label><input type="date" defaultValue={new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)}/></div><div><label>{t("From Location *")}</label><PosDropdown value={from} onChange={e=>setFrom(e.target.value)}><option value="Main Store (Ja-Ela)">{t("Main Store (Ja-Ela)")}</option><option value="Branch Store (Gampaha)">{t("Branch Store (Gampaha)")}</option></PosDropdown></div><div><label>{t("To Location *")}</label><PosDropdown value={to} onChange={e=>setTo(e.target.value)}><option value="Branch Store (Gampaha)">{t("Branch Store (Gampaha)")}</option><option value="Main Store (Ja-Ela)">{t("Main Store (Ja-Ela)")}</option></PosDropdown></div></div><label>{t("Remarks (Optional)")}</label><textarea maxLength={250} value={transferRemarks} onChange={e=>setTransferRemarks(e.target.value)} placeholder={t("Purpose of transfer")}/><SinglishSuggestions enabled={language==="SI"} value={transferRemarks} maxLength={250} onChange={setTransferRemarks}/></>}</section>
      <aside className="inv-panel inv-summary"><h2>{t(view==="adjustment"?"▥ Adjustment Summary":"▥ Transfer Summary")}</h2>{view==="transfer"&&<div className="inv-route"><div>🏬<strong>{t(from.split(" (")[0])}</strong></div><ArrowForward/><div>🏪<strong>{t(to.split(" (")[0])}</strong></div></div>}<div className="inv-summary-line"><span>{t(view==="adjustment"?"Products":"Total Items")}</span><strong>{activeLines.length}</strong></div><div className="inv-summary-line"><span>{t(view==="adjustment"?"Total Quantity Change":"Total Transfer Quantity")}</span><strong className="inv-green-text">{view==="adjustment"?(adjustType==="increase"?"+":"−"):""}{totalQty}</strong></div>{view==="adjustment"&&<><div className="inv-summary-line"><span>{t("Adjustment Type")}</span><strong>{t(adjustType==="increase"?"Increase Stock":"Decrease Stock")}</strong></div><div className="inv-summary-line"><span>{t("Reason")}</span><strong>{t(reason)}</strong></div></>}</aside></div>
      <section className="inv-panel inv-lines"><div className="inv-lines-head"><h2>{t(view==="adjustment"?"▣ Products":"▣ Transfer Items")} ({activeLines.length})</h2><label className="inv-search"><Search/><input placeholder={t("Search product by name, SKU or barcode...")} value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="inv-soft-green" onClick={()=>setAddOpen(true)}><Add/> {language==="SI"?"භාණ්ඩයක් එක් කරන්න":view==="adjustment"?"Add Product":"Add Item"} (F2)</button></div><div className="inv-table-scroll"><table className="inv-table"><thead><tr><th>#</th><th>{t("Product")}</th><th>{t("SKU / Barcode")}</th><th>{t("Current Stock")}</th><th>{t(view==="adjustment"?"Adjustment Qty":"Transfer Qty")}</th><th>{t(view==="adjustment"?"New Stock":"Balance After")}</th>{view==="adjustment"&&<th>{t("Remarks")}</th>}<th>{t("Action")}</th></tr></thead><tbody>{activeLines.filter(l=>{const p=productById(l.id);return p&&((p.name+" "+p.id+" "+p.barcode).toLowerCase().includes(search.toLowerCase())||(language==="SI"&&matchesSinglish(search,p.name)))}).map((l,i)=>{const p=productById(l.id);if(!p)return null;const result=p.stock+(view==="adjustment"?(adjustType==="increase"?l.qty:-l.qty):-l.qty);return <tr key={l.id}><td>{i+1}</td><td><ProductName product={p}/></td><td><strong>{p.id}</strong><small>{p.barcode}</small></td><td><span className="inv-stock green">{p.stock}</span></td><td><div className="inv-qty"><button onClick={()=>updateLine(l.id,{qty:Math.max(measured(l.id)?0.001:1,Math.round((l.qty-(measured(l.id)?0.25:1))*1000)/1000)})}>−</button><input type="number" min={measured(l.id)?0.001:1} step={measured(l.id)?0.001:1} value={l.qty} onChange={e=>updateLine(l.id,{qty:Number(e.target.value)})}/><button onClick={()=>updateLine(l.id,{qty:Math.round((l.qty+(measured(l.id)?0.25:1))*1000)/1000})}>+</button></div></td><td><span className={"inv-stock "+(result<0?"red":"green")}>{result}</span></td>{view==="adjustment"&&<td><input className="inv-remark" value={l.remarks} onChange={e=>updateLine(l.id,{remarks:e.target.value})} placeholder={t("Optional remark")}/><SinglishSuggestions enabled={language==="SI"} value={l.remarks} onChange={v=>updateLine(l.id,{remarks:v})}/></td>}<td><IconButton color="error" aria-label={language==="SI"?p.name+" ඉවත් කරන්න":"Remove "+p.name} onClick={()=>setActiveLines(old=>old.filter(item=>item.id!==l.id))}><DeleteOutlined/></IconButton></td></tr>})}</tbody></table>{!activeLines.length&&<p className="inv-empty">{language==="SI"?"භාණ්ඩ එක් කර නැත. ආරම්භ කිරීමට භාණ්ඩයක් එක් කරන්න.":`No products added. Use Add ${view==="adjustment"?"Product":"Item"} to begin.`}</p>}</div></section>
      <div className="inv-bottom-actions"><button onClick={()=>onNavigate("overview")}>{t("✕ Cancel")}</button><button className="inv-primary" onClick={view==="adjustment"?commitAdjustment:commitTransfer}>{view==="adjustment"?<CheckCircle/>:<SwapHoriz/>}{t(view==="adjustment"?"Apply Adjustment (F10)":"Transfer Stock (F10)")}</button></div>
      {addOpen&&<div className="inv-modal-shade" onClick={()=>setAddOpen(false)}><div className="inv-modal" onClick={e=>e.stopPropagation()}><h2>{t("Add Product")}</h2><p>{language==="SI"?"මෙම තොග වෙනස් කිරීම සඳහා භාණ්ඩයක් තෝරන්න.":`Select a product to include in this ${view==="adjustment"?"adjustment":"transfer"}.`}</p><Select fullWidth size="small" displayEmpty value={addId} onChange={e=>setAddId(e.target.value)}><MenuItem value="" disabled>{t("Select product")}</MenuItem>{products.filter(p=>!activeLines.some(l=>l.id===p.id)).map(p=><MenuItem key={p.id} value={p.id}>{p.name} — {p.stock} {language==="SI"?"ඇත":"available"}</MenuItem>)}</Select><div className="inv-modal-actions"><Button onClick={()=>setAddOpen(false)}>{t("Cancel")}</Button><Button variant="contained" disabled={!addId} onClick={addLine}>{t("Add Product")}</Button></div></div></div>}
    </>}
    <Dialog open={scanOpen} onClose={()=>setScanOpen(false)} fullWidth maxWidth="sm" aria-labelledby="inventory-scanner-title"><DialogTitle id="inventory-scanner-title" sx={{fontWeight:800}}>{t("Scan Product Barcode")}</DialogTitle><DialogContent dividers><BarcodeScanner compact language={language} label={t("Product barcode or SKU")} placeholder={t("Scan or enter product barcode / SKU")} submitLabel={t("Find Product")} onScan={handleInventoryScan}/></DialogContent></Dialog>
    {view==="overview"&&keyboardOpen&&<div className="inv-pos-keyboard-overlay"><SinhalaTouchKeyboard value={search} onChange={value=>{setSearch(value);setPage(1)}} inputRef={inventorySearchRef} onClose={()=>setKeyboardOpen(false)}/></div>}
    <div className="inv-bottom-wave" aria-hidden="true"/>
  </div>;
}
