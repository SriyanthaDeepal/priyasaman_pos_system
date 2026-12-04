
import { useRef, useState } from "react";
import SettingsPage, { defaultPOSTheme } from "../../modules/settings/SettingsPage";
import type { POSTheme } from "../../modules/settings/SettingsPage";
import "./theme.css";
import { defaultPOSBranding } from "../../modules/settings/posBranding";
import type { POSBranding } from "../../modules/settings/posBranding";
import InventoryPage, { initialInventory } from "../../modules/inventory/InventoryPage";
import type { InventoryProduct, InventoryView } from "../../modules/inventory/InventoryPage";
import type { ReactNode } from "react";

import { Alert, Box, Dialog, DialogTitle, DialogContent, DialogActions, Button } from "@mui/material";

import Sidebar from "./Sidebar";
import type { SidebarPage } from "./Sidebar";

import Header from "./Header";
import FeedbackSnackbar from "../../components/common/FeedbackSnackbar";

import POSPage from "../../modules/pos/POSPage";
import ProductsPage from "../../modules/products/ProductsPage";
import PurchasesPage from "../../modules/purchases/PurchasesPage";
import SuppliersPage from "../../modules/suppliers/SuppliersPage";
import CustomersPage from "../../modules/customers/CustomersPage";
import CashExpensesPage from "../../modules/cash/CashExpensesPage";
import ReportsPage from "../../modules/reports/ReportsPage";
import SalesPage from "../../modules/sales/SalesPage";
import ReturnExchangePage from "../../modules/sales/ReturnExchangePage";
import type { ExchangeSale } from "../../modules/sales/ReturnExchangePage";
import { RetailSales, RetailSummary } from "../../RetailRecords";
import RetailContacts from "../../RetailContacts";
import RetailInventory from "../../RetailInventory";
import RetailProducts from "../../RetailProducts";
import RetailPurchases from "../../RetailPurchases";
import RetailExpenses from "../../RetailExpenses";
import RetailSettings from "../../RetailSettings";

interface MainLayoutProps {
  children: ReactNode | ((navigate: (path: string) => void, language: "EN" | "SI") => ReactNode);
  onLiveDashboard?: () => void;
  retail?: { token: string; cashSessionId?: string };
}

export default function MainLayout({
  children,
  retail,
  onLiveDashboard,
}: MainLayoutProps) {
  /* ==========================================
     ACTIVE PAGE
     ========================================== */

  const [language, setLanguage] = useState<"EN" | "SI">(() => { try { return localStorage.getItem("pos-language") === "SI" ? "SI" : "EN"; } catch { return "EN"; } });
  const changeLanguage = (value: "EN" | "SI") => { setLanguage(value); try { localStorage.setItem("pos-language", value); } catch { /* storage unavailable */ } };
  const [theme, setTheme] = useState<POSTheme>(() => {
    try {
      // Restore the original POS palette once after the theme migration.
      // Subsequent user selections remain saved normally.
      const versionKey = "priyasaman-pos-theme-version";
      if (window.localStorage.getItem(versionKey) !== "original-v3") {
        window.localStorage.removeItem("priyasaman-pos-theme");
        window.localStorage.setItem(versionKey, "original-v3");
        return defaultPOSTheme;
      }
      const saved = window.localStorage.getItem("priyasaman-pos-theme");
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && "primary" in parsed && "accent" in parsed) {
          const value = parsed as POSTheme;
          if (/^#[0-9a-fA-F]{6}$/.test(value.primary) && /^#[0-9a-fA-F]{6}$/.test(value.accent)) return value;
        }
      }
    } catch { /* Use default theme when local storage is unavailable. */ }
    return defaultPOSTheme;
  });
  const [previewTheme, setPreviewTheme] = useState<POSTheme | null>(null);
  const appliedTheme = previewTheme ?? theme;
  const saveTheme = (value: POSTheme) => {
    setPreviewTheme(null);
    setTheme(value);
    try { window.localStorage.setItem("priyasaman-pos-theme", JSON.stringify(value)); } catch { /* Continue with in-memory theme. */ }
  };
  const [branding, setBranding] = useState<POSBranding>(() => {
    try {
      const stored = window.localStorage.getItem("priyasaman-pos-branding");
      if (stored) {
        const value: unknown = JSON.parse(stored);
        if (value && typeof value === "object" && "displayName" in value && "businessType" in value && "icon" in value) {
          const parsed = value as POSBranding;
          if (typeof parsed.displayName === "string" && parsed.displayName.trim() && parsed.displayName.length <= 48 &&
              typeof parsed.businessType === "string" && typeof parsed.icon === "string") return parsed;
        }
      }
    } catch { /* Use original branding. */ }
    return defaultPOSBranding;
  });
  const [previewBranding, setPreviewBranding] = useState<POSBranding | null>(null);
  const appliedBranding = previewBranding ?? branding;
  const saveBranding = (value: POSBranding) => {
    setBranding(value);
    setPreviewBranding(null);
    try { window.localStorage.setItem("priyasaman-pos-branding", JSON.stringify(value)); } catch { /* In-memory branding remains active. */ }
  };
  const [quickAction, setQuickAction] = useState<"add-product" | "new-purchase" | "add-customer" | null>(null);
  const [inventoryProducts, setInventoryProducts] = useState<InventoryProduct[]>(initialInventory);
  const [activePage, setActivePage] =
    useState<SidebarPage>("dashboard");

  /* ==========================================
     MOBILE SIDEBAR
     ========================================== */

  const [returnInvoice, setReturnInvoice] = useState<ExchangeSale | null>(null);
  const [invoiceScanRequested, setInvoiceScanRequested] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [returnedInvoices, setReturnedInvoices] = useState<string[]>([]);
  const [mobileSidebarOpen, setMobileSidebarOpen] =
    useState(false);

  /* ==========================================
     NAVIGATION HANDLER
     ========================================== */

  const billingRef = useRef<{hasBill:()=>boolean;hold:()=>Promise<boolean>;discard:()=>void}|null>(null);
  const [posVisited,setPosVisited]=useState(false);
  const [pendingPage,setPendingPage]=useState<SidebarPage|null>(null);
  const navigateNow = (page: SidebarPage) => {
    if(page==="pos")setPosVisited(true);
    setQuickAction(null);
    // Inventory opens Stock Overview by default, including its selected submenu state.
    setPreviewTheme(null);
    setPreviewBranding(null);
    setActivePage(page === "inventory" ? "stock-overview" : page);
    setReturnInvoice(null);
    setInvoiceScanRequested(false);
    setMobileSidebarOpen(false);
  };

  const handleNavigate = (page: SidebarPage) => {
    if(activePage==="pos"&&page!=="pos"&&billingRef.current?.hasBill()){setPendingPage(page);return;}
    navigateNow(page);
  };
  const leaveBilling=async(hold:boolean)=>{
    if(!pendingPage)return;
    if(hold && !(await billingRef.current?.hold())) return;
    if(!hold) billingRef.current?.discard();
    navigateNow(pendingPage);
    setPendingPage(null);
  };

  const navigateQuickAction = (path: string) => {
    switch (path) {
      case "/pos":
        handleNavigate("pos");
        break;
      case "/products/new":
        handleNavigate("products");
        setQuickAction("add-product");
        break;
      case "/purchases/new":
        handleNavigate("purchases");
        setQuickAction("new-purchase");
        break;
      case "/inventory/adjustments":
        handleNavigate("stock-adjustments");
        break;
      case "/customers/new":
        handleNavigate("customers");
        setQuickAction("add-customer");
        break;
      case "/sales":
        handleNavigate("sales");
        break;
      case "/products":
        handleNavigate("products");
        break;
      case "/customers":
        handleNavigate("customers");
        break;
      case "/reports":
        handleNavigate("reports");
        break;
      case "/inventory/low-stock":
        handleNavigate("stock-overview");
        break;
      default:
        setFeedback("This shortcut is not available yet.");
    }
  };

  /* ==========================================
     PAGE CONTENT
     ========================================== */

  const [livePage, setLivePage] = useState<SidebarPage | null>(null);
  const renderLivePage = () => {
    if (!retail) return null;
    switch (livePage) {
      case 'inventory': case 'stock-overview': case 'stock-adjustments': case 'stock-transfer': return <RetailInventory token={retail.token} mode={livePage === 'stock-adjustments' ? 'adjustment' : livePage === 'stock-transfer' ? 'transfer' : 'overview'} />;
      case 'products': return <RetailProducts token={retail.token} openNew={quickAction === 'add-product'} />;
      case 'suppliers': return <RetailContacts token={retail.token} kind="suppliers" />;
      case 'customers': return <RetailContacts token={retail.token} kind="customers" openNew={quickAction === 'add-customer'} />;
      case 'settings': return <RetailSettings token={retail.token} />;
      case 'cash-expenses': return <RetailExpenses token={retail.token} />;
      case 'reports': return <RetailSummary token={retail.token} report />;
      case 'purchases': return <RetailPurchases token={retail.token} />;
      case 'sales': return <RetailSales token={retail.token} cashSessionId={retail.cashSessionId} onNewSale={() => { setLivePage(null); handleNavigate('pos'); }} />;
      default: return null;
    }
  };
  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return typeof children === "function" ? children(navigateQuickAction, language) : children;

      case "pos":
        return null;

      case "inventory":
      case "stock-overview":
      case "stock-adjustments":
      case "stock-transfer":
        return <InventoryPage language={language} key={activePage} view={(activePage==="stock-adjustments"?"adjustment":activePage==="stock-transfer"?"transfer":"overview") as InventoryView} onNavigate={view=>handleNavigate(view==="overview"?"stock-overview":view==="adjustment"?"stock-adjustments":"stock-transfer")} products={inventoryProducts} setProducts={setInventoryProducts} onNotice={setFeedback} />;

      case "products":
        return <ProductsPage language={language} key={quickAction === "add-product" ? "quick-add-product" : "products"} openNewOnMount={quickAction === "add-product"} products={inventoryProducts} setProducts={setInventoryProducts} onNotice={setFeedback} />;

      case "suppliers":
        return <SuppliersPage language={language} onNotice={setFeedback} />;

      case "customers":
        return <CustomersPage language={language} key={quickAction === "add-customer" ? "quick-add-customer" : "customers"} openNewOnMount={quickAction === "add-customer"} onNotice={setFeedback} />;

      case "settings":
        return <>
          <SettingsPage language={language} theme={theme} onSave={saveTheme} onPreview={setPreviewTheme} branding={branding} onBrandingPreview={setPreviewBranding} onBrandingSave={saveBranding} />
        </>;

      case "cash-expenses":
        return <CashExpensesPage language={language} />;

      case "reports":
        return <ReportsPage language={language} onNotice={setFeedback} />;

      case "purchases":
        return <PurchasesPage language={language} key={quickAction === "new-purchase" ? "quick-new-purchase" : "purchases"} openNewOnMount={quickAction === "new-purchase"} products={inventoryProducts} onNotice={setFeedback} />;

      case "sales":
        return returnInvoice ? <ReturnExchangePage language={language} sale={returnInvoice} onBack={() => setReturnInvoice(null)} onComplete={() => { setReturnedInvoices(previous => previous.includes(returnInvoice.invoice) ? previous : [...previous, returnInvoice.invoice]); setReturnInvoice(null); setFeedback(language === "SI" ? "ගනුදෙනුව සාර්ථකව අවසන් කළා." : "Return / exchange completed successfully."); }} /> : <SalesPage language={language} key={invoiceScanRequested ? "invoice-scan" : "sales"} initialScanOpen={invoiceScanRequested} returnedInvoices={returnedInvoices} onNewSale={() => handleNavigate("pos")} onReturnRefund={sale => { setInvoiceScanRequested(false); setReturnInvoice(sale); }} />;

      default:
        return typeof children === "function" ? children(navigateQuickAction, language) : children;
    }
  };

  return (
    <Box
      lang={language === "SI" ? "si" : "en"}
      className={`pos-themed-root${appliedTheme.primary === defaultPOSTheme.primary && appliedTheme.accent === defaultPOSTheme.accent && appliedTheme.button === null && appliedTheme.header === null ? " pos-theme-original" : ""}`}
      style={{
        ["--pos-primary" as string]: appliedTheme.primary,
        ["--pos-accent" as string]: appliedTheme.accent,
        ["--pos-button" as string]: appliedTheme.button ?? appliedTheme.accent,
        ["--pos-header" as string]: appliedTheme.header ?? (appliedTheme.primary === defaultPOSTheme.primary ? "#E8F3EC" : `color-mix(in srgb, ${appliedTheme.primary} 11%, white)`),
        ["--pos-soft" as string]: `color-mix(in srgb, ${appliedTheme.primary} 8%, white)`,
      }}
      sx={{
        display: "flex",
        width: "100%",
        height: "100dvh",
        minWidth: 0,
        margin: 0,
        padding: 0,
        overflow: "hidden",
        bgcolor: "#fbfcfe",
      }}
    >
      <FeedbackSnackbar open={Boolean(feedback)} message={feedback} onClose={() => setFeedback("")} />
      <Dialog open={pendingPage!==null} onClose={()=>setPendingPage(null)} fullWidth maxWidth="xs">
        <DialogTitle>{language==="SI"?"අවසන් නොකළ බිල්පතක්":"Unfinished bill"}</DialogTitle>
        <DialogContent>{language==="SI"?"මෙම බිල්පත රඳවා තබන්න, ඉවත් කරන්න හෝ බිල්පත වෙත ආපසු යන්න.":"There is an active bill. Hold it for later, discard it, or return to billing."}</DialogContent>
        <DialogActions sx={{flexWrap:"wrap"}}>
          <Button onClick={()=>setPendingPage(null)}>{language==="SI"?"ආපසු යන්න":"Stay"}</Button>
          <Button color="error" onClick={()=>leaveBilling(false)}>{language==="SI"?"ඉවත් කරන්න":"Discard bill"}</Button>
          <Button variant="contained" color="success" onClick={()=>leaveBilling(true)}>{language==="SI"?"රඳවා තබන්න":"Hold bill"}</Button>
        </DialogActions>
      </Dialog>
      {/* SIDEBAR */}
      <Sidebar
        language={language}
        branding={appliedBranding}
        activePage={activePage}
        onNavigate={handleNavigate}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() =>
          setMobileSidebarOpen(false)
        }
      />

      {/* MAIN CONTENT */}
      <Box
        sx={{
          flex: "1 1 0",
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* HEADER */}
        <Box
          sx={{
            flexShrink: 0,
            width: "100%",
            minWidth: 0,
          }}
        >
          <Header
            language={language}
            onLanguageChange={changeLanguage}
            onMenuClick={() =>
              setMobileSidebarOpen(true)
            }
          />
        </Box>

        {/* PAGE CONTENT */}
        <Box
          component="main"
          sx={{
            position: "relative",
            flex: "1 1 0",
            width: "100%",
            minWidth: 0,
            minHeight: 0,
            margin: 0,
            padding: 0,
            border: 0,
            borderRadius: 0,
            boxShadow: "none",
            bgcolor: "#fbfcfe",
            overflowX: "hidden",
            overflowY: activePage === "products" ? "hidden" : "auto",
            scrollbarWidth: activePage === "settings" || activePage === "dashboard" ? "none" : undefined,
            "&::-webkit-scrollbar": activePage === "settings" || activePage === "dashboard" ? { display: "none" } : undefined,
          }}
        >
          {posVisited && <POSPage language={language} active={activePage==="pos"} billingRef={billingRef} retail={retail} />}
          {retail && activePage !== "pos" && <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => activePage === "dashboard" ? onLiveDashboard?.() : setLivePage(activePage)}>Live operations</Button>}>
            Original interface preview — displayed business data and edits are local, not live. Use Live operations for database transactions.
          </Alert>}
          {retail && activePage !== "pos" ? <Box inert={true}>{renderPage()}</Box> : renderPage()}
          <Dialog open={livePage !== null} onClose={() => setLivePage(null)} fullWidth maxWidth="xl">
            <DialogTitle>Live operations</DialogTitle>
            <DialogContent dividers>{renderLivePage()}</DialogContent>
            <DialogActions><Button onClick={() => setLivePage(null)}>Close</Button></DialogActions>
          </Dialog>

        </Box>
      </Box>
    </Box>
  );
}
