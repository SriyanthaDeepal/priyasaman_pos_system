import { useId, type ReactNode } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { Close, ReceiptLongOutlined } from "@mui/icons-material";
import PrintButton from "./PrintButton";
import type { ReceiptPrinterSettings } from "../../../modules/settings/receiptPrinter";
import { isBrowserDirect } from "../../../modules/settings/browserReceiptPrinter";

export default function ReceiptPrintDialog({ title, documentTitle, language, content, printContent = content, receiptPrinter, onClose, onPrintError, className }: {
  title: string; documentTitle: string; language: "EN" | "SI"; content: ReactNode; printContent?: ReactNode;
  receiptPrinter?: ReceiptPrinterSettings;
  onClose: () => void; onPrintError: (message: string) => void; className?: string;
}) {
  const titleId = useId();
  const si = language === "SI";
  const closeLabel = si ? "වසන්න" : "Close";
  return <Dialog open className={className} onClose={onClose} fullWidth maxWidth="xs" scroll="paper" aria-labelledby={titleId}
    slotProps={{ paper: { className: "pos-dialog" } }}>
    <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.5, fontSize: 18, fontWeight: 700 }}>
      <ReceiptLongOutlined color="success" aria-hidden="true" />
      <span>{title}</span>
      <IconButton aria-label={closeLabel} onClick={onClose} sx={{ ml: "auto", border: "1px solid #cfdfd4", borderRadius: 2, bgcolor: "white" }}>
        <Close fontSize="small" />
      </IconButton>
    </DialogTitle>
    <DialogContent dividers tabIndex={0} role="region" aria-labelledby={titleId}
      sx={{ height: "min(520px, 68dvh)", minHeight: 0, overflow: "auto", overscrollBehavior: "contain", scrollbarWidth: "thin",
        bgcolor: "#f5f8f7", px: { xs: 1.5, sm: 2.5 }, py: 2,
        "& > .MuiPaper-root": { minHeight: "100%", boxSizing: "border-box", border: "1px solid #dce5e2", borderRadius: 1, boxShadow: "0 2px 8px #1322380c" } }}>
      {content}
    </DialogContent>
    <DialogActions sx={{ px: 2, py: 1.5 }}>
      <Button variant="outlined" onClick={onClose}>{closeLabel}</Button>
      {!window.posPrinter && receiptPrinter && isBrowserDirect(receiptPrinter.connection) && <PrintButton content={printContent} documentTitle={documentTitle} paperSize={receiptPrinter.paperSize}
        receiptPrinter={{...receiptPrinter, connection:"System printer"}} showPaperMenu={false} label={si ? "පද්ධති මුද්‍රණය" : "System print"} onError={error => onPrintError(error.message)} />}
      <PrintButton content={printContent} documentTitle={documentTitle} paperSize={receiptPrinter?.paperSize ?? "80mm"} receiptPrinter={receiptPrinter}
        showPaperMenu={false} label={si ? "මුද්‍රණය කරන්න" : "Print"}
        onError={error => onPrintError(error.message)} />
    </DialogActions>
  </Dialog>;
}
