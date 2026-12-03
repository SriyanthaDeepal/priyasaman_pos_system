# Database foundation (draft)

95 relational Prisma models across 16 PostgreSQL schemas. This is an initial physical model, not a production-ready migration. No existing database is modified.

## Local setup (PowerShell)

Create an empty development database in PostgreSQL 18. Set DATABASE_URL in the current shell (do not commit credentials). Align prisma and @prisma/client to the same stable version first; the existing lockfile contains mismatched major versions.

```powershell
npm install --save-exact prisma@7.10.0 @prisma/client@7.10.0
$env:DATABASE_URL = "postgresql://USER:PASSWORD@localhost:5432/priyasaman_dev?schema=public"
npx prisma validate
npx prisma migrate dev --name initial_foundation --create-only
```

Review generated SQL before applying. Do not run against existing business data. Add database-level composite tenant foreign keys, journal balancing and immutability, partial unique open-session index, stock and allocation constraints, and transaction locking before production. The current model includes basic foreign keys and uniqueness but does not enforce these cross-row invariants. Additional fields and tables from the logical design (tax policies, reporting, audit details, synchronization and other extensions) remain to be implemented. No runtime service or frontend integration is included yet.
