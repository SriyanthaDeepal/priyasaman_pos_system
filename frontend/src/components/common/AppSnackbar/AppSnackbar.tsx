import { useEffect, useRef } from "react";
import { Box, IconButton, type AlertColor, type SnackbarOrigin } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

export interface AppSnackbarProps {
  open: boolean;
  message: string;
  severity?: AlertColor;
  autoHideDuration?: number;
  // Retained for compatibility with callers; ordinary feedback no longer floats.
  position?: SnackbarOrigin;
  onClose: () => void;
}

/** Non-modal, in-flow feedback. Never overlays the bill or action buttons. */
export default function AppSnackbar({
  open,
  message,
  severity = "success",
  autoHideDuration = 4000,
  onClose,
}: AppSnackbarProps) {
  const closeRef=useRef(onClose);
  closeRef.current=onClose;
  const warning=severity==="warning"||severity==="error";
  useEffect(()=>{
    if(!open||!message)return;
    const timer=window.setTimeout(()=>closeRef.current(),warning?Math.max(6000,autoHideDuration):autoHideDuration);
    return()=>window.clearTimeout(timer);
  },[open,message,warning,autoHideDuration]);
  if(!open||!message)return null;
  return <Box role={warning?"alert":"status"} sx={{
    display:"flex",alignItems:"center",justifyContent:"space-between",gap:1,
    width:"100%",minWidth:0,flexShrink:0,gridColumn:"1 / -1",boxSizing:"border-box",
    px:1.5,py:.25,fontSize:13,lineHeight:1.5,
    color:severity==="error"?"error.dark":severity==="warning"?"warning.dark":"text.secondary",
    bgcolor:"var(--pos-ui-workspace, #F9FBFC)",
    borderBottom:"1px solid",borderColor:"divider",
  }}>
    <Box component="span" sx={{minWidth:0,overflowWrap:"anywhere"}}>{message}</Box>
    <IconButton size="small" aria-label="Dismiss message" onClick={onClose} sx={{p:.25,flexShrink:0}}>
      <CloseIcon sx={{fontSize:16}}/>
    </IconButton>
  </Box>;
}
