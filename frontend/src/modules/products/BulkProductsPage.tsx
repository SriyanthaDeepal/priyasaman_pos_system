import {allProductBarcodes,sellingUnitIssue} from "./sellingUnits";
import PosDropdown from "../../components/common/PosDropdown";
import { productText } from "./productTranslations";
import { validPlu } from "./pluTemplate";
import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction, ChangeEvent } from "react";
import { Add, ArrowBack, CheckCircleOutlined, DeleteOutlined, ContentCopy, KeyboardOutlined, SaveOutlined, UploadFileOutlined, Search, Inventory2Outlined, EditOutlined, WarningAmberOutlined } from "@mui/icons-material";
import * as XLSX from "xlsx";
import AppSnackbar from "../../components/common/AppSnackbar";
import ConfirmDialog from "../../components/common/ConfirmDialog/ConfirmDialog";
import { matchesSinglish } from "../pos/singlishSearch";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import type { InventoryProduct } from "../inventory/InventoryPage";
import "./BulkProductsPage.css";

type Props={language?:"EN"|"SI";products:InventoryProduct[];setProducts:Dispatch<SetStateAction<InventoryProduct[]>>;onBack:()=>void;onNotice:(message:string)=>void;persist?:(rows:InventoryProduct[],original?:string,grouped?:boolean)=>Promise<void>;drafts:InventoryProduct[];setDrafts:Dispatch<SetStateAction<InventoryProduct[]>>;editorOpen:boolean;onOpenEditor:(index?:number)=>void};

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
 if(p.wholesale!==undefined&&(!Number.isFinite(p.wholesale)||p.wholesale<=0))issues.wholesale="Wholesale price is invalid";
 if(p.maxStock!==undefined&&(!Number.isFinite(p.maxStock)||p.maxStock<0))issues.maxStock="Maximum stock is invalid";
 if(p.pricingRules?.some(r=>r.type==="wholesale")&&p.wholesale===undefined)issues.wholesale="Wholesale price is required for wholesale rules";
 return issues;
};
const validate=(p:InventoryProduct,others:InventoryProduct[])=>{
 const issues=Object.values(mandatoryIssues(p));
 const unitIssue=sellingUnitIssue(p.sellingUnits??[],p.unit);if(unitIssue)issues.push(unitIssue);
 const codes=allProductBarcodes(p);if(new Set(codes).size!==codes.length||codes.some(code=>others.some(x=>allProductBarcodes(x).includes(code))))issues.push("Duplicate selling unit barcode");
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
export default function BulkProductsPage({products,setProducts,onBack,onNotice,language="EN",persist,drafts,setDrafts,editorOpen,onOpenEditor}:Props){
 const t=(value:string)=>productText(language,value);
 const issueText=(value:string)=>{if(language!=="SI")return value;return value.split("; ").map(part=>{const fields:Record<string,string>={"Buying price":"ගැනුම් මිල","Selling price":"විකුණුම් මිල","Current stock":"දැනට ඇති තොගය","Reorder level":"නැවත ඇණවුම් මට්ටම"};for(const [en,si] of Object.entries(fields)){if(part===en+" is missing or invalid")return si+" ඇතුළත් කර නැත හෝ වැරදියි";if(part===en+" cannot be negative")return si+" ඍණ අගයක් විය නොහැක";}if(part.startsWith("Barcode belongs to another product: "))return "මෙම බාර්කෝඩ් එක වෙනත් භාණ්ඩයකට ලබා දී ඇත: "+part.slice("Barcode belongs to another product: ".length);return t(part);}).join("; ");};

 const [filter,setFilter]=useState("all"),[page,setPage]=useState(0),[size,setSize]=useState("auto"),[autoSize,setAutoSize]=useState(10);
 const [confirm,setConfirm]=useState<"back"|"remove"|null>(null);
 const [searchKeyboard,setSearchKeyboard]=useState(false);
 const searchRef=useRef<HTMLInputElement>(null),tableRef=useRef<HTMLDivElement>(null);
 const [error,setError]=useState("");
 const [selected,setSelected]=useState<number[]>([]);
 const [review,setReview]=useState(false);
 const [query,setQuery]=useState("");
 const importRef=useRef<HTMLInputElement>(null);
 const [importing,setImporting]=useState(false);
 const [clearConfirmOpen,setClearConfirmOpen]=useState(false);
 const open=(index?:number)=>{setSearchKeyboard(false);setSelected([]);setError("");onOpenEditor(index)};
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
 const errors=drafts.map((p,i)=>validate(p,[...products,...drafts.filter((_,j)=>j!==i)]));
 const valid=errors.every(x=>!x);
 const [saving,setSaving]=useState(false);
 const savingRef=useRef(false);
 const saveAll=async()=>{
  if(savingRef.current||saving||importing)return;
  if(!drafts.length){onNotice(t("Add at least one product first."));return;}
  setReview(true);
  if(!valid){onNotice(t("Correct the highlighted rows before saving."));return;}
  savingRef.current=true;setSaving(true);setSelected([]);
  try {
   if(persist){
     const families=new Map<string,InventoryProduct[]>();
     for(const row of drafts){const key=row.familyId||row.id;families.set(key,[...(families.get(key)||[]),row]);}
     const singles=[...families.values()].filter(group=>group.length===1).flat();
     const batches:InventoryProduct[][]=[];
     for(let i=0;i<singles.length;i+=100)batches.push(singles.slice(i,i+100));
     for(const batch of batches){await persist(batch);const ids=new Set(batch.map(row=>row.id));setDrafts(old=>old.filter(row=>!ids.has(row.id)));}
     for(const group of families.values())if(group.length>1){await persist(group,undefined,true);const ids=new Set(group.map(row=>row.id));setDrafts(old=>old.filter(row=>!ids.has(row.id)));}
   }
   else setProducts(old=>[...old,...drafts.map(p=>({...p,generatedPlu:false}))]);
   onNotice(language==="SI"?`භාණ්ඩ ${drafts.length}ක් තොගයට එක් කරන ලදී.`:drafts.length+" products saved to inventory.");
   setDrafts([]);setSelected([]);setReview(false);onBack();
  } catch(error) {onNotice(error instanceof Error ? error.message : 'Products could not be saved.');}
  finally {savingRef.current=false;setSaving(false);}
 };
 const fieldError=(p:InventoryProduct,key:string)=>{const issue=mandatoryIssues(p)[key];return issue?issueText(issue):undefined;};
 const l=(en:string,si:string)=>language==="SI"?si:en;
 const fullName=(p:InventoryProduct)=>[p.name,p.variantName==="Default"?"":p.variantName].filter(Boolean).join(" ");
 const invalidCount=errors.filter(Boolean).length;
 const visible=drafts.map((p,i)=>({p,i})).filter(({p,i})=>(filter==="all"||(filter==="invalid"?!!errors[i]:!errors[i]))&&([fullName(p),p.id,p.barcode,p.category].join(" ").toLowerCase().includes(query.toLowerCase())||matchesSinglish(query,fullName(p))));
 useEffect(()=>{if(editorOpen)return;const el=tableRef.current;if(!el)return;const measure=()=>setAutoSize(Math.max(1,Math.floor((el.clientHeight-(el.querySelector("thead")?.getBoundingClientRect().height??36))/Math.max(48,el.querySelector("tbody tr")?.getBoundingClientRect().height??48))));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[editorOpen]);
 const perPage=size==="auto"?autoSize:Number(size),pages=Math.max(1,Math.ceil(visible.length/perPage)),current=Math.min(page,pages-1),rows=visible.slice(current*perPage,(current+1)*perPage);
 const allSelected=rows.length>0&&rows.every(({i})=>selected.includes(i));
 const duplicate=()=>{const copies:InventoryProduct[]=[];for(const i of selected){const p=drafts[i];if(p)copies.push({...p,id:makeSku(products,[...drafts,...copies]),familyId:"",barcode:"",sellingUnits:p.sellingUnits?.map(u=>({...u,id:undefined,barcode:""})),generatedPlu:false,name:p.name+" "+l("(Copy)","(පිටපත)")});}setDrafts(old=>[...old,...copies]);setSelected([]);setReview(false)};
 const money=(v:number|undefined)=>v===undefined?"—":Number.isFinite(v)?v.toFixed(2):t("Required");
 return <div className="bulk-page bulk-refined">
 <section className="bulk-card bulk-workspace">
 <div className="bulk-toolbar"><input ref={importRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={importData}/><label className="bulk-search"><Search/><input ref={searchRef} aria-label={t("Search draft products")} placeholder={t("Search draft products...")} value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label><button onClick={()=>setSearchKeyboard(v=>!v)}><KeyboardOutlined/>සිංහල</button><button className="bulk-soft" disabled={importing||saving} onClick={()=>importRef.current?.click()}><UploadFileOutlined/>{t(importing?"Importing...":"Import Data")}</button><button className="bulk-blue" disabled={!selected.length||saving||importing} onClick={duplicate}><ContentCopy/>{t("Duplicate")}</button><button className="bulk-red" disabled={!selected.length||saving||importing} onClick={()=>setConfirm("remove")}><DeleteOutlined/>{t("Delete")}</button><button className="bulk-primary" disabled={saving||importing} onClick={()=>{setSearchKeyboard(false);open()}}><Add/>{t("Add Row")}</button></div>
 <div className="bulk-filter-row"><PosDropdown value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="all">{l("All drafts","සියලු භාණ්ඩ")} ({drafts.length})</option><option value="ready">{t("Ready")} ({drafts.length-invalidCount})</option><option value="invalid">{l("Needs correction","නිවැරදි කළ යුතුයි")} ({invalidCount})</option></PosDropdown><div className="bulk-stages">{[t("1 · Enter Products"),t("2 · Review &amp; Validate"),t("3 · Save")].map((v,i)=><span key={v} className={(saving?2:review?1:0)===i?"active":""}>{v}</span>)}</div></div>
 <div className="bulk-table-scroll" ref={tableRef}><table data-pos-columns="" data-pos-numeric="2 6 7 8 9 10" data-pos-center="1 12"><thead><tr><th><input type="checkbox" aria-label={l("Select visible page","පිටුව තෝරන්න")} checked={allSelected} onChange={e=>setSelected(old=>e.target.checked?[...new Set([...old,...rows.map(x=>x.i)])]:old.filter(i=>!rows.some(x=>x.i===i)))}/></th>{["#","Product","SKU / Barcode","Unit","Buying","Wholesale","Retail","Stock","Reorder","Status","Actions"].map(h=><th key={h}>{h==="Wholesale"?l("Wholesale","තොග මිල"):h==="Retail"?l("Retail","සිල්ලර මිල"):t(h)}</th>)}</tr></thead><tbody>{rows.map(({p,i})=><tr key={i} className={selected.includes(i)?"selected":""} onDoubleClick={()=>{if(!saving&&!importing)open(i)}}><td><input type="checkbox" aria-label={fullName(p)||String(i+1)} checked={selected.includes(i)} onChange={e=>setSelected(old=>e.target.checked?[...old,i]:old.filter(x=>x!==i))}/></td><td>{i+1}</td><td className={fieldError(p,"name")||fieldError(p,"category")?"bulk-missing-cell":""}><strong>{fullName(p)||t("Required")}</strong><small>{t(p.category||"Required")}</small></td><td><strong>{p.id}</strong><small>{p.barcode||"—"}</small></td><td className={fieldError(p,"unit")?"bulk-missing-cell":""}>{t(p.unit||"Required")}</td>{(["buy","wholesale","sell","stock","reorder"] as const).map(k=><td key={k} className={fieldError(p,k)?"bulk-missing-cell":""} title={fieldError(p,k)}>{k==="stock"||k==="reorder"?Number.isFinite(p[k])?p[k]:t("Required"):money(p[k])}</td>)}<td><span title={issueText(errors[i])} className={"bulk-badge "+(errors[i]?"invalid":"ready")}>{errors[i]?<WarningAmberOutlined/>:<CheckCircleOutlined/>}{errors[i]?l("Fix required","නිවැරදි කරන්න"):t("Ready")}</span></td><td><button aria-label={t("Edit")} title={t("Edit")} disabled={saving||importing} onClick={()=>open(i)}><EditOutlined/></button></td></tr>)}</tbody></table>{!rows.length&&<div className="bulk-empty"><Inventory2Outlined/><strong>{drafts.length?l("No matching drafts","ගැළපෙන භාණ්ඩ නොමැත"):l("No products added","භාණ්ඩ එක් කර නැත")}</strong><span>{drafts.length?l("Change search or filters.","සෙවුම හෝ පෙරහන් වෙනස් කරන්න."):l("Add products or import a spreadsheet.","භාණ්ඩ ඇතුළත් කරන්න හෝ ගොනුවකින් එක් කරන්න.")}</span></div>}</div>
 <div className="bulk-pagination"><span>{visible.length?current*perPage+1:0}–{Math.min((current+1)*perPage,visible.length)} / {visible.length}</span><div><button disabled={current===0} onClick={()=>setPage(current-1)}>‹</button><strong>{current+1} / {pages}</strong><button disabled={current>=pages-1} onClick={()=>setPage(current+1)}>›</button></div><PosDropdown value={size} onChange={e=>{setSize(e.target.value);setPage(0)}}><option value="auto">{l("Auto","ස්වයංක්‍රීය")}</option>{[8,10,20].map(n=><option key={n} value={n}>{n}</option>)}</PosDropdown></div></section>
 <footer className="bulk-footer"><div><button disabled={saving||importing} onClick={()=>drafts.length?setConfirm("back"):onBack()}><ArrowBack/>{t("Back to Products")}</button><strong>{drafts.length} {l("products","භාණ්ඩ")}</strong><span>{drafts.length-invalidCount} {t("Ready")}</span><span className="bulk-error">{invalidCount} {l("need correction","නිවැරදි කළ යුතුයි")}</span></div><div className="bulk-actions"><button className="bulk-red" disabled={!drafts.length||saving||importing} onClick={()=>setClearConfirmOpen(true)}>{t("Clear All")}</button><button className="bulk-soft" disabled={!drafts.length||saving||importing} onClick={()=>{setReview(true);if(!valid)setError(t("Correct the highlighted rows before saving."));else onNotice(t("All draft products are valid."))}}>{t("Validate All")}</button><button className="bulk-primary" disabled={!drafts.length||saving||importing} onClick={saveAll}><SaveOutlined/>{t("Save All Products")}</button></div></footer>
 {searchKeyboard&&<div className="pos-keyboard-overlay bulk-floating-keyboard"><SinhalaTouchKeyboard value={query} onChange={v=>{setQuery(v);setPage(0)}} inputRef={searchRef} onClose={()=>setSearchKeyboard(false)}/></div>}
 <ConfirmDialog open={clearConfirmOpen||confirm!==null} title={l("Discard changes?","වෙනස්කම් ඉවත් කරන්නද?")} message={l("Unsaved selected information will be discarded.","සුරැකී නැති තොරතුරු ඉවත් කරනු ලැබේ.")} confirmText={t("Remove")} cancelText={t("Cancel")} discardAction confirmColor="error" onCancel={()=>{setConfirm(null);setClearConfirmOpen(false)}} onConfirm={()=>{if(clearConfirmOpen){setDrafts([]);setSelected([]);setReview(false)}else if(confirm==="back")onBack();else if(confirm==="remove"){setDrafts(old=>old.filter((_,i)=>!selected.includes(i)));setSelected([]);setReview(false)}setConfirm(null);setClearConfirmOpen(false)}}/>
 <AppSnackbar open={!!error} message={issueText(error)} severity="warning" autoHideDuration={3000} onClose={()=>setError("")}/>
 </div>;
}
