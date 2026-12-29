import { readReceiptAutoPrint } from "../settings/receiptPrinter";
import { documentBusiness } from "../settings/businessProfile";
import type { ReceiptData, ReceiptPaymentMethod } from "../../components/common/ReceiptPreview/receipt-preview-models";
import {getLoyaltyRules,getMember,findLoyaltyCard,loyaltyOffer,completeLoyalty,availableRewards,loyaltyMethods,type LoyaltyChoice} from "../loyalty/loyaltyPreview";
import "../loyalty/loyalty.css";
import SinglishSuggestions from "../../components/common/SinglishSuggestions";
import FinancialAmount from "../../components/common/FinancialAmount";

import {
  useEffectEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";

import {
  ArrowDropDown,
  ChevronRight,
  Close,
  CreditCard,
  DeleteOutlined,
  EditOutlined,
  GridViewOutlined,
  BoltOutlined,
  CategoryOutlined,
  ViewListOutlined,
  LocalOfferOutlined,
  Inventory2Outlined,
  Pause,
  PersonAddAlt1,
  QrCodeScanner,
  RestartAlt,
  Search,
  ShoppingCartOutlined,
} from "@mui/icons-material";

import "./pos.css";
import { quickSaleChangeEvent, readQuickSaleSkus } from "../products/quickSalePreferences";
import { products as demoProducts } from "./productCatalog";
import { matchesProductSearch, matchesSinglish } from "./singlishSearch";
import type { Product } from "./productCatalog";
import ProductThumbnail from "../products/ProductThumbnail";
import SinhalaTouchKeyboard from "./SinhalaTouchKeyboard";
import BarcodeScannerDialog from "../../components/common/BarcodeScanner/BarcodeScannerDialog";
import PaymentCheckout from "./PaymentCheckout";
import type { CheckoutMethod, MixedPaymentDraft, PaymentSetup } from "./PaymentCheckout";
import { saleInvoice } from "../sales/saleBarcode";
import { ensureRetailRegister, heldBillLabel, newRequestKey, requestMessage, RetailRequestError, retailPages, retailRequest } from "../../retailApi";
import type { CartRequest, Catalog, CheckoutRequest, CustomerChoice, HeldBill, PostedSale, Quote, Register } from "../../retailApi";
import AppSnackbar from "../../components/common/AppSnackbar";
import { retailPreviewEnabled, previewCardTerminal, previewMobilePayment, previewCustomers } from "../../retailPreview";

// Preserve real thumbnails and existing product-specific icons. Only replace generic fallbacks.
const billingProductFallback = (product: Product): string => {
  if (product.emoji && product.emoji !== "📦") return product.emoji;
  const name = `${product.name} ${product.sinhalaName ?? ""}`.toLowerCase();
  if (/\brice\b|හාල්|සහල්/u.test(name)) return "🍚";
  if (/\bsugar\b|සීනි/u.test(name)) return "🧂";
  if (/\btea\b|තේ කොළ/u.test(name)) return "🍵";
  if (/\bmilk\b|කිරි/u.test(name)) return "🥛";
  if (/\boil\b|තෙල්/u.test(name)) return "🫗";
  if (/\bsoap\b|සබන්/u.test(name)) return "🧼";
  const icons: Partial<Record<Product["category"], string>> = {
    Groceries: "🛒", Vegetables: "🥬", Fruits: "🍎", Beverages: "🥤",
    Household: "🏠", "Personal Care": "🧴", Snacks: "🍪",
  };
  return icons[product.category] ?? "📦";
};

type CartItem = {
  product: Product;
  quantity: number;
  discount?: number;
  weightUnit?: "g" | "kg";
  originalPrice?: number;
  priceReason?: string;
};

type ModalType =
  | "scan"
  | "hold"
  | "recall"
  | "discount"
  | "clear"
  | "customer"
  | "unitPrice"
  | null;

type HeldSale = {
  id: string;
  items: CartItem[];
  discount: number;
  couponDiscount: number;
  coupon: string;
  appliedCoupon?: string;
  customer: string;
};

type DiscountMode = "amount" | "percent";

const PRODUCTS_PER_PAGE = 9;

// Demo configuration only. Use your actual tax rules
// when the backend and billing configuration are added.
const TAX_RATE = 0.15;

const categories = [
  "All Products",
  "Groceries",
  "Vegetables",
  "Fruits",
  "Beverages",
  "Household",
  "Personal Care",
  "Snacks",
  "Others",
] as const;

type CategoryFilter = (typeof categories)[number];

const categoryIcons: Record<CategoryFilter, string> = {
  "All Products": "▦",
  Groceries: "🛒",
  Vegetables: "🥒",
  Fruits: "🍎",
  Beverages: "🥛",
  Household: "⌂",
  "Personal Care": "♟",
  Snacks: "🍪",
  Others: "•••",
};


const money = (value: number) =>
  `Rs. ${value.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatQuantity = (value: number) =>
  Number(value.toFixed(3)).toString();

const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const cloneCart = (items: CartItem[]): CartItem[] =>
  items.map((item) => ({ ...item }));

const modalTitle: Record<
  Exclude<ModalType, null>,
  string
> = {
  scan: "Scan Barcode",
  hold: "Hold Current Sale",
  recall: "Recall Held Sale",
  discount: "Bill Discount",
  clear: "Clear Current Bill",
  customer: "Select Customer",
  unitPrice: "Change Unit Price",
};


const translations: Record<string,string> = {
  "Item": "භාණ්ඩය",
  "Qty": "ප්‍රමාණය",
  "Price": "මිල",
  "Unit Price": "ඒකක මිල",
  "Change Unit Price": "ඒකක මිල වෙනස් කරන්න",
  "Total": "එකතුව",
  "Subtotal": "උප එකතුව",
  "Discount": "වට්ටම",
  "Total Amount": "මුළු මුදල",
  "Cancel": "අවලංගු කරන්න",
  "Close": "වසන්න",
  "Apply": "තහවුරු කරන්න",
  "Walk-in Customer": "සාමාන්‍ය පාරිභෝගිකයා",
  "Items": "භාණ්ඩ",
  "items": "භාණ්ඩ",
  "pcs": "ක්",
  "kg": "කිලෝ",
  "g": "ග්‍රෑම්",
  "L": "ලීටර්",
  "l": "ලීටර්",
  "Billing": "බිල්පත්",
  "Scan barcode or select products to add to the bill": "බිලට භාණ්ඩ එක් කිරීමට බාර්කෝඩ් එක ස්කෑන් කරන්න හෝ භාණ්ඩ තෝරන්න",
  "Hold Bill": "බිල මදකට නවත්වන්න",
  "Recall Bill": "බිල නැවත ගන්න",
  "Change": "වෙනස් කරන්න",
  "Add": "එක් කරන්න",
  "Last added": "අවසන් වරට එක් කළ",
  "Hold (F4)": "බිල මදකට නවත්වන්න (F4)",
  "Recall (F5)": "බිල නැවත ගන්න (F5)",
  "Discount (F6)": "වට්ටම් (F6)",
  "Clear (F7)": "බිල හිස් කරන්න (F7)",
  "Customer (F8)": "පාරිභෝගිකයා (F8)",
  "Categories": "භාණ්ඩ වර්ග",
  "All Products": "සියලු භාණ්ඩ",
  "Groceries": "සිල්ලර භාණ්ඩ",
  "Vegetables": "එළවළු",
  "Fruits": "පලතුරු",
  "Beverages": "බීම වර්ග",
  "Household": "ගෘහ භාණ්ඩ",
  "Personal Care": "පුද්ගලික සනීපාරක්ෂක භාණ්ඩ",
  "Snacks": "කෙටි ආහාර",
  "Others": "වෙනත්",
  "Search products by name, barcode or SKU...": "නම, බාර්කෝඩ් හෝ SKU අනුව භාණ්ඩ සොයන්න...",
  "Toggle Sinhala touch keyboard": "සිංහල යතුරු පුවරුව",
  "Scan (F2)": "ස්කෑන් කරන්න (F2)",
  "No products found.": "භාණ්ඩ හමු නොවීය.",
  "Previous page": "පෙර පිටුව",
  "Next page": "ඊළඟ පිටුව",
  "Current Bill": "දැනට ඇති බිල",
  "Bill No:": "බිල් අංකය:",
  "Actions": "ක්‍රියා",
  "No items added yet.": "තවම භාණ්ඩ එක් කර නැත.",
  "No items added": "භාණ්ඩ එක් කර නැත",
  "Scan or select a product": "බාර්කෝඩ් එක ස්කෑන් කරන්න හෝ භාණ්ඩයක් තෝරන්න",
  "Enter coupon code...": "කූපන් අංකය ඇතුළත් කරන්න...",
  "Proceed to Payment (F9)": "ගෙවීමට යන්න (F9)",
  "Scan Barcode": "බාර්කෝඩ් ස්කෑන් කරන්න",
  "Hold Current Sale": "දැනට ඇති බිල මදකට නවත්වන්න",
  "Recall Held Sale": "නවතා ඇති බිල නැවත ගන්න",
  "Bill Discount": "බිලේ වට්ටම",
  "Clear Current Bill": "දැනට ඇති බිල හිස් කරන්න",
  "Select Customer": "පාරිභෝගිකයා තෝරන්න",
  "Enter or scan a product barcode.": "භාණ්ඩයේ බාර්කෝඩ් එක ඇතුළත් කරන්න හෝ ස්කෑන් කරන්න.",
  "Barcode or SKU": "බාර්කෝඩ් හෝ SKU",
  "Add Product": "භාණ්ඩයක් එක් කරන්න",
  "Save the current bill and start a new sale?": "දැනට ඇති බිල මදකට නවතා අලුත් බිලක් ආරම්භ කරන්නද?",
  "Hold Sale": "බිල නවත්වන්න",
  "No held sales available.": "නවතා ඇති බිල්පත් නැත.",
  "Discount Type": "වට්ටම් වර්ගය",
  "Fixed Amount (Rs.)": "නිශ්චිත මුදල (රු.)",
  "Percentage (%)": "ප්‍රතිශතය (%)",
  "Discount Value": "වට්ටමේ අගය",
  "Apply Discount": "වට්ටම ලබා දෙන්න",
  "This will remove all products from the current bill.": "මෙම බිලේ සියලු භාණ්ඩ ඉවත් වේ.",
  "Clear Bill": "බිල හිස් කරන්න",
  "Customer Name": "පාරිභෝගිකයාගේ නම",
  "⌨ Sinhala Touch Keyboard": "⌨ සිංහල යතුරු පුවරුව",
  "Save Customer": "පාරිභෝගිකයා ඇතුළත් කරන්න",
  "Current bill cleared.": "බිල හිස් කළා.",
  "Enter a coupon code first.": "පළමුව කූපන් අංකය ඇතුළත් කරන්න.",
  "Demo coupon SAVE100 applied.": "පරීක්ෂණ කූපනය SAVE100 යොදා ඇත.",
  "Coupon not recognized.": "කූපන් අංකය වලංගු නැත.",
  "Enter a valid discount.": "නිවැරදි වට්ටමක් ඇතුළත් කරන්න.",
  "Percentage cannot exceed 100%.": "ප්‍රතිශතය 100% ඉක්මවිය නොහැක.",
  "Bill discount updated.": "බිලේ වට්ටම වෙනස් කළා.",
  "There are no items to hold.": "බිලේ භාණ්ඩ නැත.",
  "Sale placed on hold.": "බිල මදකට නවතා ඇත.",
  "Clear or hold the current bill before recalling another sale.": "වෙනත් බිලක් ගැනීමට පෙර දැනට ඇති බිල හිස් කරන්න හෝ මදකට නවත්වන්න.",
  "Held sale recalled.": "නවතා තිබූ බිල නැවත ලබා ගත්තා.",
  "Product not found.": "භාණ්ඩය හමු නොවීය.",
  "Mobile payment manually confirmed in this demo. No bank verification or backend sale was recorded.": "පරීක්ෂණ ජංගම ගෙවීම තහවුරු කළා. බැංකුවෙන් තහවුරු කර නැත. සැබෑ ගනුදෙනුවක් සටහන් වී නැත.",
  "Card terminal approval recorded in this demo. No backend sale or payment record was created.": "පරීක්ෂණ කාඩ් ගෙවීම තහවුරු කළා. සැබෑ ගනුදෙනුවක් සටහන් වී නැත.",
  "Demo cash checkout completed. No real payment, receipt, or backend sale was recorded.": "පරීක්ෂණ මුදල් ගෙවීම අවසන්. සැබෑ ගෙවීමක් හෝ බිලක් සටහන් වී නැත."
};
export default function POSPage({ language = "EN", active = true, billingRef, catalogProducts, thumbnailToken, catalog, terminalId, onSalePosted, onPreviewReceipt, requestedHeldBillId, onRecallHandled, onCheckoutChange }: {
  language?: "EN" | "SI"; active?: boolean;
  billingRef?: { current: { hasBill: () => boolean; hold: () => Promise<boolean>; discard: () => Promise<boolean>; paymentPending: () => boolean } | null };
  catalogProducts?: Product[]; thumbnailToken?: string; catalog?: Catalog; terminalId?: string;
  onSalePosted?: (sale: PostedSale, showReceipt: boolean) => void;
  onPreviewReceipt?: (receipt: ReceiptData) => void;
  requestedHeldBillId?: string; onRecallHandled?: () => void; onCheckoutChange?: (open: boolean) => void;
}) {
  const products = catalogProducts ?? demoProducts;
  const si = language === "SI";
  const t = (value: string) => si ? translations[value] ?? value : value;
  const formatMoney = (value:number) => si ? money(value).replace("Rs.", "රු.") : money(value);
  const [activeCategory, setActiveCategory] =
    useState<CategoryFilter>("All Products");

  const [search, setSearch] = useState("");
  // Layout state only: all transaction state and handlers remain shared.
  const [mobileLayout, setMobileLayout] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 520px)").matches);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileSearchArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 520px)");
    const refresh = () => {
      setMobileLayout(media.matches);
      setMobileSearchOpen(false);
    };
    media.addEventListener("change", refresh);
    return () => media.removeEventListener("change", refresh);
  }, []);
  useEffect(() => {
    if (!mobileLayout || !mobileSearchOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!mobileSearchArea.current?.contains(event.target) && !event.target.closest(".pos-keyboard-overlay")) {
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [mobileLayout, mobileSearchOpen]);
  const [productView, setProductView] = useState<"grid" | "list">("grid");
  const [showCategories, setShowCategories] = useState(false);
  const [quickSaleOnly, setQuickSaleOnly] = useState(false);
  const [quickSaleSkus, setQuickSaleSkus] = useState(() => readQuickSaleSkus(terminalId));
  useEffect(() => {
    const refresh = () => setQuickSaleSkus(readQuickSaleSkus(terminalId));
    refresh();
    window.addEventListener(quickSaleChangeEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(quickSaleChangeEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [terminalId, active]);
  const quickFilterActive = !mobileLayout && quickSaleOnly;
  const [lastAddedId, setLastAddedId] = useState<Product["id"] | null>(null);
  const [touchTarget, setTouchTarget] = useState<"search" | "customer" | null>(null);
  const [searchKeyboardEnabled, setSearchKeyboardEnabled] = useState(false);
  // Browser fallback only: touch-first input is not proof of keyboard absence.
  // Replace with verified native keyboard presence when the desktop bridge is available.
  const [coarsePointer, setCoarsePointer] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  // Phones use their OS keyboard for normal text and numeric entry.
  // Keep the existing built-in numeric keypad on other touch terminals.
  const numericTouch = coarsePointer && !mobileLayout;
  useEffect(() => {
    const pointer = window.matchMedia("(pointer: coarse)");
    const refresh = () => setCoarsePointer(pointer.matches);
    pointer.addEventListener("change", refresh);
    return () => pointer.removeEventListener("change", refresh);
  }, []);
  const [numericEntry, setNumericEntry] = useState<{ productId: Product["id"]; unit: string; value: string } | null>(null);
  // Native mobile input keeps an editing draft separate from the committed bill.
  // Desktop retains the existing keypad and uncontrolled input behavior.
  const [mobileQuantityDraft, setMobileQuantityDraft] = useState<{ productId: Product["id"]; unit: string; value: string } | null>(null);
  useEffect(() => {
    if (!mobileLayout) setMobileQuantityDraft(null);
  }, [mobileLayout]);
  const [currentPage, setCurrentPage] = useState(0);

  const [cart, setCart] = useState<CartItem[]>(catalogProducts ? [] : [
    { product: products[0], quantity: 1 },
    { product: products[1], quantity: 2 },
    { product: products[4], quantity: 1 },
    { product: products[6], quantity: 1 },
  ]);

  const numericInputRef = useRef<HTMLInputElement | null>(null);
  const priceKeyboardRef = useRef<HTMLInputElement | null>(null);
  const [priceKeyboardOpen, setPriceKeyboardOpen] = useState(false);
  const numericItem = cart.find(item => item.product.id === numericEntry?.productId);
  const numericValue = Number(numericEntry?.value);
  const numericQuantity = numericEntry?.unit === "g" ? numericValue / 1000 : numericValue;
  const numericValid = !!numericEntry && !!numericItem && Number.isFinite(numericValue) && numericValue > 0 &&
    (numericEntry.unit === "pcs" || numericEntry.unit === "g" ? /^\d+$/.test(numericEntry.value) && Number.isSafeInteger(numericValue) : /^\d+(?:\.\d{1,3})?$/.test(numericEntry.value)) &&
    numericQuantity <= numericItem.product.stock;
  const openNumeric = (productId: Product["id"], unit: string, value: string) => {
    setTouchTarget(current => current === "search" ? null : current);
    numericInputRef.current = quantityInputs.current.get(productId) ?? null;
    setNumericEntry(previous => previous?.productId === productId && previous.unit === unit ? previous : { productId, unit, value });
  };
  const [modal, setModal] = useState<ModalType>(null);
  const mobileKeyboardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active || !mobileLayout || touchTarget !== "search" || numericEntry || modal) return;
    const popup = mobileKeyboardRef.current;
    const anchor = mobileSearchArea.current;
    if (!popup || !anchor) return;
    const viewport = window.visualViewport;
    // Fit the full keyboard to the viewport, independently of search results.
    // The search dropdown floats over the bill and, when needed, the keyboard.
    const fit = () => {
      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + height;
      const searchBottom = Math.max(top, anchor.getBoundingClientRect().bottom);
      const available = Math.max(0, bottom - searchBottom);
      const keyboardMax = Math.max(0, Math.floor(available - 10));
      anchor.style.setProperty("--pos-mobile-keyboard-max", keyboardMax + "px");
      anchor.style.setProperty("--pos-mobile-viewport-bottom", Math.max(0, window.innerHeight - bottom) + "px");
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(anchor);
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", fit, true);
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !anchor.contains(event.target)) {
        setSearchKeyboardEnabled(false);
        setTouchTarget(null);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      observer.disconnect();
      for (const property of ["--pos-mobile-keyboard-max", "--pos-mobile-viewport-bottom"]) {
        anchor.style.removeProperty(property);
      }
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", fit, true);
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [active, mobileLayout, touchTarget, numericEntry, modal]);
  useEffect(() => {
    if (modal) { setTouchTarget(current => current === "search" ? null : current); setNumericEntry(null); }
    if (modal !== "unitPrice") setPriceKeyboardOpen(false);
    if (modal !== "customer") setTouchTarget(current => current === "customer" ? null : current);
  }, [modal]);
  const [priceProductId, setPriceProductId] = useState<Product["id"] | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [priceReason, setPriceReason] = useState("old-stock");
  const priceItem = cart.find(item => item.product.id === priceProductId);
  // Preview only until the server supports authorized price overrides.
  const canEditUnitPrice = retailPreviewEnabled || !thumbnailToken;
  const validUnitPrice = /^\d+(?:\.\d{1,2})?$/.test(priceInput.trim()) && Number.isFinite(Number(priceInput)) && Number(priceInput) > 0;
  const [notice, setNoticeState] = useState("");
  const [noticeSeverity, setNoticeSeverity] = useState<"success" | "warning">("success");
  const setNotice = (message: string, severity: "success" | "warning" = "success") => {
    setNoticeSeverity(severity);
    setNoticeState(message);
  };

  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string>();
  const [couponDiscount, setCouponDiscount] = useState(0);

  const [discountMode, setDiscountMode] =
    useState<DiscountMode>("amount");

  const [discountInput, setDiscountInput] = useState("");
  const [manualDiscount, setManualDiscount] = useState(0);

  const [customer, setCustomer] = useState("Walk-in Customer");
  const [customerInput, setCustomerInput] = useState("");


  const [heldSales, setHeldSales] = useState<HeldSale[]>([]);
  const [savedBills, setSavedBills] = useState<HeldBill[]>([]);
  const [heldListState, setHeldListState] = useState<{ loading: boolean; error?: string }>({ loading: true });
  const [heldBillId, setHeldBillId] = useState<string>();
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerChoice>();
  const [loyaltyChoice,setLoyaltyChoice]=useState<LoyaltyChoice>("none");
  useEffect(()=>setLoyaltyChoice("none"),[selectedCustomer?.id]);
  const [customerDirectory, setCustomerDirectory] = useState<{ rows: CustomerChoice[]; error?: string }>();
  useEffect(() => {
    if (modal !== "customer" || !thumbnailToken) return;
    let current = true;
    void retailPages<CustomerChoice>("/pos/customers", thumbnailToken).then(
      rows => { if (current) setCustomerDirectory({ rows }); },
      error => { if (current) setCustomerDirectory({ rows: [], error: requestMessage(error) }); },
    );
    return () => { current = false; };
  }, [modal, thumbnailToken]);
  const chooseCustomer = (choice?: CustomerChoice) => {
    setSelectedCustomer(choice);
    setCustomer(choice?.name ?? "Walk-in Customer");
    setTouchTarget(null);
    setModal(null);
    if ((mixedDraft || resumeCredit) && choice) void startCheckout(choice);
  };
  const draftId = useRef<string | null>(null);

  const [invoiceNumber, setInvoiceNumber] =
    useState(9842);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  useEffect(() => {
    onCheckoutChange?.(active && checkoutOpen);
    return () => onCheckoutChange?.(false);
  }, [active, checkoutOpen, onCheckoutChange]);
  const [mixedDraft, setMixedDraft] = useState<MixedPaymentDraft>();
  const [resumeCredit, setResumeCredit] = useState(false);
  const [checkoutQuote, setCheckoutQuote] = useState<{ cart: CartRequest; quote: Quote; registers: Register[] }>();
  const [paymentError, setPaymentError] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [retryPending, setRetryPending] = useState(false);
  const paymentLock = useRef(false);
  const mixedPaymentPending = useRef(false);
  const onMixedPendingChange = useCallback((pending: boolean) => { mixedPaymentPending.current = pending; }, []);
  const checkoutAttempt = useRef<{ key: string; body: CheckoutRequest } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const customerRef = useRef<HTMLInputElement>(null);
  const quantityInputs = useRef(new Map<Product["id"], HTMLInputElement>());
  const pendingQuantityFocus = useRef<Product["id"] | null>(null);
  const canPay = cart.length > 0 && cart.every(item => item.quantity > 0);

  useEffect(() => {
    if (modal || pendingQuantityFocus.current === null) return;
    const input = quantityInputs.current.get(pendingQuantityFocus.current);
    if (input) {
      pendingQuantityFocus.current = null;
      input.focus();
    }
  }, [cart, modal]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesCategory =
        mobileLayout || quickFilterActive || activeCategory === "All Products" ||
        product.category === activeCategory;

      return matchesCategory && (!quickFilterActive || quickSaleSkus.has(product.sku)) && matchesProductSearch(query, product);
    });
  }, [activeCategory, search, products, mobileLayout, quickFilterActive, quickSaleSkus]);

  const pageCount = Math.max(
    1,
    Math.ceil(filtered.length / PRODUCTS_PER_PAGE)
  );

  const displayPage = Math.min(currentPage, pageCount - 1);
  const visible = filtered.slice(
    displayPage * PRODUCTS_PER_PAGE,
    (displayPage + 1) * PRODUCTS_PER_PAGE
  );

  useEffect(() => {
    if (currentPage !== displayPage) setCurrentPage(displayPage);
  }, [currentPage, displayPage]);

  const changeCategory = (category: CategoryFilter) => {
    setActiveCategory(category);
    setQuickSaleOnly(false);
    setCurrentPage(0);
  };

  const changeSearch = (value: string) => {
    setSearch(value);
    setCurrentPage(0);
    if (mobileLayout) setMobileSearchOpen(Boolean(value.trim()));
  };

  const categoryCount = (category: CategoryFilter) =>
    category === "All Products"
      ? products.length
      : products.filter(
          (product) => product.category === category
        ).length;

  const availableFor=(product:Product,lines:typeof cart=cart)=>{
    if(!product.variantId)return product.stock;
    const factor=product.conversion||1;
    const other=lines.filter(x=>x.product.id!==product.id&&x.product.variantId===product.variantId).reduce((sum,x)=>sum+x.quantity*(x.product.conversion||1),0);
    return Math.max(0,(product.stock*factor-other+0.00000001)/factor);
  };
  const stockWarning = (product: Product) => si
    ? `ප්‍රමාණවත් තොගයක් නැත. පවතින තොගය: ${formatQuantity(product.stock)} ${t(product.unit)}`
    : `Insufficient stock. Available: ${formatQuantity(product.stock)} ${product.unit}.`;

  const addProduct = (product: Product): boolean => {
    if (availableFor(product) < (product.unit==="pcs"?1:0.000001)) {
      setNotice(stockWarning(product), "warning");
      return false;
    }
    setTouchTarget(current => current === "search" ? null : current);
    setLastAddedId(product.id);
    pendingQuantityFocus.current = product.id;
    if (cart.some(item => item.product.id === product.id)) {
      if (!modal) {
        quantityInputs.current.get(product.id)?.focus();
        pendingQuantityFocus.current = null;
      }
    } else {
      setCart(previous => previous.some(item => item.product.id === product.id)
        ? previous
        : [...previous, { product, quantity: 0 }]);
    }
    return true;
  };

  const updateQuantity = (
    productId: Product["id"],
    value: number
  ) => {
    if (!Number.isFinite(value)) return;
    const item = cart.find(entry => entry.product.id === productId);
    if (item && value > availableFor(item.product)) {
      setNotice(stockWarning(item.product), "warning");
      return;
    }

    setCart((previous) =>
      previous
        .map((item) => {
          if (item.product.id !== productId) {
            return item;
          }

          const isMeasured = item.product.unit !== "pcs";

          const quantity = isMeasured
            ? Math.round(value * 1000) / 1000
            : Math.round(value);

          const bounded = Math.min(Math.max(0, quantity), availableFor(item.product,previous));
          return {
            ...item,
            quantity: bounded,
            discount: item.discount ? Math.min(item.discount, roundMoney(item.product.price * bounded)) : undefined,
          };
        })
        .filter((item) => item.product.id !== productId || item.quantity > 0)
    );
  };

  const removeProduct = (productId: Product["id"]) => {
    setMobileQuantityDraft(previous => previous?.productId === productId ? null : previous);
    setLastAddedId(previous => previous === productId ? null : previous);
    setCart((previous) =>
      previous.filter(
        (item) => item.product.id !== productId
      )
    );
  };

  const resetBill = () => {
    setMobileQuantityDraft(null);
    setMixedDraft(undefined);
    setResumeCredit(false);
    setNumericEntry(null);
    setLastAddedId(null);
    pendingQuantityFocus.current = null;
    setCart([]);
    setManualDiscount(0);
    setCouponDiscount(0);
    setCoupon("");
    setAppliedCoupon(undefined);
    setCustomer("Walk-in Customer");
    setCheckoutQuote(undefined);
    setRetryPending(false);
    checkoutAttempt.current = null;
    draftId.current = null;
    setHeldBillId(undefined);
    setSelectedCustomer(undefined);
    setLoyaltyChoice("none");
  };

  const clearSale = async () => {
    if (paymentLock.current) return false;
    paymentLock.current = true;
    setPaymentBusy(true);
    try {
      const id = heldBillId ?? draftId.current;
      if (id && thumbnailToken) await discardHeldBill(id);
      resetBill();
      setModal(null);
      setCheckoutOpen(false);
      setTouchTarget(null);
      setNotice("Current bill cleared.");
      return true;
    } catch (error) {
      setNotice(requestMessage(error), "warning");
      return false;
    } finally {
      paymentLock.current = false;
      setPaymentBusy(false);
    }
  };

  const subtotal = useMemo(
    () =>
      roundMoney(
        cart.reduce(
          (total, item) =>
            total + item.product.price * item.quantity,
          0
        )
      ),
    [cart]
  );

  const baseDiscount = Math.min(
    subtotal,
    manualDiscount + couponDiscount + cart.reduce((sum, item) => sum + (item.discount ?? 0), 0)
  );

  const loyaltyRules=getLoyaltyRules();
  const loyaltyPolicy=loyaltyMethods(loyaltyRules);
  const loyaltyMember=retailPreviewEnabled&&selectedCustomer?getMember(selectedCustomer.id):undefined;
  const loyaltyRewards=loyaltyMember?availableRewards(loyaltyMember.customerId):[];
  const loyalty=loyaltyOffer(retailPreviewEnabled?selectedCustomer?.id??"":"",Math.max(0,subtotal-baseDiscount),baseDiscount,loyaltyChoice);
  const discount=roundMoney(baseDiscount+loyalty.discount);
  const taxableAmount = Math.max(
    0,
    subtotal - discount
  );

  const liveCheckout = Boolean(thumbnailToken && catalogProducts);
  const billReference = heldBillId ? heldBillLabel(heldBillId) : liveCheckout && !retailPreviewEnabled ? (si ? "අලුත් බිල" : "New bill") : `INV-${String(invoiceNumber).padStart(6, "0")}`;
  const tax = liveCheckout ? 0 : roundMoney(taxableAmount * TAX_RATE);
  const grandTotal = roundMoney(taxableAmount + tax);


  const applyCoupon = () => {
    if (!coupon.trim()) {
      setNotice("Enter a coupon code first.", "warning");
      return;
    }

    if (thumbnailToken && catalogProducts) {
      setAppliedCoupon(coupon.trim());
      setNotice(si ? "කූපනය ගෙවීමේදී පරීක්ෂා කරනු ඇත." : "The coupon will be verified at checkout.");
    } else if (coupon.trim().toUpperCase() === "SAVE100") {
      setCouponDiscount(100);
      setNotice("Demo coupon SAVE100 applied.");
    } else {
      setCouponDiscount(0);
      setNotice("Coupon not recognized.", "warning");
    }
  };

  const applyDiscount = () => {
    const value = Number(discountInput);

    if (
      discountInput.trim() === "" ||
      !Number.isFinite(value) ||
      value < 0
    ) {
      setNotice("Enter a valid discount.", "warning");
      return;
    }

    if (discountMode === "percent" && value > 100) {
      setNotice("Percentage cannot exceed 100%.", "warning");
      return;
    }

    const calculated =
      discountMode === "percent"
        ? (subtotal * value) / 100
        : value;

    setManualDiscount(
      roundMoney(Math.min(calculated, subtotal))
    );

    setModal(null);
    setNotice("Bill discount updated.");
  };

  const resolveCustomer = async (token: string) => {
    if (customer === "Walk-in Customer") return undefined;
    if (selectedCustomer?.name === customer) return selectedCustomer.id;
    const matches = await retailRequest<{ id: string; name: string }[]>(`/pos/customers?search=${encodeURIComponent(customer)}`, token);
    const exact = matches.filter(row => row.name.toLowerCase() === customer.trim().toLowerCase());
    if (exact.length !== 1) throw new Error("Select a uniquely named customer from the backend, or use Walk-in Customer.");
    return exact[0].id;
  };

  const discardHeldBill = async (id: string) => {
    try {
      await retailRequest<void>(`/held-bills/${id}/discard`, thumbnailToken, {});
    } catch (error) {
      if (!(error instanceof RetailRequestError && error.status === 404)) throw error;
    }
    setSavedBills(previous => previous.filter(row => row.id !== id));
  };

  const holdSale = async () => {
    if (paymentLock.current) return false;
    if (thumbnailToken && cart.some(item => item.originalPrice !== undefined)) { setNotice(si ? "වෙනස් කළ මිල සහිත පෙරදසුන් බිලක් සුරැකිය නොහැක." : "A preview price adjustment cannot be saved as a live held bill.", "warning"); return false; }
    if (cart.length === 0) {
      setNotice("There are no items to hold.", "warning");
      setModal(null);
      return false;
    }
    if (thumbnailToken && catalogProducts) {
      if (!canPay) {
        setNotice(si ? "බිල රඳවා තැබීමට පෙර සියලු ප්‍රමාණ ඇතුළත් කරන්න." : "Enter a quantity for every item before holding the bill.", "warning");
        return false;
      }
      paymentLock.current = true;
      setPaymentBusy(true);
      const hadUnconfirmedDraft = draftId.current !== null;
      try {
        const customerId = await resolveCustomer(thumbnailToken);
        if (!heldBillId && !draftId.current) draftId.current = crypto.randomUUID();
        await retailRequest<HeldBill>(
          heldBillId ? `/held-bills/${heldBillId}` : "/held-bills",
          thumbnailToken,
          {
            draftId: heldBillId ? undefined : draftId.current,
            customerId,
            invoiceDiscount: manualDiscount.toFixed(2),
            couponCode: appliedCoupon,
            items: cart.map(({ product, quantity, discount }) => ({
              productUnitId: String(product.id),
              price: product.price.toFixed(4),
              quantity: String(quantity),
              discount: discount ? discount.toFixed(4) : undefined,
            })),
          },
          undefined,
          heldBillId ? "PATCH" : "POST",
        );
        resetBill();
        setModal(null);
        setCheckoutOpen(false);
        setTouchTarget(null);
        setNotice(t("Sale placed on hold."));
        return true;
      } catch (error) {
        if (!hadUnconfirmedDraft && error instanceof RetailRequestError && error.status >= 400 && error.status < 500 && error.status !== 408) {
          draftId.current = null;
        }
        setNotice(requestMessage(error), "warning");
        return false;
      } finally {
        paymentLock.current = false;
        setPaymentBusy(false);
      }
    }

    const id = `HOLD-${Date.now()}`;

    setHeldSales((previous) => [
      {
        id,
        items: cloneCart(cart),
        discount: manualDiscount,
        couponDiscount,
        coupon,
        appliedCoupon,
        customer,
      },
      ...previous,
    ]);

    resetBill();
    setModal(null);
    setCheckoutOpen(false);
    setTouchTarget(null);
    setNotice("Sale placed on hold.");
    return true;
  };

  const recallSavedBill = async (id: string) => {
    if (!thumbnailToken || paymentLock.current) return;
    if (cart.length) {
      setNotice("Clear or hold the current bill before recalling another sale.", "warning");
      return;
    }
    paymentLock.current = true;
    setPaymentBusy(true);
    try {
      const bill = await retailRequest<HeldBill>(`/held-bills/${id}`, thumbnailToken);
      const items = bill.heldBillItem_heldBillId_list.map(line => {
        const product = products.find(row => row.id === line.productUnitId);
        if (!product) throw new Error(`Product unavailable: ${line.variant.product.name}. The bill remains on hold.`);
        return { product, quantity: Number(line.quantity), discount: Number(line.discount) };
      });
      setHeldBillId(bill.id);
      setSelectedCustomer(bill.customer ?? undefined);
      setCart(items);
      setLastAddedId(null);
      setManualDiscount(Number(bill.discount));
      setCouponDiscount(Number(bill.couponDiscount));
      setCoupon(bill.coupon?.code ?? "");
      setAppliedCoupon(bill.coupon?.code);
      setCustomer(bill.customer?.name ?? "Walk-in Customer");
      setModal(null);
      const priceChanged = items.some((item, index) => item.product.price !== Number(bill.heldBillItem_heldBillId_list[index].price));
      setNotice(priceChanged
        ? (si ? "මිල වෙනස් වී ඇත. ගෙවීමට පෙර බිල පරීක්ෂා කරන්න." : "The held bill was recalled with current prices. Review it before payment.")
        : t("Held sale recalled."), priceChanged ? "warning" : "success");
    } catch (error) {
      setNotice(requestMessage(error), "warning");
    } finally {
      paymentLock.current = false;
      setPaymentBusy(false);
    }
  };

  const recallFromSales = useEffectEvent((id: string) => {
    onRecallHandled?.();
    void recallSavedBill(id);
  });
  useEffect(() => {
    if (!active || !thumbnailToken || !catalog || !requestedHeldBillId) return;
    const timer = window.setTimeout(() => recallFromSales(requestedHeldBillId), 0);
    return () => window.clearTimeout(timer);
  }, [active, thumbnailToken, catalog, requestedHeldBillId]);

  useEffect(() => {
    if (modal !== "recall" || !thumbnailToken) return;
    let current = true;
    const load = async () => {
      setHeldListState({ loading: true });
      try {
        const rows = await retailRequest<HeldBill[]>("/held-bills", thumbnailToken);
        if (!current) return;
        setSavedBills(rows);
        setHeldListState({ loading: false });
      } catch (error) {
        if (current) setHeldListState({ loading: false, error: requestMessage(error) });
      }
    };
    void load();
    return () => { current = false; };
  }, [modal, thumbnailToken]);

  const recallSale = (sale: HeldSale) => {
    if (cart.length > 0) {
      setNotice(
        "Clear or hold the current bill before recalling another sale.", "warning"
      );
      return;
    }

    setCart(cloneCart(sale.items));
    setLastAddedId(null);
    setManualDiscount(sale.discount);
    setCustomer(sale.customer);
    setCouponDiscount(sale.couponDiscount);
    setCoupon(sale.coupon);
    setAppliedCoupon(sale.appliedCoupon);

    setHeldSales((previous) =>
      previous.filter((item) => item.id !== sale.id)
    );

    setModal(null);
    setNotice("Held sale recalled.");
  };

  // A keyboard-wedge scanner can submit an exact barcode/SKU with Enter.
  // Preserve the existing quantity-entry workflow for measured goods.
  const processBarcode = (raw: string, allowShort = false): boolean => {
    if (paymentLock.current) return false;
    const code = raw.trim();
    if (!code) return false;
    if(retailPreviewEnabled&&code.toUpperCase().startsWith("LOY-")){const id=findLoyaltyCard(code);const choice=previewCustomers.find(c=>c.id===id);if(!choice){setNotice(si?"කාඩ්පත හමු නොවීය.":"Loyalty card not found.","warning");return false;}chooseCustomer(choice);setSearch("");return true;}
    const padded = allowShort && /^\d{1,3}$/.test(code) && Number(code) > 0 ? code.padStart(4, "0") : undefined;
    const matches = products.filter(item => {
      const codes = item.barcodes ?? [item.barcode];
      return codes.includes(code) || item.sku.toLowerCase() === code.toLowerCase() || (!!padded && codes.includes(padded));
    });
    if (matches.length > 1) {
      setNotice(si ? "භාණ්ඩ කිහිපයක් ගැළපේ. සම්පූර්ණ බාර්කෝඩ් එක ඇතුළත් කරන්න හෝ භාණ්ඩය තෝරන්න." : "Multiple products match. Enter the full barcode or select the product.", "warning");
      return false;
    }
    const product = matches[0];
    if (!product) {
      setNotice(si ? "භාණ්ඩය හමු නොවීය." : "Product not found.", "warning");
      return false;
    }
    if (product.unit !== "pcs") {
      if (!addProduct(product)) return false;
    } else {
      const existing = cart.find(item => item.product.id === product.id);
      if ((existing?.quantity ?? 0) + 1 > availableFor(product)) {
        setNotice(stockWarning(product), "warning");
        return false;
      }
      setCart(previous => {
        const line = previous.find(item => item.product.id === product.id);
        if ((line?.quantity ?? 0) + 1 > availableFor(product,previous)) return previous;
        return line ? previous.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item) : [...previous, { product, quantity: 1 }];
      });
      setLastAddedId(product.id);
    }
    setTouchTarget(current => current === "search" ? null : current);
    changeSearch("");
    return true;
  };
  useEffect(()=>{if(!active)return;const listener=(event:Event)=>{if(!modal&&!checkoutOpen&&!paymentLock.current&&!numericEntry&&!retryPending)processBarcode((event as CustomEvent<string>).detail)};window.addEventListener("pos:hardware-barcode",listener);return()=>window.removeEventListener("pos:hardware-barcode",listener)});
  const submitSearchBarcode = () => {
    if (!modal) processBarcode(search, true);
  };

  const startCheckout = async (choice?: CustomerChoice) => {
    if (!canPay || checkoutOpen || paymentLock.current) return;
    if (!retailPreviewEnabled && thumbnailToken && cart.some(item => item.originalPrice !== undefined)) { setNotice(si ? "වෙනස් කළ මිල සහිත පෙරදසුන් බිලක් සජීවීව ගෙවිය නොහැක." : "A preview price adjustment cannot be posted as a live sale.", "warning"); return; }
    setTouchTarget(null);
    if (!thumbnailToken || !catalogProducts) {
      setCheckoutOpen(true);
      return;
    }
    if (!catalog) {
      setNotice("The product catalog is still loading.", "warning");
      return;
    }
    if (draftId.current && !heldBillId) {
      setNotice("Retry holding the bill or discard it before starting payment.", "warning");
      return;
    }
    paymentLock.current = true;
    setPaymentBusy(true);
    setPaymentError("");
    try {
      const request: CartRequest = {
        warehouseId: catalog.warehouseId,
        invoiceDiscount: manualDiscount > 0 ? manualDiscount.toFixed(2) : undefined,
        couponCode: appliedCoupon,
        items: cart.map(({ product, quantity, discount }) => ({
          productUnitId: String(product.id),
          expectedPrice: product.price.toFixed(4),
          quantity: String(quantity),
          discount: discount ? discount.toFixed(4) : undefined,
        })),
      };
      // UI preview is read-only: use the current bill's display totals and
      // existing sample registers, never request a live quote or post a sale.
      if (retailPreviewEnabled) {
        const registers = await retailRequest<Register[]>("/cash-registers", thumbnailToken);
        const previewQuote: Quote = {
          totals: {
            subtotal: subtotal.toFixed(2), discount: discount.toFixed(2),
            tax: tax.toFixed(2), total: grandTotal.toFixed(2),
          },
          unavailable: [],
          cardTerminal: previewCardTerminal,
          mobilePayment: previewMobilePayment,
          items: [],
          customer: previewCustomers.find(row => row.id === (choice?.id ?? selectedCustomer?.id)) ?? null,
        };
        request.customerId = previewQuote.customer?.id;
        setCheckoutQuote({ cart: request, quote: previewQuote, registers });
        setCheckoutOpen(true);
        return;
      }
      request.customerId = choice?.id ?? await resolveCustomer(thumbnailToken);
      const [quote, registers] = await Promise.all([
        retailRequest<Quote>("/pos/quote", thumbnailToken, request),
        retailRequest<Register[]>("/cash-registers", thumbnailToken),
      ]);
      if (quote.items.some(item => item.priceChanged)) throw new Error("A price changed. Reload the catalog and review the bill.");
      if (quote.unavailable.length) throw new Error("One or more items have insufficient stock.");
      setCheckoutQuote({ cart: request, quote, registers });
      setCheckoutOpen(true);
    } catch (error) {
      setNotice(requestMessage(error), "warning");
    } finally {
      paymentLock.current = false;
      setPaymentBusy(false);
    }
  };

  const selectCheckoutCustomer = async (choice: CustomerChoice, validateOnly = false) => {
    if (!checkoutOpen || !checkoutQuote || !thumbnailToken || !choice.id || paymentLock.current || checkoutAttempt.current) {
      throw new Error(si ? "දැනට පාරිභෝගිකයා වෙනස් කළ නොහැක." : "The customer cannot be changed right now.");
    }
    if (retailPreviewEnabled) {
      const sample = previewCustomers.find(row => row.id === choice.id);
      if (!sample) throw new Error("Customer unavailable.");
      if(loyalty.discount>0&&sample.id!==selectedCustomer?.id)throw new Error("Return to billing to change the customer when a loyalty reward is applied.");
      if (!validateOnly) {
        setCheckoutQuote({ ...checkoutQuote, cart: { ...checkoutQuote.cart, customerId: sample.id }, quote: { ...checkoutQuote.quote, customer: sample } });
        setSelectedCustomer(choice);
        setCustomer(choice.name);
      }
      return sample;
    }
    paymentLock.current = true;
    setPaymentBusy(true);
    setPaymentError("");
    try {
      const request: CartRequest = { ...checkoutQuote.cart, customerId: choice.id };
      const quote = await retailRequest<Quote>("/pos/quote", thumbnailToken, request);
      if (quote.customer?.id !== choice.id) throw new Error(si ? "පාරිභෝගිකයා තහවුරු කළ නොහැක." : "Unable to validate the selected customer.");
      if (quote.items.some(item => item.priceChanged) || quote.unavailable.length ||
        (["subtotal", "discount", "tax", "total"] as const).some(key => Number(quote.totals[key]) !== Number(checkoutQuote.quote.totals[key])) ||
        Number(quote.couponDiscount ?? 0) !== Number(checkoutQuote.quote.couponDiscount ?? 0)) {
        throw new Error(si ? "බිලේ වෙනසක් ඇත. නැවත බිල පරීක්ෂා කරන්න." : "The bill has changed. Return to billing to review it.");
      }
      if (!validateOnly) {
        setCheckoutQuote({ ...checkoutQuote, cart: request, quote });
        setSelectedCustomer(choice);
        setCustomer(choice.name);
      }
      return quote.customer;
    } finally {
      paymentLock.current = false;
      setPaymentBusy(false);
    }
  };

  function demoReceipt(received:number,method:CheckoutMethod,setup:PaymentSetup):ReceiptData {
    const totals=checkoutQuote?.quote.totals;
    const total=Number(totals?.total??grandTotal);
    const preTax=Number(totals?.subtotal??subtotal);
    const rebate=Number(totals?.discount??discount);
    const taxAmount=Number(totals?.tax??tax);
    const mapMethod=(m:string,mobileType?:string):ReceiptPaymentMethod=>m==="CASH"?"cash":m==="CARD"?"card":mobileType==="TRANSFER"?"bank":"qr";
    const payments=method==="credit"?[]:method==="mixed"?(setup.mixedPayments??[]).map((line,index)=>({
      id:String(index),method:mapMethod(line.method,line.mobilePaymentType),amount:Number(line.amount),reference:line.reference,
    })):[{id:"0",method:mapMethod(method==="cash"?"CASH":method==="card"?"CARD":"MOBILE",setup.mobilePaymentType),amount:total}];
    const paid=payments.reduce((sum,line)=>sum+line.amount,0);
    const receivedTotal=method==="cash"?received:method==="mixed"?(setup.mixedPayments??[]).reduce((sum,line)=>sum+Number(line.tendered??line.amount),0):paid;
    return {
      receiptNumber:"DEMO-"+billReference,issuedAt:new Date(),business:documentBusiness("Priyasaman POS"),
      cashier:si?"පරීක්ෂණ ක්‍රියාකරු":"Preview operator",customerName:selectedCustomer?.name,
      items:cart.map((item,index)=>({id:String(index),name:si?item.product.sinhalaName||item.product.name:item.product.name,quantity:item.quantity,unitPrice:item.product.price,unitLabel:item.product.unit,discountAmount:item.discount})),
      billDiscount:0,taxRate:0,taxMode:"none",payments,
      footerMessage:si?"පරීක්ෂණ බිල්පත - සැබෑ ගනුදෙනුවක් නොවේ":"PREVIEW / TEST ONLY - NOT A RECORDED SALE",
      postedTotals:{subtotal:preTax,itemDiscount:0,billDiscount:rebate,taxableAmount:Math.max(0,total-taxAmount),taxAmount,total,amountReceived:receivedTotal,balanceDue:Math.max(0,roundMoney(total-paid)),excessAmount:0,cashChange:Math.max(0,roundMoney(receivedTotal-paid))},
    };
  }

  const completePayment = async (received: number, notes: string, printReceipt: boolean, method: CheckoutMethod, setup: PaymentSetup) => {
    if (!canPay || paymentLock.current) return;
    if (retailPreviewEnabled) {
      // Complete the local UI workflow only; the optional printed receipt is explicitly a sample.
      if(loyaltyMember&&selectedCustomer){try{completeLoyalty(selectedCustomer.id,newRequestKey(),Math.max(0,subtotal-discount),loyalty,method!=="credit"&&method!=="mixed");}catch(error){setPaymentError(requestMessage(error));return;}}
      if(printReceipt)onPreviewReceipt?.(demoReceipt(received,method,setup));
      setInvoiceNumber(previous => previous + 1);
      resetBill();
      setPaymentError("");
      setCheckoutOpen(false);
      return;
    }
    if (!thumbnailToken || !catalogProducts) {
      if(printReceipt)onPreviewReceipt?.(demoReceipt(received,method,setup));
      setInvoiceNumber(previous => previous + 1);
      resetBill();
      setCheckoutOpen(false);
      setNotice("Demo checkout completed.");
      return;
    }
    if (!checkoutQuote) return;
    paymentLock.current = true;
    setPaymentBusy(true);
    setPaymentError("");
    try {
      if (!checkoutAttempt.current) {
        const amount = checkoutQuote.quote.totals.total;
        const payments: CheckoutRequest["payments"] = method === "mixed" ? setup.mixedPayments ?? []
          : method === "credit" || Number(amount) === 0 ? [] : [{
            method: method === "cash" ? "CASH" : method === "card" ? "CARD" : "MOBILE",
            amount,
            tendered: method === "cash" ? received.toFixed(2) : undefined,
            accountId: method === "cash" ? undefined : setup.accountId,
            cardTerminalId: method === "card" ? setup.cardTerminalId : undefined,
            reference: method === "card" ? setup.cardReference : undefined,
            mobilePaymentType: method === "mobile" ? setup.mobilePaymentType : undefined,
          }];
        if (method === "mixed" && payments.length < 1) throw new Error("Enter the amounts received for this mixed payment.");
        if (payments.some(line => line.method !== "CASH" && !line.accountId)) throw new Error("Select the account receiving this payment.");
        // The list is scoped by the server to the signed-in terminal and
        // employee. Recheck it before a new posting; never alter an uncertain retry.
        let registers = await retailRequest<Register[]>("/cash-registers", thumbnailToken);
        if (!registers.some(row => row.cashSession_registerId_list.length)) {
          if (!await ensureRetailRegister(thumbnailToken)) throw new Error(si ? "මුදල් ලාච්චුව විවෘත කරන්න." : "Open the cash register before completing the sale.");
          registers = await retailRequest<Register[]>("/cash-registers", thumbnailToken);
        }
        const sessions = registers.flatMap(row => row.cashSession_registerId_list);
        if (sessions.length !== 1) throw new Error(si ? "මෙම පර්යන්තයට එක් විවෘත මුදල් ලාච්චුවක් අවශ්‍යයි." : "Exactly one active cash session is required at this terminal. Resolve the register sessions before completing the sale.");
        const cashSessionId = sessions[0].id;
        const body: CheckoutRequest = {
          ...checkoutQuote.cart,
          heldBillId,
          credit: method === "credit" || setup.creditRemainder || undefined,
          cashSessionId,
          notes: notes.trim().slice(0, 500) || undefined,
          payments,
        };
        checkoutAttempt.current = { key: newRequestKey(), body };
      }
      const { body, key } = checkoutAttempt.current;
      const sale = await retailRequest<PostedSale>("/pos/checkout", thumbnailToken, body, key);
      resetBill();
      setCheckoutOpen(false);
      setNotice(`${saleInvoice(sale.document)} · ${si ? "විකිණීම සුරකින ලදී." : "Sale recorded."}`);
      onSalePosted?.(sale, printReceipt);
    } catch (error) {
      if (error instanceof RetailRequestError && error.status >= 400 && error.status < 500 && error.status !== 408) checkoutAttempt.current = null;
      const retry = checkoutAttempt.current !== null;
      setRetryPending(retry);
      setPaymentError(retry ? "Payment status could not be confirmed. Retry to check the same sale." : requestMessage(error));
    } finally {
      paymentLock.current = false;
      setPaymentBusy(false);
    }
  };

  const focusSearch = useCallback(() => {
    setNumericEntry(null);
    searchRef.current?.focus();
    if (searchKeyboardEnabled && !mobileLayout) setTouchTarget("search");
  }, [searchKeyboardEnabled, mobileLayout]);

  useEffect(() => {
    if(!billingRef)return;
    billingRef.current={hasBill:()=>cart.length>0,paymentPending:()=>paymentLock.current||checkoutAttempt.current!==null||mixedPaymentPending.current,hold:holdSale,discard:clearSale};
    return ()=>{billingRef.current=null;};
  });
  useEffect(() => {
    if (!active || checkoutOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (paymentLock.current || modal || event.defaultPrevented || event.isComposing || event.repeat || document.querySelector('[role="dialog"], [role="listbox"]')) return;
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }

      const actions: Record<string, () => void> = {
        F2: () => setModal("scan"),
        F3: focusSearch,
        F4: () => setModal("hold"),
        F5: () => setModal("recall"),
        F6: () => setModal("discount"),
        F7: () => setModal("clear"),
        F8: () => setModal("customer"),
        F9: () => {
          const focusedInput = [...quantityInputs.current.values()].find(input => input === document.activeElement);
          if (focusedInput) {
            focusedInput.blur();
          } else void startCheckout();
        },
      };

      const action = actions[event.key];

      if (action) {
        event.preventDefault();
        action();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  });

  // Shared bill markup; checkout uses the same cart and visual components
  // with all editing controls omitted, rather than maintaining a second bill.
  const renderBillDetails = (readOnly: boolean) => (
    <>
          <div className="pos-bill-heading">
            <div>
              <ShoppingCartOutlined />
              <h2>
                {readOnly ? (si ? "බිල් විස්තර" : "Bill Details") : t("Current Bill")}
              </h2>
            </div>

            <span className="pos-bill-item-count">
              {cart.length} {si ? t("Items") : cart.length === 1 ? "item" : "items"}
            </span>
          </div>

          <div className="pos-bill-customer pos-bill-summary-bar">
            <PersonAddAlt1 fontSize="small" aria-hidden="true" /><span title={t(customer)}>{t(customer)}</span>
            <small className="pos-bill-summary-reference" title={billReference}>{heldBillId || !liveCheckout || retailPreviewEnabled ? `${t("Bill No:")} ${billReference}` : billReference}</small>
          </div>
          {retailPreviewEnabled&&loyaltyRules.enabled&&loyaltyMember&&<div className="loyalty-bill">
            {loyaltyPolicy.points&&<strong>{si?"ලකුණු":"Points"}: {loyaltyMember.points}</strong>}
            {loyaltyPolicy.bills&&<span>{si?"බිල්පත්":"Bills"}: {loyaltyMember.version===loyaltyRules.version&&!loyaltyRules.repeat&&loyaltyMember.billCycles>0?(si?"සම්පූර්ණයි":"Completed"):(loyaltyMember.version===loyaltyRules.version?loyaltyMember.bills:0)+"/"+loyaltyRules.bills}</span>}
            {loyaltyPolicy.spending&&<span>{si?"වියදම":"Spending"}: {loyaltyMember.version===loyaltyRules.version&&!loyaltyRules.repeat&&loyaltyMember.spendingCycles>0?(si?"සම්පූර්ණයි":"Completed"):formatMoney(loyaltyMember.version===loyaltyRules.version?loyaltyMember.spending:0)+" / "+formatMoney(loyaltyRules.target)}</span>}
            <select aria-label={si?"ප්‍රතිලාභ":"Loyalty reward"} value={loyaltyChoice} onChange={e=>setLoyaltyChoice(e.target.value as LoyaltyChoice)}>
              <option value="none">{si?"ප්‍රතිලාභ නැත":"No reward"}</option>
              {loyaltyPolicy.points&&<option value="points">{si?"ලකුණු භාවිතය":"Redeem points"}</option>}
              {loyaltyRewards.some(r=>r.source==="bills")&&<option value="bill-milestone">{si?"බිල්පත් ප්‍රතිලාභය භාවිතය":"Redeem bill reward"}</option>}
              {loyaltyRewards.some(r=>r.source==="spending")&&<option value="spending-milestone">{si?"වියදම් ප්‍රතිලාභය භාවිතය":"Redeem spending reward"}</option>}
            </select>
          </div>}
          <div className={`pos-cart-table-wrap${cart.length === 0 ? " pos-cart-table-empty" : ""}`}>
            <table data-pos-columns="" data-pos-numeric="1 3 4 5" data-pos-center="6" className="pos-cart-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t("Item")}</th>
                  <th>{t("Unit Price")}</th>
                  <th>{t("Qty")}</th>
                  <th>{t("Total")}</th>
                  {!readOnly && <th aria-label={t("Actions")} />}
                </tr>
              </thead>

              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td
                      colSpan={readOnly ? 5 : 6}
                      className="pos-empty-cart"
                    >
                      <div className="pos-empty-bill-state" role="status">
                        <ShoppingCartOutlined aria-hidden="true" />
                        <strong>{t("No items added")}</strong>
                        <span>{t("Scan or select a product")}</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  cart.map((item, index) => {
                    const { product, quantity } = item;
                    const entryUnit = item.weightUnit ?? product.unit;
                    const inGrams = entryUnit === "g";
                    const entryQuantity = (inGrams ? Math.round(quantity * 1000) : quantity) || "";
                    const lineTotal = product.price * quantity - (item.discount ?? 0);
                    const mobileDraftValue = mobileQuantityDraft?.productId === product.id && mobileQuantityDraft.unit === entryUnit
                      ? mobileQuantityDraft.value
                      : String(entryQuantity);

                    return (
                      <tr key={product.id} className={!readOnly && lastAddedId === product.id ? "pos-last-added" : undefined}>
                        <td>{index + 1}</td>

                        <td>
                          <div className="pos-cart-product">
                            <span><ProductThumbnail id={product.thumbnailId} token={thumbnailToken} fallback={readOnly && ["🫗", "📦", "�", "□"].includes(billingProductFallback(product)) ? <Inventory2Outlined className="checkout-product-fallback-icon" aria-hidden="true" /> : billingProductFallback(product)}
                              style={{ width: 32, height: 32, objectFit: 'contain' }} /></span>

                            <div>
                              <strong>{(si ? product.sinhalaName || product.name : product.name).replace(/\s*·\s*/g, " ")}</strong>
                              {product.brand?.trim() && <small className="pos-cart-brand">{product.brand.trim()}</small>}
                              {!readOnly && lastAddedId === product.id && <span style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 }}>{t("Last added")}</span>}
                            </div>
                          </div>
                        </td>

                        <td>
                          {readOnly ? (
                            <span className={`checkout-readonly-price${item.originalPrice !== undefined ? " adjusted" : ""}`}><span className="pos-accounting-amount"><span>{si ? "රු." : "Rs."}</span><span>{product.price.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{product.unit !== "pcs" && <small className="pos-price-unit"> / {t(product.unit)}</small>}</span></span></span>
                          ) : (
                          <button type="button" className={`pos-unit-price-edit${item.originalPrice !== undefined ? " adjusted" : ""}`} aria-label={`${t("Change Unit Price")}: ${si ? product.sinhalaName || product.name : product.name}`} title={t("Change Unit Price")} onClick={() => { setPriceProductId(product.id); setPriceInput(String(product.price)); setPriceReason(item.priceReason ?? "old-stock"); setModal("unitPrice"); }}>
                            <span className="pos-accounting-amount"><span>{si ? "රු." : "Rs."}</span><span>{product.price.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{product.unit !== "pcs" && <small className="pos-price-unit"> / {t(product.unit)}</small>}</span></span>
                            <EditOutlined fontSize="small" />
                          </button>
                          )}
                          {item.originalPrice !== undefined && <small className="pos-original-price">{formatMoney(item.originalPrice)}</small>}
                        </td>

                        <td>
                          {readOnly ? <span className="checkout-readonly-qty">{formatQuantity(Number(entryQuantity))}{product.unit !== "pcs" && <small> {t(entryUnit)}</small>}</span> : <div className="pos-quantity-cell">
                            {product.unit === "pcs" ? (
                              <div className="pos-qty">
                                <button
                                  aria-label={`Decrease ${product.name}`}
                                  disabled={quantity === 0}
                                  onClick={() =>
                                    updateQuantity(
                                      product.id,
                                      quantity - 1
                                    )
                                  }
                                >
                                  −
                                </button>

                                <input
                                  key={mobileLayout ? `${product.id}-mobile-pcs` : `${product.id}-${quantity}`}
                                  ref={input => {
                                    if (input) quantityInputs.current.set(product.id, input);
                                    else quantityInputs.current.delete(product.id);
                                  }}
                                  aria-label={si ? `${product.sinhalaName || product.name} ප්‍රමාණය` : `${product.name} quantity`}
                                  type="text"
                                  inputMode={numericTouch ? "none" : "numeric"}
                                  value={mobileLayout ? mobileDraftValue : undefined}
                                  defaultValue={mobileLayout ? undefined : quantity || ""}
                                  enterKeyHint={mobileLayout ? "done" : undefined}
                                  onFocus={event => {
                                    setTouchTarget(current => current === "search" ? null : current);
                                    if (!mobileLayout) event.currentTarget.select();
                                    if (numericTouch) openNumeric(product.id, product.unit, event.currentTarget.value);
                                  }}
                                  onClick={event => { if (numericTouch) openNumeric(product.id, product.unit, event.currentTarget.value); }}
                                  onChange={event => {
                                    const value = event.currentTarget.value;
                                    if (mobileLayout) setMobileQuantityDraft({ productId: product.id, unit: entryUnit, value });
                                    else setNumericEntry(previous => previous?.productId === product.id ? {...previous,value} : previous);
                                  }}
                                  onBlur={event => {
                                    setNumericEntry(previous => previous?.productId === product.id ? null : previous);
                                    const raw = event.currentTarget.value.trim();
                                    const value = Number(raw);
                                    if (mobileLayout) setMobileQuantityDraft(previous => previous?.productId === product.id ? null : previous);
                                    else event.currentTarget.value = quantity ? String(quantity) : "";
                                    if (!raw && quantity === 0) return;
                                    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1) {
                                      setNotice(si ? "වලංගු ධන පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න." : "Enter a valid whole quantity greater than zero.", "warning");
                                      return;
                                    }
                                    updateQuantity(product.id, value);
                                  }}
                                  onKeyDown={event => {
                                    if (event.key === "Enter") {
                                      event.preventDefault();
                                      event.currentTarget.blur();
                                    } else if (event.key === "Escape") {
                                      event.currentTarget.value = quantity ? String(quantity) : "";
                                      event.currentTarget.blur();
                                    }
                                  }}
                                  style={{width:"3.2ch",minWidth:0,flex:"1 1 0",padding:0,border:0,background:"transparent",textAlign:"center",font:"inherit",fontWeight:700,color:"inherit"}}
                                />

                                <button
                                  aria-label={`Increase ${product.name}`}
                                  disabled={
                                    quantity + 1 > availableFor(product)
                                  }
                                  onClick={() =>
                                    updateQuantity(
                                      product.id,
                                      quantity + 1
                                    )
                                  }
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <div className="pos-measured-qty">
                                <input
                                  key={mobileLayout ? `${product.id}-mobile-${entryUnit}` : `${product.id}-${quantity}-${entryUnit}`}
                                  ref={input => {
                                    if (input) quantityInputs.current.set(product.id, input);
                                    else quantityInputs.current.delete(product.id);
                                  }}
                                  aria-label={`${product.name} quantity in ${t(entryUnit)}`}
                                  type="number"
                                  inputMode={numericTouch ? "none" : inGrams ? "numeric" : "decimal"}
                                  min={inGrams ? 1 : 0.001}
                                  step={inGrams ? 1 : 0.001}
                                  value={mobileLayout ? mobileDraftValue : undefined}
                                  defaultValue={mobileLayout ? undefined : entryQuantity}
                                  enterKeyHint={mobileLayout ? "done" : undefined}
                                  onFocus={event => {
                                    setTouchTarget(current => current === "search" ? null : current);
                                    if (!mobileLayout) event.currentTarget.select();
                                    if (numericTouch) openNumeric(product.id, entryUnit, event.currentTarget.value);
                                  }}
                                  onClick={event => { if (numericTouch) openNumeric(product.id, entryUnit, event.currentTarget.value); }}
                                  onChange={event => {
                                    const value = event.currentTarget.value;
                                    if (mobileLayout) setMobileQuantityDraft({ productId: product.id, unit: entryUnit, value });
                                    else setNumericEntry(previous => previous?.productId === product.id ? {...previous,value} : previous);
                                  }}
                                  onBlur={event => {
                                    setNumericEntry(previous => previous?.productId === product.id ? null : previous);
                                    const input = event.currentTarget;
                                    const value = input.valueAsNumber;
                                    const invalid = input.validity.badInput || input.validity.rangeUnderflow || input.validity.stepMismatch;
                                    if (mobileLayout) setMobileQuantityDraft(previous => previous?.productId === product.id ? null : previous);
                                    else input.value = String(entryQuantity);
                                    if (invalid) {
                                      setNotice(
                                        si ? "වලංගු ප්‍රමාණයක් ඇතුළත් කරන්න." : inGrams
                                          ? "Enter a whole number of grams greater than zero."
                                          : "Enter a valid quantity greater than zero, with up to three decimal places.",
                                        "warning"
                                      );
                                    } else if (Number.isFinite(value)) {
                                      updateQuantity(product.id, inGrams ? value / 1000 : value);
                                    }
                                  }}
                                  onKeyDown={event => {
                                    if (event.key === "Enter") {
                                      event.preventDefault();
                                      event.currentTarget.blur();
                                    } else if (event.key === "Escape") {
                                      event.currentTarget.value = String(entryQuantity);
                                      event.currentTarget.blur();
                                    }
                                  }}
                                />

                                {product.unit === "kg" ? (
                                  <Select
                                    className="pos-weight-unit"
                                    variant="standard"
                                    disableUnderline
                                    inputProps={{ "aria-label": si ? "බර ඒකකය" : "Weight unit" }}
                                    value={entryUnit}
                                    renderValue={value => (
                                      <span className="pos-weight-unit-label">
                                        {t(value)}
                                        <ArrowDropDown aria-hidden="true" />
                                      </span>
                                    )}
                                    sx={{
                                      "&& .MuiSelect-select": { padding: "2px 4px", paddingRight: "4px !important", minWidth: 0 },
                                      "& .MuiSelect-icon": { display: "none" },
                                    }}
                                    MenuProps={{
                                      slotProps: {
                                        paper: {
                                          sx: {
                                            mt: 0.5,
                                            border: "1px solid #cde4d3",
                                            borderRadius: 2,
                                            "& .MuiMenuItem-root": { fontSize: 14, minHeight: 36 },
                                            "& .MuiMenuItem-root.Mui-selected": {
                                              backgroundColor: "#e2f6e7",
                                              color: "#005b19",
                                              fontWeight: 700,
                                            },
                                          },
                                        },
                                      },
                                    }}
                                    onChange={event => {
                                      const weightUnit = event.target.value === "g" ? "g" : "kg";
                                      setCart(previous => previous.map(line =>
                                        line.product.id === product.id ? { ...line, weightUnit } : line
                                      ));
                                    }}
                                  >
                                    <MenuItem value="kg">{si ? "කිලෝග්‍රෑම් (kg)" : "Kilograms (kg)"}</MenuItem>
                                    <MenuItem value="g">{si ? "ග්‍රෑම් (g)" : "Grams (g)"}</MenuItem>
                                  </Select>
                                ) : (
                                  <span>{t(product.unit)}</span>
                                )}
                              </div>
                            )}
                          </div>}
                        </td>

                        <td className="pos-line-total">
                          <span className="pos-accounting-amount"><span>{si ? "රු." : "Rs."}</span><span>{lineTotal.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></span>
                          {readOnly && (item.discount ?? 0) > 0 && <small className="checkout-line-discount">{t("Discount")}: − {formatMoney(item.discount ?? 0)}</small>}
                        </td>

                        {!readOnly && <td>
                          <button
                            className="pos-remove"
                            aria-label={`Remove ${product.name}`}
                            onClick={() =>
                              removeProduct(product.id)
                            }
                          >
                            <DeleteOutlined fontSize="small" />
                          </button>
                        </td>}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

    </>
  );

  if (!active) return null;

  if (checkoutOpen) {
    const totals = checkoutQuote?.quote.totals;
    return (
      <PaymentCheckout
        language={language}
        defaultPrintReceipt={readReceiptAutoPrint(terminalId)}
        itemCount={cart.length}
        billDetails={renderBillDetails(true)}
        couponCode={appliedCoupon}
        productDiscount={cart.reduce((sum, item) => sum + (item.discount ?? 0), 0)}
        billDiscount={manualDiscount}
        couponDiscount={checkoutQuote?.quote.couponDiscount !== undefined ? Number(checkoutQuote.quote.couponDiscount) : couponDiscount}
        subtotal={totals ? Number(totals.subtotal) : subtotal}
        discount={totals ? Number(totals.discount) : discount}
        tax={totals ? Number(totals.tax) : tax}
        total={totals ? Number(totals.total) : grandTotal}
        customer={customer}
        registers={checkoutQuote?.registers}
        cardTerminal={checkoutQuote?.quote.cardTerminal}
        mobilePayment={checkoutQuote?.quote.mobilePayment}
        creditCustomer={checkoutQuote?.quote.customer}
        creditCustomerPhone={selectedCustomer?.id === checkoutQuote?.quote.customer?.id ? selectedCustomer?.phone : undefined}
        mixedDraft={mixedDraft}
        resumeCredit={resumeCredit}
        customerToken={thumbnailToken}
        onChooseCreditCustomer={checkoutQuote && thumbnailToken ? selectCheckoutCustomer : undefined}
        onApplyCreditCustomer={checkoutQuote && thumbnailToken ? async choice => { await selectCheckoutCustomer(choice); } : undefined}
        busy={paymentBusy}
        retryPending={retryPending}
        paymentError={paymentError}
        previewOnly={retailPreviewEnabled}
        onBack={() => {
          if (!paymentLock.current && !checkoutAttempt.current && (retailPreviewEnabled || !mixedPaymentPending.current)) {
            setMixedDraft(undefined);
            setResumeCredit(false);
            setPaymentError("");
            setCheckoutOpen(false);
          }
        }}
        onMixedPendingChange={onMixedPendingChange}
        onComplete={completePayment}
      />
    );
  }

  const billingActions = (
    <div className="pos-main-actions pos-top-actions" role="group" aria-label={si ? "බිල්පත් ක්‍රියා" : "Billing actions"}>
          <button
            className="pos-action pos-action-blue"
            type="button"
            aria-keyshortcuts="F4"
            aria-label={t("Hold Bill")}
            onClick={() => setModal("hold")}
          >
            <Pause />
            <span className="pos-action-label"><strong>{mobileLayout ? (si ? "රඳවන්න" : "Hold") : (si ? "බිල නවත්වන්න" : t("Hold Bill"))}</strong><kbd className="pos-action-key" aria-hidden="true">F4</kbd></span>
          </button>

          <button
            className="pos-action pos-action-green"
            type="button"
            aria-keyshortcuts="F5"
            aria-label={t("Recall Bill")}
            onClick={() => setModal("recall")}
          >
            <RestartAlt />
            <span className="pos-action-label"><strong>{mobileLayout ? (si ? "නැවත ගන්න" : "Recall") : t("Recall Bill")}</strong><kbd className="pos-action-key" aria-hidden="true">F5</kbd></span>
          </button>

          <button
            className="pos-action"
            type="button"
            aria-keyshortcuts="F6"
            aria-label={t("Discount (F6)")}
            onClick={() => setModal("discount")}
          >
            <LocalOfferOutlined />
            <span className="pos-action-label"><strong>{t("Discount (F6)").replace(/\s*\(F6\)$/, "")}</strong><kbd className="pos-action-key" aria-hidden="true">F6</kbd></span>
          </button>

          <button
            className="pos-action pos-action-red"
            type="button"
            aria-keyshortcuts="F7"
            aria-label={t("Clear Bill")}
            onClick={() => setModal("clear")}
          >
            <DeleteOutlined />
            <span className="pos-action-label"><strong>{mobileLayout ? (si ? "හිස් කරන්න" : "Clear") : t("Clear Bill")}</strong><kbd className="pos-action-key" aria-hidden="true">F7</kbd></span>
          </button>

          <button
            className="pos-action pos-action-customer"
            type="button"
            aria-keyshortcuts="F8"
            aria-label={t("Customer (F8)")}
            onClick={() => {
              setCustomerInput(
                customer === "Walk-in Customer"
                  ? ""
                  : customer
              );
              setModal("customer");
            }}
          >
            <PersonAddAlt1 />
            <span className="pos-action-label"><strong>{mobileLayout ? (si ? "පාරිභෝගික" : "Customer") : t("Customer (F8)").replace(/\s*\(F8\)$/, "")}</strong><kbd className="pos-action-key" aria-hidden="true">F8</kbd></span>
          </button>
        </div>
  );
  const listView = mobileLayout || productView === "list";
  const searchKeyboard = touchTarget === "search" && !numericEntry && !modal && (
    <div className={mobileLayout ? "pos-keyboard-overlay pos-mobile-search-keyboard" : "pos-keyboard-overlay"}
      ref={mobileLayout ? mobileKeyboardRef : undefined}>
      <SinhalaTouchKeyboard
        value={search}
        onChange={changeSearch}
        inputRef={searchRef}
        onDone={() => { if (mobileLayout) { setSearchKeyboardEnabled(false); searchRef.current?.blur(); setMobileSearchOpen(Boolean(search.trim())); } setTouchTarget(null); }}
        onClose={() => { if (mobileLayout) { searchRef.current?.blur(); setMobileSearchOpen(Boolean(search.trim())); } setSearchKeyboardEnabled(false); setTouchTarget(null); }}
      />
    </div>
  );

  return (
    <div className={`pos-page${mobileLayout ? " pos-mobile" : ""}`} data-billing-language={si?"si":"en"} inert={paymentBusy}>
      <h1 className="pos-visually-hidden">{t("Billing")}</h1>

      <AppSnackbar
        open={Boolean(notice)}
        message={t(notice)}
        severity={noticeSeverity}
        autoHideDuration={2000}
        onClose={() => setNotice("")}
      />

      <div className="pos-workspace">
        {!mobileLayout && billingActions}
        {/* PRODUCT PANEL */}
        <section className="pos-products-panel">
          <div className={`pos-products-body${!mobileLayout && !showCategories ? " pos-categories-hidden" : ""}`}>
            {(mobileLayout || showCategories) && <aside id="pos-categories" className="pos-category-sidebar">
              <h3>{t("Categories")}</h3>

              <div className="pos-category-list">
                {categories.map((category) => (
                  <button
                    key={category}
                    disabled={category !== "All Products" && categoryCount(category) === 0}
                    className={
                      !quickFilterActive && activeCategory === category
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      changeCategory(category)
                    }
                  >
                    <span className="pos-category-icon">
                      {categoryIcons[category]}
                    </span>

                    <span className="pos-category-label" title={`${t(category)} (${categoryCount(category)})`}>
                      {si && category === "Personal Care" ? "පුද්ගලික සත්කාර" : si && category === "Groceries" ? "සිල්ලර" : t(category)} <span className="pos-category-count">({categoryCount(category)})</span>
                    </span>
                  </button>
                ))}
              </div>
            </aside>}

            <div className="pos-product-content" ref={mobileSearchArea} onKeyDown={event => {
              if (mobileLayout && event.key === "Escape") {
                if (touchTarget === "search") {
                  event.preventDefault();
                  searchRef.current?.blur();
                  setSearchKeyboardEnabled(false);
                  setTouchTarget(null);
                  setMobileSearchOpen(Boolean(search.trim()));
                } else if (mobileSearchOpen) {
                  event.preventDefault();
                  setMobileSearchOpen(false);
                }
              }
            }}>
              <div className="pos-product-toolbar"><h3>{si ? "භාණ්ඩ" : "Products"}</h3>
              <div className="pos-product-toolbar-controls">
              {!mobileLayout && <>
                <button type="button" className="pos-catalogue-filter" aria-pressed={quickFilterActive} onClick={() => { setQuickSaleOnly(value => !value); setCurrentPage(0); }}><BoltOutlined/><span>{si ? "ක්ෂණික විකුණුම්" : "Quick Sale"}</span></button>
                <button type="button" className="pos-catalogue-filter" aria-expanded={showCategories} aria-controls={showCategories ? "pos-categories" : undefined} onClick={() => setShowCategories(value => !value)}><CategoryOutlined/><span>{!quickFilterActive && activeCategory !== "All Products" ? t(activeCategory) : (si ? "භාණ්ඩ වර්ග" : "Categories")}</span></button>
              </>}
              <div className="pos-view-switch" role="group" aria-label={si ? "භාණ්ඩ දර්ශනය" : "Product view"}>
                <button type="button" aria-pressed={productView === "grid"} aria-label={si ? "කාඩ්පත්" : "Card view"} title={si ? "කාඩ්පත්" : "Card view"} onClick={() => setProductView("grid")}><GridViewOutlined /></button>
                <button type="button" aria-pressed={productView === "list"} aria-label={si ? "ලැයිස්තුව" : "List view"} title={si ? "ලැයිස්තුව" : "List view"} onClick={() => setProductView("list")}><ViewListOutlined /></button>
              </div>
              </div>
              </div>
              <div className="pos-search-row">
                <label className="pos-search-field">
                  <Search />

                  <input
                    ref={searchRef}
                    value={search}
                    onFocus={() => { if (mobileLayout && search.trim()) setMobileSearchOpen(true); }}
                    onClick={() => { setNumericEntry(null); if (searchKeyboardEnabled && !mobileLayout) setTouchTarget("search"); if (mobileLayout && search.trim()) setMobileSearchOpen(true); }}
                    inputMode={mobileLayout && touchTarget === "search" ? "none" : undefined}
                    aria-controls={mobileLayout ? "pos-mobile-product-results" : undefined}
                    onChange={(event) =>
                      changeSearch(event.target.value)
                    }
                    aria-label={t("Search products by name, barcode or SKU...")}
                    aria-keyshortcuts="F3"
                    onKeyDown={event => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing && !event.repeat) {
                        event.preventDefault();
                        submitSearchBarcode();
                      }
                    }}
                    placeholder={t("Search products by name, barcode or SKU...")}
                  />
                  <kbd className="pos-search-shortcut" aria-hidden="true">F3</kbd>
                </label>

                <button type="button" className="pos-scan-button pos-compact-scan" onClick={() => setModal("scan")} aria-label={t("Scan (F2)")} title={t("Scan (F2)")}>
                  <QrCodeScanner />
                  <span>{t("Scan (F2)")}</span>
                </button>
                <button type="button" className="pos-scan-button pos-compact-language" onClick={() => {
                  if (touchTarget === "search") {
                    if (mobileLayout) { searchRef.current?.blur(); setMobileSearchOpen(Boolean(search.trim())); }
                    setSearchKeyboardEnabled(false);
                    setTouchTarget(null);
                  } else {
                    setNumericEntry(null);
                    if (mobileLayout) {
                      searchRef.current?.blur();
                      setMobileSearchOpen(Boolean(search.trim()));
                    }
                    setSearchKeyboardEnabled(true);
                    setTouchTarget("search");
                  }
                }} aria-pressed={mobileLayout ? touchTarget === "search" : searchKeyboardEnabled} aria-label={t("Toggle Sinhala touch keyboard")}>සිංහල</button>
              </div>

              {mobileLayout && searchKeyboard}
              <div id="pos-mobile-product-results"
                className={`pos-mobile-results${mobileLayout && touchTarget === "search" ? " pos-mobile-results-keyboard-open" : ""}`}
                hidden={mobileLayout && (!mobileSearchOpen || !search.trim() || Boolean(modal) || Boolean(numericEntry))}>
              <div className={`pos-product-grid${listView ? " pos-product-grid-list" : ""}`}>
                {visible.length === 0 ? (
                  <div className="pos-empty-products">
                    {quickFilterActive && !search.trim() ? (si ? "ක්ෂණික විකුණුම් සඳහා භාණ්ඩ තෝරා නැත." : "No Quick Sale products selected.") : t("No products found.")}
                  </div>
                ) : (
                  visible.map((product) => (
                    <button
                      key={product.id}
                      className="pos-product-card"
                      disabled={product.stock <= 0}
                      onClick={() => {
                        if (addProduct(product)) {
                          if (mobileLayout) setSearchKeyboardEnabled(false);
                          changeSearch("");
                        }
                      }}
                    >
                      <div
                        className="pos-product-image"
                        style={{
                          background: product.color,
                        }}
                      >
                        <ProductThumbnail id={product.thumbnailId} token={thumbnailToken} fallback={billingProductFallback(product)} />
                      </div>

                      <div className="pos-product-name" title={(si ? product.sinhalaName || product.name : product.name).replace(/\s*·\s*/g, " ")}>
                        {(si ? product.sinhalaName || product.name : product.name).replace(/\s*·\s*/g, " ")}
                      </div>
                      {(!listView || product.brand?.trim()) && <div className="pos-product-brand" title={product.brand?.trim() || undefined}>{product.brand?.trim() || (si ? "වෙළඳ නාමය සඳහන් කර නැත" : "Brand not specified")}</div>}

                      <div className="pos-product-price">
                        {formatMoney(product.price)}
                        {product.unit !== "pcs" && (
                          <small>/{t(product.unit)}</small>
                        )}
                      </div>

                      <div
                        className={`pos-stock ${
                          product.stock <= 0 ? "out" : product.stock <= (product.reorderLevel ?? 0) ? "low" : ""
                        }`}
                      >
                        {!mobileLayout ? (
                          <span
                            className="pos-stock-label"
                            title={si
                              ? `තොගය: ${product.unit === "pcs" ? "ඒකක" : t(product.unit)} ${formatQuantity(product.stock)}`
                              : `Stock: ${formatQuantity(product.stock)} ${product.unit === "pcs" ? (product.stock === 1 ? "unit" : "units") : product.unit}`}
                          >
                            {si
                              ? `${product.unit === "pcs" ? "ඒකක" : t(product.unit)} ${formatQuantity(product.stock)}`
                              : `${formatQuantity(product.stock)} ${product.unit === "pcs" ? (product.stock === 1 ? "unit" : "units") : product.unit}`}
                          </span>
                        ) : si
                          ? `තොගය: ${product.unit === "pcs" ? "ඒකක" : t(product.unit)} ${formatQuantity(product.stock)}`
                          : `Stock: ${formatQuantity(product.stock)} ${product.unit === "pcs" ? (product.stock === 1 ? "unit" : "units") : product.unit}`}
                        {!listView && product.stock > 0 && <span className="pos-card-add" aria-hidden="true">+ {t("Add")}</span>}
                      </div>
                      {listView && <span className="pos-list-add-slot" aria-hidden="true">{product.stock > 0 && <span className="pos-card-add">+ {t("Add")}</span>}</span>}
                    </button>
                  ))
                )}
              </div>

              {pageCount > 1 && <div className="pos-pagination">
                <button
                  aria-label={t("Previous page")}
                  disabled={currentPage === 0}
                  onClick={() =>
                    setCurrentPage((page) =>
                      Math.max(0, page - 1)
                    )
                  }
                >
                  ‹
                </button>

                {Array.from(
                  { length: pageCount },
                  (_, index) => (
                    <button
                      key={index}
                      aria-label={`Page ${index + 1}`}
                      className={`pos-page-dot ${
                        currentPage === index
                          ? "active"
                          : ""
                      }`}
                      onClick={() => setCurrentPage(index)}
                    />
                  )
                )}

                <button
                  aria-label={t("Next page")}
                  disabled={currentPage >= pageCount - 1}
                  onClick={() =>
                    setCurrentPage((page) =>
                      Math.min(pageCount - 1, page + 1)
                    )
                  }
                >
                  ›
                </button>
              </div>}
              </div>
            </div>
          </div>
        </section>

        {/* CURRENT BILL */}
        <section className="pos-bill-panel">
          {renderBillDetails(false)}

          <div className="pos-coupon">
            <label>
              <LocalOfferOutlined />

              <input
                value={coupon}
                onChange={(event) => {
                  setCoupon(event.target.value);
                  setAppliedCoupon(undefined);
                }}
                placeholder={t("Enter coupon code...")}
              />
            </label>

            <button onClick={applyCoupon}>{t("Apply")}</button>
          </div>

          {mobileLayout && billingActions}

          <div className="pos-totals">
            <div>
              <span>{t("Subtotal")}</span>
              <strong>{formatMoney(subtotal)}</strong>
            </div>

            <div>
              <span>{t("Discount")}</span>
              <strong>− {formatMoney(baseDiscount)}</strong>
            </div>

            {loyalty.discount>0&&<div><span>{si?"ප්‍රතිලාභ වට්ටම":"Loyalty reward"}</span><strong>− {formatMoney(loyalty.discount)}</strong></div>}
            <div>
              <span>{liveCheckout ? (si ? "බදු" : "Tax") : `${si ? "බදු" : "Tax"} (VAT ${TAX_RATE * 100}%)`}</span>
              <strong>{liveCheckout && cart.length ? (si ? "ගෙවීමේදී ගණනය කෙරේ" : "Calculated at checkout") : formatMoney(tax)}</strong>
            </div>
          </div>

          <div className="pos-grand-total">
            <div className="pos-grand-total-label"><strong>{liveCheckout && cart.length ? (si ? "ඇස්තමේන්තුගත මුළු මුදල" : "Estimated total") : t("Total Amount")}</strong>
            </div>
            <strong>{formatMoney(grandTotal)}</strong>
          </div>

          <button
            className="pos-pay-button"
            aria-keyshortcuts="F9"
            disabled={!canPay || paymentBusy}
            onClick={() => void startCheckout()}
          >
            <CreditCard />
            <span className="pos-pay-label">{t("Proceed to Payment (F9)").replace(/\s*\(F9\)$/, "")}{!mobileLayout && <span className="pos-pay-key"> (F9)</span>}</span>
          </button>
        </section>
        {!mobileLayout && searchKeyboard}
        {numericEntry && numericItem && numericTouch && !modal && (
          <div className="pos-keyboard-overlay pos-numeric-keyboard-overlay">
            <SinhalaTouchKeyboard
              key={String(numericEntry.productId) + numericEntry.unit}
              numericOnly
              allowDecimal={numericEntry.unit !== "pcs" && numericEntry.unit !== "g"}
              value={numericEntry.value}
              inputRef={numericInputRef}
              onChange={value => {
                if (numericInputRef.current) numericInputRef.current.value = value;
                setNumericEntry(previous => previous ? {...previous,value} : previous);
              }}
              onDone={() => {
                if (!numericValid) {
                  setNotice(numericQuantity > numericItem.product.stock ? stockWarning(numericItem.product) : si ? "වලංගු ප්‍රමාණයක් ඇතුළත් කරන්න." : "Enter a valid quantity greater than zero.", "warning");
                  return;
                }
                numericInputRef.current?.blur();
                setNumericEntry(null);
              }}
              onClose={() => {
                const input = numericInputRef.current;
                if (input) {
                  input.value = numericItem.quantity ? String(numericEntry.unit === "g" ? Math.round(numericItem.quantity * 1000) : numericItem.quantity) : "";
                  input.blur();
                }
                setNumericEntry(null);
              }}
            />
          </div>
        )}
      </div>


      {/* DIALOGS */}
      <BarcodeScannerDialog open={modal === "scan"} title={t("Scan Barcode")} language={language} disabled={paymentBusy}
        label={t("Barcode or SKU")} placeholder={t("Barcode or SKU")} submitLabel={t("Add Product")}
        onClose={()=>{if(!paymentLock.current)setModal(null);}}
        onScan={code=>{
          if (!processBarcode(code)) throw new Error(si ? "භාණ්ඩය බිලට එක් කළ නොහැක. බාර්කෝඩ් එක සහ තොගය පරීක්ෂා කරන්න." : "Unable to add product. Check the barcode and available stock.");
          setModal(null);
        }}/>
      <Dialog
        open={modal !== null && modal !== "scan"}
        onClose={() => { if (!paymentLock.current) setModal(null); }}
        fullWidth
        maxWidth="xs"
        className={modal === "customer" ? `pos-customer-dialog${touchTarget === "customer" ? " pos-customer-keyboard-dialog" : ""}` : undefined}
        slotProps={{
          paper: {
            sx: { borderRadius: "12px" },
            className: `pos-dialog pos-billing-dialog${modal === "unitPrice" ? " pos-unit-price-dialog" : modal && modal !== "scan" ? ` pos-billing-dialog-refined pos-billing-dialog-${si ? "si" : "en"}${modal === "hold" ? " pos-hold-dialog" : ""}` : ""}`,
          },
        }}
      >
        <DialogTitle
          sx={{
            fontWeight: 750,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Box sx={{display:"flex",alignItems:"center",gap:1}}>{modal === "unitPrice" && <LocalOfferOutlined fontSize="small" />}{modal ? t(modalTitle[modal]) : ""}</Box>

          <IconButton aria-label={si ? "වසන්න" : "Close dialog"} disabled={paymentBusy} onClick={() => setModal(null)}>
            <Close />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          {modal === "unitPrice" && priceItem && <Box className="pos-price-editor">
            <Box className="pos-price-product">
              <Box className="pos-price-product-identity">
                <Box className="pos-price-product-thumbnail">
                  <ProductThumbnail id={priceItem.product.thumbnailId} token={thumbnailToken} fallback={billingProductFallback(priceItem.product)}
                    style={{width:36,height:36,objectFit:"contain"}} />
                </Box>
                <Box sx={{minWidth:0}}>
                  <Typography sx={{fontWeight:700,overflowWrap:"anywhere"}}>{si ? priceItem.product.sinhalaName || priceItem.product.name : priceItem.product.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{si ? "ප්‍රමාණය" : "Quantity"}: {formatQuantity(priceItem.quantity)} {priceItem.product.unit === "pcs" ? (si ? "ඒකක" : "units") : t(priceItem.product.unit)}</Typography>
                </Box>
              </Box>
              <Box className="pos-price-default">
                <Typography variant="body2">{si ? "සාමාන්‍ය ඒකක මිල" : "Default unit price"}</Typography>
                <strong>{formatMoney(priceItem.originalPrice ?? priceItem.product.price)}{priceItem.product.unit !== "pcs" ? " / " + t(priceItem.product.unit) : ""}</strong>
              </Box>
            </Box>
            {!canEditUnitPrice && <Alert severity="info">{si ? "මිල වෙනස් කිරීමට සේවාදායකයේ අනුමැතිය අවශ්‍යයි." : "Price adjustments require server-side authorization. They are not enabled for live transactions yet."}</Alert>}
            <Box className="pos-price-entry">
              <Box className="pos-price-entry-label">
                <Typography variant="body2" component="span" sx={{fontWeight:600}}>{si ? "නව ඒකක මිල" : "New unit price"}</Typography>
                <Button className="pos-price-restore" variant="text" size="small" startIcon={<RestartAlt fontSize="small" />} disabled={!canEditUnitPrice} onClick={() => setPriceInput(String(priceItem.originalPrice ?? priceItem.product.price))}>{si ? "සාමාන්‍ය මිල" : "Restore default price"}</Button>
              </Box>
              <TextField autoFocus fullWidth size="small" inputRef={priceKeyboardRef} slotProps={{htmlInput:{inputMode:numericTouch ? "none" : "decimal", "aria-label":si ? "නව ඒකක මිල" : "New unit price (Rs.)"}}} value={priceInput} onChange={e => setPriceInput(e.target.value)} onFocus={() => { if (numericTouch) setPriceKeyboardOpen(true); }} onClick={() => { if (numericTouch) setPriceKeyboardOpen(true); }} disabled={!canEditUnitPrice} />
            </Box>
            {numericTouch && canEditUnitPrice && priceKeyboardOpen && <SinhalaTouchKeyboard numericOnly value={priceInput} inputRef={priceKeyboardRef} onChange={setPriceInput} onDone={() => setPriceKeyboardOpen(false)} onClose={() => setPriceKeyboardOpen(false)} />}
            <TextField select fullWidth size="small" label={si ? "හේතුව" : "Reason"} value={priceReason} onChange={e => setPriceReason(e.target.value)} disabled={!canEditUnitPrice}>
              <MenuItem value="old-stock">{si ? "පැරණි තොගයේ මිල" : "Older stock price"}</MenuItem>
              <MenuItem value="printed">{si ? "මුද්‍රිත මිල" : "Printed product price"}</MenuItem>
              <MenuItem value="correction">{si ? "මිල නිවැරදි කිරීම" : "Price correction"}</MenuItem>
            </TextField>
            <Box className="pos-price-total">
              <Box className="pos-price-total-main">
                <Typography variant="body2" sx={{fontWeight:600}}>{si ? "නව එකතුව" : "New line total"}</Typography>
                <strong>{validUnitPrice ? formatMoney(roundMoney(Number(priceInput) * priceItem.quantity - Math.min(priceItem.discount ?? 0, Number(priceInput) * priceItem.quantity))) : "—"}</strong>
              </Box>
              <Typography variant="caption">{formatQuantity(priceItem.quantity)} {priceItem.product.unit === "pcs" ? (si ? "ඒකක" : "units") : t(priceItem.product.unit)} × {validUnitPrice ? formatMoney(Number(priceInput)) : "—"}{(priceItem.discount ?? 0) > 0 && (si ? " · වට්ටම ඇතුළත්" : " · discount included")}</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">{si ? "මෙම මිල වෙනස් කිරීම අදාළ වන්නේ මෙම බිල්පතට පමණි." : "Applies to this bill line only; the catalog price is unchanged."}</Typography>
          </Box>}


          {modal === "hold" && (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Typography className="pos-dialog-question">
                {t("Save the current bill and start a new sale?")}
              </Typography>

              <Box className="pos-dialog-summary">
                <div><span>{si ? "බිල් අංකය" : "Bill number"}</span><strong>{billReference}</strong></div>
                <div><span>{t("items")}</span><strong>{cart.length}</strong></div>
                <div><span>{liveCheckout ? (si ? "ඇස්තමේන්තුගත මුදල" : "Estimated total") : (si ? "මුළු මුදල" : "Total amount")}</span><strong><FinancialAmount value={formatMoney(grandTotal)} /></strong></div>
              </Box>
            </Box>
          )}

          {modal === "recall" && (
            <Box sx={{ display: "grid", gap: 1 }}>
              {thumbnailToken ? (
                heldListState.loading ? <Typography role="status">{si ? "බිල්පත් පූරණය වෙමින් පවතී…" : "Loading held bills…"}</Typography>
                  : heldListState.error ? <Alert severity={retailPreviewEnabled ? "info" : "error"}>{retailPreviewEnabled ? (si ? "නවතා ඇති සජීවී බිල්පත් ලබාගත නොහැක." : "Live held bills are unavailable in preview.") : heldListState.error}</Alert>
                  : savedBills.length === 0 ? <Box className="pos-dialog-empty"><ShoppingCartOutlined />{t("No held sales available.")}</Box>
                  : <ul className="pos-held-list" aria-label={si ? "රඳවා ඇති බිල්පත්" : "Held bills"}>
                    {savedBills.map(bill => (
                      <li key={bill.id}>
                        <button type="button" className="pos-held-row" disabled={paymentBusy} onClick={() => void recallSavedBill(bill.id)}>
                          <span className="pos-held-identity">
                            <strong>{heldBillLabel(bill.id)}</strong>
                            <span>{bill.customer?.name || t("Walk-in Customer")}</span>
                          </span>
                          <span className="pos-held-meta">
                            <span>{bill.heldBillItem_heldBillId_list.length} {si ? t("items") : bill.heldBillItem_heldBillId_list.length === 1 ? "item" : "items"}</span>
                          </span>
                          <ChevronRight fontSize="small" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
              ) : heldSales.length === 0 ? (
                <Alert severity="info">
                  {t("No held sales available.")}
                </Alert>
              ) : (
                <ul className="pos-held-list" aria-label={si ? "රඳවා ඇති බිල්පත්" : "Held bills"}>
                  {heldSales.map(sale => (
                    <li key={sale.id}>
                      <button type="button" className="pos-held-row" disabled={paymentBusy} onClick={() => recallSale(sale)}>
                        <span className="pos-held-identity">
                          <strong>{sale.id}</strong>
                          <span>{sale.customer === "Walk-in Customer" ? t("Walk-in Customer") : sale.customer}</span>
                        </span>
                        <span className="pos-held-meta">
                          <strong>{formatMoney(Math.max(0,sale.items.reduce((sum,item)=>sum+item.product.price*item.quantity-(item.discount??0),0)-sale.discount-sale.couponDiscount))}</strong>
                          <span>{sale.items.length} {si ? t("items") : sale.items.length === 1 ? "item" : "items"}</span>
                        </span>
                        <ChevronRight fontSize="small" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Box>
          )}

          {modal === "discount" && (
            <Box className="pos-dialog-discount-content" sx={{ display: "grid", gap: 2 }}>
              <Typography className="pos-dialog-discount-label" variant="body2">{t("Discount Type")}</Typography>
              <Box className="pos-dialog-discount-modes" role="group" aria-label={t("Discount Type")} sx={{display:"flex",gap:1,flexWrap:"wrap"}}>
                {(["amount","percent"] as const).map(mode => <Button key={mode} className={discountMode === mode ? "pos-dialog-selected" : "pos-dialog-neutral"} variant="outlined" aria-pressed={discountMode === mode} onClick={() => setDiscountMode(mode)}>{mode === "amount" ? t("Fixed Amount (Rs.)") : t("Percentage (%)")}</Button>)}
              </Box>

              <TextField
                className="pos-discount-value"
                fullWidth
                size={mobileLayout ? "medium" : "small"}
                type="number"
                label={t("Discount Value")}
                value={discountInput}
                onChange={(event) =>
                  setDiscountInput(event.target.value)
                }
              />

              <Box className="pos-dialog-summary">
                <div><span>{si ? "උප එකතුව" : "Subtotal"}</span><strong><FinancialAmount value={formatMoney(subtotal)} /></strong></div>
                <div><span>{si ? "බිලේ වට්ටම" : "Bill discount"}</span><strong><FinancialAmount value={formatMoney(roundMoney(Math.min(subtotal,Math.max(0,(Number(discountInput)||0)*(discountMode === "percent" ? subtotal/100 : 1)))))} /></strong></div>
                <div><span>{si ? "ඇස්තමේන්තුගත නව එකතුව" : "Estimated new total"}</span><strong><FinancialAmount value={formatMoney(roundMoney(Math.max(0,subtotal - Math.min(subtotal,roundMoney(Math.min(subtotal,Math.max(0,(Number(discountInput)||0)*(discountMode === "percent" ? subtotal/100 : 1)))) + couponDiscount + cart.reduce((sum,item)=>sum+(item.discount??0),0)))*(liveCheckout ? 1 : 1+TAX_RATE)))} /></strong></div>
              </Box>
            </Box>
          )}

          {modal === "clear" && (
            <Box className="pos-dialog-clear-content" sx={{ display: "grid", gap: 2 }}>
              <Alert severity="warning" className="pos-clear-warning">
                <span className="pos-clear-warning-text">{t("This will remove all products from the current bill.")}</span>
              </Alert>

              <Box className="pos-dialog-summary"><div><span>{liveCheckout ? (si ? "ඇස්තමේන්තුගත මුදල" : "Estimated total") : (si ? "මුළු මුදල" : "Total amount")}</span><strong><FinancialAmount value={formatMoney(grandTotal)} /></strong></div></Box>
            </Box>
          )}

          {modal === "customer" && (
            <Box sx={{ display: "grid", gap: 2 }}>
              {thumbnailToken ? <Autocomplete<CustomerChoice>
                open
                disablePortal
                forcePopupIcon={false}
                className="pos-customer-search"
                options={customerDirectory ? (resumeCredit || mixedDraft ? customerDirectory.rows : [{ id: "", name: t("Walk-in Customer") }, ...customerDirectory.rows]) : []}
                value={selectedCustomer ?? null}
                inputValue={customerInput}
                loading={!customerDirectory}
                loadingText={si ? "පාරිභෝගිකයන් පූරණය වෙමින් පවතී…" : "Loading customers…"}
                noOptionsText={si ? "ගැළපෙන පාරිභෝගිකයන් නැත." : "No matching customers"}
                onInputChange={(_, value, reason) => {
                  if (reason === "input" || reason === "clear") setCustomerInput(value);
                }}
                onChange={(_, choice, reason) => {
                  if (reason === "selectOption" && choice) chooseCustomer(choice.id ? choice : undefined);
                }}
                getOptionLabel={row => row.name}
                getOptionKey={row => row.id}
                isOptionEqualToValue={(row, value) => row.id === value.id}
                filterOptions={(rows, { inputValue }) => {
                  const query = inputValue.trim().toLowerCase();
                  return rows.filter(row => `${row.name} ${row.code ?? ""} ${row.phone ?? ""} ${row.id}`.toLowerCase().includes(query)
                    || matchesSinglish(query, row.name)).slice(0, 51);
                }}
                slotProps={{ paper: { className: "pos-customer-options" }, popper: { className: "pos-customer-results-popper" } }}
                renderOption={({ key, ...optionProps }, row) => <li key={key} {...optionProps}>
                  <div><strong>{row.name}</strong>
                    {row.id && <small>{[row.code, row.phone].filter(Boolean).join(" · ")}</small>}
                     {(resumeCredit || mixedDraft) && row.creditEnabled !== undefined && <small style={{color:row.creditEnabled ? "var(--pos-primary,#004535)" : "#a33b36"}}>{row.creditEnabled ? (si ? "ණය පහසුකම ඇත" : "Credit enabled") : (si ? "ණය පහසුකම නැත" : "Credit disabled")}</small>}
                  </div>
                </li>}
                renderInput={params => <TextField {...params} autoFocus inputRef={customerRef}
                  slotProps={{
                    ...params.slotProps,
                    htmlInput: {
                      ...params.slotProps.htmlInput,
                      ...(mobileLayout && touchTarget === "customer" ? { inputMode: "none" as const } : {}),
                    },
                  }}
                  label={si ? "නම, දුරකථන අංකය හෝ කේතය" : "Name, phone or customer code"} />}
              /> : <TextField
                fullWidth
                label={t("Customer Name")}
                inputRef={customerRef}
                slotProps={{htmlInput:{inputMode:mobileLayout && touchTarget === "customer" ? "none" : undefined}}}
                value={customerInput}
                onChange={(event) =>
                  setCustomerInput(event.target.value)
                }
              />}

              <SinglishSuggestions enabled={si} value={customerInput} onChange={setCustomerInput}/>

              {thumbnailToken ? customerDirectory?.error && <Alert severity={retailPreviewEnabled ? "info" : "error"}>{retailPreviewEnabled ? (si ? "සජීවී පාරිභෝගික දත්ත ලබාගත නොහැක." : "Live customer data is unavailable in preview.") : customerDirectory.error}</Alert> : <Button
                variant="contained"
                onClick={() => {
                  setCustomer(
                    customerInput.trim() ||
                      "Walk-in Customer"
                  );
                  setModal(null);
                }}
              >
                {t("Save Customer")}
              </Button>}
            </Box>
          )}


        </DialogContent>

        {modal !== "scan" && <DialogActions className={modal === "hold" || modal === "recall" || modal === "discount" || modal === "clear" ? "pos-dialog-standard-footer" : undefined}>
          {modal === "customer" && <Button className={touchTarget === "customer" ? "pos-dialog-selected pos-customer-keyboard-toggle" : "pos-dialog-neutral pos-customer-keyboard-toggle"} variant="outlined" aria-pressed={touchTarget === "customer"} onClick={() => { if (mobileLayout) customerRef.current?.blur(); setTouchTarget(current => current === "customer" ? null : "customer"); }}>{t("⌨ Sinhala Touch Keyboard")}</Button>}
          <Button className="pos-dialog-neutral" variant="outlined" disabled={paymentBusy} onClick={() => { setTouchTarget(null); setModal(null); }}>
            {t("Cancel")}
          </Button>
          {modal === "unitPrice" && priceItem && <Button className="pos-dialog-confirm pos-price-apply" variant="contained" disabled={paymentBusy || !canEditUnitPrice || !validUnitPrice} onClick={() => { if (!canEditUnitPrice || !validUnitPrice) return; const newPrice = Number(priceInput); setCart(previous => previous.map(item => { if (item.product.id !== priceProductId) return item; const original = item.originalPrice ?? item.product.price; return {...item, product:{...item.product,price:newPrice},originalPrice:newPrice === original ? undefined : original,priceReason:newPrice === original ? undefined : priceReason,discount:item.discount ? Math.min(item.discount,roundMoney(newPrice * item.quantity)) : undefined}; })); setModal(null); }}>{si ? "මිල යොදන්න" : "Apply Price"}</Button>} 
          {modal === "hold" && <Button className="pos-dialog-hold" variant="outlined" startIcon={<Pause />} disabled={paymentBusy || !cart.length} onClick={holdSale}>{t("Hold Sale")}</Button>}
          {modal === "discount" && <Button className="pos-dialog-confirm" variant="contained" disabled={!discountInput.trim() || !Number.isFinite(Number(discountInput)) || Number(discountInput)<0 || (discountMode==="percent" && Number(discountInput)>100)} onClick={applyDiscount}>{t("Apply Discount")}</Button>}
          {modal === "clear" && <Button className="pos-dialog-danger" variant="outlined" color="error" startIcon={<DeleteOutlined />} disabled={paymentBusy} onClick={clearSale}>{t("Clear Bill")}</Button>}
        </DialogActions>}
        {modal === "customer" && touchTarget === "customer" && (
          <div className="pos-keyboard-overlay pos-customer-keyboard-overlay">
            <SinhalaTouchKeyboard value={customerInput} onChange={setCustomerInput} inputRef={customerRef} onClose={() => setTouchTarget(null)} />
          </div>
        )}
      </Dialog>
    </div>
  );
}
