import { DeleteOutlined, WarningAmberOutlined } from "@mui/icons-material";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  discardAction?: boolean;
  paperClassName?: string;
  confirmVariant?: "contained" | "outlined";
  confirmColor?: "primary" | "error" | "warning" | "success";
}

function ConfirmDialog({
  open,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  confirmColor = "error",
  discardAction = false,
  paperClassName,
  confirmVariant,
}: ConfirmDialogProps) {
  const isDestructive = discardAction || confirmColor === "error";
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      maxWidth="xs"
      fullWidth
      slotProps={{ paper: { className: [isDestructive ? "pos-destructive-confirm-dialog" : undefined, paperClassName].filter(Boolean).join(" ") || undefined } }}
    >
      <DialogTitle>
        {isDestructive && <WarningAmberOutlined aria-hidden="true" fontSize="small" />}
        <span>{title}</span>
      </DialogTitle>

      <DialogContent>
        <DialogContentText>
          {message}
        </DialogContentText>
      </DialogContent>

      <DialogActions>
        <Button
          onClick={onCancel}
          color="inherit"
        >
          {cancelText}
        </Button>

        <Button
          onClick={onConfirm}
          color={isDestructive ? "error" : confirmColor}
          variant={confirmVariant ?? (isDestructive ? "outlined" : "contained")}
          startIcon={discardAction ? <DeleteOutlined aria-hidden="true" /> : undefined}
        >
          {confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default ConfirmDialog;