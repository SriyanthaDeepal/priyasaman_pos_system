import {getMember} from "./modules/loyalty/loyaltyPreview";
import {previewExpenseCategories} from "./modules/cash/expenseCategories";
import {nextPlu} from "./modules/products/pluTemplate";
import type {InventoryProduct} from "./modules/inventory/InventoryPage";
import type {CatalogItem} from "./retailApi";
import type {PurchaseOrder, PurchaseInvoice, PurchaseReceiptItem} from "./modules/purchases/purchaseApi";
import type {SupplierPurchase, SupplierPayment} from "./modules/suppliers/supplierApi";
export const retailPreviewEnabled = typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("preview") === "1";

export const previewKey = (key: string) => retailPreviewEnabled ? `preview:${key}` : key;
export const previewSession = { token: "local-ui-preview", fullName: "Preview operator", terminalId: "preview-terminal" };

// Preview-only configuration; never used for live payment posting.
// Temporarily default to standalone for visual acceptance; explicit cardMode=integrated still works.
const previewCardMode = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("cardMode") : null;
export const previewCardTerminal = previewCardMode === "none" ? null : { id: "preview-card-terminal", code: "CARD-01", accountId: "preview-card-account", mode: previewCardMode === "integrated" ? "INTEGRATED" as const : "STANDALONE" as const };
// Non-payable synthetic bank details for visual acceptance only.
export const previewMobilePayment = { accountId: "preview-mobile-account", bankName: "Example Bank", holder: "Priyasaman Traders", accountNumber: "000000000000", branch: "Main Branch", qrImage: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" fill="white"/><g fill="#193d31"><path d="M12 12h42v42H12zM106 12h42v42h-42zM12 106h42v42H12z"/><path d="M66 12h12v24H66zM90 42h12v24H90zM12 66h24v12H12zM114 66h34v12h-34zM66 114h12v34H66zM90 102h24v12H90zM126 126h22v22h-22z"/></g><g fill="white"><path d="M20 20h26v26H20zM114 20h26v26h-26zM20 114h26v26H20z"/></g><text x="80" y="86" text-anchor="middle" font-size="14" font-family="sans-serif" fill="#193d31">SAMPLE</text></svg>') };
const terminal = { id: previewSession.terminalId, code: "POS-01", name: "Front counter", active: true };
const warehouse = { id: "preview-warehouse", code: "WH-001", name: "Main Warehouse", storageType: "GENERAL" };
const branch = { id: "preview-branch", code: "BR-001", name: "Main Branch", phone: "", address: "", hours: null,
  warehouse, warehouses: [warehouse], terminal_branchId_list: [terminal] };
const employee = { id: "preview-employee", active: true, user: { id: "preview-user", username: "preview", fullName: "Preview operator", active: true },
  roleAssignment_membershipId_list: [{ branchId: branch.id, role: { code: "ADMIN", name: "Administrator" } }] };
const summary = {
  transactionCount: 0, saleLineCount: 0, newCustomerCount: 0, netSales: "0",
  averageSaleValue: "0", grossProfit: "0", salesRevenue: "0", salesTrend: [],
  salesByOriginalTime: [], profitTrend: [], hourlyTrend: [], categorySales: [],
};
const sampleProducts = [
  { id: "rice-unit", variantId: "rice", name: "Nadu Rice · 5 kg packet", sinhalaName: "නාඩු හාල් කිලෝ 5 පැකට්", sku: "PRD-00001",
    unit: "Pack", price: "2550", stock: "20", conversion: "1", reorderLevel: "5", barcodes: [] },
  { id: "sugar-unit", variantId: "sugar", name: "Sugar", sinhalaName: "සීනි", sku: "PRD-00002",
    unit: "kg", price: "250", stock: "25", conversion: "1", reorderLevel: "5", barcodes: [] },
];
const previewProductsKey="preview:product-catalogue-v1";
const initialPreviewProducts:InventoryProduct[]=sampleProducts.map(item=>({id:item.sku,familyId:"preview-family-"+item.sku,variantId:item.variantId,name:item.variantId==="rice"?"Nadu Rice":"Sugar",variantName:item.variantId==="rice"?"5 kg packet":"",category:"Groceries",unit:item.unit==="kg"?"Kg":"Pack",barcode:"",stock:Number(item.stock),buy:0,sell:Number(item.price),reorder:Number(item.reorderLevel),active:true,emoji:"📦",images:[]}));
// Seed the agreed loose-oil example once, without replacing existing preview data.
const oilSeedKey="preview:loose-coconut-oil-seeded-v1";
function withPreviewOil(rows:InventoryProduct[]):InventoryProduct[]{
 if(rows.some(p=>p.variantId==="preview-coconut-oil"||["coconut oil","පොල්තෙල්"].includes(p.name.trim().toLowerCase())))return rows;
 const next=Math.max(0,...rows.map(p=>Number(p.id.replace(/^PRD-/,""))||0))+1;
 const id="PRD-"+String(next).padStart(5,"0");
 const oil:InventoryProduct={id,familyId:"preview-family-coconut-oil",variantId:"preview-coconut-oil",name:"Coconut Oil",variantName:"",category:"Groceries",unit:"Kg",barcode:"",stock:20,buy:0,sell:900,reorder:5,active:true,emoji:"🫗",images:[],sellingUnits:[
  {id:"preview-oil-quarter",name:"¼ bottle",conversion:0.166667,retail:150,barcode:""},
  {id:"preview-oil-half",name:"½ bottle",conversion:0.333333,retail:300,barcode:""},
  {id:"preview-oil-bottle",name:"1 bottle",conversion:0.666667,retail:600,barcode:""},
  {id:"preview-oil-litre",name:"Litre",conversion:0.888889,retail:1000,barcode:""}
 ]};
 return [...rows,oil];
}
// Seed only built-in demo products. Leave real products, user-entered
// barcodes and all other preview records untouched.
const previewBarcodeSeedKey="preview:sample-barcodes-seeded-v1";
function withPreviewBarcodes(rows:InventoryProduct[]):InventoryProduct[]{
 const categories:Record<string,string>={rice:"Rice",sugar:"Sugar","preview-coconut-oil":"Cooking oils & fats"};
 const occupied=rows.flatMap(p=>[p.barcode,...(p.sellingUnits??[]).map(u=>u.barcode)]).filter(Boolean);
 return rows.map(p=>{
  const category=p.variantId?categories[p.variantId]:undefined;
  if(!category||!p.familyId?.startsWith("preview-family-")||p.barcode?.trim())return p;
  try{
   const barcode=nextPlu(category,occupied);
   occupied.push(barcode);
   return {...p,barcode};
  }catch{return p;}
 });
}
export function previewProductRows():InventoryProduct[]{
 if(!retailPreviewEnabled)return [];
 try{
  const raw=localStorage.getItem(previewProductsKey);
  let rows=raw?JSON.parse(raw) as InventoryProduct[]:structuredClone(initialPreviewProducts);
  if(!raw||!localStorage.getItem(oilSeedKey)){
   rows=withPreviewOil(rows);
   localStorage.setItem(previewProductsKey,JSON.stringify(rows));
   localStorage.setItem(oilSeedKey,"1");
  }
  if(!raw||!localStorage.getItem(previewBarcodeSeedKey)){
   rows=withPreviewBarcodes(rows);
   localStorage.setItem(previewProductsKey,JSON.stringify(rows));
   localStorage.setItem(previewBarcodeSeedKey,"1");
  }
  return rows;
 }catch{return withPreviewBarcodes(withPreviewOil(structuredClone(initialPreviewProducts)))}
}
export function savePreviewProductRows(rows:InventoryProduct[],original?:string){
 if(!retailPreviewEnabled)throw new Error("Preview storage is unavailable.");
 const old=previewProductRows(),family=old.find(p=>p.id===original)?.familyId;
 const ids=new Set(rows.map(p=>p.id));
 const next=[...old.filter(p=>!ids.has(p.id)&&!(family&&p.familyId===family)),...rows.map(p=>({...p,familyId:p.familyId||p.id,variantId:p.variantId||"preview-variant-"+p.id,generatedPlu:false,imagesChanged:false,sellingUnits:p.sellingUnits?.map((u,i)=>({...u,id:u.id||"preview-unit-"+p.id+"-"+i}))}))];
 localStorage.setItem(previewProductsKey,JSON.stringify(next));
}
function previewCatalogueItems():CatalogItem[]{
 return previewProductRows().filter(p=>p.active!==false).flatMap(p=>{
 const variantId=p.variantId||"preview-variant-"+p.id,name=[p.name,p.variantName].filter(Boolean).join(" "),unit=p.unit==="Kg"?"KG":p.unit==="Litre"?"L":"PCS";
 const base:CatalogItem={id:sampleProducts.find(x=>x.sku===p.id)?.id??"preview-base-"+p.id,variantId,name,sinhalaName:p.variantId==="preview-coconut-oil"?"පොල්තෙල්":sampleProducts.find(x=>x.sku===p.id)?.sinhalaName,sku:p.id,category:p.category,unit,price:String(p.sell),stock:String(p.stock),conversion:"1",reorderLevel:String(p.reorder),barcodes:p.barcode?[p.barcode]:[]};
 return [base,...(p.sellingUnits??[]).map(u=>({...base,id:u.id||"preview-unit-"+p.id+"-"+u.name,unit:u.name==="Litre"?"L":"PCS",unitLabel:u.name,alternativeUnit:true,conversion:String(u.conversion),price:String(u.retail),stock:String(Math.floor(p.stock/u.conversion*1e6)/1e6),reorderLevel:String(p.reorder/u.conversion),barcodes:u.barcode?[u.barcode]:[]}))];
 });
}
export const previewCustomers = [
  {id:"preview-customer-1",name:"Nimal Perera",code:"CUS-001",phone:"000 000 0001",creditEnabled:true,creditLimit:"10000",availableCredit:"10000"},
  {id:"preview-customer-2",name:"Kamal Silva",code:"CUS-002",phone:"000 000 0002",creditEnabled:true,creditLimit:"5000",availableCredit:"5000"},
  {id:"preview-customer-3",name:"Sunil Fernando",code:"CUS-003",phone:"000 000 0003",creditEnabled:false,creditLimit:"0",availableCredit:"0"},
];
// Synthetic documents use the same read contracts as the sales workspace.
const previewDay = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const sampleSales = () => {
  const cases = [
    {method:"CASH",total:750,paid:750,tendered:1000},
    {method:"CARD",total:1250,paid:1250},
    {method:"MOBILE",total:500,paid:500,notes:"QR payment"},
    {method:"MOBILE",total:1000,paid:1000,notes:"Online transfer"},
    {method:"CREDIT",total:1500,paid:0},
    {method:"MIXED",total:750,paid:750},
    {method:"MIXED",total:1250,paid:500},
    {method:"CASH",total:500,paid:500,returnType:"SALE_RETURN"},
    {method:"CARD",total:750,paid:750,returnType:"SALE_CANCEL"},
    {method:"EXCHANGE",total:250,paid:0},
    {method:"GIFT_VOUCHER",total:500,paid:500},
  ];
  return cases.map((entry,index) => {
    const id = "preview-sale-"+(index+1);
    const day=previewDay();
    const product=index===3?{name:"Coconut Oil · 1 L",price:1000,variantId:"preview-coconut-oil",unit:"L",conversion:"1"}:index===4?{name:"Coconut Oil · ½ bottle",price:300,variantId:"preview-coconut-oil",unit:"Bottle",conversion:"0.5"}:index===5?{name:"Coconut Oil · ¼ bottle",price:150,variantId:"preview-coconut-oil",unit:"Bottle",conversion:"0.25"}:{name:"Sugar",price:250,variantId:"sugar",unit:"kg",conversion:"1"};
    const item={id:id+"-item",nameSnapshot:product.name,quantity:String(entry.total/product.price),conversion:product.conversion,variantId:product.variantId,unitPrice:String(product.price),total:String(entry.total),productUnit:{unit:{code:product.unit,name:product.unit}}};
    const line=(method:string,amount:number,tendered?:number)=>({method,amount:String(amount),tendered:tendered===undefined?null:String(tendered),change:tendered===undefined?null:String(tendered-amount)});
    const lines=entry.method==="MIXED" ? [line("CASH",entry.paid-200),line("CARD",200)] : entry.paid ? [line(entry.method,entry.paid,entry.tendered)] : [];
    return {id,warehouseId:warehouse.id,subtotal:String(entry.total),discount:"0",tax:"0",total:String(entry.total),outstanding:String(entry.method==="EXCHANGE"||entry.returnType?0:entry.total-entry.paid),notes:entry.notes??null,
      document:{number:String(9842-index).padStart(6,"0"),documentType:entry.method==="EXCHANGE"?"EXCHANGE":"SALE",businessDate:day,createdAt:day+"T"+String(11-Math.floor(index/6)).padStart(2,"0")+":"+String(55-index%6*8).padStart(2,"0")+":00+05:30"},
      customer:entry.method==="CREDIT"||entry.method==="MIXED"?previewCustomers[index%2]:null,cashier:{fullName:index%2?"Cashier 01":"Cashier 02"},
      saleItem_saleId_list:[item],salePayment_saleId_list:lines.length?[{payment:{paymentLine_paymentId_list:lines}}]:[],
      salesReturn_saleId_list:entry.returnType?[{id:id+"-return",total:String(entry.total),document:{documentType:entry.returnType},returnItem_returnId_list:[{saleItemId:item.id,quantity:item.quantity}]}]:[]};
  });
};
const sampleHeldBills=()=>[{id:"preview-held-001",createdAt:previewDay()+"T09:15:00+05:30",discount:"0",couponDiscount:"0",customer:previewCustomers[0],cashier:{fullName:"Cashier 01"},heldBillItem_heldBillId_list:[{productUnitId:"sugar-unit",quantity:"3",price:"250",discount:"0",variant:{displayName:null,product:{name:"Sugar"}}}]}];

// Synthetic purchasing scenarios, isolated from live records.
const purchaseDay=(offset:number)=>{const d=new Date(previewDay()+"T12:00:00+05:30");d.setUTCDate(d.getUTCDate()+offset);return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"}).format(d)};
const purchaseAccounts=[{id:"preview-purchase-cash",name:"Cash register",type:"cash"},{id:"preview-purchase-boc",name:"BOC – Current Account",type:"bank"},{id:"preview-purchase-pb",name:"People's Bank – Current Account",type:"bank"}];
const supplierNames=["Rathna Distributors","Araliya Suppliers","Lanka Wholesale","City Traders","Island Grocery Suppliers"];
// Synthetic document metadata stays in the preview session and follows purchase writes.
const previewInvoiceDates = new Map<string,string>();
const previewInvoiceTimes=new Map<string,string>();
const previewReceiptDocuments=new Map<string,{date:string;reference:string;createdAt:string}>();
const previewReturnDocuments:{date:string;reference:string;createdAt:string;supplierId:string;supplier:string;total:string}[]=[];
let previewReceiptNumber=200,previewReturnNumber=200;
const previewPaymentDocuments = new Map<string,{date:string;number:string}>();
let nextPreviewPaymentNumber = 121;
type SampleTender={method:string;amount:number;status:"COMPLETED"|"PENDING"|"RETURNED";day?:number;bank?:number};
type SamplePurchase={supplierIndex?:number;expiryOffset?:number;ordered:number;received:number;rejected?:number;cost:number;product:number;age:number;due:number;invoice?:boolean;tenders?:SampleTender[];returned?:number;discount?:number;tax?:number};
function samplePurchases(){
 const cases:SamplePurchase[]=[
 {ordered:50,received:0,cost:220,product:0,age:0,due:7},
 {ordered:100,received:40,cost:220,product:0,age:0,due:7,invoice:true},
 {ordered:20,received:20,cost:2200,product:1,age:0,due:0,invoice:true,tenders:[{method:"CASH",amount:44000,status:"COMPLETED"}]},
 {ordered:50,received:50,cost:650,product:2,age:0,due:0,invoice:true,tenders:[{method:"BANK_TRANSFER",amount:32500,status:"COMPLETED"}]},
 {ordered:100,received:100,cost:650,product:2,age:0,due:10,invoice:true,tenders:[{method:"CHEQUE",amount:50000,status:"PENDING",day:0,bank:1}]},
 {ordered:100,received:100,cost:220,product:0,age:-1,due:7,invoice:true,tenders:[{method:"CHEQUE",amount:22000,status:"PENDING",day:2,bank:2}]},
 {ordered:20,received:20,cost:2200,product:1,age:-2,due:-1,invoice:true,tenders:[{method:"CHEQUE",amount:44000,status:"PENDING",day:-2,bank:1}]},
 {ordered:50,received:50,cost:650,product:2,age:-3,due:7,invoice:true,tenders:[{method:"CHEQUE",amount:32500,status:"COMPLETED",day:-1,bank:1}]},
 {ordered:100,received:100,cost:220,product:0,age:-4,due:-2,invoice:true,tenders:[{method:"CHEQUE",amount:22000,status:"RETURNED",day:-3,bank:2}]},
 {ordered:40,received:40,cost:650,product:2,age:-1,due:0,invoice:true},
 {ordered:20,received:20,cost:2200,product:1,age:-5,due:-1,invoice:true,tenders:[{method:"CASH",amount:14000,status:"COMPLETED"}]},
 {ordered:100,received:100,cost:220,product:0,age:-2,due:5,invoice:true,tenders:[{method:"CASH",amount:5000,status:"COMPLETED"},{method:"BANK_TRANSFER",amount:7000,status:"COMPLETED"},{method:"CHEQUE",amount:5000,status:"PENDING",day:5,bank:1}]},
 {ordered:50,received:50,rejected:5,cost:650,product:2,age:0,due:10,invoice:true},
 {ordered:20,received:20,cost:2200,product:1,age:-3,due:14,invoice:true,returned:2},
 {ordered:50,received:50,cost:220,product:0,age:-1,due:7},
 {ordered:100,received:100,cost:220,product:0,age:-2,due:14,invoice:true,discount:500,tax:300},
 ];
 // Additional paid historical receipts for each supplier, isolated to preview.
 for(let supplier=0;supplier<supplierNames.length;supplier++){
  for(let product=0;product<3;product++){
   const cost=[220,2200,650][product],qty=[10,5,10][product];
   cases.push({ordered:qty,received:qty,cost,product,age:-18-product,due:-4,invoice:true,tenders:[{method:"CASH",amount:qty*cost,status:"COMPLETED"}],supplierIndex:supplier,expiryOffset:[-3,10,45][product]});
  }
 }
 const catalog=previewCatalogueItems();
 const products=[catalog.find(x=>x.variantId==="sugar"),catalog.find(x=>x.variantId==="rice"),catalog.find(x=>x.variantId==="preview-coconut-oil"&&!x.alternativeUnit)];
 return cases.map((c,i)=>{
 const id="preview-po-"+(i+1),supplierId="preview-supplier-"+((c.supplierIndex??i%supplierNames.length)+1),product=products[c.product];
 const rejected=c.rejected??0,returned=c.returned??0,total=(c.received-rejected)*c.cost-(c.discount??0)+(c.tax??0);
 const credits=returned?[{quantity:String(returned),amount:String(returned*c.cost)}]:[];
 const invoice={id:id+"-invoice",supplierId,invoiceNumber:"PI-"+String(120-i).padStart(5,"0"),dueDate:purchaseDay(c.due),total:String(total),discount:String(c.discount??0),tax:String(c.tax??0),
 supplierAllocation_invoiceId_list:(c.tenders??[]).map((t,j)=>({id:id+"-allocation-"+j,amount:String(t.amount),paymentLine:{method:t.method,status:t.status,accountId:purchaseAccounts[t.method==="CASH"?0:t.bank??1].id,cheque_paymentLineId_list:t.method==="CHEQUE"?[{id:id+"-cheque-"+j,number:String(128+i).padStart(6,"0"),bankName:purchaseAccounts[t.bank??1].name,chequeDate:purchaseDay(t.day??0),status:t.status==="COMPLETED"?"CLEARED":t.status,returnReason:t.status==="RETURNED"?"Insufficient funds":undefined,returnedAt:t.status==="RETURNED"?purchaseDay(-1):undefined,clearedAt:t.status==="COMPLETED"?purchaseDay(-1):undefined}]:[]}})),
 supplierInvoiceItem_invoiceId_list:[{receiptMatch_invoiceItemId_list:[{receiptItem:{id:id+"-receipt",purchaseReturnItem_receiptItemId_list:credits}}]}]};
 const day=purchaseDay(c.age);
 if(c.received)previewReceiptDocuments.set(id+"-receipt",{date:day,reference:"GRN-"+String(120-i).padStart(6,"0"),createdAt:day+"T"+String(16-i%8).padStart(2,"0")+":00:00+05:30"});
 if(returned)previewReturnDocuments.push({date:day,reference:"PR-"+String(120-i).padStart(6,"0"),createdAt:day+"T12:00:00+05:30",supplierId,supplier:supplierNames[c.supplierIndex??i%supplierNames.length],total:String(returned*c.cost)});
 if(c.invoice){
  previewInvoiceDates.set(invoice.id,day);previewInvoiceTimes.set(invoice.id,day+"T"+String(16-i%8).padStart(2,"0")+":00:00+05:30");
  for(const allocation of invoice.supplierAllocation_invoiceId_list)previewPaymentDocuments.set(allocation.id,{date:day,number:"SP-"+String(120-i).padStart(5,"0")});
 }
 return {id,supplierId,warehouseId:warehouse.id,expectedDate:purchaseDay(c.age+2),supplier:{name:supplierNames[c.supplierIndex??i%supplierNames.length],paymentTerms:14},document:{number:String(120-i),businessDate:day,createdAt:day+"T"+String(16-i%8).padStart(2,"0")+":00:00+05:30"},purchaseOrderItem_orderId_list:[{id:id+"-item",productUnitId:product?.id??"sugar-unit",quantity:String(c.ordered),variant:{sku:product?.sku??"PRD-00002",displayName:null,product:{name:product?.name??"Sugar"}},productUnit:{unit:{code:product?.unit??"KG",name:product?.unitLabel??product?.unit??"Kg"}},receiptItem_orderItemId_list:c.received?[{id:id+"-receipt",quantity:String(c.received),rejectedQuantity:String(rejected),unitCost:String(c.cost),sellingPrice:product?.price??"250",expiryDate:!product||c.expiryOffset===undefined?null:purchaseDay(c.expiryOffset),purchaseReturnItem_receiptItemId_list:credits,receiptMatch_receiptItemId_list:c.invoice?[{invoiceItem:{invoice}}]:[]}]:[]}]};
 });
}
function previewOrderPending(order:PurchaseOrder){
 return order.purchaseOrderItem_orderId_list.some(l=>l.receiptItem_orderItemId_list.reduce((sum,r)=>sum+Number(r.quantity)-Number(r.rejectedQuantity),0)<Number(l.quantity));
}
function previewSupplierRecords(supplierId:string){
 const orders=previewPurchaseOrders().filter(o=>o.supplierId===supplierId);
 const invoices=[...new Map(orders.flatMap(o=>o.purchaseOrderItem_orderId_list.flatMap(l=>l.receiptItem_orderItemId_list.flatMap(r=>r.receiptMatch_receiptItemId_list.map(m=>[m.invoiceItem.invoice.id,m.invoiceItem.invoice] as const))))).values()];
 return {orders,invoices};
}
function previewSupplierHistory(supplierId:string):SupplierPurchase[]{
 const {orders,invoices}=previewSupplierRecords(supplierId);
 return [
  ...orders.map(o=>({id:o.id,kind:"ORDER" as const,date:o.document.businessDate,number:o.document.number,total:null,pending:previewOrderPending(o)})),
  ...invoices.map(i=>({id:i.id,kind:"INVOICE" as const,date:previewInvoiceDates.get(i.id)!,number:i.invoiceNumber,total:i.total,pending:false})),
 ];
}
function previewSupplierPayments(supplierId:string):SupplierPayment[]{
 const {invoices}=previewSupplierRecords(supplierId);
 return invoices.flatMap(i=>i.supplierAllocation_invoiceId_list.map(a=>({id:a.id,amount:a.amount,method:a.paymentLine.method,status:a.paymentLine.status,...previewPaymentDocuments.get(a.id)!})));
}
function previewHistoryPage<T extends {id:string}>(rows:T[],after:string|null){
 return rows.filter(row=>!after||row.id>after).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).slice(0,50);
}
function sampleSuppliers(){
 return supplierNames.map((name,i)=>{const id="preview-supplier-"+(i+1);const {orders:own,invoices}=previewSupplierRecords(id);
 return {id,code:"SUP-"+String(i+1).padStart(3,"0"),name,category:"Groceries",contactPerson:null,phone:null,email:null,address:null,active:true,pendingOrders:own.filter(previewOrderPending).length,totalPurchases:String(invoices.reduce((sum,v)=>sum+Number(v.total),0)),balance:String(invoices.reduce((sum,v)=>sum+Number(v.total)-Number(v.previewAppliedCredit??0)+Number(v.previewCreditTransferred??0)-v.supplierAllocation_invoiceId_list.filter(a=>a.paymentLine.status==="COMPLETED").reduce((n,a)=>n+Number(a.amount),0)-v.supplierInvoiceItem_invoiceId_list.flatMap(l=>l.receiptMatch_invoiceItemId_list).reduce((n,m)=>n+m.receiptItem.purchaseReturnItem_receiptItemId_list.reduce((x,r)=>x+Number(r.amount),0),0),0))};
 });
}


/* Session-only purchase workflow simulator. No network requests or live writes. */
let purchaseState: PurchaseOrder[] | undefined;
const previewPurchaseOrders = (): PurchaseOrder[] => (purchaseState ??= samplePurchases());
const purchaseAttempts=new Map<string,{signature:string;result:unknown}>();
type PreviewReceiptBody={items:{orderItemId:string;quantity:string;rejectedQuantity:string;unitCost:string;sellingPrice?:string;wholesalePrice?:string}[]};
type PreviewInvoiceBody={existingReturns?:{receiptItemId:string;quantity:number;reason:string;unitPrice?:number}[];supplierId:string;invoiceNumber:string;dueDate:string;receiptItemIds:string[];tax:string;discount:string};
type PreviewPaymentBody={invoiceId:string;tenders:{method:string;accountId:string;amount:string;cheque?:{number:string;date:string}}[]};
export function previewPurchaseWrite(path:string,body:unknown,key?:string):{result:unknown}|{error:string}|undefined {
 if(!retailPreviewEnabled)return undefined;
 const route=path.split("?")[0];
 const match=route.match(/^\/purchases\/orders\/([^/]+)\/receipts$/);
 if(!match&&route!=="/purchases/orders"&&route!=="/purchases/invoices"&&route!=="/payments/suppliers")return undefined;
 const signature=JSON.stringify({route,body});
 const previous=key?purchaseAttempts.get(key):undefined;
 if(previous)return previous.signature===signature?{result:structuredClone(previous.result)}:{error:"Preview request key already used."};
 const orders=previewPurchaseOrders();
 const fail=(error:string)=>({error});
 const amount=(n:number)=>String(Number(n.toFixed(4)));
 const id=()=>crypto.randomUUID();
 let result:unknown;
 if(route==="/purchases/orders"){
  const input=body as {supplierId:string;warehouseId:string;expectedDate:string;items:{productUnitId:string;quantity:string}[];plannedReturns?:PurchaseOrder["plannedReturns"]};
  const supplier=sampleSuppliers().find(x=>x.id===input?.supplierId);const catalog=previewCatalogueItems();
  if(!supplier||!input.items?.length||input.items.length>50||input.warehouseId!==warehouse.id||!input.expectedDate)return fail("Invalid preview order.");
  const lines:PurchaseOrder["purchaseOrderItem_orderId_list"]=[];for(const item of input.items){const product=catalog.find(x=>x.id===item.productUnitId);if(!product||!Number.isFinite(Number(item.quantity))||Number(item.quantity)<=0||lines.some(l=>l.productUnitId===item.productUnitId))return fail("Invalid preview order item.");lines.push({id:id(),productUnitId:product.id,quantity:item.quantity,variant:{sku:product.sku,displayName:null,product:{name:product.name}},productUnit:{unit:{code:product.unit,name:product.unitLabel??product.unit}},receiptItem_orderItemId_list:[]});}
  const plannedReturns=(input.plannedReturns??[]).filter(r=>r.quantity!==0);
  const eligibleReceipts=orders.filter(o=>o.supplierId===input.supplierId&&o.warehouseId===input.warehouseId).flatMap(o=>o.purchaseOrderItem_orderId_list.flatMap(l=>l.receiptItem_orderItemId_list));
  const returnIds=new Set<string>();
  for(const r of plannedReturns){
   const source=eligibleReceipts.find(x=>x.id===r.receiptItemId);
   const invoice=source?.receiptMatch_receiptItemId_list[0]?.invoiceItem.invoice;
   const available=source?Number(source.quantity)-Number(source.rejectedQuantity)-source.purchaseReturnItem_receiptItemId_list.reduce((n,x)=>n+Number(x.quantity),0):0;
   const paid=invoice?.supplierAllocation_invoiceId_list.filter(a=>a.paymentLine.status==="COMPLETED").reduce((n,a)=>n+Number(a.amount),0)??0;
   if(!source||!invoice||paid<Number(invoice.total)||Number(invoice.tax)!==0||Number(invoice.discount)!==0||!Number.isFinite(r.quantity)||r.quantity<=0||r.quantity>available||returnIds.has(r.receiptItemId)||!["Expired","Damaged","Defective","Near expiry","Other"].includes(r.reason))return fail("Invalid planned stock return.");
   returnIds.add(r.receiptItemId);
  }
  const order:PurchaseOrder={id:id(),supplierId:supplier.id,warehouseId:input.warehouseId,expectedDate:input.expectedDate,supplier:{name:supplier.name,paymentTerms:14},document:{number:String(121+orders.length),businessDate:purchaseDay(0),createdAt:new Date().toISOString()},purchaseOrderItem_orderId_list:lines,plannedReturns};orders.unshift(order);result={id:order.id};
 }else if(match){
  const order=orders.find(o=>o.id===match[1]);
  const input=body as PreviewReceiptBody;
  if(!order||!input?.items?.length)return fail("Invalid preview receipt.");
  const entries:{line:PurchaseOrder["purchaseOrderItem_orderId_list"][number];receipt:PurchaseReceiptItem}[]=[];
  const seen=new Set<string>();
  const wholesaleUpdates=new Map<string,number>();
  const catalog=previewCatalogueItems();
  const products=previewProductRows();
  for(const item of input.items){
   const line=order.purchaseOrderItem_orderId_list.find(l=>l.id===item.orderItemId);
   const q=Number(item.quantity),r=Number(item.rejectedQuantity),c=Number(item.unitCost);
   const remaining=line?Number(line.quantity)-line.receiptItem_orderItemId_list.reduce((n,x)=>n+Number(x.quantity)-Number(x.rejectedQuantity),0):0;
   if(!line||seen.has(line.id)||![q,r,c].every(Number.isFinite)||q<=0||q>remaining||r<0||r>q||c<0)return fail("Invalid preview receipt quantity or cost.");
   if(item.wholesalePrice!=null){
    const price=Number(item.wholesalePrice),product=catalog.find(p=>p.id===line.productUnitId);
    if(q<=r||!product||Number(product.conversion)!==1||!Number.isFinite(price)||price<=0||price>1e12||!products.some(p=>p.id===product.sku))return fail("Invalid preview wholesale price.");
    if(wholesaleUpdates.has(product.sku)&&wholesaleUpdates.get(product.sku)!==price)return fail("Conflicting wholesale prices for the same product.");
    wholesaleUpdates.set(product.sku,price);
   }
   seen.add(line.id);
   entries.push({line,receipt:{id:id(),quantity:item.quantity,rejectedQuantity:item.rejectedQuantity,unitCost:item.unitCost,sellingPrice:item.sellingPrice,purchaseReturnItem_receiptItemId_list:[],receiptMatch_receiptItemId_list:[]}});
  }
  if(wholesaleUpdates.size){
   try{localStorage.setItem(previewProductsKey,JSON.stringify(products.map(p=>wholesaleUpdates.has(p.id)?{...p,wholesale:wholesaleUpdates.get(p.id)!}:p)));}
   catch{return fail("Unable to save preview wholesale price.");}
  }
  const receiptDocument={date:previewDay(),reference:"GRN-"+String(previewReceiptNumber++).padStart(6,"0"),createdAt:new Date().toISOString()};
  for(const e of entries){e.line.receiptItem_orderItemId_list.push(e.receipt);previewReceiptDocuments.set(e.receipt.id,receiptDocument);}
  result={receiptItem_receiptId_list:entries.map(e=>e.receipt)};
 }else if(route==="/purchases/invoices"){
  const input=body as PreviewInvoiceBody;
  if(!input?.receiptItemIds?.length||!input.invoiceNumber?.trim()||!input.dueDate||new Set(input.receiptItemIds).size!==input.receiptItemIds.length)return fail("Invalid preview invoice.");
  const receipts=orders.filter(o=>o.supplierId===input.supplierId).flatMap(o=>o.purchaseOrderItem_orderId_list.flatMap(l=>l.receiptItem_orderItemId_list));
  const found=receipts.filter(r=>input.receiptItemIds.includes(r.id));
  if(receipts.some(r=>r.receiptMatch_receiptItemId_list.some(m=>m.invoiceItem.invoice.invoiceNumber===input.invoiceNumber)))return fail("Supplier invoice already exists.");
  if(found.length!==input.receiptItemIds.length||found.some(r=>r.receiptMatch_receiptItemId_list.length||Number(r.quantity)<=Number(r.rejectedQuantity)))return fail("Invalid or already invoiced preview receipt.");
  const subtotal=found.reduce((n,r)=>n+(Number(r.quantity)-Number(r.rejectedQuantity))*Number(r.unitCost),0);
  const tax=Number(input.tax),discount=Number(input.discount),total=subtotal+tax-discount;
  if(![tax,discount,total].every(Number.isFinite)||tax<0||discount<0||discount>subtotal||total<=0)return fail("Invalid preview invoice total.");
  const invoice:PurchaseInvoice={id:id(),supplierId:input.supplierId,invoiceNumber:input.invoiceNumber,dueDate:input.dueDate,total:amount(total),tax:input.tax,discount:input.discount,supplierAllocation_invoiceId_list:[],supplierInvoiceItem_invoiceId_list:found.map(r=>({receiptMatch_invoiceItemId_list:[{receiptItem:{id:r.id,purchaseReturnItem_receiptItemId_list:r.purchaseReturnItem_receiptItemId_list}}]}))};
  const transfers:{receipt:PurchaseReceiptItem;old:PurchaseInvoice;quantity:number;credit:number}[]=[];
  for(const r of input.existingReturns??[]){const source=receipts.find(x=>x.id===r.receiptItemId);const old=source?.receiptMatch_receiptItemId_list[0]?.invoiceItem.invoice;const available=source?Number(source.quantity)-Number(source.rejectedQuantity)-source.purchaseReturnItem_receiptItemId_list.reduce((n,x)=>n+Number(x.quantity),0):0;const paid=old?.supplierAllocation_invoiceId_list.filter(a=>a.paymentLine.status==="COMPLETED").reduce((n,a)=>n+Number(a.amount),0)??0;if(!source||!old||paid<Number(old.total)||Number(old.tax)!==0||Number(old.discount)!==0||!Number.isFinite(r.quantity)||r.quantity<=0||r.quantity>available||transfers.some(x=>x.receipt.id===source.id)||found.some(x=>x.id===source.id))return fail("Invalid existing stock return.");const price=r.unitPrice??Number(source.unitCost);if(typeof price!=="number"||!Number.isFinite(price)||price<0||price>1e12||Number(price.toFixed(4))!==price)return fail("Invalid return buying price.");transfers.push({receipt:source,old,quantity:r.quantity,credit:Number(amount(r.quantity*price))});}
  const applied=Number(amount(transfers.reduce((n,x)=>n+x.credit,0)));if(applied>Number(amount(total)))return fail("Return credit exceeds new invoice.");
  for(const x of transfers){x.receipt.purchaseReturnItem_receiptItemId_list.push({quantity:String(x.quantity),amount:amount(x.credit)});const ref=x.old.supplierInvoiceItem_invoiceId_list.flatMap(l=>l.receiptMatch_invoiceItemId_list).find(m=>m.receiptItem.id===x.receipt.id)?.receiptItem;if(ref&&ref.purchaseReturnItem_receiptItemId_list!==x.receipt.purchaseReturnItem_receiptItemId_list)ref.purchaseReturnItem_receiptItemId_list.push({quantity:String(x.quantity),amount:amount(x.credit)});x.old.previewCreditTransferred=amount(Number(x.old.previewCreditTransferred??0)+x.credit);}
  if(transfers.length){const supplier=orders.find(o=>o.supplierId===input.supplierId)?.supplier.name??"";previewReturnDocuments.push({date:previewDay(),reference:"PR-"+String(previewReturnNumber++).padStart(6,"0"),createdAt:new Date().toISOString(),supplierId:input.supplierId,supplier,total:amount(applied)});}
  invoice.previewAppliedCredit=amount(applied);
  previewInvoiceDates.set(invoice.id,previewDay());previewInvoiceTimes.set(invoice.id,new Date().toISOString());
  found.forEach(r=>r.receiptMatch_receiptItemId_list.push({invoiceItem:{invoice}}));
  result={id:invoice.id,total:invoice.total};
 }else{
  const input=body as PreviewPaymentBody;
  const invoice=orders.flatMap(o=>o.purchaseOrderItem_orderId_list.flatMap(l=>l.receiptItem_orderItemId_list.flatMap(r=>r.receiptMatch_receiptItemId_list.map(m=>m.invoiceItem.invoice)))).find(i=>i.id===input?.invoiceId);
  if(!invoice||!input?.tenders?.length)return fail("Invalid preview payment.");
  const outstanding=Number(invoice.total)-Number(invoice.previewAppliedCredit??0)+Number(invoice.previewCreditTransferred??0)-invoice.supplierAllocation_invoiceId_list.filter(a=>a.paymentLine.status==="COMPLETED"||a.paymentLine.status==="PENDING").reduce((n,a)=>n+Number(a.amount),0)-invoice.supplierInvoiceItem_invoiceId_list.flatMap(l=>l.receiptMatch_invoiceItemId_list).reduce((n,m)=>n+m.receiptItem.purchaseReturnItem_receiptItemId_list.reduce((x,r)=>x+Number(r.amount),0),0);
  const total=input.tenders.reduce((n,t)=>n+Number(t.amount),0);
  if(!Number.isFinite(total)||total>outstanding+0.00001)return fail("Preview payment exceeds outstanding amount.");
  const allocations:PurchaseInvoice["supplierAllocation_invoiceId_list"]=[];
  for(const t of input.tenders){
   const account=purchaseAccounts.find(a=>a.id===t.accountId&&a.type===(t.method==="CASH"?"cash":"bank"));
   if(!account||!["CASH","BANK_TRANSFER","CHEQUE"].includes(t.method)||!Number.isFinite(Number(t.amount))||Number(t.amount)<=0||(t.method==="CHEQUE"&&(!t.cheque?.number.trim()||!t.cheque.date)))return fail("Invalid preview payment account or cheque details.");
   allocations.push({id:id(),amount:t.amount,paymentLine:{method:t.method,accountId:account.id,status:t.method==="CHEQUE"?"PENDING":"COMPLETED",cheque_paymentLineId_list:t.method==="CHEQUE"&&t.cheque?[{id:id(),number:t.cheque.number,bankName:account.name,chequeDate:t.cheque.date,status:"PENDING"}]:[]}});
  }
  const paymentDocument={date:previewDay(),number:"SP-"+String(nextPreviewPaymentNumber++).padStart(5,"0")};
  for(const allocation of allocations)previewPaymentDocuments.set(allocation.id,paymentDocument);
  invoice.supplierAllocation_invoiceId_list.push(...allocations);
  result={id:id()};
 }
 if(key)purchaseAttempts.set(key,{signature,result:structuredClone(result)});
 return {result:structuredClone(result)};
}

const fixtures: Record<string, unknown> = {
  "/pos/customers": previewCustomers,
  "/auth/me": { userId: employee.user.id, branchId: branch.id, terminalId: terminal.id },
  "/branches": [branch],
  "/employees": [employee],
  "/employees/card-terminal-options": { allowed: true, devices: previewCardTerminal ? [{ ...previewCardTerminal, terminalId: terminal.id }] : [], accounts: [{ id: "preview-card-account", name: "Receiving account 01", branchId: branch.id }], mobileAccounts: [{ id: previewMobilePayment.accountId, name: "Receiving account 01", branchId: branch.id }] },
  "/dashboard/summary": summary,
  "/reports/summary": summary,
  "/dashboard/alerts": { stockAlerts: [] },
  "/cash-registers": [{ id: "preview-register", name: "POS-01", cashSession_registerId_list: [{ id: "preview-register-session" }] }],
  "/pos/catalog": { warehouseId: warehouse.id, priceListId: "preview-price-list", warehouses: [warehouse], items: sampleProducts, paymentAccounts: [] },
  "/products/reference": { categories: [], units: [], priceLists: [{id:"preview-price-list",name:"Preview retail"}] },
  "/product-pricing-config": [], // Preview-only: no persisted pricing rules; the editor can configure draft rules.
  "/products": [], "/inventory/balances": [], "/suppliers": [], "/customers": [], "/purchases/orders": [],
};

export function previewResponse(path: string): unknown {
  const route = path.split("?")[0];
  if(route==="/dashboard/scopes")return {businesses:[{id:"preview-business",name:"Priyasaman Traders",nameSi:"ප්‍රියසමන් ට්‍රේඩර්ස්",currency:"LKR",branches:[{id:branch.id,name:branch.name,nameSi:"ප්‍රධාන ශාඛාව"}]}],currentBusiness:"preview-business",currentBranch:branch.id};
  if(route==="/dashboard/scoped-summary")return previewReportResponse("/reports/summary",new URLSearchParams(path.split("?")[1]??""));
  if(route==="/dashboard/scoped-alerts")return fixtures["/dashboard/alerts"];
  if(route==="/reports/inventory-scopes")return {businesses:[{id:"preview-business",name:"Priyasaman Traders",currency:"LKR",branches:[{id:branch.id,name:branch.name,warehouses:[{id:warehouse.id,name:warehouse.name}]}]}],currentBusiness:"preview-business",currentBranch:branch.id};
  if(route==="/reports/purchase-scopes")return {businesses:[{id:"preview-business",name:"Priyasaman Traders",currency:"LKR",branches:[{id:branch.id,name:branch.name}]}],currentBusiness:"preview-business",currentBranch:branch.id};
  if(route==="/reports/purchase-overview"){
    const q=new URLSearchParams(path.split("?")[1]??"");
    if((q.get("business")??"preview-business")!=="preview-business"||!["all",branch.id].includes(q.get("branch")??branch.id))throw new Error("Permission denied");
    return previewReportResponse(route,q);
  }
  if(route==="/reports/inventory-overview"){
    const q=new URLSearchParams(path.split("?")[1]??"");
    if((q.get("business")??"preview-business")!=="preview-business"||!["all",branch.id].includes(q.get("branch")??branch.id)||!["all",warehouse.id].includes(q.get("warehouse")??"all"))throw new Error("Permission denied");
    return {...previewReportResponse(route,q),warehouseName:q.get("warehouse")===warehouse.id?warehouse.name:null,expiryTracked:null};
  }
  if(route==="/reports/sales-scopes")return {businesses:[{id:"preview-business",name:"Priyasaman Traders",currency:"LKR",branches:[{id:branch.id,name:branch.name,terminals:[terminal,{id:"preview-day-end-POS-02",code:"POS-02",name:"POS-02"},{id:"preview-day-end-POS-03",code:"POS-03",name:"POS-03"}]}]}],currentBusiness:"preview-business",currentBranch:branch.id};
  if(route==="/reports/sales-comparison")return previewSalesComparison(new URLSearchParams(path.split("?")[1]??""));
  if(route==="/reports/sales-overview")return previewReportResponse(route,new URLSearchParams(path.split("?")[1]??""));
  if(route==="/reports/details"||route==="/reports/summary")return previewReportResponse(route,new URLSearchParams(path.split("?")[1]??""));
  if(route==="/day-end")return previewDayEnd(new URLSearchParams(path.split("?")[1]??"").get("date"));
  if(route==="/bank-accounts/numbers")return Array.from(previewBankNumbers,([id,accountNumber])=>({id,accountNumber}));
  if(route==="/cash-registers/dashboard")return structuredClone(previewCashDashboard());
  if(route==="/cash-registers")return [{id:"preview-register",name:"POS-01",cashSession_registerId_list:previewCashSessions.filter(s=>!s.closedAt).map(s=>({id:s.id}))}];
  if(route==="/purchases/orders")return structuredClone(previewPurchaseOrders());
  if(route==="/purchases/orders/payment-accounts")return structuredClone(purchaseAccounts);
  if(route==="/customers")return previewCustomers.map(c=>({...c,address:null,email:null,customerType:"Retail",paymentTerms:0,balance:"0",totalPurchases:"0",active:true,loyalty:false}));
  if(route==="/suppliers")return structuredClone(sampleSuppliers());
  const supplierHistory=route.match(/^\/suppliers\/([^/]+)\/(history|payments)$/);
  if(supplierHistory){
    const after=new URLSearchParams(path.split("?")[1]??"").get("after");
    return structuredClone(supplierHistory[2]==="history"?previewHistoryPage(previewSupplierHistory(supplierHistory[1]),after):previewHistoryPage(previewSupplierPayments(supplierHistory[1]),after));
  }
  if(route==="/pos/catalog")return {...fixtures[route] as object,items:previewCatalogueItems()};
  const images=route.match(/^\/products\/([^/]+)\/image-files$/);if(images)return structuredClone(previewProductRows().find(p=>p.familyId===images[1])?.images??[]);
  const query=new URLSearchParams(path.split("?")[1]??"");
  const from=query.get("from")??"";
  const to=query.get("to")??"9999-12-31";
  const rows=sampleSales().filter(row=>row.document.businessDate>=from&&row.document.businessDate<=to);
  if(route==="/held-bills") return structuredClone(sampleHeldBills());
  if(route==="/sales") {
    const search=(query.get("search")??"").toLowerCase();
    return structuredClone(rows.filter(row=>!search||row.document.number.toLowerCase().includes(search)||row.customer?.name.toLowerCase().includes(search)));
  }
  if(route==="/sales/summary"){
    const filtered=rows.filter(row=>{const time=row.document.createdAt.slice(11,16);return (!query.get("timeFrom")||time>=query.get("timeFrom")!)&&(!query.get("timeTo")||time<=query.get("timeTo")!);});
    const sales=filtered.filter(row=>!row.salesReturn_saleId_list.length);
    const net=sales.reduce((sum,row)=>sum+Number(row.total),0);
    return {netSales:String(net),transactionCount:sales.length,averageSaleValue:String(sales.length?net/sales.length:0),returnCount:filtered.filter(row=>row.salesReturn_saleId_list.some(entry=>entry.document.documentType==="SALE_RETURN")).length};
  }
  const receipt=route.match(/^\/sales\/([^/]+)\/receipt$/);
  if(receipt) return structuredClone(sampleSales().find(row=>row.id===receipt[1]));
  return Object.hasOwn(fixtures, route) ? structuredClone(fixtures[route]) : undefined;
}

/* Isolated, session-only financial preview; never sends live requests. */
type PreviewCashSession={id:string;registerId:string;openedAt:string;closedAt:string|null;openingAmount:string;cashCount_sessionId_list:{id:string;createdAt:string;counted:string;expected:string;countType:string}[]};
type PreviewCashEntry={id:string;sessionId:string|null;accountId:string;createdAt:string;amountDelta:string;document:{id:string;number:string;documentType:string;expense_documentId_list:{description:string;categoryId?:string;category?:{name:string}}[];ownerDrawing_documentId_list:{reason:string}[]}};
const previewCashRegister={id:"preview-register",name:"POS-01",accountId:"preview-purchase-cash"};
const previewCashOpenedAt=new Date(Math.min(Date.now(),new Date(previewDay()+"T08:00:00+05:30").getTime())).toISOString();
const previewCashSessions:PreviewCashSession[]=[{id:"preview-register-session",registerId:previewCashRegister.id,openedAt:previewCashOpenedAt,closedAt:null,openingAmount:"5000",cashCount_sessionId_list:[]}];
const previewCashEntries:PreviewCashEntry[]=[];
const previewCashBalances:Record<string,number>={"preview-reserve":2500000,"preview-purchase-boc":6400000,"preview-purchase-pb":5000000,"preview-purchase-cash":500000};
const previewCashCategories=previewExpenseCategories;
// Seed only the isolated preview ledger; the real API never receives these records.
const sampleExpenses = [
 {name:"Electricity",description:"Shop electricity bill",amount:3250,account:"preview-purchase-boc"},
 {name:"Internet",description:"Monthly internet bill",amount:1500,account:"preview-purchase-pb"},
 {name:"Fuel",description:"Delivery vehicle fuel",amount:1800,account:"preview-reserve"},
 {name:"Receipt paper",description:"Thermal receipt rolls",amount:450,account:"preview-reserve"},
 {name:"Cleaning supplies",description:"Shop cleaning supplies",amount:650,account:"preview-reserve"},
 {name:"Staff meals",description:"Staff refreshments",amount:350,account:"preview-purchase-cash"},
 {name:"Stationery",description:"Office stationery",amount:280,account:"preview-reserve"},
 {name:"Delivery charges",description:"Local goods delivery",amount:900,account:"preview-purchase-boc"},
];
const previewExpenseNow = Date.now();
const previewExpenseDayStart = new Date(previewDay()+"T00:00:00+05:30").getTime();
sampleExpenses.forEach((expense,index)=>{
 const category=previewCashCategories.find(c=>c.name===expense.name);
 if(!category)return;
 const isDrawer=expense.account===previewCashRegister.accountId;
 const createdAt=new Date(isDrawer?previewExpenseNow:Math.max(previewExpenseDayStart,previewExpenseNow-(sampleExpenses.length-index)*16*60_000)).toISOString();
 const id="preview-expense-"+String(index+1);
 previewCashEntries.push({id,sessionId:isDrawer?previewCashSessions[0].id:null,accountId:expense.account,createdAt,amountDelta:(-expense.amount).toFixed(2),document:{id:id+"-doc",number:String(index+1),documentType:"EXPENSE",expense_documentId_list:[{description:expense.description,categoryId:category.id,category:{name:category.name}}],ownerDrawing_documentId_list:[]}});
 previewCashBalances[expense.account]-=expense.amount*100;
});
// Preview actual payment legs instead of credit or voucher sale totals.
const previewPostMovement=(id:string,documentType:string,number:string,accountId:string,amount:number,createdAt:string,documentId=id,reason="")=>{
 const sessionId=accountId===previewCashRegister.accountId?previewCashSessions[0].id:null;
 const stamp=new Date(Math.min(previewExpenseNow,Math.max(sessionId?Date.parse(previewCashOpenedAt):previewExpenseDayStart,Date.parse(createdAt)))).toISOString();
 previewCashEntries.push({id,sessionId,accountId,createdAt:stamp,amountDelta:amount.toFixed(2),document:{id:documentId,number,documentType,expense_documentId_list:[],ownerDrawing_documentId_list:documentType==="OWNER_DRAWING"?[{reason}]:[]}});
 previewCashBalances[accountId]+=Math.round(amount*100);
};
for(const sale of sampleSales()){
 const lines=sale.salePayment_saleId_list.flatMap(payment=>payment.payment.paymentLine_paymentId_list);
 const reversal=sale.salesReturn_saleId_list[0];
 lines.forEach((line,index)=>{
   if(!["CASH","CARD","MOBILE","BANK_TRANSFER","CHEQUE"].includes(line.method))return;
   const amount=Number(line.amount);
   if(!(amount>0))return;
   const accountId=line.method==="CASH"?previewCashRegister.accountId:"preview-purchase-boc";
   previewPostMovement(sale.id+"-pay-"+index,"SALE",sale.document.number,accountId,amount,sale.document.createdAt);
   if(reversal){
     const type=reversal.document.documentType==="SALE_CANCEL"?"SALE_CANCEL":"SALES_RETURN";
     previewPostMovement(reversal.id+"-pay-"+index,type,sale.document.number,accountId,-amount,sale.document.createdAt);
   }
 });
}
const sampleMovementTime=(minutes:number)=>new Date(Math.max(previewExpenseDayStart,previewExpenseNow-minutes*60_000)).toISOString();
previewPostMovement("preview-payment-customer","PAYMENT","1","preview-purchase-boc",2000,sampleMovementTime(12));
previewPostMovement("preview-payment-supplier","PAYMENT","2","preview-purchase-boc",-3000,sampleMovementTime(25));
previewPostMovement("preview-owner-withdrawal","OWNER_DRAWING","1","preview-reserve",-2000,sampleMovementTime(40),"preview-owner-withdrawal","Owner withdrawals");
const previewTransferTime=sampleMovementTime(4);
previewPostMovement("preview-transfer-out","FUND_TRANSFER","1",previewCashRegister.accountId,-5000,previewTransferTime,"preview-transfer-document");
previewPostMovement("preview-transfer-in","FUND_TRANSFER","1","preview-reserve",5000,previewTransferTime,"preview-transfer-document");
const previewCashOwners=[{id:"preview-owner",name:"Business Owner",familyMember_ownerId_list:[{id:"preview-family",name:"Business Family"}]}];
const previewCashAccounts=[{id:"preview-reserve",name:"Business Cash",active:true,accountType:"CASH",bankAccount_accountId_list:[]},...purchaseAccounts.filter(a=>a.type==="bank").map((a,i)=>({id:a.id,name:a.name,active:true,accountType:"BANK",bankAccount_accountId_list:[{id:"preview-bank-"+i,bankName:i?"People's Bank":"BOC",holder:"Preview business",lastFour:i?"6789":"4521",bankBranch:"",accountType:"Current"}]}))];
function previewCashDashboard(){return {accounts:previewCashAccounts,balances:Object.entries(previewCashBalances).map(([accountId,n])=>({accountId,_sum:{amountDelta:(n/100).toFixed(2)}})),registers:[previewCashRegister],sessions:previewCashSessions,entries:previewCashEntries,categories:previewCashCategories,owners:previewCashOwners};}
// Synthetic account numbers for UI preview; not real receiving accounts.
// New numbers remain in session memory only, separate from the cash dashboard.
const previewBankNumbers=new Map<string,string>([["preview-bank-0","000000004521"],["preview-bank-1","000000006789"]]);
export function previewBankWrite(path:string,body:unknown,method?:string):{result:unknown}|{error:string}|undefined{
 const edit=path.match(/^\/bank-accounts\/([^/]+)$/);
 const create=path==="/bank-accounts"&&(!method||method==="POST");
 if(!create&&!(edit&&method==="PATCH"))return undefined;
 const input=(body??{}) as Record<string,unknown>;
 const field=(name:string)=>typeof input[name]==="string"?(input[name] as string).trim():"";
 const name=field("name"),bankName=field("bankName"),holder=field("holder"),bankBranch=field("bankBranch"),accountType=field("accountType");
 if(!name||!bankName||!holder||typeof input.active!=="boolean")return {error:"Complete account details"};
 if(create){
   const number=field("accountNumber");
   if(!/^\d{4,40}$/.test(number))return {error:"Complete account details"};
   const accountId="preview-bank-account-"+crypto.randomUUID(),bankId="preview-bank-"+crypto.randomUUID();
   const bank={id:bankId,bankName,holder,lastFour:number.slice(-4),bankBranch,accountType};
   previewCashAccounts.push({id:accountId,name,active:input.active,accountType:"BANK",bankAccount_accountId_list:[bank]});
   previewBankNumbers.set(bankId,number);
   previewCashBalances[accountId]=0;
   return {result:bank};
 }
 const account=previewCashAccounts.find(row=>row.bankAccount_accountId_list.some(bank=>bank.id===edit?.[1]));
 const bank=account?.bankAccount_accountId_list.find(bank=>bank.id===edit?.[1]);
 if(!account||!bank)return {error:"Bank account not found"};
 Object.assign(account,{name,active:input.active});
 Object.assign(bank,{bankName,holder,bankBranch,accountType});
 return {result:{...bank}};
}

const previewCashKeys=new Map<string,unknown>();
export function previewCashWrite(path:string,body:unknown,key?:string):{result:unknown}|{error:string}|undefined{
 const sessionRoute=path.match(/^\/cash-registers\/sessions\/([^/]+)\/(count|close)$/);
 if(path!=="/cash-registers/sessions"&&!sessionRoute&&!["/expenses","/owner-drawings/cash","/fund-transfers"].includes(path))return undefined;
 if(key&&previewCashKeys.has(key))return {result:previewCashKeys.get(key)};
 const x=(body??{}) as Record<string,string|undefined>;
 const fail=(error:string)=>({error});
 const ok=(result:unknown)=>{if(key)previewCashKeys.set(key,result);return {result};};
 const active=previewCashSessions.find(s=>!s.closedAt),now=new Date().toISOString();
 const parse=(s:string|undefined)=>s&&/^\d+(\.\d{1,2})?$/.test(s)?Math.round(Number(s)*100):NaN;
 const id=()=>crypto.randomUUID();
 const registerAccount=previewCashRegister.accountId;
 const expected=()=>active?Math.round(Number(active.openingAmount)*100)+previewCashEntries.filter(e=>e.sessionId===active.id&&e.accountId===registerAccount).reduce((n,e)=>n+Math.round(Number(e.amountDelta)*100),0):0;
 if(path==="/cash-registers/sessions"){
   const n=parse(x.openingAmount);if(active||x.registerId!==previewCashRegister.id||!Number.isSafeInteger(n))return fail("Invalid opening session.");
   const previous=previewCashSessions.at(-1);const retained=previous?.cashCount_sessionId_list.find(c=>c.countType==="CLOSE");const retainedCents=retained?Math.round(Number(retained.counted)*100):0;
   if(n!==retainedCents)return fail("Preview reopening uses the retained cash amount.");
   const row:PreviewCashSession={id:id(),registerId:previewCashRegister.id,openedAt:now,closedAt:null,openingAmount:(n/100).toFixed(2),cashCount_sessionId_list:[]};previewCashSessions.push(row);previewCashBalances[registerAccount]=n;return ok(row);
 }
 if(sessionRoute){
   const n=parse(x.counted);if(!active||sessionRoute[1]!==active.id||!Number.isSafeInteger(n))return fail("Invalid cash count.");
   const exp=expected();if(sessionRoute[2]==="close"&&n!==exp&&!x.reason?.trim())return fail("Enter a reason");
   const count={id:id(),createdAt:now,counted:(n/100).toFixed(2),expected:(exp/100).toFixed(2),countType:sessionRoute[2]==="close"?"CLOSE":"COUNT"};active.cashCount_sessionId_list.push(count);
   if(sessionRoute[2]==="close"){active.closedAt=now;previewCashBalances[registerAccount]=n;}return ok(count);
 }
 const n=parse(x.amount),source=x.sourceId??x.accountId??"",target=x.destinationId??"";
 if(!Number.isSafeInteger(n)||n<=0||!Object.hasOwn(previewCashBalances,source)||n>previewCashBalances[source])return fail("Invalid amount or insufficient funds.");
 if((source===registerAccount||target===registerAccount)&&(!active||x.cashSessionId!==active.id))return fail("Open the register first.");
 if(path==="/fund-transfers"&&(!Object.hasOwn(previewCashBalances,target)||target===source))return fail("Select different accounts");
 if(path==="/expenses"&&!previewCashCategories.some(c=>c.id===x.categoryId))return fail("Select an expense category.");
 if(path==="/owner-drawings/cash"&&(!x.reason?.trim()||x.ownerId!=="preview-owner"))return fail("Select an owner and enter a reason.");
 const doc={id:id(),number:String(previewCashEntries.length+1),documentType:path==="/expenses"?"EXPENSE":path==="/owner-drawings/cash"?"OWNER_DRAWING":"FUND_TRANSFER",expense_documentId_list:path==="/expenses"?[{description:x.description??"Expense",categoryId:x.categoryId,category:{name:previewCashCategories.find(c=>c.id===x.categoryId)!.name}}]:[],ownerDrawing_documentId_list:path==="/owner-drawings/cash"?[{reason:x.reason??""}]:[]};
 const post=(accountId:string,delta:number)=>{previewCashBalances[accountId]+=delta;previewCashEntries.push({id:id(),sessionId:accountId===registerAccount?active?.id??null:null,accountId,createdAt:now,amountDelta:(delta/100).toFixed(2),document:doc});};
 post(source,-n);if(path==="/fund-transfers")post(target,n);return ok(doc);
}

function previewDayEnd(date:string|null){
 const day=(s:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(s));
 const today=day(new Date().toISOString()),selected=date??today;
 const entries=previewCashEntries.filter(e=>day(e.createdAt)===selected);
 const sum=(type:string)=>entries.filter(e=>e.document.documentType===type&&Number(e.amountDelta)<0).reduce((n,e)=>n-Math.round(Number(e.amountDelta)*100),0);
 const cash=(n:number)=>(n/100).toFixed(2);
 const counters=previewCashSessions.filter(s=>day(s.openedAt)<=selected&&(!s.closedAt||day(s.closedAt)>=selected)).map(s=>{
 const movements=previewCashEntries.filter(e=>e.sessionId===s.id&&day(e.createdAt)<=selected);
 const close=s.cashCount_sessionId_list.find(c=>c.countType==="CLOSE"&&day(c.createdAt)<=selected);
 const expected=Math.round(Number(s.openingAmount)*100)+movements.reduce((n,e)=>n+Math.round(Number(e.amountDelta)*100),0);
 return {id:s.id,registerId:previewCashRegister.id,terminalId:terminal.id,name:previewCashRegister.name,terminal:previewCashRegister.name,openedAt:s.openedAt,stillOpen:!close,opening:s.openingAmount,expected:close?.expected??cash(expected),counted:close?.counted??null,variance:close?cash(Math.round((Number(close.counted)-Number(close.expected))*100)):null,movements:movements.filter(e=>day(e.createdAt)===selected).map(e=>({id:e.id,time:e.createdAt,type:e.document.documentType,reference:e.document.number,amount:e.amountDelta}))};
 });
 const emptyFinancial={completedBills:0,netSales:"0",creditSales:"0",creditCollections:"0",collected:[],expenses:"0",supplierPayments:"0",withdrawals:"0",refunds:"0",transfers:"0",activityCount:0};
 const financial={...emptyFinancial,expenses:cash(sum("EXPENSE")),supplierPayments:cash(sum("PAYMENT")),withdrawals:cash(sum("OWNER_DRAWING")),refunds:cash(sum("SALES_RETURN")+sum("SALE_CANCEL")),transfers:cash(sum("FUND_TRANSFER")),activityCount:entries.length};
 // Additional idle terminals are illustrative in the isolated UI preview only;
 // they have no simulated transactions or register sessions.
 const terminals=[{...terminal,financial},...["POS-02","POS-03"].map(code=>({id:"preview-day-end-"+code,code,name:code,active:true,financial:emptyFinancial}))];
 return {today,finalizedAt:null,canFinalize:false,report:{date:selected,timezone:"Asia/Colombo",currency:"LKR",businessName:"Priyasaman Super Mart",branchName:"Preview",counters,terminals,...financial}};
}

function previewSalesComparison(q:URLSearchParams){
 const mode=q.get("mode")??"monthly",from=q.get("from")??previewDay(),to=q.get("to")??previewDay();
 const temporal=mode==="monthly"||mode==="yearly",terminalMatches=!q.get("terminal")||q.get("terminal")==="all"||q.get("terminal")===terminal.id;
 const rows=sampleSales().filter(x=>x.document.businessDate>=from&&x.document.businessDate<=to&&!x.salesReturn_saleId_list.length&&(!temporal||terminalMatches));
 const total=rows.reduce((n,x)=>n+Number(x.total),0);
 const points:{label:string;value:string}[]=[];
 if(temporal){
   const start=new Date(from.slice(0,mode==="monthly"?7:4)+(mode==="monthly"?"-01":"-01-01")+"T00:00:00Z");
   const end=Date.parse(to+"T00:00:00Z"),prefix=mode==="monthly"?7:4;
   for(let i=0;i<121&&start.getTime()<=end;i++){
     const label=start.toISOString().slice(0,prefix);
     points.push({label,value:rows.filter(x=>x.document.businessDate.startsWith(label)).reduce((n,x)=>n+Number(x.total),0).toFixed(2)});
     if(mode==="monthly")start.setUTCMonth(start.getUTCMonth()+1);else start.setUTCFullYear(start.getUTCFullYear()+1);
   }
 }else if(mode==="business"){points.push({label:"Priyasaman Traders",value:total.toFixed(2)});}
 else if(mode==="branch"){points.push({label:branch.name,value:total.toFixed(2)});}
 else {points.push({label:terminal.code,value:total.toFixed(2)},{label:"POS-02",value:"0.00"},{label:"POS-03",value:"0.00"});}
 return {mode,currency:"LKR",range:{from,to},points,excludedBusinesses:0};
}
function previewReportResponse(route:string,q:URLSearchParams){
 const today=previewDay(),period=q.get("period")??"custom";
 const from=period==="all"?null:period==="today"?today:period==="month"?today.slice(0,7)+"-01":period==="week"?purchaseDay(-((new Date(today+"T12:00:00+05:30").getDay()+6)%7)):period==="last"?(()=>{const d=new Date(today+"T12:00:00Z");d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,10)})():q.get("from");
 const to=period==="last"?purchaseDay(-Number(today.slice(-2))):q.get("to")??today;
 const inRange=(day:string)=>(!from||day>=from)&&day<=to;
 const timeFrom=q.get("timeFrom"),timeTo=q.get("timeTo");
 const inTime=(stamp:string)=>{const time=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(stamp));return (!timeFrom||time>=timeFrom)&&(!timeTo||time<=timeTo)};
 const terminalMatches=route!=="/reports/sales-overview"||!q.get("terminal")||q.get("terminal")==="all"||q.get("terminal")===terminal.id;
 const allSales=sampleSales().filter(row=>terminalMatches&&inRange(row.document.businessDate)&&inTime(row.document.createdAt));
 const sales=allSales.filter(row=>!row.salesReturn_saleId_list.length);
 const netSales=sales.reduce((n,row)=>n+Number(row.total),0),money=(v:number)=>v.toFixed(2);
 const saleDays=[...new Set(sales.map(x=>x.document.businessDate))].map(date=>({date,sales:money(sales.filter(x=>x.document.businessDate===date).reduce((n,x)=>n+Number(x.total),0)),transactions:sales.filter(x=>x.document.businessDate===date).length}));
 const hourKey=(stamp:string)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",hourCycle:"h23"}).format(new Date(stamp));
 const hourlyTrend=from===to?[...new Set(sales.map(x=>hourKey(x.document.createdAt)))].map(hour=>{const bucket=sales.filter(x=>hourKey(x.document.createdAt)===hour);return {hour:to+"T"+hour+":00:00",sales:money(bucket.reduce((n,x)=>n+Number(x.total),0)),transactions:bucket.length,profit:""};}):[];
 if(route==="/reports/summary")return {...summary,hourlyTrend,netSales:money(netSales),transactionCount:sales.length,averageSaleValue:money(sales.length?netSales/sales.length:0),salesRevenue:money(netSales),grossProfit:"",salesTrend:saleDays,categorySales:sales.length?[{name:"Groceries",sales:money(netSales)}]:[],revenue:"",expenses:"",costOfGoodsSold:"",netProfit:"",balanceSheet:{assets:"",liabilities:"",equity:"",earnings:""},trialBalance:[]};
 if(route==="/reports/sales-overview"){
   const refunds=allSales.flatMap(x=>x.salesReturn_saleId_list).reduce((n,x)=>n+Number(x.total),0);
   const payments=new Map<string,number>();
   for(const sale of allSales)for(const payment of sale.salePayment_saleId_list)for(const line of payment.payment.paymentLine_paymentId_list)payments.set(line.method,(payments.get(line.method)??0)+Number(line.amount));
   const grouped=new Map<string,{product:string;unit:string;quantity:number;total:number}>();
   for(const sale of sales)for(const item of sale.saleItem_saleId_list){const key=item.nameSnapshot;const row=grouped.get(key)??{product:key,unit:item.productUnit.unit.name,quantity:0,total:0};row.quantity+=Number(item.quantity);row.total+=Number(item.total);grouped.set(key,row);}
   const productRows=[...grouped.values()].sort((a,b)=>b.total-a.total).map(row=>({...row,total:money(row.total),profit:null}));
   const soldVariants=new Set(allSales.flatMap(s=>s.saleItem_saleId_list.map(i=>i.variantId)));
   const nonMoving=previewProductRows().filter(p=>p.active!==false&&p.stock>0&&!soldVariants.has(p.variantId??"")).map(p=>({product:[p.name,p.variantName].filter(Boolean).join(" "),unit:p.unit,quantity:p.stock,total:"0"}));
   const memberSales=sales.filter(x=>x.customer&&getMember(x.customer.id));
   const priorRange=from?(()=>{const start=Date.parse(from),end=Date.parse(to),span=end-start+86400000;return {from:new Date(start-span).toISOString().slice(0,10),to:new Date(end-span).toISOString().slice(0,10)};})():null;
   const priorSales=priorRange?money(sampleSales().filter(s=>terminalMatches&&s.document.businessDate>=priorRange.from&&s.document.businessDate<=priorRange.to&&inTime(s.document.createdAt)&&!s.salesReturn_saleId_list.length).reduce((n,s)=>n+Number(s.total),0)):null;
   return {businessName:"Priyasaman Traders",branchName:branch.name,currency:"LKR",timezone:"Asia/Colombo",today,range:{from,to},priorRange,priorSales,
     tables:{products:productRows,nonMoving,creditRows:sales.filter(x=>Number(x.outstanding)>0).map(x=>({reference:x.document.number,customer:x.customer?.name??"Walk-in Customer",date:x.document.businessDate,due:null,total:x.total,creditIssued:x.outstanding,collected:"0",creditAdjustment:"0",outstanding:x.outstanding}))},summary:{...summary,netSales:money(netSales),grossSales:money(netSales+refunds),discount:"0",refunds:money(refunds),transactionCount:sales.length,saleLineCount:sales.reduce((n,x)=>n+x.saleItem_saleId_list.length,0),loyaltyActivity:{members:new Set(memberSales.map(x=>x.customer?.id)).size,bills:memberSales.length,sales:money(memberSales.reduce((n,x)=>n+Number(x.total),0))},averageSaleValue:money(sales.length?netSales/sales.length:0),salesRevenue:money(netSales),grossProfit:"",netProfit:"",otherExpenses:"",costOfGoodsSold:"",outstanding:money(sales.reduce((n,x)=>n+Number(x.outstanding),0)),payments:[...payments].map(([method,amount])=>({method,amount:money(amount)})),salesTrend:saleDays,categorySales:sales.length?[{name:"Groceries",sales:money(netSales)}]:[]}};
 }
 if(route==="/reports/purchase-overview"){
   const allOrders=previewPurchaseOrders();
   const scopedOrders=allOrders.filter(o=>inRange(o.document.businessDate)&&inTime(o.document.createdAt));
   const accepted=(r:PurchaseReceiptItem)=>Number(r.quantity)-Number(r.rejectedQuantity);
   const orderRows=scopedOrders.map(o=>{
     const lines=o.purchaseOrderItem_orderId_list;
     const qty=(l:typeof lines[number])=>l.receiptItem_orderItemId_list.reduce((n,r)=>n+accepted(r),0);
     return {date:o.document.businessDate,reference:"PO-"+o.document.number.padStart(6,"0"),supplierId:o.supplierId,supplier:o.supplier.name,warehouse:warehouse.name,branch:branch.name,expected:o.expectedDate,total:null,receivedValue:money(lines.reduce((n,l)=>n+l.receiptItem_orderItemId_list.reduce((sum,r)=>sum+accepted(r)*Number(r.unitCost),0),0)),status:lines.length&&lines.every(l=>qty(l)>=Number(l.quantity))?"Completed":lines.some(l=>qty(l)>0)?"Partially Received":"Pending"};
   });
   const receiptRows=new Map<string,{date:string;reference:string;supplierId:string;supplier:string;warehouse:string;branch:string;value:number}>();
   for(const o of allOrders)for(const l of o.purchaseOrderItem_orderId_list)for(const r of l.receiptItem_orderItemId_list){
     const doc=previewReceiptDocuments.get(r.id);if(!doc||!inRange(doc.date)||!inTime(doc.createdAt))continue;
     const row=receiptRows.get(doc.reference)??{date:doc.date,reference:doc.reference,supplierId:o.supplierId,supplier:o.supplier.name,warehouse:warehouse.name,branch:branch.name,value:0};
     row.value+=accepted(r)*Number(r.unitCost);receiptRows.set(doc.reference,row);
   }
   const invoices=[...new Map(allOrders.flatMap(o=>o.purchaseOrderItem_orderId_list.flatMap(l=>l.receiptItem_orderItemId_list.flatMap(r=>r.receiptMatch_receiptItemId_list.map(m=>[m.invoiceItem.invoice.id,{invoice:m.invoiceItem.invoice,order:o}] as const))))).values()].flatMap(({invoice,order})=>{
     const date=previewInvoiceDates.get(invoice.id);return date&&inRange(date)&&inTime(previewInvoiceTimes.get(invoice.id)??date+"T00:00:00+05:30")?[{date,reference:invoice.invoiceNumber,supplierId:order.supplierId,supplier:order.supplier.name,branch:branch.name,due:invoice.dueDate,tax:invoice.tax,total:invoice.total}]:[];
   });
   return {businessName:"Priyasaman Traders",branchName:branch.name,multipleBranches:false,currency:"LKR",timezone:"Asia/Colombo",today,range:{from,to},priorRange:null,tables:{orders:orderRows,receipts:[...receiptRows.values()].map(row=>({...row,value:money(row.value)})),invoices,returns:previewReturnDocuments.filter(r=>inRange(r.date)&&inTime(r.createdAt)).map(({date,reference,supplierId,supplier,total})=>({date,reference,supplierId,supplier,total,branch:branch.name}))}};
 }
 const orders=previewPurchaseOrders().filter(o=>inRange(o.document.businessDate)&&inTime(o.document.createdAt));
 const invoices=[...new Map(orders.flatMap(o=>o.purchaseOrderItem_orderId_list.flatMap(l=>l.receiptItem_orderItemId_list.flatMap(r=>r.receiptMatch_receiptItemId_list.map(m=>[m.invoiceItem.invoice.id,{invoice:m.invoiceItem.invoice,order:o}] as const))))).values()];
 const stock=previewProductRows().map(x=>({product:[x.name,x.variantName].filter(Boolean).join(" "),sku:x.id,warehouseId:warehouse.id,warehouse:warehouse.name,unit:x.unit,quantity:x.stock,reserved:0,available:x.stock,reorder:x.reorder,cost:x.buy||null,value:x.buy?x.buy*x.stock:null}));
 const customers=previewCustomers.map(c=>{const own=sales.filter(x=>x.customer?.id===c.id);return {contact:c.name,count:own.length,total:money(own.reduce((n,x)=>n+Number(x.total),0))}});
 const suppliers=sampleSuppliers();
 const audit=previewCashEntries.filter(e=>inRange(e.createdAt.slice(0,10))&&inTime(e.createdAt)).map(e=>({date:e.createdAt,actor:previewSession.fullName,terminal:terminal.code,action:e.document.documentType,reference:e.document.number,details:e.document.expense_documentId_list[0]?.description??e.document.ownerDrawing_documentId_list[0]?.reason??e.document.documentType}));
 return {businessName:"Priyasaman Traders",branchName:branch.name,currency:"LKR",timezone:"Asia/Colombo",today,range:{from,to},priorRange:null,tables:{products:sales.length?[{product:"Sugar",unit:"kg",quantity:sales.reduce((n,x)=>n+Number(x.saleItem_saleId_list[0].quantity),0),total:money(netSales)}]:[],stock,movements:[],orders:orders.map(o=>({date:o.document.businessDate,reference:o.document.number,supplier:o.supplier.name,warehouse:warehouse.name,expected:o.expectedDate})),receipts:[],invoices:invoices.map(({invoice,order})=>({date:order.document.businessDate,reference:invoice.invoiceNumber,supplier:order.supplier.name,due:invoice.dueDate,tax:invoice.tax,total:invoice.total})),returns:[],activity:q.get("section")==="suppliers"?suppliers.map(x=>({contact:x.name,count:invoices.filter(v=>v.order.supplierId===x.id).length,total:money(invoices.filter(v=>v.order.supplierId===x.id).reduce((n,v)=>n+Number(v.invoice.total),0))})):customers,ledger:[],audit,profitLoss:[],cash:[],receivables:[],payables:[]}};
}


