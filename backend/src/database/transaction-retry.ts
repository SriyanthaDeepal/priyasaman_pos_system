export function isRetryableTransactionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return 'code' in error && error.code === 'P2034';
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
