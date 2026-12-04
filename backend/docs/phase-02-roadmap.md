# Priyasaman POS — Phase 02: Business Services and APIs

**Prepared:** 4 December 2026  
**Status:** Planned; implementation not started (0/20 milestones).  
**Branch:** feature/sinhala-touch-keyboard  
**Baseline:** [Approved Phase 01](phase-01-completion.md)

## 1. Objective and boundaries

Implement secure, tested NestJS business services and versioned API contracts over the existing PostgreSQL 18 / Prisma foundation. Preserve the existing frontend design. Full frontend integration, Electron/hardware acceptance, replication and production deployment are subsequent work. Do not merge main without approval.

## 2. Proposed implementation milestones

| ID | Deliverable | Acceptance gate |
| --- | --- | --- |
| 01 | Schema and API contract gap review | Map existing frontend workflows to models and DTOs; approve additive migrations and business policy decisions |
| 02 | Identity and bootstrap | Secure initial administrator provisioning, password hashing, login, session expiry/revocation, no default credentials |
| 03 | Tenant and branch context | Authenticated membership, deny-by-default guards, scoped repositories, branch/warehouse/terminal checks; negative cross-tenant tests |
| 04 | Roles, permissions and DB security | Permission matrix, audit, restricted-role CI, versioned grants, PUBLIC function review; decide RLS strategy before shared deployment |
| 05 | Business configuration | Business/branch/warehouse/terminal, currency/timezone, settings and atomic document numbering |
| 06 | Catalog | Products, variants, categories, units, barcodes, prices, translations and validated bulk import |
| 07 | Suppliers and customers | Contact records, status, opening balances through posting engine, scoped search and pagination |
| 08 | Accounting primitives | Chart of accounts, periods, balanced posting/reversal, immutable journal, rounding and document lifecycle |
| 09 | Inventory | Stock balances/movements, reservation, adjustments, transfers, counts, cost policy and concurrency |
| 10 | Purchasing | Purchase orders, partial receipts, supplier invoices, matching, purchase returns and stock/accounting effects |
| 11 | Cash registers | Open/close sessions, denominations, cash counts, reconciliation and audit |
| 12 | Payments and banking | Cash/bank/cheque/hybrid payments, allocations, outstanding balances, cheque lifecycle, fund transfers |
| 13 | Expenses and owner drawings | Expense categories, payment allocations, family goods at cost and cash drawings separate from expenses/sales |
| 14 | POS sales | Atomic checkout, stock deduction, COGS, revenue/tax, payments and credit, idempotency |
| 15 | Held bills and promotions | Define reservation/expiry policy, held bill lifecycle, discount/coupon validation |
| 16 | Returns and exchanges | Partial returns, refunds, exchange differences, inventory disposition and reversal accounting |
| 17 | Reports and dashboard | Sales, stock, receivables/payables, cash flow, profit/loss and reconciliation from posted records |
| 18 | API contract and integration readiness | OpenAPI, consistent DTO validation/errors, pagination, contract fixtures for all existing frontend modules |
| 19 | End-to-end business acceptance | Populated workflow tests, concurrent requests, rollback/retry, reconciliation, restricted roles and populated recovery drill |
| 20 | Phase 02 review and approval | CI, audits, secret scans, documentation, known limitations and operator sign-off |

Accounting primitives (08) precede any financially posted workflow; master-data opening balances in 07 depend on 08. Inventory and finance services may overlap after their dependencies are ready. Milestones are acceptance gates, not equal estimates of effort.

## 3. Frontend coverage

Dashboard and Reports: 17; Products and BulkProducts: 06; Inventory: 09; Suppliers and Customers: 07; Purchases: 10,12; CashExpenses: 11–13; POS and Sales: 14–15; ReturnExchange: 16; Settings: 04–05. All require scoped API contracts and authorization.

## 4. Implementation standards

- Modular NestJS services, controllers, DTOs and scoped data access; no trust in client-supplied identity or tenant identifiers.
- Preserve decimal precision and use explicit currency rounding; never use floating-point arithmetic for financial posting.
- Serializable transactions where required, bounded replay-safe retries, idempotency, immutable posted records and reversal entries. External effects use transactional outbox records; actual replication is later work.
- Additive reviewed migrations; verify custom SQL constraints and drift. Do not edit applied migrations or use destructive resets on development data.
- Validate permissions and branch ownership for every operation. Tenant foreign keys alone do not provide read isolation.
- Each milestone: implementation, unit/integration/negative tests, local regression, CI verification and operator review before proceeding. Test with disposable QA data; keep credentials outside Git.
- Preserve the feature branch and unrelated local changes.

## 5. Decisions before implementation

Confirm authentication/session strategy for local-first terminals, administrator recovery, role matrix, shared deployment isolation/RLS, numbering scope, weighted-average versus FIFO costing, batch policy, negative stock policy, tax and rounding rules, credit and cheque lifecycle, held-bill reservations, returns disposition, period closure and reporting basis. Accrual double-entry core with cash-basis reporting is the existing agreed direction; other proposed defaults require confirmation where not already agreed.

## 6. Completion criteria

All 20 gates accepted; secure API coverage of the existing frontend workflows; posted stock and accounting records reconcile; authorization, idempotency and concurrency tested; populated backup/restore verified; CI and security checks pass; OpenAPI and operational documentation updated. This is service readiness, not production release certification.

## 7. Immediate next step

Milestone 01: inspect the actual schema and frontend workflow contracts, identify missing fields and constraints, draft the API/module map and decision register. No schema or business logic changes until the gap review is accepted.
