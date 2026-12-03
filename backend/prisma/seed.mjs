import 'dotenv/config';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
if (!process.env.DATABASE_URL || !process.env.SEED_BUSINESS_CODE) throw new Error('Set DATABASE_URL and SEED_BUSINESS_CODE explicitly');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
 await client.query('BEGIN');
 const code=process.env.SEED_BUSINESS_CODE;
 const name=process.env.SEED_BUSINESS_NAME || code;
 await client.query('INSERT INTO "core"."businesss" (id,code,legal_name,display_name,currency,timezone) VALUES ($1,$2,$3,$3,$4,$5) ON CONFLICT (code) DO NOTHING',[randomUUID(),code,name,'LKR','Asia/Colombo']);
 const {rows:[business]}=await client.query('SELECT id FROM "core"."businesss" WHERE code=$1',[code]);
 await client.query('INSERT INTO "core"."branchs" (id,business_id,code,name) VALUES ($1,$2,$3,$4) ON CONFLICT (business_id,code) DO NOTHING',[randomUUID(),business.id,'MAIN','Main branch']);
 for(const [code,name,type] of [['1110','Cash register','ASSET'],['1130','Bank','ASSET'],['1200','Receivables','ASSET'],['1300','Inventory','ASSET'],['2100','Payables','LIABILITY'],['2110','Goods received not invoiced','LIABILITY'],['3100','Capital','EQUITY'],['3200','Drawings','EQUITY'],['4100','Sales','REVENUE'],['5000','Cost of goods sold','EXPENSE'],['6000','Operating expenses','EXPENSE']]) await client.query('INSERT INTO "accounting"."ledger_accounts" (id,business_id,code,name,account_type) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (business_id,code) DO NOTHING',[randomUUID(),business.id,code,name,type]);
 await client.query('COMMIT');
} catch(e) { await client.query('ROLLBACK'); throw e; } finally { await client.end(); }
