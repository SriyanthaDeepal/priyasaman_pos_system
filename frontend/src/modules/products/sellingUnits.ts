export type SellingUnit={id?:string;name:string;conversion:number;retail:number;barcode:string};
export function sellingUnitIssue(rows:SellingUnit[],base:string,requireRetail=true):string{
 const names=new Set<string>(),codes=new Set<string>();
 for(const r of rows){
  const name=r.name.trim().toLowerCase(),code=r.barcode.trim();
  if(!name||name.length>60||name===base.trim().toLowerCase()||names.has(name))return "Use distinct selling unit names.";
  if(!Number.isFinite(r.conversion)||r.conversion<0.000001||r.conversion>1e12)return "Enter a valid positive conversion.";
  if(requireRetail&&(!Number.isFinite(r.retail)||r.retail<0||r.retail>1e12))return "Enter a valid retail price.";
  if(code&&(!/^[A-Za-z0-9._-]{1,80}$/.test(code)||codes.has(code)))return "Use unique valid barcodes.";
  names.add(name);if(code)codes.add(code);
 }
 return "";
}
export const allProductBarcodes=(p:{barcode:string;sellingUnits?:SellingUnit[]})=>[p.barcode,...(p.sellingUnits??[]).map(u=>u.barcode)].map(v=>v.trim()).filter(Boolean);
