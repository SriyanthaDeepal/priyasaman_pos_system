BEGIN;
ALTER TABLE auth.users ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE auth.memberships ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE core.terminals ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE finance.cash_registers ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE finance.cash_sessions ADD COLUMN closed_by uuid;
ALTER TABLE finance.cash_sessions ADD CONSTRAINT cash_sessions_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES auth.users(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX terminals_business_branch_id_key ON core.terminals(business_id,branch_id,id);
ALTER TABLE finance.cash_registers ADD CONSTRAINT cash_register_terminal_branch_fk FOREIGN KEY (business_id,branch_id,terminal_id) REFERENCES core.terminals(business_id,branch_id,id) ON DELETE RESTRICT;
ALTER TABLE core.business_documents ADD CONSTRAINT document_terminal_branch_fk FOREIGN KEY (business_id,branch_id,terminal_id) REFERENCES core.terminals(business_id,branch_id,id) ON DELETE RESTRICT;
-- NULL branch means a business-wide role. PostgreSQL 18 treats NULLs as equal here.
CREATE UNIQUE INDEX role_assignment_scope_unique ON auth.role_assignments(business_id,membership_id,role_id,branch_id) NULLS NOT DISTINCT;
COMMIT;
