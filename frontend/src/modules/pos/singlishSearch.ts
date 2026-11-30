// Offline phonetic search: V4.5-style alternatives, matched against the catalog.
const consonants: Record<string,string[]> = {
 mb:["ඹ","ම්බ"],nd:["න්ඩ","ණ්ඩ","ඳ","න්ද","ඬ"],ng:["ඟ","ංග","න්ග"],nj:["ඦ","න්ජ"],ny:["ඤ","ඤ්ඤ","න්‍ය","න්ය"],chch:["ච්ච","ඤ්ඤ"],ch:["ච"],th:["ත","ථ"],dh:["ද","ධ"],sh:["ශ","ෂ","ශ්"],kh:["ඛ"],gh:["ඝ"],ph:["ඵ"],bh:["භ"],k:["ක"],g:["ග"],j:["ජ"],t:["ට","ත"],d:["ඩ","ද"],n:["න","ණ"],p:["ප"],b:["බ"],m:["ම"],y:["ය"],r:["ර"],l:["ල","ළ"],w:["ව"],v:["ව"],s:["ස"],h:["හ"],f:["ෆ"],z:["ස"]
};
for(const [key,values] of Object.entries(consonants)){
 if(key.length>2 || ["mb","nd","ng","nj","ny","r","y"].includes(key)) continue;
 for(const suffix of ["r","y"]){
  const tail=suffix==="r"?"ර":"ය";
  const combined=key+suffix;
  consonants[combined]=[...new Set([...(consonants[combined]||[]),...values.flatMap(c=>[c+"්‍"+tail,c+"්"+tail,c+tail])])];
 }
}
const vowels: Record<string,string[]>={a:["","ා"],aa:["ා"],ae:["ැ"],aee:["ෑ"],i:["ි"],ii:["ී"],u:["ු","ූ"],uu:["ූ"],e:["ැ","ෙ"],ee:["ෑ","ේ","ී"],o:["ො","ෝ"],oo:["ෝ","ූ"],ai:["යි","ෛ"],au:["ෞ","වු"]};
const independent: Record<string,string[]>={a:["අ","ආ"],aa:["ආ"],ae:["ඇ"],aee:["ඈ"],i:["ඉ"],ii:["ඊ"],u:["උ","ඌ"],uu:["ඌ"],e:["ඇ","එ"],ee:["ඈ","ඒ","ඊ"],o:["ඔ","ඕ"],oo:["ඕ","ඌ"],ai:["අයි","ඓ"],au:["අවු","ඖ"]};
export const normalizeSinhala=(value:string)=>value.normalize("NFC").replace(/[\u200c\u200d]/g,"").toLowerCase();
const ck=Object.keys(consonants).sort((a,b)=>b.length-a.length);
const vk=Object.keys(vowels).sort((a,b)=>b.length-a.length);
const ik=Object.keys(independent).sort((a,b)=>b.length-a.length);
// Match directly against each catalog word instead of generating thousands of
// unrelated strings. Memoized states preserve alternate segmentations.
function matchesWord(query:string, target:string):boolean{
 const memo=new Map<string,boolean>();
 function visit(i:number,j:number):boolean{
  if(i===query.length)return true;
  if(j>=target.length)return false;
  const key=i+":"+j;
  if(memo.has(key))return memo.get(key)!;
  function advance(end:number,part:string):boolean{
   const normalized=normalizeSinhala(part);
   if(end===query.length && normalized.startsWith(target.slice(j)) && target.length>j) return true;
   return target.startsWith(normalized,j)&&visit(end,j+normalized.length);
  }
  let found=false;
  for(const c of ck){
   if(!query.startsWith(c,i))continue;
   const p=i+c.length;
   const vs=vk.filter(v=>query.startsWith(v,p));
   for(const letter of consonants[c]){
    if(vs.length){
     for(const v of vs)for(const sign of vowels[v])if(advance(p+v.length,letter+sign))found=true;
    }else{
     if(advance(p,letter+"්")||advance(p,letter))found=true;
    }
    if(found)break;
   }
   if(found)break;
  }
  if(!found)for(const v of ik){
   if(query.startsWith(v,i)&&independent[v].some(letter=>advance(i+v.length,letter))){found=true;break;}
  }
  memo.set(key,found);return found;
 }
 return visit(0,0);
}
export function matchesSinglish(query:string,name:string):boolean{
 const tokens=query.toLowerCase().trim().split(/\s+/);
 if(!tokens.length||tokens.some(t=>!t||t.length>64||!/^[a-z]+$/.test(t)))return false;
 const words=normalizeSinhala(name).split(/[^\u0d80-\u0dff]+/).filter(Boolean);
 return tokens.every(token=>words.some(word=>matchesWord(token,word)));
}
