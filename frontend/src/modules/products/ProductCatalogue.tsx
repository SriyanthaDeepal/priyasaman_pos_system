import {useEffect,useMemo,useRef,useState,type RefObject} from "react";
import {Add, Remove, Search, KeyboardOutlined, QrCodeScannerOutlined, LayersOutlined, Inventory2Outlined, InfoOutlined, EditOutlined, LocalPrintshopOutlined, CheckCircle, CheckCircleOutlined, FilterListOutlined, AccountTreeOutlined, WarningAmberOutlined, CancelOutlined, BlockOutlined, LocalOfferOutlined, ChevronLeft, ChevronRight} from "@mui/icons-material";
import {Dialog,DialogTitle,DialogContent,DialogActions,Button} from "@mui/material";
import PosDropdown from "../../components/common/PosDropdown";
import AppSnackbar from "../../components/common/AppSnackbar";
import BarcodeDisplay from "../../components/common/BarcodeDisplay/BarcodeDisplay";
import SinhalaTouchKeyboard from "../pos/SinhalaTouchKeyboard";
import {matchesSinglish} from "../pos/singlishSearch";
import type {InventoryProduct} from "../inventory/InventoryPage";
import type {CatalogItem} from "../../retailApi";
import ProductThumbnail from "./ProductThumbnail";
import {productText} from "./productTranslations";
import {groups,groupFor} from "./ProductCategorySelector";
import {names,ruleSummary} from "./PricingRules";
import "./ProductCatalogue.css";

type Props={products:InventoryProduct[];catalogItems?:CatalogItem[];language:"EN"|"SI";thumbnailToken?:string;search:string;setSearch:(v:string)=>void;searchRef:RefObject<HTMLInputElement|null>;keyboardOpen:boolean;setKeyboardOpen:(v:boolean)=>void;selectedId:string;setSelectedId:(v:string)=>void;status:string;setStatus:(v:string)=>void;group:string;setGroup:(v:string)=>void;category:string;setCategory:(v:string)=>void;page:number;setPage:(v:number)=>void;size:string;setSize:(v:string)=>void;onScan:()=>void;onAdd:()=>void;onBulk:()=>void;onEdit:(p:InventoryProduct)=>void};
const fullName=(p:InventoryProduct)=>[p.name.trim(),p.variantName?.trim()==="Default"?"":p.variantName?.trim()].filter(Boolean).join(" ");
const statusOf=(p:InventoryProduct)=>p.active===false?"inactive":p.stock<=0?"out":p.stock<=p.reorder?"low":"in";
const ean13=(v:string)=>/^\d{13}$/.test(v)&&((10-v.slice(0,12).split("").reduce((sum,d,i)=>sum+Number(d)*(i%2===0?1:3),0)%10)%10===Number(v[12]));
export default function ProductCatalogue(p:Props){
 const si=p.language==="SI",l=(en:string,s:string)=>si?s:en,t=(s:string)=>productText(p.language,s);
 const money=(n:number|undefined)=>n===undefined?"—":(si?"රු. ":"Rs. ")+n.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});
 const states=[{id:"all",label:l("All products","සියලු භාණ්ඩ")},{id:"in",label:l("In stock","තොග ඇත")},{id:"low",label:l("Low stock","අඩු තොග")},{id:"out",label:l("Out of stock","තොග නැත")},{id:"inactive",label:l("Inactive","අක්‍රීය")}];
 const icons={in:CheckCircle,low:WarningAmberOutlined,out:CancelOutlined,inactive:BlockOutlined};
 const savedNames=useMemo(()=>{
   const byVariant=new Map<string,string>(),bySku=new Map<string,string>();
   for(const item of p.catalogItems??[]){
     if(item.alternativeUnit||Number(item.conversion)!==1||!item.sinhalaName?.trim())continue;
     byVariant.set(item.variantId,item.sinhalaName.trim());bySku.set(item.sku,item.sinhalaName.trim());
   }
   return {byVariant,bySku};
 },[p.catalogItems]);
 const sinhalaName=(x:InventoryProduct)=>(x.variantId?savedNames.byVariant.get(x.variantId):undefined)??savedNames.bySku.get(x.id);
 const displayName=(x:InventoryProduct)=>si?sinhalaName(x)??fullName(x):fullName(x);
 const quantityUnit=(unit:string)=>si?({kg:"කිලෝ",g:"ග්‍රෑම්",gram:"ග්‍රෑම්",l:"ලීටර්",litre:"ලීටර්",liter:"ලීටර්",ml:"මිලිලීටර්",pack:"පැකට්",pcs:"ඒකක",piece:"ඒකක",bottle:"බෝතල්",bag:"බෑග්",tin:"ටින්",carton:"කාටන්",box:"පෙට්ටි"} as Record<string,string>)[unit.toLowerCase()]??t(unit):unit;
 const categories=useMemo(()=>[...new Set(p.products.map(x=>x.category).filter(Boolean))].filter(x=>!p.group||groupFor(x)===p.group).sort(),[p.products,p.group]);
 const matching=useMemo(()=>{
   const q=p.search.trim().toLowerCase();
   const exact=q?p.products.filter(x=>x.id.toLowerCase()===q||x.barcode.toLowerCase()===q):[];
   const candidates=exact.length?exact:p.products.filter(x=>{
     const localized=(x.variantId?savedNames.byVariant.get(x.variantId):undefined)??savedNames.bySku.get(x.id)??"";
     return !q||[fullName(x),localized,x.id,x.barcode,x.category,x.brand].join(" ").toLowerCase().includes(q)
       ||matchesSinglish(q,fullName(x))||(Boolean(localized)&&matchesSinglish(q,localized));
   });
   return candidates.filter(x=>(!p.group||groupFor(x.category)===p.group)&&(!p.category||x.category===p.category));
 },[p.products,p.search,p.group,p.category,savedNames]);
 const rows=useMemo(()=>matching.filter(x=>p.status==="all"||statusOf(x)===p.status),[matching,p.status]);
 const [autoSize,setAutoSize]=useState(10),[printOpen,setPrintOpen]=useState(false),[warning,setWarning]=useState("");
 const [printQuantity,setPrintQuantity]=useState("1");
 const previousPrintQuantity=useRef("1");
 const maxPrintQuantity=1000;
 const printCount=Number(printQuantity);
 const validPrintQuantity=/^\d+$/.test(printQuantity)&&Number.isInteger(printCount)&&printCount>=1&&printCount<=maxPrintQuantity;
 const adjustPrintQuantity=(delta:number)=>setPrintQuantity(String(Math.min(maxPrintQuantity,Math.max(1,(validPrintQuantity?printCount:1)+delta))));
 const tableRef=useRef<HTMLDivElement>(null),printRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{const el=tableRef.current;if(!el)return;const measure=()=>{const header=el.querySelector("thead")?.getBoundingClientRect().height??40;const row=Math.max(49,...Array.from(el.querySelectorAll("tbody tr"),tr=>tr.getBoundingClientRect().height));setAutoSize(Math.max(1,Math.floor((el.clientHeight-header)/row)))};measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[p.language,rows.length]);
 const perPage=p.size==="auto"?autoSize:Number(p.size),pages=Math.max(1,Math.ceil(rows.length/perPage)),page=Math.min(p.page,pages-1);
 const dotCount=Math.min(5,pages),firstDot=Math.max(0,Math.min(page-2,pages-dotCount)),dots=Array.from({length:dotCount},(_,i)=>firstDot+i);
 const pageLabel=l(`Page ${page+1} of ${pages}`,`පිටුව ${page+1} / ${pages}`);
 const visible=rows.slice(page*perPage,(page+1)*perPage);
 const selected=visible.find(x=>x.id===p.selectedId)??visible[0];
 useEffect(()=>{if(p.page!==page)p.setPage(page);if((selected?.id??"")!==p.selectedId)p.setSelectedId(selected?.id??"")},[page,selected?.id,p.page,p.selectedId,p.setPage,p.setSelectedId]);
 const changeSearch=(v:string)=>{p.setSearch(v);p.setPage(0)};
 const changePage=(v:number)=>{p.setPage(v);p.setSelectedId("")};
 const badge=(x:InventoryProduct)=>{const key=statusOf(x);const Icon=icons[key];return <span className={"catalogue-badge "+key}><Icon/>{states.find(s=>s.id===key)?.label}</span>};
 const detail=(label:string,value:string|number)=><div className="catalogue-detail-line" key={label}><span>{label}</span><strong>{value}</strong></div>;
 const image=(x:InventoryProduct)=>x.images?.[0]?<img src={x.images[0]} alt=""/>:<ProductThumbnail id={x.thumbnailId} token={p.thumbnailToken} fallback={<Inventory2Outlined aria-hidden="true"/>}/>;
 const print=()=>{
   if(!validPrintQuantity)return;
   const label=printRef.current;
   const svg=label?.querySelector("svg[data-barcode],svg:not(.MuiSvgIcon-root)");
   if(!label||!svg?.childNodes.length){setWarning(l("Enter a valid barcode before printing.","වලංගු බාර්කෝඩ් එකක් අවශ්‍යයි."));return}
   // Keep the on-screen preview as one label; print only the requested copies.
   document.querySelector(".catalogue-print-job")?.remove();
   const job=document.createElement("div");
   job.className="catalogue-print-job";
   for(let index=0;index<printCount;index++){
     const copy=label.cloneNode(true) as HTMLDivElement;
     copy.classList.add("catalogue-print-copy");
     job.appendChild(copy);
   }
   document.body.appendChild(job);
   const cleanup=()=>job.remove();
   window.addEventListener("afterprint",cleanup,{once:true});
   try{window.print()}catch{
     window.removeEventListener("afterprint",cleanup);
     cleanup();
     setWarning(l("Printing could not start.","මුද්‍රණය ආරම්භ කළ නොහැකි විය."));
   }
 };
 return <div className="catalogue-workspace" data-catalogue-language={si?"si":"en"}>
 <section className="products-panel catalogue-list">
 <div className="catalogue-toolbar"><label className="products-search"><Search/><input ref={p.searchRef} value={p.search} onChange={e=>changeSearch(e.target.value)} placeholder={l("Search name, variant, SKU or barcode…","නම, ප්‍රභේදය, SKU හෝ බාර්කෝඩ් අනුව සොයන්න…")} aria-label={t("Search existing products")}/></label>
 <button className="catalogue-control soft" onClick={()=>{p.setKeyboardOpen(false);p.onScan()}}><QrCodeScannerOutlined/>{l("Scan","ස්කෑන් කරන්න")}</button>
 <button className="catalogue-control soft" onClick={()=>p.setKeyboardOpen(!p.keyboardOpen)} aria-label={t("Toggle Sinhala touch keyboard")} aria-pressed={p.keyboardOpen}><KeyboardOutlined/>සිංහල</button>
 <button className="catalogue-control" onClick={p.onBulk}><LayersOutlined/>{l("Bulk Add","භාණ්ඩ රැසක් එක් කිරීම")}</button>
 <button className="catalogue-control primary" onClick={p.onAdd}><Add/>{t("Add Product")}</button></div>
 <div className="catalogue-filters"><div className="catalogue-scope"><FilterListOutlined/><PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={si?undefined:600} aria-label={l("Product status","භාණ්ඩ තත්ත්වය")} value={p.status} onChange={e=>{p.setStatus(e.target.value);p.setPage(0)}}>{states.map(s=><option key={s.id} value={s.id}>{s.label} ({s.id==="all"?matching.length:matching.filter(x=>statusOf(x)===s.id).length})</option>)}</PosDropdown></div><div className="catalogue-category-filters"><div className="catalogue-scope"><LayersOutlined/><PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={si?undefined:600} aria-label={l("Main category","ප්‍රධාන කාණ්ඩය")} value={p.group} onChange={e=>{p.setGroup(e.target.value);p.setCategory("");p.setPage(0)}}><option value="">{l("All categories","සියලු කාණ්ඩ")}</option>{groups.map(g=><option key={g.id} value={g.id}>{si?g.si:g.en}</option>)}</PosDropdown></div><div className="catalogue-scope"><AccountTreeOutlined/><PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={si?undefined:600} aria-label={l("Subcategory","උප කාණ්ඩය")} value={p.category} onChange={e=>{p.setCategory(e.target.value);p.setPage(0)}} disabled={!p.group}><option value="">{l("All subcategories","සියලු උප කාණ්ඩ")}</option>{categories.map(c=><option key={c} value={c}>{t(c)}</option>)}</PosDropdown></div></div></div>
 
 <div className="catalogue-table-area" ref={tableRef}><table className="catalogue-table"><colgroup><col style={{width:"26%"}}/><col style={{width:"15%"}}/><col style={{width:"11%"}}/><col style={{width:"11%"}}/><col style={{width:"11%"}}/><col style={{width:"12%"}}/><col style={{width:"14%"}}/></colgroup><thead><tr>{[t("Product"),t("SKU / Barcode"),t("Stock"),l("Buying","ගැනුම් මිල"),l("Wholesale","තොග මිල"),l("Retail","සිල්ලර මිල"),t("Status")].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{visible.map(x=><tr key={x.id} className={selected?.id===x.id?"selected":""} tabIndex={0} aria-selected={selected?.id===x.id} onClick={()=>p.setSelectedId(x.id)} onDoubleClick={()=>p.onEdit(x)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();p.onEdit(x)}else if(e.key===" "){e.preventDefault();p.setSelectedId(x.id)}}}><td><div className="catalogue-product"><div className="catalogue-thumb">{image(x)}</div><div><strong>{displayName(x)}</strong><small>{t(x.category)}</small></div></div></td><td><strong>{x.id}</strong><small>{x.barcode||"—"}</small></td><td><span className="catalogue-quantity"><strong>{x.stock.toLocaleString("en-LK",{maximumFractionDigits:6})}</strong><small>{quantityUnit(x.unit)}</small></span></td><td>{money(x.buy)}</td><td>{money(x.wholesale)}</td><td className="catalogue-retail">{money(x.sell)}</td><td>{badge(x)}</td></tr>)}</tbody></table>{!rows.length&&<div className="catalogue-empty"><Inventory2Outlined/><strong>{p.products.length?l("No matching products","ගැළපෙන භාණ්ඩ නොමැත"):l("No products added","භාණ්ඩ එක් කර නැත")}</strong><span>{p.products.length?l("Try changing the search or filters.","සෙවුම හෝ පෙරහන් වෙනස් කරන්න."):l("Add a product to get started.","නව භාණ්ඩයක් එක් කරන්න.")}</span></div>}</div>
 <footer className="catalogue-pagination"><span>{l("Showing","පෙන්වයි")} {rows.length?page*perPage+1:0}–{Math.min((page+1)*perPage,rows.length)} / {rows.length}</span>{pages>1&&<div className="catalogue-page-navigation"><button aria-label={l("Previous page","පෙර පිටුව")} disabled={page===0} onClick={()=>changePage(page-1)}><ChevronLeft/></button><span className="catalogue-page-dots" role="img" aria-label={pageLabel} title={pageLabel}>{firstDot>0&&<span aria-hidden="true">…</span>}{dots.map(n=><span key={n} className={"catalogue-page-dot"+(n===page?" active":"")} aria-hidden="true"/>)}{firstDot+dotCount<pages&&<span aria-hidden="true">…</span>}</span><button aria-label={l("Next page","ඊළඟ පිටුව")} disabled={page>=pages-1} onClick={()=>changePage(page+1)}><ChevronRight/></button></div>}<label>{l("Rows per page","පිටුවකට භාණ්ඩ")} <PosDropdown value={p.size} onChange={e=>{p.setSize(e.target.value);p.setPage(0)}}><option value="auto">{l("Auto","ස්වයංක්‍රීය")}</option>{[8,10,20].map(n=><option key={n} value={String(n)}>{n}</option>)}</PosDropdown></label></footer>
 </section>
 <aside className="catalogue-side"><section className="products-panel catalogue-details"><header><h2><InfoOutlined/>{l("Product details","භාණ්ඩයේ විස්තර")}</h2>{selected&&<span className={"catalogue-badge "+(selected.active===false?"inactive":"in")}>{selected.active===false?<BlockOutlined/>:<CheckCircle/>}{t(selected.active===false?"Inactive":"Active")}</span>}</header>{selected?<div className="catalogue-detail-body" key={selected.id}><div className="catalogue-detail-image">{image(selected)}</div><div className="catalogue-name"><strong>{displayName(selected)}</strong><small>{t(selected.category)}</small></div><div className="catalogue-info">{detail("SKU",selected.id)}{detail(t("Barcode"),selected.barcode||"—")}{detail(l("Brand","වෙළඳ නාමය"),selected.brand||"—")}{detail(l("Unit","ඒකකය"),t(selected.unit))}{detail(l("Current stock","දැනට ඇති තොගය"),selected.stock)}{detail(l("Reorder level","නැවත ඇණවුම් මට්ටම"),selected.reorder)}{detail(l("Maximum stock","උපරිම තොගය"),selected.maxStock??"—")}</div><div className="catalogue-detail-section"><h3>{t("Pricing")}</h3>{detail(t("Buying Price"),money(selected.buy))}{detail(l("Wholesale price","තොග මිල"),money(selected.wholesale))}<div className="catalogue-retail-total">{detail(l("Retail price","සිල්ලර මිල"),money(selected.sell))}</div><div className="catalogue-profits">{[{title:l("Retail profit","සිල්ලර ලාභය"),price:selected.sell},{title:l("Wholesale profit","තොග ලාභය"),price:selected.wholesale}].map((v,i)=><div key={i} className={i?"wholesale":""}><small>{v.title}</small><strong>{v.price===undefined?"—":money(v.price-selected.buy)}</strong><small>{v.price&&v.price>0?((v.price-selected.buy)/v.price*100).toFixed(1)+"%":"—"}</small></div>)}</div></div><div className="catalogue-detail-section"><h3><LocalOfferOutlined/>{l("Pricing & Discount Rules","මිල හා වට්ටම් නීති")} <small>{selected.pricingRules?.length??0}</small></h3>{selected.pricingRules?.length?selected.pricingRules.map((r,i)=><div key={i} className="catalogue-rule"><div><strong>{names[r.type][si?1:0]}</strong><small>{ruleSummary(r,si)}</small></div>{r.enabled?<CheckCircleOutlined className="rule-enabled"/>:<BlockOutlined className="rule-disabled"/>}</div>):<span className="catalogue-muted">{l("No pricing rules","මිල හා වට්ටම් නීති නොමැත")}</span>}</div></div>:<div className="catalogue-empty"><Inventory2Outlined/><strong>{l("Select a product","භාණ්ඩයක් තෝරන්න")}</strong></div>}</section><div className="catalogue-actions"><button className="catalogue-control soft" disabled={!selected?.barcode.trim()} onClick={()=>{previousPrintQuantity.current="1";setPrintQuantity("1");setPrintOpen(true)}}><LocalPrintshopOutlined/>{l("Print Barcode","බාර්කෝඩ් මුද්‍රණය")}</button><button className="catalogue-control soft" disabled={!selected} onClick={()=>selected&&p.onEdit(selected)}><EditOutlined/>{l("Edit Product","භාණ්ඩය සංස්කරණය කරන්න")}</button></div></aside>
 <Dialog className="catalogue-print-dialog" open={printOpen&&!!selected} onClose={()=>setPrintOpen(false)} maxWidth="xs" fullWidth>
   <DialogTitle>{l("Print Barcode","බාර්කෝඩ් මුද්‍රණය")}</DialogTitle>
   <DialogContent>
     <div className="catalogue-print-label" ref={printRef}>{selected&&<><strong>{displayName(selected)}</strong><BarcodeDisplay value={selected.barcode} format={ean13(selected.barcode)?"EAN13":"CODE128"} showDownload={false} height={65} width={1.5}/></>}</div>
     <div className="catalogue-print-quantity">
       <label htmlFor="catalogue-print-quantity-input">{l("Print quantity","මුද්‍රණය කරන ප්‍රමාණය")}</label>
       <div className="catalogue-print-stepper">
         <button type="button" aria-label={l("Decrease quantity","ප්‍රමාණය අඩු කරන්න")} disabled={validPrintQuantity&&printCount===1} onClick={()=>adjustPrintQuantity(-1)}><Remove/></button>
         <input id="catalogue-print-quantity-input" type="number" min={1} max={maxPrintQuantity} step={1} inputMode="numeric" value={printQuantity} onChange={e=>setPrintQuantity(e.target.value)} onFocus={()=>{if(validPrintQuantity)previousPrintQuantity.current=printQuantity;setPrintQuantity("")}} onBlur={e=>{if(e.target.value==="")setPrintQuantity(previousPrintQuantity.current)}} aria-invalid={printQuantity!==""&&!validPrintQuantity} aria-describedby={printQuantity!==""&&!validPrintQuantity?"catalogue-print-quantity-error":undefined}/>
         <button type="button" aria-label={l("Increase quantity","ප්‍රමාණය වැඩි කරන්න")} disabled={validPrintQuantity&&printCount===maxPrintQuantity} onClick={()=>adjustPrintQuantity(1)}><Add/></button>
       </div>
     </div>
     {printQuantity!==""&&!validPrintQuantity&&<p id="catalogue-print-quantity-error" className="catalogue-print-error" role="alert">{l("Enter a whole number from 1 to 1,000.","1 සිට 1,000 දක්වා පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න.")}</p>}
   </DialogContent>
   <DialogActions>
     <Button className="catalogue-print-close" onClick={()=>setPrintOpen(false)}>{l("Close","වසන්න")}</Button>
     <Button className="catalogue-print-submit" variant="contained" disabled={!validPrintQuantity} startIcon={<LocalPrintshopOutlined/>} onClick={print}>{l("Print","මුද්‍රණය")}{validPrintQuantity?` (${printCount})`:""}</Button>
   </DialogActions>
 </Dialog><AppSnackbar open={!!warning} severity="warning" message={warning} onClose={()=>setWarning("")} autoHideDuration={2000}/>
 {p.keyboardOpen&&<div className="pos-keyboard-overlay catalogue-keyboard-overlay"><SinhalaTouchKeyboard value={p.search} onChange={changeSearch} onDone={()=>p.setKeyboardOpen(false)} onClose={()=>p.setKeyboardOpen(false)} inputRef={p.searchRef}/></div>}
 </div>
}
