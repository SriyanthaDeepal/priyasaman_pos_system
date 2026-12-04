import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const { DATABASE_URL, SEED_BUSINESS_CODE, POS_PROVISION_USERNAME, POS_PROVISION_FULL_NAME, POS_PROVISION_PASSWORD, POS_PROVISION_COUNTERS } = process.env;
if (!DATABASE_URL || !SEED_BUSINESS_CODE || !POS_PROVISION_USERNAME || !POS_PROVISION_FULL_NAME) throw new Error('Explicit database, business, username and full name required');
const username=POS_PROVISION_USERNAME.trim().toLowerCase();
const fullName=POS_PROVISION_FULL_NAME.trim();
const counters=Number(POS_PROVISION_COUNTERS);
if (!/^[a-z0-9_.-]{3,64}$/.test(username) || !fullName || !Number.isInteger(counters) || counters<1 || counters>20) throw new Error('Invalid administrator or counter configuration');
if (!POS_PROVISION_PASSWORD || POS_PROVISION_PASSWORD.length<14 || Buffer.byteLength(POS_PROVISION_PASSWORD)>72) throw new Error('Provide a password of at least 14 characters and at most 72 UTF-8 bytes through the process environment');
const hash=await bcrypt.hash(POS_PROVISION_PASSWORD,12);
delete process.env.POS_PROVISION_PASSWORD;
const client=new pg.Client({connectionString:DATABASE_URL});
await client.connect();
try {
 const db=(await client.query('SELECT current_database() AS name')).rows[0].name;
 if (!['priyasaman_dev','priyasaman_test'].includes(db)) throw new Error('Provisioning restricted to explicit development or QA database');
 if (db==='priyasaman_test' && SEED_BUSINESS_CODE!=='QA_TEST') throw new Error('QA business required');
 if (process.stdin.isTTY) {
   const rl=createInterface({input:process.stdin,output:process.stdout});
   try { if(await rl.question('Provision '+SEED_BUSINESS_CODE+' in '+db+'? Type YES: ')!=='YES') throw new Error('Cancelled'); }
   finally {rl.close();}
 } else if(process.env.POS_PROVISION_CONFIRM!==db) throw new Error('Explicit noninteractive database confirmation required');
 await client.query('BEGIN');
 await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[SEED_BUSINESS_CODE]);
 const one=async(sql,args)=>{const r=await client.query(sql,args);if(r.rowCount!==1)throw new Error('Expected exactly one configuration record');return r.rows[0];};
 const b=await one('SELECT id,currency FROM core.businesss WHERE code=$1',[SEED_BUSINESS_CODE]);
 const br=await one("SELECT id FROM core.branchs WHERE business_id=$1 AND code='MAIN'",[b.id]);
 const role=await one("SELECT id FROM auth.roles WHERE business_id=$1 AND code='ADMIN'",[b.id]);
 const ledger=await one("SELECT id FROM accounting.ledger_accounts WHERE business_id=$1 AND code='1110'",[b.id]);
 const existing=await client.query('SELECT id,password_hash,active FROM auth.users WHERE username=$1',[username]);
 let user;
 if(existing.rowCount){
   user=existing.rows[0];
   if(!user.active || !await bcrypt.compare(POS_PROVISION_PASSWORD,user.password_hash)) throw new Error('Existing administrator credentials do not match');
   await one('SELECT id FROM auth.memberships WHERE business_id=$1 AND user_id=$2 AND active',[b.id,user.id]);
 } else {
   if((await client.query('SELECT 1 FROM auth.role_assignments WHERE business_id=$1 AND role_id=$2',[b.id,role.id])).rowCount) throw new Error('Administrator already provisioned; use employee management');
   user={id:randomUUID()};
   await client.query('INSERT INTO auth.users(id,username,password_hash,full_name) VALUES($1,$2,$3,$4)',[user.id,username,hash,fullName]);
   const membership=randomUUID();
   await client.query('INSERT INTO auth.memberships(id,business_id,user_id) VALUES($1,$2,$3)',[membership,b.id,user.id]);
   await client.query('INSERT INTO auth.role_assignments(id,business_id,membership_id,role_id) VALUES($1,$2,$3,$4)',[randomUUID(),b.id,membership,role.id]);
 }
 await one('SELECT a.id FROM auth.role_assignments a JOIN auth.memberships m ON m.id=a.membership_id WHERE a.business_id=$1 AND m.user_id=$2 AND a.role_id=$3 AND a.branch_id IS NULL',[b.id,user.id,role.id]);
 for(let i=1;i<=counters;i++){
   const code='POS-'+String(i).padStart(2,'0');
   await client.query('INSERT INTO core.terminals(id,business_id,branch_id,code,name) VALUES($1,$2,$3,$4,$5) ON CONFLICT(branch_id,code) DO NOTHING',[randomUUID(),b.id,br.id,code,code]);
   const terminal=await one('SELECT id FROM core.terminals WHERE business_id=$1 AND branch_id=$2 AND code=$3 AND active',[b.id,br.id,code]);
   const registers=await client.query('SELECT r.id FROM finance.cash_registers r JOIN finance.financial_accounts a ON a.id=r.account_id WHERE r.terminal_id=$1 AND r.active AND a.active AND a.branch_id=$2 AND a.ledger_account_id=$3 AND a.currency=$4 AND a.account_type=$5',[terminal.id,br.id,ledger.id,b.currency,'CASH']);
   const total=await client.query('SELECT id FROM finance.cash_registers WHERE terminal_id=$1',[terminal.id]);
   if(total.rowCount){if(total.rowCount!==1 || registers.rowCount!==1)throw new Error('Existing counter configuration requires manual review');continue;}
   const account=randomUUID();
   await client.query('INSERT INTO finance.financial_accounts(id,business_id,branch_id,ledger_account_id,name,account_type,currency) VALUES($1,$2,$3,$4,$5,$6,$7)',[account,b.id,br.id,ledger.id,code+' cash','CASH',b.currency]);
   await client.query('INSERT INTO finance.cash_registers(id,business_id,branch_id,terminal_id,account_id,name) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),b.id,br.id,terminal.id,account,code]);
 }
 await client.query('COMMIT');
 console.log('Administrator and requested counters verified; no opening balances or sessions created.');
} catch(error){await client.query('ROLLBACK');throw error;} finally{await client.end();}
