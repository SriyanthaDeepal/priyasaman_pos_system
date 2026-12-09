
import { useLayoutEffect, useRef, useState } from "react";

import {
  Box,
  Collapse,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  IconButton,
} from "@mui/material";

import DashboardIcon from "@mui/icons-material/Dashboard";
import PointOfSaleIcon from "@mui/icons-material/PointOfSale";
import BarChartIcon from "@mui/icons-material/BarChart";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import PeopleIcon from "@mui/icons-material/People";
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import AssessmentIcon from "@mui/icons-material/Assessment";
import SettingsIcon from "@mui/icons-material/Settings";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import CloseIcon from "@mui/icons-material/Close";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import CheckroomIcon from "@mui/icons-material/Checkroom";
import CakeIcon from "@mui/icons-material/Cake";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import MedicationIcon from "@mui/icons-material/Medication";
import DevicesIcon from "@mui/icons-material/Devices";
import StorefrontIcon from "@mui/icons-material/Storefront";
import type { POSBranding, BrandIcon } from "../../modules/settings/posBranding";

export const brandingIconComponents: Record<BrandIcon, typeof ShoppingCartIcon> = {
  cart: ShoppingCartIcon, shirt: CheckroomIcon, bakery: CakeIcon,
  restaurant: RestaurantIcon, pharmacy: MedicationIcon,
  electronics: DevicesIcon, store: StorefrontIcon,
};

import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import HistoryIcon from "@mui/icons-material/History";

import "./Sidebar.css";

/* ======================================================
   PAGE TYPES
   ====================================================== */

export type SidebarPage =
  | "dashboard"
  | "pos"
  | "sales"
  | "inventory"
  | "stock-overview"
  | "stock-adjustments"
  | "stock-transfer"
  | "stock-history"
  | "products"
  | "purchases"
  | "suppliers"
  | "customers"
  | "cash-expenses"
  | "reports"
  | "settings";

interface SidebarProps {
  language: "EN" | "SI";
  branding: POSBranding;
  businessLogo?: string;
  activePage: SidebarPage;
  onNavigate: (page: SidebarPage) => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

/* ======================================================
   MAIN NAVIGATION
   ====================================================== */

const navigationItems = [
  { id: "dashboard", label: "Dashboard", icon: DashboardIcon },
  { id: "pos", label: "Billing", icon: PointOfSaleIcon },
  { id: "sales", label: "Sales", icon: BarChartIcon },
  { id: "inventory", label: "Inventory", icon: Inventory2Icon },
  { id: "products", label: "Products", icon: LocalOfferOutlinedIcon },
  { id: "purchases", label: "Purchases", icon: LocalShippingOutlinedIcon },
  { id: "suppliers", label: "Suppliers", icon: GroupsOutlinedIcon },
  { id: "customers", label: "Customers", icon: PeopleIcon },
  { id: "cash-expenses", label: "Cash & Expenses", icon: AccountBalanceWalletIcon },
  { id: "reports", label: "Reports", icon: AssessmentIcon },
] as const;

/* ======================================================
   INVENTORY SUBMENU
   ====================================================== */

const inventorySubItems = [
  {
    id: "stock-overview",
    label: "Stock Overview",
    icon: FactCheckOutlinedIcon,
  },
  {
    id: "stock-adjustments",
    label: "Stock Adjustments",
    icon: TuneOutlinedIcon,
  },
  {
    id: "stock-transfer",
    label: "Stock Transfer",
    icon: SwapHorizIcon,
  },
  {
    id: "stock-history",
    label: "Stock History",
    icon: HistoryIcon,
  },
] as const;

const inventoryPages: readonly SidebarPage[] = [
  "inventory",
  "stock-overview",
  "stock-adjustments",
  "stock-transfer",
  "stock-history",
];

/* ======================================================
   SIDEBAR COMPONENT
   ====================================================== */

function Sidebar({
  language,
  branding,
  businessLogo,
  activePage,
  onNavigate,
  mobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const t = (value: string) => language === "SI" ? (translations[value] ?? value) : value;
  const [failedLogo, setFailedLogo] = useState<string>();
  const visibleLogo = businessLogo && businessLogo !== failedLogo ? businessLogo : undefined;
  const brandNameRef = useRef<HTMLParagraphElement>(null);
  const shortBrandName = branding.displayName.trim().split(/\s+/).length <= 2;

  useLayoutEffect(() => {
    const name = brandNameRef.current;
    if (!name || !shortBrandName) return;

    const fitName = () => {
      const available = name.clientWidth;
      if (!available) return;
      name.style.removeProperty("font-size");
      name.style.removeProperty("white-space");
      const preferredSize = parseFloat(getComputedStyle(name).fontSize);
      const text = document.createRange();
      text.selectNodeContents(name);
      let size = preferredSize;
      while (size > 8 && text.getBoundingClientRect().width > available) {
        size -= 0.5;
        name.style.fontSize = `${size}px`;
      }
      if (text.getBoundingClientRect().width > available) {
        name.style.removeProperty("font-size");
        name.style.whiteSpace = "normal";
      }
    };

    fitName();
    const observer = new ResizeObserver(fitName);
    observer.observe(name.parentElement!);
    document.fonts.addEventListener("loadingdone", fitName);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fitName);
      name.style.removeProperty("font-size");
      name.style.removeProperty("white-space");
    };
  }, [branding.displayName, shortBrandName, visibleLogo]);
  /*
   * Only Inventory expansion is stored locally.
   * The selected page comes from MainLayout.
   */
  const [inventoryExpanded, setInventoryExpanded] =
    useState(() => inventoryPages.includes(activePage));

  const inventoryIsActive =
    inventoryPages.includes(activePage);

  /* ==========================================
     NAVIGATION HANDLER
     ========================================== */

  const navigate = (page: SidebarPage) => {
    if (inventoryPages.includes(page)) {
      // Keep Inventory expanded when selecting
      // Stock Overview, Adjustments, Transfer, or History.
      setInventoryExpanded(true);
    } else {
      // Automatically collapse Inventory when
      // navigating to another main menu.
      setInventoryExpanded(false);
    }

    // Update the active navigation button.
    onNavigate(page);

    // Close the mobile sidebar after navigation.
    onMobileClose?.();
  };

  /* ==========================================
     INVENTORY CLICK HANDLER
     ========================================== */

  const handleInventoryClick = () => {
    if (!inventoryIsActive) {
      /*
       * Coming from Dashboard, Sales, Purchases,
       * or any other main menu:
       *
       * First click selects Inventory AND opens
       * its submenu.
       */
      setInventoryExpanded(true);
      onNavigate("inventory");
    } else {
      /*
       * Inventory is already selected:
       * Toggle only the submenu.
       */
      setInventoryExpanded((previous) => !previous);
    }
  };

  const BrandIconComponent = brandingIconComponents[branding.icon] ?? ShoppingCartIcon;

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <Box
          className="ps-sidebar-backdrop"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <Box
        component="aside"
        className={`ps-sidebar ${
          mobileOpen ? "ps-sidebar-open" : ""
        }`}
        aria-label="Main navigation"
      >
        {/* =====================================
            BRAND
           ===================================== */}

        <Box className={`ps-sidebar-brand${visibleLogo ? " ps-sidebar-brand-custom" : ""}`}>
          <Box className="ps-sidebar-brand-top">
            {visibleLogo ? (
              <img className="ps-sidebar-business-logo" src={visibleLogo}
                alt={branding.displayName} onError={() => setFailedLogo(visibleLogo)} />
            ) : <>
            <BrandIconComponent
              className="ps-sidebar-brand-icon"
            />

            <Box className="ps-sidebar-brand-text">
              <Typography component="p" ref={brandNameRef}
                className={`ps-sidebar-brand-name${shortBrandName ? " ps-sidebar-brand-name-short" : ""}`} title={branding.displayName}
                lang={/[\u0d80-\u0dff]/.test(branding.displayName) ? "si" : "en"}>
                {branding.displayName}
              </Typography>

              <Typography className="ps-sidebar-brand-subtitle">
                {t("Point of Sale System")}
              </Typography>
            </Box>
            </>}
          </Box>

          {!visibleLogo && <Box className="ps-sidebar-brand-curve" />}

          <IconButton
            className="ps-sidebar-close"
            onClick={onMobileClose}
            aria-label="Close navigation"
          >
            <CloseIcon />
          </IconButton>
        </Box>

        {/* =====================================
            NAVIGATION
           ===================================== */}

        <Box className="ps-sidebar-scroll">
          <List className="ps-sidebar-nav" disablePadding>
            {navigationItems.map((item) => {
              const IconComponent = item.icon;

              const isInventory =
                item.id === "inventory";

              /*
               * Inventory is active for its main page
               * and all four submenu pages.
               */
              const selected = isInventory
                ? inventoryIsActive
                : activePage === item.id;

              return (
                <Box key={item.id}>
                  <Box
                    className={`ps-sidebar-nav-row ${
                      selected
                        ? "ps-sidebar-nav-row-active"
                        : ""
                    }`}
                  >
                    <ListItemButton
                      className={`ps-sidebar-item ${
                        selected
                          ? "ps-sidebar-item-active"
                          : ""
                      }`}
                      selected={selected}
                      aria-expanded={
                        isInventory
                          ? inventoryExpanded
                          : undefined
                      }
                      aria-controls={
                        isInventory
                          ? "ps-inventory-submenu"
                          : undefined
                      }
                      onClick={() => {
                        if (isInventory) {
                          handleInventoryClick();
                        } else {
                          navigate(item.id);
                        }
                      }}
                    >
                      <ListItemIcon
                        className="ps-sidebar-item-icon"
                      >
                        <IconComponent />
                      </ListItemIcon>

                      <ListItemText
                        primary={t(item.label)}
                        slotProps={{
                          primary: {
                            className: "ps-sidebar-item-label",
                          },
                        }}
                      />

                      {/* Arrow inside same Inventory button */}
                      {isInventory && (
                        <Box
                          component="span"
                          className="ps-sidebar-expand-icon"
                        >
                          {inventoryExpanded ? (
                            <ExpandLessIcon />
                          ) : (
                            <ExpandMoreIcon />
                          )}
                        </Box>
                      )}
                    </ListItemButton>
                  </Box>

                  {/* =====================================
                      INVENTORY SUBMENU
                     ===================================== */}

                  {isInventory && (
                    <Collapse
                      in={inventoryExpanded}
                      timeout="auto"
                      unmountOnExit
                    >
                      <Box
                        id="ps-inventory-submenu"
                        className="ps-sidebar-submenu"
                      >
                        {inventorySubItems.map((subItem) => {
                          const SubIcon = subItem.icon;

                          const subSelected =
                            activePage === subItem.id;

                          return (
                            <ListItemButton
                              key={subItem.id}
                              className={`ps-sidebar-subitem ${
                                subSelected
                                  ? "ps-sidebar-subitem-active"
                                  : ""
                              }`}
                              selected={subSelected}
                              onClick={() => navigate(subItem.id)}
                            >
                              <SubIcon
                                className="ps-sidebar-subitem-icon"
                              />

                              <ListItemText
                                primary={t(subItem.label)}
                                slotProps={{
                                  primary: {
                                    className:
                                      "ps-sidebar-subitem-label",
                                  },
                                }}
                              />
                            </ListItemButton>
                          );
                        })}
                      </Box>
                    </Collapse>
                  )}
                </Box>
              );
            })}
          </List>
        </Box>

        {/* =====================================
            SETTINGS — BOTTOM
           ===================================== */}

        <Box className="ps-sidebar-settings">
          <Box className="ps-sidebar-divider" />

          <ListItemButton
            className={`ps-sidebar-item ${
              activePage === "settings"
                ? "ps-sidebar-item-active"
                : ""
            }`}
            selected={activePage === "settings"}
            onClick={() => navigate("settings")}
          >
            <ListItemIcon
              className="ps-sidebar-item-icon"
            >
              <SettingsIcon />
            </ListItemIcon>

            <ListItemText
              primary={t("Settings")}
              slotProps={{
                primary: {
                  className: "ps-sidebar-item-label",
                },
              }}
            />
          </ListItemButton>
        </Box>
      </Box>
    </>
  );
}

const translations: Record<string, string> = {
  "Dashboard": "මුල් පිටුව",
  "Billing": "බිල්පත්",
  "Sales": "විකුණුම්",
  "Inventory": "තොග කළමනාකරණය",
  "Products": "නිෂ්පාදන",
  "Purchases": "මිලදී ගැනීම්",
  "Suppliers": "සැපයුම්කරුවන්",
  "Customers": "පාරිභෝගිකයින්",
  "Cash & Expenses": "මුදල් හා වියදම්",
  "Reports": "වාර්තා",
  "Settings": "සැකසුම්",
  "Stock Overview": "තොග සාරාංශය",
  "Stock Adjustments": "තොග යාවත්කාලීන කිරීම",
  "Stock Transfer": "තොග මාරු කිරීම",
  "Stock History": "තොග ඉතිහාසය",
  "Point of Sale System": "විකුණුම් පද්ධතිය"
};

// Keep header navigation context in sync with the sidebar's localized labels.
export function sidebarPageLabel(page: SidebarPage, language: SidebarProps["language"]): string {
  const label = page === "settings" ? "Settings" : [...navigationItems, ...inventorySubItems].find(item => item.id === page)?.label ?? "Dashboard";
  return language === "SI" ? translations[label] ?? label : label;
}

export default Sidebar;
