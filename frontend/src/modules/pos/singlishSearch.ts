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

export function matchesProductSearch(
  query: string,
  product: { name: string; sinhalaName?: string; sku: string; barcode: string; barcodes?: string[] },
): boolean {
  const search = normalizeSinhala(query).trim();
  if (!search) return true;
  const names = `${product.name} ${product.sinhalaName ?? ''}`;
  const searchable = normalizeSinhala(`${names} ${product.sku} ${product.barcode} ${(product.barcodes ?? []).join(" ")}`);
  return search.split(/\s+/).every(token =>
    searchable.includes(token) || matchesSinglish(token, names),
  );
}

const vocabulary = new Set("කුරුඳු බණ්ඩක්කා බන්ඩක්කා ඇල ඇළ එළ එල සැමන් සෙමන් සේමන් අඹ අම්බ හකුරු සමහන් නාඩු කැකුළු කුකුළු ලූනු ලුණු සීනි පරිප්පු පොල්තෙල් පොල් හාල් සහල් බත් පාන් පිටි කිරි බිත්තර බටර් චීස් ඇපල් අල බතල කැරට් ලීක්ස් ගෝවා වට්ටක්කා වැටකොළු පතෝල කරවිල පිපිඤ්ඤා තක්කාලි මිරිස් ගම්මිරිස් ඉඟුරු සුදුලූනු දෙහි දොඩම් කෙසෙල් පැපොල් මිදි අන්නාසි රඹුටන් කොස් දෙල් පොළොස් මුං කඩල කව්පි උඳු තල තේ කෝපි වතුර සබන් මාළු මස් කරවල සෝයා යෝගට් පැණි මෑකරල් මඤ්ඤොක්කා ඇස්ට්‍රා ක්‍රම ප්‍රශ්න ග්‍රෑම් ශ්‍රී විද්‍යාව සත්‍ය වාක්‍ය ව්‍යාපාර සාමාන්‍ය කාර්ය මෑ මේ මී නෑ නේ කෑ කේ බෑ බේ කුඩු තෙල් කැබලි බීම ජෑම් අච්චාරු නැවුම් රතු සුදු කළු ලොකු පොඩි අලුත් පරණ".split(" ").map(normalizeSinhala));
const preferences = new Map<string,string>();
export function rememberSinglish(input:string,word:string){preferences.set(input.toLowerCase(),word);}
export function suggestSinhala(input:string,known:string[]=[]):string[]{
 const q=input.toLowerCase();
 if(!/^[a-z]{1,40}$/.test(q))return [];
 const states: {word:string;score:number}[][]=Array.from({length:q.length+1},()=>[]);
 states[0]=[{word:"",score:0}];
 const trim=(rows:typeof states[number])=>{
  const unique=new Map<string,typeof rows[number]>();
  for(const row of rows)if(!unique.has(row.word)||unique.get(row.word)!.score>row.score)unique.set(row.word,row);
  return [...unique.values()].sort((a,b)=>a.score-b.score).slice(0,512);
 };
 for(let i=0;i<q.length;i++){
  const rows=trim(states[i]);if(!rows.length)continue;
  const push=(end:number,word:string,score:number)=>{
   for(const row of rows)states[end].push({word:row.word+word,score:row.score+score});
   if(states[end].length>4096)states[end]=trim(states[end]);
  };
  const keys=ck.filter(k=>q.startsWith(k,i));
  for(const k of keys){
   const p=i+k.length,vs=vk.filter(v=>q.startsWith(v,p));
   consonants[k].forEach((c,j)=>{
    const cost=j*.65+(keys[0].length-k.length)*.45;
    if(vs.length)for(const v of vs)vowels[v].forEach((sign,h)=>push(p+v.length,c+sign,cost+h*.8+(vs[0].length-v.length)*1.2));
    else {push(p,c+"්",cost);if(p<q.length)push(p,c,cost+2.4);}
   });
  }
  if(!keys.length)for(const v of ik.filter(k=>q.startsWith(k,i)))independent[v].forEach((c,j)=>push(i+v.length,c,j*.8));
 }
 const lexicon=new Set([...vocabulary,...known.flatMap(s=>s.split(/\s+/)).map(normalizeSinhala)]);
 const learned=preferences.get(q);
 const rows=trim(states[q.length]);
 if(learned)rows.push({word:learned,score:-1});
 return [...new Map(rows.map(r=>[r.word,r])).values()].sort((a,b)=>Number(b.word===learned)-Number(a.word===learned)||Number(lexicon.has(normalizeSinhala(b.word)))-Number(lexicon.has(normalizeSinhala(a.word)))||a.score-b.score).slice(0,48).map(r=>r.word);
}
