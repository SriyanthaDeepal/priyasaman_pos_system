BEGIN;
CREATE FUNCTION core.guard_posted_document() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   IF OLD.status='POSTED' THEN RAISE EXCEPTION 'Posted document is immutable'; END IF;
   RETURN OLD;
 END IF;
 IF OLD.status='POSTED' AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Posted document is immutable'; END IF;
 IF OLD.payload_hash IS NOT NULL AND NEW.payload_hash IS DISTINCT FROM OLD.payload_hash THEN RAISE EXCEPTION 'Request payload hash is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER posted_document_guard BEFORE UPDATE OR DELETE ON core.business_documents FOR EACH ROW EXECUTE FUNCTION core.guard_posted_document();
CREATE FUNCTION core.require_editable_document(doc uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE state text;
BEGIN
 UPDATE core.business_documents SET status=status WHERE id=doc RETURNING status INTO state;
 IF state='POSTED' THEN RAISE EXCEPTION 'Posted document content is immutable'; END IF;
END $$;
CREATE FUNCTION core.guard_document_content() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
 IF TG_OP<>'INSERT' THEN PERFORM core.require_editable_document(OLD.document_id); END IF;
 IF TG_OP<>'DELETE' THEN PERFORM core.require_editable_document(NEW.document_id); RETURN NEW; END IF;
 RETURN OLD;
END $$;
CREATE FUNCTION core.guard_document_item() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE doc uuid; parent_id uuid;
BEGIN
 IF TG_OP='UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
 IF TG_OP<>'INSERT' THEN
   parent_id=(to_jsonb(OLD)->>TG_ARGV[1])::uuid;
   EXECUTE format('SELECT document_id FROM %s WHERE id=$1',TG_ARGV[0]::regclass) INTO doc USING parent_id;
   PERFORM core.require_editable_document(doc);
 END IF;
 IF TG_OP<>'DELETE' THEN
   parent_id=(to_jsonb(NEW)->>TG_ARGV[1])::uuid;
   EXECUTE format('SELECT document_id FROM %s WHERE id=$1',TG_ARGV[0]::regclass) INTO doc USING parent_id;
   PERFORM core.require_editable_document(doc);
   RETURN NEW;
 END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON inventory.stock_adjustments FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON inventory.stock_counts FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase.goods_receipts FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase.supplier_invoices FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase.purchase_returns FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON sales.sales FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON returns.sales_returns FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON expense.expenses FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON finance.fund_transfers FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON ownership.owner_drawings FOR EACH ROW EXECUTE FUNCTION core.guard_document_content();
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON inventory.stock_adjustment_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('inventory.stock_adjustments','adjustment_id');
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON inventory.stock_count_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('inventory.stock_counts','count_id');
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase.receipt_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('purchase.goods_receipts','receipt_id');
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase.supplier_invoice_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('purchase.supplier_invoices','invoice_id');
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase.purchase_return_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('purchase.purchase_returns','return_id');
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON sales.sale_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('sales.sales','sale_id');
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON returns.return_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('returns.sales_returns','return_id');
CREATE TRIGGER posted_content_guard BEFORE INSERT OR UPDATE OR DELETE ON ownership.owner_drawing_items FOR EACH ROW EXECUTE FUNCTION core.guard_document_item('ownership.owner_drawings','drawing_id');
COMMIT;
