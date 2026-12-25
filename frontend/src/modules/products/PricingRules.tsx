import ConfirmDialog from "../../components/common/ConfirmDialog";
import { useState } from "react";
import { EditOutlined, DeleteOutlined, LocalOfferOutlined, Inventory2Outlined, PercentOutlined, RedeemOutlined, PaymentsOutlined, LayersOutlined, CloseOutlined, RadioButtonUnchecked, CheckCircle } from "@mui/icons-material";
import PosDropdown from "../../components/common/PosDropdown";
import { Dialog,DialogTitle,DialogContent,DialogActions,Button,Switch,Checkbox,IconButton } from "@mui/material";
import "./PricingRules.css";
export type PricingRule={type:"wholesale"|"percent"|"fixed"|"free"|"bundle"|"promo";enabled:boolean;repeat:boolean;scheduled:boolean;condition:"quantity"|"customer"|"both"|"either";priceScope:"retail"|"wholesale"|"both";minimum:number;reward:number;scope:"all"|"current";from:string;to:string};
const initial:PricingRule={type:"wholesale",enabled:true,repeat:true,scheduled:false,condition:"either",priceScope:"retail",minimum:10,reward:2,scope:"all",from:"",to:""};
export const names={wholesale:["Wholesale pricing","තොග මිල"],percent:["Percentage discount","ප්‍රතිශත වට්ටම"],fixed:["Fixed discount","මුදල් වට්ටම"],free:["Buy X, get Y free","නොමිලේ භාණ්ඩ"],bundle:["Bundle price","කට්ටල මිල"],promo:["Promotional unit price","විශේෂ ඒකක මිල"]};
export function ruleSummary(r:PricingRule,si=false){if(r.type==="wholesale"){const a=si?"තොග පාරිභෝගිකයන්":"Wholesale customers",b=r.minimum+(si?" ඒකක හෝ වැඩි":"+ units");return r.condition==="customer"?a:r.condition==="quantity"?b:a+(r.condition==="both"?(si?" සහ ":" and "):(si?" හෝ ":" or "))+b}return r.type==="free"?(si?r.minimum+"ක් ගත් විට "+r.reward+"ක් නොමිලේ": "Buy "+r.minimum+", get "+r.reward+" free"):r.type==="percent"?(si?r.minimum+" ඒකක හෝ වැඩි · "+r.reward+"% වට්ටම":"Buy "+r.minimum+" or more · "+r.reward+"% off"):r.type==="bundle"?(si?r.minimum+" ඒකක රු. "+r.reward:"Buy "+r.minimum+" for Rs. "+r.reward):r.type==="promo"?(si?r.minimum+" ඒකක හෝ වැඩි · ඒකකයක් රු. "+r.reward:"Buy "+r.minimum+" or more · Rs. "+r.reward+" per unit"):(si?r.minimum+" ඒකක හෝ වැඩි · රු. "+r.reward+" වට්ටම":"Buy "+r.minimum+" or more · Rs. "+r.reward+" off")}
export default function PricingRules({rules,onChange,wholesale,buy,retail,language}:{rules:PricingRule[];onChange:(r:PricingRule[])=>void;wholesale?:number;buy:number;retail:number;language:"EN"|"SI"}){
 const si=language==="SI",t=(en:string,s:string)=>si?s:en;
 const [draft,setDraft]=useState<PricingRule|null>(null),[index,setIndex]=useState(-1);
 const [removeIndex,setRemoveIndex]=useState<number|null>(null);
 const field=<K extends keyof PricingRule>(k:K,v:PricingRule[K])=>setDraft(old=>old?{...old,[k]:v}:old);
 const invalid=!draft||!Number.isFinite(draft.minimum)||draft.minimum<=0||!Number.isFinite(draft.reward)||draft.reward<=0||draft.type==="wholesale"&&!(wholesale&&wholesale>0)||draft.type==="percent"&&draft.reward>100||draft.type==="free"&&(!Number.isInteger(draft.minimum)||!Number.isInteger(draft.reward))||draft.scheduled&&(!draft.from||!draft.to||draft.from>draft.to);
 const icons={wholesale:Inventory2Outlined,percent:PercentOutlined,fixed:PaymentsOutlined,free:RedeemOutlined,bundle:LayersOutlined,promo:LocalOfferOutlined};
 const belowCost=Boolean(draft&& (draft.type==="promo"?draft.reward<buy:draft.type==="bundle"?draft.reward/draft.minimum<buy:draft.type==="free"?Math.min(...(draft.priceScope==="retail"?[retail]:draft.priceScope==="wholesale"?[wholesale??retail]:[retail,wholesale??retail]))*draft.minimum/(draft.minimum+draft.reward)<buy:draft.type==="percent"?Math.min(...(draft.priceScope==="retail"?[retail]:draft.priceScope==="wholesale"?[wholesale??retail]:[retail,wholesale??retail]))*(1-draft.reward/100)<buy:draft.type==="fixed"?Math.min(...(draft.priceScope==="retail"?[retail]:draft.priceScope==="wholesale"?[wholesale??retail]:[retail,wholesale??retail]))-draft.reward/draft.minimum<buy:(wholesale??retail)<buy));
 return <section className="products-panel products-rules"><h2><LocalOfferOutlined/>{t("Pricing & Discount Rules","මිල හා වට්ටම් නීති")} <small>({rules.length})</small></h2>
 <div className="products-rule-list">{rules.map((r,i)=>{const RuleIcon=icons[r.type];return <div className={"products-rule-row rule-"+r.type+(r.enabled?"":" is-disabled")} key={i}><RuleIcon className="products-rule-icon"/><div><strong>{names[r.type][si?1:0]}</strong><small>{ruleSummary(r,si)}</small></div><Switch className="products-compact-switch" color="success" size="small" checked={r.enabled} onChange={e=>onChange(rules.map((a,j)=>j===i?{...a,enabled:e.target.checked}:a))} slotProps={{input:{"aria-label":names[r.type][si?1:0]}}}/><button type="button" onClick={()=>{setIndex(i);setDraft({...r})}} aria-label={t("Edit rule","නීතිය වෙනස් කරන්න")}><EditOutlined fontSize="small"/></button><button type="button" onClick={()=>setRemoveIndex(i)} aria-label={t("Remove rule","නීතිය ඉවත් කරන්න")}><DeleteOutlined fontSize="small"/></button></div>})}</div>
 {!rules.length&&<div className="products-rules-empty"><LocalOfferOutlined/><strong>{t("No pricing rules","මිල හා වට්ටම් නීති නොමැත")}</strong><small>{t("Add a rule when needed.","අවශ්‍ය විට නීතියක් එක් කරන්න.")}</small></div>}<button type="button" className="products-outline-action" onClick={()=>{setIndex(-1);setDraft({...initial})}}>＋ {t("Add Rule","නීතියක් එක් කරන්න")}</button>
 <Dialog open={Boolean(draft)} onClose={()=>setDraft(null)} fullWidth maxWidth="sm"
  aria-labelledby="products-pricing-rule-title" slotProps={{paper:{className:"pos-dialog pos-pricing-rule-dialog"}}}>
  <DialogTitle id="products-pricing-rule-title">
   <LocalOfferOutlined fontSize="small"/>
   <span>{t(index<0?"Add Pricing Rule":"Edit Pricing Rule",index<0?"මිල නීතියක් එක් කරන්න":"මිල නීතිය වෙනස් කරන්න")}</span>
   <IconButton size="small" aria-label={t("Close","වසන්න")} onClick={()=>setDraft(null)}><CloseOutlined/></IconButton>
  </DialogTitle>
  {draft&&<DialogContent className="products-rule-dialog">
   <label>{t("Rule type","නීති වර්ගය")}
    <PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={600} value={draft.type} onChange={e=>field("type",e.target.value as PricingRule["type"])}>{Object.entries(names).map(([k,n])=><option key={k} value={k}>{n[si?1:0]}</option>)}</PosDropdown>
   </label>
   {draft.type==="wholesale"&&<>
    <label>{t("Wholesale eligibility","තොග මිල කොන්දේසි")}
     <PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={600} value={draft.condition} onChange={e=>field("condition",e.target.value as PricingRule["condition"])}>{(["quantity","customer","both","either"] as const).map((v,i)=><option key={v} value={v}>{[t("Minimum quantity only","අවම ප්‍රමාණය පමණයි"),t("Wholesale customers only","තොග පාරිභෝගිකයන් පමණයි"),t("Wholesale customer AND minimum quantity","තොග පාරිභෝගිකයා සහ අවම ප්‍රමාණය"),t("Wholesale customer OR minimum quantity","තොග පාරිභෝගිකයා හෝ අවම ප්‍රමාණය")][i]}</option>)}</PosDropdown>
    </label>
    <div className="products-rule-wholesale-price"><span>{t("Wholesale price","තොග මිල")}</span><strong>{wholesale&&wholesale>0?(si?"රු. ":"Rs. ")+wholesale.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2}):"—"}</strong></div>
    {!(wholesale&&wholesale>0)&&<p className="products-rule-missing-price" role="status">{t("Set a wholesale price in the product pricing section before saving this rule.","මෙම නීතිය සුරැකීමට පෙර භාණ්ඩයේ මිල අංශයෙන් තොග මිලක් ඇතුළත් කරන්න.")}</p>}
   </>}
   {draft.type==="wholesale"?<div className={"products-rule-pair"+(draft.condition==="customer"?" products-rule-single":"")}>
    {draft.condition!=="customer"&&<label>{t("Minimum quantity","අවම ප්‍රමාණය")}<input type="number" min="1" value={draft.minimum} onChange={e=>field("minimum",Number(e.target.value))}/></label>}
    <label>{t("Applicable branches","අදාළ ශාඛා")}<PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={600} value={draft.scope} onChange={e=>field("scope",e.target.value as PricingRule["scope"])}><option value="all">{t("All branches","සියලු ශාඛා")}</option><option value="current">{t("Current branch","වත්මන් ශාඛාව")}</option></PosDropdown></label>
   </div>:<>
    <div className="products-rule-pair">
     <label>{t("Minimum quantity","අවම ප්‍රමාණය")}<input type="number" min="1" value={draft.minimum} onChange={e=>field("minimum",Number(e.target.value))}/></label>
     <label>{draft.type==="free"?t("Free quantity","නොමිලේ ප්‍රමාණය"):draft.type==="percent"?t("Discount (%)","වට්ටම (%)"):t("Amount (Rs.)","මුදල (රු.)")}<input type="number" min="0" step="0.01" value={draft.reward} onChange={e=>field("reward",Number(e.target.value))}/></label>
    </div>
    {["free","bundle"].includes(draft.type)&&<label className="products-rule-check"><Checkbox color="success" size="small" icon={<RadioButtonUnchecked/>} checkedIcon={<CheckCircle/>} checked={draft.repeat} onChange={e=>field("repeat",e.target.checked)}/><span>{t("Repeat for each group","සෑම කට්ටලයකටම")}</span></label>}
    <div className="products-rule-pair">
     <label>{t("Applicable price","අදාළ මිල")}<PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={600} value={draft.priceScope} onChange={e=>field("priceScope",e.target.value as PricingRule["priceScope"])}><option value="retail">{t("Retail","සිල්ලර")}</option><option value="wholesale">{t("Wholesale","තොග")}</option><option value="both">{t("Both","දෙකම")}</option></PosDropdown></label>
     <label>{t("Applicable branches","අදාළ ශාඛා")}<PosDropdown dashboardMenu menuFontSize={si?14:13} menuFontWeight={600} value={draft.scope} onChange={e=>field("scope",e.target.value as PricingRule["scope"])}><option value="all">{t("All branches","සියලු ශාඛා")}</option><option value="current">{t("Current branch","වත්මන් ශාඛාව")}</option></PosDropdown></label>
    </div>
   </>}
   <div className="products-rule-options">
    <label className="products-rule-check"><Checkbox color="success" size="small" icon={<RadioButtonUnchecked/>} checkedIcon={<CheckCircle/>} checked={draft.scheduled} onChange={e=>field("scheduled",e.target.checked)}/><span>{t("Set validity period","වලංගු කාලය")}</span></label>
    <label className="products-rule-check"><Switch className="products-rule-switch" color="success" size="small" checked={draft.enabled} onChange={e=>field("enabled",e.target.checked)}/><span>{t("Enabled","සක්‍රීය")}</span></label>
   </div>
   {draft.scheduled&&<div className="products-rule-pair">
    <label>{t("From","සිට")}<input type="date" value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value,to:e.target.value})}/></label>
    <label>{t("To","දක්වා")}<input type="date" min={draft.from} value={draft.to} onChange={e=>field("to",e.target.value)}/></label>
   </div>}
   <div className="products-rule-preview">{ruleSummary(draft,si)}</div>
   {belowCost&&<p className="products-price-warning" role="status">{t("Warning: this rule may sell below the buying price.","අවවාදයයි: මෙම නීතියෙන් ගැනුම් මිලට වඩා අඩු මිලකට විකිණීමට සිදුවිය හැක.")}</p>}
  </DialogContent>}
  <DialogActions>
   <Button className="products-rule-cancel" variant="outlined" onClick={()=>setDraft(null)}>{t("Cancel","අවලංගු කරන්න")}</Button>
   <Button className="products-rule-save" variant="outlined" color="success" disabled={invalid} onClick={()=>{if(!draft||invalid)return;onChange(index<0?[...rules,draft]:rules.map((r,i)=>i===index?draft:r));setDraft(null)}}>{t("Save Rule","සුරකින්න")}</Button>
  </DialogActions>
 </Dialog><ConfirmDialog discardAction open={removeIndex!==null} title={t("Remove pricing rule","මිල නීතිය ඉවත් කිරීම")} message={t("Remove this rule?","මෙම නීතිය ඉවත් කරන්නද?")} confirmText={t("Remove","ඉවත් කරන්න")} cancelText={t("Cancel","අවලංගු කරන්න")} onCancel={()=>setRemoveIndex(null)} onConfirm={()=>{if(removeIndex!==null)onChange(rules.filter((_,j)=>j!==removeIndex));setRemoveIndex(null)}}/></section>
}
