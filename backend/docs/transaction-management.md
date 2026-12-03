# Transaction management

Use DatabaseService.transaction for a single Serializable transaction. Use retryableTransaction only for replay-safe callbacks containing database operations exclusively. It retries Prisma P2034 at most twice after the first attempt, with short exponential backoff and jitter. Do not perform printing, hardware operations, network requests or other external side effects inside a retried callback. Publish durable outbox records inside the transaction and process them after commit. Never automatically retry unknown commit outcomes; reconcile using a stable business-scoped idempotency key.

Stock deduction must use a conditional atomic update scoped by business, warehouse and variant, checking quantity minus reserved against the requested positive quantity. A zero affected-row count is a business rejection. Record stock movement, sale, payment and journal in the same transaction. Acquire multiple resource locks in deterministic order.

Existing allocation and return triggers serialize competing writes by updating parent rows. Parent amount and quantity reductions, posted document lifecycle, cross-tenant read authorization and real concurrent business scenarios still require additional safeguards and tests. The retry unit tests simulate Prisma errors; they do not establish actual adapter error mapping or end-to-end POS concurrency.
