import SellingUnitsDialog from "./SellingUnitsDialog";
import { readQuickSaleSkus, saveQuickSaleSkus } from "./quickSalePreferences";
import {allProductBarcodes,sellingUnitIssue,type SellingUnit} from "./sellingUnits";
import ProductCatalogue from "./ProductCatalogue";
import BarcodePrintDialog from "./BarcodePrintDialog";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import AppSnackbar from "../../components/common/AppSnackbar";
import PosDropdown from "../../components/common/PosDropdown";
import { productText } from "./productTranslations";
import { categoryOptions, nextPlu, pluRange, formatPlu, validPlu } from "./pluTemplate";
import ProductCategorySelector from "./ProductCategorySelector";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import { Add, ArrowBack, DeleteOutlined, EditOutlined, ImageOutlined, InfoOutlined, Inventory2Outlined, LocalPrintshopOutlined, QrCodeScannerOutlined, SaveOutlined, LayersOutlined, PaymentsOutlined, ViewWeekOutlined, WarningAmberOutlined, CloseOutlined } from "@mui/icons-material";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Menu, MenuItem, Switch } from "@mui/material";
import BarcodeDisplay from "../../components/common/BarcodeDisplay/BarcodeDisplay";
import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import BulkProductsPage from "./BulkProductsPage";
import type { InventoryProduct } from "../inventory/InventoryPage";
import type { ProductOptions } from "./productApi";
import type { CatalogItem } from "../../retailApi";
import "./ProductsPage.css";
import PricingRules from "./PricingRules";
import MobileImageUpload from "./MobileImageUpload";

export type ProductEditorNavigation = {requestLeave:(proceed:()=>void)=>boolean};
type Props = { productEditorNavigationRef?:{current:ProductEditorNavigation|null}; terminalId?:string; catalogItems?:CatalogItem[]; initialScanProduct?:InventoryProduct; initialBarcode?:string; onExit?:()=>void; language?: "EN" | "SI"; openNewOnMount?: boolean; products: InventoryProduct[]; setProducts: Dispatch<SetStateAction<InventoryProduct[]>>; onNotice: (message: string) => void; persist?: (rows: InventoryProduct[], original?: string, grouped?: boolean) => Promise<void>; reference?: ProductOptions; thumbnailToken?: string; loadImages?: (familyId: string) => Promise<string[]> };
const blank:InventoryProduct = {id:"",name:"",category:"",barcode:"",unit:"Pack",stock:0,buy:0,sell:0,reorder:10,emoji:"📦",brand:"",description:"",maxStock:0,active:true,images:[]};
const isValidEan13=(value:string):boolean=>{if(!/^\d{13}$/.test(value))return false;let sum=0;for(let i=0;i<12;i++)sum+=Number(value[i])*(i%2===0?1:3);return (10-sum%10)%10===Number(value[12]);};
const legacyCategories=["Groceries","Beverages","Household","Personal Care","Snacks","Others"];
const units=["Bag","Bottle","Pack","Piece","Box","Kg","Litre","Gram","Carton","Dozen"];
const nextSku=(products:InventoryProduct[],reserved:string[]=[])=>"PRD-"+String(Math.max(0,...[...products.map(p=>p.id),...reserved].map(id=>Number(id.replace(/^PRD-/,""))||0))+1).padStart(5,"0");
const offerId=()=>Math.random().toString(36).slice(2,10);


// Focus clears the displayed value without changing the draft until the user types.
function ProductNumberInput({value,min,step,onValueChange}:{value:number|string;min:string;step?:string;onValueChange:(value:string)=>void}){
  const [draft,setDraft]=useState<string>();
  return <input type="number" min={min} step={step} inputMode="decimal" value={draft??value} onFocus={()=>setDraft("")} onBlur={()=>setDraft(undefined)} onChange={e=>{setDraft(e.target.value);onValueChange(e.target.value)}}/>;
}

export default function ProductsPage({products,setProducts,onNotice,openNewOnMount=false,language="EN",persist,reference,loadImages,thumbnailToken,initialScanProduct,initialBarcode,onExit,catalogItems,terminalId,productEditorNavigationRef}:Props) {
 const t=(value:string)=>productText(language,value);
 const sinhalaValueClass=(value:string|undefined)=>language==="SI"&&/[\u0D80-\u0DFF]/.test(value??"")?"products-sinhala-value":undefined;
 const money=(n:number)=>(language==="SI"?"රු. ":"Rs. ")+n.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});

  const [quickSaleDraft,setQuickSaleDraft]=useState(()=>readQuickSaleSkus(terminalId));
  const [bulkOpen,setBulkOpen]=useState(false);
  const [bulkDrafts,setBulkDrafts]=useState<InventoryProduct[]>([]);
  const [bulkEditIndices,setBulkEditIndices]=useState<number[]>([]);
  const reservedProducts=bulkOpen?[...products,...bulkDrafts.filter((_,i)=>!bulkEditIndices.includes(i))]:products;
  const [search,setSearch]=useState("");
  const [selectedProductId,setSelectedProductId]=useState("");
  const [catalogueStatus,setCatalogueStatus]=useState("all");
  const [catalogueGroup,setCatalogueGroup]=useState("");
  const [catalogueCategory,setCatalogueCategory]=useState("");
  const [cataloguePage,setCataloguePage]=useState(0);
  const [catalogueSize,setCatalogueSize]=useState("auto");
  const [editing,setEditing]=useState<InventoryProduct|null>(()=>initialScanProduct?{...initialScanProduct,generatedPlu:false}:openNewOnMount||initialBarcode ? { ...blank, id: nextSku(products),barcode:initialBarcode??"" } : null);
  const [originalId,setOriginalId]=useState<string|null>(initialScanProduct?.id??null);
  const [variants,setVariants]=useState<InventoryProduct[]>(()=>initialScanProduct?products.filter(x=>x.id!==initialScanProduct.id&&(x.familyId||x.id)===(initialScanProduct.familyId||initialScanProduct.id)).map(x=>({...x,images:initialScanProduct.images,generatedPlu:false})):[]);
  const [selectedImage,setSelectedImage]=useState(0);
  const [scannerOpen,setScannerOpen]=useState(false);
  const [printOpen,setPrintOpen]=useState(false);
  const [scanForSearch,setScanForSearch]=useState(false);
  const [searchKeyboardOpen,setSearchKeyboardOpen]=useState(false);
  const searchRef=useRef<HTMLInputElement>(null);
  const [formError,setFormError]=useState("");
  const [discardOpen,setDiscardOpen]=useState(false);
  const pendingProductNavigation=useRef<(()=>void)|null>(null);
  const [removeVariantOpen,setRemoveVariantOpen]=useState(false);
  const [sellingUnitsOpen,setSellingUnitsOpen]=useState(false);
  const [unitEditor,setUnitEditor]=useState<{productId:string;index:number}|null>(()=>{
    const index=initialScanProduct?.sellingUnits?.findIndex(u=>!!u.barcode&&u.barcode===initialBarcode)??-1;
    return initialScanProduct&&index>=0?{productId:initialScanProduct.id,index}:null;
  });
  const selectedUnitIndex=editing&&unitEditor&&unitEditor.productId===editing.id?unitEditor.index:-1;
  const selectedSellingUnit=editing?.sellingUnits?.[selectedUnitIndex];
  const activeBarcode=selectedSellingUnit?.barcode??editing?.barcode??"";
  const lockedUnitBarcode=!!selectedSellingUnit?.id;
  const hasSavedSellingUnits=!!editing?.sellingUnits?.some(u=>!!u.id);
  const unitName=(name:string)=>language==="SI"?(({"¼ bottle":"බෝතල් ¼","½ bottle":"බෝතල් ½","1 bottle":"බෝතල් 1","Litre":"ලීටර්"} as Record<string,string>)[name]??name):name;
  const categories=categoryOptions(reference?.categories, [...legacyCategories,...products.map(p=>p.category)]);
  const selectedRange=pluRange(editing?.category ?? "");
  const fileRef=useRef<HTMLInputElement|null>(null);
  const cameraRef=useRef<HTMLInputElement|null>(null);
  const [imageMenu,setImageMenu]=useState<HTMLElement|null>(null);
  const [transferHelp,setTransferHelp]=useState<"bluetooth"|"mobile"|null>(null);
  const replaceIndex=useRef<number|null>(null);
  const supplierNames=useMemo(()=>Array.from(new Set([...(reference?.suppliers ?? []), ...products.flatMap(p=>(p.supplierOffers||[]).map(o=>o.supplier.trim()))].filter(Boolean))).sort((a,b)=>a.localeCompare(b)),[products, reference]);
  const selectedSupplier=editing?.supplierOffers?.find(o=>o.preferred)?.supplier||"";
  const selectSupplier=(name:string)=>{
    setEditing(p=>{
      if(!p)return p;
      const current=p.supplierOffers||[];
      if(!name)return {...p,supplierOffers:current.map(o=>({...o,preferred:false}))};
      const existing=current.find(o=>o.supplier===name);
      return {...p,supplierOffers:existing?current.map(o=>({...o,preferred:o.supplier===name})):[...current.map(o=>({...o,preferred:false})),{id:offerId(),supplier:name,cost:p.buy,preferred:true,supplierSku:""}]};
    });
  };
  const known=useMemo(()=>products.flatMap(p=>[p.name,p.brand||"",p.description||"",p.variantName||""]),[products]);
  const imageRequest = useRef(0);
  const openEditor=async(p?:InventoryProduct)=>{
    const request = ++imageRequest.current;
    const family=p?.familyId||p?.id;
    if (p?.familyId && loadImages) {
      try {
        const images = await loadImages(p.familyId);
        if (request !== imageRequest.current) return;
        p = { ...p, images };
      } catch (error) {
        if (request === imageRequest.current) onNotice(error instanceof Error ? error.message : 'Images could not be loaded.');
        return;
      }
    }
    const siblings=p?products.filter(x=>(x.familyId||x.id)===family):[];
    const draft=p?{...p,generatedPlu:false,images:[...(p.images||[])],supplierOffers:(p.supplierOffers||[]).map(x=>({...x}))}:{...blank,id:nextSku(products),variantName:"",familyId:"",supplierOffers:[]};
    setOriginalId(p?.id??null);setVariants(siblings.filter(x=>x.id!==p?.id).map(x=>({...x,generatedPlu:false,images:p?.images,supplierOffers:(x.supplierOffers||[]).map(o=>({...o}))})));
    const quickSale=readQuickSaleSkus(terminalId);if(!p)quickSale.delete(draft.id);setQuickSaleDraft(quickSale);
    setUnitEditor(null);setSellingUnitsOpen(false);setEditing(draft);setSelectedImage(0);setFormError("");
  };
  const openBulkEditor=(index?:number)=>{
    const selected=index===undefined?undefined:bulkDrafts[index];
    const indices=selected&&index!==undefined?bulkDrafts.flatMap((p,i)=>i===index||(selected.familyId&&p.familyId===selected.familyId)?[i]:[]):[];
    const occupied=[...products,...bulkDrafts.filter((_,i)=>!indices.includes(i))];
    const taken=new Set(occupied.map(p=>p.id));
    const normalize=(p:InventoryProduct)=>{
      const id=taken.has(p.id)||!p.id.trim()?nextSku(occupied,[...taken]):p.id;
      taken.add(id);
      return {...p,id,images:[...(p.images||[])],supplierOffers:(p.supplierOffers||[]).map(o=>({...o}))};
    };
    const rows=indices.map(i=>normalize(bulkDrafts[i]));
    const chosen=index===undefined?undefined:rows[indices.indexOf(index)];
    setBulkEditIndices(indices);setOriginalId(chosen?.id??null);
    setVariants(rows.filter(p=>p.id!==chosen?.id));
    setUnitEditor(null);setSellingUnitsOpen(false);setEditing(chosen??{...blank,id:nextSku(occupied),variantName:"",familyId:"",supplierOffers:[]});
    setSelectedImage(0);setFormError("");setScannerOpen(false);setScanForSearch(false);
  };
  const update=<K extends keyof InventoryProduct>(field:K,value:InventoryProduct[K])=>setEditing(p=>p?{...p,[field]:value,...(field==="barcode"&&value!==p.barcode?{generatedPlu:false}:{})}:p);
  const patchSelectedUnit=(patch:Partial<SellingUnit>)=>setEditing(p=>{
    if(!p||!unitEditor||p.id!==unitEditor.productId)return p;
    const rows=p.sellingUnits??[];if(!rows[selectedUnitIndex])return p;
    return {...p,sellingUnits:rows.map((u,i)=>i===selectedUnitIndex?{...u,...patch}:u)};
  });
  const updateEditorBarcode=(value:string)=>{
    if(selectedSellingUnit){if(!lockedUnitBarcode)patchSelectedUnit({barcode:value});}
    else update("barcode",value);
  };
  const applySellingUnits=(rows:SellingUnit[])=>{
    if(!editing)return;
    update("sellingUnits",rows);
    const missingPrice=rows.findIndex(u=>!Number.isFinite(u.retail)||u.retail<0);
    setUnitEditor(rows.length?{productId:editing.id,index:missingPrice>=0?missingPrice:0}:null);
    setSellingUnitsOpen(false);
    setFormError("");
  };
  const sharedFields=(p:InventoryProduct,source:InventoryProduct)=>({...p,name:source.name,category:source.category,brand:source.brand,description:source.description,active:source.active,images:source.images,imagesChanged:source.imagesChanged||p.imagesChanged});
  const editorRows=editing?[...variants,editing].map(p=>sharedFields(p,editing)):[];
  const familyKey=editing?.familyId||originalId||editorRows[0]?.id;
  const existingFamily=bulkOpen?[]:products.filter(p=>(p.familyId||p.id)===familyKey);
  const externalRows=reservedProducts.filter(p=>!existingFamily.some(old=>old.id===p.id));
  const variantIssue=(p:InventoryProduct)=>{
    const si=language==="SI";
    if(!p.name.trim()||!p.id.trim()||!p.category||!p.unit||![p.buy,p.sell,p.stock,p.reorder].every(n=>Number.isFinite(n)&&n>=0))return si?"අත්‍යවශ්‍ය විස්තර පුරවන්න":"Complete required fields";
    if(editorRows.length>1&&!p.variantName?.trim())return si?"ප්‍රභේදයේ නම ඇතුළත් කරන්න":"Enter a variant name";
    if(editorRows.length>1&&editorRows.some(x=>x.id!==p.id&&x.variantName?.trim().toLowerCase()===p.variantName?.trim().toLowerCase()))return si?"ප්‍රභේදයේ නම නැවත යෙදී ඇත":"Duplicate variant name";
    if(p.maxStock!==undefined&&(!Number.isFinite(p.maxStock)||p.maxStock<0||p.maxStock>0&&p.maxStock<p.reorder))return si?"උපරිම තොගය පරීක්ෂා කරන්න":"Check maximum stock";
    if(p.wholesale!==undefined&&(!Number.isFinite(p.wholesale)||p.wholesale<=0)||p.pricingRules?.some(r=>r.type==="wholesale"&&p.wholesale===undefined))return si?"තොග මිල පරීක්ෂා කරන්න":"Check wholesale price";
    const missingPrice=p.sellingUnits?.find(u=>!Number.isFinite(u.retail)||u.retail<0||u.retail>1e12);
    if(missingPrice)return si?`${unitName(missingPrice.name)}: වලංගු සිල්ලර මිලක් ඇතුළත් කරන්න`:`${missingPrice.name}: Enter a valid retail price`;
    const unitIssue=sellingUnitIssue(p.sellingUnits??[],p.unit);if(unitIssue)return unitIssue;
    const unitCodes=allProductBarcodes(p);if(new Set(unitCodes).size!==unitCodes.length||unitCodes.some(code=>externalRows.some(x=>allProductBarcodes(x).includes(code))||editorRows.some(x=>x.id!==p.id&&allProductBarcodes(x).includes(code))))return si?"බාර්කෝඩ් නැවත යෙදී ඇත":"Duplicate selling unit barcode";
    if(p.generatedPlu&&!validPlu(p.category,p.barcode.trim()))return si?"බාර්කෝඩ් පරාසය වැරදියි":"Invalid barcode range";
    if(externalRows.some(x=>x.id===p.id)||editorRows.filter(x=>x.id===p.id).length>1)return si?"SKU නැවත යෙදී ඇත":"Duplicate SKU";
    if(p.barcode.trim()&&(externalRows.some(x=>x.barcode.trim()===p.barcode.trim())||editorRows.filter(x=>x.barcode.trim()===p.barcode.trim()).length>1))return si?"බාර්කෝඩ් නැවත යෙදී ඇත":"Duplicate barcode";
    return "";
  };
  const invalidVariants=editorRows.filter(p=>variantIssue(p));
  const canRemoveVariant=!!editing&&variants.length>0&&(bulkOpen||!products.some(p=>p.id===editing.id));
  const removeVariant=()=>{
    if(!editing||!canRemoveVariant)return;
    const next=variants[0];
    setVariants(variants.slice(1).map(p=>sharedFields(p,editing)));
    setEditing(sharedFields({...next,familyId:familyKey},editing));
    setSelectedImage(0);setFormError("");setRemoveVariantOpen(false);
  };
  const changeProductCategory=(value:string)=>{
    const change=(p:InventoryProduct)=>({...p,category:value,...(p.generatedPlu&&!validPlu(value,p.barcode)?{barcode:"",generatedPlu:false}:{})});
    setEditing(p=>p?change(p):p);setVariants(old=>old.map(change));setFormError("");
  };
  const generateBarcode=()=>{
    if(!editing||activeBarcode.trim()||lockedUnitBarcode)return;
    const used=[...(reference?.occupiedPlu??[]),...reservedProducts.flatMap(p=>[...allProductBarcodes(p),p.id]),...variants.flatMap(p=>[...allProductBarcodes(p),p.id]),...allProductBarcodes(editing),editing.id];
    try{const code=nextPlu(editing.category,used);if(selectedSellingUnit)patchSelectedUnit({barcode:code});else setEditing(p=>p?{...p,barcode:code,generatedPlu:true}:p);setFormError("");}
    catch(error){setFormError(t(error instanceof Error?error.message:"Unable to generate a unique barcode."));}
  };
  const switchVariant=(id:string)=>{
    if(!editing||id===editing.id)return;
    const next=variants.find(v=>v.id===id);if(!next)return;
    setVariants(old=>[...old.filter(v=>v.id!==id).map(v=>sharedFields(v,editing)),editing]);
    setEditing(sharedFields(next,editing));setSelectedImage(0);setFormError("");
  };
  const addVariant=()=>{
    if(!editing)return;
    const id=nextSku(reservedProducts,[editing.id,...variants.map(v=>v.id)]);
    setQuickSaleDraft(old=>{const next=new Set(old);next.delete(id);return next;});
    const family=editing.familyId||originalId||editing.id;
    setVariants(old=>[...old.map(p=>({...sharedFields(p,editing),familyId:family})),{...editing,familyId:family}]);
    setEditing({...editing,id,familyId:family,variantName:"",barcode:"",generatedPlu:false,buy:NaN,sell:NaN,stock:0,reorder:10,maxStock:0,supplierOffers:[],wholesale:undefined,pricingRules:[],sellingUnits:[],images:[...(editing.images||[])]});
    setSelectedImage(0);setFormError("");
  };
  const saving = useRef(false);
  // Module navigation must go through the very same confirmation as Back.
  useLayoutEffect(()=>{
    if(!productEditorNavigationRef)return;
    const guard:ProductEditorNavigation={requestLeave:(proceed)=>{
      if(!editing)return false;
      if(saving.current){
        onNotice(language==="SI"?"භාණ්ඩය සුරැකෙන තුරු රැඳී සිටින්න.":"Wait for the product to finish saving.");
        return true;
      }
      pendingProductNavigation.current=proceed;
      setDiscardOpen(true);
      return true;
    }};
    productEditorNavigationRef.current=guard;
    return ()=>{if(productEditorNavigationRef.current===guard)productEditorNavigationRef.current=null;};
  },[editing,productEditorNavigationRef,onNotice,language]);
  const stayInProduct=()=>{
    pendingProductNavigation.current=null;
    setDiscardOpen(false);
  };
  const requestProductBack=()=>{
    if(saving.current)return;
    pendingProductNavigation.current=null;
    setDiscardOpen(true);
  };
  const discardProduct=()=>{
    if(saving.current)return;
    const proceed=pendingProductNavigation.current;
    pendingProductNavigation.current=null;
    setDiscardOpen(false);setEditing(null);setVariants([]);setBulkEditIndices([]);setOriginalId(null);setFormError("");
    if(proceed)proceed();else onExit?.();
  };
  const save=async()=>{
    if(!editing || saving.current)return;
    if(invalidVariants.length){const first=invalidVariants[0];if(first.id!==editing.id)switchVariant(first.id);const missingPrice=first.sellingUnits?.findIndex(u=>!Number.isFinite(u.retail)||u.retail<0||u.retail>1e12)??-1;if(missingPrice>=0)setUnitEditor({productId:first.id,index:missingPrice});setFormError((first.variantName||first.id)+": "+variantIssue(first));return;}
    const all=[...variants,editing].map(p=>({...p,name:editing.name,category:editing.category,brand:editing.brand,description:editing.description,active:editing.active,barcode:p.barcode.trim(),sellingUnits:p.sellingUnits?.map(u=>({...u,retail:Number(u.retail.toFixed(2)),barcode:u.barcode.trim()}))}));
    if(all.some(p=>!p.name.trim()||!p.id.trim()||!p.category||!p.unit||![p.buy,p.sell,p.stock,p.reorder].every(n=>Number.isFinite(n)&&n>=0)||p.maxStock!==undefined&&(!Number.isFinite(p.maxStock)||p.maxStock<0))){setFormError(t("Complete all required fields with valid non-negative numbers."));return;}
    if(all.some(p=>p.wholesale!==undefined&&(!Number.isFinite(p.wholesale)||p.wholesale<=0)||p.pricingRules?.some(r=>r.type==="wholesale"&&p.wholesale===undefined))){setFormError(language==="SI"?"වලංගු තොග මිලක් ඇතුළත් කරන්න.":"Enter a valid wholesale price for wholesale rules.");return;}
    if(all.some(p=>p.generatedPlu&&!validPlu(editing.category,p.barcode.trim()))){setFormError(t("Internal barcode is outside the selected category range."));return;}
    const ids=all.map(p=>p.id),codes=all.map(p=>p.barcode.trim()).filter(Boolean);
    if(new Set(ids).size!==ids.length||new Set(codes).size!==codes.length){setFormError(t("Each variant must have a unique SKU and barcode."));return;}
    const family=editing.familyId||originalId||all[0].id;
    const previous=bulkOpen?[]:products.filter(p=>(p.familyId||p.id)===family);
    if(all.some(p=>reservedProducts.some(existing=>existing.id===p.id&&!previous.some(old=>old.id===existing.id)))){setFormError(t("A product SKU already exists."));return;}
    if(all.some(p=>p.barcode&&reservedProducts.some(existing=>existing.barcode===p.barcode&&!previous.some(old=>old.id===existing.id)))){setFormError(t("A barcode is already assigned to another product."));return;}
    const saved=all.map(p=>({...p,familyId:family,name:editing.name,category:editing.category,brand:editing.brand,description:editing.description,active:editing.active,images:editing.images,imagesChanged:editing.imagesChanged||p.imagesChanged}));
    if(bulkOpen){
      setBulkDrafts(old=>{
        if(!bulkEditIndices.length)return [...old,...saved];
        const first=Math.min(...bulkEditIndices);
        return old.flatMap((p,i)=>i===first?saved:bulkEditIndices.includes(i)?[]:[p]);
      });
      setEditing(null);setVariants([]);setBulkEditIndices([]);setOriginalId(null);setFormError("");
      return;
    }
    saving.current = true;
    try {
      if (persist) await persist(saved, originalId ?? undefined, true);
      else setProducts(old=>[...old.filter(p=>!previous.some(x=>x.id===p.id)),...saved.map(p=>({...p,generatedPlu:false}))]);
      saveQuickSaleSkus(terminalId,new Map(saved.map(p=>[p.id,quickSaleDraft.has(p.id)])));
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Product could not be saved.');
      return;
    } finally { saving.current = false; }
    setSelectedProductId(editing.id);setEditing(null);setVariants([]);setFormError("");onNotice(t(originalId?"Product variants updated.":"Product and variants added."));onExit?.();
  };
  const addImageFiles=async(files:File[])=>{
    const draft=editing;
    if(!draft)return;
    const replacement=replaceIndex.current;replaceIndex.current=null;
    const slots=replacement===null?Math.max(0,5-(draft.images?.length||0)):1;
    if(files.length>slots)setFormError(t("You can add up to five product images."));
    const results:string[]=[];
    for(const file of files.slice(0,slots)){
      if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)||file.size>2*1024*1024){setFormError(language==="SI"?"PNG, JPEG, WebP හෝ GIF (2 MB දක්වා) තෝරන්න.":"Choose PNG, JPEG, WebP or GIF images up to 2 MB.");continue;}
      try{const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("Invalid image"));reader.onerror=reject;reader.readAsDataURL(file);});
      const img=new Image();img.src=data;await img.decode();results.push(data);}catch{setFormError(language==="SI"?"ඡායාරූපය කියවිය නොහැක.":"Image could not be decoded.");}
    }
    if(!results.length)return;
    setEditing(p=>{if(!p||p.id!==draft.id)return p;const images=[...(p.images||[])];if(replacement!==null&&replacement<images.length)images[replacement]=results[0];else images.push(...results.slice(0,5-images.length));return {...p,imagesChanged:true,images};});
  };
  const uploadImages=(event:ChangeEvent<HTMLInputElement>)=>{const files=Array.from(event.target.files||[]);event.target.value="";void addImageFiles(files);};
  const removeImage=(index:number)=>{setEditing(p=>p?{...p,imagesChanged:true,images:(p.images||[]).filter((_,i)=>i!==index)}:p);setSelectedImage(0);};
  const printBarcode=()=>{if(activeBarcode.trim())setPrintOpen(true);};
  useEffect(()=>{if(!editing)return;const listener=(e:KeyboardEvent)=>{if(e.key==="F10"&&!e.defaultPrevented&&!e.repeat&&!scannerOpen&&!printOpen&&!discardOpen&&!removeVariantOpen&&!sellingUnitsOpen&&!transferHelp&&!imageMenu){e.preventDefault();save();}else if(e.key==="Escape"&&onExit&&!scannerOpen&&!printOpen&&!discardOpen&&!removeVariantOpen&&!sellingUnitsOpen&&!transferHelp&&!imageMenu&&!saving.current){e.preventDefault();setDiscardOpen(true);}};window.addEventListener("keydown",listener);return()=>window.removeEventListener("keydown",listener);});
  return <>{bulkOpen&&<div style={{display:editing?"none":"contents"}}><BulkProductsPage language={language} products={products} setProducts={setProducts} persist={persist} drafts={bulkDrafts} setDrafts={setBulkDrafts} editorOpen={!!editing} onOpenEditor={openBulkEditor} onNotice={onNotice} onBack={()=>{setBulkOpen(false);setBulkDrafts([]);setBulkEditIndices([])}}/></div>}{(!bulkOpen||editing)&&<div data-pos-shortcut-protected={editing?"true":undefined} data-products-language={language==="SI"?"si":"en"} className={`products-page ${editing ? "products-page--editing" : "products-page--listing"}`}>
    {!editing?<ProductCatalogue catalogItems={catalogItems} products={products} language={language} thumbnailToken={thumbnailToken} search={search} setSearch={setSearch} searchRef={searchRef} keyboardOpen={searchKeyboardOpen} setKeyboardOpen={setSearchKeyboardOpen} selectedId={selectedProductId} setSelectedId={setSelectedProductId} status={catalogueStatus} setStatus={setCatalogueStatus} group={catalogueGroup} setGroup={setCatalogueGroup} category={catalogueCategory} setCategory={setCatalogueCategory} page={cataloguePage} setPage={setCataloguePage} size={catalogueSize} setSize={setCatalogueSize} onScan={()=>{setScanForSearch(true);setScannerOpen(true)}} onAdd={()=>{void openEditor()}} onBulk={()=>{setSearchKeyboardOpen(false);setBulkOpen(true)}} onEdit={p=>{void openEditor(p)}}/>:<><div className="products-editor">
      <div className="products-editor-left">
      <section className="products-panel products-info"><div className="products-info-heading"><h2><InfoOutlined/> {t("Product Information")}</h2><label className="products-active-inline"><Switch className="products-compact-switch" slotProps={{input:{"aria-label":t("Active")}}} checked={editing.active===true} onChange={e=>update("active",e.target.checked)} color="success" size="small"/><span>{t(editing.active===true?"Active":"Inactive")}</span></label></div>
        <label>{t("Product Name *")}<input className={sinhalaValueClass(editing.name)} value={editing.name} onChange={e=>update("name",e.target.value)} placeholder={t("Product name")}/><SinglishSuggestions enabled={language==="SI"} known={known} value={editing.name||""} onChange={v=>update("name",v)}/></label>
        <ProductCategorySelector key={editing.familyId||editing.id} value={editing.category} onChange={changeProductCategory} categories={categories} language={language} dashboardMenu/>
        <label>{t("Brand")}<input className={sinhalaValueClass(editing.brand)} value={editing.brand||""} onChange={e=>update("brand",e.target.value)} placeholder={t("Brand name (optional)")}/><SinglishSuggestions enabled={language==="SI"} known={known} value={editing.brand||""} onChange={v=>update("brand",v)}/></label>
        <label>{t("Supplier")}<PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} value={selectedSupplier} onChange={e=>selectSupplier(e.target.value)}><option value="">{t("No supplier selected")}</option>{selectedSupplier&&!supplierNames.includes(selectedSupplier)&&<option value={selectedSupplier}>{selectedSupplier}</option>}{supplierNames.map(name=><option key={name} value={name}>{name}</option>)}</PosDropdown></label>
        <label>{t("Description (Optional)")}<textarea className={sinhalaValueClass(editing.description)} rows={3} maxLength={250} value={editing.description||""} onChange={e=>update("description",e.target.value)} placeholder={t("Describe this product...")}/><SinglishSuggestions enabled={language==="SI"} known={known} maxLength={250} value={editing.description||""} onChange={v=>update("description",v)}/></label><span className="products-char-count">{(editing.description||"").length} / 250</span>
        
        
      </section>
      <section className="products-panel products-pricing"><h2><PaymentsOutlined/>{t("Pricing")}{selectedSellingUnit?<small className="products-price-variant">{unitName(selectedSellingUnit.name)}</small>:editorRows.length>1&&<small className="products-price-variant">{editing.variantName?.trim()&&editing.variantName!=="Default"?editing.variantName:editing.name}</small>}</h2>
        {selectedSellingUnit?<div className="products-selling-unit-price">
          <label>{language==="SI"?"සිල්ලර මිල (රු.) *":"Retail price (Rs.) *"}<ProductNumberInput key={editing.id+"-unit-price-"+selectedUnitIndex} min="0" step="0.01" value={Number.isFinite(selectedSellingUnit.retail)?selectedSellingUnit.retail:""} onValueChange={v=>patchSelectedUnit({retail:v===""?NaN:Number(v)})}/></label>
          <p className="products-note">{language==="SI"?"මෙම මිල තෝරාගත් විකුණුම් ඒකකයට අදාළ වේ.":"This price applies to the selected selling unit."}</p>
        </div>:<><div className="products-price-grid"><label>{t("Buying Price (Rs.) *").replace(/\s+\*$/,"\u00a0*")}<ProductNumberInput key={editing.id+"-buy"} min="0" step="0.01" value={Number.isFinite(editing.buy)?editing.buy:""} onValueChange={v=>update("buy",v===""?NaN:Number(v))}/></label><label>{language==="SI"?"තොග මිල":"Wholesale price"}<ProductNumberInput key={editing.id+"-wholesale"} min="0" step="0.01" value={editing.wholesale??""} onValueChange={v=>update("wholesale",v===""?undefined:Number(v))}/></label><label>{language==="SI"?"සිල්ලර මිල\u00a0*":"Retail price\u00a0*"}<ProductNumberInput key={editing.id+"-sell"} min="0" step="0.01" value={Number.isFinite(editing.sell)?editing.sell:""} onValueChange={v=>update("sell",v===""?NaN:Number(v))}/></label></div>
        {editing.wholesale!==undefined&&Number.isFinite(editing.wholesale)&&Number.isFinite(editing.sell)&&editing.wholesale>editing.sell&&<p className="products-wholesale-price-warning" role="status"><WarningAmberOutlined/>{language==="SI"?"තොග මිල සිල්ලර මිලට වඩා වැඩියි.":"Wholesale price is higher than retail price."}</p>}
        <div className="products-profit-grid">{[{name:language==="SI"?"සිල්ලර ලාභය":"Retail profit",price:editing.sell},{name:language==="SI"?"තොග ලාභය":"Wholesale profit",price:editing.wholesale}].map((p,i)=><div className={"products-profit "+(i?"wholesale":"retail")} key={i}><small>{p.name}</small><strong>{p.price===undefined||!Number.isFinite(p.price)||!Number.isFinite(editing.buy)?"—":money(p.price-editing.buy)}</strong><small>{p.price&&p.price>0&&Number.isFinite(editing.buy)?((p.price-editing.buy)/p.price*100).toFixed(1)+"% "+(language==="SI"?"ලාභ ආන්තිකය":"margin"):"—"}</small></div>)}</div></>}
      </section>

    </div>
    <div className="products-editor-middle">
      <section className="products-panel"><h2><LayersOutlined/> {t("Variants")}<small className="products-variant-count">{editorRows.length} {language==="SI"?"භාණ්ඩ":"items"}</small></h2>
        <div className="products-variant-toolbar"><label>{t("Selected Variant")}<PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} value={editing.id} onChange={e=>switchVariant(e.target.value)}>{[...editorRows].sort((a,b)=>a.id.localeCompare(b.id)).map(v=><option value={v.id} key={v.id}>{variantIssue(v)?"⚠ ":"✓ "}{v.variantName&&v.variantName!=="Default"?v.variantName:editing.name||t("New Product")}</option>)}</PosDropdown></label><button type="button" className="products-outline-action" onClick={addVariant}><Add/> {t("Add Variant")}</button></div>
        {editorRows.length>1&&<div className="products-variant-validation"><span className={invalidVariants.length?"needs-attention":"ready"}>{invalidVariants.length?`${invalidVariants.length} ${language==="SI"?"නිවැරදි කළ යුතුයි":"need attention"}`:language==="SI"?"සියල්ල නිවැරදියි":"All variants ready"}</span>{canRemoveVariant&&<button type="button" onClick={()=>setRemoveVariantOpen(true)}><DeleteOutlined/>{language==="SI"?"ප්‍රභේදය ඉවත් කරන්න":"Remove variant"}</button>}</div>}<label>{t("Variant Name / Size")} <span className="products-optional-label">{language==="SI"?"(අත්‍යවශ්‍ය නොවේ)":"(optional)"}</span><input className={sinhalaValueClass(editing.variantName)} value={editing.variantName==="Default"?"":editing.variantName||""} onChange={e=>update("variantName",e.target.value)} placeholder={t("e.g. 500 ml, 1 L, Large")}/><SinglishSuggestions enabled={language==="SI"} known={known} value={editing.variantName||""} onChange={v=>update("variantName",v)}/></label>
        <div className="products-field-pair"><label>{t("Unit *")}<PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} value={editing.unit} disabled={!!editing.sellingUnits?.length} onChange={e=>update("unit",e.target.value)}>{units.map(c=><option key={c} value={c}>{t(c)}</option>)}</PosDropdown></label><label>{t("SKU (Auto)")}<input value={editing.id} readOnly title={t("Automatically assigned product code")}/></label></div>
        <div className="products-unit-toggles">
          {!bulkOpen&&<label className="products-active-inline"><Switch className="products-compact-switch" slotProps={{input:{"aria-label":language==="SI"?"ක්ෂණික විකුණුම්":"Quick Sale"}}} checked={quickSaleDraft.has(editing.id)} onChange={e=>{const checked=e.target.checked;setQuickSaleDraft(old=>{const next=new Set(old);if(checked)next.add(editing.id);else next.delete(editing.id);return next;});}} color="success" size="small"/><span>{language==="SI"?"ක්ෂණික විකුණුම්":"Quick Sale"}</span></label>}
          <label className="products-active-inline" title={hasSavedSellingUnits?(language==="SI"?"තොග ඉතිහාසය සඳහා සුරැකි ඒකක තබා ගත යුතුය.":"Saved units must be retained for stock history."):undefined}><Switch className="products-compact-switch" slotProps={{input:{"aria-label":language==="SI"?"වෙනත් ඒකකවලින් විකිණීම":"Sell in other units"}}} checked={sellingUnitsOpen||!!editing.sellingUnits?.length} disabled={hasSavedSellingUnits} onChange={()=>setSellingUnitsOpen(true)} color="success" size="small"/><span>{language==="SI"?"වෙනත් ඒකක":"Other units"}</span></label>
        </div>
        {!!editing.sellingUnits?.length&&<div className="products-variant-toolbar products-unit-toolbar">
          <label>{language==="SI"?"මිල හා බාර්කෝඩ් සඳහා ඒකකය":"Unit for price & barcode"}<PosDropdown dashboardMenu menuFontSize={language==="SI"?14:13} menuFontWeight={language==="SI"?undefined:600} value={selectedSellingUnit?String(selectedUnitIndex):"-1"} onChange={e=>{const index=Number(e.target.value);setUnitEditor(index>=0?{productId:editing.id,index}:null);}}><option value="-1">{language==="SI"?"මූලික ඒකකය":"Base unit"} ({t(editing.unit)})</option>{editing.sellingUnits.map((u,i)=><option key={u.id??i} value={String(i)}>{unitName(u.name)}{!Number.isFinite(u.retail)?" ⚠":""}</option>)}</PosDropdown></label>
          <button type="button" className="products-outline-action" onClick={()=>setSellingUnitsOpen(true)}><EditOutlined/>{language==="SI"?"විකුණුම් ඒකක සකසන්න":"Configure selling units"} ({editing.sellingUnits.length})</button>
        </div>}
        
      </section>
      <section className="products-panel products-stock"><h2><Inventory2Outlined/> {t("Stock &amp; Reorder")}</h2><div className="products-stock-grid">
        <label>{t("Current Stock *").replace(/\s+\*$/,"\u00a0*")}<div className="products-unit-input"><ProductNumberInput key={editing.id+"-stock"} min="0" value={editing.stock} onValueChange={v=>update("stock",Number(v))}/></div></label>
        <label>{t("Reorder Level *").replace(/\s+\*$/,"\u00a0*")}<div className="products-unit-input"><ProductNumberInput key={editing.id+"-reorder"} min="0" value={editing.reorder} onValueChange={v=>update("reorder",Number(v))}/></div></label>
        <label>{language==="SI"?"උපරිම තොගය":"Maximum stock"}<div className="products-unit-input"><ProductNumberInput key={editing.id+"-maxStock"} min="0" value={editing.maxStock||0} onValueChange={v=>update("maxStock",Number(v))}/></div></label></div>
      </section>

<section className="products-panel products-image-panel"><h2><ImageOutlined/> {t("Product Image")}{editorRows.length>1&&<small className="products-shared-images">{language==="SI"?"පොදු ඡායාරූප":"Shared images"}</small>}<small className="products-image-count">{editing.images?.length||0} / 5</small></h2><div className="products-preview" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();replaceIndex.current=null;void addImageFiles(Array.from(e.dataTransfer.files))}}>{editing.images?.length?<img src={editing.images[Math.min(selectedImage,editing.images.length-1)]} alt={editing.name||"Product preview"}/>:<div className="products-preview-placeholder"><Inventory2Outlined className="products-empty-icon"/><strong>{t(editing.name||"New Product")}</strong><small>{t("No image uploaded")}</small></div>}{editing.images?.length?<div className="products-image-actions"><button type="button" title={t("Replace image")} aria-label={t("Replace selected image")} onClick={()=>{replaceIndex.current=selectedImage;fileRef.current?.click()}}><EditOutlined/></button><button type="button" title={t("Remove image")} aria-label={t("Remove selected image")} onClick={()=>removeImage(selectedImage)}><DeleteOutlined/></button></div>:null}</div><div className="products-thumbnails">{(editing.images||[]).map((src,i)=><button type="button" className={selectedImage===i?"active":""} key={i} onClick={()=>setSelectedImage(i)}><img src={src} alt={language==="SI"?"භාණ්ඩ ඡායාරූපය "+(i+1):"Product image "+(i+1)}/></button>)}</div>{(editing.images||[]).length<5&&<button type="button" className="products-outline-action products-add-image-wide" onClick={e=>setImageMenu(e.currentTarget)}><Add/> {t("Add Image")} <span aria-hidden="true">▾</span></button>}<input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={uploadImages}/><input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={uploadImages}/><p className="products-note">{t("Upload up to 5 images (maximum 2 MB each).")}</p></section>
    </div><div className="products-editor-right"><section className="products-panel"><h2><ViewWeekOutlined/> {t("Barcode (for Printing)")}{selectedSellingUnit&&<small className="products-price-variant">{unitName(selectedSellingUnit.name)}</small>}</h2><div className="products-barcode-entry"><input aria-label={t("Barcode")} value={activeBarcode} readOnly={lockedUnitBarcode} onChange={e=>updateEditorBarcode(e.target.value)} placeholder={t("Scan or generate barcode")}/><button type="button" className="products-soft-green" disabled={lockedUnitBarcode} onClick={()=>{setScanForSearch(false);setScannerOpen(true);}}><QrCodeScannerOutlined/> {language==="SI"?"ස්කෑන්":t("Scan")}</button><button type="button" className="products-soft-green" disabled={lockedUnitBarcode||!!activeBarcode.trim()||!selectedRange} onClick={generateBarcode}><Add/> {t("Generate")}</button><button type="button" className="products-soft-green" disabled={!activeBarcode.trim()} onClick={printBarcode}><LocalPrintshopOutlined/> {language==="SI"?"මුද්‍රණය":"Print"}</button></div>{selectedRange&&<p className="products-note">{t("Internal barcode range")}: {formatPlu(selectedRange.start)}–{formatPlu(selectedRange.end)}</p>}{!activeBarcode.trim()&&!selectedRange&&<p className="products-note">{t("Select a category with an internal barcode range.")}</p>}<div className="products-barcode-print" aria-live="polite">{activeBarcode.trim()?<BarcodeDisplay value={activeBarcode.trim()} format={isValidEan13(activeBarcode.trim())?"EAN13":"CODE128"} height={62} width={2.5} fontSize={15} margin={4} background="#F1F4F2" showDownload={false}/>:<div className="products-barcode-empty"><ViewWeekOutlined/><span>{language==="SI"?"බාර්කෝඩ් එකක් එක් කර නැත":"No barcode added"}</span></div>}</div></section>{selectedSellingUnit&&<p className="products-note products-unit-rule-note">{language==="SI"?"මිල නීති මූලික ඒකකයට අදාළ වේ.":"Pricing rules below apply to the base unit."}</p>}<PricingRules key={editing.id} rules={editing.pricingRules??[]} wholesale={editing.wholesale} buy={editing.buy} retail={editing.sell} language={language} onChange={v=>update("pricingRules",v)}/></div>
    <footer className="products-editor-footer"><button className="products-secondary" onClick={requestProductBack}><ArrowBack/> {bulkOpen?(language==="SI"?"ආපසු ලැයිස්තුව වෙත":"Back to List"):t("Back to Products")}</button><button className="products-primary" onClick={save}><SaveOutlined/> {bulkOpen?(bulkEditIndices.length?(language==="SI"?"වෙනස්කම් යාවත්කාලීන කරන්න":"Update Product"):(language==="SI"?"එක් කරන්න":"Add to List")):t("Save Product (F10)").replace(/\s*\(F10\)$/,"")} {editorRows.length>1&&<span className="products-save-count">({editorRows.length})</span>} <kbd>F10</kbd></button></footer>
    </div><AppSnackbar open={Boolean(formError)} message={formError} severity="warning" autoHideDuration={2000} onClose={()=>setFormError("")}/></>}

    {printOpen&&editing&&<BarcodePrintDialog name={[editing.name.trim(),editing.variantName?.trim()==="Default"?"":editing.variantName?.trim(),selectedSellingUnit?unitName(selectedSellingUnit.name):""].filter(Boolean).join(" ")} barcode={activeBarcode} language={language} onClose={()=>setPrintOpen(false)}/>}
    <BarcodeScannerDialog open={scannerOpen} onClose={()=>{setScannerOpen(false);setScanForSearch(false)}} title={t(scanForSearch?"Scan Product to Search":"Scan Product Barcode")} language={language} label={t("Barcode")} placeholder={t("Scan or enter barcode")} submitLabel={t("Use Barcode")} onScan={code=>{if(scanForSearch){setSearch(code);setSearchKeyboardOpen(false);setCatalogueStatus("all");setCatalogueGroup("");setCatalogueCategory("");setCataloguePage(0);const match=products.find(p=>p.barcode===code||p.id===code);if(match)setSelectedProductId(match.id)}else updateEditorBarcode(code);setScannerOpen(false);setScanForSearch(false)}}/>
    <Dialog open={discardOpen} onClose={stayInProduct} fullWidth maxWidth="xs" aria-labelledby="product-discard-title" aria-describedby="product-discard-description" slotProps={{paper:{className:"pos-dialog pos-stock-unsaved-dialog pos-product-unsaved-dialog"}}}>
      <DialogTitle id="product-discard-title"><WarningAmberOutlined fontSize="small"/><span>{language==="SI"?"සුරැකී නැති වෙනස්කම්":"Unsaved changes"}</span><Button className="pos-stock-close" aria-label={language==="SI"?"වසන්න":"Close"} onClick={stayInProduct}><CloseOutlined fontSize="small"/></Button></DialogTitle>
      <DialogContent id="product-discard-description">{language==="SI"?"වෙනස්කම් සුරැකීමකින් තොරව පිටවීමට අවශ්‍යද? සුරැකී නැති වෙනස්කම් අහිමි වනු ඇත.":"Leave without saving changes? Unsaved changes will be lost."}</DialogContent>
      <DialogActions>
        <Button className="pos-stock-stay" variant="outlined" onClick={stayInProduct}>{language==="SI"?"මෙහි රැඳෙන්න":"Stay"}</Button>
        <Button className="pos-stock-discard" startIcon={<DeleteOutlined aria-hidden="true"/>} variant="outlined" color="error" onClick={discardProduct}>{language==="SI"?"ඉවත් කර පිටවන්න":"Discard & leave"}</Button>
      </DialogActions>
    </Dialog>
    <ConfirmDialog open={removeVariantOpen} title={language==="SI"?"ප්‍රභේදය ඉවත් කරන්නද?":"Remove variant?"} message={language==="SI"?"මෙම ප්‍රභේදයේ සුරැකී නැති විස්තර ඉවත් කරනු ලැබේ.":"This unsaved variant and its entered details will be removed."} confirmText={language==="SI"?"ඉවත් කරන්න":"Remove"} cancelText={language==="SI"?"අවලංගු කරන්න":"Cancel"} discardAction confirmColor="error" onCancel={()=>setRemoveVariantOpen(false)} onConfirm={removeVariant}/>
    {sellingUnitsOpen&&editing&&<SellingUnitsDialog key={editing.id} base={editing.unit} rows={editing.sellingUnits??[]} language={language} onClose={()=>setSellingUnitsOpen(false)} onApply={applySellingUnits}/>}
    <Menu anchorEl={imageMenu} open={Boolean(imageMenu)} onClose={()=>setImageMenu(null)}>
      <MenuItem onClick={()=>{setImageMenu(null);replaceIndex.current=null;fileRef.current?.click()}}>{language==="SI"?"පරිගණකයෙන් එක් කරන්න":"Upload from computer"}</MenuItem>
      <MenuItem onClick={()=>{setImageMenu(null);replaceIndex.current=null;cameraRef.current?.click()}}>{language==="SI"?"ඡායාරූපයක් ගන්න":"Capture photo / choose file"}</MenuItem>
      <MenuItem onClick={()=>{setImageMenu(null);setTransferHelp("bluetooth")}}>{language==="SI"?"බ්ලූටූත් හරහා ලබා ගන්න":"Receive via Bluetooth"}</MenuItem>
      <MenuItem onClick={()=>{setImageMenu(null);setTransferHelp("mobile")}}>{language==="SI"?"දුරකථනයෙන් එක් කරන්න":"Upload from mobile"}</MenuItem>
    </Menu>
    {transferHelp==="mobile"&&editing&&<MobileImageUpload token={thumbnailToken} draft={editing.id} slots={5-(editing.images?.length||0)} language={language} onClose={()=>setTransferHelp(null)} onAccept={images=>{setEditing(p=>p?{...p,imagesChanged:true,images:[...(p.images||[]),...images.filter(src=>!(p.images||[]).includes(src))].slice(0,5)}:p);setTransferHelp(null)}}/>}
    <Dialog open={transferHelp==="bluetooth"} onClose={()=>setTransferHelp(null)} fullWidth maxWidth="xs"><DialogTitle>{transferHelp==="bluetooth"?"Bluetooth":"Mobile upload"}</DialogTitle><DialogContent><p>{transferHelp==="bluetooth"?(language==="SI"?"පරිගණකයේ Bluetooth ගොනු ලබාගැනීම භාවිත කර ඡායාරූපය සුරකින්න.":"Use your operating system’s Bluetooth file receiver, save the photo, then select it here."):""}</p><button className="products-secondary" onClick={()=>{setTransferHelp(null);replaceIndex.current=null;fileRef.current?.click()}}>{language==="SI"?"ගොනුව තෝරන්න":"Choose saved file"}</button></DialogContent></Dialog>
  </div>}</>;
}
