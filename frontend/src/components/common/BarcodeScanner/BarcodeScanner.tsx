
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Paper,
  Typography,
  TextField,
} from "@mui/material";

import {
  CameraAltOutlined,
  CloseOutlined,
  KeyboardOutlined,
  QrCodeScannerOutlined,
} from "@mui/icons-material";

import {
  BrowserMultiFormatReader,
  type IScannerControls,
} from "@zxing/browser";

import {
  BarcodeFormat,
  DecodeHintType,
} from "@zxing/library";

export interface BarcodeScannerProps {
  language?: "EN" | "SI";
  onScan: (barcode: string) => void | Promise<void>;
  label?: string;
  submitLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  enableCamera?: boolean;
  maxLength?: number;
  duplicateDelayMs?: number;
  compact?: boolean;
  cameraFirst?: boolean;
}

const SUPPORTED_FORMATS = [
  BarcodeFormat.CODE_128,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.QR_CODE,
];

function BarcodeScanner({
  onScan,
  language = "EN",
  label = "Scan Barcode",
  submitLabel = "Add",
  placeholder = "Scan or enter barcode...",
  disabled = false,
  autoFocus = true,
  enableCamera = true,
  maxLength = 100,
  duplicateDelayMs = 1000,
  compact = false,
  cameraFirst = false,
}: BarcodeScannerProps) {
  const translations:Record<string,string>={"Camera":"කැමරාව","Camera Barcode Scanner":"කැමරාවෙන් බාර්කෝඩ් ස්කෑන් කිරීම","Close camera":"කැමරාව වසන්න","Position the barcode inside the camera view.":"බාර්කෝඩ් එක කැමරාවට පෙන්වන්න.","Please enter or scan a barcode.":"බාර්කෝඩ් එක ඇතුළත් කරන්න හෝ ස්කෑන් කරන්න.","Unable to process barcode.":"බාර්කෝඩ් එක කියවිය නොහැක.","Unable to start camera scanner.":"කැමරාව ක්‍රියාත්මක කළ නොහැක.","Supports USB/Bluetooth scanners and manual entry. Press Enter to search.":"USB/Bluetooth ස්කෑනර් භාවිතා කරන්න හෝ අංකය ඇතුළත් කර Enter ඔබන්න.","Scan using USB/Bluetooth or enter the barcode manually.":"USB/Bluetooth ස්කෑනරයක් භාවිතා කරන්න හෝ බාර්කෝඩ් එක ඇතුළත් කරන්න."};
  const t=(v:string)=>language==="SI"?translations[v]??v:v;
  const [value, setValue] = useState("");
  const [manualOpen, setManualOpen] = useState(!cameraFirst);
  const [error, setError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const controlsRef = useRef<IScannerControls | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);

  const busyRef = useRef(false);
  const activeRef = useRef(false);
  const lastScanRef = useRef({
    value: "",
    time: 0,
  });

  const cameraSupported =
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof navigator !== "undefined" &&
    "mediaDevices" in navigator;

  const stopCamera = () => {
    activeRef.current = false;

    controlsRef.current?.stop();
    controlsRef.current = null;

    readerRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraOpen(false);
    setCameraStarting(false);
  };

  const submitBarcode = async (rawValue: string) => {
    const barcode = rawValue.trim();

    if (disabled || busyRef.current) {
      return false;
    }

    if (!barcode) {
      setError(t("Please enter or scan a barcode."));
      return false;
    }

    if (barcode.length > maxLength) {
      setError(language==="SI"?`බාර්කෝඩ් එක අක්ෂර ${maxLength} ඉක්මවිය නොහැක.`:`Barcode cannot exceed ${maxLength} characters.`);
      return false;
    }

    const now = Date.now();
    const last = lastScanRef.current;

    if (
      last.value === barcode &&
      now - last.time < duplicateDelayMs
    ) {
      return false;
    }

    busyRef.current = true;
    setSubmitting(true);
    setError("");

    try {
      await onScan(barcode);

      lastScanRef.current = {
        value: barcode,
        time: Date.now(),
      };

      setValue("");
      inputRef.current?.focus();

      return true;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Unable to process barcode.")
      );

      return false;
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitBarcode(value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setValue("");
      setError("");
    }
  };

  const startCamera = async () => {
    if (!cameraSupported || disabled || cameraOpen || activeRef.current) {
      return;
    }

    setError("");
    setCameraOpen(true);
    setCameraStarting(true);
    activeRef.current = true;

    // Allow React to mount the video element.
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });

    const video = videoRef.current;

    if (!video || !activeRef.current) {
      return;
    }

    try {
      const hints = new Map();

      hints.set(
        DecodeHintType.POSSIBLE_FORMATS,
        SUPPORTED_FORMATS
      );

      hints.set(
        DecodeHintType.TRY_HARDER,
        true
      );

      const reader = new BrowserMultiFormatReader(
        hints,
        {
          delayBetweenScanAttempts: 100,
          delayBetweenScanSuccess: 300,
        }
      );

      readerRef.current = reader;

      const controls =
        await reader.decodeFromConstraints(
          {
            audio: false,
            video: {
              facingMode: {
                ideal: "environment",
              },
            },
          },
          video,
          (result) => {
            if (!result || !activeRef.current) {
              return;
            }

            const barcode = result.getText();

            void (async () => {
              const success =
                await submitBarcode(barcode);

              if (success && activeRef.current) {
                stopCamera();
              }
            })();
          }
        );

      if (!activeRef.current) {
        controls.stop();
        return;
      }

      controlsRef.current = controls;
      setCameraStarting(false);
    } catch (err) {
      stopCamera();
      if (cameraFirst) setManualOpen(true);

      setError(
        err instanceof Error
          ? err.message
          : t("Unable to start camera scanner.")
      );
    }
  };

  const autoStart = useEffectEvent(() => {
    if (cameraSupported) void startCamera();
    else {
      setError(language === "SI" ? "කැමරාව භාවිත කළ නොහැක. බාර්කෝඩ් අංකය ඇතුළත් කරන්න." : "Camera unavailable. Enter the barcode manually.");
      setManualOpen(true);
    }
  });
  useEffect(() => {
    const frame = cameraFirst ? requestAnimationFrame(() => autoStart()) : undefined;
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      activeRef.current = false;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [cameraFirst]);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      {cameraFirst && <Button variant="outlined" startIcon={<KeyboardOutlined />} sx={{order:2,alignSelf:"flex-start"}} onClick={() => setManualOpen(v => !v)}>{language === "SI" ? "බාර්කෝඩ් අංකය ඇතුළත් කරන්න" : "Enter barcode manually"}</Button>}
      {(!cameraFirst || manualOpen || !cameraOpen) && <Paper
        variant={compact ? "elevation" : "outlined"}
        elevation={0}
        sx={{ p: compact ? 0 : 2, borderRadius: 2, bgcolor: "transparent", order: cameraFirst ? 3 : 0 }}
      >
        <Box
          component="form"
          onSubmit={handleSubmit}
          sx={{
            display: "flex",
            gap: compact ? 1.5 : 1,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <TextField
            inputRef={inputRef}
            label={compact ? undefined : label}
            placeholder={placeholder}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError("");
            }}
            onKeyDown={handleKeyDown}
            disabled={disabled || submitting}
            autoFocus={autoFocus}
            size={compact ? "medium" : "small"}
            sx={{
              flex: 1,
              minWidth: 200,
              ...(compact && {
                "& .MuiOutlinedInput-root": { height: 46 },
                "& .MuiOutlinedInput-input": { py: 0, height: "100%", boxSizing: "border-box" },
              }),
            }}
            slotProps={{
              htmlInput: {
                maxLength,
                autoComplete: "off",
              },
            }}
          />

          <Button
            type="submit"
            variant="contained"
            disabled={disabled || submitting}
            startIcon={
              submitting ? (
                <CircularProgress
                  size={16}
                  color="inherit"
                />
              ) : (
                <KeyboardOutlined />
              )
            }
            sx={{
              height: compact ? 46 : 40,
              whiteSpace: "nowrap",
              ...(compact && {
                bgcolor: "#007b15",
                color: "#fff",
                fontWeight: 750,
                fontSize: 12,
                borderRadius: "9px",
                textTransform: "none",
                px: 2,
                boxShadow: "0 2px 5px #1e293b14",
                "&:hover": { bgcolor: "#006312", boxShadow: "0 3px 9px #1e293b1f" },
                "&.Mui-disabled": { bgcolor: "#cce6d1" },
              }),
            }}
          >
            {submitLabel}
          </Button>

          {enableCamera && (
            <Button
              variant="outlined"
              startIcon={<CameraAltOutlined />}
              disabled={
                disabled ||
                submitting ||
                cameraOpen ||
                !cameraSupported
              }
              onClick={() => void startCamera()}
              sx={{
                height: compact ? 46 : 40,
                whiteSpace: "nowrap",
                ...(compact && {
                  borderColor: "#9ee6b1",
                  bgcolor: "#e4fae9",
                  color: "#007b15",
                  fontWeight: 750,
                  fontSize: 12,
                  borderRadius: "9px",
                  textTransform: "none",
                  px: 2,
                  "&:hover": { borderColor: "#65cb81", bgcolor: "#d1f5dc" },
                }),
              }}
            >
              {t("Camera")}
            </Button>
          )}
        </Box>

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            display: "block",
            mt: compact ? 1.5 : 1,
          }}
        >
          {compact ? t("Supports USB/Bluetooth scanners and manual entry. Press Enter to search.") : t("Scan using USB/Bluetooth or enter the barcode manually.")}
        </Typography>
      </Paper>}

      {error && (
        <Alert
          severity="error"
          sx={{order:cameraFirst ? 1 : 0}}
          onClose={() => setError("")}
        >
          {error}
        </Alert>
      )}

      {cameraOpen && (
        <Paper
          variant="outlined"
          sx={{
            p: cameraFirst ? 0 : 2,
            borderRadius: 2,
            border: cameraFirst ? 0 : undefined,
            order: cameraFirst ? -1 : 0,
          }}
        >
          {!cameraFirst && <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              mb: 1,
            }}
          >
            <Typography sx={{ fontWeight: 600 }}>
              {t("Camera Barcode Scanner")}
            </Typography>

            <IconButton
              onClick={stopCamera}
              aria-label={t("Close camera")}
            >
              <CloseOutlined />
            </IconButton>
          </Box>}

          <Box
            sx={{
              position: "relative",
              bgcolor: "#111",
              borderRadius: 2,
              overflow: "hidden",
            }}
          >
            <Box
              component="video"
              ref={videoRef}
              autoPlay
              muted
              playsInline
              sx={{
                display: "block",
                width: "100%",
                maxHeight: 360,
                objectFit: "contain",
              }}
            />

            {cameraStarting && (
              <Box
                sx={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  bgcolor: "rgba(0,0,0,0.5)",
                }}
              >
                <CircularProgress
                  sx={{ color: "#fff" }}
                />
              </Box>
            )}

            <QrCodeScannerOutlined
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                color: "rgba(255,255,255,0.6)",
                fontSize: 90,
                pointerEvents: "none",
              }}
            />
          </Box>

          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: "block", mt: 1 }}
          >
            {t("Position the barcode inside the camera view.")}
          </Typography>
          {cameraFirst && <Button variant="outlined" onClick={stopCamera} sx={{mt:1}}>{t("Close camera")}</Button>}
        </Paper>
      )}
    </Box>
  );
}

export default BarcodeScanner;
