import PosDropdown from "../../components/common/PosDropdown";
import { productText } from "./productTranslations";
import { categoryOptions, nextPlu, pluRange, formatPlu, validPlu } from "./pluTemplate";
import ProductCategorySelector from "./ProductCategorySelector";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction, ChangeEvent } from "react";
import { Add, ArrowBack, CheckCircleOutlined, DeleteOutlined, ContentCopy, QrCodeScanner, KeyboardOutlined, SaveOutlined, UploadFileOutlined, Search, Inventory2Outlined, EditOutlined, WarningAmberOutlined } from "@mui/icons-material";
import { Dialog, DialogContent, DialogTitle, DialogActions, Switch } from "@mui/material";
import * as XLSX from "xlsx";
import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import AppSnackbar from "../../components/common/AppSnackbar";
import PricingRules from "./PricingRules";
import ConfirmDialog from "../../components/common/ConfirmDialog/ConfirmDialog";
import BarcodeDisplay from "../../components/common/BarcodeDisplay/BarcodeDisplay";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import { matchesSinglish } from "../pos/singlishSearch";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import type { InventoryProduct } from "../inventory/InventoryPage";
import type { ProductOptions } from "./productApi";
import "./BulkProductsPage.css";

type Props={language?:"EN"|"SI";products:InventoryProduct[];setProducts:Dispatch<SetStateAction<InventoryProduct[]>>;onBack:()=>void;onNotice:(message:string)=>void;persist?:(rows:InventoryProduct[])=>Promise<void>;reference?:ProductOptions};
const isValidEan13=(value:string):boolean=>{if(!/^\d{13}$/.test(value))return false;let sum=0;for(let i=0;i<12;i++)sum+=Number(value[i])*(i%2===0?1:3);return (10-sum%10)%10===Number(value[12]);};

type ImportRow=Record<string,unknown>;
const normalizeColumn=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,"");
const importAliases:Record<string,string[]>={
 name:["productname","name","itemname","product","item","descriptionofgoods","itemdescription","stockname","stockdescription","productdescription","producttitle","itemtitle","particulars"],
 id:["sku","productsku","productcode","itemcode","stockcode"],
 barcode:["barcode","barcodenumber","ean","ean13","gtin","upc","barcodeno","itembarcode","productbarcode"],
 category:["category","productcategory","group"],
 brand:["brand","brandname"],
 supplier:["supplier","suppliername","vendor"],
 description:["description","details","productdescription"],
 variantName:["variant","variantname","size","productvariant"],
 unit:["unit","uom","unitofmeasure","measurementunit"],
 buy:["buy","buyingprice","purchaseprice","costprice","unitcost","cost","purchasecost","buyprice","averagecost","avgcost"],
 wholesale:["wholesale","wholesaleprice","tradeprice","bulkprice"],
 sell:["sell","sellingprice","saleprice","retailprice","price","unitprice","mrp","salesprice","sellingrate","rate"],
 stock:["stock","currentstock","quantity","qty","openingstock","stockquantity","onhand","qtyonhand","availableqty","balanceqty","stockonhand"],
 reorder:["reorder","reorderlevel","minimumstock","minstock","reorderpoint"],
 maxStock:["maxstock","maximumstock","stocklimit"],
 active:["status","active","productstatus"]
};
const mappedImportRow=(row:ImportRow)=>{
 const entries=Object.entries(row).map(([k,v])=>[normalizeColumn(k),v] as const);
 const get=(key:string):unknown=>{const aliases=importAliases[key]||[];return entries.find(([column])=>aliases.includes(column))?.[1];};
 const str=(key:string)=>String(get(key)??"").trim();
 const num=(key:string,defaultValue:number)=>{const raw=get(key);if(raw===undefined||raw===null||String(raw).trim()==="")return defaultValue;const n=Number(String(raw).replace(/[,\s]|Rs\.?/gi,""));return Number.isFinite(n)?n:NaN;};
 return {get,str,num};
};
const legacyCategories=["Groceries","Beverages","Household","Personal Care","Snacks","Others"];
const units=["Pack","Bag","Bottle","Piece","Box","Kg","Litre","Gram","Carton","Dozen","Tin"];
const makeSku=(products:InventoryProduct[],drafts:InventoryProduct[])=>"PRD-"+String(Math.max(0,...[...products,...drafts].map(p=>Number(p.id.replace(/^PRD-/,""))||0))+1).padStart(5,"0");
const fresh=(products:InventoryProduct[],drafts:InventoryProduct[]):InventoryProduct=>({id:makeSku(products,drafts),name:"",category:"",barcode:"",unit:"Pack",stock:0,buy:0,sell:0,reorder:10,maxStock:0,brand:"",description:"",variantName:"",emoji:"📦",active:true,images:[],supplierOffers:[]});
const mandatoryIssues=(p:InventoryProduct):Record<string,string>=>{
 const issues:Record<string,string>={};
 if(!p.name.trim())issues.name="Product name is required";
 if(!p.category.trim())issues.category="Category is required";
 if(!p.unit.trim())issues.unit="Unit is required";
 for(const [key,label] of [["buy","Buying price"],["sell","Selling price"],["stock","Current stock"],["reorder","Reorder level"]] as const){
  if(!Number.isFinite(p[key]))issues[key]=label+" is missing or invalid";
  else if(p[key]<0)issues[key]=label+" cannot be negative";
 }
 if(p.wholesale!==undefined&&(!Number.isFinite(p.wholesale)||p.wholesale<0))issues.wholesale="Wholesale price is invalid";
 if(p.maxStock!==undefined&&(!Number.isFinite(p.maxStock)||p.maxStock<0))issues.maxStock="Maximum stock is invalid";
 return issues;
};
const validate=(p:InventoryProduct,others:InventoryProduct[])=>{
 const issues=Object.values(mandatoryIssues(p));
 if(!p.id.trim())issues.push("SKU is required");
 else if(others.some(x=>x.id===p.id))issues.push("SKU is already used by another product");
 if(p.generatedPlu&&!validPlu(p.category,p.barcode.trim()))issues.push("Internal barcode is outside the selected category range.");
 if(p.barcode.trim()){
  const conflict=others.find(x=>x.barcode.trim()===p.barcode.trim());
  if(conflict)issues.push("Barcode belongs to another product: "+(conflict.name||conflict.id)+" ("+conflict.id+")");
 }
 if(Number.isFinite(p.maxStock??0)&&(p.maxStock??0)<0)issues.push("Maximum stock cannot be negative");
 return issues.join("; ");
};
export default function BulkProductsPage({products,setProducts,onBack,onNotice,language="EN",persist,reference}:Props){
 const t=(value:string)=>productText(language,value);
 const issueText=(value:string)=>{if(language!=="SI")return value;return value.split("; ").map(part=>{const fields:Record<string,string>={"Buying price":"ගැනුම් මිල","Selling price":"විකුණුම් මිල","Current stock":"දැනට ඇති තොගය","Reorder level":"නැවත ඇණවුම් මට්ටම"};for(const [en,si] of Object.entries(fields)){if(part===en+" is missing or invalid")return si+" ඇතුළත් කර නැත හෝ වැරදියි";if(part===en+" cannot be negative")return si+" ඍණ අගයක් විය නොහැක";}if(part.startsWith("Barcode belongs to another product: "))return "මෙම බාර්කෝඩ් එක වෙනත් භාණ්ඩයකට ලබා දී ඇත: "+part.slice("Barcode belongs to another product: ".length);return t(part);}).join("; ");};

 const [drafts,setDrafts]=useState<InventoryProduct[]>([]);
 const [wizard,setWizard]=useState<InventoryProduct|null>(null);
 const categories=categoryOptions(reference?.categories,[...legacyCategories,...products.map(p=>p.category)]);
 const selectedRange=pluRange(wizard?.category??"");
 const [editingIndex,setEditingIndex]=useState<number|null>(null);
 const [filter,setFilter]=useState("all"),[page,setPage]=useState(0),[size,setSize]=useState("auto"),[autoSize,setAutoSize]=useState(10);
 const [confirm,setConfirm]=useState<"back"|"remove"|"close"|null>(null);
 const [searchKeyboard,setSearchKeyboard]=useState(false);
 const [keyboardField,setKeyboardField]=useState<"name"|"brand"|"variantName"|"barcode">("name");
 const searchRef=useRef<HTMLInputElement>(null),tableRef=useRef<HTMLDivElement>(null);
 const [error,setError]=useState("");
 const [selected,setSelected]=useState<number[]>([]);
 const [review,setReview]=useState(false);
 const [keyboard,setKeyboard]=useState(false);
 const [scanner,setScanner]=useState(false);
 const [query,setQuery]=useState("");
 const fileRef=useRef<HTMLInputElement>(null);
 const importRef=useRef<HTMLInputElement>(null);
 const [importing,setImporting]=useState(false);
 const [clearConfirmOpen,setClearConfirmOpen]=useState(false);
 const inputRef=useRef<HTMLInputElement>(null);
 const suppliers=useMemo(()=>Array.from(new Set([...(reference?.suppliers ?? []), ...products.flatMap(p=>(p.supplierOffers||[]).map(x=>x.supplier))].filter(Boolean))),[products, reference]);
 const currentSupplier=wizard?.supplierOffers?.find(x=>x.preferred)?.supplier||"";
 const setField=<K extends keyof InventoryProduct>(key:K,value:InventoryProduct[K])=>setWizard(p=>p?{...p,[key]:value,...(key==="barcode"&&value!==p.barcode?{generatedPlu:false}:{}),...(key==="category"&&p.generatedPlu&&!validPlu(String(value),p.barcode)?{barcode:"",generatedPlu:false}:{})}:p);
 const open=(index?:number)=>{setWizard(index===undefined?fresh(products,drafts):{...drafts[index],images:[...(drafts[index].images||[])]});setEditingIndex(index??null);setError("");setKeyboard(false);setReview(false)};
 const finish=(again=false)=>{if(!wizard)return;const issue=validate(wizard,[...products,...drafts.filter((_,i)=>i!==editingIndex)]);if(editingIndex===null&&issue){setError(issue);return;}const rows=editingIndex===null?[...drafts,wizard]:drafts.map((p,i)=>i===editingIndex?wizard:p);setDrafts(rows);setWizard(again?fresh(products,rows):null);setEditingIndex(null);setKeyboard(false);setError("");setReview(false);setPage(0);};
 const generateBarcode=()=>{if(!wizard||wizard.barcode.trim())return;const used=[...(reference?.occupiedPlu??[]),...products.flatMap(p=>[p.barcode,p.id]),...drafts.filter((_,i)=>i!==editingIndex).flatMap(p=>[p.barcode,p.id]),wizard.id];try{const code=nextPlu(wizard.category,used);setWizard(p=>p?{...p,barcode:code,generatedPlu:true}:p);setError("");setKeyboard(false);}catch(error){setError(t(error instanceof Error?error.message:"Unable to generate a unique barcode. Please try again."));}};

 const importData=async(event:ChangeEvent<HTMLInputElement>)=>{
  const file=event.target.files?.[0];
  event.target.value="";
  if(!file)return;
  if(!/\.(xlsx|xls|csv)$/i.test(file.name)){onNotice(t("Choose a spreadsheet file (Excel or CSV)."));return;}
  setImporting(true);
  try{
   const workbook=XLSX.read(await file.arrayBuffer(),{type:"array",raw:false});
   const sheet=workbook.Sheets[workbook.SheetNames[0]];
   if(!sheet)throw new Error("The file contains no readable sheet.");
   const rows=XLSX.utils.sheet_to_json<ImportRow>(sheet,{defval:"",raw:false});
   if(!rows.length)throw new Error("No product rows were found.");
   const keys=Object.keys(rows[0]).map(normalizeColumn);
   if(!keys.some(k=>importAliases.name.includes(k)))throw new Error("Could not identify a Product Name column. Add a Product Name or Name heading and try again.");
   const occupied=[...products,...drafts];
   const imported:InventoryProduct[]=[];
   let nextId=Math.max(0,...occupied.map(p=>Number(p.id.replace(/^PRD-/,""))||0));
   for(const row of rows){
    if(Object.values(row).every(v=>String(v??"").trim()===""))continue;
    const m=mappedImportRow(row);
    const requestedSku=m.str("id");
    const usedIds=new Set([...occupied,...imported].map(p=>p.id));
    let sku=requestedSku;
    if(!sku){do{sku="PRD-"+String(++nextId).padStart(5,"0");}while(usedIds.has(sku));}
    const supplier=m.str("supplier");
    const status=m.str("active").toLowerCase();
    imported.push({
     ...fresh(products,[...drafts,...imported]),
     id:sku,
     name:m.str("name"),
     barcode:m.str("barcode"),
     category:m.str("category"),
     brand:m.str("brand"),
     description:m.str("description"),
     variantName:m.str("variantName")==="Default"?"":m.str("variantName"),
     unit:m.str("unit"),
     buy:m.num("buy",NaN),
     sell:m.num("sell",NaN),
     wholesale:m.str("wholesale")?m.num("wholesale",NaN):undefined,
     stock:m.num("stock",NaN),
     reorder:m.num("reorder",NaN),
     maxStock:m.num("maxStock",0),
     active:!["inactive","disabled","false","no","0"].includes(status),
     supplierOffers:supplier?[{id:"import-"+imported.length,supplier,cost:m.num("buy",0),preferred:true}]:[]
    });
   }
   if(!imported.length)throw new Error("No non-empty product rows were found.");
   setDrafts(old=>[...old,...imported]);
   setReview(true);
   setSelected([]);
   const combined=[...drafts,...imported];
   const invalid=combined.filter((p,i)=>validate(p,[...products,...combined.filter((_,j)=>j!==i)])).length;
   onNotice(language==="SI"?`භාණ්ඩ ${imported.length}ක් ලැයිස්තුවට එක් කරන ලදී. ${invalid?`සුරැකීමට පෙර භාණ්ඩ ${invalid}ක විස්තර නිවැරදි කරන්න.`:"සුරැකීමට පෙර භාණ්ඩ විස්තර පරීක්ෂා කරන්න."}`:imported.length+" products imported into drafts. "+(invalid?invalid+" rows need correction before saving.":"Review the products before saving."));
  }catch(err){onNotice(t(err instanceof Error?err.message:"Could not read this spreadsheet. Please check the file and try again."));}
  finally{setImporting(false);}
 };
 const upload=(e:ChangeEvent<HTMLInputElement>)=>{const files=Array.from(e.target.files||[]);const available=5-(wizard?.images?.length||0);if(files.length>available||files.some(f=>!f.type.startsWith("image/")||f.size>2*1024*1024)){setError(t("Use up to five images, each under 2 MB."));return;}files.forEach(f=>{const reader=new FileReader();reader.onload=()=>{if(typeof reader.result==="string")setWizard(p=>p?{...p,imagesChanged:true,images:[...(p.images||[]),reader.result as string]}:p)};reader.readAsDataURL(f)});e.target.value="";};
 const errors=drafts.map((p,i)=>validate(p,[...products,...drafts.filter((_,j)=>j!==i)]));
 const valid=errors.every(x=>!x);
 const [saving,setSaving]=useState(false);
 const saveAll=async()=>{
  if(saving||importing)return;
  if(!drafts.length){onNotice(t("Add at least one product first."));return;}
  setReview(true);
  if(!valid){onNotice(t("Correct the highlighted rows before saving."));return;}
  setSaving(true);
  try {
   if(persist) await persist(drafts);
   else setProducts(old=>[...old,...drafts.map(p=>({...p,generatedPlu:false}))]);
   onNotice(language==="SI"?`භාණ්ඩ ${drafts.length}ක් තොගයට එක් කරන ලදී.`:drafts.length+" products saved to inventory.");
   setDrafts([]);setSelected([]);setReview(false);onBack();
  } catch(error) {onNotice(error instanceof Error ? error.message : 'Products could not be saved.');}
  finally {setSaving(false);}
 };
 const fieldError=(p:InventoryProduct,key:string)=>{const issue=mandatoryIssues(p)[key];return issue?issueText(issue):undefined;};
 const known=useMemo(()=>[...products,...drafts].flatMap(p=>[p.name,p.brand||"",p.description||"",p.variantName||""]),[products,drafts]);
 const l=(en:string,si:string)=>language==="SI"?si:en;
 const fullName=(p:InventoryProduct)=>[p.name,p.variantName==="Default"?"":p.variantName].filter(Boolean).join(" ");
 const invalidCount=errors.filter(Boolean).length;
 const visible=drafts.map((p,i)=>({p,i})).filter(({p,i})=>(filter==="all"||(filter==="invalid"?!!errors[i]:!errors[i]))&&([fullName(p),p.id,p.barcode,p.category].join(" ").toLowerCase().includes(query.toLowerCase())||matchesSinglish(query,fullName(p))));
 useEffect(()=>{const el=tableRef.current;if(!el)return;const measure=()=>setAutoSize(Math.max(1,Math.floor((el.clientHeight-(el.querySelector("thead")?.getBoundingClientRect().height??36))/Math.max(48,el.querySelector("tbody tr")?.getBoundingClientRect().height??48))));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[]);
 const perPage=size==="auto"?autoSize:Number(size),pages=Math.max(1,Math.ceil(visible.length/perPage)),current=Math.min(page,pages-1),rows=visible.slice(current*perPage,(current+1)*perPage);
 const allSelected=rows.length>0&&rows.every(({i})=>selected.includes(i));
 const duplicate=()=>{const copies:InventoryProduct[]=[];for(const i of selected){const p=drafts[i];if(p)copies.push({...p,id:makeSku(products,[...drafts,...copies]),barcode:"",generatedPlu:false,name:p.name+" "+l("(Copy)","(පිටපත)")});}setDrafts(old=>[...old,...copies]);setSelected([]);setReview(false)};
 const closeEditor=()=>{setWizard(null);setKeyboard(false);setError("");setEditingIndex(null)};
 const numeric=(key:"buy"|"sell"|"wholesale"|"stock"|"reorder"|"maxStock",label:string,optional=false)=><label>{label}<input type="number" min="0" step="any" value={Number.isFinite(wizard?.[key])?wizard?.[key]:""} onChange={e=>setField(key,e.target.value===""?(optional?undefined:NaN):Number(e.target.value))}/></label>;
 const textField=(key:"name"|"brand"|"variantName"|"barcode",label:string,placeholder="")=><label>{label}<div className="bulk-field-row"><input ref={keyboardField===key?inputRef:undefined} value={wizard?.[key]==="Default"&&key==="variantName"?"":wizard?.[key]||""} placeholder={placeholder} onChange={e=>setField(key,e.target.value)}/><button type="button" aria-label={t("Toggle Sinhala keyboard")} onClick={()=>{setKeyboardField(key);setKeyboard(true)}}><KeyboardOutlined/></button></div>{key!=="barcode"&&<SinglishSuggestions enabled={language==="SI"} known={known} value={wizard?.[key]||""} onChange={v=>setField(key,v)}/>}</label>;
 const money=(v:number|undefined)=>v===undefined?"—":Number.isFinite(v)?v.toFixed(2):t("Required");
 return <div className="bulk-page bulk-refined">
 <section className="bulk-card bulk-workspace">
 <div className="bulk-toolbar"><input ref={importRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={importData}/><label className="bulk-search"><Search/><input ref={searchRef} aria-label={t("Search draft products")} placeholder={t("Search draft products...")} value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label><button onClick={()=>setSearchKeyboard(v=>!v)}><KeyboardOutlined/>සිංහල</button><button className="bulk-soft" disabled={importing||saving} onClick={()=>importRef.current?.click()}><UploadFileOutlined/>{t(importing?"Importing...":"Import Data")}</button><button className="bulk-blue" disabled={!selected.length||saving||importing} onClick={duplicate}><ContentCopy/>{t("Duplicate")}</button><button className="bulk-red" disabled={!selected.length||saving||importing} onClick={()=>setConfirm("remove")}><DeleteOutlined/>{t("Delete")}</button><button className="bulk-primary" disabled={saving||importing} onClick={()=>{setSearchKeyboard(false);open()}}><Add/>{t("Add Row")}</button></div>
 <div className="bulk-filter-row"><PosDropdown value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="all">{l("All drafts","සියලු භාණ්ඩ")} ({drafts.length})</option><option value="ready">{t("Ready")} ({drafts.length-invalidCount})</option><option value="invalid">{l("Needs correction","නිවැරදි කළ යුතුයි")} ({invalidCount})</option></PosDropdown><div className="bulk-stages">{[t("1 · Enter Products"),t("2 · Review &amp; Validate"),t("3 · Save")].map((v,i)=><span key={v} className={(saving?2:review?1:0)===i?"active":""}>{v}</span>)}</div></div>
 <div className="bulk-table-scroll" ref={tableRef}><table><thead><tr><th><input type="checkbox" aria-label={l("Select visible page","පිටුව තෝරන්න")} checked={allSelected} onChange={e=>setSelected(old=>e.target.checked?[...new Set([...old,...rows.map(x=>x.i)])]:old.filter(i=>!rows.some(x=>x.i===i)))}/></th>{["#","Product","SKU / Barcode","Unit","Buying","Wholesale","Retail","Stock","Reorder","Status","Actions"].map(h=><th key={h}>{h==="Wholesale"?l("Wholesale","තොග මිල"):h==="Retail"?l("Retail","සිල්ලර මිල"):t(h)}</th>)}</tr></thead><tbody>{rows.map(({p,i})=><tr key={i} className={selected.includes(i)?"selected":""} onDoubleClick={()=>open(i)}><td><input type="checkbox" aria-label={fullName(p)||String(i+1)} checked={selected.includes(i)} onChange={e=>setSelected(old=>e.target.checked?[...old,i]:old.filter(x=>x!==i))}/></td><td>{i+1}</td><td className={fieldError(p,"name")||fieldError(p,"category")?"bulk-missing-cell":""}><strong>{fullName(p)||t("Required")}</strong><small>{t(p.category||"Required")}</small></td><td><strong>{p.id}</strong><small>{p.barcode||"—"}</small></td><td className={fieldError(p,"unit")?"bulk-missing-cell":""}>{t(p.unit||"Required")}</td>{(["buy","wholesale","sell","stock","reorder"] as const).map(k=><td key={k} className={fieldError(p,k)?"bulk-missing-cell":""} title={fieldError(p,k)}>{k==="stock"||k==="reorder"?Number.isFinite(p[k])?p[k]:t("Required"):money(p[k])}</td>)}<td><span title={issueText(errors[i])} className={"bulk-badge "+(errors[i]?"invalid":"ready")}>{errors[i]?<WarningAmberOutlined/>:<CheckCircleOutlined/>}{errors[i]?l("Fix required","නිවැරදි කරන්න"):t("Ready")}</span></td><td><button aria-label={t("Edit")} title={t("Edit")} disabled={saving||importing} onClick={()=>open(i)}><EditOutlined/></button></td></tr>)}</tbody></table>{!rows.length&&<div className="bulk-empty"><Inventory2Outlined/><strong>{drafts.length?l("No matching drafts","ගැළපෙන භාණ්ඩ නොමැත"):l("No products added","භාණ්ඩ එක් කර නැත")}</strong><span>{drafts.length?l("Change search or filters.","සෙවුම හෝ පෙරහන් වෙනස් කරන්න."):l("Add products or import a spreadsheet.","භාණ්ඩ ඇතුළත් කරන්න හෝ ගොනුවකින් එක් කරන්න.")}</span></div>}</div>
 <div className="bulk-pagination"><span>{visible.length?current*perPage+1:0}–{Math.min((current+1)*perPage,visible.length)} / {visible.length}</span><div><button disabled={current===0} onClick={()=>setPage(current-1)}>‹</button><strong>{current+1} / {pages}</strong><button disabled={current>=pages-1} onClick={()=>setPage(current+1)}>›</button></div><PosDropdown value={size} onChange={e=>{setSize(e.target.value);setPage(0)}}><option value="auto">{l("Auto","ස්වයංක්‍රීය")}</option>{[8,10,20].map(n=><option key={n} value={n}>{n}</option>)}</PosDropdown></div></section>
 <footer className="bulk-footer"><div><button disabled={saving||importing} onClick={()=>drafts.length?setConfirm("back"):onBack()}><ArrowBack/>{t("Back to Products")}</button><strong>{drafts.length} {l("products","භාණ්ඩ")}</strong><span>{drafts.length-invalidCount} {t("Ready")}</span><span className="bulk-error">{invalidCount} {l("need correction","නිවැරදි කළ යුතුයි")}</span></div><div className="bulk-actions"><button className="bulk-red" disabled={!drafts.length||saving||importing} onClick={()=>setClearConfirmOpen(true)}>{t("Clear All")}</button><button className="bulk-soft" disabled={!drafts.length||saving||importing} onClick={()=>{setReview(true);if(!valid)setError(t("Correct the highlighted rows before saving."));else onNotice(t("All draft products are valid."))}}>{t("Validate All")}</button><button className="bulk-primary" disabled={!drafts.length||saving||importing} onClick={saveAll}><SaveOutlined/>{t("Save All Products")}</button></div></footer>
 {searchKeyboard&&<div className="pos-keyboard-overlay bulk-floating-keyboard"><SinhalaTouchKeyboard value={query} onChange={v=>{setQuery(v);setPage(0)}} inputRef={searchRef} onClose={()=>setSearchKeyboard(false)}/></div>}
 <Dialog open={!!wizard} onClose={()=>setConfirm("close")} fullWidth maxWidth="lg" className="bulk-entry-dialog"><DialogTitle>{t(editingIndex===null?"New Product":"Edit Draft Product")}</DialogTitle>{wizard&&<DialogContent><div className="bulk-entry-grid"><div className="bulk-entry-column"><h3>{t("Product Information")}<Switch size="small" color="success" checked={wizard.active!==false} onChange={e=>setField("active",e.target.checked)} slotProps={{input:{"aria-label":t("Active")}}}/></h3>{textField("name",t("Product Name")+" *")}<ProductCategorySelector id="bulk-category" value={wizard.category} onChange={v=>setField("category",v)} categories={categories} language={language}/>{textField("brand",t("Brand"))}<label>{t("Supplier")}<PosDropdown value={currentSupplier} onChange={e=>setField("supplierOffers",e.target.value?[{id:"draft-supplier",supplier:e.target.value,cost:wizard.buy,preferred:true}]:[])}><option value="">{t("No supplier selected")}</option>{suppliers.map(x=><option key={x}>{x}</option>)}</PosDropdown></label><label>{t("Description")}<textarea maxLength={250} rows={2} value={wizard.description||""} onChange={e=>setField("description",e.target.value)}/></label><h3>{t("Pricing")}</h3><div className="bulk-three">{numeric("buy",t("Buying Price")+" *")}{numeric("wholesale",l("Wholesale price","තොග මිල"),true)}{numeric("sell",l("Retail price","සිල්ලර මිල")+" *")}</div></div><div className="bulk-entry-column"><h3>{t("Product Variants")}</h3>{textField("variantName",t("Variant / Size"),"500 ml, 1 kg")}<div className="bulk-two"><label>{t("Unit")} *<PosDropdown value={wizard.unit} onChange={e=>setField("unit",e.target.value)}><option value="">{t("Select a unit")}</option>{units.map(u=><option key={u} value={u}>{t(u)}</option>)}</PosDropdown></label><label>SKU<input readOnly value={wizard.id}/></label></div><h3>{t("Stock & Reorder")}</h3><div className="bulk-three">{numeric("stock",t("Current Stock")+" *")}{numeric("reorder",t("Reorder Level")+" *")}{numeric("maxStock",t("Maximum Stock"),true)}</div><h3>{t("Barcode")}</h3>{textField("barcode",t("Barcode"))}<div className="bulk-two"><button onClick={()=>setScanner(true)}><QrCodeScanner/>{t("Scan")}</button><button disabled={!!wizard.barcode.trim()||!selectedRange} onClick={generateBarcode}>{t("Generate Barcode")}</button></div>{selectedRange&&<small>{formatPlu(selectedRange.start)}–{formatPlu(selectedRange.end)}</small>}<div className="bulk-barcode-preview">{wizard.barcode.trim()?<BarcodeDisplay value={wizard.barcode} format={isValidEan13(wizard.barcode)?"EAN13":"CODE128"} height={55} showDownload={false}/>:<span>{l("No barcode added","බාර්කෝඩ් එකක් එක් කර නැත")}</span>}</div><details><summary>{t("Product Images")} ({wizard.images?.length||0}/5)</summary><button disabled={(wizard.images?.length||0)>=5} onClick={()=>fileRef.current?.click()}>{t("Upload Images")}</button><input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={upload}/><div className="bulk-images">{wizard.images?.map((src,i)=><div key={i}><img src={src} alt=""/><button onClick={()=>setField("images",(wizard.images||[]).filter((_,j)=>j!==i))}>{t("Remove")}</button></div>)}</div></details><details><summary>{l("Pricing & Discount Rules","මිල හා වට්ටම් නීති")}</summary><PricingRules rules={wizard.pricingRules??[]} wholesale={wizard.wholesale} buy={wizard.buy} retail={wizard.sell} language={language} onChange={v=>setField("pricingRules",v)}/></details></div></div>{editingIndex!==null&&errors[editingIndex]&&<p className="bulk-error">{issueText(errors[editingIndex])}</p>}{keyboard&&<div className="pos-keyboard-overlay bulk-dialog-keyboard"><SinhalaTouchKeyboard value={wizard[keyboardField]||""} onChange={v=>setField(keyboardField,v)} inputRef={inputRef} onClose={()=>setKeyboard(false)}/></div>}</DialogContent>}<DialogActions><button className="bulk-dialog-button" onClick={()=>setConfirm("close")}>{t("Cancel")}</button>{editingIndex===null&&<button className="bulk-dialog-button bulk-soft" onClick={()=>finish(true)}>{l("Add & Next Product","එක් කර තවත් භාණ්ඩයක්")}</button>}<button className="bulk-dialog-button bulk-primary" onClick={()=>finish()}><CheckCircleOutlined/>{t(editingIndex===null?"Add to List":"Update Product")}</button></DialogActions></Dialog>
 <ConfirmDialog open={clearConfirmOpen||confirm!==null} title={l("Discard changes?","වෙනස්කම් ඉවත් කරන්නද?")} message={l("Unsaved selected information will be discarded.","සුරැකී නැති තොරතුරු ඉවත් කරනු ලැබේ.")} confirmText={t("Remove")} cancelText={t("Cancel")} confirmColor="error" onCancel={()=>{setConfirm(null);setClearConfirmOpen(false)}} onConfirm={()=>{if(clearConfirmOpen){setDrafts([]);setSelected([]);setReview(false)}else if(confirm==="back")onBack();else if(confirm==="close")closeEditor();else if(confirm==="remove"){setDrafts(old=>old.filter((_,i)=>!selected.includes(i)));setSelected([]);setReview(false)}setConfirm(null);setClearConfirmOpen(false)}}/>
 <BarcodeScannerDialog open={scanner} onClose={()=>setScanner(false)} title={t("Scan Product Barcode")} language={language} label={t("Barcode")} placeholder={t("Scan or enter barcode")} submitLabel={t("Use Barcode")} onScan={code=>{setField("barcode",code);setScanner(false)}}/>
 <AppSnackbar open={!!error} message={issueText(error)} severity="warning" autoHideDuration={3000} onClose={()=>setError("")}/>
 </div>;
}
