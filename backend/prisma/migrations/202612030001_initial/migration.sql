CREATE SCHEMA IF NOT EXISTS "core";
CREATE SCHEMA IF NOT EXISTS "auth";
CREATE SCHEMA IF NOT EXISTS "catalog";
CREATE SCHEMA IF NOT EXISTS "inventory";
CREATE SCHEMA IF NOT EXISTS "supplier";
CREATE SCHEMA IF NOT EXISTS "purchase";
CREATE SCHEMA IF NOT EXISTS "customer";
CREATE SCHEMA IF NOT EXISTS "sales";
CREATE SCHEMA IF NOT EXISTS "promotion";
CREATE SCHEMA IF NOT EXISTS "returns";
CREATE SCHEMA IF NOT EXISTS "finance";
CREATE SCHEMA IF NOT EXISTS "expense";
CREATE SCHEMA IF NOT EXISTS "ownership";
CREATE SCHEMA IF NOT EXISTS "accounting";
CREATE SCHEMA IF NOT EXISTS "config";
CREATE SCHEMA IF NOT EXISTS "system";
CREATE TABLE "core"."businesss" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "code" TEXT NOT NULL UNIQUE,
  "legal_name" TEXT NOT NULL,
  "display_name" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "timezone" TEXT NOT NULL
);
CREATE TABLE "core"."branchs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "core"."warehouses" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "core"."terminals" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "core"."business_documents" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "terminal_id" UUID,
  "document_type" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "business_date" DATE NOT NULL,
  "status" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL
);
CREATE TABLE "core"."document_sequences" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "document_type" TEXT NOT NULL,
  "next_number" BIGINT NOT NULL
);
CREATE TABLE "auth"."users" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "username" TEXT NOT NULL UNIQUE,
  "password_hash" TEXT NOT NULL,
  "full_name" TEXT NOT NULL
);
CREATE TABLE "auth"."memberships" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "user_id" UUID NOT NULL
);
CREATE TABLE "auth"."roles" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "auth"."permissions" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "code" TEXT NOT NULL UNIQUE
);
CREATE TABLE "auth"."role_permissions" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL
);
CREATE TABLE "auth"."role_assignments" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "membership_id" UUID NOT NULL,
  "role_id" UUID NOT NULL,
  "branch_id" UUID
);
CREATE TABLE "catalog"."categorys" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "catalog"."units" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "precision" INTEGER NOT NULL
);
CREATE TABLE "catalog"."products" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "category_id" UUID,
  "name" TEXT NOT NULL,
  "description" TEXT
);
CREATE TABLE "catalog"."variants" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "sku" TEXT NOT NULL,
  "base_unit_id" UUID NOT NULL
);
CREATE TABLE "catalog"."product_units" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "variant_id" UUID NOT NULL,
  "unit_id" UUID NOT NULL,
  "conversion" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "catalog"."barcodes" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "product_unit_id" UUID NOT NULL,
  "value" TEXT NOT NULL
);
CREATE TABLE "catalog"."product_translations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "product_id" UUID NOT NULL,
  "language" TEXT NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "catalog"."price_lists" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "catalog"."product_prices" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "product_unit_id" UUID NOT NULL,
  "price_list_id" UUID NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL,
  "effective_from" TIMESTAMPTZ(6) NOT NULL,
  "effective_to" TIMESTAMPTZ(6)
);
CREATE TABLE "catalog"."product_suppliers" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "variant_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "quoted_cost" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "inventory"."stock_balances" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "warehouse_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "reserved" DECIMAL(19, 6) NOT NULL,
  "average_cost" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "inventory"."stock_batchs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "variant_id" UUID NOT NULL,
  "batch_number" TEXT NOT NULL,
  "expiry_date" DATE
);
CREATE TABLE "inventory"."stock_movements" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "batch_id" UUID,
  "quantity_delta" DECIMAL(19, 6) NOT NULL,
  "unit_cost" DECIMAL(19, 6) NOT NULL,
  "total_cost" DECIMAL(19, 4) NOT NULL,
  "movement_type" TEXT NOT NULL
);
CREATE TABLE "inventory"."cost_layers" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "receipt_item_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "remaining_quantity" DECIMAL(19, 6) NOT NULL,
  "original_quantity" DECIMAL(19, 6) NOT NULL,
  "unit_cost" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "inventory"."cost_allocations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "movement_id" UUID NOT NULL,
  "layer_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "inventory"."stock_adjustments" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "reason" TEXT NOT NULL
);
CREATE TABLE "inventory"."stock_adjustment_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "adjustment_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "inventory"."stock_transfers" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "source_id" UUID NOT NULL,
  "destination_id" UUID NOT NULL
);
CREATE TABLE "inventory"."stock_transfer_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "transfer_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "requested" DECIMAL(19, 6) NOT NULL,
  "dispatched" DECIMAL(19, 6) NOT NULL,
  "received" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "inventory"."stock_counts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL
);
CREATE TABLE "inventory"."stock_count_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "count_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "expected" DECIMAL(19, 6) NOT NULL,
  "counted" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "supplier"."suppliers" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "credit_limit" DECIMAL(19, 4) NOT NULL,
  "payment_terms" INTEGER NOT NULL
);
CREATE TABLE "purchase"."purchase_orders" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "expected_date" DATE
);
CREATE TABLE "purchase"."purchase_order_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "order_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "product_unit_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "conversion" DECIMAL(19, 6) NOT NULL,
  "unit_cost" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "purchase"."goods_receipts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "order_id" UUID,
  "supplier_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL
);
CREATE TABLE "purchase"."receipt_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "receipt_id" UUID NOT NULL,
  "order_item_id" UUID,
  "variant_id" UUID NOT NULL,
  "batch_id" UUID,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "rejected_quantity" DECIMAL(19, 6) NOT NULL,
  "unit_cost" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "purchase"."supplier_invoices" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "invoice_number" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "total" DECIMAL(19, 4) NOT NULL,
  "tax" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "purchase"."supplier_invoice_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "invoice_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "unit_cost" DECIMAL(19, 6) NOT NULL,
  "total" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "purchase"."receipt_matchs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "invoice_item_id" UUID NOT NULL,
  "receipt_item_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "purchase"."supplier_allocations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "payment_line_id" UUID NOT NULL,
  "invoice_id" UUID NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "purchase"."purchase_returns" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL
);
CREATE TABLE "purchase"."purchase_return_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "return_id" UUID NOT NULL,
  "receipt_item_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "customer"."customers" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "customer_type" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "credit_limit" DECIMAL(19, 4) NOT NULL,
  "credit_enabled" BOOLEAN NOT NULL
);
CREATE TABLE "customer"."customer_allocations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "payment_line_id" UUID NOT NULL,
  "sale_id" UUID NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "sales"."sales" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "customer_id" UUID,
  "warehouse_id" UUID NOT NULL,
  "cashier_id" UUID NOT NULL,
  "cash_session_id" UUID,
  "subtotal" DECIMAL(19, 4) NOT NULL,
  "discount" DECIMAL(19, 4) NOT NULL,
  "tax" DECIMAL(19, 4) NOT NULL,
  "total" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "sales"."sale_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sale_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "product_unit_id" UUID NOT NULL,
  "name_snapshot" TEXT NOT NULL,
  "barcode_snapshot" TEXT,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "conversion" DECIMAL(19, 6) NOT NULL,
  "unit_price" DECIMAL(19, 4) NOT NULL,
  "unit_cost" DECIMAL(19, 6) NOT NULL,
  "discount" DECIMAL(19, 4) NOT NULL,
  "tax" DECIMAL(19, 4) NOT NULL,
  "total" DECIMAL(19, 4) NOT NULL,
  "total_cost" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "sales"."held_bills" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "terminal_id" UUID NOT NULL,
  "customer_id" UUID,
  "cashier_id" UUID NOT NULL,
  "status" TEXT NOT NULL
);
CREATE TABLE "sales"."held_bill_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "held_bill_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "product_unit_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "price" DECIMAL(19, 4) NOT NULL,
  "discount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "sales"."sale_payments" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sale_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL
);
CREATE TABLE "promotion"."promotions" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "starts_at" TIMESTAMPTZ(6) NOT NULL,
  "ends_at" TIMESTAMPTZ(6) NOT NULL,
  "rules" JSONB NOT NULL
);
CREATE TABLE "promotion"."coupons" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "promotion_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "max_uses" INTEGER NOT NULL
);
CREATE TABLE "promotion"."coupon_redemptions" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "coupon_id" UUID NOT NULL,
  "sale_id" UUID NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "returns"."sales_returns" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "sale_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "total" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "returns"."return_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "return_id" UUID NOT NULL,
  "sale_item_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "refund" DECIMAL(19, 4) NOT NULL,
  "cost" DECIMAL(19, 4) NOT NULL,
  "disposition" TEXT NOT NULL
);
CREATE TABLE "returns"."refunds" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "return_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "returns"."exchanges" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "return_id" UUID NOT NULL,
  "replacement_sale_id" UUID NOT NULL
);
CREATE TABLE "finance"."financial_accounts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "branch_id" UUID,
  "ledger_account_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "account_type" TEXT NOT NULL,
  "currency" TEXT NOT NULL
);
CREATE TABLE "finance"."payments" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "direction" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "total" DECIMAL(19, 4) NOT NULL,
  "status" TEXT NOT NULL
);
CREATE TABLE "finance"."payment_lines" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "payment_id" UUID NOT NULL,
  "account_id" UUID,
  "method" TEXT NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL,
  "tendered" DECIMAL(19, 4),
  "change" DECIMAL(19, 4),
  "reference" TEXT,
  "status" TEXT NOT NULL
);
CREATE TABLE "finance"."cheques" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "payment_line_id" UUID NOT NULL,
  "number" TEXT NOT NULL,
  "bank_name" TEXT NOT NULL,
  "cheque_date" DATE NOT NULL,
  "status" TEXT NOT NULL,
  "cleared_at" TIMESTAMPTZ(6)
);
CREATE TABLE "finance"."cash_registers" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "branch_id" UUID NOT NULL,
  "terminal_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "finance"."cash_sessions" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "register_id" UUID NOT NULL,
  "opened_by" UUID NOT NULL,
  "opened_at" TIMESTAMPTZ(6) NOT NULL,
  "opening_amount" DECIMAL(19, 4) NOT NULL,
  "closed_at" TIMESTAMPTZ(6),
  "status" TEXT NOT NULL
);
CREATE TABLE "finance"."cash_counts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "session_id" UUID NOT NULL,
  "expected" DECIMAL(19, 4) NOT NULL,
  "counted" DECIMAL(19, 4) NOT NULL,
  "count_type" TEXT NOT NULL
);
CREATE TABLE "finance"."cash_denominations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "count_id" UUID NOT NULL,
  "value" DECIMAL(19, 4) NOT NULL,
  "quantity" INTEGER NOT NULL
);
CREATE TABLE "finance"."cash_reconciliations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "session_id" UUID NOT NULL,
  "count_id" UUID NOT NULL,
  "retained" DECIMAL(19, 4) NOT NULL,
  "reason" TEXT
);
CREATE TABLE "finance"."financial_entrys" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "account_id" UUID NOT NULL,
  "document_id" UUID NOT NULL,
  "journal_line_id" UUID NOT NULL,
  "session_id" UUID,
  "amount_delta" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "finance"."bank_accounts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "account_id" UUID NOT NULL,
  "bank_name" TEXT NOT NULL,
  "holder" TEXT NOT NULL,
  "encrypted_number" TEXT NOT NULL,
  "last_four" TEXT NOT NULL
);
CREATE TABLE "finance"."fund_transfers" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "source_id" UUID NOT NULL,
  "destination_id" UUID NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "expense"."expense_categorys" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "ledger_account_id" UUID NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "expense"."expenses" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "category_id" UUID NOT NULL,
  "supplier_id" UUID,
  "description" TEXT NOT NULL,
  "total" DECIMAL(19, 4) NOT NULL,
  "tax" DECIMAL(19, 4) NOT NULL,
  "due_date" DATE
);
CREATE TABLE "expense"."expense_allocations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expense_id" UUID NOT NULL,
  "payment_line_id" UUID NOT NULL,
  "amount" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "ownership"."owners" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "ownership"."family_members" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "owner_id" UUID NOT NULL,
  "customer_id" UUID,
  "name" TEXT NOT NULL
);
CREATE TABLE "ownership"."owner_drawings" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "owner_id" UUID NOT NULL,
  "family_member_id" UUID,
  "drawing_type" TEXT NOT NULL,
  "total_cost" DECIMAL(19, 4) NOT NULL,
  "retail_value" DECIMAL(19, 4) NOT NULL,
  "reason" TEXT NOT NULL
);
CREATE TABLE "ownership"."owner_drawing_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "drawing_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "warehouse_id" UUID NOT NULL,
  "quantity" DECIMAL(19, 6) NOT NULL,
  "unit_cost" DECIMAL(19, 6) NOT NULL
);
CREATE TABLE "ownership"."owner_drawing_payments" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "drawing_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL
);
CREATE TABLE "accounting"."ledger_accounts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "account_type" TEXT NOT NULL
);
CREATE TABLE "accounting"."accounting_policys" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "costing_method" TEXT NOT NULL,
  "reporting_basis" TEXT NOT NULL,
  "effective_from" DATE NOT NULL
);
CREATE TABLE "accounting"."accounting_periods" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "status" TEXT NOT NULL
);
CREATE TABLE "accounting"."journal_entrys" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_id" UUID NOT NULL,
  "period_id" UUID NOT NULL,
  "entry_date" DATE NOT NULL,
  "status" TEXT NOT NULL,
  "description" TEXT NOT NULL
);
CREATE TABLE "accounting"."journal_lines" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "entry_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "customer_id" UUID,
  "supplier_id" UUID,
  "debit" DECIMAL(19, 4) NOT NULL,
  "credit" DECIMAL(19, 4) NOT NULL
);
CREATE TABLE "accounting"."tax_categorys" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "name" TEXT NOT NULL
);
CREATE TABLE "accounting"."tax_rates" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "category_id" UUID NOT NULL,
  "rate" DECIMAL(19, 4) NOT NULL,
  "effective_from" DATE NOT NULL,
  "effective_to" DATE
);
CREATE TABLE "config"."business_settings" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "language" TEXT NOT NULL,
  "branding" JSONB NOT NULL,
  "preferences" JSONB NOT NULL
);
CREATE TABLE "config"."devices" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "terminal_id" UUID NOT NULL,
  "device_type" TEXT NOT NULL,
  "configuration" JSONB NOT NULL
);
CREATE TABLE "system"."audit_logs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "user_id" UUID,
  "document_id" UUID,
  "action" TEXT NOT NULL,
  "details" JSONB NOT NULL
);
CREATE TABLE "system"."sync_outboxs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "document_id" UUID,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL
);
CREATE TABLE "system"."sync_inboxs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "event_id" TEXT NOT NULL UNIQUE,
  "source_device" TEXT NOT NULL,
  "status" TEXT NOT NULL
);
CREATE TABLE "system"."sync_conflicts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "details" JSONB NOT NULL,
  "status" TEXT NOT NULL
);
CREATE TABLE "system"."import_jobs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "filename" TEXT NOT NULL,
  "status" TEXT NOT NULL
);
CREATE TABLE "system"."import_rows" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "job_id" UUID NOT NULL,
  "row_number" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "errors" JSONB
);
CREATE TABLE "system"."managed_files" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "storage_key" TEXT NOT NULL,
  "checksum" TEXT NOT NULL
);
CREATE TABLE "system"."backup_records" (
  "id" UUID NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "business_id" UUID NOT NULL,
  "storage_key" TEXT NOT NULL,
  "checksum" TEXT NOT NULL,
  "status" TEXT NOT NULL
);
ALTER TABLE "core"."branchs" ADD CONSTRAINT "branchs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "branchs_business_id_code_key" ON "core"."branchs" ("business_id", "code");
CREATE INDEX "branchs_business_id_idx" ON "core"."branchs" ("business_id");
ALTER TABLE "core"."warehouses" ADD CONSTRAINT "warehouses_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "core"."warehouses" ADD CONSTRAINT "warehouses_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "warehouses_branch_id_code_key" ON "core"."warehouses" ("branch_id", "code");
CREATE INDEX "warehouses_business_id_idx" ON "core"."warehouses" ("business_id");
CREATE INDEX "warehouses_branch_id_idx" ON "core"."warehouses" ("branch_id");
ALTER TABLE "core"."terminals" ADD CONSTRAINT "terminals_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "core"."terminals" ADD CONSTRAINT "terminals_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "terminals_branch_id_code_key" ON "core"."terminals" ("branch_id", "code");
CREATE INDEX "terminals_business_id_idx" ON "core"."terminals" ("business_id");
CREATE INDEX "terminals_branch_id_idx" ON "core"."terminals" ("branch_id");
ALTER TABLE "core"."business_documents" ADD CONSTRAINT "business_documents_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "core"."business_documents" ADD CONSTRAINT "business_documents_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "core"."business_documents" ADD CONSTRAINT "business_documents_terminal_id_fkey" FOREIGN KEY ("terminal_id") REFERENCES "core"."terminals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "business_documents_business_id_idempotency_key_key" ON "core"."business_documents" ("business_id", "idempotency_key");
CREATE UNIQUE INDEX "business_documents_branch_id_document_type_number_key" ON "core"."business_documents" ("branch_id", "document_type", "number");
CREATE INDEX "business_documents_business_id_idx" ON "core"."business_documents" ("business_id");
CREATE INDEX "business_documents_branch_id_idx" ON "core"."business_documents" ("branch_id");
CREATE INDEX "business_documents_terminal_id_idx" ON "core"."business_documents" ("terminal_id");
ALTER TABLE "core"."document_sequences" ADD CONSTRAINT "document_sequences_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "core"."document_sequences" ADD CONSTRAINT "document_sequences_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "document_sequences_branch_id_document_type_key" ON "core"."document_sequences" ("branch_id", "document_type");
CREATE INDEX "document_sequences_business_id_idx" ON "core"."document_sequences" ("business_id");
CREATE INDEX "document_sequences_branch_id_idx" ON "core"."document_sequences" ("branch_id");
ALTER TABLE "auth"."memberships" ADD CONSTRAINT "memberships_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auth"."memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "memberships_business_id_user_id_key" ON "auth"."memberships" ("business_id", "user_id");
CREATE INDEX "memberships_business_id_idx" ON "auth"."memberships" ("business_id");
CREATE INDEX "memberships_user_id_idx" ON "auth"."memberships" ("user_id");
ALTER TABLE "auth"."roles" ADD CONSTRAINT "roles_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "roles_business_id_code_key" ON "auth"."roles" ("business_id", "code");
CREATE INDEX "roles_business_id_idx" ON "auth"."roles" ("business_id");
ALTER TABLE "auth"."role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "auth"."roles" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auth"."role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "auth"."permissions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "auth"."role_permissions" ("role_id", "permission_id");
CREATE INDEX "role_permissions_role_id_idx" ON "auth"."role_permissions" ("role_id");
CREATE INDEX "role_permissions_permission_id_idx" ON "auth"."role_permissions" ("permission_id");
ALTER TABLE "auth"."role_assignments" ADD CONSTRAINT "role_assignments_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "auth"."memberships" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auth"."role_assignments" ADD CONSTRAINT "role_assignments_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "auth"."roles" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auth"."role_assignments" ADD CONSTRAINT "role_assignments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "role_assignments_membership_id_idx" ON "auth"."role_assignments" ("membership_id");
CREATE INDEX "role_assignments_role_id_idx" ON "auth"."role_assignments" ("role_id");
CREATE INDEX "role_assignments_branch_id_idx" ON "auth"."role_assignments" ("branch_id");
ALTER TABLE "catalog"."categorys" ADD CONSTRAINT "categorys_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "categorys_business_id_idx" ON "catalog"."categorys" ("business_id");
ALTER TABLE "catalog"."units" ADD CONSTRAINT "units_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "units_business_id_idx" ON "catalog"."units" ("business_id");
ALTER TABLE "catalog"."products" ADD CONSTRAINT "products_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog"."products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "catalog"."categorys" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "products_business_id_idx" ON "catalog"."products" ("business_id");
CREATE INDEX "products_category_id_idx" ON "catalog"."products" ("category_id");
ALTER TABLE "catalog"."variants" ADD CONSTRAINT "variants_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog"."variants" ADD CONSTRAINT "variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "catalog"."products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog"."variants" ADD CONSTRAINT "variants_base_unit_id_fkey" FOREIGN KEY ("base_unit_id") REFERENCES "catalog"."units" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "variants_business_id_sku_key" ON "catalog"."variants" ("business_id", "sku");
CREATE INDEX "variants_business_id_idx" ON "catalog"."variants" ("business_id");
CREATE INDEX "variants_product_id_idx" ON "catalog"."variants" ("product_id");
CREATE INDEX "variants_base_unit_id_idx" ON "catalog"."variants" ("base_unit_id");
ALTER TABLE "catalog"."product_units" ADD CONSTRAINT "product_units_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog"."product_units" ADD CONSTRAINT "product_units_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "catalog"."units" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "product_units_variant_id_idx" ON "catalog"."product_units" ("variant_id");
CREATE INDEX "product_units_unit_id_idx" ON "catalog"."product_units" ("unit_id");
ALTER TABLE "catalog"."barcodes" ADD CONSTRAINT "barcodes_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog"."barcodes" ADD CONSTRAINT "barcodes_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "catalog"."product_units" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "barcodes_business_id_value_key" ON "catalog"."barcodes" ("business_id", "value");
CREATE INDEX "barcodes_business_id_idx" ON "catalog"."barcodes" ("business_id");
CREATE INDEX "barcodes_product_unit_id_idx" ON "catalog"."barcodes" ("product_unit_id");
ALTER TABLE "catalog"."product_translations" ADD CONSTRAINT "product_translations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "catalog"."products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "product_translations_product_id_idx" ON "catalog"."product_translations" ("product_id");
ALTER TABLE "catalog"."price_lists" ADD CONSTRAINT "price_lists_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "price_lists_business_id_idx" ON "catalog"."price_lists" ("business_id");
ALTER TABLE "catalog"."product_prices" ADD CONSTRAINT "product_prices_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "catalog"."product_units" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog"."product_prices" ADD CONSTRAINT "product_prices_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "catalog"."price_lists" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "product_prices_product_unit_id_idx" ON "catalog"."product_prices" ("product_unit_id");
CREATE INDEX "product_prices_price_list_id_idx" ON "catalog"."product_prices" ("price_list_id");
ALTER TABLE "catalog"."product_suppliers" ADD CONSTRAINT "product_suppliers_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog"."product_suppliers" ADD CONSTRAINT "product_suppliers_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "supplier"."suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "product_suppliers_variant_id_idx" ON "catalog"."product_suppliers" ("variant_id");
CREATE INDEX "product_suppliers_supplier_id_idx" ON "catalog"."product_suppliers" ("supplier_id");
ALTER TABLE "inventory"."stock_balances" ADD CONSTRAINT "stock_balances_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_balances" ADD CONSTRAINT "stock_balances_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "stock_balances_warehouse_id_variant_id_key" ON "inventory"."stock_balances" ("warehouse_id", "variant_id");
CREATE INDEX "stock_balances_warehouse_id_idx" ON "inventory"."stock_balances" ("warehouse_id");
CREATE INDEX "stock_balances_variant_id_idx" ON "inventory"."stock_balances" ("variant_id");
ALTER TABLE "inventory"."stock_batchs" ADD CONSTRAINT "stock_batchs_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_batchs_variant_id_idx" ON "inventory"."stock_batchs" ("variant_id");
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "inventory"."stock_batchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_movements_document_id_idx" ON "inventory"."stock_movements" ("document_id");
CREATE INDEX "stock_movements_warehouse_id_idx" ON "inventory"."stock_movements" ("warehouse_id");
CREATE INDEX "stock_movements_variant_id_idx" ON "inventory"."stock_movements" ("variant_id");
CREATE INDEX "stock_movements_batch_id_idx" ON "inventory"."stock_movements" ("batch_id");
ALTER TABLE "inventory"."cost_layers" ADD CONSTRAINT "cost_layers_receipt_item_id_fkey" FOREIGN KEY ("receipt_item_id") REFERENCES "purchase"."receipt_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."cost_layers" ADD CONSTRAINT "cost_layers_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."cost_layers" ADD CONSTRAINT "cost_layers_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cost_layers_receipt_item_id_idx" ON "inventory"."cost_layers" ("receipt_item_id");
CREATE INDEX "cost_layers_variant_id_idx" ON "inventory"."cost_layers" ("variant_id");
CREATE INDEX "cost_layers_warehouse_id_idx" ON "inventory"."cost_layers" ("warehouse_id");
ALTER TABLE "inventory"."cost_allocations" ADD CONSTRAINT "cost_allocations_movement_id_fkey" FOREIGN KEY ("movement_id") REFERENCES "inventory"."stock_movements" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."cost_allocations" ADD CONSTRAINT "cost_allocations_layer_id_fkey" FOREIGN KEY ("layer_id") REFERENCES "inventory"."cost_layers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cost_allocations_movement_id_idx" ON "inventory"."cost_allocations" ("movement_id");
CREATE INDEX "cost_allocations_layer_id_idx" ON "inventory"."cost_allocations" ("layer_id");
ALTER TABLE "inventory"."stock_adjustments" ADD CONSTRAINT "stock_adjustments_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_adjustments" ADD CONSTRAINT "stock_adjustments_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_adjustments_document_id_idx" ON "inventory"."stock_adjustments" ("document_id");
CREATE INDEX "stock_adjustments_warehouse_id_idx" ON "inventory"."stock_adjustments" ("warehouse_id");
ALTER TABLE "inventory"."stock_adjustment_items" ADD CONSTRAINT "stock_adjustment_items_adjustment_id_fkey" FOREIGN KEY ("adjustment_id") REFERENCES "inventory"."stock_adjustments" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_adjustment_items" ADD CONSTRAINT "stock_adjustment_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_adjustment_items_adjustment_id_idx" ON "inventory"."stock_adjustment_items" ("adjustment_id");
CREATE INDEX "stock_adjustment_items_variant_id_idx" ON "inventory"."stock_adjustment_items" ("variant_id");
ALTER TABLE "inventory"."stock_transfers" ADD CONSTRAINT "stock_transfers_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_transfers" ADD CONSTRAINT "stock_transfers_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_transfers" ADD CONSTRAINT "stock_transfers_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_transfers_document_id_idx" ON "inventory"."stock_transfers" ("document_id");
CREATE INDEX "stock_transfers_source_id_idx" ON "inventory"."stock_transfers" ("source_id");
CREATE INDEX "stock_transfers_destination_id_idx" ON "inventory"."stock_transfers" ("destination_id");
ALTER TABLE "inventory"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "inventory"."stock_transfers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_transfer_items_transfer_id_idx" ON "inventory"."stock_transfer_items" ("transfer_id");
CREATE INDEX "stock_transfer_items_variant_id_idx" ON "inventory"."stock_transfer_items" ("variant_id");
ALTER TABLE "inventory"."stock_counts" ADD CONSTRAINT "stock_counts_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_counts" ADD CONSTRAINT "stock_counts_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_counts_document_id_idx" ON "inventory"."stock_counts" ("document_id");
CREATE INDEX "stock_counts_warehouse_id_idx" ON "inventory"."stock_counts" ("warehouse_id");
ALTER TABLE "inventory"."stock_count_items" ADD CONSTRAINT "stock_count_items_count_id_fkey" FOREIGN KEY ("count_id") REFERENCES "inventory"."stock_counts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory"."stock_count_items" ADD CONSTRAINT "stock_count_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "stock_count_items_count_id_idx" ON "inventory"."stock_count_items" ("count_id");
CREATE INDEX "stock_count_items_variant_id_idx" ON "inventory"."stock_count_items" ("variant_id");
ALTER TABLE "supplier"."suppliers" ADD CONSTRAINT "suppliers_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "suppliers_business_id_code_key" ON "supplier"."suppliers" ("business_id", "code");
CREATE INDEX "suppliers_business_id_idx" ON "supplier"."suppliers" ("business_id");
ALTER TABLE "purchase"."purchase_orders" ADD CONSTRAINT "purchase_orders_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "supplier"."suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."purchase_orders" ADD CONSTRAINT "purchase_orders_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "purchase_orders_document_id_idx" ON "purchase"."purchase_orders" ("document_id");
CREATE INDEX "purchase_orders_supplier_id_idx" ON "purchase"."purchase_orders" ("supplier_id");
CREATE INDEX "purchase_orders_warehouse_id_idx" ON "purchase"."purchase_orders" ("warehouse_id");
ALTER TABLE "purchase"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "purchase"."purchase_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "catalog"."product_units" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "purchase_order_items_order_id_idx" ON "purchase"."purchase_order_items" ("order_id");
CREATE INDEX "purchase_order_items_variant_id_idx" ON "purchase"."purchase_order_items" ("variant_id");
CREATE INDEX "purchase_order_items_product_unit_id_idx" ON "purchase"."purchase_order_items" ("product_unit_id");
ALTER TABLE "purchase"."goods_receipts" ADD CONSTRAINT "goods_receipts_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."goods_receipts" ADD CONSTRAINT "goods_receipts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "purchase"."purchase_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."goods_receipts" ADD CONSTRAINT "goods_receipts_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "supplier"."suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."goods_receipts" ADD CONSTRAINT "goods_receipts_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "goods_receipts_document_id_idx" ON "purchase"."goods_receipts" ("document_id");
CREATE INDEX "goods_receipts_order_id_idx" ON "purchase"."goods_receipts" ("order_id");
CREATE INDEX "goods_receipts_supplier_id_idx" ON "purchase"."goods_receipts" ("supplier_id");
CREATE INDEX "goods_receipts_warehouse_id_idx" ON "purchase"."goods_receipts" ("warehouse_id");
ALTER TABLE "purchase"."receipt_items" ADD CONSTRAINT "receipt_items_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "purchase"."goods_receipts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."receipt_items" ADD CONSTRAINT "receipt_items_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "purchase"."purchase_order_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."receipt_items" ADD CONSTRAINT "receipt_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."receipt_items" ADD CONSTRAINT "receipt_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "inventory"."stock_batchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "receipt_items_receipt_id_idx" ON "purchase"."receipt_items" ("receipt_id");
CREATE INDEX "receipt_items_order_item_id_idx" ON "purchase"."receipt_items" ("order_item_id");
CREATE INDEX "receipt_items_variant_id_idx" ON "purchase"."receipt_items" ("variant_id");
CREATE INDEX "receipt_items_batch_id_idx" ON "purchase"."receipt_items" ("batch_id");
ALTER TABLE "purchase"."supplier_invoices" ADD CONSTRAINT "supplier_invoices_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."supplier_invoices" ADD CONSTRAINT "supplier_invoices_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "supplier"."suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "supplier_invoices_document_id_idx" ON "purchase"."supplier_invoices" ("document_id");
CREATE INDEX "supplier_invoices_supplier_id_idx" ON "purchase"."supplier_invoices" ("supplier_id");
ALTER TABLE "purchase"."supplier_invoice_items" ADD CONSTRAINT "supplier_invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "purchase"."supplier_invoices" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."supplier_invoice_items" ADD CONSTRAINT "supplier_invoice_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "supplier_invoice_items_invoice_id_idx" ON "purchase"."supplier_invoice_items" ("invoice_id");
CREATE INDEX "supplier_invoice_items_variant_id_idx" ON "purchase"."supplier_invoice_items" ("variant_id");
ALTER TABLE "purchase"."receipt_matchs" ADD CONSTRAINT "receipt_matchs_invoice_item_id_fkey" FOREIGN KEY ("invoice_item_id") REFERENCES "purchase"."supplier_invoice_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."receipt_matchs" ADD CONSTRAINT "receipt_matchs_receipt_item_id_fkey" FOREIGN KEY ("receipt_item_id") REFERENCES "purchase"."receipt_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "receipt_matchs_invoice_item_id_idx" ON "purchase"."receipt_matchs" ("invoice_item_id");
CREATE INDEX "receipt_matchs_receipt_item_id_idx" ON "purchase"."receipt_matchs" ("receipt_item_id");
ALTER TABLE "purchase"."supplier_allocations" ADD CONSTRAINT "supplier_allocations_payment_line_id_fkey" FOREIGN KEY ("payment_line_id") REFERENCES "finance"."payment_lines" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."supplier_allocations" ADD CONSTRAINT "supplier_allocations_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "purchase"."supplier_invoices" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "supplier_allocations_payment_line_id_idx" ON "purchase"."supplier_allocations" ("payment_line_id");
CREATE INDEX "supplier_allocations_invoice_id_idx" ON "purchase"."supplier_allocations" ("invoice_id");
ALTER TABLE "purchase"."purchase_returns" ADD CONSTRAINT "purchase_returns_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."purchase_returns" ADD CONSTRAINT "purchase_returns_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "supplier"."suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."purchase_returns" ADD CONSTRAINT "purchase_returns_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "purchase_returns_document_id_idx" ON "purchase"."purchase_returns" ("document_id");
CREATE INDEX "purchase_returns_supplier_id_idx" ON "purchase"."purchase_returns" ("supplier_id");
CREATE INDEX "purchase_returns_warehouse_id_idx" ON "purchase"."purchase_returns" ("warehouse_id");
ALTER TABLE "purchase"."purchase_return_items" ADD CONSTRAINT "purchase_return_items_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "purchase"."purchase_returns" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase"."purchase_return_items" ADD CONSTRAINT "purchase_return_items_receipt_item_id_fkey" FOREIGN KEY ("receipt_item_id") REFERENCES "purchase"."receipt_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "purchase_return_items_return_id_idx" ON "purchase"."purchase_return_items" ("return_id");
CREATE INDEX "purchase_return_items_receipt_item_id_idx" ON "purchase"."purchase_return_items" ("receipt_item_id");
ALTER TABLE "customer"."customers" ADD CONSTRAINT "customers_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "customers_business_id_code_key" ON "customer"."customers" ("business_id", "code");
CREATE INDEX "customers_business_id_idx" ON "customer"."customers" ("business_id");
ALTER TABLE "customer"."customer_allocations" ADD CONSTRAINT "customer_allocations_payment_line_id_fkey" FOREIGN KEY ("payment_line_id") REFERENCES "finance"."payment_lines" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "customer"."customer_allocations" ADD CONSTRAINT "customer_allocations_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"."sales" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "customer_allocations_payment_line_id_idx" ON "customer"."customer_allocations" ("payment_line_id");
CREATE INDEX "customer_allocations_sale_id_idx" ON "customer"."customer_allocations" ("sale_id");
ALTER TABLE "sales"."sales" ADD CONSTRAINT "sales_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."sales" ADD CONSTRAINT "sales_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"."customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."sales" ADD CONSTRAINT "sales_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."sales" ADD CONSTRAINT "sales_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "auth"."users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."sales" ADD CONSTRAINT "sales_cash_session_id_fkey" FOREIGN KEY ("cash_session_id") REFERENCES "finance"."cash_sessions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sales_document_id_idx" ON "sales"."sales" ("document_id");
CREATE INDEX "sales_customer_id_idx" ON "sales"."sales" ("customer_id");
CREATE INDEX "sales_warehouse_id_idx" ON "sales"."sales" ("warehouse_id");
CREATE INDEX "sales_cashier_id_idx" ON "sales"."sales" ("cashier_id");
CREATE INDEX "sales_cash_session_id_idx" ON "sales"."sales" ("cash_session_id");
ALTER TABLE "sales"."sale_items" ADD CONSTRAINT "sale_items_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"."sales" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."sale_items" ADD CONSTRAINT "sale_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."sale_items" ADD CONSTRAINT "sale_items_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "catalog"."product_units" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sale_items_sale_id_idx" ON "sales"."sale_items" ("sale_id");
CREATE INDEX "sale_items_variant_id_idx" ON "sales"."sale_items" ("variant_id");
CREATE INDEX "sale_items_product_unit_id_idx" ON "sales"."sale_items" ("product_unit_id");
ALTER TABLE "sales"."held_bills" ADD CONSTRAINT "held_bills_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."held_bills" ADD CONSTRAINT "held_bills_terminal_id_fkey" FOREIGN KEY ("terminal_id") REFERENCES "core"."terminals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."held_bills" ADD CONSTRAINT "held_bills_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"."customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."held_bills" ADD CONSTRAINT "held_bills_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "auth"."users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "held_bills_business_id_idx" ON "sales"."held_bills" ("business_id");
CREATE INDEX "held_bills_terminal_id_idx" ON "sales"."held_bills" ("terminal_id");
CREATE INDEX "held_bills_customer_id_idx" ON "sales"."held_bills" ("customer_id");
CREATE INDEX "held_bills_cashier_id_idx" ON "sales"."held_bills" ("cashier_id");
ALTER TABLE "sales"."held_bill_items" ADD CONSTRAINT "held_bill_items_held_bill_id_fkey" FOREIGN KEY ("held_bill_id") REFERENCES "sales"."held_bills" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."held_bill_items" ADD CONSTRAINT "held_bill_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."held_bill_items" ADD CONSTRAINT "held_bill_items_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "catalog"."product_units" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "held_bill_items_held_bill_id_idx" ON "sales"."held_bill_items" ("held_bill_id");
CREATE INDEX "held_bill_items_variant_id_idx" ON "sales"."held_bill_items" ("variant_id");
CREATE INDEX "held_bill_items_product_unit_id_idx" ON "sales"."held_bill_items" ("product_unit_id");
ALTER TABLE "sales"."sale_payments" ADD CONSTRAINT "sale_payments_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"."sales" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales"."sale_payments" ADD CONSTRAINT "sale_payments_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "finance"."payments" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sale_payments_sale_id_idx" ON "sales"."sale_payments" ("sale_id");
CREATE INDEX "sale_payments_payment_id_idx" ON "sales"."sale_payments" ("payment_id");
ALTER TABLE "promotion"."promotions" ADD CONSTRAINT "promotions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "promotions_business_id_idx" ON "promotion"."promotions" ("business_id");
ALTER TABLE "promotion"."coupons" ADD CONSTRAINT "coupons_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotion"."promotions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "coupons_promotion_id_idx" ON "promotion"."coupons" ("promotion_id");
ALTER TABLE "promotion"."coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "promotion"."coupons" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotion"."coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"."sales" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "coupon_redemptions_coupon_id_idx" ON "promotion"."coupon_redemptions" ("coupon_id");
CREATE INDEX "coupon_redemptions_sale_id_idx" ON "promotion"."coupon_redemptions" ("sale_id");
ALTER TABLE "returns"."sales_returns" ADD CONSTRAINT "sales_returns_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "returns"."sales_returns" ADD CONSTRAINT "sales_returns_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"."sales" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "returns"."sales_returns" ADD CONSTRAINT "sales_returns_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sales_returns_document_id_idx" ON "returns"."sales_returns" ("document_id");
CREATE INDEX "sales_returns_sale_id_idx" ON "returns"."sales_returns" ("sale_id");
CREATE INDEX "sales_returns_warehouse_id_idx" ON "returns"."sales_returns" ("warehouse_id");
ALTER TABLE "returns"."return_items" ADD CONSTRAINT "return_items_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "returns"."sales_returns" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "returns"."return_items" ADD CONSTRAINT "return_items_sale_item_id_fkey" FOREIGN KEY ("sale_item_id") REFERENCES "sales"."sale_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "return_items_return_id_idx" ON "returns"."return_items" ("return_id");
CREATE INDEX "return_items_sale_item_id_idx" ON "returns"."return_items" ("sale_item_id");
ALTER TABLE "returns"."refunds" ADD CONSTRAINT "refunds_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "returns"."sales_returns" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "returns"."refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "finance"."payments" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "refunds_return_id_idx" ON "returns"."refunds" ("return_id");
CREATE INDEX "refunds_payment_id_idx" ON "returns"."refunds" ("payment_id");
ALTER TABLE "returns"."exchanges" ADD CONSTRAINT "exchanges_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "returns"."sales_returns" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "returns"."exchanges" ADD CONSTRAINT "exchanges_replacement_sale_id_fkey" FOREIGN KEY ("replacement_sale_id") REFERENCES "sales"."sales" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "exchanges_return_id_idx" ON "returns"."exchanges" ("return_id");
CREATE INDEX "exchanges_replacement_sale_id_idx" ON "returns"."exchanges" ("replacement_sale_id");
ALTER TABLE "finance"."financial_accounts" ADD CONSTRAINT "financial_accounts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."financial_accounts" ADD CONSTRAINT "financial_accounts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."financial_accounts" ADD CONSTRAINT "financial_accounts_ledger_account_id_fkey" FOREIGN KEY ("ledger_account_id") REFERENCES "accounting"."ledger_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "financial_accounts_business_id_idx" ON "finance"."financial_accounts" ("business_id");
CREATE INDEX "financial_accounts_branch_id_idx" ON "finance"."financial_accounts" ("branch_id");
CREATE INDEX "financial_accounts_ledger_account_id_idx" ON "finance"."financial_accounts" ("ledger_account_id");
ALTER TABLE "finance"."payments" ADD CONSTRAINT "payments_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "payments_document_id_idx" ON "finance"."payments" ("document_id");
ALTER TABLE "finance"."payment_lines" ADD CONSTRAINT "payment_lines_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "finance"."payments" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."payment_lines" ADD CONSTRAINT "payment_lines_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "finance"."financial_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "payment_lines_payment_id_idx" ON "finance"."payment_lines" ("payment_id");
CREATE INDEX "payment_lines_account_id_idx" ON "finance"."payment_lines" ("account_id");
ALTER TABLE "finance"."cheques" ADD CONSTRAINT "cheques_payment_line_id_fkey" FOREIGN KEY ("payment_line_id") REFERENCES "finance"."payment_lines" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cheques_payment_line_id_idx" ON "finance"."cheques" ("payment_line_id");
ALTER TABLE "finance"."cash_registers" ADD CONSTRAINT "cash_registers_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branchs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."cash_registers" ADD CONSTRAINT "cash_registers_terminal_id_fkey" FOREIGN KEY ("terminal_id") REFERENCES "core"."terminals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."cash_registers" ADD CONSTRAINT "cash_registers_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "finance"."financial_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cash_registers_branch_id_idx" ON "finance"."cash_registers" ("branch_id");
CREATE INDEX "cash_registers_terminal_id_idx" ON "finance"."cash_registers" ("terminal_id");
CREATE INDEX "cash_registers_account_id_idx" ON "finance"."cash_registers" ("account_id");
ALTER TABLE "finance"."cash_sessions" ADD CONSTRAINT "cash_sessions_register_id_fkey" FOREIGN KEY ("register_id") REFERENCES "finance"."cash_registers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."cash_sessions" ADD CONSTRAINT "cash_sessions_opened_by_fkey" FOREIGN KEY ("opened_by") REFERENCES "auth"."users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cash_sessions_register_id_idx" ON "finance"."cash_sessions" ("register_id");
CREATE INDEX "cash_sessions_opened_by_idx" ON "finance"."cash_sessions" ("opened_by");
ALTER TABLE "finance"."cash_counts" ADD CONSTRAINT "cash_counts_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "finance"."cash_sessions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cash_counts_session_id_idx" ON "finance"."cash_counts" ("session_id");
ALTER TABLE "finance"."cash_denominations" ADD CONSTRAINT "cash_denominations_count_id_fkey" FOREIGN KEY ("count_id") REFERENCES "finance"."cash_counts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cash_denominations_count_id_idx" ON "finance"."cash_denominations" ("count_id");
ALTER TABLE "finance"."cash_reconciliations" ADD CONSTRAINT "cash_reconciliations_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "finance"."cash_sessions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."cash_reconciliations" ADD CONSTRAINT "cash_reconciliations_count_id_fkey" FOREIGN KEY ("count_id") REFERENCES "finance"."cash_counts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "cash_reconciliations_session_id_idx" ON "finance"."cash_reconciliations" ("session_id");
CREATE INDEX "cash_reconciliations_count_id_idx" ON "finance"."cash_reconciliations" ("count_id");
ALTER TABLE "finance"."financial_entrys" ADD CONSTRAINT "financial_entrys_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "finance"."financial_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."financial_entrys" ADD CONSTRAINT "financial_entrys_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."financial_entrys" ADD CONSTRAINT "financial_entrys_journal_line_id_fkey" FOREIGN KEY ("journal_line_id") REFERENCES "accounting"."journal_lines" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."financial_entrys" ADD CONSTRAINT "financial_entrys_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "finance"."cash_sessions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "financial_entrys_account_id_idx" ON "finance"."financial_entrys" ("account_id");
CREATE INDEX "financial_entrys_document_id_idx" ON "finance"."financial_entrys" ("document_id");
CREATE INDEX "financial_entrys_journal_line_id_idx" ON "finance"."financial_entrys" ("journal_line_id");
CREATE INDEX "financial_entrys_session_id_idx" ON "finance"."financial_entrys" ("session_id");
ALTER TABLE "finance"."bank_accounts" ADD CONSTRAINT "bank_accounts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "finance"."financial_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "bank_accounts_account_id_idx" ON "finance"."bank_accounts" ("account_id");
ALTER TABLE "finance"."fund_transfers" ADD CONSTRAINT "fund_transfers_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."fund_transfers" ADD CONSTRAINT "fund_transfers_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "finance"."financial_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance"."fund_transfers" ADD CONSTRAINT "fund_transfers_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "finance"."financial_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "fund_transfers_document_id_idx" ON "finance"."fund_transfers" ("document_id");
CREATE INDEX "fund_transfers_source_id_idx" ON "finance"."fund_transfers" ("source_id");
CREATE INDEX "fund_transfers_destination_id_idx" ON "finance"."fund_transfers" ("destination_id");
ALTER TABLE "expense"."expense_categorys" ADD CONSTRAINT "expense_categorys_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense"."expense_categorys" ADD CONSTRAINT "expense_categorys_ledger_account_id_fkey" FOREIGN KEY ("ledger_account_id") REFERENCES "accounting"."ledger_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "expense_categorys_business_id_idx" ON "expense"."expense_categorys" ("business_id");
CREATE INDEX "expense_categorys_ledger_account_id_idx" ON "expense"."expense_categorys" ("ledger_account_id");
ALTER TABLE "expense"."expenses" ADD CONSTRAINT "expenses_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense"."expenses" ADD CONSTRAINT "expenses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "expense"."expense_categorys" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense"."expenses" ADD CONSTRAINT "expenses_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "supplier"."suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "expenses_document_id_idx" ON "expense"."expenses" ("document_id");
CREATE INDEX "expenses_category_id_idx" ON "expense"."expenses" ("category_id");
CREATE INDEX "expenses_supplier_id_idx" ON "expense"."expenses" ("supplier_id");
ALTER TABLE "expense"."expense_allocations" ADD CONSTRAINT "expense_allocations_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expense"."expenses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense"."expense_allocations" ADD CONSTRAINT "expense_allocations_payment_line_id_fkey" FOREIGN KEY ("payment_line_id") REFERENCES "finance"."payment_lines" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "expense_allocations_expense_id_idx" ON "expense"."expense_allocations" ("expense_id");
CREATE INDEX "expense_allocations_payment_line_id_idx" ON "expense"."expense_allocations" ("payment_line_id");
ALTER TABLE "ownership"."owners" ADD CONSTRAINT "owners_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "owners_business_id_idx" ON "ownership"."owners" ("business_id");
ALTER TABLE "ownership"."family_members" ADD CONSTRAINT "family_members_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "ownership"."owners" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ownership"."family_members" ADD CONSTRAINT "family_members_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"."customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "family_members_owner_id_idx" ON "ownership"."family_members" ("owner_id");
CREATE INDEX "family_members_customer_id_idx" ON "ownership"."family_members" ("customer_id");
ALTER TABLE "ownership"."owner_drawings" ADD CONSTRAINT "owner_drawings_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ownership"."owner_drawings" ADD CONSTRAINT "owner_drawings_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "ownership"."owners" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ownership"."owner_drawings" ADD CONSTRAINT "owner_drawings_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "ownership"."family_members" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "owner_drawings_document_id_idx" ON "ownership"."owner_drawings" ("document_id");
CREATE INDEX "owner_drawings_owner_id_idx" ON "ownership"."owner_drawings" ("owner_id");
CREATE INDEX "owner_drawings_family_member_id_idx" ON "ownership"."owner_drawings" ("family_member_id");
ALTER TABLE "ownership"."owner_drawing_items" ADD CONSTRAINT "owner_drawing_items_drawing_id_fkey" FOREIGN KEY ("drawing_id") REFERENCES "ownership"."owner_drawings" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ownership"."owner_drawing_items" ADD CONSTRAINT "owner_drawing_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "catalog"."variants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ownership"."owner_drawing_items" ADD CONSTRAINT "owner_drawing_items_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "core"."warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "owner_drawing_items_drawing_id_idx" ON "ownership"."owner_drawing_items" ("drawing_id");
CREATE INDEX "owner_drawing_items_variant_id_idx" ON "ownership"."owner_drawing_items" ("variant_id");
CREATE INDEX "owner_drawing_items_warehouse_id_idx" ON "ownership"."owner_drawing_items" ("warehouse_id");
ALTER TABLE "ownership"."owner_drawing_payments" ADD CONSTRAINT "owner_drawing_payments_drawing_id_fkey" FOREIGN KEY ("drawing_id") REFERENCES "ownership"."owner_drawings" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ownership"."owner_drawing_payments" ADD CONSTRAINT "owner_drawing_payments_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "finance"."payments" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "owner_drawing_payments_drawing_id_idx" ON "ownership"."owner_drawing_payments" ("drawing_id");
CREATE INDEX "owner_drawing_payments_payment_id_idx" ON "ownership"."owner_drawing_payments" ("payment_id");
ALTER TABLE "accounting"."ledger_accounts" ADD CONSTRAINT "ledger_accounts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "ledger_accounts_business_id_code_key" ON "accounting"."ledger_accounts" ("business_id", "code");
CREATE INDEX "ledger_accounts_business_id_idx" ON "accounting"."ledger_accounts" ("business_id");
ALTER TABLE "accounting"."accounting_policys" ADD CONSTRAINT "accounting_policys_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "accounting_policys_business_id_idx" ON "accounting"."accounting_policys" ("business_id");
ALTER TABLE "accounting"."accounting_periods" ADD CONSTRAINT "accounting_periods_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "accounting_periods_business_id_idx" ON "accounting"."accounting_periods" ("business_id");
ALTER TABLE "accounting"."journal_entrys" ADD CONSTRAINT "journal_entrys_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "accounting"."journal_entrys" ADD CONSTRAINT "journal_entrys_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "accounting"."accounting_periods" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "journal_entrys_document_id_idx" ON "accounting"."journal_entrys" ("document_id");
CREATE INDEX "journal_entrys_period_id_idx" ON "accounting"."journal_entrys" ("period_id");
ALTER TABLE "accounting"."journal_lines" ADD CONSTRAINT "journal_lines_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "accounting"."journal_entrys" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "accounting"."journal_lines" ADD CONSTRAINT "journal_lines_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounting"."ledger_accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "accounting"."journal_lines" ADD CONSTRAINT "journal_lines_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"."customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "accounting"."journal_lines" ADD CONSTRAINT "journal_lines_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "supplier"."suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "journal_lines_entry_id_idx" ON "accounting"."journal_lines" ("entry_id");
CREATE INDEX "journal_lines_account_id_idx" ON "accounting"."journal_lines" ("account_id");
CREATE INDEX "journal_lines_customer_id_idx" ON "accounting"."journal_lines" ("customer_id");
CREATE INDEX "journal_lines_supplier_id_idx" ON "accounting"."journal_lines" ("supplier_id");
ALTER TABLE "accounting"."tax_categorys" ADD CONSTRAINT "tax_categorys_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "tax_categorys_business_id_idx" ON "accounting"."tax_categorys" ("business_id");
ALTER TABLE "accounting"."tax_rates" ADD CONSTRAINT "tax_rates_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "accounting"."tax_categorys" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "tax_rates_category_id_idx" ON "accounting"."tax_rates" ("category_id");
ALTER TABLE "config"."business_settings" ADD CONSTRAINT "business_settings_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "business_settings_business_id_key" ON "config"."business_settings" ("business_id");
CREATE INDEX "business_settings_business_id_idx" ON "config"."business_settings" ("business_id");
ALTER TABLE "config"."devices" ADD CONSTRAINT "devices_terminal_id_fkey" FOREIGN KEY ("terminal_id") REFERENCES "core"."terminals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "devices_terminal_id_idx" ON "config"."devices" ("terminal_id");
ALTER TABLE "system"."audit_logs" ADD CONSTRAINT "audit_logs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "system"."audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "system"."audit_logs" ADD CONSTRAINT "audit_logs_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "audit_logs_business_id_idx" ON "system"."audit_logs" ("business_id");
CREATE INDEX "audit_logs_user_id_idx" ON "system"."audit_logs" ("user_id");
CREATE INDEX "audit_logs_document_id_idx" ON "system"."audit_logs" ("document_id");
ALTER TABLE "system"."sync_outboxs" ADD CONSTRAINT "sync_outboxs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "system"."sync_outboxs" ADD CONSTRAINT "sync_outboxs_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "core"."business_documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sync_outboxs_business_id_idx" ON "system"."sync_outboxs" ("business_id");
CREATE INDEX "sync_outboxs_document_id_idx" ON "system"."sync_outboxs" ("document_id");
ALTER TABLE "system"."sync_conflicts" ADD CONSTRAINT "sync_conflicts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "sync_conflicts_business_id_idx" ON "system"."sync_conflicts" ("business_id");
ALTER TABLE "system"."import_jobs" ADD CONSTRAINT "import_jobs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "import_jobs_business_id_idx" ON "system"."import_jobs" ("business_id");
ALTER TABLE "system"."import_rows" ADD CONSTRAINT "import_rows_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "system"."import_jobs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "import_rows_job_id_idx" ON "system"."import_rows" ("job_id");
ALTER TABLE "system"."managed_files" ADD CONSTRAINT "managed_files_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "managed_files_business_id_idx" ON "system"."managed_files" ("business_id");
ALTER TABLE "system"."backup_records" ADD CONSTRAINT "backup_records_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "core"."businesss" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "backup_records_business_id_idx" ON "system"."backup_records" ("business_id");
