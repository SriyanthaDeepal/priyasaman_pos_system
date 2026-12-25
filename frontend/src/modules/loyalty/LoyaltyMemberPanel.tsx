import {useRef,useState} from "react";
import BarcodeDisplay from "../../components/common/BarcodeDisplay";
import {getMember,issueCard,replaceCard,getLoyaltyRules,availableRewards,loyaltyMethods} from "./loyaltyPreview";
import type {POSBranding} from "../settings/posBranding";
import {brandingIconComponents} from "../../layouts/MainLayout/Sidebar";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import "./loyalty.css";
export default function LoyaltyMemberPanel({id,name,active,language,branding,businessLogo,onChange,section,fullHistory=false}:{fullHistory?:boolean;section:"card"|"rules"|"history";id:string;name:string;active:boolean;language:"EN"|"SI";branding:POSBranding;businessLogo?:string;onChange:()=>void}){
const [confirm,setConfirm]=useState(false);const [failedLogo,setFailedLogo]=useState("");const cardRef=useRef<HTMLDivElement>(null);const m=getMember(id);const rules=getLoyaltyRules();const methods=loyaltyMethods(rules);const t=(en:string,si:string)=>language==="SI"?si:en;const BrandIcon=brandingIconComponents[branding.icon];const current=m?.version===rules.version;const bills=current?m?.bills??0:0;const spending=current?m?.spending??0:0;const currency=(v:number)=>(language==="SI"?"රු. ":"Rs. ")+v.toLocaleString("en-LK",{minimumFractionDigits:2,maximumFractionDigits:2});
const printCard=()=>{if(!cardRef.current)return;window.print();};
return <section className={"loyalty-member loyalty-member-refined loyalty-section-"+section}>{m?<>{section==="rules"&&<div className="loyalty-detail-card loyalty-benefits">
  <div className="loyalty-benefit-status">
    <div className="loyalty-line"><span>{t("Membership","සාමාජිකත්වය")}</span><strong className={active?"loyalty-state-active":"loyalty-state-inactive"}>{active?t("Active","සක්‍රීය"):t("Inactive","අක්‍රීය")}</strong></div>
    <div className="loyalty-line"><span>{t("Loyalty program","ප්‍රතිලාභ වැඩසටහන")}</span><strong className={rules.enabled?"loyalty-state-active":"loyalty-state-inactive"}>{rules.enabled?t("Active","සක්‍රීය"):t("Inactive","අක්‍රීය")}</strong></div>
  </div>
  {([...(methods.bills?["bills" as const]:[]),...(methods.spending?["spending" as const]:[])]).map(source=><div className="loyalty-benefit-progress" key={source}>
    <div className="loyalty-benefit-reward">
      <span>{source==="spending"?t("Spending reward","වියදම් ප්‍රතිලාභය"):t("Bill-count reward","බිල්පත් ගණනේ ප්‍රතිලාභය")}</span>
      <strong>{rules.reward==="percent"?rules.percent+"%":currency(rules.fixed)} {t("discount","වට්ටම")}</strong>
    </div>
    {(!rules.repeat&&current&&(source==="spending"?m.spendingCycles:m.billCycles)>0)?<div className="loyalty-benefit-completed">{t("Reward milestone completed","ප්‍රතිලාභ ඉලක්කය සම්පූර්ණයි")}</div>:<>
      <div className="loyalty-line loyalty-progress-count">
        <span>{source==="spending"?t("Qualifying spending","සුදුසුකම් ලැබූ වියදම"):t("Qualifying bills","සුදුසුකම් ලැබූ බිල්පත්")}</span>
        <strong>{source==="spending"?currency(spending)+" / "+currency(rules.target):bills+" / "+rules.bills}</strong>
      </div>
      <div className="loyalty-progress-track" role="progressbar" aria-label={source==="spending"?t("Spending progress","වියදම් ප්‍රගතිය"):t("Bill progress","බිල්පත් ප්‍රගතිය")} aria-valuemin={0} aria-valuenow={source==="spending"?Math.min(spending,rules.target):Math.min(bills,rules.bills)} aria-valuemax={source==="spending"?rules.target:rules.bills}><span style={{width:Math.min(100,Math.max(0,source==="spending"?spending/rules.target*100:bills/rules.bills*100))+"%"}}/></div>
      <small>{source==="spending"
        ?t(currency(Math.max(0,rules.target-spending))+" more to qualify", "තවත් "+currency(Math.max(0,rules.target-spending))+" ක් අවශ්‍යයි")
        :t(Math.max(0,rules.bills-bills)+" more qualifying bills needed", "තවත් සුදුසුකම් ලබන බිල්පත් "+Math.max(0,rules.bills-bills)+" ක් අවශ්‍යයි")}</small>
    </>}
  </div>)}
  <div className="loyalty-benefit-counts">
    {(methods.points||m.points>0)&&<div className="loyalty-benefit-count"><span>{t("Points balance","ලකුණු ශේෂය")}</span><strong>{m.points}</strong></div>}
    <div className="loyalty-benefit-count"><span>{rules.enabled&&active?t("Available rewards","ලබාගත හැකි ප්‍රතිලාභ"):t("Unused, valid rewards","භාවිත නොකළ වලංගු ප්‍රතිලාභ")}</span><strong>{availableRewards(id).length}</strong></div>
  </div>
  {!rules.enabled&&<small className="loyalty-benefit-paused">{t("Earning and redemption are paused while the program is inactive.","ප්‍රතිලාභ වැඩසටහන අක්‍රීය බැවින් ප්‍රතිලාභ ඉපයීම හා භාවිතය තාවකාලිකව නවතා ඇත.")}</small>}
  <div className="loyalty-benefit-conditions">
    <h4>{t("Qualifying conditions","ප්‍රතිලාභ කොන්දේසි")}</h4>
    <div className="loyalty-line"><span>{t("Minimum bill amount","අවම බිල්පත් මුදල")}</span><strong>{currency(rules.minimum)}</strong></div>
    <div className="loyalty-line"><span>{t("Maximum discount","උපරිම වට්ටම")}</span><strong>{currency(rules.cap)}</strong></div>
    {(methods.bills||methods.spending)&&<div className="loyalty-line"><span>{t("Reward validity","වලංගු කාලය")}</span><strong>{rules.validDays} {t("days","දින")}</strong></div>}
    {methods.points&&<>
      <div className="loyalty-line"><span>{t("Points earned","ලැබෙන ලකුණු")}</span><strong>{t(rules.points+" per "+currency(rules.spend),currency(rules.spend)+" කට ලකුණු "+rules.points)}</strong></div>
      <div className="loyalty-line"><span>{t("Points redemption","ලකුණු භාවිතය")}</span><strong>{rules.redeemPoints} = {currency(rules.redeemValue)}</strong></div>
    </>}
  </div>
</div>}{section==="card"&&<div className="loyalty-detail-card"><div className="loyalty-card-viewport"><div ref={cardRef} className="loyalty-physical-card"><div className="loyalty-card-brand"><span className="loyalty-card-logo">{businessLogo&&failedLogo!==businessLogo?<img src={businessLogo} alt="" onError={()=>setFailedLogo(businessLogo)}/>:<BrandIcon/>}</span><strong>{branding.displayName}</strong></div><div className="loyalty-card-label">{t("LOYALTY MEMBER","ප්‍රතිලාභ සාමාජික")}</div><div className="loyalty-card-name">{name}</div><div className="loyalty-card-code"><BarcodeDisplay value={m.card} format="CODE128" width={1.2} height={44} fontSize={11} margin={12} showDownload={false}/></div></div></div><div className="loyalty-card-actions"><button onClick={printCard}>{t("Print card","කාඩ්පත මුද්‍රණය")}</button><button disabled={!active} onClick={()=>setConfirm(true)}>{t("Replace card","කාඩ්පත මාරු කරන්න")}</button></div></div>}{section==="history"&&<div className="loyalty-detail-card loyalty-activity-list">{m.history.length?(fullHistory?m.history:m.history.slice(0,10)).map((e,i)=><div className="loyalty-line" key={i}><span>{e.label}</span><time dateTime={e.date}>{e.date.slice(0,10)}</time></div>):<p className="loyalty-activity-empty">{t("No activity yet","ගනුදෙනු නොමැත")}</p>}</div>}</>:<><p className="cus-empty">{t("No loyalty membership has been issued.","ප්‍රතිලාභ සාමාජිකත්වයක් නිකුත් කර නොමැත.")}</p>{section==="card"&&<button className="loyalty-create-card" disabled={!active} onClick={()=>{issueCard(id);onChange()}}>{t("Create loyalty card","ප්‍රතිලාභ කාඩ්පත සාදන්න")}</button>}</>}<ConfirmDialog open={confirm} title={t("Replace loyalty card","කාඩ්පත මාරු කරන්න")} message={t("The old barcode will be deactivated. Existing rewards are retained.","පැරණි බාර්කෝඩ් අක්‍රීය වේ. ප්‍රතිලාභ සුරැකේ.")} confirmText={t("Replace","මාරු කරන්න")} cancelText={t("Cancel","අවලංගු කරන්න")} onCancel={()=>setConfirm(false)} onConfirm={()=>{replaceCard(id);setConfirm(false);onChange()}}/></section>}
