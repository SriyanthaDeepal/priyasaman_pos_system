import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { connectTestDatabase, withTestTransaction, getTestBusiness, expectDatabaseError } from './database-test.helper.js';

const schemas = ['core','auth','catalog','inventory','supplier','purchase','customer','sales','promotion','returns','finance','expense','ownership','accounting','config','system'];

describe('Database integration foundation', () => {
  it('connects only to the test database', async () => {
    const client = await connectTestDatabase();
    try {
      const result = await client.query<{ database: string }>('SELECT current_database() AS database');
      expect(result.rows[0].database).toBe('priyasaman_test');
    } finally { await client.end(); }
  });
  it('contains all 16 application schemas', async () => {
    await withTestTransaction(async client => {
      const r = await client.query<{ total: number }>('SELECT count(*)::int AS total FROM information_schema.schemata WHERE schema_name=ANY($1::text[])', [schemas]);
      expect(r.rows[0].total).toBe(16);
    });
  });
  it('contains all 97 application tables', async () => {
    await withTestTransaction(async client => {
      const r = await client.query<{ total: number }>("SELECT count(*)::int AS total FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema=ANY($1::text[])", [schemas]);
      expect(r.rows[0].total).toBe(97);
    });
  });
  it('contains the seeded QA business', async () => {
    await withTestTransaction(async client => {
      const b = await getTestBusiness(client);
      expect(b.businessId).toBeTruthy();
      expect(b.branchId).toBeTruthy();
    });
  });
  it('contains all 25 required seeded ledger accounts', async () => {
    await withTestTransaction(async client => {
      const { businessId } = await getTestBusiness(client);
      const r = await client.query<{ code: string }>('SELECT code FROM accounting.ledger_accounts WHERE business_id=$1', [businessId]);
      const required = ['1110','1120','1130','1140','1150','1200','1300','1400','2100','2110','2120','2130','3100','3200','3300','4100','4110','4120','5000','5100','6000','6100','6200','7100','7110'];
      expect(r.rows.map(row => row.code)).toEqual(expect.arrayContaining(required));
    });
  });
  it('contains all 10 enabled integrity triggers', async () => {
    await withTestTransaction(async client => {
      const r = await client.query<{ total: number }>("SELECT count(*)::int AS total FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE NOT t.tgisinternal AND t.tgenabled='O' AND n.nspname=ANY($1::text[]) AND t.tgname IN ('append_only','allocation_cap','return_cap','guard_journal','guard_journal_line')", [schemas]);
      expect(r.rows[0].total).toBe(10);
    });
  });
  it('rolls back temporary records', async () => {
    const id = randomUUID();
    await withTestTransaction(async client => {
      const { businessId } = await getTestBusiness(client);
      await client.query('INSERT INTO system.audit_logs(id,business_id,action,details) VALUES($1,$2,$3,$4::jsonb)', [id,businessId,'QA_ROLLBACK_TEST',JSON.stringify({temporary:true})]);
      expect((await client.query('SELECT id FROM system.audit_logs WHERE id=$1',[id])).rowCount).toBe(1);
    });
    await withTestTransaction(async client => {
      expect((await client.query('SELECT id FROM system.audit_logs WHERE id=$1',[id])).rowCount).toBe(0);
    });
  });
  it('recovers from expected database errors', async () => {
    await withTestTransaction(async client => {
      await expectDatabaseError(client, () => client.query('SELECT 1 / 0'), '22012');
      const r = await client.query<{ value: number }>('SELECT 1 AS value');
      expect(r.rows[0].value).toBe(1);
    });
  });
});
