import { it, expect } from 'vitest';
import { randomUUID as uuid } from 'node:crypto';
import { connectTestDatabase } from './database-test.helper.js';
import { fixture } from './integrity-fixtures.js';
import type { Client } from 'pg';

async function scenario(work: (a: Client, b: Client, f: Awaited<ReturnType<typeof fixture>>) => Promise<void>) {
  const a = await connectTestDatabase();
  const records: [string,string][] = [];
  let b: Client | undefined;
  try {
    b = await connectTestDatabase();
    const f = await fixture(a, (table,id) => records.push([table,id]));
    await work(a,b,f);
  } finally {
    try {
      if (b) await b.query('ROLLBACK');
      await a.query('ROLLBACK');
      await a.query('BEGIN');
      for (const [table,id] of records.reverse()) await a.query('DELETE FROM '+table+' WHERE id=$1',[id]);
      await a.query('COMMIT');
    } finally {
      try { await b?.end(); } finally { await a.end(); }
    }
  }
}

async function race(a: Client,b: Client,first: () => Promise<unknown>,second: () => Promise<unknown>) {
  await a.query('BEGIN');
  await b.query('BEGIN');
  const other = (await b.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  await first();
  const pending = second().then(value=>({value,error:undefined}),error=>({value:undefined,error}));
  try {
    const pid = (await a.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    // Observe the second session waiting for the first transaction.
    let blocked = false;
    for (let i=0;i<100;i++) {
      const r = await a.query('SELECT $1::int = ANY(pg_blocking_pids($2::int)) AS blocked',[pid,other]);
      if (r.rows[0].blocked) { blocked=true; break; }
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    expect(blocked).toBe(true);
    await a.query('COMMIT');
    return await pending;
  } finally {
    await a.query('ROLLBACK');
    await pending;
    await b.query('ROLLBACK');
  }
}

it('serializes competing stock deductions without overselling',()=>scenario(async(a,b,f)=>{
  const id=await f.insert('inventory.stock_balances',{business_id:f.b,warehouse_id:f.wh,variant_id:f.variant,quantity:5,reserved:0,average_cost:50});
  const deduct=(c:Client,q:number)=>c.query('UPDATE inventory.stock_balances SET quantity=quantity-$2 WHERE id=$1 AND quantity-reserved >= $2',[id,q]);
  const result=await race(a,b,()=>deduct(a,4),()=>deduct(b,3));
  expect(result.error).toBeUndefined();
  expect(result.value).toMatchObject({rowCount:0});
  expect(Number((await a.query('SELECT quantity FROM inventory.stock_balances WHERE id=$1',[id])).rows[0].quantity)).toBe(1);
}));

it('serializes competing customer allocations',()=>scenario(async(a,b,f)=>{
  const sale=await f.sale(), line=await f.payment(10000);
  const allocate=(c:Client)=>c.query('INSERT INTO customer.customer_allocations(id,business_id,sale_id,payment_line_id,amount) VALUES($1,$2,$3,$4,6000)',[uuid(),f.b,sale,line]);
  // Track the committed allocation for cleanup before its parents.
  const id=uuid();
  try {
    const result=await race(a,b,()=>a.query('INSERT INTO customer.customer_allocations(id,business_id,sale_id,payment_line_id,amount) VALUES($1,$2,$3,$4,6000)',[id,f.b,sale,line]),()=>allocate(b));
    expect(result.error).toMatchObject({code:'P0001',message:'Payment allocation exceeded'});
  } finally { await a.query('DELETE FROM customer.customer_allocations WHERE id=$1',[id]); }
}));

it('serializes competing sales returns',()=>scenario(async(a,b,f)=>{
  const sale=await f.sale();
  const item=await f.insert('sales.sale_items',{business_id:f.b,sale_id:sale,variant_id:f.variant,product_unit_id:f.pu,name_snapshot:'QA',quantity:100,conversion:1,unit_price:100,unit_cost:50,discount:0,tax:0,total:10000,total_cost:5000});
  const header=()=>f.doc('RETURN').then(document_id=>f.insert('returns.sales_returns',{business_id:f.b,document_id,sale_id:sale,warehouse_id:f.wh,reason:'QA',total:0}));
  const h1=await header(),h2=await header(),id=uuid();
  const ret=(c:Client,key:string,headerId:string)=>c.query("INSERT INTO returns.return_items(id,business_id,return_id,sale_item_id,quantity,refund,cost,disposition) VALUES($1,$2,$3,$4,60,0,0,'RESTOCK')",[key,f.b,headerId,item]);
  try {
    const result=await race(a,b,()=>ret(a,id,h1),()=>ret(b,uuid(),h2));
    expect(result.error).toMatchObject({code:'P0001',message:'Return quantity exceeded'});
  } finally { await a.query('DELETE FROM returns.return_items WHERE id=$1',[id]); }
}));

it('serializes competing supplier allocations',()=>scenario(async(a,b,f)=>{
  const target=await f.insert('purchase.supplier_invoices',{business_id:f.b,document_id:await f.doc('INVOICE'),supplier_id:f.supplier,invoice_number:uuid(),due_date:'2026-12-31',total:10000,tax:0});
  const line=await f.payment(10000,'OUT'), id=uuid();
  const allocate=(c:Client,key:string)=>c.query('INSERT INTO purchase.supplier_allocations(id,business_id,invoice_id,payment_line_id,amount) VALUES($1,$2,$3,$4,6000)',[key,f.b,target,line]);
  try {
    const result=await race(a,b,()=>allocate(a,id),()=>allocate(b,uuid()));
    expect(result.error).toMatchObject({code:'P0001',message:'Payment allocation exceeded'});
    expect(Number((await a.query('SELECT sum(amount) AS total FROM purchase.supplier_allocations WHERE payment_line_id=$1',[line])).rows[0].total)).toBe(6000);
  } finally { await a.query('DELETE FROM purchase.supplier_allocations WHERE id=$1',[id]); }
}));

it('serializes competing expense allocations',()=>scenario(async(a,b,f)=>{
  const target=await f.insert('expense.expenses',{business_id:f.b,document_id:await f.doc('EXPENSE'),category_id:await f.insert('expense.expense_categorys',{business_id:f.b,ledger_account_id:await f.ledger('6000'),name:uuid()}),description:'QA',total:10000,tax:0});
  const line=await f.payment(10000,'OUT'), id=uuid();
  const allocate=(c:Client,key:string)=>c.query('INSERT INTO expense.expense_allocations(id,business_id,expense_id,payment_line_id,amount) VALUES($1,$2,$3,$4,6000)',[key,f.b,target,line]);
  try {
    const result=await race(a,b,()=>allocate(a,id),()=>allocate(b,uuid()));
    expect(result.error).toMatchObject({code:'P0001',message:'Payment allocation exceeded'});
    expect(Number((await a.query('SELECT sum(amount) AS total FROM expense.expense_allocations WHERE payment_line_id=$1',[line])).rows[0].total)).toBe(6000);
  } finally { await a.query('DELETE FROM expense.expense_allocations WHERE id=$1',[id]); }
}));

it('serializes competing purchase returns',()=>scenario(async(a,b,f)=>{
  const receipt=await f.insert('purchase.goods_receipts',{business_id:f.b,document_id:await f.doc('RECEIPT'),supplier_id:f.supplier,warehouse_id:f.wh});
  const item=await f.insert('purchase.receipt_items',{business_id:f.b,receipt_id:receipt,variant_id:f.variant,quantity:100,rejected_quantity:0,unit_cost:50});
  const header=()=>f.doc('RETURN').then(document_id=>f.insert('purchase.purchase_returns',{business_id:f.b,document_id,supplier_id:f.supplier,warehouse_id:f.wh}));
  const h1=await header(),h2=await header(),id=uuid();
  const ret=(c:Client,key:string,headerId:string)=>c.query('INSERT INTO purchase.purchase_return_items(id,business_id,return_id,receipt_item_id,quantity,amount) VALUES($1,$2,$3,$4,60,0)',[key,f.b,headerId,item]);
  try {
    const result=await race(a,b,()=>ret(a,id,h1),()=>ret(b,uuid(),h2));
    expect(result.error).toMatchObject({code:'P0001',message:'Return quantity exceeded'});
    expect(Number((await a.query('SELECT sum(quantity) AS total FROM purchase.purchase_return_items WHERE receipt_item_id=$1',[item])).rows[0].total)).toBe(60);
  } finally { await a.query('DELETE FROM purchase.purchase_return_items WHERE id=$1',[id]); }
}));
