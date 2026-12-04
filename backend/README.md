<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Retail API

Retail routes use `/api/v1`. Existing health routes keep their current paths. Sign in with the username, password and registered terminal UUID. Send the returned token in `Authorization: Bearer <token>`. Permissions come from the employee's active business membership and role assignments. Sessions expire after 12 hours. Logout revokes the current token. Use a private LAN endpoint with TLS for live credentials.

Posting commands require an `Idempotency-Key` header. Reuse the same key and request when retrying an ambiguous result. A successful retry returns the original document. Changing the payload or counter for a used key returns HTTP 409. Use UUIDs for resource identifiers, decimal strings for amounts and quantities, and `YYYY-MM-DD` for business dates and reporting filters. Server-side checkout validates pricing, discounts, tax and available stock.

| Area | Routes under `/api/v1` |
| --- | --- |
| Sign-in and employees | `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `GET/POST /employees`, `PATCH /employees/:id/state`, `PATCH /employees/:id/role` |
| Business and counters | `GET/PATCH /settings`, `POST /branches`, `POST /warehouses`, `GET /terminals/current`, `POST /terminals`, `PATCH /terminals/:id/state`, `POST /devices`, `POST /bank-accounts`, `POST /tax/categories`, `POST /tax/categories/:id/rates` |
| Catalog | `GET/POST /products`, `PATCH /products/:id`, `GET /products/reference`, `GET /products/barcodes/:value`, `POST /products/categories`, `POST /products/:id/variants`, `POST /products/variants/:id/units`, `POST /products/variants/:id/suppliers`, `POST /products/:id/images` |
| Import | `POST /imports`, `GET /imports/:id`, `POST /imports/:id/commit` |
| Contacts | `GET/POST /customers`, `PATCH /customers/:id`, `GET /customers/:id/statement`, `GET/POST /suppliers`, `PATCH /suppliers/:id`, `GET /suppliers/:id/statement` |
| Accounting and payments | `GET /accounting`, `GET /accounting/journal`, `POST /payments/customers`, `POST /payments/suppliers`, `POST /cheques/:id/clear`, `POST /cheques/:id/return` |
| Inventory | `GET /inventory/balances?warehouseId=<uuid>`, `GET /inventory/movements?warehouseId=<uuid>`, `PATCH /inventory/levels`, `POST /inventory/adjustments`, `POST /inventory/transfers`, `POST /inventory/counts` |
| Purchases | `GET/POST /purchases/orders`, `POST /purchases/orders/:id/receipts`, `POST /purchases/invoices`, `POST /purchases/returns` |
| Cash and expenses | `GET/POST /cash-registers`, `POST /cash-registers/sessions`, `POST /cash-registers/sessions/:id/close`, `POST /expenses`, `POST /fund-transfers`, `POST /owner-drawings/goods`, `POST /owner-drawings/cash` |
| POS | `POST /pos/quote`, `POST /pos/checkout`, `GET/POST /held-bills`, `GET/PATCH /held-bills/:id`, `POST /held-bills/:id/discard` |
| Sales, returns and exchanges | `GET /sales`, `GET /sales/:id`, `GET /sales/:id/receipt`, `POST /returns`, `POST /exchanges` |
| Reporting | `GET /reports/summary?from=YYYY-MM-DD&to=YYYY-MM-DD`, `GET /dashboard/summary`, `GET /dashboard/alerts` |

An example checkout request uses the UUIDs obtained from terminal configuration, the selected/open cash session and the catalog. `expectedPrice` is a price-change check. The amount retained from cash is `amount`, and change is calculated from `tendered`.

```json
{
  "warehouseId": "17059f7d-a384-43ea-84c8-3092f4672d33",
  "cashSessionId": "1d4404cc-b28b-4ba9-ae3c-d3f5a0a71509",
  "items": [
    {
      "productUnitId": "7685dc50-432a-499d-a3b2-e0e8cc64e7bf",
      "quantity": "2",
      "expectedPrice": "300"
    }
  ],
  "payments": [{ "method": "CASH", "amount": "600", "tendered": "1000" }]
}
```

The response includes the posted document, line snapshots, payment lines and sale totals. An excerpt is shown below.

```json
{
  "subtotal": "600",
  "discount": "0",
  "tax": "0",
  "total": "600",
  "document": { "number": "42", "status": "POSTED", "documentType": "SALE" }
}
```

For supplier receipts, `quantity` is the gross quantity presented and `rejectedQuantity` is included in that amount. Only the accepted quantity increases available inventory or purchase accrual. Supplier payments can combine cash, bank transfers and cheques for one invoice. A pending cheque reserves allocation capacity while the payable remains outstanding. Clearance posts the settlement. Returning a cleared cheque posts a linked reversal and releases the allocation.

For held bills, load the saved cart and call the quote endpoint with its saved prices and the selected warehouse. Display price and availability differences before posting checkout with the held bill UUID. The successful checkout consumes the hold in the posting transaction. Holding, reading or discarding it leaves inventory and financial records untouched.

The import API accepts normalized rows from the existing frontend CSV and Excel reader. Each row contains catalog identifiers, `sku`, `name`, and `price`. Supply `columns` to map source headings and `updateVariantId` to update an existing matching SKU and base unit. Preview checks required fields, references, SKUs and barcodes and returns row-level errors. Commit accepts a validated job once and processes it atomically. Opening quantities are handled through inventory operations.

Posting requires configured ledger accounts and an open accounting period. The seed intentionally leaves period setup to the operator. Bank account registration uses a 32-byte encryption key configured as 64 hexadecimal characters in `POS_BANK_ENCRYPTION_KEY`. Supply the key through the backend process environment and protect it with the other deployment secrets.

Checkout calculates tax on the discounted amount using the active rates configured as percentages. It allocates invoice discounts proportionally and stores rounded per-line figures at the database's four-decimal money precision. Weighted-average unit costs retain six decimals. Promotions support a single `percentOff` or `amountOff` decimal string in the rule, subject to promotion dates and coupon use limits. Card and digital payments use recorded confirmations from the operator.

For a taxed or discounted purchase return, send the supplier's actual credit note as `creditNote` with `number`, `line`, `netCredit`, and `taxCredit`. The service records the reference, validates the remaining invoice credit, prevents reuse of the same supplier note line, and reverses the recorded recoverable tax. Deferred credit note processing for partially matched receipts requires manual review.

Cashiers use separate terminal sessions and registers on one shared database. Phase 03 connects the frontend to these contracts. Local UI state and demonstration data remain in use until that integration. Gift vouchers and store credit remain outside the initial release. Warehouse transfers post atomically within a branch. For tracked stock, checkout deducts eligible batches in expiry order while inventory valuation uses weighted average. Dashboard expiry alerts cover the next 30 days and batches past expiry that still have stock.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project:

```bash
$ npm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/overview) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## Database credentials

Keep runtime credentials in `.env` (DATABASE_URL) and migration credentials in a separate ignored `.env.migration` (MIGRATION_DATABASE_URL). Prisma CLI reads the latter; NestJS continues to read only DATABASE_URL. Do not deploy the migration secret with the runtime application. Copy the respective example files and substitute URL-encoded passwords locally.

Run `npx prisma migrate status` and `npm run db:migrate` with the migrator configuration. The seed script uses DATABASE_URL, so run it only with an explicitly selected database and seed business. Integration tests read .env.test and require priyasaman_test as database name. CI uses an ephemeral PostgreSQL administrator for setup; it does not establish production privilege isolation. Tenant authorization remains a separate requirement.
