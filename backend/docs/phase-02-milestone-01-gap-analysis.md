# Phase 02 — Milestone 01: Schema and API gap analysis

**Baseline:** b685df4d1933c2210d7018a32ed504b56023819f  
**Status:** Static review delivered; policy decisions and operator acceptance pending.  
**Scope:** 13 frontend page files, MainLayout, checkout, catalog and branding helpers, Prisma model fields/indexes, selected custom migration constraints, Nest bootstrap and tenant permission helper. This is not a browser run, exhaustive SQL audit or implemented API specification.

## 1. Findings

MainLayout shares inventory state with Products and Inventory, and passes products (not a setter) to Purchases. POS and ReturnExchange import a separate productCatalog. Purchases keeps sample orders in component state; cash uses localStorage; settings use localStorage. POS completion callback ignores received/notes/print parameters and accepts cash/card/mobile only. Checkout credit is displayed but not supported by its completion contract; receipt PDF/email/SMS are disabled; QR/bank display is unconfigured. POS uses demo tax 15%; never treat this as a legal tax rate. AuthLayout is empty; AppModule imports only DatabaseModule and bootstrap has no global validation or API version configuration. No business controllers yet.

## 2. Module map and proposed API surface

All paths below are proposed under /api/v1, authenticated and scoped to an authorized business/branch/terminal where relevant. GET reads; POST commands; PATCH editable master data only. Posted records use reversal commands, not delete. IDs are UUIDs, decimals serialized as strings, dates ISO, server-side totals authoritative.

| Module | Existing models | Gap / implementation | Proposed endpoints |
|---|---|---|---|
| Products | Product, Variant, Unit, ProductUnit, Barcode, ProductPrice, ProductTranslation, ProductSupplier, ManagedFile | brand, variant label, active status, image links, preferred supplier/SKU, reorder policy; unique barcode already exists | GET/POST /products; PATCH /products/:id; GET /catalog/barcodes/:value; GET/POST /categories, /units, /price-lists; POST /products/:id/images |
| Bulk Products | ImportJob, ImportRow | preview/map/validate CSV/XLSX, duplicate/update policy, row outcomes and idempotent commit | POST /imports; GET /imports/:id; POST /imports/:id/validate, /imports/:id/commit |
| Inventory | StockBalance, StockMovement, StockBatch, CostLayer, CostAllocation, StockAdjustment, StockTransfer, StockCount | warehouse/variant thresholds, line remarks, damaged/expired disposition, transfer dispatch/receive and counts; opening stock via posted movement | GET /inventory/balances, /inventory/movements; POST /inventory/adjustments, /inventory/transfers, /inventory/counts; POST /inventory/transfers/:id/dispatch, /receive |
| Suppliers | Supplier, SupplierAllocation | contact person, address, category, active status; payable balance derived | GET/POST /suppliers; PATCH /suppliers/:id; GET /suppliers/:id/statement |
| Customers | Customer, CustomerAllocation | address, active status, loyalty flag; balance derived, family not ordinary credit | GET/POST /customers; PATCH /customers/:id; GET /customers/:id/statement |
| Purchases | PurchaseOrder, PurchaseOrderItem, GoodsReceipt, ReceiptItem, SupplierInvoice, SupplierInvoiceItem, ReceiptMatch, PurchaseReturn | order unitCost currently mandatory but UI orders without price; invoice discount, receipt selling price change via ProductPrice, receipt unit/conversion snapshots, rejected quantity semantics, partial receipt/match caps | GET/POST /purchase-orders; POST /purchase-orders/:id/receipts; GET/POST /supplier-invoices; POST /purchase-returns |
| POS | Sale, SaleItem, HeldBill, HeldBillItem, SalePayment, Promotion, Coupon | unified catalog, server quote, manual payment confirmation metadata, held bill header discounts/coupon and lifecycle, credit policy | POST /pos/quote, /pos/checkout; GET/POST /held-bills; POST /held-bills/:id/recall, /discard; POST /coupons/validate |
| Sales | Sale, SaleItem, BusinessDocument, SalePayment | authoritative payment status, historical snapshots, receipt delivery later | GET /sales, /sales/:id, /sales/:id/receipt |
| ReturnExchange | SalesReturn, ReturnItem, Refund, Exchange | per-line reason, remaining refundable amount, disposition, original invoice item UUID, exchange settlement | POST /returns/quote, /returns, /exchanges; GET /sales/:id/returnable-items |
| CashExpenses | CashRegister, CashSession, CashCount, CashReconciliation, FinancialAccount, FinancialEntry, BankAccount, FundTransfer, Expense, OwnerDrawing | closing actor, bank branch/type/status, payment confirmation and encrypted account number, opening balance posting, family withdrawal at cost/cash | POST /cash-sessions/open, /cash-sessions/:id/count, /close; GET /cash-sessions, /financial-accounts; GET/POST /bank-accounts, /expenses, /owner-drawings, /fund-transfers, /payments; POST /cheques/:id/clear, /return |
| Dashboard | Sale, StockBalance, FinancialEntry, Device | date/branch scoped live metrics, device health from later hardware integration, no fake online status | GET /dashboard/summary, /dashboard/alerts |
| Reports | JournalEntry, JournalLine, SaleItem, StockMovement, AuditLog | posted-only accounting, sales/stock/audit filters, reconciliation, export and access control | GET /reports/sales, /inventory, /financial-statements, /cash-flow, /audit, /reconciliation |
| Settings | Business, BusinessSetting, Branch, Warehouse, Terminal, Device | typed JSON branding/preferences, business vs terminal vs user scope, authorization | GET/PATCH /settings; GET/POST /branches, /warehouses, /terminals; GET/PATCH /devices/:id |

Cross-cutting APIs: POST /auth/login, /auth/logout, /auth/refresh (if token strategy approved); GET /auth/me, /businesses, /permissions; administrative user/role/membership endpoints; accounting periods, accounts, journal queries and reversal commands. Exact endpoint names and DTOs remain proposed.

## 3. Schema change candidates (not applied)

| Batch | Proposed changes | Gate |
|---|---|---|
| A | User and Membership active/disabled lifecycle, session/revocation model if needed, role assignment uniqueness including NULL branch; branch consistency constraints; request idempotency payload hash/result policy | 02–04 |
| B | Product brand/status; Variant display name/status; ProductImage relation to ManagedFile; ProductSupplier preferred/supplierSku; warehouse/variant reorder/min/max policy; translation and product-unit uniqueness; price interval rules; Supplier contact/address/category/status; Customer address/status/loyalty | 05–07 |
| C | Journal reversal linkage and posting actor/time; nonoverlapping accounting periods; account lifecycle; product tax category assignment and effective rate rules; document transition constraints | 08 |
| D | Adjustment/transfer item remarks, batch/disposition and quantity invariants; optional PO unitCost; receipt unit/conversion snapshot; supplier invoice discount; receipt match and received quantity caps | 09–10 |
| E | CashSession closing actor; bank branch/type and financial account active state; cheque return timestamp/reason or lifecycle events; payment metadata; payment total/line consistency and refund/allocation rules | 11–13 |
| F | HeldBill header discount/coupon/expiry policy; ReturnItem reason; refund and exchange settlement caps; immutable posted sale snapshots; coupon redemption concurrency | 14–16 |

Existing fields should be reused: ProductTranslation for EN/SI, BusinessSetting JSON for branding, BusinessDocument for numbers/status, FinancialEntry and JournalLine for balances, CashCount and CashReconciliation for expected/actual/retained. No duplicate mutable balance columns. Product family maps to Product and variants, not a second family table unless a new requirement demands it. Exact data types, defaults, nullability and backfill rules require per-batch design.

## 4. Integrity and security

Existing migrations include nonnegative stock/reservation checks, single open cash session, balanced posted journals, append-only stock/financial/audit records, tenant composite FKs and allocation/return caps including parent reductions. Preserve them. Additional tests/constraints needed: same-business but wrong branch/warehouse/terminal, mismatched variant/product unit/batch, supplier/order/receipt/invoice matching, customer/payment ownership and direction, payment totals and refunds, period closure concurrency, journal/document atomic posting and reversal, price overlap and coupon usage, transfer source/destination and quantities. Check all constraints against actual SQL before adding duplicates. Runtime role can read across tenants; require scoped repositories and deny-by-default guards, decide RLS before shared deployment. Review role grants, PUBLIC function execution, restricted-role CI and audit redaction.

## 5. Proposed architecture and contracts

Modules: Auth, Tenancy, Business, Catalog, Imports, Suppliers, Customers, Accounting, Inventory, Purchasing, Finance, Expenses, Ownership, Sales, Promotions, Returns, Reporting, Settings, Audit. Shared DatabaseModule, permission guards, DTO validation, error mapping, pagination and idempotency. Controllers do not write directly to Prisma. Orchestrating service owns transaction; internal services receive transaction client. No nested independent commits. Use Decimal strings, base-unit conversion snapshots, server totals, business timezone, stable pagination, optimistic version checks for editable records where needed. API errors distinguish 400 validation, 401 unauthenticated, 403 unauthorized, 404 scoped not found, 409 conflicts; never disclose cross-tenant existence. Use outbox for external effects, not network calls in retry callbacks.

Checkout example: authorize terminal/cashier, validate session and customer, resolve prices/tax/coupon and available stock, lock deterministically, create document and sale snapshots, deduct stock and cost, post payment/receivable and journal, audit/outbox, commit once. Same idempotency key and payload returns prior result; changed payload conflicts. Return/exchange, purchasing and drawings follow same atomic principles.

## 6. Decision register (proposals, not approved)

1. Identity: local-first login, secure bootstrap and recovery; choose opaque sessions vs access/refresh tokens, expiry and offline terminal policy.
2. Tenant: branch-local shared DB, scoped access always; RLS design and role matrix before shared deployment.
3. Catalog: SKU/barcode unique per business (existing); reorder thresholds per warehouse/variant; product-level images with optional variant association; inactive items cannot sell.
4. Inventory: weighted average default, FIFO optional later, no negative stock, optional batches; confirm expiry/damaged stock treatment and transfer lifecycle.
5. Purchasing: unpriced orders allowed, partial receipts, rejected stock excluded from available stock; supplier invoice discount/tax allocation and price change authorization.
6. Accounting: agreed accrual double-entry with cash-basis reporting; confirm currency rounding, tax inclusion, rate source, period close/reopen and reversal policy.
7. Payments: cash/card/QR/transfer manual confirmation with reference, no card PAN/CVV; confirm credit limits, split tender, cheque pending/cleared/returned and reconciliation rules.
8. Held bills: confirm session-only vs durable, reservation and expiry policy, price revalidation.
9. Returns: original line ID, remaining quantity and refundable net amount, restock/quarantine/disposal, original tender vs alternative refund approval.
10. Owner drawings: goods at cost, cash against owner equity, no revenue/expense/ordinary customer credit; confirm owner/family setup.
11. Settings: business-wide branding vs terminal/user preferences; device integration later.
12. Import: preview and explicit commit, reject duplicates or update by approved identifier; choose atomic vs partial commit.

## 7. Migration and acceptance plan

Do not alter four applied migrations. Design each additive batch with explicit backfill, preflight duplicate checks, migration SQL review, restricted grants, rollback/recovery plan and tests. Update structural verification counts when tables are added. Run on QA first, seed twice, verify, typecheck/lint/build/unit/e2e/integration, audits and CI; then backup and apply to dev with migrator. No reset of existing data. Milestone 01 acceptance requires review of this mapping and decisions; implementation begins with identity/security. Full browser acceptance, detailed DTOs, exhaustive SQL audit and performance tests remain future work.

## 8. Confirmed multi-counter requirement and implementation gates

The operator explicitly requires two or three concurrent cashier counters (not a hard maximum), running the same application with individual employee accounts and one shared branch database. Existing User, Membership, RoleAssignment, Terminal, CashRegister, CashSession, Sale.cashierId, BusinessDocument.terminalId and StockBalance models provide the foundation; working multi-counter login and checkout are not implemented yet.

- Deploy one branch-local NestJS service and PostgreSQL database on an always-on host; each counter connects via authenticated LAN API, never directly to PostgreSQL. Internet loss does not prevent local transactions while LAN/server remain available. LAN/server failure must block posting safely; do not silently create independent databases or offline sales.
- Register each terminal and cash register; authenticate each employee separately. Derive cashier identity from authenticated session, verify terminal registration, membership and branch access on every command. Reject spoofed cashier/terminal IDs. Enforce cashier vs manager permissions and secure logout/revocation. Proposed default: one active cashier shift per register, explicit handover; shared employee account not permitted.
- Keep carts, held bills, cash sessions, drawer/printer configuration and cashier attribution isolated per terminal/session. Share catalog, prices, warehouse stock, customer/supplier records and posted financial records. Manager reporting aggregates counters without mixing cash drawer balances.
- Generate document numbers atomically across counters using existing branch/document-type sequence. Use unique idempotency keys per command and payload conflict detection. Stock deduction, payment, journal, audit and outbox commit together. Revalidate stock and price at checkout; refresh shared reads after commit. No overselling, duplicate invoice or double posting on retry.
- Schema candidates: terminal/register active lifecycle and explicit terminal registration credential or binding, authenticated session with terminal context and revocation, shift closing actor and cashier handover audit. Review uniqueness of register-to-terminal mapping and same-branch relationships before migration. Existing single-open-session index remains. Do not duplicate stock or ledger per terminal.
- Security acceptance: three simultaneous distinct logins; unauthorized cross-branch/counter actions denied; disabled user and revoked session denied; cashier cannot change roles or restricted prices; session and cart isolation verified.
- Transaction acceptance: two counters competing for last stock yield exactly one successful sale; three concurrent checkouts generate unique invoice numbers; duplicate submission posts once; failure rolls back stock/payment/journal; cash totals reconcile independently per register and aggregate at branch level; disconnect/reconnect does not duplicate a sale; internet-off LAN test succeeds and server-off test fails safely.
- Delivery order: identity/terminal registration and permissions first, then document sequencing and shared catalog, inventory/accounting/payment services, checkout orchestration, frontend integration and three-counter LAN acceptance. Existing Phase 01 concurrency tests are primitives, not proof of complete checkout.
- Remaining defaults in section 6 are proposed implementation direction, not blanket approval of financial or security policies. Implement additive schema changes with each owning milestone, not a speculative all-at-once migration. No production deployment or performance claim until end-to-end acceptance.

## Sources

Baseline repository: https://github.com/SriyanthaDeepal/priyasaman_pos_system/tree/b685df4d1933c2210d7018a32ed504b56023819f
- frontend/src/modules (13 page files), pos/PaymentCheckout.tsx, pos/productCatalog.ts, settings/posBranding.ts
- frontend/src/layouts/MainLayout/MainLayout.tsx and AuthLayout/AuthLayout.tsx
- backend/prisma/schema.prisma; migrations 202612030002_integrity, 202612030003_hardening, 202612030004_parent_caps (selected constraints)
- backend/src/app.module.ts, main.ts, database/tenant-authorization.ts
- backend/docs/phase-01-completion.md and phase-02-roadmap.md
