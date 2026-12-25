import {useState} from "react";
import {Dialog,DialogTitle,DialogContent,DialogActions,Button,IconButton} from "@mui/material";
import {Add,DeleteOutlined,CloseOutlined,LayersOutlined} from "@mui/icons-material";
import {sellingUnitIssue,type SellingUnit} from "./sellingUnits";
import {productText} from "./productTranslations";
import "./SellingUnitsDialog.css";

export default function SellingUnitsDialog({base,rows,language,onClose,onApply}:{base:string;rows:SellingUnit[];language:"EN"|"SI";onClose:()=>void;onApply:(rows:SellingUnit[])=>void}){
 const si=language==="SI",t=(en:string,s:string)=>si?s:en;
 const baseLabel=productText(language,base);
 const [draft,setDraft]=useState(rows.map(r=>({...r}))),[ratio,setRatio]=useState("1.5"),[error,setError]=useState("");
 const patch=(index:number,value:Partial<SellingUnit>)=>{setDraft(old=>old.map((r,i)=>i===index?{...r,...value}:r));setError("")};
 const preset=()=>{
  const n=Number(ratio);if(!Number.isFinite(n)||n<=0){setError(t("Enter a positive measured ratio.","වලංගු අනුපාතයක් ඇතුළත් කරන්න."));return}
  const options=[["¼ bottle",.25],["½ bottle",.5],["1 bottle",1],["Litre",1/.75]] as const;
  setDraft(old=>[...old,...options.filter(([name])=>!old.some(r=>r.name.toLowerCase()===name.toLowerCase())).map(([name,q])=>({name,conversion:Number((q/n).toFixed(6)),retail:NaN,barcode:""}))]);setError("");
 };
 const name=(v:string)=>si?(({"¼ bottle":"බෝතල් ¼","½ bottle":"බෝතල් ½","1 bottle":"බෝතල් 1","Litre":"ලීටර්"} as Record<string,string>)[v]??v):v;
 const apply=()=>{
  const cleaned=draft.map(r=>({...r,name:r.name.trim(),conversion:Number(r.conversion.toFixed(6)),retail:Number(r.retail.toFixed(2)),barcode:r.barcode.trim()}));
  const issue=sellingUnitIssue(cleaned,base);
  if(issue){setError(si?(({"Use distinct selling unit names.":"එක් එක් විකුණුම් ඒකකයට වෙනස් නමක් ඇතුළත් කරන්න.","Enter a valid positive conversion.":"තොගයෙන් අඩුවන වලංගු ප්‍රමාණයක් ඇතුළත් කරන්න.","Use unique valid barcodes.":"වලංගු වෙනස් බාර්කෝඩ් භාවිත කරන්න.","Enter a valid retail price.":"වලංගු සිල්ලර මිලක් ඇතුළත් කරන්න."} as Record<string,string>)[issue]??issue):issue);return}
  onApply(cleaned);
 };
 return <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="selling-units-title" aria-describedby="selling-units-description" slotProps={{paper:{className:"pos-dialog pos-selling-units-dialog"}}}>
  <DialogTitle id="selling-units-title"><LayersOutlined fontSize="small"/><span>{t("Sell in other units","වෙනත් ඒකකවලින් විකිණීම")}</span><IconButton aria-label={t("Close","වසන්න")} onClick={onClose} size="small"><CloseOutlined/></IconButton></DialogTitle>
  <DialogContent>
   <div className="selling-units">
    <div className="selling-units-base"><span>{t("Stock measurement unit","තොගය මනින ඒකකය")}</span><strong>{baseLabel}</strong></div>
    <p id="selling-units-description" className="selling-units-info">{t("Stock is deducted from the same stock balance whenever one of these units is sold.","මෙම ඒකකවලින් විකුණන විට අදාළ ප්‍රමාණය එකම තොගයෙන් අඩු වේ.")}</p>
    <div className="selling-units-scroll">
     <table data-pos-columns="" data-pos-numeric="2 3" data-pos-center="4"><thead><tr><th>{t("Selling unit","විකුණන ඒකකය")}</th><th>{t("Stock deducted","තොගයෙන් අඩුවන ප්‍රමාණය")} <small>({baseLabel})</small></th><th className="selling-units-price-heading">{t("Retail price (Rs.)","සිල්ලර මිල (රු.)")}</th><th/></tr></thead>
      <tbody>{draft.length?draft.map((r,i)=><tr key={r.id??i}>
       <td><input aria-label={t("Unit name","ඒකක නම")} value={r.id?name(r.name):r.name} readOnly={!!r.id} onChange={e=>patch(i,{name:e.target.value})}/></td>
       <td><input aria-label={t("Stock deducted","තොගයෙන් අඩුවන ප්‍රමාණය")} type="number" min="0.000001" step="any" inputMode="decimal" value={Number.isFinite(r.conversion)?r.conversion:""} readOnly={!!r.id} onChange={e=>patch(i,{conversion:e.target.value===""?NaN:Number(e.target.value)})}/></td>
       <td><input aria-label={t("Retail price (Rs.)","සිල්ලර මිල (රු.)")} type="number" min="0" max="1000000000000" step="0.01" inputMode="decimal" value={Number.isFinite(r.retail)?r.retail:""} onChange={e=>patch(i,{retail:e.target.value===""?NaN:Number(e.target.value)})}/></td>
       <td><IconButton size="small" color="error" disabled={!!r.id} aria-label={t("Remove unsaved unit","සුරැකී නැති ඒකකය ඉවත් කරන්න")} onClick={()=>{setDraft(old=>old.filter((_,j)=>j!==i));setError("")}}><DeleteOutlined fontSize="small"/></IconButton></td>
      </tr>):<tr><td colSpan={4} className="selling-units-empty">{t("No alternative selling units added.","වෙනත් විකුණුම් ඒකක එක් කර නැත.")}</td></tr>}</tbody>
     </table>
    </div>
    <Button className="selling-units-add" variant="outlined" color="success" startIcon={<Add/>} onClick={()=>{setDraft(old=>[...old,{name:"",conversion:NaN,retail:NaN,barcode:""}]);setError("")}}>{t("Add selling unit","විකුණුම් ඒකකයක් එක් කරන්න")}</Button>
    {base==="Kg"&&<details className="selling-units-measurements"><summary>{t("Oil bottle measurements (optional)","තෙල් බෝතල් මිනුම් (විකල්ප)")}</summary><div className="selling-units-preset"><label>{t("Measured bottles per kg (750 ml)","කිලෝවකට බෝතල් (750 ml)")}<input type="number" min="0.000001" step="any" value={ratio} onChange={e=>setRatio(e.target.value)}/></label><Button className="selling-units-add" variant="outlined" color="success" onClick={preset}>{t("Add oil measurements","තෙල් මිනුම් එක් කරන්න")}</Button><small>{t("Verify the ratio against your actual measurements before using this preset.","භාවිතයට පෙර සැබෑ මිනුම අනුව අනුපාතය තහවුරු කරන්න.")}</small></div></details>}
    <small>{t("Set optional barcodes in the product’s barcode section.","අවශ්‍ය නම් එක් එක් ඒකකයේ බාර්කෝඩ් ප්‍රධාන බාර්කෝඩ් අංශයෙන් සකසන්න.")}</small>
    {draft.some(r=>!!r.id)&&<small>{t("Saved unit names and stock quantities are locked to protect stock history.","තොග ඉතිහාසය ආරක්ෂා කිරීමට සුරැකි ඒකක නම් හා ප්‍රමාණ වෙනස් කළ නොහැක.")}</small>}
    {error&&<p role="alert" className="selling-units-error">{error}</p>}
   </div>
  </DialogContent>
  <DialogActions><Button className="selling-units-cancel" variant="outlined" onClick={onClose}>{t("Cancel","අවලංගු කරන්න")}</Button><Button className="selling-units-apply" variant="outlined" color="success" onClick={apply}>{t("Apply","යොදන්න")}</Button></DialogActions>
 </Dialog>
}
