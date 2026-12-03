BEGIN;
CREATE FUNCTION system.guard_payment_lines_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.amount < OLD.amount AND NEW.amount < ((SELECT COALESCE(sum(amount),0) FROM purchase.supplier_allocations WHERE payment_line_id=NEW.id)+(SELECT COALESCE(sum(amount),0) FROM customer.customer_allocations WHERE payment_line_id=NEW.id)+(SELECT COALESCE(sum(amount),0) FROM expense.expense_allocations WHERE payment_line_id=NEW.id)) THEN
  RAISE EXCEPTION 'Parent cap below existing allocations or returns';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER parent_cap BEFORE UPDATE OF amount ON finance.payment_lines FOR EACH ROW EXECUTE FUNCTION system.guard_payment_lines_cap();

CREATE FUNCTION system.guard_sales_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.total < OLD.total AND NEW.total < ((SELECT COALESCE(sum(amount),0) FROM customer.customer_allocations WHERE sale_id=NEW.id)) THEN
  RAISE EXCEPTION 'Parent cap below existing allocations or returns';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER parent_cap BEFORE UPDATE OF total ON sales.sales FOR EACH ROW EXECUTE FUNCTION system.guard_sales_cap();

CREATE FUNCTION system.guard_supplier_invoices_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.total < OLD.total AND NEW.total < ((SELECT COALESCE(sum(amount),0) FROM purchase.supplier_allocations WHERE invoice_id=NEW.id)) THEN
  RAISE EXCEPTION 'Parent cap below existing allocations or returns';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER parent_cap BEFORE UPDATE OF total ON purchase.supplier_invoices FOR EACH ROW EXECUTE FUNCTION system.guard_supplier_invoices_cap();

CREATE FUNCTION system.guard_expenses_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.total < OLD.total AND NEW.total < ((SELECT COALESCE(sum(amount),0) FROM expense.expense_allocations WHERE expense_id=NEW.id)) THEN
  RAISE EXCEPTION 'Parent cap below existing allocations or returns';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER parent_cap BEFORE UPDATE OF total ON expense.expenses FOR EACH ROW EXECUTE FUNCTION system.guard_expenses_cap();

CREATE FUNCTION system.guard_sale_items_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.quantity < OLD.quantity AND NEW.quantity < ((SELECT COALESCE(sum(quantity),0) FROM returns.return_items WHERE sale_item_id=NEW.id)) THEN
  RAISE EXCEPTION 'Parent cap below existing allocations or returns';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER parent_cap BEFORE UPDATE OF quantity ON sales.sale_items FOR EACH ROW EXECUTE FUNCTION system.guard_sale_items_cap();

CREATE FUNCTION system.guard_receipt_items_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.quantity < OLD.quantity AND NEW.quantity < ((SELECT COALESCE(sum(quantity),0) FROM purchase.purchase_return_items WHERE receipt_item_id=NEW.id)) THEN
  RAISE EXCEPTION 'Parent cap below existing allocations or returns';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER parent_cap BEFORE UPDATE OF quantity ON purchase.receipt_items FOR EACH ROW EXECUTE FUNCTION system.guard_receipt_items_cap();
COMMIT;
