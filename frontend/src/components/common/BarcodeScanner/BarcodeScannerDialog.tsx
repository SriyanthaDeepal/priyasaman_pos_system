import { useId } from "react";
import { Box, Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { Close, QrCodeScanner } from "@mui/icons-material";
import BarcodeScanner, { type BarcodeScannerProps } from "./BarcodeScanner";

type Props = Pick<BarcodeScannerProps, "language" | "label" | "placeholder" | "submitLabel" | "onScan" | "maxLength" | "disabled"> & {
  open: boolean;
  title: string;
  onClose: () => void;
};

/** Shared camera-first scanner popup for product and invoice scanning. */
export default function BarcodeScannerDialog({open,title,onClose,disabled=false,language="EN",...scanner}:Props) {
  const titleId=useId();
  const close=()=>{if(!disabled)onClose();};
  return <Dialog open={open} onClose={close} fullWidth maxWidth="xs" aria-labelledby={titleId}
    slotProps={{paper:{sx:{borderRadius:"12px"},className:"pos-dialog pos-billing-dialog"}}}>
    <DialogTitle id={titleId} sx={{fontWeight:750,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
      <Box sx={{display:"flex",alignItems:"center",gap:1}}><QrCodeScanner fontSize="small"/>{title}</Box>
      <IconButton aria-label={language==="SI"?"වසන්න":"Close dialog"} disabled={disabled} onClick={close}><Close/></IconButton>
    </DialogTitle>
    <DialogContent dividers>
      {open && <BarcodeScanner {...scanner} cameraFirst compact autoFocus={false} language={language} disabled={disabled} onClose={close}/>}
    </DialogContent>
  </Dialog>;
}
