import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { Close, ReceiptLongOutlined } from "@mui/icons-material";
import PrintButton from "./PrintButton";
import { printDocument } from "./printDocument";
import type { ReceiptPrinterSettings } from "../../../modules/settings/receiptPrinter";
import { isBrowserDirect, reconnectBrowserPrinter } from "../../../modules/settings/browserReceiptPrinter";

export default function ReceiptPrintDialog({ title, documentTitle, language, content, printContent = content, receiptPrinter, autoPrint = false, onClose, onPrintError, className }: {
  title: string; documentTitle: string; language: "EN" | "SI"; content: ReactNode; printContent?: ReactNode;
  receiptPrinter?: ReceiptPrinterSettings; autoPrint?: boolean;
  onClose: () => void; onPrintError?: (message: string) => void; className?: string;
}) {
  const titleId = useId();
  const si = language === "SI";
  const closeLabel = si ? "වසන්න" : "Close";
  const [printing,setPrinting]=useState(autoPrint);
  const [printError,setPrintError]=useState("");
  const [reconnecting,setReconnecting]=useState(false);
  const [reconnectNotice,setReconnectNotice]=useState("");
  const directPrinter=!window.posPrinter && receiptPrinter?.terminalId && isBrowserDirect(receiptPrinter.connection);
  async function reconnect(manualCom=false) {
    if(!receiptPrinter?.terminalId||!isBrowserDirect(receiptPrinter.connection)||reconnecting||printing)return;
    setReconnecting(true);setReconnectNotice("");
    try {
      await reconnectBrowserPrinter(receiptPrinter.terminalId,receiptPrinter.connection,manualCom||undefined);
      if(mounted.current){setPrintError("");setReconnectNotice(si?"මුද්‍රණ යන්ත්‍රය තෝරා ඇත. මුද්‍රණය කරන්න.":"Printer selected. Select Print when ready.");}
    } catch(error) {if(mounted.current)setPrintError(error instanceof Error?error.message:String(error));}
    finally {if(mounted.current)setReconnecting(false);}
  }
  function reportError(message:string){setReconnectNotice("");setPrintError(message);onPrintError?.(message);}
  const started=useRef(false);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(!autoPrint||started.current)return;
    started.current=true; // React effect replays must never duplicate a receipt.
    void printDocument({content:printContent,receiptPrinter,documentTitle,paperSize:receiptPrinter?.paperSize??"80mm"}).then(()=>{
      if(mounted.current)onClose();
    }).catch(error=>{
      if(!mounted.current)return;
      const message=error instanceof Error?error.message:String(error);
      setPrintError(message);onPrintError?.(message);
    }).finally(()=>{if(mounted.current)setPrinting(false);});
  },[autoPrint,printContent,receiptPrinter,documentTitle,onClose,onPrintError]);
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
      {printError&&<Alert severity="warning" sx={{mb:1}}>{si?"මුද්‍රණය අසාර්ථකයි. නැවත උත්සාහ කිරීමට පෙර මුද්‍රිත බිල්පත පරීක්ෂා කරන්න.":"Printing did not complete. Check the printed paper before retrying."}<br/>{printError}</Alert>}
      {printError&&directPrinter&&<Box sx={{display:"flex",flexWrap:"wrap",gap:1,mb:1}}>
        <Button variant="outlined" disabled={printing||reconnecting} onClick={()=>void reconnect()}>{reconnecting?(si?"සම්බන්ධ වෙමින්…":"Connecting…"):(si?"නැවත සම්බන්ධ කරන්න":"Reconnect printer")}</Button>
        {receiptPrinter?.connection==="Bluetooth"&&<Button variant="outlined" disabled={printing||reconnecting} onClick={()=>void reconnect(true)}>COM port</Button>}
      </Box>}
      {reconnectNotice&&<Alert severity="info" sx={{mb:1}}>{reconnectNotice}</Alert>}
      <Box className="receipt-preview-body">{content}</Box>
    </DialogContent>
    <DialogActions sx={{ px: 2, py: 1.5 }}>
      <Button variant="outlined" disabled={printing||reconnecting} onClick={onClose}>{closeLabel}</Button>
      {!window.posPrinter && receiptPrinter && isBrowserDirect(receiptPrinter.connection) && <PrintButton content={printContent} documentTitle={documentTitle} paperSize={receiptPrinter.paperSize}
        receiptPrinter={{...receiptPrinter, connection:"System printer"}} showPaperMenu={false} disabled={printing||reconnecting} label={si ? "පද්ධති මුද්‍රණය" : "System print"} onError={error => reportError(error.message)} />}
      <PrintButton content={printContent} documentTitle={documentTitle} paperSize={receiptPrinter?.paperSize ?? "80mm"} receiptPrinter={receiptPrinter}
        showPaperMenu={false} disabled={printing||reconnecting} label={si ? "මුද්‍රණය කරන්න" : "Print"}
        onError={error => reportError(error.message)} />
    </DialogActions>
  </Dialog>;
}
