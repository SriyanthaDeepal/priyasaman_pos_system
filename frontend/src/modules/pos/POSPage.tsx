import SinglishSuggestions from "../../components/common/SinglishSuggestions";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ChangeEvent } from "react";

import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";

import {
  Close,
  CreditCard,
  DeleteOutlined,
  LocalOfferOutlined,
  Pause,
  PersonAddAlt1,
  QrCodeScanner,
  RestartAlt,
  Search,
  ShoppingCartOutlined,
} from "@mui/icons-material";

import "./pos.css";
import { products as demoProducts } from "./productCatalog";
import { matchesSinglish } from "./singlishSearch";
import type { Product as DemoProduct } from "./productCatalog";
import SinhalaTouchKeyboard from "./SinhalaTouchKeyboard";
import PaymentCheckout from "./PaymentCheckout";
import AppSnackbar from "../../components/common/AppSnackbar";
import { newRequestKey, requestMessage, RetailRequestError, retailRequest, type CartRequest, type Catalog, type Quote } from "../../retailApi";

type Product = Omit<DemoProduct, "id" | "unit"> & { id: number | string; unit: string; apiPrice?: string; barcodes?: string[] };

type CartItem = {
  product: Product;
  quantity: number;
};

type ModalType =
  | "scan"
  | "hold"
  | "recall"
  | "discount"
  | "clear"
  | "customer"
  | null;

type HeldSale = {
  id: string;
  items: CartItem[];
  discount: number;
  couponDiscount: number;
  coupon: string;
  customer: string;
  customerId?: string;
};

type LiveCustomer = { id: string; name: string; code: string };
type LiveHold = {
  id: string; customerId?: string; discount: string; couponDiscount: string; coupon?: { code: string };
  heldBillItem_heldBillId_list: { productUnitId: string; quantity: string; price: string }[];
};

type DiscountMode = "amount" | "percent";

const PRODUCTS_PER_PAGE = 12;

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
  items.map((item) => ({
    product: item.product,
    quantity: item.quantity,
  }));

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
};


const translations: Record<string,string> = {
  "Item": "භාණ්ඩය",
  "Qty": "ප්‍රමාණය",
  "Price": "මිල",
  "Unit Price": "ඒකක මිල",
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
export default function POSPage({ language = "EN", active = true, billingRef, retail }: { language?: "EN" | "SI"; active?: boolean; billingRef?: {current:{hasBill:()=>boolean;hold:()=>Promise<boolean>;discard:()=>void}|null}; retail?: {token: string; cashSessionId?: string} }) {
  const si = language === "SI";
  const t = (value: string) => si ? translations[value] ?? value : value;
  const formatMoney = (value:number) => si ? money(value).replace("Rs.", "රු.") : money(value);
  const [activeCategory, setActiveCategory] =
    useState<CategoryFilter>("All Products");

  const [search, setSearch] = useState("");
  const [touchTarget, setTouchTarget] = useState<"search" | "customer" | null>(null);
  const [currentPage, setCurrentPage] = useState(0);

  const [cart, setCart] = useState<CartItem[]>([]);

  const [modal, setModal] = useState<ModalType>(null);
  const [notice, setNoticeState] = useState("");
  const [noticeSeverity, setNoticeSeverity] = useState<"success" | "warning">("success");
  const setNotice = (message: string, severity: "success" | "warning" = "success") => {
    setNoticeSeverity(severity);
    setNoticeState(message);
  };

  const [coupon, setCoupon] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);

  const [discountMode, setDiscountMode] =
    useState<DiscountMode>("amount");

  const [discountInput, setDiscountInput] = useState("");
  const [manualDiscount, setManualDiscount] = useState(0);

  const [customer, setCustomer] = useState("Walk-in Customer");
  const [customerId, setCustomerId] = useState<string>();
  const [customerMatches, setCustomerMatches] = useState<LiveCustomer[]>([]);
  const [customerInput, setCustomerInput] = useState("");

  const [barcodeInput, setBarcodeInput] = useState("");

  const [heldSales, setHeldSales] = useState<HeldSale[]>([]);
  const [liveHolds, setLiveHolds] = useState<LiveHold[]>([]);
  const [heldBillId, setHeldBillId] = useState<string>();

  const [invoiceNumber, setInvoiceNumber] =
    useState(9842);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [catalog, setCatalog] = useState<Catalog>();
  const [catalogError, setCatalogError] = useState('');
  const [stockVersion, refreshStock] = useState(0);
  const [liveQuote, setLiveQuote] = useState<{ quote: Quote; payload: CartRequest }>();
  const [posting, setPosting] = useState(false);
  const [postingError, setPostingError] = useState('');
  const postingRef = useRef(false);
  const requestRef = useRef<{ serialized: string; key: string } | null>(null);
  const token = retail?.token;
  useEffect(() => {
    if (!token || !active) return;
    let cancelled = false;
    void retailRequest<Catalog>('/pos/catalog', token).then(result => {
      if (!cancelled) { setCatalog(result); setCatalogError(''); }
    }).catch(error => {
      if (!cancelled) { setCatalog(undefined); setCatalogError(requestMessage(error)); }
    });
    return () => { cancelled = true; };
  }, [token, active, stockVersion]);
  const products = useMemo<Product[]>(() => !token ? demoProducts : (catalog?.items ?? []).map(item => ({
    id: item.id, name: item.name, sinhalaName: item.sinhalaName,
    category: (categories.find(category => category !== 'All Products' && category === item.category) ?? 'Others') as Product['category'],
    price: Number(item.price), apiPrice: item.price, stock: Number(item.stock), sku: item.sku,
    unit: ['KG', 'L'].includes(item.unit) ? item.unit.toLowerCase() : 'pcs',
    barcode: item.barcodes[0] ?? '', barcodes: item.barcodes, emoji: '📦', color: '#fff6e9',
  })), [token, catalog]);
  useEffect(() => {
    if (!token || modal !== 'customer') return;
    let current = true;
    const query = new URLSearchParams();
    if (customerInput.trim()) query.set('search', customerInput.trim());
    void retailRequest<LiveCustomer[]>(`/pos/customers?${query}`, token).then(rows => {
      if (current) setCustomerMatches(rows);
    }).catch(error => {
      if (current) { setCustomerMatches([]); setNoticeState(requestMessage(error)); setNoticeSeverity('warning'); }
    });
    return () => { current = false; };
  }, [token, modal, customerInput]);
  useEffect(() => {
    if (!token || modal !== 'recall') return;
    let current = true;
    void retailRequest<LiveHold[]>('/held-bills', token).then(rows => {
      if (current) setLiveHolds(rows);
    }).catch(error => {
      if (current) { setLiveHolds([]); setNoticeState(requestMessage(error)); setNoticeSeverity('warning'); }
    });
    return () => { current = false; };
  }, [token, modal]);
  const visibleHolds = token ? liveHolds.flatMap(bill => {
    const items = bill.heldBillItem_heldBillId_list.flatMap(line => {
      const product = products.find(row => row.id === line.productUnitId);
      return product ? [{ product: { ...product, price: Number(line.price), apiPrice: line.price }, quantity: Number(line.quantity) }] : [];
    });
    return items.length === bill.heldBillItem_heldBillId_list.length ? [{
      id: bill.id, items, discount: Number(bill.discount), couponDiscount: Number(bill.couponDiscount),
      coupon: bill.coupon?.code ?? '', customer: bill.customerId ? 'Saved customer' : 'Walk-in Customer', customerId: bill.customerId,
    }] : [];
  }) : heldSales;

  const searchRef = useRef<HTMLInputElement>(null);
  const customerRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesCategory =
        activeCategory === "All Products" ||
        product.category === activeCategory;

      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.sinhalaName?.toLowerCase().includes(query) ||
        product.barcode.includes(query) ||
        product.sku.toLowerCase().includes(query) ||
        (si && !!product.sinhalaName && matchesSinglish(query, product.sinhalaName));

      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, search, si, products]);

  const pageCount = Math.max(
    1,
    Math.ceil(filtered.length / PRODUCTS_PER_PAGE)
  );

  const visible = filtered.slice(
    currentPage * PRODUCTS_PER_PAGE,
    (currentPage + 1) * PRODUCTS_PER_PAGE
  );

  const changeCategory = (category: CategoryFilter) => {
    setActiveCategory(category);
    setCurrentPage(0);
  };

  const changeSearch = (value: string) => {
    setSearch(value);
    setCurrentPage(0);
  };

  const categoryCount = (category: CategoryFilter) =>
    category === "All Products"
      ? products.length
      : products.filter(
          (product) => product.category === category
        ).length;

  const stockWarning = (product: Product) => si
    ? `ප්‍රමාණවත් තොගයක් නැත. පවතින තොගය: ${formatQuantity(product.stock)} ${t(product.unit)}`
    : `Insufficient stock. Available: ${formatQuantity(product.stock)} ${product.unit}.`;

  const addProduct = (product: Product): boolean => {
    const existing = cart.find(item => item.product.id === product.id);
    const increment = product.unit === "pcs" ? 1 : 0.25;
    const nextQuantity = Math.round(((existing?.quantity ?? 0) + increment) * 1000) / 1000;
    if (nextQuantity > product.stock) {
      setNotice(stockWarning(product), "warning");
      return false;
    }
    setCart(previous => {
      const current = previous.find(item => item.product.id === product.id);
      const quantity = Math.round(((current?.quantity ?? 0) + increment) * 1000) / 1000;
      if (quantity > product.stock) return previous;
      return current
        ? previous.map(item => item.product.id === product.id ? {...item, quantity} : item)
        : [...previous, {product, quantity}];
    });
    return true;
  };

  const updateQuantity = (
    productId: Product['id'],
    value: number
  ) => {
    if (!Number.isFinite(value)) return;
    const item = cart.find(entry => entry.product.id === productId);
    if (item && value > item.product.stock) {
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

          return {
            ...item,
            quantity: Math.min(
              Math.max(0, quantity),
              item.product.stock
            ),
          };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const removeProduct = (productId: Product['id']) => {
    setCart((previous) =>
      previous.filter(
        (item) => item.product.id !== productId
      )
    );
  };

  const resetBill = () => {
    setCart([]);
    setManualDiscount(0);
    setCouponDiscount(0);
    setCoupon("");
    setCustomer("Walk-in Customer");
    setCustomerId(undefined);
    setHeldBillId(undefined);
  };

  const clearSale = () => {
    resetBill();
    setModal(null);
    setNotice("Current bill cleared.");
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

  const discount = Math.min(
    subtotal,
    manualDiscount + couponDiscount
  );

  const taxableAmount = Math.max(
    0,
    subtotal - discount
  );

  const tax = token ? 0 : roundMoney(taxableAmount * TAX_RATE);
  const grandTotal = roundMoney(taxableAmount + tax);


  const applyCoupon = () => {
    if (!coupon.trim()) {
      setNotice("Enter a coupon code first.", "warning");
      return;
    }

    if (token) {
      setNotice("The coupon will be validated when you request payment.");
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

  const holdSale = async () => {
    if (cart.length === 0) {
      setNotice("There are no items to hold.", "warning");
      setModal(null);
      return false;
    }

    if (token) {
      if (postingRef.current) return false;
      if (coupon.trim() && !heldBillId) {
        setNotice('Clear the coupon before holding this bill.', 'warning');
        return false;
      }
      postingRef.current = true;
      try {
        await retailRequest(heldBillId ? `/held-bills/${heldBillId}` : '/held-bills', token, {
          invoiceDiscount: manualDiscount.toFixed(4), customerId,
          items: cart.map(item => ({ productUnitId: String(item.product.id), quantity: item.quantity.toFixed(6),
            price: item.product.apiPrice ?? String(item.product.price) })),
        }, undefined, heldBillId ? 'PATCH' : 'POST');
        resetBill();
        setModal(null);
        setNotice('Sale placed on hold.');
        return true;
      } catch (error) {
        setNotice(requestMessage(error), 'warning');
        return false;
      } finally { postingRef.current = false; }
    }

    const id = `HOLD-${Date.now()}`;

    setHeldSales((previous) => [
      {
        id,
        items: cloneCart(cart),
        discount: manualDiscount,
        couponDiscount,
        coupon,
        customer,
      },
      ...previous,
    ]);

    resetBill();
    setModal(null);
    setNotice("Sale placed on hold.");
    return true;
  };

  const recallSale = (sale: HeldSale) => {
    if (cart.length > 0) {
      setNotice(
        "Clear or hold the current bill before recalling another sale.", "warning"
      );
      return;
    }

    setCart(cloneCart(sale.items));
    setManualDiscount(sale.discount);
    setCustomer(sale.customer);
    setCustomerId(sale.customerId);
    if (token) setHeldBillId(sale.id);
    setCouponDiscount(sale.couponDiscount);
    setCoupon(sale.coupon);

    setHeldSales((previous) =>
      previous.filter((item) => item.id !== sale.id)
    );

    setModal(null);
    setNotice("Held sale recalled.");
  };

  const scanBarcode = () => {
    const code = barcodeInput.trim();

    const product = products.find(
      (item) =>
        item.barcode === code || item.barcodes?.includes(code) ||
        item.sku.toLowerCase() === code.toLowerCase()
    );

    if (!product) {
      setNotice("Product not found.", "warning");
      return;
    }

    if (!addProduct(product)) return;
    setBarcodeInput("");
    setModal(null);
    setNotice(si ? `${product.sinhalaName || product.name} බිලට එක් කළා.` : `${product.name} added to bill.`);
  };

  const prepareCheckout = async () => {
    if (!cart.length || checkoutOpen || postingRef.current) return;
    setTouchTarget(null);
    if (!retail) { setCheckoutOpen(true); return; }
    if (!catalog || !retail.cashSessionId) {
      setNotice("Load the catalog and open a cash register before checkout.", "warning");
      return;
    }
    try {
      postingRef.current = true;
      setPosting(true);
      const payload: CartRequest = {
        warehouseId: catalog.warehouseId, couponCode: coupon.trim() || undefined, customerId,
        invoiceDiscount: manualDiscount ? manualDiscount.toFixed(4) : undefined,
        items: cart.map(item => ({
          productUnitId: String(item.product.id), expectedPrice: item.product.apiPrice ?? String(item.product.price),
          quantity: item.quantity.toFixed(6),
        })),
      };
      const quote = await retailRequest<Quote>('/pos/quote', retail.token, payload);
      if (quote.unavailable.length || quote.items.some(item => item.priceChanged)) {
        refreshStock(value => value + 1);
        throw new Error('Stock or prices changed. Review your cart before paying.');
      }
      setLiveQuote({ quote, payload });
      setPostingError('');
      setCheckoutOpen(true);
    } catch (error) { setNotice(requestMessage(error), "warning"); }
    finally { postingRef.current = false; setPosting(false); }
  };

  const completePayment = async (received: number, notes: string, _printReceipt: boolean, method: "cash" | "card" | "mobile", accountId?: string, reference?: string) => {
    if (cart.length === 0) return;
    if (retail) {
      if (!liveQuote || !retail.cashSessionId || postingRef.current) return;
      postingRef.current = true;
      setPosting(true);
      setPostingError('');
      try {
        const payload = { ...liveQuote.payload, cashSessionId: retail.cashSessionId, heldBillId, notes: notes.trim() || undefined,
          payments: Number(liveQuote.quote.totals.total) === 0 ? [] : [{
            method: method.toUpperCase(), amount: liveQuote.quote.totals.total,
            ...(method === 'cash' ? { tendered: received.toFixed(4) } : { accountId, reference: reference || undefined }),
          }] };
        const serialized = JSON.stringify(payload);
        if (requestRef.current && requestRef.current.serialized !== serialized) {
          throw new Error('Retry the previous payment with its original amount and notes before submitting a different payment.');
        }
        requestRef.current ??= { serialized, key: newRequestKey() };
        const sale = await retailRequest<{ document: { number: string } }>('/pos/checkout', retail.token, payload, requestRef.current.key);
        requestRef.current = null;
        setLiveQuote(undefined);
        resetBill();
        setCheckoutOpen(false);
        refreshStock(value => value + 1);
        setNotice(`Sale ${sale.document.number} posted.`);
      } catch (error) {
        if (error instanceof RetailRequestError && error.status >= 400 && error.status < 500) requestRef.current = null;
        setPostingError(requestMessage(error));
      }
      finally { postingRef.current = false; setPosting(false); }
      return;
    }
    // Frontend-only demo. No payment or sale is recorded in the backend.
    setInvoiceNumber((previous) => previous + 1);
    resetBill();
    setCheckoutOpen(false);
    setNotice(method === "mobile" ? "Mobile payment manually confirmed in this demo. No bank verification or backend sale was recorded." : method === "card" ? "Card terminal approval recorded in this demo. No backend sale or payment record was created." : "Demo cash checkout completed. No real payment, receipt, or backend sale was recorded.");
  };

  const focusSearch = useCallback(() => {
    searchRef.current?.focus();
  }, []);

  useEffect(() => {
    if(!billingRef)return;
    billingRef.current={hasBill:()=>cart.length>0,hold:async()=>{const saved = await holdSale(); if(saved){setCheckoutOpen(false);setTouchTarget(null);}return saved;},discard:()=>{resetBill();setModal(null);setCheckoutOpen(false);setTouchTarget(null);}};
    return ()=>{billingRef.current=null;};
  });
  useEffect(() => {
    if(!active)return;
    const handleKeyDown = (event: KeyboardEvent) => {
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
        F9: () => { void prepareCheckout(); },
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

  if (!active) return null;

  if (checkoutOpen) {
    return (
      <PaymentCheckout
        language={language}
        items={cart.map(({ product, quantity }) => ({
          id: product.id,
          name: si ? product.sinhalaName || product.name : product.name,
          emoji: product.emoji,
          quantity,
          price: product.price,
          unit: product.unit,
        }))}
        invoice={retail ? "Pending invoice" : `INV-${String(invoiceNumber).padStart(6, "0")}`}
        subtotal={liveQuote ? Number(liveQuote.quote.totals.subtotal) : subtotal}
        discount={liveQuote ? Number(liveQuote.quote.totals.discount) : discount}
        tax={liveQuote ? Number(liveQuote.quote.totals.tax) : tax}
        total={liveQuote ? Number(liveQuote.quote.totals.total) : grandTotal}
        paymentAccounts={retail ? catalog?.paymentAccounts ?? [] : undefined}
        busy={posting}
        postingError={postingError}
        customer={customer}
        onBack={() => { if (!postingRef.current) setCheckoutOpen(false); }}
        onComplete={completePayment}
      />
    );
  }

  return (
    <div className="pos-page">
      {catalogError && <div role="alert">{catalogError} <Button onClick={() => refreshStock(value => value + 1)}>Retry catalog</Button></div>}
      <div className="pos-topline">
        <div className="pos-title-wrap">
          <ShoppingCartOutlined className="pos-title-icon" />

          <div>
            <h1>
              {t("Billing")} 
            </h1>

            <p>
              {t("Scan barcode or select products to add to the bill")}
            </p>
          </div>
        </div>

        <div className="pos-main-actions">
          <button
            className="pos-action pos-action-blue"
            onClick={() => setModal("hold")}
          >
            <Pause />
            {t("Hold (F4)")}
          </button>

          <button
            className="pos-action pos-action-green"
            onClick={() => setModal("recall")}
          >
            <RestartAlt />
            {t("Recall (F5)")}
          </button>

          <button
            className="pos-action"
            onClick={() => setModal("discount")}
          >
            <LocalOfferOutlined />
            {t("Discount (F6)")}
          </button>

          <button
            className="pos-action pos-action-red"
            onClick={() => setModal("clear")}
          >
            <DeleteOutlined />
            {t("Clear (F7)")}
          </button>

          <button
            className="pos-action pos-action-customer"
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
            {t("Customer (F8)")}
          </button>
        </div>
      </div>

      <AppSnackbar
        open={Boolean(notice)}
        message={t(notice)}
        severity={noticeSeverity}
        autoHideDuration={2000}
        onClose={() => setNotice("")}
      />

      <div className="pos-workspace">
        {/* PRODUCT PANEL */}
        <section className="pos-products-panel">
          <div className="pos-products-body">
            <aside className="pos-category-sidebar">
              <h3>{t("Categories")}</h3>

              <div className="pos-category-list">
                {categories.map((category) => (
                  <button
                    key={category}
                    className={
                      activeCategory === category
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

                    <span>
                      {t(category)} ({categoryCount(category)})
                    </span>
                  </button>
                ))}
              </div>
            </aside>

            <div className="pos-product-content">
              <div className="pos-search-row">
                <label className="pos-search-field">
                  <Search />

                  <input
                    ref={searchRef}
                    value={search}
                    onChange={(event) =>
                      changeSearch(event.target.value)
                    }
                    placeholder={t("Search products by name, barcode or SKU...")}
                  />
                </label>

                <button type="button" className="pos-scan-button" onClick={() => { setTouchTarget(current => current === "search" ? null : "search"); }} aria-label={t("Toggle Sinhala touch keyboard")}>⌨ සිංහල</button>

                <button
                  className="pos-scan-button"
                  onClick={() => setModal("scan")}
                >
                  <QrCodeScanner />
                  {t("Scan (F2)")}
                </button>
              </div>

              <div className="pos-product-grid">
                {visible.length === 0 ? (
                  <div className="pos-empty-products">
                    {t("No products found.")}
                  </div>
                ) : (
                  visible.map((product) => (
                    <button
                      key={product.id}
                      className="pos-product-card"
                      disabled={product.stock <= 0}
                      onClick={() => {
                        addProduct(product);
                        changeSearch("");
                      }}
                    >
                      <div
                        className="pos-product-image"
                        style={{
                          background: product.color,
                        }}
                      >
                        {product.emoji}
                      </div>

                      <div className="pos-product-name">
                        {product.name}
                        {product.sinhalaName && <small style={{ display: "block", color: "#246a36", marginTop: 3 }}>{product.sinhalaName}</small>}
                      </div>

                      <div className="pos-product-price">
                        {formatMoney(product.price)}
                        {product.unit !== "pcs" && (
                          <small>/{t(product.unit)}</small>
                        )}
                      </div>

                      <div
                        className={`pos-stock ${
                          product.stock <= 20 ? "low" : ""
                        }`}
                      >
                        {si ? `තව ${formatQuantity(product.stock)} ${product.unit === "pcs" ? "ක්" : t(product.unit)} තියෙනවා` : `Stock: ${formatQuantity(product.stock)} ${product.unit}`}
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="pos-pagination">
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
              </div>
            </div>
          </div>
        </section>

        {/* CURRENT BILL */}
        <section className="pos-bill-panel">
          <div className="pos-bill-heading">
            <div>
              <ShoppingCartOutlined />
              <h2>
                {t("Current Bill")} <span>({cart.length} {t("Items")})</span>
              </h2>
            </div>

            <span className="pos-invoice">
              {retail ? 'Unposted bill' : `${t("Bill No:")} INV-${String(invoiceNumber).padStart(6, "0")}`}
            </span>
          </div>

          <div className="pos-cart-table-wrap">
            <table className="pos-cart-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t("Item")}</th>
                  <th>{t("Unit Price")}</th>
                  <th>{t("Qty")}</th>
                  <th>{t("Total")}</th>
                  <th aria-label={t("Actions")} />
                </tr>
              </thead>

              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="pos-empty-cart"
                    >
                      {t("No items added yet.")}
                    </td>
                  </tr>
                ) : (
                  cart.map((item, index) => {
                    const { product, quantity } = item;
                    const lineTotal =
                      product.price * quantity;

                    return (
                      <tr key={product.id}>
                        <td>{index + 1}</td>

                        <td>
                          <div className="pos-cart-product">
                            <span>{product.emoji}</span>

                            <div>
                              <strong>{si ? product.sinhalaName || product.name : product.name}</strong>
                              <small>{si ? `${t(product.unit)} එකකට` : `Per ${product.unit}`}</small>
                            </div>
                          </div>
                        </td>

                        <td><span className="pos-accounting-amount"><span>{si ? "රු." : "Rs."}</span><span>{product.price.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></span></td>

                        <td>
                          <div className="pos-quantity-cell">
                            {product.unit === "pcs" ? (
                              <div className="pos-qty">
                                <button
                                  aria-label={`Decrease ${product.name}`}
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
                                  key={`${product.id}-${quantity}`}
                                  aria-label={si ? `${product.sinhalaName || product.name} ප්‍රමාණය` : `${product.name} quantity`}
                                  type="text"
                                  inputMode="numeric"
                                  defaultValue={quantity}
                                  onFocus={event => event.currentTarget.select()}
                                  onBlur={event => {
                                    const raw = event.currentTarget.value.trim();
                                    const value = Number(raw);
                                    event.currentTarget.value = String(quantity);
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
                                      event.currentTarget.value = String(quantity);
                                      event.currentTarget.blur();
                                    }
                                  }}
                                  style={{width:"3.2ch",minWidth:0,flex:"1 1 0",padding:0,border:0,background:"transparent",textAlign:"center",font:"inherit",fontWeight:700,color:"inherit"}}
                                />

                                <button
                                  aria-label={`Increase ${product.name}`}
                                  disabled={
                                    quantity >= product.stock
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
                                  aria-label={`${product.name} quantity in ${product.unit}`}
                                  type="number"
                                  min="0.001"
                                  max={product.stock}
                                  step="0.001"
                                  value={quantity}
                                  onChange={(
                                    event: ChangeEvent<HTMLInputElement>
                                  ) => {
                                    const value = Number(
                                      event.target.value
                                    );

                                    if (Number.isFinite(value)) {
                                      updateQuantity(
                                        product.id,
                                        value
                                      );
                                    }
                                  }}
                                />

                                <span>{t(product.unit)}</span>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="pos-line-total">
                          <span className="pos-accounting-amount"><span>{si ? "රු." : "Rs."}</span><span>{lineTotal.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></span>
                        </td>

                        <td>
                          <button
                            className="pos-remove"
                            aria-label={`Remove ${product.name}`}
                            onClick={() =>
                              removeProduct(product.id)
                            }
                          >
                            <DeleteOutlined fontSize="small" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="pos-coupon">
            <label>
              <LocalOfferOutlined />

              <input
                value={coupon}
                onChange={(event) =>
                  setCoupon(event.target.value)
                }
                placeholder={t("Enter coupon code...")}
              />
            </label>

            <button onClick={applyCoupon}>{t("Apply")}</button>
          </div>

          <div className="pos-totals">
            <div>
              <span>{t("Subtotal")}</span>
              <strong>{formatMoney(subtotal)}</strong>
            </div>

            <div>
              <span>{t("Discount")}</span>
              <strong>− {formatMoney(discount)}</strong>
            </div>

            <div>
              <span>{si ? "බදු" : "Tax"} {retail ? "(calculated at checkout)" : `(VAT ${TAX_RATE * 100}%)`}</span>
              <strong>{formatMoney(tax)}</strong>
            </div>
          </div>

          <div className="pos-grand-total">
            <strong>{t("Total Amount")}</strong>
            <strong>{formatMoney(grandTotal)}</strong>
          </div>

          <button
            className="pos-pay-button"
            disabled={cart.length === 0 || posting}
            onClick={() => void prepareCheckout()}
          >
            <CreditCard />
            {t("Proceed to Payment (F9)")}
          </button>
        </section>
        {touchTarget === "search" && (
          <div className="pos-keyboard-overlay">
            <SinhalaTouchKeyboard
              value={search}
              onChange={changeSearch}
              inputRef={searchRef}
              onClose={() => setTouchTarget(null)}
            />
          </div>
        )}
      </div>

      {/* DIALOGS */}
      <Dialog
        open={modal !== null}
        onClose={() => setModal(null)}
        fullWidth
        maxWidth="xs"
        slotProps={{
          paper: {
            sx: { borderRadius: 3 },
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
          {modal ? t(modalTitle[modal]) : ""}

          <IconButton onClick={() => setModal(null)}>
            <Close />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          {modal === "scan" && (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Typography variant="body2">
                {t("Enter or scan a product barcode.")}
              </Typography>

              <TextField
                autoFocus
                fullWidth
                label={t("Barcode or SKU")}
                value={barcodeInput}
                onChange={(event) =>
                  setBarcodeInput(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    scanBarcode();
                  }
                }}
              />

              <Button
                variant="contained"
                onClick={scanBarcode}
              >
                {t("Add Product")}
              </Button>
            </Box>
          )}

          {modal === "hold" && (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Typography>
                {t("Save the current bill and start a new sale?")}
              </Typography>

              <Button
                variant="contained"
                onClick={holdSale}
              >
                {t("Hold Sale")}
              </Button>
            </Box>
          )}

          {modal === "recall" && (
            <Box sx={{ display: "grid", gap: 1 }}>
              {visibleHolds.length === 0 ? (
                <Alert severity="info">
                  {t("No held sales available.")}
                </Alert>
              ) : (
                visibleHolds.map((sale) => (
                  <Button
                    key={sale.id}
                    variant="outlined"
                    onClick={() => recallSale(sale)}
                  >
                    {sale.id} — {sale.items.length} {t("items")}
                  </Button>
                ))
              )}
            </Box>
          )}

          {modal === "discount" && (
            <Box sx={{ display: "grid", gap: 2 }}>
              <TextField
                select
                fullWidth
                label={t("Discount Type")}
                value={discountMode}
                onChange={(event) =>
                  setDiscountMode(
                    event.target.value as DiscountMode
                  )
                }
              >
                <MenuItem value="amount">
                  {t("Fixed Amount (Rs.)")}
                </MenuItem>

                <MenuItem value="percent">
                  {t("Percentage (%)")}
                </MenuItem>
              </TextField>

              <TextField
                fullWidth
                type="number"
                label={t("Discount Value")}
                value={discountInput}
                onChange={(event) =>
                  setDiscountInput(event.target.value)
                }
              />

              <Button
                variant="contained"
                onClick={applyDiscount}
              >
                {t("Apply Discount")}
              </Button>
            </Box>
          )}

          {modal === "clear" && (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Alert severity="warning">
                {t("This will remove all products from the current bill.")}
              </Alert>

              <Button
                variant="contained"
                color="error"
                onClick={clearSale}
              >
                {t("Clear Bill")}
              </Button>
            </Box>
          )}

          {modal === "customer" && (
            <Box sx={{ display: "grid", gap: 2 }}>
              <TextField
                fullWidth
                label={t("Customer Name")}
                inputRef={customerRef}
                value={customerInput}
                onChange={(event) =>
                  setCustomerInput(event.target.value)
                }
              />

              <SinglishSuggestions enabled={si} value={customerInput} onChange={setCustomerInput}/>
              <Button variant="outlined" onClick={() => setTouchTarget(current => current === "customer" ? null : "customer")}>{t("⌨ Sinhala Touch Keyboard")}</Button>
              {touchTarget === "customer" && (
                <SinhalaTouchKeyboard
                  value={customerInput}
                  onChange={setCustomerInput}
                  inputRef={customerRef}
                  onClose={() => setTouchTarget(null)}
                />
              )}

              {token && customerMatches.map(match => <Button key={match.id} onClick={() => {
                setCustomer(match.name);
                setCustomerId(match.id);
                setModal(null);
              }}>{match.name} · {match.code}</Button>)}
              <Button
                variant="contained"
                onClick={() => {
                  setCustomer(
                    (!token && customerInput.trim()) ||
                      "Walk-in Customer"
                  );
                  setCustomerId(undefined);
                  setModal(null);
                }}
              >
                {t(token ? "Walk-in Customer" : "Save Customer")}
              </Button>
            </Box>
          )}


        </DialogContent>

        <DialogActions>
          <Button onClick={() => setModal(null)}>
            {t("Cancel")}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
