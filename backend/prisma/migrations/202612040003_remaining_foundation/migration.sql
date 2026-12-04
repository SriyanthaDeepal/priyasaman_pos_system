BEGIN;
CREATE TABLE auth.auth_sessions (
 id uuid PRIMARY KEY, business_id uuid NOT NULL, membership_id uuid NOT NULL REFERENCES auth.memberships(id) ON DELETE RESTRICT, terminal_id uuid REFERENCES core.terminals(id) ON DELETE RESTRICT,
 token_hash text NOT NULL UNIQUE, created_at timestamptz(6) NOT NULL DEFAULT now(), expires_at timestamptz(6) NOT NULL, revoked_at timestamptz(6),
 FOREIGN KEY (business_id,membership_id) REFERENCES auth.memberships(business_id,id),
 FOREIGN KEY (business_id,terminal_id) REFERENCES core.terminals(business_id,id),
 CHECK (expires_at > created_at), CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);
CREATE INDEX auth_sessions_membership_id_idx ON auth.auth_sessions(membership_id);
CREATE TABLE catalog.product_images (
 id uuid PRIMARY KEY, business_id uuid NOT NULL, product_id uuid NOT NULL REFERENCES catalog.products(id) ON DELETE RESTRICT, file_id uuid NOT NULL REFERENCES system.managed_files(id) ON DELETE RESTRICT, position integer NOT NULL DEFAULT 0 CHECK(position>=0),
 UNIQUE(product_id,file_id), FOREIGN KEY(business_id,product_id) REFERENCES catalog.products(business_id,id), FOREIGN KEY(business_id,file_id) REFERENCES system.managed_files(business_id,id)
);
ALTER TABLE catalog.products ADD COLUMN tax_category_id uuid REFERENCES accounting.tax_categorys(id) ON DELETE RESTRICT;
ALTER TABLE catalog.products ADD FOREIGN KEY(business_id,tax_category_id) REFERENCES accounting.tax_categorys(business_id,id);
ALTER TABLE accounting.journal_entrys ADD COLUMN reversal_of_id uuid REFERENCES accounting.journal_entrys(id) ON DELETE RESTRICT;
ALTER TABLE accounting.journal_entrys ADD FOREIGN KEY(business_id,reversal_of_id) REFERENCES accounting.journal_entrys(business_id,id);
ALTER TABLE accounting.journal_entrys ADD CHECK(reversal_of_id <> id);
ALTER TABLE sales.held_bills ADD COLUMN coupon_id uuid REFERENCES promotion.coupons(id) ON DELETE RESTRICT;
ALTER TABLE sales.held_bills ADD FOREIGN KEY(business_id,coupon_id) REFERENCES promotion.coupons(business_id,id);
ALTER TABLE finance.payments ADD CHECK(total >= 0);
ALTER TABLE returns.refunds ADD CHECK(amount > 0);
ALTER TABLE purchase.receipt_matchs ADD CHECK(quantity > 0 AND amount >= 0);
ALTER TABLE purchase.supplier_invoice_items ADD CHECK(quantity > 0 AND unit_cost >= 0 AND total >= 0);
CREATE FUNCTION finance.check_payment_line_cap() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cap numeric;
BEGIN
 UPDATE finance.payments SET total=total WHERE id=NEW.payment_id RETURNING total INTO cap;
 IF NEW.amount + COALESCE((SELECT sum(amount) FROM finance.payment_lines WHERE payment_id=NEW.payment_id AND id<>NEW.id),0)>cap THEN RAISE EXCEPTION 'Payment line total exceeded'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER payment_line_cap BEFORE INSERT OR UPDATE ON finance.payment_lines FOR EACH ROW EXECUTE FUNCTION finance.check_payment_line_cap();
CREATE FUNCTION finance.check_payment_parent_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.total < COALESCE((SELECT sum(amount) FROM finance.payment_lines WHERE payment_id=NEW.id),0) THEN RAISE EXCEPTION 'Payment total below lines'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER payment_parent_cap BEFORE UPDATE OF total ON finance.payments FOR EACH ROW EXECUTE FUNCTION finance.check_payment_parent_cap();
CREATE FUNCTION returns.check_refund_cap() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cap numeric; paycap numeric;
BEGIN
 UPDATE returns.sales_returns SET total=total WHERE id=NEW.return_id RETURNING total INTO cap;
 UPDATE finance.payments SET total=total WHERE id=NEW.payment_id RETURNING total INTO paycap;
 IF NEW.amount+COALESCE((SELECT sum(amount) FROM returns.refunds WHERE return_id=NEW.return_id AND id<>NEW.id),0)>cap OR NEW.amount+COALESCE((SELECT sum(amount) FROM returns.refunds WHERE payment_id=NEW.payment_id AND id<>NEW.id),0)>paycap THEN RAISE EXCEPTION 'Refund cap exceeded'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER refund_cap BEFORE INSERT OR UPDATE ON returns.refunds FOR EACH ROW EXECUTE FUNCTION returns.check_refund_cap();
CREATE FUNCTION purchase.check_receipt_match() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE iq numeric; rq numeric; iv uuid; rv uuid; sup1 uuid; sup2 uuid;
BEGIN
 UPDATE purchase.supplier_invoice_items SET quantity=quantity WHERE id=NEW.invoice_item_id RETURNING quantity,variant_id INTO iq,iv;
 UPDATE purchase.receipt_items SET quantity=quantity WHERE id=NEW.receipt_item_id RETURNING quantity-rejected_quantity,variant_id INTO rq,rv;
 SELECT i.supplier_id INTO sup1 FROM purchase.supplier_invoices i JOIN purchase.supplier_invoice_items l ON l.invoice_id=i.id WHERE l.id=NEW.invoice_item_id;
 SELECT g.supplier_id INTO sup2 FROM purchase.goods_receipts g JOIN purchase.receipt_items l ON l.receipt_id=g.id WHERE l.id=NEW.receipt_item_id;
 IF iv<>rv OR sup1<>sup2 OR NEW.quantity+COALESCE((SELECT sum(quantity) FROM purchase.receipt_matchs WHERE invoice_item_id=NEW.invoice_item_id AND id<>NEW.id),0)>iq OR NEW.quantity+COALESCE((SELECT sum(quantity) FROM purchase.receipt_matchs WHERE receipt_item_id=NEW.receipt_item_id AND id<>NEW.id),0)>rq THEN RAISE EXCEPTION 'Receipt match invalid'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER receipt_match_cap BEFORE INSERT OR UPDATE ON purchase.receipt_matchs FOR EACH ROW EXECUTE FUNCTION purchase.check_receipt_match();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='priyasaman_app') THEN
 GRANT SELECT,INSERT,UPDATE ON auth.auth_sessions TO priyasaman_app;
 GRANT SELECT,INSERT,UPDATE,DELETE ON catalog.product_images TO priyasaman_app;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='priyasaman_test') AND current_database()='priyasaman_test' THEN
 GRANT SELECT,INSERT,UPDATE,DELETE ON auth.auth_sessions,catalog.product_images TO priyasaman_test;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='priyasaman_backup') THEN
 GRANT SELECT ON auth.auth_sessions,catalog.product_images TO priyasaman_backup;
 END IF;
END $$;
COMMIT;
