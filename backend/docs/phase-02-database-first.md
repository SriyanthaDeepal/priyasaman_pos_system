# Database-first implementation — batch A1

Operator approved database-first ordering. This first additive migration adds active lifecycle flags to users, memberships, terminals and registers; optional closing actor; same-branch terminal constraints for registers and documents; unique role assignment scope (including business-wide NULL branch). Existing rows default active; historical closing actors remain unknown. Migration fails atomically on pre-existing duplicates or branch mismatches; investigate rather than delete data. No new tables or seed credentials. Active flags do not enforce authentication until guards/services are implemented. Session storage design, register/account consistency, remaining branch checks and other schema batches are pending.

## Verification

Apply to QA first using the existing authorized migration workflow. Run Prisma validate, migrate status, generate/build, verify, typecheck, lint, unit/e2e/integration and CI. Add negative checks for duplicate NULL-branch assignments and cross-branch terminal references before dev rollout. Do not modify prior migrations. Existing 95 tables remain. Update recovery checks to expect five migrations before applying to dev; existing recovery script may assume four. Do not deploy until verification and recovery tooling are aligned.
