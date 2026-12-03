import { Client } from 'pg';

export async function connectTestDatabase(): Promise<Client> {
  const connectionString = process.env.DATABASE_URL;
  if (process.env.NODE_ENV !== 'test' || !connectionString ||
      new URL(connectionString).pathname !== '/priyasaman_test') {
    throw new Error('Unsafe database connection: priyasaman_test required');
  }
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000,
    statement_timeout: 15000, lock_timeout: 5000 });
  await client.connect();
  try {
    const result = await client.query<{ database: string }>('SELECT current_database() AS database');
    if (result.rows[0].database !== 'priyasaman_test') throw new Error('Unexpected database identity');
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}

export async function withTestTransaction<T>(callback: (client: Client) => Promise<T>): Promise<T> {
  const client = await connectTestDatabase();
  try {
    await client.query('BEGIN');
    return await callback(client);
  } finally {
    try { await client.query('ROLLBACK'); }
    finally { await client.end(); }
  }
}

export async function getTestBusiness(client: Client) {
  const result = await client.query<{ business_id: string; branch_id: string }>(
    "SELECT b.id AS business_id, br.id AS branch_id FROM core.businesss b JOIN core.branchs br ON br.business_id=b.id WHERE b.code=$1 AND br.code='MAIN'", ['QA_TEST']);
  if (result.rowCount !== 1) throw new Error('QA_TEST business or main branch not found');
  return { businessId: result.rows[0].business_id, branchId: result.rows[0].branch_id };
}

export async function expectDatabaseError(client: Client, operation: () => Promise<unknown>,
  expectedCode: string, expectedMessage?: string): Promise<void> {
  await client.query('SAVEPOINT expected_error');
  let captured: unknown;
  try { await operation(); } catch (error) { captured = error; }
  finally {
    await client.query('ROLLBACK TO SAVEPOINT expected_error');
    await client.query('RELEASE SAVEPOINT expected_error');
  }
  const error = captured as { code?: string; message?: string } | undefined;
  if (!error || error.code !== expectedCode || (expectedMessage !== undefined && error.message !== expectedMessage)) {
    throw new Error('Expected SQLSTATE ' + expectedCode + ', received ' + (error?.code ?? 'no error') + ': ' + (error?.message ?? ''));
  }
}
