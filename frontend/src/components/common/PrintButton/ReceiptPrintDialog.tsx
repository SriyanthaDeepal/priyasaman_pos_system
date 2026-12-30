import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { Close, PrintOutlined, ReceiptLongOutlined } from "@mui/icons-material";
import { printDocument } from "./printDocument";
import type { ReceiptPrinterSettings } from "../../../modules/settings/receiptPrinter";
import { beginReceiptPrint } from "../../../modules/settings/receiptPrintStatus";
import { isBrowserDirect } from "../../../modules/settings/browserPrinterTransport";

export default function ReceiptPrintDialog({ title, documentTitle, language, content, printContent = content, receiptPrinter, autoPrint = false, openDrawerOnFirstPrint = false, onClose, onPrintError, className }: {
  title: string; documentTitle: string; language: "EN" | "SI"; content: ReactNode; printContent?: ReactNode;
  receiptPrinter?: ReceiptPrinterSettings; autoPrint?: boolean; openDrawerOnFirstPrint?: boolean;
  onClose: () => void; onPrintError?: (message: string) => void; className?: string;
}) {
  const titleId = useId();
  const si = language === "SI";
  const closeLabel = si ? "වසන්න" : "Close";
  const [printing,setPrinting]=useState(autoPrint);
  const [printError,setPrintError]=useState("");
  const [reconnecting,setReconnecting]=useState(false);
  const directPrinter=!window.posPrinter && receiptPrinter?.terminalId && isBrowserDirect(receiptPrinter.connection);
  async function reconnect(manualCom=false) {
    if(!receiptPrinter?.terminalId||!isBrowserDirect(receiptPrinter.connection)||reconnecting||printing)return;
    setReconnecting(true);
    try {
      // The prior explicit print attempt has already loaded the transport module.
      const { reconnectBrowserPrinter } = await import("../../../modules/settings/browserReceiptPrinter");
      await reconnectBrowserPrinter(receiptPrinter.terminalId,receiptPrinter.connection,manualCom||undefined);
      if(mounted.current)setPrintError("");
    } catch(error) {if(mounted.current)setPrintError(error instanceof Error?error.message:String(error));}
    finally {if(mounted.current)setReconnecting(false);}
  }
  function reportError(message:string){setPrintError(message);if(!receiptPrinter)onPrintError?.(message);}
  async function retryPrint() {
    if(printing||reconnecting)return;
    setPrinting(true);
    try {
      await printDocument({content:printContent,receiptPrinter,documentTitle,paperSize:receiptPrinter?.paperSize??"80mm"});
      if(mounted.current){
        setPrintError("");
        if(autoPrint)onClose();
      }
    }catch(error){if(mounted.current)reportError(error instanceof Error?error.message:String(error));}
    finally{if(mounted.current)setPrinting(false);}
  }
  const started=useRef(false);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(!autoPrint||started.current)return;
    started.current=true; // React effect replays must never duplicate a receipt.
    if(!receiptPrinter){
      beginReceiptPrint()(true,false);
      setPrinting(false);
      onClose();
      return;
    }
    // The sale has already been recorded. A printer failure updates the
    // header indicator and releases this job; it must not open a recovery
    // modal, hold the FIFO queue, or retry an uncertain receipt automatically.
    void printDocument({content:printContent,receiptPrinter,documentTitle,paperSize:receiptPrinter?.paperSize??"80mm",openCashDrawer:openDrawerOnFirstPrint})
      .catch(error=>{console.warn("Receipt print did not complete:",error instanceof Error?error.message:String(error));})
      .finally(()=>{if(mounted.current){setPrinting(false);onClose();}});
  },[autoPrint,printContent,receiptPrinter,documentTitle,openDrawerOnFirstPrint,onClose]);
  // Preview only when explicitly requested by the operator.
  if(autoPrint)return null;
  return <Dialog open className={className} onClose={()=>{if(!printing&&!reconnecting)onClose();}} fullWidth maxWidth="xs" scroll="paper" aria-labelledby={titleId}
    slotProps={{ paper: { className: "pos-dialog" } }}>
    <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.5, fontSize: 18, fontWeight: 700 }}>
      <ReceiptLongOutlined color="success" aria-hidden="true" />
      <span>{printing?(si?"බිල්පත මුද්‍රණය වෙමින්…":"Printing receipt…"):title}</span>{printing&&<CircularProgress size={18}/> }
      <IconButton aria-label={closeLabel} disabled={printing||reconnecting} onClick={onClose} sx={{ ml: "auto", border: "1px solid #cfdfd4", borderRadius: 2, bgcolor: "white" }}>
        <Close fontSize="small" />
      </IconButton>
    </DialogTitle>
    <DialogContent dividers tabIndex={0} role="region" aria-labelledby={titleId}
      sx={{ height: "min(520px, 68dvh)", minHeight: 0, overflow: "auto", overscrollBehavior: "contain", scrollbarWidth: "thin",
        bgcolor: "#f5f8f7", px: { xs: 1.5, sm: 2.5 }, py: 2,
        "& .receipt-preview-body > .MuiPaper-root": { boxSizing: "border-box", border: "1px solid #dce5e2", borderRadius: 1, boxShadow: "0 2px 8px #1322380c" } }}>
      {printError&&!receiptPrinter&&<Box role="alert" sx={{fontSize:13,color:"error.main",mb:1}}>{printError}</Box>}
      {printError&&directPrinter&&<Box sx={{display:"flex",flexWrap:"wrap",gap:1,mb:1}}>
        <Button variant="outlined" disabled={printing||reconnecting} onClick={()=>void reconnect()}>{reconnecting?(si?"සම්බන්ධ වෙමින්…":"Connecting…"):(si?"නැවත සම්බන්ධ කරන්න":"Reconnect printer")}</Button>
        {receiptPrinter?.connection==="Bluetooth"&&<Button variant="outlined" disabled={printing||reconnecting} onClick={()=>void reconnect(true)}>COM port</Button>}
      </Box>}
      <Box className="receipt-preview-body">{content}</Box>
    </DialogContent>
    <DialogActions sx={{ px: 2, py: 1.5 }}>
      <Button variant="outlined" disabled={printing||reconnecting} onClick={onClose}>{closeLabel}</Button>
      <Button variant="contained" startIcon={printing?<CircularProgress size={18} color="inherit"/>:<PrintOutlined/>} disabled={printing||reconnecting} onClick={()=>void retryPrint()}>{si?"මුද්‍රණය කරන්න":"Print"}</Button>
    </DialogActions>
  </Dialog>;
}

