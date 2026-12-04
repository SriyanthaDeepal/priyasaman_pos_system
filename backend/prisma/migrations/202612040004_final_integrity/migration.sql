BEGIN;
-- Parent changes must preserve existing child allocations.
CREATE FUNCTION returns.guard_refund_parent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.total < COALESCE((SELECT sum(amount) FROM returns.refunds WHERE return_id=NEW.id),0) THEN RAISE EXCEPTION 'Return total below refunds'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER refund_parent_cap BEFORE UPDATE OF total ON returns.sales_returns FOR EACH ROW EXECUTE FUNCTION returns.guard_refund_parent();
CREATE OR REPLACE FUNCTION finance.check_payment_parent_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.total < COALESCE((SELECT sum(amount) FROM finance.payment_lines WHERE payment_id=NEW.id),0) OR NEW.total < COALESCE((SELECT sum(amount) FROM returns.refunds WHERE payment_id=NEW.id),0) THEN RAISE EXCEPTION 'Payment total below lines or refunds'; END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION purchase.guard_match_parent() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE matched numeric;
BEGIN
 IF TG_TABLE_NAME='receipt_items' THEN
 SELECT COALESCE(sum(quantity),0) INTO matched FROM purchase.receipt_matchs WHERE receipt_item_id=NEW.id;
 IF NEW.quantity-NEW.rejected_quantity < matched OR (matched>0 AND (NEW.variant_id IS DISTINCT FROM OLD.variant_id OR NEW.receipt_id IS DISTINCT FROM OLD.receipt_id)) THEN RAISE EXCEPTION 'Receipt change invalidates matches'; END IF;
 ELSE
 SELECT COALESCE(sum(quantity),0) INTO matched FROM purchase.receipt_matchs WHERE invoice_item_id=NEW.id;
 IF NEW.quantity < matched OR (matched>0 AND (NEW.variant_id IS DISTINCT FROM OLD.variant_id OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id)) THEN RAISE EXCEPTION 'Invoice change invalidates matches'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER match_parent_cap BEFORE UPDATE ON purchase.receipt_items FOR EACH ROW EXECUTE FUNCTION purchase.guard_match_parent();
CREATE TRIGGER match_parent_cap BEFORE UPDATE ON purchase.supplier_invoice_items FOR EACH ROW EXECUTE FUNCTION purchase.guard_match_parent();
-- Protect supplier identity once matched, and serialize supplier changes with matching.
CREATE FUNCTION purchase.guard_matched_supplier() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.supplier_id IS DISTINCT FROM OLD.supplier_id THEN
 IF TG_TABLE_NAME='goods_receipts' THEN
 IF EXISTS(SELECT 1 FROM purchase.receipt_items l JOIN purchase.receipt_matchs m ON m.receipt_item_id=l.id WHERE l.receipt_id=OLD.id) THEN RAISE EXCEPTION 'Matched supplier cannot change'; END IF;
 ELSE
 IF EXISTS(SELECT 1 FROM purchase.supplier_invoice_items l JOIN purchase.receipt_matchs m ON m.invoice_item_id=l.id WHERE l.invoice_id=OLD.id) THEN RAISE EXCEPTION 'Matched supplier cannot change'; END IF;
 END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER matched_supplier_guard BEFORE UPDATE OF supplier_id ON purchase.goods_receipts FOR EACH ROW EXECUTE FUNCTION purchase.guard_matched_supplier();
CREATE TRIGGER matched_supplier_guard BEFORE UPDATE OF supplier_id ON purchase.supplier_invoices FOR EACH ROW EXECUTE FUNCTION purchase.guard_matched_supplier();
CREATE OR REPLACE FUNCTION purchase.check_receipt_match() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE iq numeric; rq numeric; iv uuid; rv uuid; sup1 uuid; sup2 uuid; inv uuid; rec uuid;
BEGIN
 UPDATE purchase.supplier_invoice_items SET quantity=quantity WHERE id=NEW.invoice_item_id RETURNING quantity,variant_id,invoice_id INTO iq,iv,inv;
 UPDATE purchase.receipt_items SET quantity=quantity WHERE id=NEW.receipt_item_id RETURNING quantity-rejected_quantity,variant_id,receipt_id INTO rq,rv,rec;
 UPDATE purchase.supplier_invoices SET supplier_id=supplier_id WHERE id=inv RETURNING supplier_id INTO sup1;
 UPDATE purchase.goods_receipts SET supplier_id=supplier_id WHERE id=rec RETURNING supplier_id INTO sup2;
 IF iv<>rv OR sup1<>sup2 OR NEW.quantity+COALESCE((SELECT sum(quantity) FROM purchase.receipt_matchs WHERE invoice_item_id=NEW.invoice_item_id AND id<>NEW.id),0)>iq OR NEW.quantity+COALESCE((SELECT sum(quantity) FROM purchase.receipt_matchs WHERE receipt_item_id=NEW.receipt_item_id AND id<>NEW.id),0)>rq THEN RAISE EXCEPTION 'Receipt match invalid'; END IF;
 RETURN NEW;
END $$;
-- Keep register and document terminal aligned for a sale with a cash session.
CREATE FUNCTION sales.guard_sale_counter() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.cash_session_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM finance.cash_sessions s JOIN finance.cash_registers r ON r.id=s.register_id JOIN core.business_documents d ON d.id=NEW.document_id
 WHERE s.id=NEW.cash_session_id AND s.business_id=NEW.business_id AND r.branch_id=d.branch_id AND r.terminal_id=d.terminal_id
 ) THEN RAISE EXCEPTION 'Sale cash session counter mismatch'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sale_counter_guard BEFORE INSERT OR UPDATE OF cash_session_id,document_id,business_id ON sales.sales FOR EACH ROW EXECUTE FUNCTION sales.guard_sale_counter();
-- Restrict direct access to new sensitive tables.
REVOKE ALL ON auth.auth_sessions,catalog.product_images FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='priyasaman_readonly') THEN
 REVOKE ALL ON auth.auth_sessions FROM priyasaman_readonly;
 IF current_database()='priyasaman_dev' THEN GRANT SELECT ON catalog.product_images TO priyasaman_readonly; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='priyasaman_app') THEN
 REVOKE DELETE,TRUNCATE,TRIGGER ON auth.auth_sessions FROM priyasaman_app;
 END IF;
END $$;
COMMIT;
