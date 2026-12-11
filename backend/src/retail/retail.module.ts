import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { RetailAuth, RetailAuthController, RetailAuthGuard } from './auth.js';
import { RetailInventory, RetailInventoryController } from './inventory.js';
import { RetailPosting } from './posting.js';
import { RetailCatalog, RetailCatalogController } from './catalog.js';
import { RetailCheckout, RetailCheckoutController } from './checkout.js';
import { RetailCash, RetailCashController } from './cash.js';
import { RetailDayEnd, RetailDayEndController } from './day-end.js';
import { RetailReportDetails, RetailReportDetailsController } from './report-details.js';
import { RetailHeldBills, RetailHeldBillsController } from './held-bills.js';
import {
  RetailContacts,
  RetailCustomersController,
  RetailSuppliersController,
} from './contacts.js';
import {
  RetailReadModels,
  RetailReportsController,
  RetailSalesController,
} from './read-models.js';
import { RetailPurchases, RetailPurchasesController } from './purchases.js';
import { RetailReturns, RetailReturnsController } from './returns.js';
import {
  RetailAdministration,
  RetailEmployeesController,
  RetailSettingsController,
} from './administration.js';
import { RetailImports, RetailImportsController } from './imports.js';
import { RetailPayments, RetailPaymentsController } from './payments.js';
import {
  RetailSupplierInvoices,
  RetailSupplierInvoicesController,
} from './supplier-invoices.js';
import {
  RetailSupplierPayments,
  RetailSupplierPaymentsController,
} from './supplier-payments.js';
import { RetailExpenses, RetailExpensesController } from './expenses.js';
import {
  RetailStockCommands,
  RetailStockCommandsController,
} from './stock-commands.js';
import { RetailExchanges, RetailExchangesController } from './exchanges.js';
import {
  RetailConfiguration,
  RetailConfigurationController,
} from './configuration.js';
import {
  RetailPurchaseReturns,
  RetailPurchaseReturnsController,
} from './purchase-returns.js';

import { RetailAccounting, RetailAccountingController } from './accounting.js';
import { RetailDatabaseErrors } from './database-errors.js';
import {
  RetailProductDetails,
  RetailProductDetailsController,
} from './product-details.js';

import { MobileImageUploadController, MobileImageUpload } from './mobile-image-upload.js';
import { ProductPricingConfigController } from './product-pricing-config.js';

@Module({
  controllers: [
    RetailAuthController,
    RetailInventoryController,
    RetailCatalogController,
    RetailCheckoutController,
    RetailCashController,
    RetailDayEndController,
    RetailReportDetailsController,
    RetailHeldBillsController,
    RetailCustomersController,
    RetailSuppliersController,
    RetailSalesController,
    RetailReportsController,
    RetailPurchasesController,
    RetailReturnsController,
    RetailEmployeesController,
    RetailSettingsController,
    RetailImportsController,
    RetailPaymentsController,
    RetailSupplierInvoicesController,
    RetailSupplierPaymentsController,
    RetailExpensesController,
    RetailStockCommandsController,
    RetailExchangesController,
    RetailConfigurationController,
    RetailPurchaseReturnsController,
    RetailAccountingController,
    RetailProductDetailsController,
    MobileImageUploadController,
    ProductPricingConfigController,
  ],
  providers: [
    RetailAuth,
    RetailAuthGuard,
    RetailInventory,
    RetailPosting,
    RetailCatalog,
    RetailCheckout,
    RetailCash,
    RetailDayEnd,
    RetailReportDetails,
    RetailHeldBills,
    RetailContacts,
    RetailReadModels,
    RetailPurchases,
    RetailReturns,
    RetailAdministration,
    RetailImports,
    RetailPayments,
    RetailSupplierInvoices,
    RetailSupplierPayments,
    RetailExpenses,
    RetailStockCommands,
    RetailExchanges,
    RetailConfiguration,
    RetailPurchaseReturns,
    RetailAccounting,
    RetailProductDetails,
    MobileImageUpload,
    { provide: APP_FILTER, useClass: RetailDatabaseErrors },
  ],
})
export class RetailModule {}
