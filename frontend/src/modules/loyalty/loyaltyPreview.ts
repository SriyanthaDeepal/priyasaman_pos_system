// Isolated in-memory loyalty simulator. Never used for live transactions.
export type LoyaltyRules={enabled:boolean;mode:"points"|"bills"|"spending"|"hybrid";hybridBills:boolean;hybridSpending:boolean;hybridPoints:boolean;minimum:number;bills:number;target:number;spend:number;points:number;redeemPoints:number;redeemValue:number;reward:"percent"|"fixed";percent:number;fixed:number;cap:number;validDays:number;coverage:number;repeat:boolean;version:number};
let rules:LoyaltyRules={enabled:false,mode:"bills",hybridBills:true,hybridSpending:true,hybridPoints:true,minimum:500,bills:10,target:50000,spend:100,points:1,redeemPoints:100,redeemValue:50,reward:"percent",percent:2,fixed:500,cap:1000,validDays:30,coverage:50,repeat:true,version:1};
export const getLoyaltyRules=()=>({...rules});
export const loyaltyMethods=(r:LoyaltyRules)=>({bills:r.mode==="bills"||(r.mode==="hybrid"&&r.hybridBills),spending:r.mode==="spending"||(r.mode==="hybrid"&&r.hybridSpending),points:r.mode==="points"||(r.mode==="hybrid"&&r.hybridPoints)});
export function validateLoyaltyRules(r:LoyaltyRules){if(r.mode==="hybrid"&&[r.hybridBills,r.hybridSpending,r.hybridPoints].filter(Boolean).length<2)throw Error("Select at least two reward methods for Hybrid mode.");if(![r.minimum,r.bills,r.target,r.spend,r.points,r.redeemPoints,r.redeemValue,r.percent,r.fixed,r.cap,r.validDays,r.coverage].every(Number.isFinite)||r.minimum<0||r.bills<1||!Number.isInteger(r.bills)||r.target<=0||r.spend<=0||r.points<1||!Number.isInteger(r.points)||r.redeemPoints<1||!Number.isInteger(r.redeemPoints)||r.redeemValue<=0||r.percent<=0||r.percent>100||r.fixed<=0||r.cap<=0||r.validDays<1||!Number.isInteger(r.validDays)||r.coverage<=0||r.coverage>100)throw Error("Enter valid loyalty rule values.");}
export function saveLoyaltyRules(r:LoyaltyRules){validateLoyaltyRules(r);const changed=JSON.stringify({...r,enabled:rules.enabled,version:rules.version})!==JSON.stringify(rules);rules={...r,version:rules.version+(changed?1:0)};return getLoyaltyRules();}
type Reward={id:string;source:"bills"|"spending";kind:"percent"|"fixed";value:number;cap:number;expires:number;used:boolean};
type Member={customerId:string;card:string;points:number;bills:number;spending:number;version:number;cycles:number;billCycles:number;spendingCycles:number;rewards:Reward[];history:{label:string;date:string}[]};
const members=new Map<string,Member>();const completed=new Set<string>();
export function getMember(id:string){const m=members.get(id);return m?structuredClone(m):undefined;}
export function issueCard(id:string){const old=members.get(id);if(old)return getMember(id)!;const m:Member={customerId:id,card:"LOY-"+crypto.randomUUID().replace(/-/g,"").slice(0,16).toUpperCase(),points:0,bills:0,spending:0,version:rules.version,cycles:0,billCycles:0,spendingCycles:0,rewards:[],history:[]};members.set(id,m);return getMember(id)!;}
export function replaceCard(id:string){const m=members.get(id);if(!m)return; m.card="LOY-"+crypto.randomUUID().replace(/-/g,"").slice(0,16).toUpperCase();return getMember(id);}
export const findLoyaltyCard=(code:string)=>[...members.values()].find(m=>m.card===code.toUpperCase())?.customerId;
export const availableRewards=(id:string)=>getMember(id)?.rewards.filter(r=>!r.used&&r.expires>Date.now())??[];
export type LoyaltyChoice="none"|"points"|"milestone"|"bill-milestone"|"spending-milestone";
export function loyaltyOffer(id:string,amount:number,otherDiscount:number,kind:LoyaltyChoice){const m=members.get(id);const empty={discount:0,points:0,rewardId:""};if(!rules.enabled||!m||amount<=0||otherDiscount>0||kind==="none")return empty;const limit=Math.min(amount,Math.floor(amount*rules.coverage)/100,rules.cap);if(kind==="points"&&loyaltyMethods(rules).points){const blocks=Math.min(Math.floor(m.points/rules.redeemPoints),Math.floor(limit/rules.redeemValue));return {...empty,discount:Math.round(blocks*rules.redeemValue*100)/100,points:blocks*rules.redeemPoints};}if(kind==="milestone"||kind==="bill-milestone"||kind==="spending-milestone"){const reward=availableRewards(id).find(r=>kind==="milestone"||r.source===(kind==="bill-milestone"?"bills":"spending"));if(!reward)return empty;const discount=Math.floor(Math.min(limit,reward.cap,reward.kind==="percent"?amount*reward.value/100:reward.value)*100)/100;return {...empty,discount,rewardId:discount>0?reward.id:""};}return empty;}
export function completeLoyalty(id:string,key:string,qualifying:number,offer:ReturnType<typeof loyaltyOffer>,earn:boolean){
  const m=members.get(id);
  if(!rules.enabled||!m||completed.has(key))return;
  const reward=offer.rewardId?m.rewards.find(r=>r.id===offer.rewardId&&!r.used&&r.expires>Date.now()):undefined;
  if(offer.points>m.points||(offer.rewardId&&!reward))throw Error("Loyalty balance changed. Review the bill.");
  completed.add(key);
  m.points-=offer.points;
  if(reward)reward.used=true;
  if(offer.discount>0)m.history.unshift({label:"Redeemed Rs. "+offer.discount.toFixed(2),date:new Date().toISOString()});
  if(!earn||qualifying<rules.minimum)return;
  if(m.version!==rules.version){m.bills=0;m.spending=0;m.cycles=0;m.billCycles=0;m.spendingCycles=0;m.version=rules.version;}
  const methods=loyaltyMethods(rules);
  if(methods.points){
    const earned=Math.floor(qualifying/rules.spend)*rules.points;
    m.points+=earned;
    if(earned)m.history.unshift({label:"+"+earned+" points",date:new Date().toISOString()});
  }
  const unlock=(source:Reward["source"])=>{
    m.rewards.push({id:crypto.randomUUID(),source,kind:rules.reward,value:rules.reward==="percent"?rules.percent:rules.fixed,cap:rules.cap,expires:Date.now()+rules.validDays*86400000,used:false});
    m.cycles++;
    m.history.unshift({label:source==="bills"?"Bill-count reward unlocked":"Cumulative spending reward unlocked",date:new Date().toISOString()});
  };
  // Independent milestones: reaching one never resets the other method's progress.
  if(methods.bills&&(rules.repeat||m.billCycles===0)){
    m.bills++;
    if(m.bills>=rules.bills){unlock("bills");m.billCycles++;m.bills=0;}
  }
  if(methods.spending&&(rules.repeat||m.spendingCycles===0)){
    m.spending=Math.round((m.spending+qualifying)*100)/100;
    if(m.spending>=rules.target){unlock("spending");m.spendingCycles++;m.spending=0;}
  }
}
