import 'dotenv/config';
import pg from 'pg';
import assert from 'node:assert/strict';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});
await db.connect();
try {
 const {rows}=await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema IN ('core','auth','catalog','inventory','supplier','purchase','customer','sales','promotion','returns','finance','expense','ownership','accounting','config','system') AND table_type='BASE TABLE'");
 assert.equal(rows[0].n,95);
 const seed=await db.query('SELECT count(*)::int AS n FROM "core"."businesss" WHERE code=$1',[process.env.SEED_BUSINESS_CODE]);
 assert.equal(seed.rows[0].n,1);
 const triggers=await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('append_only','allocation_cap','return_cap','guard_journal','guard_journal_line')");
 assert.equal(triggers.rows[0].n,10);
 console.log('Database structure and seed smoke checks passed');
} finally {await db.end();}
