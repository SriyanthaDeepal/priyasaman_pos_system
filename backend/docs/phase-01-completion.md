# Phase 01 baseline and Phase 02 entry gate

## Verification record (2026-12-04)

Validated code baseline: 7cec72af698364e7f3aac9795f479db6d0f4bbab.
CI: https://github.com/SriyanthaDeepal/priyasaman_pos_system/actions/runs/47263200315 — completed successfully; integration job and all 24 steps successful.
Local terminal evidence: 21 unit, 1 e2e, 29 integration tests passed; both npm audits reported zero vulnerabilities. Unit coverage: 88.88% statements, 87.17% branches, 100% functions, 96.15% lines for measured files only. CI also passed TypeScript, lint, build, migrations, seed, structural verification and durable financial commit.
Database baseline: 16 schemas, 95 application tables, four migrations. Local role separation and backup/restore reported by operator; 95 source/restored table counts matched. Local financial drill reported complete; CI independently passed the drill. Local ignore/tracking checks confirmed credentials and audit report untracked, templates tracked, backup extensions ignored.

## Review scope and limitations

Targeted review of schema, database service, tenant authorization, migration configuration, ignore rules, recovery documentation and financial drill; not an exhaustive penetration test or full schema audit. Current ignore rules do not establish historical secret absence. Before closing stabilization, inspect historical sensitive filenames and run a redacted history secret scan; rotate any exposed credentials. No production readiness claim.

- Authentication and session lifecycle are not implemented. Tenant helper is opt-in, runtime role can read across tenants. Require authenticated identity, scoped repositories, branch/warehouse/terminal ownership checks, deny-by-default authorization and negative endpoint tests before exposing business APIs. Decide and test RLS before shared tenant deployment.
- Local role provisioning is not version-controlled; review grants including PUBLIC function execution and restricted-role CI. CI uses disposable administrator credentials.
- Same-business foreign keys do not guarantee same-branch relationships. Validate branch consistency and document lifecycle explicitly. Review custom SQL constraints and Prisma migration drift before schema changes.
- Serializable retries are opt-in, bounded and replay-safe only; use transactional outbox for external effects and idempotency for ambiguous outcomes.
- Financial drill posts a balanced journal and persists a financial entry across connections; business document remains DRAFT. Not a full sale, accounting lifecycle or crash recovery test. Implement atomic posting/reversal, period controls, payment/refund reconciliation and costing.
- Backup drill excludes original ACLs and ownership and uses seeded data; populated-data recovery, encryption, off-device retention and measured recovery objectives remain open.
- Sync schemas do not implement offline replication, conflict resolution or delivery guarantees. Implement later with explicit idempotency and security tests.

## Proposed Phase 02 order

1. Identity, business/branch context, role provisioning, scoped data access and API authorization tests.
2. Business configuration, document numbering, catalog, suppliers and customers.
3. Inventory, purchasing, receipts and costing.
4. Accounting posting engine, cash sessions, payments, expenses and owner drawings.
5. Sales, returns, exchanges, refunds and promotions with atomic financial/inventory effects.
6. Reporting, reconciliation and service-level acceptance tests.

Accounting primitives must be available before any financial posting service is released; steps 3 and 4 may be developed together. Frontend integration, synchronization and hardware acceptance follow validated service contracts. Order is proposed, not a confirmed product scope change.

## Stabilization gate

Keep feature/sinhala-touch-keyboard as baseline; no main merge without approval. Documentation-only changes do not change runtime or migrations. Final closure requires historical credential review and operator approval; record any findings and remediation. Do not run financial drill twice on the same database. Preserve local frontend changes. Re-run CI for future executable changes.
