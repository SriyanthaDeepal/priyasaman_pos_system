
import { useState } from "react";
import type { ReactNode } from "react";
import type { ReceiptPrinterSettings } from "../../../modules/settings/receiptPrinter";
import { printDocument, type PrintPaperSize, type PrintOrientation } from "./printDocument";
export type { PrintPaperSize, PrintOrientation } from "./printDocument";

import {
  Button,
  CircularProgress,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
} from "@mui/material";

import {
  PrintOutlined,
  ReceiptLongOutlined,
  DescriptionOutlined,
  KeyboardArrowDownOutlined,
} from "@mui/icons-material";

export interface PrintButtonProps {
  content: ReactNode;
  receiptPrinter?: ReceiptPrinterSettings;
  documentTitle?: string;
  label?: string;
  paperSize?: PrintPaperSize;
  orientation?: PrintOrientation;
  showPaperMenu?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onPrint?: () => void;
  onError?: (error: Error) => void;
}

function PrintButton({
  content,
  receiptPrinter,
  documentTitle = "Priyasaman POS",
  label = "Print",
  paperSize = "A4",
  orientation = "portrait",
  showPaperMenu = true,
  disabled = false,
  loading = false,
  onPrint,
  onError,
}: PrintButtonProps) {
  const [anchorEl, setAnchorEl] =
    useState<HTMLElement | null>(null);

  const [printing, setPrinting] =
    useState(false);

  const menuOpen = Boolean(anchorEl);

  const handleMenuOpen = (
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handlePrint = async (
    selectedPaperSize: PrintPaperSize
  ) => {
    handleMenuClose();

    if (printing || loading || disabled) {
      return;
    }

    setPrinting(true);
    try {
      await printDocument({content,receiptPrinter,documentTitle,paperSize:selectedPaperSize,orientation});
      onPrint?.();
    } catch (error) {
      onError?.(
        error instanceof Error
          ? error
          : new Error("Printing failed.")
      );
    } finally {
      setPrinting(false);
    }
  };

  return (
    <>
      <Button
        variant="contained"
        startIcon={
          printing || loading ? (
            <CircularProgress
              size={18}
              color="inherit"
            />
          ) : (
            <PrintOutlined />
          )
        }
        endIcon={
          showPaperMenu ? (
            <KeyboardArrowDownOutlined />
          ) : undefined
        }
        disabled={
          disabled || loading || printing
        }
        onClick={
          showPaperMenu
            ? handleMenuOpen
            : () => void handlePrint(paperSize)
        }
      >
        {printing ? "Preparing..." : label}
      </Button>

      <Menu
        anchorEl={anchorEl}
        open={menuOpen}
        onClose={handleMenuClose}
      >
        <MenuItem
          onClick={() =>
            void handlePrint("58mm")
          }
        >
          <ListItemIcon>
            <ReceiptLongOutlined fontSize="small" />
          </ListItemIcon>

          <ListItemText>
            Thermal Receipt — 58mm
          </ListItemText>
        </MenuItem>

        <MenuItem
          onClick={() =>
            void handlePrint("80mm")
          }
        >
          <ListItemIcon>
            <ReceiptLongOutlined fontSize="small" />
          </ListItemIcon>

          <ListItemText>
            Thermal Receipt — 80mm
          </ListItemText>
        </MenuItem>

        <MenuItem
          onClick={() =>
            void handlePrint("A4")
          }
        >
          <ListItemIcon>
            <DescriptionOutlined fontSize="small" />
          </ListItemIcon>

          <ListItemText>
            A4 Document
          </ListItemText>
        </MenuItem>
      </Menu>
    </>
  );
}

export default PrintButton;
