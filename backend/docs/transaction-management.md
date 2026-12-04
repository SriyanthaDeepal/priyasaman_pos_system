# Transaction management

Use DatabaseService.transaction for a single Serializable transaction. Use retryableTransaction only for replay-safe callbacks containing database operations exclusively. It retries Prisma P2034 or P2010 with structured meta.code equal to PostgreSQL SQLSTATE 40001 at most twice after the first attempt, with short exponential backoff and jitter. Do not perform printing, hardware operations, network requests or other external side effects inside a retried callback. Publish durable outbox records inside the transaction and process them after commit. Never automatically retry unknown commit outcomes; reconcile using a stable business-scoped idempotency key.

Stock deduction must use a conditional atomic update scoped by business, warehouse and variant, checking quantity minus reserved against the requested positive quantity. A zero affected-row count is a business rejection. Record stock movement, sale, payment and journal in the same transaction. Acquire multiple resource locks in deterministic order.

Existing allocation and return triggers serialize competing writes by updating parent rows. Parent amount and quantity reductions, posted document lifecycle, cross-tenant read authorization and real concurrent business scenarios still require additional safeguards and tests. The retry unit tests simulate Prisma errors; they do not establish actual adapter error mapping or end-to-end POS concurrency.

## Parent caps and concurrency verification

Migration 004 rejects reductions of payment line amounts, allocated document totals and returned item quantities below existing child sums. Existing child triggers lock the same parent rows. The new tests exercise competing stock deductions, customer allocations and sales returns with two independent sessions, plus rollback of a financial entry on failed journal posting. Concurrent fixtures are committed temporarily in the QA database and removed in reverse dependency order; interrupted runs may leave QA fixtures. Never run these tests against production.

The stock helper changes an existing balance only; callers must use a transaction and supply costing, stock movement, document posting, authorization and idempotency in Phase 02. Tests of SQL primitives are not end-to-end sale tests. Supplier/expense and purchase-return concurrent races, adapter P2034 mapping, parent lifecycle, receipt rejected quantity semantics and full financial posting services remain follow-up work. Run migrations on development and QA separately, then TypeScript, lint, build, unit, e2e and integration checks. No test result is implied by this document.

The real raw SQL conflict test exposed a serialization failure reported as SQLSTATE 40001. The classifier now accepts the specific P2010 metadata combination; no message matching or generic raw error retry is allowed. Re-run the actual adapter test to confirm metadata mapping. All callbacks must remain replay-safe.

Prisma 7.10.1 adapter-pg runtime diagnostics confirmed P2010 with meta.driverAdapterError.cause.originalCode=40001 and cause.kind=TransactionWriteConflict. The classifier accepts this exact structured combination in addition to the previous mappings. No diagnostic logging is retained. Real integration verification remains required.
