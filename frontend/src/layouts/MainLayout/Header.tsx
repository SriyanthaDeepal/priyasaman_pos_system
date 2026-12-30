
import { useEffect, useState, useSyncExternalStore } from "react";
import { getReceiptPrintState, subscribeReceiptPrintState, type ReceiptPrintState } from "../../modules/settings/receiptPrintStatus";
import DesktopWindowControls from "./DesktopWindowControls";
import type { MouseEvent } from "react";
import { PersonOutlined, KeyOutlined, LockOutlined, LogoutOutlined, StorefrontOutlined, MonitorOutlined, ChevronRight, Inventory2Outlined, BackupOutlined, CheckCircleOutlined } from "@mui/icons-material";
import AccountDialogs, { type AccountView, type AccountIdentity } from "./AccountDialogs";
import { retailRequest, type RetailSession } from "../../retailApi";
import { retailPreviewEnabled } from "../../retailPreview";

import {
  AppBar,
  Avatar,
  Box,
  IconButton,
  Menu,
  MenuItem,
  Popover,
  Toolbar,
  Typography,
  Tooltip,
} from "@mui/material";

import SinglishTypingGuide from "../../components/common/SinglishTypingGuide";
import MenuBookOutlinedIcon from "@mui/icons-material/MenuBookOutlined";
import { HeaderBrand } from "./TopNavigation";
import type { POSBranding } from "../../modules/settings/posBranding";
import LanguageIcon from "@mui/icons-material/Language";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import SyncOutlinedIcon from "@mui/icons-material/SyncOutlined";
import SyncProblemOutlinedIcon from "@mui/icons-material/SyncProblemOutlined";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import QrCodeScannerOutlinedIcon from "@mui/icons-material/QrCodeScannerOutlined";
import PointOfSaleOutlinedIcon from "@mui/icons-material/PointOfSaleOutlined";

/* ==========================================
   TYPES
   ========================================== */

export type ConnectionState = "connected" | "disconnected" | "unknown";
export type PeripheralConnections = {
  localDatabase?: ConnectionState;
  receiptPrinter?: ConnectionState;
  barcodeScanner?: ConnectionState;
  cashDrawer?: ConnectionState;
};

export type SyncStatus = "synced" | "syncing" | "offline" | "failed";
const syncStates = { synced: { label: "Synced", color: "#2e7d32", background: "#dcf8e5" }, syncing: { label: "Syncing", color: "#a65d00", background: "#fff3dc" }, failed: { label: "Sync Failed", color: "#c62828", background: "#fde8e8" }, offline: { label: "Offline", color: "#626d78", background: "#e9ecef" } } as const;

interface HeaderProps {
  pageLabel?: string;
  session: RetailSession;
  primary: string;
  onLogout?: () => void;
  syncStatus?: SyncStatus;
  language: "EN" | "SI";
  onLanguageChange: (value: "EN" | "SI") => void;
  branding: POSBranding;
  businessLogo?: string;
  connections?: PeripheralConnections;
}

type Language = "EN" | "SI";

interface NotificationItem {
  id: number;
  type: "warning" | "info";
  category: "Inventory" | "System";
  title: string;
  message: string;
  time: string;
  read: boolean;
}

/* ==========================================
   INITIAL NOTIFICATIONS
   ========================================== */

const initialNotifications: NotificationItem[] = [
  {
    id: 1,
    category: "Inventory",
    type: "warning",
    title: "Low Stock",
    message: "Premium Ceylon Tea has only 5 units remaining.",
    time: "5 min ago",
    read: false,
  },
  {
    id: 2,
    category: "System",
    type: "info",
    title: "Backup Completed",
    message: "Database backup completed successfully.",
    time: "15 min ago",
    read: false,
  },
  {
    id: 3,
    category: "System",
    type: "warning",
    title: "Pending Sync",
    message: "2 transactions are waiting to be synchronized.",
    time: "20 min ago",
    read: false,
  },
];

/* ==========================================
   HEADER COMPONENT
   ========================================== */

const connectionLabels: Record<ConnectionState, string> = {
  connected: "Connected",
  disconnected: "Disconnected",
  unknown: "Not checked",
};
const connectionColors: Record<ConnectionState, string> = {
  connected: "#25844b",
  disconnected: "#cf4545",
  unknown: "#6b7280",
};

const receiptStatusLabels: Record<ReceiptPrintState, string> = {
  "not-active": "Not active",
  active: "Active",
  disconnected: "Disconnected",
};
const receiptStatusColors: Record<ReceiptPrintState, string> = {
  "not-active": connectionColors.unknown,
  active: connectionColors.connected,
  disconnected: connectionColors.disconnected,
};

function HeaderClock({ language }: { language: Language }) {
  const [currentTime, setCurrentTime] = useState(
    () => new Date()
  );
  /* ==========================================
     LIVE CLOCK
     ========================================== */

  useEffect(() => {
    const compact = window.matchMedia("(max-width:520px)");
    let timer:number|undefined;
    const stop=()=>{if(timer!==undefined)window.clearInterval(timer);timer=undefined;};
    const update=()=>{
      stop();
      // The clock is hidden at this breakpoint and while the browser tab is hidden.
      if(document.hidden||compact.matches)return;
      setCurrentTime(new Date());
      timer=window.setInterval(()=>setCurrentTime(new Date()),1000);
    };
    document.addEventListener("visibilitychange",update);
    compact.addEventListener("change",update);
    update();
    return ()=>{stop();document.removeEventListener("visibilitychange",update);compact.removeEventListener("change",update);};
  }, []);

  const formattedDate = language === "SI" ? `${currentTime.getFullYear()} ${["ජනවාරි","පෙබරවාරි","මාර්තු","අප්‍රේල්","මැයි","ජූනි","ජූලි","අගෝස්තු","සැප්තැම්බර්","ඔක්තෝබර්","නොවැම්බර්","දෙසැම්බර්"][currentTime.getMonth()]} ${currentTime.getDate()}, ${["ඉරිදා","සඳුදා","අඟහරුවාදා","බදාදා","බ්‍රහස්පතින්දා","සිකුරාදා","සෙනසුරාදා"][currentTime.getDay()]}` : currentTime.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

  const formattedTime = language === "SI" ? `${String(currentTime.getHours() % 12 || 12).padStart(2,"0")}:${String(currentTime.getMinutes()).padStart(2,"0")}:${String(currentTime.getSeconds()).padStart(2,"0")} ${currentTime.getHours() < 12 ? "පෙ.ව." : "ප.ව."}` : currentTime.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });


  return (
    <Box sx={{display:"flex", alignItems:"center", flexShrink:0, gap:.7, pl:.75, borderLeft:"1px solid rgba(54,74,82,.15)", whiteSpace:"nowrap", "@media (max-width:520px)": {display:"none"}}}>
      <AccessTimeIcon fontSize="small" color="action" />
      <Box sx={{display:"flex", flexDirection:"column", gap:.15, "@container pos-global-header (min-width: 1450px)": {flexDirection:"row", alignItems:"center", gap:.75}}}>
        <Typography variant="body2" sx={{fontVariantNumeric:"tabular-nums", fontWeight:500, lineHeight:1.2}}>{formattedTime}</Typography>
        <Typography component="span" sx={{fontSize:11, lineHeight:1.2, color:"#344054"}}>{formattedDate}</Typography>
      </Box>
    </Box>
  );
}

function Header({ session, primary, branding, businessLogo, connections, language, onLanguageChange, onLogout, syncStatus, pageLabel }: HeaderProps) {
  const t = (value: string) => language === "SI" ? (translations[value] ?? value) : value;
  const [online,setOnline]=useState(()=>navigator.onLine);
  useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener("online",update);window.addEventListener("offline",update);return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update);};},[]);
  const effectiveSync:SyncStatus | undefined = !online ? "offline" : syncStatus ?? (retailPreviewEnabled ? "synced" : undefined);
  const sync = effectiveSync ? syncStates[effectiveSync] : undefined;
  const receiptPrintState=useSyncExternalStore(subscribeReceiptPrintState,getReceiptPrintState,getReceiptPrintState);
  const receiptStatus=receiptStatusLabels[receiptPrintState];
  const connectionItems = [
    { key: "localDatabase", label: "Local Database", icon: <StorageOutlinedIcon sx={{ fontSize: 19 }} />, state: connections?.localDatabase ?? "unknown" },
    { key: "receiptPrinter", label: "Receipt Printer", icon: <PrintOutlinedIcon sx={{ fontSize: 19 }} />, state: connections?.receiptPrinter ?? "unknown" },
    { key: "barcodeScanner", label: "Barcode Scanner", icon: <QrCodeScannerOutlinedIcon sx={{ fontSize: 19 }} />, state: connections?.barcodeScanner ?? "unknown" },
    { key: "cashDrawer", label: "Cash Drawer", icon: <PointOfSaleOutlinedIcon sx={{ fontSize: 19 }} />, state: connections?.cashDrawer ?? "unknown" },
  ] as const;
  const [accountView,setAccountView]=useState<AccountView|null>(null);
  const [account,setAccount]=useState<{token:string;identity:AccountIdentity;branch:string;terminal:string}>();
  useEffect(()=>{
    let live=true;
    void retailRequest<AccountIdentity & {branchId?:string;terminalId?:string}>("/auth/me",session.token).then(identity=>{
      if(!live)return;
      setAccount({token:session.token,identity,branch:identity.branchName??"",terminal:[identity.terminalCode,identity.terminalName].filter(Boolean).join(" · ")});
      if(!identity.branchName||!identity.terminalName) void retailRequest<{id:string;name:string;terminal_branchId_list?:{id:string;code:string;name:string}[]}[]>("/branches",session.token).then(branches=>{
        if(!live)return;
        const branch=branches.find(b=>b.terminal_branchId_list?.some(x=>x.id===session.terminalId));
        const terminal=branch?.terminal_branchId_list?.find(x=>x.id===session.terminalId);
        setAccount(previous=>previous?.token===session.token?{...previous,branch:branch?.name??previous.branch,terminal:terminal?[terminal.code,terminal.name].filter(Boolean).join(" · "):previous.terminal}:previous);
      }).catch(()=>{});
    }).catch(()=>{});
    return()=>{live=false;};
  },[session.token,session.terminalId]);
  const identity=account?.token===session.token?account.identity:undefined;
  const name=identity?.fullName||session.fullName;
  const role=identity?.roleName||(typeof identity?.role==="string"?identity.role:identity?.role?.name)||t("Employee");
  const branch=account?.token===session.token?account.branch:"";
  const terminal=account?.token===session.token?account.terminal:"";
    const [guideOpen, setGuideOpen] = useState(false);




  const [userMenuAnchor, setUserMenuAnchor] =
    useState<HTMLElement | null>(null);

  const [languageAnchor, setLanguageAnchor] =
    useState<HTMLElement | null>(null);

  const [notificationAnchor, setNotificationAnchor] =
    useState<HTMLElement | null>(null);

  const [notifications, setNotifications] =
    useState<NotificationItem[]>(()=>retailPreviewEnabled?initialNotifications:[]);
  const [notificationFilter,setNotificationFilter]=useState<"all"|"unread">("all");
  const visibleNotifications=notifications.filter(n=>notificationFilter==="all"||!n.read);

  /* ==========================================
     NOTIFICATION STATUS
     ========================================== */

  const unreadCount = notifications.filter(
    (notification) => !notification.read
  ).length;

  const hasNotifications = unreadCount > 0;

  /* ==========================================
     USER MENU HANDLERS
     ========================================== */

  const handleUserMenuOpen = (
    event: MouseEvent<HTMLElement>
  ) => {
    setUserMenuAnchor(event.currentTarget);
  };

  const handleUserMenuClose = () => {
    setUserMenuAnchor(null);
  };

  /* ==========================================
     LANGUAGE HANDLERS
     ========================================== */

  const handleLanguageMenuOpen = (
    event: MouseEvent<HTMLElement>
  ) => {
    setLanguageAnchor(event.currentTarget);
  };

  const handleLanguageMenuClose = () => {
    setLanguageAnchor(null);
  };

  const handleLanguageChange = (
    selectedLanguage: Language
  ) => {
    setGuideOpen(false);
    onLanguageChange(selectedLanguage);
    handleLanguageMenuClose();
  };

  /* ==========================================
     NOTIFICATION HANDLERS
     ========================================== */

  const handleNotificationOpen = (
    event: MouseEvent<HTMLElement>
  ) => {
    setNotificationAnchor(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setNotificationAnchor(null);
  };

  const handleMarkAllAsRead = () => {
    setNotifications((previous) =>
      previous.map((notification) => ({
        ...notification,
        read: true,
      }))
    );
  };

  const handleNotificationRead = (id: number) => {
    setNotifications((previous) =>
      previous.map((notification) =>
        notification.id === id
          ? { ...notification, read: true }
          : notification
      )
    );
  };

  /* ==========================================
     RENDER
     ========================================== */

  return (
    <AppBar
      className="pos-themed-header"
      position="static"
      elevation={0}
      color="inherit"
      sx={{
        width: "100%",
        minWidth: 0,
        borderBottom: "1px solid rgba(0, 45, 32, 0.12)",
        backgroundColor: "#E1EEE6",
        position: "relative",
        containerType: "inline-size",
        containerName: "pos-global-header",
        zIndex: 1,
        boxShadow: "0 2px 5px rgba(0, 45, 32, 0.08)",
      }}
    >
      <Toolbar
        sx={{
          minHeight: "52px !important",
          height: "52px",
          display:"grid",
          gridTemplateColumns:"auto minmax(0,1fr) auto",
          ...(window.posDesktop ? { WebkitAppRegion:"drag", "& > :first-child, & > :last-child": { WebkitAppRegion:"no-drag" } } : {}),
          alignItems:"center",
          gap: {xs:0.75,md:1.25},
          px: {xs:0.75, sm:1.25, md:1.5},
          "@container pos-global-header (max-width: 1100px)": {
            display:"flex", height:"auto", flexWrap:"wrap", py:.5, justifyContent:"space-between",
          },
          "@media (max-width:520px)": {
            display:"flex", flexWrap:"wrap", height:"auto", minHeight:"52px !important", gap:.5, py:.5, px:1,
          },
        }}
      >
        {/* =====================================
            LEFT SIDE
           ===================================== */}

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: {xs:.5,sm:.75,md:1},
            flexWrap:"wrap",
            minWidth: 0,
            maxWidth:"100%",
            "@media (max-width:520px)": {flexWrap:"wrap", gap:.4},
          }}
        >
          <HeaderBrand branding={branding} businessLogo={businessLogo} language={language} />

          {/* Language Selector */}

          <Box>
            <Box
              onClick={handleLanguageMenuOpen}
              role="button"
              tabIndex={0}
              aria-label={`Select language (${language === "SI" ? "සිංහල" : "English"})`}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" ||
                  event.key === " "
                ) {
                  event.preventDefault();
                  setLanguageAnchor(event.currentTarget);
                }
              }}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                cursor: "pointer",
                userSelect: "none",
                whiteSpace: "nowrap",
              }}
            >
              <LanguageIcon fontSize="small" />

              <Typography variant="body2" sx={{"@media (max-width:520px)": {fontSize:12}, "@media (max-width:340px)": {display:"none"}}}>
                {language === "SI" ? "සිංහල" : "English"}
              </Typography>

              <KeyboardArrowDownIcon fontSize="small" />
            </Box>

            <Menu
              anchorEl={languageAnchor}
              open={Boolean(languageAnchor)}
              onClose={handleLanguageMenuClose}
            >
              <MenuItem
                selected={language === "EN"}
                onClick={() => handleLanguageChange("EN")}
              >
                English
              </MenuItem>

              <MenuItem
                selected={language === "SI"}
                onClick={() => handleLanguageChange("SI")}
              >
                සිංහල
              </MenuItem>
            </Menu>
          </Box>

          {language === "SI" && (
            <Tooltip arrow title="සිංහල ටයිප් කිරීමේ මාර්ගෝපදේශය">
              <IconButton size="small" aria-label="සිංහල ටයිප් කිරීමේ මාර්ගෝපදේශය" aria-haspopup="dialog" onClick={() => setGuideOpen(true)} sx={{color:"inherit",flexShrink:0,mx:{xs:-.5,sm:-1,md:-1.5}}}>
                <MenuBookOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <SinglishTypingGuide open={language === "SI" && guideOpen} onClose={() => setGuideOpen(false)} />

          <HeaderClock language={language} />
        </Box>

        {/* Navigation context uses the free space between the two control groups. */}
        {pageLabel && <Box sx={{minWidth:0, textAlign:"center", px:.5,
          "@container pos-global-header (max-width: 940px)": {flex:"1 1 100px", textAlign:"center"},
          "@media (max-width:520px)": {px:0, pt:.5, minWidth:0, alignSelf:"center"},
        }}>
          {pageLabel && (
            <Box sx={{
              display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
              gap:.5, minWidth:0, maxWidth:"100%",
            }}>
              <Typography component="span" title={pageLabel} sx={{
                display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical",
                fontSize:"var(--pos-ui-page-title, 19px)", fontWeight:700, fontFamily:"var(--pos-ui-font, Arial, sans-serif)", lineHeight:1.3, maxWidth:"100%",
                color:"#004535",
                ".pos-themed-root:not(.pos-theme-original) &": {
                  color:"color-mix(in srgb, var(--pos-primary, #006c14) 58%, black)",
                },
                "@media (max-width:520px)": {fontSize:16, lineHeight:1.35, overflowWrap:"normal", wordBreak:"normal"},
                overflow:"hidden", overflowWrap:"anywhere", textAlign:"center",
              }}>
                {pageLabel}
              </Typography>
              <Box aria-hidden="true" sx={{
                width:44, maxWidth:"65%", height:3, flexShrink:0, borderRadius:2,
                backgroundColor:"var(--pos-accent, #ff9200)",
              }} />
            </Box>
          )}
        </Box>}

        {/* =====================================
            RIGHT SIDE
           ===================================== */}

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: {xs:.35,sm:.75,md:1},
            justifySelf:"end",
            gridColumn: 3,
            ml: "auto",
            minWidth: 0,
            flexShrink: 0,
            flexWrap:"wrap",
            maxWidth:"100%",
            "@media (max-width:520px)": {gap:.25, flexWrap:"nowrap"},
          }}
        >
          {/* Peripheral connections: neutral until actual health checks are supplied. */}
          <Box
            role="group"
            aria-label="Hardware and local database connections"
            sx={{
              display: "flex",
              alignItems: "center",
              flexShrink: 0,
              pr: { xs: 0.5, md: 1.5 },
              gap: { xs: 0.25, md: 1.25 },
              borderRight: { xs: 0, md: "1px solid rgba(54,74,82,.15)" },
              "@media (max-width:520px)": {display:"none"},
            }}
          >
            {connectionItems.map((item) => (
              <Tooltip key={item.key} arrow title={`${t(item.label)}: ${t(item.key==="receiptPrinter"?receiptStatus:connectionLabels[item.state])}`}>
                <Box
                  role="img"
                  aria-label={`${t(item.label)}: ${t(item.key==="receiptPrinter"?receiptStatus:connectionLabels[item.state])}`}
                  sx={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minWidth: { xs: 27, md: 32 },
                    height: 32,
                    color: "#364a52",
                    borderRadius: 1,

                  }}
                >
                  {item.icon}
                  <Typography component="span" sx={{display:"none", "@container pos-global-header (min-width: 1550px)": {display:"inline"}, fontSize:12, fontWeight:500, ml:.5, whiteSpace:"nowrap"}}>{t(item.label === "Local Database" ? "DB" : item.label === "Receipt Printer" ? "Printer" : item.label === "Barcode Scanner" ? "Scanner" : "Drawer")}</Typography>
                  <Box sx={{
                    position: "absolute",
                    right:1,
                    "@container pos-global-header (min-width: 1550px)": {right:"auto",left:20},
                    bottom: 3,
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    backgroundColor: item.key==="receiptPrinter"?receiptStatusColors[receiptPrintState]:connectionColors[item.state],
                    border: "1.5px solid #fff",
                  }} />
                </Box>
              </Tooltip>
            ))}
          </Box>

          {/* Sync Status */}

          {sync && <Box role="status" aria-label={t(sync.label)} title={t(sync.label)}
            sx={{
              display:"inline-flex", alignItems:"center", justifyContent:"center",
              width:30, height:32, flexShrink:0, p:0,
              backgroundColor:"transparent", border:0, boxShadow:"none",
              color:sync.color,
            }}
          >
            {effectiveSync === "failed" ? (
              <SyncProblemOutlinedIcon aria-hidden="true" sx={{ fontSize:22 }} />
            ) : effectiveSync === "offline" ? (
              <CloudOffOutlinedIcon aria-hidden="true" sx={{ fontSize:22 }} />
            ) : (
              <SyncOutlinedIcon aria-hidden="true" sx={{
                fontSize:22,
                ...(effectiveSync === "syncing" ? {
                  animation:"pos-header-sync-rotate 1.5s linear infinite",
                  "@keyframes pos-header-sync-rotate": {
                    from:{ transform:"rotate(0deg)" },
                    to:{ transform:"rotate(360deg)" },
                  },
                  "@media (prefers-reduced-motion: reduce)": { animation:"none" },
                } : {}),
              }} />
            )}
            <Typography component="span" sx={{
              position:"absolute", width:1, height:1, padding:0, margin:-1,
              overflow:"hidden", clip:"rect(0,0,0,0)", whiteSpace:"nowrap",
            }}>
              {t(sync.label)}
            </Typography>
          </Box>}

          {/* =====================================
              NOTIFICATIONS
             ===================================== */}

          <IconButton
            size="small"
            aria-label={
              hasNotifications
                ? `${unreadCount} unread notifications`
                : "Notifications"
            }
            onClick={handleNotificationOpen}
            sx={{
              position: "relative",
              flexShrink: 0,
            }}
          >
            <NotificationsNoneIcon />

            {hasNotifications && <Box aria-hidden="true" sx={{position:"absolute",top:0,right:0,minWidth:16,height:16,px:.35,borderRadius:8,bgcolor:"#d32f2f",color:"#fff",fontSize:10,fontWeight:700,lineHeight:"16px",textAlign:"center",border:"1px solid #fff"}}>{unreadCount>99?"99+":unreadCount}</Box>}
          </IconButton>

          {/* Notification Popover */}

          <Popover
            open={Boolean(notificationAnchor)}
            anchorEl={notificationAnchor}
            onClose={handleNotificationClose}
            anchorOrigin={{
              vertical: "bottom",
              horizontal: "right",
            }}
            transformOrigin={{
              vertical: "top",
              horizontal: "right",
            }}
            slotProps={{
              paper: {
                sx: {
                  borderRadius: 2,
                  boxShadow:
                    "0 8px 30px rgba(0, 0, 0, 0.14)",
                },
              },
            }}
          >
            <Box sx={{width:360,maxWidth:"calc(100vw - 24px)",maxHeight:"min(450px, calc(100dvh - 90px))",display:"flex",flexDirection:"column",overflow:"hidden"}}>
              <Box sx={{px:1.5,py:1.2,borderBottom:"1px solid #e5e7eb",flexShrink:0}}>
                <Box sx={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:1,mb:1}}>
                  <Typography variant="subtitle1" sx={{fontWeight:600}}>{t("Notifications")}</Typography>
                  <Box component="button" type="button" disabled={!hasNotifications} onClick={handleMarkAllAsRead} sx={{border:0,bgcolor:"transparent",color:primary,fontSize:12,fontWeight:600,cursor:"pointer",p:.5,"&:disabled":{color:"#929c98",cursor:"default"},"&:hover:not(:disabled)":{textDecoration:"underline"}}}>{t("Mark all as read")}</Box>
                </Box>
                <Box role="group" aria-label={t("Notification filter")} sx={{display:"flex",gap:.5,p:.4,bgcolor:"#f0f3f1",borderRadius:1.5}}>
                  {(["all","unread"] as const).map(filter=><Box key={filter} component="button" type="button" aria-pressed={notificationFilter===filter} onClick={()=>setNotificationFilter(filter)} sx={{flex:1,border:"1px solid transparent",borderRadius:1.2,py:.6,fontSize:12,fontWeight:600,cursor:"pointer",color:notificationFilter===filter?primary:"#526174",bgcolor:notificationFilter===filter?"#fff":"transparent",boxShadow:notificationFilter===filter?"0 1px 3px #0001":"none"}}>{filter==="all"?t("All"):t("Unread")+" ("+unreadCount+")"}</Box>)}
                </Box>
              </Box>
              <Box sx={{overflowY:"auto",minHeight:0,scrollbarWidth:"none","&::-webkit-scrollbar":{display:"none"}}}>
                {visibleNotifications.length===0?<Box sx={{display:"grid",justifyItems:"center",gap:1,p:3.5}}><CheckCircleOutlined sx={{fontSize:30,color:primary}}/><Typography variant="body2" color="text.secondary">{t(notificationFilter==="unread"?"You're all caught up":"No notifications")}</Typography></Box>:visibleNotifications.map(n=>{
                  const Icon=n.category==="Inventory"?Inventory2Outlined:n.id===2?BackupOutlined:SyncOutlinedIcon;
                  return <Box key={n.id} component="button" type="button" onClick={()=>handleNotificationRead(n.id)} sx={{display:"flex",alignItems:"flex-start",gap:1.2,width:"100%",textAlign:"left",font:"inherit",border:0,borderBottom:"1px solid #edf0ee",px:1.5,py:1.15,bgcolor:n.read?"#fff":"#f4f8f5",cursor:"pointer","&:hover":{bgcolor:"#eef3f0"},"&:focus-visible":{outline:`2px solid ${primary}`,outlineOffset:-2}}}>
                    <Box sx={{width:32,height:32,flexShrink:0,borderRadius:1.5,display:"grid",placeItems:"center",color:n.type==="warning"?"#a65d00":"#25844b",bgcolor:n.type==="warning"?"#fff3dc":"#e5f3e9"}}><Icon sx={{fontSize:19}}/></Box>
                    <Box sx={{flex:1,minWidth:0}}><Typography variant="body2" sx={{fontSize:13,fontWeight:n.read?500:600,lineHeight:1.4,color:"#142033"}}>{t(n.title)}</Typography><Typography variant="body2" color="text.secondary" sx={{fontSize:12,lineHeight:1.45,mt:.25,overflowWrap:"anywhere"}}>{t(n.message)}</Typography><Typography variant="caption" color="text.secondary" sx={{fontSize:11,display:"block",mt:.4}}>{t(n.category)} · {t(n.time)}</Typography></Box>
                    {!n.read&&<Box sx={{width:7,height:7,bgcolor:primary,borderRadius:"50%",flexShrink:0,mt:.8}}/>}
                  </Box>;
                })}
              </Box>
            </Box>
          </Popover>

          {/* =====================================
              CURRENT USER
             ===================================== */}

          <Box
            onClick={handleUserMenuOpen}
            role="button"
            tabIndex={0}
            aria-label="Open user menu"
            onKeyDown={(event) => {
              if (
                event.key === "Enter" ||
                event.key === " "
              ) {
                event.preventDefault();
                setUserMenuAnchor(
                  event.currentTarget
                );
              }
            }}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              cursor: "pointer",
              ml: { xs: 0, sm: 0.5 },
              pl: { xs: 0, md: 1.5 },
              borderLeft: { xs: 0, md: "1px solid rgba(54,74,82,.15)" },
              minWidth: 0,
            }}
          >
            <Avatar
              sx={{
                width: 36,
                height: 36,
                bgcolor: primary,
                flexShrink: 0,
                "@media (max-width:520px)": {width:32,height:32},
              }}
            >
              {name.charAt(0).toUpperCase()}
            </Avatar>

            <Box
              sx={{
                display: "none",
                "@container pos-global-header (min-width: 1200px)": {display:"block"},
                minWidth: 0,
              }}
            >
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  lineHeight: 1.3,
                  maxWidth: { md: 130, xl: 190 },
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {name}
              </Typography>

              <Typography
                variant="caption"
                color="text.secondary"
              >
                {t(role)}
              </Typography>
            </Box>

            <KeyboardArrowDownIcon
              fontSize="small"
              sx={{
                display: {
                  xs: "none",
                  sm: "block",
                },
              }}
            />
          </Box>

          <DesktopWindowControls language={language} />

          {/* =====================================
              USER MENU — IMPROVED POSITIONING
             ===================================== */}

          <Menu anchorEl={userMenuAnchor} open={Boolean(userMenuAnchor)} onClose={handleUserMenuClose}
            anchorOrigin={{vertical:"bottom",horizontal:"right"}} transformOrigin={{vertical:"top",horizontal:"right"}}
            slotProps={{paper:{sx:{mt:1,width:270,maxWidth:"calc(100vw - 24px)",borderRadius:3,border:"1px solid #e5e7eb",boxShadow:"0 8px 24px rgba(16,24,40,.12)"}},list:{sx:{p:1}}}}>
            <Box component="li" role="presentation" sx={{listStyle:"none",px:1.5,py:1.2,borderBottom:"1px solid #e5e7eb",mb:.5}}>
              <Box sx={{display:"flex",alignItems:"center",gap:1.2,mb:1}}><Avatar sx={{bgcolor:primary,width:40,height:40}}>{name.charAt(0).toUpperCase()}</Avatar><Box sx={{minWidth:0}}><Typography variant="body2" sx={{fontWeight:600,overflowWrap:"anywhere"}}>{name}</Typography><Typography variant="caption" color="text.secondary">{t(role)}</Typography></Box></Box>
              <Box sx={{display:"flex",alignItems:"center",gap:1,py:.3,color:"#526174"}}><StorefrontOutlined sx={{fontSize:17}}/><Typography variant="caption">{branch||t("Branch unavailable")}</Typography></Box>
              <Box sx={{display:"flex",alignItems:"center",gap:1,py:.3,color:"#526174"}}><MonitorOutlined sx={{fontSize:17}}/><Typography variant="caption">{terminal||t("Terminal unavailable")}</Typography></Box>
            </Box>
            {([{key:"profile",label:"My Profile",Icon:PersonOutlined},{key:"password",label:"Change Password",Icon:KeyOutlined},{key:"lock",label:"Lock Screen",Icon:LockOutlined},{key:"logout",label:"Logout",Icon:LogoutOutlined}] as const).map(({key,label,Icon})=><MenuItem key={key} onClick={()=>{handleUserMenuClose();setAccountView(key);}} sx={{minHeight:42,borderRadius:1.5,gap:1.5,fontSize:14,color:key==="logout"?"error.main":"#142033",...(key==="logout"?{borderTop:"1px solid #e5e7eb",mt:.5}:{}),"&:hover":{bgcolor:`color-mix(in srgb, ${primary} 9%, white)`}}}><Icon sx={{fontSize:20,color:key==="logout"?"error.main":primary}}/><Box sx={{flex:1}}>{t(label)}</Box>{key!=="logout"&&<ChevronRight sx={{fontSize:16,color:"#829087"}}/>}</MenuItem>)}
          </Menu>
          {accountView&&<AccountDialogs key={accountView} view={accountView} onClose={()=>setAccountView(null)} onLogout={()=>onLogout?.()} language={language} name={name} role={t(role)} identity={identity} branch={branch} terminal={terminal} primary={primary}/>}

        </Box>
      </Toolbar>
    </AppBar>
  );
}

const translations: Record<string, string> = {
  "Synced": "දත්ත යාවත්කාලීනයි",
  "Offline": "නොබැඳි",
  "All": "සියල්ල",
  "Unread": "නොකියවූ",
  "Notification filter": "දැනුම්දීම් පෙරහන",
  "You\u0027re all caught up": "සියලු දැනුම්දීම් කියවා ඇත",
  "Inventory": "තොග",
  "System": "පද්ධතිය",
  "Database backup completed successfully.": "දත්ත උපස්ථය සාර්ථකව අවසන් විය.",
  "Syncing": "දත්ත යාවත්කාලීන වෙමින්",
  "Sync Failed": "දත්ත යාවත්කාලීන වී නැත",
  "Notifications": "දැනුම්දීම්",
  "Mark all as read": "සියල්ල කියවූ ලෙස සලකුණු කරන්න",
  "No notifications": "දැනුම්දීම් නැත",
  "Admin User": "පරිපාලක",
  "Administrator": "පරිපාලක",
  "Profile": "පැතිකඩ",
  "My Profile": "මගේ පැතිකඩ",
  "Change Password": "මුරපදය වෙනස් කරන්න",
  "Lock Screen": "තිරය අගුළු දමන්න",
  "Employee": "සේවකයා",
  "Branch unavailable": "ශාඛාව ලබා ගත නොහැක",
  "Terminal unavailable": "පර්යන්තය ලබා ගත නොහැක",
  "Logout": "ඉවත් වන්න",
  "Local Database": "දේශීය දත්ත ගබඩාව",
  "Receipt Printer": "බිල්පත් මුද්‍රකය",
  "Barcode Scanner": "බාර්කෝඩ් කියවනය",
  "Cash Drawer": "මුදල් ලාච්චුව",
  "Connected": "සම්බන්ධයි",
  "Disconnected": "සම්බන්ධ නැත",
  "Not checked": "පරීක්ෂා කර නැත",
  "Not active": "අක්‍රියයි",
  "Active": "ක්‍රියාත්මකයි",
  "DB": "දත්ත",
  "Printer": "මුද්‍රකය",
  "Scanner": "කියවනය",
  "Drawer": "ලාච්චුව",
  "Low Stock": "අඩු තොග",
  "Backup Completed": "උපස්ථය සම්පූර්ණයි",
  "Pending Sync": "සමමුහුර්ත කිරීමට ඇත",
  "Premium Ceylon Tea has only 5 units remaining.": "Premium Ceylon Tea ඒකක 5ක් පමණක් ඉතිරිව ඇත.",
  "POS data was successfully synchronized.": "විකුණුම් දත්ත සාර්ථකව සමමුහුර්ත කරන ලදී.",
  "2 transactions are waiting to be synchronized.": "ගනුදෙනු 2ක් සමමුහුර්ත කිරීමට ඇත.",
  "5 min ago": "මිනිත්තු 5කට පෙර",
  "15 min ago": "මිනිත්තු 15කට පෙර",
  "20 min ago": "මිනිත්තු 20කට පෙර"
};

export default Header;

