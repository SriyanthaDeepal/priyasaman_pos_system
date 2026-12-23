import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Box, Menu, MenuItem, Tooltip, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import SettingsIcon from "@mui/icons-material/Settings";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import { brandingIconComponents, inventoryPages, navigationItems, sidebarPageLabel } from "./Sidebar";
import type { SidebarPage } from "./Sidebar";
import type { POSBranding } from "../../modules/settings/posBranding";

interface TopNavigationProps {
  language: "EN" | "SI";
  activePage: SidebarPage;
  onNavigate: (page: SidebarPage) => void;
}

interface HeaderBrandProps {
  language: "EN" | "SI";
  branding: POSBranding;
  businessLogo?: string;
}

/** The same business branding now lives in the compact utility header. */
export function HeaderBrand({ language, branding, businessLogo }: HeaderBrandProps) {
  const [failedLogo, setFailedLogo] = useState<string>();
  const logo = businessLogo && businessLogo !== failedLogo ? businessLogo : undefined;
  const BrandIcon = brandingIconComponents[branding.icon] ?? ShoppingCartIcon;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: .8, flex: "0 1 auto", minWidth: 0, maxWidth: 260,
      "@container pos-global-header (max-width: 1150px)": { maxWidth: 190 },
      "@media (max-width: 520px)": { maxWidth: "min(54vw, 220px)" } }}>
      {logo ? <Box component="img" src={logo} alt="" onError={() => setFailedLogo(logo)}
        sx={{ width: 36, height: 36, objectFit: "contain", flexShrink: 0 }} />
        : <BrandIcon sx={{ color: "color-mix(in srgb,var(--pos-accent,#ff9200) 85%, #8a4f00)", fontSize: 30, flexShrink: 0 }} />}
      <Box sx={{ minWidth: 0 }}>
        <Typography component="div" title={branding.displayName}
          lang={/[\u0d80-\u0dff]/.test(branding.displayName) ? "si" : "en"}
          sx={{ color: "#004535", fontFamily: "var(--pos-ui-font, Arial, sans-serif)", fontSize: 16, fontWeight: 700,
            lineHeight: 1.25, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis",
            "@media (max-width:520px)": { fontSize: 14 } }}>{branding.displayName}</Typography>
        <Typography component="div" sx={{ fontSize: 10, lineHeight: 1.2, color: "#527065",
          "@media (max-width:520px)": { display: "none" } }}>
          {language === "SI" ? "විකුණුම් පද්ධතිය" : "Point of Sale System"}
        </Typography>
      </Box>
    </Box>
  );
}

const itemSx = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: .75,
  minWidth: "max-content", flex: "0 0 auto", height: 46, px: 1.1,
  borderRadius: 0, border: 0, whiteSpace: "nowrap", boxSizing: "border-box",
  fontFamily: "var(--pos-ui-font, Arial, sans-serif)", fontSize: 14, fontWeight: 600,
  lineHeight: 1.35, color: "inherit", background: "transparent",
  "& .MuiSvgIcon-root": { fontSize: 20, flexShrink: 0 },
} as const;

const tabSx = {
  ...itemSx, cursor: "pointer", flex: "1 0 auto",
  "&:hover": { background: "rgba(255,255,255,.11)" },
  "&:focus-visible": { outline: "2px solid #fff", outlineOffset: -3 },
  "&[data-active=true]": {
    background: "linear-gradient(180deg,color-mix(in srgb,var(--pos-accent,#ff9200) 80%,white),var(--pos-accent,#ff9200) 70%,color-mix(in srgb,var(--pos-accent,#ff9200) 86%,black))",
    color: "#172132", fontWeight: 700,
  },
} as const satisfies SxProps<Theme>;

/** Horizontal module navigation; all items use MainLayout's guarded handler.
 * A measurement row follows the actual localized font metrics, including font loading,
 * so less-used tabs move into More rather than shrinking their labels or wrapping.
 */
export default function TopNavigation({ language, activePage, onNavigate }: TopNavigationProps) {
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(1);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const selected = (id: SidebarPage) => id === "inventory" ? inventoryPages.includes(activePage) : activePage === id;
  const label = (id: SidebarPage) => sidebarPageLabel(id, language);
  const moreLabel = language === "SI" ? "තවත්" : "More";
  const settingsLabel = label("settings");

  useLayoutEffect(() => {
    const nav = navRef.current;
    const measure = measureRef.current;
    if (!nav || !measure) return;
    const fit = () => {
      const nodes = Array.from(measure.children) as HTMLElement[];
      const widths = nodes.slice(0, navigationItems.length).map(node => node.getBoundingClientRect().width);
      const moreWidth = nodes[navigationItems.length]?.getBoundingClientRect().width ?? 90;
      // Reserve the full-width Settings tab and a small rounding allowance.
      const available = nav.clientWidth - 45 - 4;
      const total = widths.reduce((sum, width) => sum + width, 0);
      if (total <= available) { setVisibleCount(navigationItems.length); return; }
      let count = 0;
      let used = moreWidth;
      for (const width of widths) {
        if (used + width > available) break;
        used += width;
        count++;
      }
      // Billing is always the primary direct tab, even on narrow phones.
      setVisibleCount(Math.max(1, count));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(nav);
    observer.observe(measure);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [language]);

  const visible = visibleCount === 1 ? navigationItems.filter(item => item.id === "pos") : navigationItems.slice(0, visibleCount);
  const overflow = navigationItems.filter(item => !visible.some(shown => shown.id === item.id));
  const overflowActive = overflow.some(item => selected(item.id));
  useEffect(() => { if (!overflow.length) setMenuAnchor(null); }, [overflow.length]);

  const navigate = (page: SidebarPage) => {
    setMenuAnchor(null);
    onNavigate(page === "inventory" ? "stock-overview" : page);
  };

  return (
    <Box component="nav" ref={navRef} aria-label={language === "SI" ? "ප්‍රධාන මෙනුව" : "Main navigation"}
      sx={{ position: "relative", display: "flex", alignItems: "stretch", gap: 0, flexShrink: 0,
        height: 46, px: 0, width: "100%", minWidth: 0, color: "#fff", boxSizing: "border-box",
        background: "linear-gradient(100deg,#003326,#004432 55%,#004b36)",
        ".pos-themed-root:not(.pos-theme-original) &": {
          background: "linear-gradient(100deg,color-mix(in srgb,var(--pos-primary) 52%,black),color-mix(in srgb,var(--pos-primary) 84%,black))",
        },
      }}>
      {/* Non-interactive measurement elements are excluded from focus and accessibility. */}
      <Box ref={measureRef} aria-hidden="true" sx={{ position: "absolute", top: 0, left: 0,
        display: "flex", width: "max-content", visibility: "hidden", pointerEvents: "none", overflow: "hidden" }}>
        {navigationItems.map(item => <Box key={item.id} component="span" sx={{ ...itemSx, fontWeight: 700 }}><item.icon />{label(item.id)}</Box>)}
        <Box component="span" sx={{ ...itemSx, fontWeight: 700 }}><MoreHorizIcon />{moreLabel}</Box>
      </Box>
      {visible.map(item => (
        <Box key={item.id} component="button" type="button" data-active={selected(item.id)}
          aria-current={selected(item.id) ? "page" : undefined} onClick={() => navigate(item.id)} sx={tabSx}>
          <item.icon />{label(item.id)}
        </Box>
      ))}
      {overflow.length > 0 && (
        <Box component="button" type="button" data-active={overflowActive} aria-haspopup="menu"
          aria-expanded={Boolean(menuAnchor)} aria-controls={menuAnchor ? "pos-overflow-menu" : undefined}
          aria-label={overflowActive ? moreLabel + ": " + label(activePage) : moreLabel}
          onClick={event => setMenuAnchor(event.currentTarget)} sx={{ ...tabSx, flex: "0 0 auto" }}>
          <MoreHorizIcon />{moreLabel}
        </Box>
      )}
      <Menu id="pos-overflow-menu" anchorEl={menuAnchor} open={Boolean(menuAnchor) && overflow.length > 0}
        onClose={() => setMenuAnchor(null)} slotProps={{ list: { "aria-label": moreLabel } }}>
        {overflow.map(item => <MenuItem key={item.id} selected={selected(item.id)}
          aria-current={selected(item.id) ? "page" : undefined} onClick={() => navigate(item.id)}
          sx={{ gap: 1, minHeight: 40, fontWeight: 600, fontFamily: "var(--pos-ui-font, Arial, sans-serif)",
            "& .MuiSvgIcon-root": { fontSize: 20 } }}><item.icon />{label(item.id)}</MenuItem>)}
      </Menu>
      <Box sx={{ flexShrink: 0, borderLeft: "1px solid rgba(255,255,255,.24)", display: "flex", alignItems: "stretch" }}>
        <Tooltip title={settingsLabel} arrow>
          <Box component="button" type="button" aria-label={settingsLabel}
            aria-current={selected("settings") ? "page" : undefined} data-active={selected("settings")}
            onClick={() => navigate("settings")} sx={{ ...tabSx, width: 44, minWidth: 44, px: 0, flex: "0 0 auto" }}>
            <SettingsIcon sx={{ fontSize: "23px !important" }} />
          </Box>
        </Tooltip>
      </Box>
    </Box>
  );
}
