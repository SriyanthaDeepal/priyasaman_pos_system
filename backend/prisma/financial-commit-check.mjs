import pg from 'pg';
import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';
const url=process.env.FINANCIAL_TEST_DATABASE_URL;
if(!url || new URL(url).pathname!=='/priyasaman_financial_test') throw new Error('Dedicated financial test database required');
const connect=async()=>{
 const c=new pg.Client({connectionString:url,connectionTimeoutMillis:5000,statement_timeout:15000});
 await c.connect();
 try {
  assert.equal((await c.query('SELECT current_database() AS name')).rows[0].name,'priyasaman_financial_test');
  return c;
 } catch(e){await c.end();throw e;}
};
const c=await connect();
const entry=uuid(), document=uuid(), period=uuid(), debit=uuid(), credit=uuid(), account=uuid(), financial=uuid();
try {
 await c.query('BEGIN');
 const seed=await c.query("SELECT b.id AS b,br.id AS br FROM core.businesss b JOIN core.branchs br ON br.business_id=b.id WHERE b.code='QA_TEST' AND br.code='MAIN'");
 assert.equal(seed.rowCount,1);
 const {b,br}=seed.rows[0];
 assert.equal((await c.query('SELECT count(*)::int AS n FROM accounting.journal_entrys')).rows[0].n,0,'Use a fresh disposable database');
 const ledger=async code=>(await c.query('SELECT id FROM accounting.ledger_accounts WHERE business_id=$1 AND code=$2',[b,code])).rows[0].id;
 const cash=await ledger('1110'), revenue=await ledger('4100');
 await c.query("INSERT INTO core.business_documents(id,business_id,branch_id,document_type,number,business_date,status,idempotency_key) VALUES($1,$2,$3,'JOURNAL',$4,CURRENT_DATE,'DRAFT',$4)",[document,b,br,uuid()]);
 await c.query("INSERT INTO accounting.accounting_periods(id,business_id,start_date,end_date,status) VALUES($1,$2,CURRENT_DATE,CURRENT_DATE,'OPEN')",[period,b]);
 await c.query("INSERT INTO accounting.journal_entrys(id,business_id,document_id,period_id,entry_date,status,description) VALUES($1,$2,$3,$4,CURRENT_DATE,'DRAFT','QA durable commit')",[entry,b,document,period]);
 await c.query('INSERT INTO accounting.journal_lines(id,business_id,entry_id,account_id,debit,credit) VALUES($1,$2,$3,$4,5000,0),($5,$2,$3,$6,0,5000)',[debit,b,entry,cash,credit,revenue]);
 await c.query("INSERT INTO finance.financial_accounts(id,business_id,branch_id,ledger_account_id,name,account_type,currency) VALUES($1,$2,$3,$4,'QA cash','CASH','LKR')",[account,b,br,cash]);
 await c.query('INSERT INTO finance.financial_entrys(id,business_id,account_id,document_id,journal_line_id,amount_delta) VALUES($1,$2,$3,$4,$5,5000)',[financial,b,account,document,debit]);
 await c.query("UPDATE accounting.journal_entrys SET status='POSTED' WHERE id=$1",[entry]);
 await c.query('COMMIT');
} catch(e){await c.query('ROLLBACK');throw e;} finally {await c.end();}
const reader=await connect();
try {
 const j=await reader.query('SELECT j.status,sum(l.debit)::text AS debit,sum(l.credit)::text AS credit FROM accounting.journal_entrys j JOIN accounting.journal_lines l ON l.entry_id=j.id WHERE j.id=$1 GROUP BY j.status',[entry]);
 assert.equal(j.rows[0].status,'POSTED');assert.equal(Number(j.rows[0].debit),5000);assert.equal(Number(j.rows[0].credit),5000);
 assert.equal(Number((await reader.query('SELECT amount_delta FROM finance.financial_entrys WHERE id=$1',[financial])).rows[0].amount_delta),5000);
 console.log('Durable financial commit verified through a new connection');
} finally {await reader.end();}
