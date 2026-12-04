BEGIN;
ALTER TABLE inventory.stock_balances ADD COLUMN max_stock numeric(19,6), ADD CHECK(max_stock>=0 AND (reorder_level IS NULL OR max_stock>=reorder_level));
ALTER TABLE purchase.receipt_items ADD COLUMN selling_price numeric(19,4) CHECK(selling_price>=0);
ALTER TABLE sales.held_bills ADD COLUMN coupon_discount numeric(19,4) NOT NULL DEFAULT 0 CHECK(coupon_discount>=0);
ALTER TABLE sales.held_bill_items ADD COLUMN conversion numeric(19,6) NOT NULL DEFAULT 1 CHECK(conversion>0);
ALTER TABLE sales.sales ADD COLUMN due_date date;
ALTER TABLE core.business_documents ADD COLUMN payload_hash text;
ALTER TABLE inventory.cost_layers ALTER COLUMN receipt_item_id DROP NOT NULL, ADD COLUMN source_movement_id uuid REFERENCES inventory.stock_movements(id) ON DELETE RESTRICT;
ALTER TABLE inventory.cost_layers ADD FOREIGN KEY(business_id,source_movement_id) REFERENCES inventory.stock_movements(business_id,id);
ALTER TABLE inventory.cost_layers ADD CHECK(num_nonnulls(receipt_item_id,source_movement_id)=1), ADD CHECK(original_quantity>0 AND remaining_quantity>=0 AND remaining_quantity<=original_quantity AND unit_cost>=0);
CREATE FUNCTION returns.guard_original_sale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM returns.sales_returns r JOIN sales.sale_items i ON i.sale_id=r.sale_id WHERE r.id=NEW.return_id AND i.id=NEW.sale_item_id AND r.business_id=NEW.business_id) THEN RAISE EXCEPTION 'Return item not from original sale'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER original_sale_guard BEFORE INSERT OR UPDATE ON returns.return_items FOR EACH ROW EXECUTE FUNCTION returns.guard_original_sale();
CREATE FUNCTION purchase.guard_return_supplier() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM purchase.purchase_returns r JOIN purchase.goods_receipts g ON g.supplier_id=r.supplier_id AND g.business_id=r.business_id JOIN purchase.receipt_items i ON i.receipt_id=g.id WHERE r.id=NEW.return_id AND i.id=NEW.receipt_item_id AND r.business_id=NEW.business_id) THEN RAISE EXCEPTION 'Purchase return supplier mismatch'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER return_supplier_guard BEFORE INSERT OR UPDATE ON purchase.purchase_return_items FOR EACH ROW EXECUTE FUNCTION purchase.guard_return_supplier();
CREATE FUNCTION finance.guard_entry_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM accounting.journal_lines l JOIN accounting.journal_entrys j ON j.id=l.entry_id JOIN finance.financial_accounts a ON a.ledger_account_id=l.account_id WHERE l.id=NEW.journal_line_id AND j.document_id=NEW.document_id AND a.id=NEW.account_id AND a.business_id=NEW.business_id) THEN RAISE EXCEPTION 'Financial entry relationship mismatch'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER entry_links_guard BEFORE INSERT ON finance.financial_entrys FOR EACH ROW EXECUTE FUNCTION finance.guard_entry_links();
COMMIT;
