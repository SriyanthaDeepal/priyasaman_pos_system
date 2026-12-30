import AppSnackbar from "./AppSnackbar/AppSnackbar";
import type { AlertColor } from "@mui/material";

type FeedbackSnackbarProps = {
  open: boolean;
  message: string;
  severity?: AlertColor;
  onClose: () => void;
};

// Some legacy callers pass both successes and errors through this message channel
// without severity. Use neutral inline feedback rather than a green success toast.
export default function FeedbackSnackbar({open,message,severity="info",onClose}: FeedbackSnackbarProps) {
  return <AppSnackbar open={open} message={message} severity={severity} autoHideDuration={6000} onClose={onClose}/>;
}
