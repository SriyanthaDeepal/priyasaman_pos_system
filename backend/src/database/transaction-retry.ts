export function isRetryableTransactionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if (!('code' in error)) return false;
  if (error.code === 'P2034') return true;
  // Prisma raw SQL wraps PostgreSQL serialization failures in P2010.
  if (error.code !== 'P2010' || !('meta' in error)) return false;
  const meta = error.meta;
  if (typeof meta !== 'object' || meta === null) return false;
  if ('code' in meta && meta.code === '40001') return true;
  if (!('driverAdapterError' in meta)) return false;
  const adapter = meta.driverAdapterError;
  if (typeof adapter !== 'object' || adapter === null ||
      !('cause' in adapter)) return false;
  const cause = adapter.cause;
  return typeof cause === 'object' && cause !== null &&
    'originalCode' in cause && cause.originalCode === '40001' &&
    'kind' in cause && cause.kind === 'TransactionWriteConflict';
}

/** Only retry callbacks whose effects are entirely inside the transaction. */
export async function retryTransaction<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= 3 || !isRetryableTransactionError(error)) throw error;
      const delay = 25 * 2 ** (attempt - 1) + Math.floor(Math.random() * 25);
      await new Promise<void>(resolve => setTimeout(resolve, delay));
    }
  }
}
