import {useGlobalShortcuts,visibleElement,scanEvent,scannerOpenEvent,type Shortcut} from "./globalShortcuts";
import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import {allProductBarcodes} from "../../modules/products/sellingUnits";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defaultPOSTheme, type POSTheme } from "../../modules/settings/posTheme";
import "./theme.css";
import "../../modules/pos/pos.css";
import { defaultPOSBranding, iconForBusinessType } from "../../modules/settings/posBranding";
import type { POSBranding } from "../../modules/settings/posBranding";
import { loadBusinessProfile } from "../../modules/settings/businessProfile";
import type { StockEditorNavigation, InventoryProduct, InventoryView, StockOperation } from "../../modules/inventory/InventoryPage";
import type { ReactNode } from "react";

import { Alert, Box, Dialog, DialogTitle, DialogContent, DialogActions, Button } from "@mui/material";
import { ReceiptLongOutlined, ArrowBackOutlined, DeleteOutlined, Pause, InfoOutlined, WarningAmberOutlined, CloseOutlined } from "@mui/icons-material";
import { connectRegisterPrompt, newRequestKey, requestMessage, RetailRequestError, retailRequest, type Catalog, type LoginTerminal, type PostedSale, type Register, type RetailSession } from "../../retailApi";
import { loadProducts, saveProductRows, type ProductData } from "../../modules/products/productApi";
import { toCatalogProduct, type Product } from "../../modules/pos/productCatalog";

import TopNavigation from "./TopNavigation";
import { sidebarPageLabel } from "./Sidebar";
import type { SidebarPage } from "./Sidebar";

import Header from "./Header";
import DesktopWindowControls from "./DesktopWindowControls";
import LoginPage, { loginUsernameKey } from "../../modules/login/LoginPage";
import FeedbackSnackbar from "../../components/common/FeedbackSnackbar";

import type { ProductEditorNavigation } from "../../modules/products/ProductsPage";
import OpenRegisterDialog from "../../modules/cash/OpenRegisterDialog";
import SaleReceiptDialog from "../../modules/sales/SaleReceiptDialog";
import ReceiptPrintDialog from "../../components/common/PrintButton/ReceiptPrintDialog";
import ReceiptPreview from "../../components/common/ReceiptPreview/ReceiptPreview";
import type { ReceiptData } from "../../components/common/ReceiptPreview/receipt-preview-models";
import { readReceiptPrinter, watchReceiptPrinter, type ReceiptPrinterDetection } from "../../modules/settings/receiptPrinter";
import type { ExchangeSale } from "../../modules/sales/ReturnExchangePage";
import { previewKey, previewSession, retailPreviewEnabled } from "../../retailPreview";

// Load the page code only when it is first needed. Keep the shell, device
// monitoring and receipt dispatch eager; these are needed across all pages.
const SettingsPage=lazy(()=>import("../../modules/settings/SettingsPage"));
const InventoryPage=lazy(()=>import("../../modules/inventory/InventoryPage"));
const POSPage=lazy(()=>import("../../modules/pos/POSPage"));
const ProductsPage=lazy(()=>import("../../modules/products/ProductsPage"));
const PurchasesPage=lazy(()=>import("../../modules/purchases/PurchasesPage"));
const SuppliersPage=lazy(()=>import("../../modules/suppliers/SuppliersPage"));
const CustomersPage=lazy(()=>import("../../modules/customers/CustomersPage"));
const CashExpensesPage=lazy(()=>import("../../modules/cash/CashExpensesPage"));
const ReportsPage=lazy(()=>import("../../modules/reports/ReportsPage"));
const SalesPage=lazy(()=>import("../../modules/sales/SalesPage"));
const ReturnExchangePage=lazy(()=>import("../../modules/sales/ReturnExchangePage"));

function PageLoading({language}:{language:"EN"|"SI"}){
  return <Box role="status" sx={{p:2,color:"text.secondary",textAlign:"center"}}>{language==="SI"?"පිටුව පූරණය වෙමින්…":"Loading page…"}</Box>;
}

type AutomaticReceiptJob = {
  id: string; terminalId?: string; language: "EN" | "SI"; businessName: string;
} & ({ kind: "sale"; sale: PostedSale } | { kind: "sample"; data: ReceiptData });

interface MainLayoutProps {
  children: ReactNode | ((navigate: (path: string) => void, language: "EN" | "SI", dashboard: { session: RetailSession; lastSaleId?: string }) => ReactNode);
}

const tabSessionKey = "priyasaman-pos-tab-session";

function readTabSession(): RetailSession | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(tabSessionKey) ?? "null") as Partial<RetailSession> | null;
    if (typeof saved?.token === "string" && typeof saved.fullName === "string" && typeof saved.terminalId === "string") {
      if (!saved.expiresAt || Date.parse(saved.expiresAt) > Date.now()) return saved as RetailSession;
    }
    sessionStorage.removeItem(tabSessionKey);
  } catch { /* Continue with ordinary sign-in if browser storage is unavailable. */ }
}

function storeTabSession(session?: RetailSession) {
  try {
    if (session) sessionStorage.setItem(tabSessionKey, JSON.stringify({
      token: session.token, fullName: session.fullName, terminalId: session.terminalId, expiresAt: session.expiresAt,
    }));
    else sessionStorage.removeItem(tabSessionKey);
  } catch { /* The current session can continue in memory. */ }
}

export default function MainLayout({
  children,
}: MainLayoutProps) {
  /* ==========================================
     ACTIVE PAGE
     ========================================== */

  const [language, setLanguage] = useState<"EN" | "SI">(() => { try { return localStorage.getItem("pos-language") === "SI" ? "SI" : "EN"; } catch { return "EN"; } });
  const changeLanguage = (value: "EN" | "SI") => { setLanguage(value); try { localStorage.setItem("pos-language", value); } catch { /* storage unavailable */ } };
  // MUI dialogs are portalled outside the layout; expose the selected language there too.
  useEffect(() => { document.documentElement.lang = language === "SI" ? "si" : "en"; }, [language]);
  const [theme, setTheme] = useState<POSTheme>(() => {
    try {
      // Restore the original POS palette once after the theme migration.
      // Subsequent user selections remain saved normally.
      const versionKey = previewKey("priyasaman-pos-theme-version");
      if (window.localStorage.getItem(versionKey) !== "original-v3") {
        window.localStorage.removeItem(previewKey("priyasaman-pos-theme"));
        window.localStorage.setItem(versionKey, "original-v3");
        return defaultPOSTheme;
      }
      const saved = window.localStorage.getItem(previewKey("priyasaman-pos-theme"));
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
    try { window.localStorage.setItem(previewKey("priyasaman-pos-theme"), JSON.stringify(value)); } catch { /* Continue with in-memory theme. */ }
  };
  const [branding, setBranding] = useState<POSBranding>(() => {
    try {
      const stored = window.localStorage.getItem(previewKey("priyasaman-pos-branding"));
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
  const [businessProfile, setBusinessProfile] = useState(loadBusinessProfile);
  const appliedBranding = previewBranding ?? {
    ...branding,
    businessType: businessProfile.type,
    icon: iconForBusinessType(businessProfile.type),
  };
  const receiptBusinessName = appliedBranding.displayName === defaultPOSBranding.displayName ? "Priyasaman POS" : appliedBranding.displayName;
  const saveBranding = (value: POSBranding) => {
    setBusinessProfile(loadBusinessProfile());
    setBranding(value);
    setPreviewBranding(null);
    try { window.localStorage.setItem(previewKey("priyasaman-pos-branding"), JSON.stringify(value)); } catch { /* In-memory branding remains active. */ }
  };
  const [quickAction, setQuickAction] = useState<"add-product" | "new-purchase" | "add-customer" | null>(null);
  const [inventoryProducts, setInventoryProducts] = useState<InventoryProduct[]>([]);
  const [productData, setProductData] = useState<ProductData>();
  const [catalog, setCatalog] = useState<Catalog>();
  const [lastSaleId, setLastSaleId] = useState<string>();
  const [receipt,setReceipt]=useState<PostedSale>();
  const [automaticReceipts,setAutomaticReceipts]=useState<AutomaticReceiptJob[]>([]);
  const automaticReceipt=automaticReceipts[0];
  const enqueueReceipt=useCallback((job:AutomaticReceiptJob)=>{
    setAutomaticReceipts(previous=>previous.some(item=>item.id===job.id)?previous:[...previous,job]);
  },[]);
  const finishAutomaticReceipt=useCallback((id:string)=>{
    setAutomaticReceipts(previous=>previous.filter(item=>item.id!==id));
  },[]);
  const [feedback, setFeedback] = useState("");
  const [session, setSession] = useState<RetailSession | undefined>(() => retailPreviewEnabled ? previewSession : undefined);
  const [printerDetection,setPrinterDetection]=useState<{terminalId:string;state:ReceiptPrinterDetection}>();
  const receiptTerminalId=session?.terminalId;
  useEffect(()=>{
    if(!receiptTerminalId)return;
    return watchReceiptPrinter(receiptTerminalId,state=>setPrinterDetection(previous=>previous?.terminalId===receiptTerminalId&&previous.state===state?previous:{terminalId:receiptTerminalId,state}));
  },[receiptTerminalId]);
  const autoReceipt=useCallback((sale:PostedSale)=>{
    enqueueReceipt({kind:"sale",id:"sale:"+sale.id,sale,terminalId:session?.terminalId,language,businessName:receiptBusinessName});
  },[enqueueReceipt,session?.terminalId,language,receiptBusinessName]);
  const [savedTabSession] = useState(() => retailPreviewEnabled ? undefined : readTabSession());
  const [restoringSession, setRestoringSession] = useState(Boolean(savedTabSession));
  useEffect(() => {
    if (!savedTabSession) return;
    let active = true;
    void retailRequest<{ terminalId: string }>("/auth/me", savedTabSession.token).then(identity => {
      if (!active) return;
      const restored = { ...savedTabSession, terminalId: identity.terminalId };
      storeTabSession(restored);
      setSession(restored);
    }).catch(error => {
      if (!active) return;
      if (error instanceof RetailRequestError && (error.status === 401 || error.status === 403)) storeTabSession();
      else setSession(savedTabSession);
    }).finally(() => { if (active) setRestoringSession(false); });
    return () => { active = false; };
  }, [savedTabSession]);
  const [productError, setProductError] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginTerminals, setLoginTerminals] = useState<LoginTerminal[]>([]);
  const switchingBranch = useRef(false);
  const [connecting, setConnecting] = useState(false);
  const stockPosting = useRef<{ request: string; keys: string[]; completed: number } | null>(null);
  const purchasePosting = useRef(false);
  const [stockNeedsConfirmation, setStockNeedsConfirmation] = useState(false);
  const [activePage, setActivePage] =
    useState<SidebarPage>("dashboard");
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [globalScanner,setGlobalScanner]=useState(false);
  const [scanEditor,setScanEditor]=useState<{product?:InventoryProduct;barcode:string;data:ProductData}>();
  const [unknownScan,setUnknownScan]=useState<{barcode:string;data:ProductData}>();
  const scanning=useRef(false);
  const shortcutIntent=useRef<Shortcut|null>(null);
  const scanContext=useRef({page:activePage,token:session?.token});scanContext.current={page:activePage,token:session?.token};
  const token = session?.token;
  const [registerOptions, setRegisterOptions] = useState<Register[]>();
  const activeRegisterPrompt = useRef<{ promise: Promise<boolean>; finish: (opened: boolean) => void } | null>(null);
  const ensureRegister = useCallback(() => {
    if (!token) return Promise.resolve(false);
    if (activeRegisterPrompt.current) return activeRegisterPrompt.current.promise;
    let resolve!: (opened: boolean) => void;
    const promise = new Promise<boolean>(done => { resolve = done; });
    const prompt = { promise, finish(opened: boolean) {
      if (activeRegisterPrompt.current !== prompt) return;
      activeRegisterPrompt.current = null;
      setRegisterOptions(undefined);
      resolve(opened);
    } };
    activeRegisterPrompt.current = prompt;
    void retailRequest<Register[]>("/cash-registers", token).then(registers => {
      if (activeRegisterPrompt.current !== prompt) return;
      if (registers.some(register => register.cashSession_registerId_list.length > 0)) prompt.finish(true);
      else setRegisterOptions(registers);
    }).catch(error => {
      if (activeRegisterPrompt.current !== prompt) return;
      setFeedback(requestMessage(error));
      prompt.finish(false);
    });
    return promise;
  }, [token]);
  useEffect(() => {
    if (!token) return;
    const disconnect = connectRegisterPrompt(token, ensureRegister);
    return () => { disconnect(); activeRegisterPrompt.current?.finish(false); };
  }, [token, ensureRegister]);
  const adminCatalog = ["products", "purchases", "inventory", "stock-overview", "stock-adjustments", "stock-transfer"].includes(activePage);
  const needsCatalog = adminCatalog || activePage === 'pos';
  useEffect(() => {
    if (!token || !needsCatalog) return;
    let current = true;
    const source = adminCatalog ? loadProducts(token).then(value => {
      if (current) { setProductData(value); setInventoryProducts(value.products); setCatalog(value.catalog); setProductError(''); }
    }) : retailRequest<Catalog>('/pos/catalog', token).then(value => {
      if (current) { setCatalog(value); setProductError(''); }
    });
    void source.catch(error => {
      if (!current) return;
      if (error instanceof RetailRequestError && error.status === 401) {
        storeTabSession();
        setSession(undefined);
        setCatalog(undefined);
        setProductData(undefined);
        setInventoryProducts([]);
      }
      setProductError(requestMessage(error));
    });
    return () => { current = false; };
  }, [token, needsCatalog, adminCatalog, activePage]);

  const posProducts = useMemo<Product[]>(() => (catalog?.items ?? []).map(toCatalogProduct), [catalog?.items]);

  async function signIn(element: HTMLFormElement, discover = false) {
    if (connecting) return;
    const form = new FormData(element);
    setConnecting(true);
    setLoginError('');
    try {
      let preferredTerminalId: string | undefined;
      try { preferredTerminalId = localStorage.getItem("priyasaman-pos-terminal") ?? undefined; } catch { /* Optional browser preference. */ }
      const terminalId = form.get('terminalId') || undefined;
      const listTerminals = discover || form.get("terminalMode") === "choose" && !terminalId;
      const authenticated = await retailRequest<RetailSession>('/auth/login', undefined, {
        username: form.get('username'), password: form.get('password'),
        terminalId, preferredTerminalId: terminalId || listTerminals ? undefined : preferredTerminalId,
        listTerminals: listTerminals || undefined,
      });
      try {
        localStorage.setItem("priyasaman-pos-terminal", authenticated.terminalId);
        if (form.has("rememberUsername")) localStorage.setItem(loginUsernameKey, String(form.get("username")));
        else localStorage.removeItem(loginUsernameKey);
      } catch { /* Optional browser preferences. */ }
      setLoginTerminals([]);
      storeTabSession(authenticated);
      setSession(authenticated);
      setActivePage("dashboard");
    } catch (error) {
      if (error instanceof RetailRequestError && error.code === "TERMINAL_SELECTION_REQUIRED" && error.terminals) {
        setLoginTerminals(error.terminals);
      } else {
        setLoginTerminals([]);
        setLoginError(requestMessage(error));
      }
    }
    finally { setConnecting(false); }
  }

  async function persistProducts(rows: InventoryProduct[], original?: string, grouped?: boolean) {
    if (!token || !productData) throw new Error('Connect the product catalog before saving.');
    try { await saveProductRows(token, productData, rows, original, grouped); }
    finally {
      const latest = await loadProducts(token).catch(() => undefined);
      if (latest) { setProductData(latest); setInventoryProducts(latest.products); setCatalog(latest.catalog); }
    }
  }

  async function postStock(operation: StockOperation) {
    if (!token || !productData) throw new Error('Connect the warehouse catalog first.');
    const request = JSON.stringify(operation);
    if (stockPosting.current && stockPosting.current.request !== request) {
      throw new Error('Retry the previous stock posting with the same details first.');
    }
    const commands = operation.lines.map(line => {
      const variantId = productData.metadata.get(line.id)?.variant.id;
      const product = productData.products.find(row => row.id === line.id);
      if (!variantId || !product) throw new Error(`Product ${line.id} is unavailable.`);
      if (operation.from && operation.to) return {
        path: '/inventory/transfers', body: { sourceId: operation.from, destinationId: operation.to,
          variantId, quantity: String(line.qty), remarks: line.remarks.trim() || undefined },
      };
      if (line.increase === undefined || !line.reason) throw new Error(`Select the adjustment type and reason for ${product.name}.`);
      return {
        path: '/inventory/adjustments', body: { warehouseId: productData.catalog.warehouseId,
          variantId, quantity: String(line.increase ? line.qty : -line.qty),
          unitCost: line.increase ? String(product.buy) : '0', reason: [line.reason, line.remarks.trim()].filter(Boolean).join(' · ') },
      };
    });
    const posting = stockPosting.current ??= { request, keys: commands.map(()=>newRequestKey()), completed: 0 };
    try {
      for (; posting.completed < commands.length; posting.completed++) {
        const command = commands[posting.completed];
        await retailRequest(command.path, token, command.body, posting.keys[posting.completed]);
      }
      stockPosting.current = null;
    } catch(error) {
      if (error instanceof RetailRequestError && error.status >= 400 && error.status < 500 && error.status !== 408) {
        stockPosting.current = null;
        if (posting.completed > 0) {
          throw Object.assign(new Error(
            `${posting.completed} lines posted before this error. Review the remaining items before resubmitting. ${error.message}`,
            { cause: error },
          ), { postedLineCount: posting.completed });
        }
      }
      throw error;
    } finally {
      setStockNeedsConfirmation(stockPosting.current !== null);
      const latest = await loadProducts(token).catch(() => undefined);
      if (latest) { setProductData(latest); setInventoryProducts(latest.products); setCatalog(latest.catalog); }
    }
  }

  /* ==========================================
     MOBILE SIDEBAR
     ========================================== */

  const [returnInvoice, setReturnInvoice] = useState<{ sale: ExchangeSale; cancellation: boolean } | null>(null);
  const returnPosting = useRef(false);
  const [invoiceScanRequested, setInvoiceScanRequested] = useState(false);
  const [returnedInvoices, setReturnedInvoices] = useState<string[]>([]);

  /* ==========================================
     NAVIGATION HANDLER
     ========================================== */

  const billingRef = useRef<{hasBill:()=>boolean;hold:()=>Promise<boolean>;discard:()=>Promise<boolean>;paymentPending:()=>boolean}|null>(null);
  const [posVisited,setPosVisited]=useState(false);
  const [pendingPage,setPendingPage]=useState<SidebarPage|null>(null);
  const stockEditorNavigationRef = useRef<StockEditorNavigation | null>(null);
  const productEditorNavigationRef = useRef<ProductEditorNavigation | null>(null);
  const [pendingStockPage, setPendingStockPage] = useState<{ page: SidebarPage; productId?: string }>();
  const [leavingStockEditor, setLeavingStockEditor] = useState(false);
  const [leavingBilling, setLeavingBilling] = useState(false);
  const [desktopExitPrompt, setDesktopExitPrompt] = useState(false);
  const scanProductNavigationRef = useRef<ProductEditorNavigation | null>(null);
  const [requestedHeldBillId, setRequestedHeldBillId] = useState<string>();
  const [adjustmentProductId, setAdjustmentProductId] = useState<string>();
  const applyNavigation = (page: SidebarPage, productId?: string) => {
    if(page==="pos")setPosVisited(true);
    const intent=shortcutIntent.current;shortcutIntent.current=null;
    setQuickAction(intent==="purchase"&&page==="purchases"?"new-purchase":null);
    // Inventory opens Stock Overview by default, including its selected submenu state.
    setPreviewTheme(null);
    setPreviewBranding(null);
    setActivePage(page === "inventory" ? "stock-overview" : page);
    setAdjustmentProductId(page === "stock-adjustments" ? productId : undefined);
    setReturnInvoice(null);
    setInvoiceScanRequested(false);
  };
  const navigateNow = (page: SidebarPage, productId?: string) => {
    if (page === "pos" && activePage !== "pos") {
      void ensureRegister().then(opened => { if (opened) applyNavigation(page, productId); });
    } else applyNavigation(page, productId);
  };

  function desktopCloseBlocked() {
    if (switchingBranch.current || purchasePosting.current || returnPosting.current ||
        stockPosting.current || stockEditorNavigationRef.current?.isPosting() ||
        billingRef.current?.paymentPending() || leavingBilling || leavingStockEditor) {
      setFeedback(language === "SI" ? "වසන්න පෙර ගනුදෙනුව තහවුරු වන තුරු රැඳී සිටින්න." : "Wait for the pending transaction to finish before closing.");
      return true;
    }
    if (billingRef.current?.hasBill()) {
      setFeedback(language === "SI" ? "වසන්න පෙර බිල්පත අවසන් කරන්න හෝ රඳවා තබන්න." : "Finish or hold the current bill before closing.");
      return true;
    }
    if (stockEditorNavigationRef.current?.hasItems || returnInvoice) {
      setFeedback(language === "SI" ? "වසන්න පෙර වත්මන් ගනුදෙනුව සුරකින්න හෝ අවලංගු කරන්න." : "Save or cancel the current transaction before closing.");
      return true;
    }
    return false;
  }
  useEffect(() => {
    const desktop = window.posDesktop;
    if (!desktop) return;
    return desktop.onCloseRequested(() => {
      if (desktopCloseBlocked()) return;
      const editor = scanEditor ? scanProductNavigationRef.current :
        activePage === "products" ? productEditorNavigationRef.current : null;
      if (editor?.requestLeave(() => { if (!desktopCloseBlocked()) void desktop.confirmClose().catch(console.error); })) return;
      setDesktopExitPrompt(true);
    });
  });

  const handleNavigate = (page: SidebarPage, productId?: string) => {
    if (switchingBranch.current||scanEditor||scanning.current) return;
    if(activePage==="products"&&productEditorNavigationRef.current?.requestLeave(()=>navigateNow(page,productId)))return;
    if (activePage === "purchases" && page !== "purchases" && purchasePosting.current) {
      setFeedback(language === "SI" ? "මිලදී ගැනීමේ ගනුදෙනුව තහවුරු වන තුරු රැඳී සිටින්න." : "Finish confirming the purchase transaction before leaving Purchases.");
      return;
    }
    if ((activePage === "stock-adjustments" || activePage === "stock-transfer") && page !== activePage) {
      if (stockEditorNavigationRef.current?.isPosting()) return;
      if (stockEditorNavigationRef.current?.hasItems) {
        setPendingStockPage({ page, productId });
        return;
      }
    }
    if (activePage === "sales" && page !== "sales" && returnPosting.current) {
      setFeedback(language === "SI" ? "ගනුදෙනුව තහවුරු වන තුරු රැඳී සිටින්න." : "Finish confirming the return or cancellation before leaving Sales.");
      return;
    }
    if (activePage === "pos" && page !== "pos" && billingRef.current?.paymentPending()) {
      setFeedback(language === "SI" ? "ගෙවීම තහවුරු වන තුරු රැඳී සිටින්න." : "Finish confirming the payment before leaving POS.");
      return;
    }
    if(activePage==="pos"&&page!=="pos"&&billingRef.current?.hasBill()){setPendingPage(page);return;}
    navigateNow(page, productId);
  };
  const leaveStockEditor = async (save: boolean) => {
    if (!pendingStockPage || leavingStockEditor || (!save && stockPosting.current)) return;
    if (save) {
      setLeavingStockEditor(true);
      try {
        if (!await stockEditorNavigationRef.current?.save()) return;
      } finally {
        setLeavingStockEditor(false);
        setPendingStockPage(undefined);
      }
    } else setPendingStockPage(undefined);
    navigateNow(pendingStockPage.page, pendingStockPage.productId);
  };
  const leaveBilling = async (hold: boolean) => {
    if (!pendingPage || leavingBilling || !billingRef.current) return;
    setLeavingBilling(true);
    try {
      const saved = await (hold ? billingRef.current.hold() : billingRef.current.discard());
      if (saved) navigateNow(pendingPage);
      setPendingPage(null);shortcutIntent.current=null;
    } finally {
      setLeavingBilling(false);
    }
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

  const safeIdlePage=["dashboard","products","reports","stock-overview","sales","inventory"].includes(activePage)&&!returnInvoice;
  const protectedScreen=()=>visibleElement("[data-pos-shortcut-protected],.products-page--editing,.bulk-page,.rex-page");
  const runShortcut=(key:Shortcut)=>{
    if(!token||scanning.current||scanEditor||unknownScan||checkoutVisible||purchasePosting.current||returnPosting.current||switchingBranch.current||protectedScreen())return;
    if(!safeIdlePage&&activePage!=="pos")return;
    if(key==="billing"){if(activePage!=="pos")handleNavigate("pos");return}
    if(key==="return"&&activePage==="sales")return;
    shortcutIntent.current=key;handleNavigate(key==="return"?"sales":"purchases");
  };
  const lookupScannedProduct=async(code:string)=>{
    if(!token||scanning.current||scanEditor||unknownScan||!safeIdlePage||protectedScreen())return;
    const origin=scanContext.current;scanning.current=true;
    try{
      const data=await loadProducts(token);
      if(scanContext.current.page!==origin.page||scanContext.current.token!==origin.token||protectedScreen())return;
      const matches=data.products.filter(p=>allProductBarcodes(p).includes(code)||p.id.toLowerCase()===code.toLowerCase());
      if(matches.length>1){setFeedback(language==="SI"?"බාර්කෝඩ් කිහිපයක් ගැළපේ.":"Multiple products match this code.");return}
      setProductData(data);setInventoryProducts(data.products);setCatalog(data.catalog);
      if(!matches.length){setUnknownScan({barcode:code,data});return}
      let product=matches[0];
      if(product.familyId){const images=await retailRequest<string[]>(`/products/${product.familyId}/image-files`,token);product={...product,images};}
      if(scanContext.current.page!==origin.page||scanContext.current.token!==origin.token||protectedScreen())return;
      setScanEditor({product,barcode:code,data});
    }catch(error){setFeedback(error instanceof RetailRequestError&&error.status===403?(language==="SI"?"භාණ්ඩ සංස්කරණ අවසර නැත.":"You do not have permission to edit products."):requestMessage(error))}
    finally{scanning.current=false}
  };
  const routeScan=(code:string)=>{
    if(!token||checkoutVisible||scanEditor||unknownScan||scanning.current||purchasePosting.current||returnPosting.current||switchingBranch.current)return;
    if(activePage==="pos"||activePage==="purchases"||returnInvoice||activePage==="stock-adjustments"||activePage==="stock-transfer"){
      window.dispatchEvent(new CustomEvent(scanEvent,{detail:code}));return;
    }
    if(activePage==="sales"&&!returnInvoice){window.dispatchEvent(new CustomEvent(scanEvent,{detail:code}));return;}
    if(safeIdlePage&&!protectedScreen())void lookupScannedProduct(code);
  };
  useGlobalShortcuts({enabled:!!token&&!restoringSession&&!scanEditor&&!unknownScan&&!globalScanner&&!checkoutVisible,scope:activePage==="purchases"?"purchase":activePage,onShortcut:runShortcut,onScan:routeScan,onF2:()=>{
    if(returnInvoice||activePage==="stock-adjustments"||activePage==="stock-transfer"){window.dispatchEvent(new Event(scannerOpenEvent));return}
    if(activePage==="sales"){window.dispatchEvent(new Event(scannerOpenEvent));return;}
    if(safeIdlePage&&!protectedScreen())setGlobalScanner(true);
  }});
  /* ==========================================
     PAGE CONTENT
     ========================================== */

  const renderDashboard = () => typeof children === "function"
    ? session && children(navigateQuickAction, language, { session, lastSaleId })
    : children;

  async function switchBranch(target: LoginTerminal) {
    if (!token || switchingBranch.current) return;
    if (billingRef.current?.hasBill() || billingRef.current?.paymentPending()) {
      setFeedback(language === "SI" ? "ශාඛාව මාරු කිරීමට පෙර වත්මන් බිල්පත අවසන් කරන්න." : "Finish or hold the current bill before switching branches.");
      return;
    }
    switchingBranch.current = true;
    try {
      const next = await retailRequest<RetailSession>("/auth/switch-terminal", token, { terminalId: target.id });
      activeRegisterPrompt.current?.finish(false);
      setCatalog(undefined);
      setProductData(undefined);
      setInventoryProducts([]);
      setProductError("");
      setLastSaleId(undefined);
      setRequestedHeldBillId(undefined);
      setReturnedInvoices([]);
      setReceipt(undefined);
      setPosVisited(false);
      storeTabSession(next);
      setSession(next);
      try { localStorage.setItem("priyasaman-pos-terminal", next.terminalId); } catch { /* Optional browser preference. */ }
      setFeedback(language === "SI" ? `${target.branch} වෙත මාරු විය.` : `Switched to ${target.branch}.`);
    } catch (error) {
      setFeedback(requestMessage(error));
    } finally { switchingBranch.current = false; }
  }

  async function logout() {
    if (!token || switchingBranch.current) return;
    if (retailPreviewEnabled) {
      const url = new URL(window.location.href);
      url.searchParams.delete("preview");
      window.location.assign(url.toString());
      return;
    }
    try {
      await retailRequest<void>("/auth/logout", token, undefined, undefined, "POST");
    } catch (error) {
      if (!(error instanceof RetailRequestError && error.status === 401)) {
        setFeedback(requestMessage(error));
        return;
      }
    }
    storeTabSession();
    window.location.reload();
  }

  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return renderDashboard();

      case "pos":
        return null;

      case "inventory":
      case "stock-overview":
      case "stock-adjustments":
      case "stock-transfer":
        return <InventoryPage thumbnailToken={token} catalogItems={catalog?.items} language={language} key={activePage} adjustmentProductId={adjustmentProductId} view={(activePage==="stock-adjustments"?"adjustment":activePage==="stock-transfer"?"transfer":"overview") as InventoryView} onNavigate={(view, productId)=>handleNavigate(view==="overview"?"stock-overview":view==="adjustment"?"stock-adjustments":"stock-transfer", productId)} products={inventoryProducts} setProducts={setInventoryProducts} onNotice={setFeedback}
          stockEditorNavigationRef={stockEditorNavigationRef} onStockPosted={() => navigateNow("stock-overview")}
          live={{ warehouses: catalog?.warehouses ?? [], defaultWarehouseId: catalog?.warehouseId ?? '', post: postStock, needsConfirmation: stockNeedsConfirmation }} />;

      case "products":
        return <ProductsPage productEditorNavigationRef={productEditorNavigationRef} terminalId={session?.terminalId} catalogItems={catalog?.items} language={language} key={quickAction === "add-product" ? "quick-add-product" : "products"} openNewOnMount={quickAction === "add-product"} products={inventoryProducts} setProducts={setInventoryProducts} persist={persistProducts} onNotice={setFeedback}
          reference={productData?.options} thumbnailToken={token} loadImages={familyId => retailRequest<string[]>(`/products/${familyId}/image-files`, token)} />;

      case "suppliers":
        return token && <SuppliersPage token={token} language={language} onNotice={setFeedback} />;

      case "customers":
        return <CustomersPage branding={{...appliedBranding,displayName:businessProfile.name.trim()||appliedBranding.displayName}} businessLogo={businessProfile.logo} token={token} lastSaleId={lastSaleId} onReceipt={id => {if(token) void retailRequest<PostedSale>(`/sales/${id}/receipt`, token).then(setReceipt).catch(error => setFeedback(requestMessage(error)));}} language={language} key={quickAction === "add-customer" ? "quick-add-customer" : "customers"} openNewOnMount={quickAction === "add-customer"} onNotice={setFeedback} />;

      case "settings":
        return session && <SettingsPage language={language} theme={theme} onSave={saveTheme} onPreview={setPreviewTheme} branding={branding} onBrandingPreview={setPreviewBranding} onBrandingSave={saveBranding} token={session.token} terminalId={session.terminalId} onSwitchBranch={switchBranch} />;

      case "cash-expenses":
        return token && <CashExpensesPage key={token} token={token} language={language} />;

      case "reports":
        return token && <ReportsPage key={token} token={token} language={language} onNotice={setFeedback} />;

      case "purchases":
        return token && productData && <PurchasesPage token={token} language={language} businessName={receiptBusinessName} key={quickAction === "new-purchase" ? "quick-new-purchase" : "purchases"}
          openNewOnMount={quickAction === "new-purchase"} productData={productData} postingRef={purchasePosting} onNotice={setFeedback}
          onStockChanged={async () => { const latest = await loadProducts(token); setProductData(latest); setInventoryProducts(latest.products); setCatalog(latest.catalog); }} />;

      case "sales":
        return returnInvoice ? <ReturnExchangePage catalogProducts={posProducts} onCatalogLoaded={setCatalog} language={language} sale={returnInvoice.sale} cancellation={returnInvoice.cancellation} token={token} postingRef={returnPosting} onBack={() => setReturnInvoice(null)} onComplete={(documentId, replacementSaleId, printReceipt = true) => {
          if (replacementSaleId && token && printReceipt) {
            void retailRequest<PostedSale>(`/sales/${replacementSaleId}/receipt`, token).then(autoReceipt).catch(error => setFeedback(requestMessage(error)));
          }
          if (documentId) setLastSaleId(documentId); else setReturnedInvoices(previous => previous.includes(returnInvoice.sale.invoice) ? previous : [...previous, returnInvoice.sale.invoice]); setReturnInvoice(null); setFeedback(language === "SI" ? "ගනුදෙනුව සාර්ථකව අවසන් කළා." : (returnInvoice.cancellation ? "Bill cancelled." : replacementSaleId ? "Exchange posted." : "Return posted.")); }} /> : <SalesPage onShowReceipt={setReceipt} onRecallHeld={id => {setRequestedHeldBillId(id);navigateNow("pos");}} token={token} lastSaleId={lastSaleId} language={language} key={invoiceScanRequested ? "invoice-scan" : "sales"} initialScanOpen={invoiceScanRequested} returnedInvoices={returnedInvoices} onNewSale={() => handleNavigate("pos")} onReturnRefund={(sale, cancellation = false) => { void ensureRegister().then(opened => { if (opened) { setInvoiceScanRequested(false); setReturnInvoice({ sale, cancellation }); } }); }} />;

      default:
        return renderDashboard();
    }
  };

  return (
    <Box
      lang={language === "SI" ? "si" : "en"}
      className={`pos-themed-root pos-shell-v2${appliedTheme.primary === defaultPOSTheme.primary && appliedTheme.accent === defaultPOSTheme.accent && appliedTheme.button === null && appliedTheme.header === null ? " pos-theme-original" : ""}`}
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
        bgcolor: "var(--pos-ui-workspace, #F9FBFC)",
      }}
    >
      {window.posDesktop && (restoringSession || !session) && <Box sx={{ position:"fixed", top:8, right:8, zIndex:1500 }}><DesktopWindowControls language={language} /></Box>}
      {window.posDesktop && <ConfirmDialog open={desktopExitPrompt} title={language==="SI"?"POS පද්ධතිය වසන්නද?":"Close POS?"} message={language==="SI"?"සුරැකී නැති වෙනස්කම් නැති විය හැක.":"Unsaved changes may be lost. Close the application?"} confirmText={language==="SI"?"වසන්න":"Close"} cancelText={language==="SI"?"මෙහි රැඳෙන්න":"Stay"} confirmColor="error" onCancel={()=>setDesktopExitPrompt(false)} onConfirm={()=>{if(!desktopCloseBlocked())void window.posDesktop?.confirmClose().catch(console.error);setDesktopExitPrompt(false)}} />}
      {restoringSession ? <Box role="status" sx={{ m: "auto" }}>{language === "SI" ? "සැසිය පරීක්ෂා කරමින්…" : "Checking your session…"}</Box>
        : !session ? <LoginPage language={language} onLanguageChange={changeLanguage} onSubmit={signIn}
        busy={connecting} error={loginError} fallbackName={branding.displayName} terminals={loginTerminals} /> : <>
      {registerOptions && <OpenRegisterDialog token={session.token} terminalId={session.terminalId}
        registers={registerOptions} language={language} finish={opened => activeRegisterPrompt.current?.finish(opened)} />}
      <FeedbackSnackbar open={Boolean(feedback)} message={feedback} onClose={() => setFeedback("")} />
      <Dialog open={Boolean(pendingStockPage)} onClose={() => { if (!leavingStockEditor) setPendingStockPage(undefined); }}
        fullWidth maxWidth="xs" aria-labelledby="pending-stock-title" aria-describedby="pending-stock-description" slotProps={{ paper: { className: "pos-dialog pos-stock-unsaved-dialog", sx: {"--stock-dialog-primary": appliedTheme.primary} } }}>
        <DialogTitle id="pending-stock-title"><WarningAmberOutlined fontSize="small"/><span>{activePage === "stock-transfer"
          ? (language === "SI" ? "සුරැකීමට ඇති තොග මාරුව" : "Unsaved stock transfer")
          : (language === "SI" ? "සුරැකීමට ඇති තොග වෙනස්වීම්" : "Unsaved stock adjustment")}</span><Button className="pos-stock-close" aria-label={language==="SI"?"වසන්න":"Close"} disabled={leavingStockEditor} onClick={()=>setPendingStockPage(undefined)}><CloseOutlined fontSize="small"/></Button></DialogTitle>
        <DialogContent id="pending-stock-description">
          {stockNeedsConfirmation
            ? (language === "SI" ? "පිටවීමට පෙර තොග ගනුදෙනුව සුරැකී ඇති බව තහවුරු කරන්න." : "Confirm the pending stock transaction before leaving.")
            : (language === "SI" ? "පිටවීමට පෙර තොග වෙනස්වීම් සුරකින්න හෝ ඉවත් කරන්න." : "You have unsaved stock changes. Save or discard your changes before leaving.")}
        </DialogContent>
        <DialogActions>
          <Button className="pos-stock-stay" variant="outlined" disabled={leavingStockEditor} onClick={() => setPendingStockPage(undefined)}>{language === "SI" ? "මෙහි රැඳෙන්න" : "Stay"}</Button>
          <Button className="pos-stock-discard" startIcon={<DeleteOutlined aria-hidden="true"/>} variant="outlined" disabled={leavingStockEditor || stockNeedsConfirmation} color="error" onClick={() => void leaveStockEditor(false)}>{language === "SI" ? "ඉවත් කර පිටවන්න" : "Discard & leave"}</Button>
          <Button className="pos-stock-save" disabled={leavingStockEditor || (!stockNeedsConfirmation && !stockEditorNavigationRef.current?.canSave)} variant="contained" color="success" onClick={() => void leaveStockEditor(true)}>{language === "SI" ? "සුරකින්න" : "Save & leave"}</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={pendingPage!==null} onClose={()=>{ if (!leavingBilling) setPendingPage(null);shortcutIntent.current=null; }} fullWidth maxWidth="xs" aria-labelledby="unfinished-bill-title" aria-describedby="unfinished-bill-description" slotProps={{ paper: { className: `pos-dialog pos-billing-dialog pos-billing-dialog-refined pos-unfinished-bill-dialog${language==="SI"?" pos-billing-dialog-si":""}` } }}>
        <DialogTitle id="unfinished-bill-title"><ReceiptLongOutlined fontSize="small" /><Box component="span">{language==="SI"?"අවසන් නොකළ බිල්පතක්":"Unfinished bill"}</Box></DialogTitle>
        <DialogContent>
          <Box id="unfinished-bill-description" className="pos-unfinished-question">{language==="SI"?"මෙම බිල්පත තවමත් අවසන් කර නොමැත. ඉදිරියට යාමට පෙර පහත ක්‍රියාවක් තෝරන්න.":"This bill is unfinished. Choose an action before leaving billing."}</Box>
          <Box className="pos-unfinished-note"><InfoOutlined fontSize="small" />{language==="SI"?"බිල්පත රඳවා තැබීමෙන් පසුව නැවත ලබාගත හැක.":"A held bill can be recalled later."}</Box>
        </DialogContent>
        <DialogActions>
          <Button className="pos-dialog-neutral" variant="outlined" startIcon={<ArrowBackOutlined />} disabled={leavingBilling} onClick={()=>{setPendingPage(null);shortcutIntent.current=null}}>{language==="SI"?"ආපසු යන්න":"Return to bill"}</Button>
          <Button className="pos-dialog-danger pos-unfinished-discard" variant="outlined" startIcon={<DeleteOutlined />} disabled={leavingBilling} color="error" onClick={()=>void leaveBilling(false)}>{language==="SI"?"ඉවත් කරන්න":"Discard bill"}</Button>
          <Button className="pos-dialog-hold pos-unfinished-hold" startIcon={<Pause />} disabled={leavingBilling} variant="outlined" onClick={()=>void leaveBilling(true)}>{language==="SI"?"රඳවා තබන්න":"Hold bill"}</Button>
        </DialogActions>
      </Dialog>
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
            pageLabel={activePage === "pos" && checkoutVisible ? (language === "SI" ? "ගෙවීම" : "Payment") : ["stock-adjustments", "stock-transfer", "stock-history"].includes(activePage) ? sidebarPageLabel(activePage, language) : undefined}
            branding={{ ...appliedBranding, displayName: businessProfile.name.trim() || appliedBranding.displayName }}
            businessLogo={businessProfile.logo}
            session={session}
            connections={{receiptPrinter:printerDetection?.terminalId===session.terminalId?printerDetection.state:"unknown"}}
            primary={appliedTheme.primary}
            language={language}
            onLogout={() => void logout()}
            onLanguageChange={changeLanguage}
          />
          <TopNavigation language={language} activePage={activePage} onNavigate={handleNavigate} />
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
            bgcolor: "var(--pos-ui-workspace, #F9FBFC)",
            overflowX: "hidden",
            overflowY: activePage === "products" ? "hidden" : "auto",
            scrollbarWidth: activePage === "settings" || activePage === "dashboard" ? "none" : undefined,
            "&::-webkit-scrollbar": activePage === "settings" || activePage === "dashboard" ? { display: "none" } : undefined,
          }}
        >
          {productError && needsCatalog && <Alert severity="error">{productError}</Alert>}
          <Suspense fallback={activePage==="pos"?<PageLoading language={language}/>:null}>
          {posVisited && token && <POSPage language={language} onCheckoutChange={setCheckoutVisible} active={activePage==="pos"} billingRef={billingRef} catalogProducts={posProducts} thumbnailToken={token} catalog={catalog} terminalId={session?.terminalId} requestedHeldBillId={requestedHeldBillId} onRecallHandled={() => setRequestedHeldBillId(undefined)} onPreviewReceipt={data=>enqueueReceipt({kind:"sample",id:"sample:"+data.receiptNumber,data,terminalId:session?.terminalId,language,businessName:receiptBusinessName})} onSalePosted={(sale, showReceipt) => {
            setLastSaleId(sale.id);
            if (showReceipt) autoReceipt(sale);
            void retailRequest<Catalog>('/pos/catalog', token).then(setCatalog).catch(error => setFeedback(requestMessage(error)));
          }} />}
          </Suspense>
          <Suspense fallback={<PageLoading language={language}/>} >
          {(!adminCatalog || productData) && renderPage()}
          </Suspense>
          <BarcodeScannerDialog open={globalScanner} language={language} title={language==="SI"?"භාණ්ඩ බාර්කෝඩ්":"Scan Product Barcode"} onClose={()=>setGlobalScanner(false)} onScan={code=>{setGlobalScanner(false);void lookupScannedProduct(code)}} label={language==="SI"?"බාර්කෝඩ්":"Barcode"} placeholder={language==="SI"?"බාර්කෝඩ් ඇතුළත් කරන්න":"Scan or enter barcode"} submitLabel={language==="SI"?"සොයන්න":"Find Product"}/>
          <ConfirmDialog open={!!unknownScan} title={language==="SI"?"භාණ්ඩය හමු නොවීය":"Product not found"} message={(language==="SI"?"මෙම බාර්කෝඩ් එකෙන් නව භාණ්ඩයක් එක් කරන්නද? ":"Register a new product with barcode ")+(unknownScan?.barcode??"")+"?"} confirmText={language==="SI"?"භාණ්ඩය එක් කරන්න":"Add Product"} cancelText={language==="SI"?"අවලංගු කරන්න":"Cancel"} confirmColor="warning" onCancel={()=>setUnknownScan(undefined)} onConfirm={()=>{if(unknownScan)setScanEditor(unknownScan);setUnknownScan(undefined)}}/>
          {scanEditor&&<Dialog open fullScreen slotProps={{paper:{className:"pos-themed-root",sx:{background:"var(--pos-ui-workspace, #F9FBFC)",overflow:"hidden"}}}}><Box sx={{position:"relative",flex:1,minHeight:0,overflow:"hidden"}}><Suspense fallback={<PageLoading language={language}/>}><ProductsPage productEditorNavigationRef={scanProductNavigationRef} terminalId={session?.terminalId} language={language} key={scanEditor.barcode} products={scanEditor.data.products} setProducts={setInventoryProducts} initialScanProduct={scanEditor.product} initialBarcode={scanEditor.barcode} onExit={()=>setScanEditor(undefined)} onNotice={setFeedback} reference={scanEditor.data.options} thumbnailToken={token} persist={async(rows,original,grouped)=>{if(!token)throw new Error("Sign in again.");await saveProductRows(token,scanEditor.data,rows,original,grouped);const latest=await loadProducts(token);setProductData(latest);setInventoryProducts(latest.products);setCatalog(latest.catalog)}}/></Suspense></Box></Dialog>}
          {token && receipt && <SaleReceiptDialog key={receipt.id} sale={receipt} language={language} terminalId={session?.terminalId}
            businessName={receiptBusinessName}
            onClose={() => setReceipt(undefined)} />}
          {token&&automaticReceipt?.kind==="sale"&&<SaleReceiptDialog key={automaticReceipt.id} sale={automaticReceipt.sale} autoPrint language={automaticReceipt.language} terminalId={automaticReceipt.terminalId} businessName={automaticReceipt.businessName} onClose={()=>finishAutomaticReceipt(automaticReceipt.id)}/>}
          {token&&automaticReceipt?.kind==="sample"&&(()=>{const printer=readReceiptPrinter(automaticReceipt.terminalId);const data=automaticReceipt.data;const lang=automaticReceipt.language;return <ReceiptPrintDialog key={automaticReceipt.id} autoPrint title={lang==="SI"?"පරීක්ෂණ බිල්පත":"Sample receipt"} documentTitle={data.receiptNumber} language={lang} receiptPrinter={printer} content={<ReceiptPreview data={data} language={lang} paperSize={printer.paperSize==="A4"?"a4":printer.paperSize} showBarcode={false} currencySymbol={lang==="SI"?"රු.":"Rs."}/>} onClose={()=>finishAutomaticReceipt(automaticReceipt.id)}/>;})()}

        </Box>
      </Box>
      </>}
    </Box>
  );
}

