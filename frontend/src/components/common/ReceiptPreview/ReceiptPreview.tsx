import BusinessDocumentHeader from "../BusinessDocumentHeader";

import { useLayoutEffect, useRef } from "react";

import JsBarcode from "jsbarcode";

import {
  Box,
  Divider,
  Paper,
  Typography,
} from "@mui/material";

import type {
  ReceiptData,
  ReceiptPaperSize,
} from "./receipt-preview-models";

import {
  calculateReceiptTotals,
  formatReceiptDate,
  formatReceiptMoney,
  RECEIPT_PAYMENT_LABELS,
  roundReceiptMoney,
} from "./receipt-preview.utils";

export interface ReceiptPreviewProps {
  data: ReceiptData;
  language?: "EN" | "SI";

  paperSize?: ReceiptPaperSize;
  currencySymbol?: string;

  showLogo?: boolean;
  showBarcode?: boolean;
  showCustomer?: boolean;
  showItemDiscounts?: boolean;
  showPaymentReferences?: boolean;

  className?: string;
}

const sinhalaLabels: Record<string, string> = {
  "SALES RECEIPT": "විකුණුම් බිල්පත",
  Receipt: "බිල් අංකය",
  "Receipt barcode": "බිල්පතේ තීරු කේතය",
  Date: "දිනය",
  Cashier: "මුදල් අයකැමි",
  Customer: "පාරිභෝගිකයා",
  Tel: "දුරකථන අංකය",
  "Tax Reg": "බදු ලියාපදිංචි අංකය",
  SKU: "භාණ්ඩ කේතය",
  Discount: "වට්ටම",
  Subtotal: "උප එකතුව",
  "Item Discounts": "භාණ්ඩ වට්ටම්",
  "Bill Discount": "බිල්පත් වට්ටම",
  Tax: "බදු",
  "Tax (Not Applied)": "බදු (අදාළ නැත)",
  Included: "ඇතුළත්",
  TOTAL: "මුළු එකතුව",
  "Exchange Credit": "භාණ්ඩ මාරුවේ බැර මුදල",
  "Returned Items": "ආපසු දුන් භාණ්ඩ",
  "Returned": "ආපසු භාරගත්",
  "Replacement Items": "මාරුවට ලබා දුන් භාණ්ඩ",
  PAYMENTS: "ගෙවීම්",
  Cash: "මුදල්",
  Card: "කාඩ්පත",
  "Bank Transfer": "බැංකු මාරුව",
  "QR Payment": "QR ගෙවීම",
  Ref: "යොමු අංකය",
  "Amount Received": "ලැබුණු මුදල",
  "Balance Due": "ගෙවීමට ඇති ශේෂය",
  "Excess Amount": "වැඩිපුර ලැබුණු මුදල",
  "Cash Change": "ඉතිරි මුදල",
  "Thank you for shopping!": "ඔබගේ මිලදී ගැනීමට ස්තූතියි!",
};

function ReceiptBarcode({
  value,
  label,
  ariaLabel,
}: {
  value: string;
  label: string;
  ariaLabel: string;
}) {
  const barcodeRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    if (!barcodeRef.current || !value.trim()) {
      return;
    }

    try {
      JsBarcode(barcodeRef.current, value, {
        format: "CODE128",
        width: 1.4,
        height: 42,
        displayValue: false,
        margin: 14,
        background: "#ffffff",
        lineColor: "#000000",
      });
    } catch {
      // Receipt numbers may contain unsupported
      // characters; hide the invalid barcode.
      barcodeRef.current?.replaceChildren();
    }
  }, [value]);

  if (!value.trim()) return null;

  return (
    <Box
      sx={{
        mt: 2,
        textAlign: "center",
        overflow: "hidden",
      }}
    >
      <svg
        ref={barcodeRef}
        role="img"
        aria-label={ariaLabel}
        style={{
          maxWidth: "100%",
          height: "auto",
        }}
      />

      <Typography
        sx={{
          fontSize: "12px",
          mt: 0.5,
          overflowWrap: "anywhere",
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}

function ReceiptPreview({
  data,
  language = "EN",
  paperSize = "80mm",
  currencySymbol = "Rs.",
  showLogo = true,
  showBarcode = true,
  showCustomer = true,
  showItemDiscounts = true,
  showPaymentReferences = true,
  className,
}: ReceiptPreviewProps) {
  const t = (label: string) => language === "SI" ? sinhalaLabels[label] ?? label : label;
  const quantityLabel = (quantity: number, unit?: string) => {
    if (!unit) return String(quantity);
    return language === "SI" ? `${unit} ${quantity}` : `${quantity} ${unit}`;
  };
  const totals = data.postedTotals ?? calculateReceiptTotals(data);

  const isA4 = paperSize === "a4";

  const receiptWidth =
    paperSize === "58mm"
      ? "58mm"
      : paperSize === "80mm"
        ? "80mm"
        : "210mm";

  const money = (amount: number) =>
    formatReceiptMoney(
      amount,
      currencySymbol
    );

  const fontSize =
    paperSize === "58mm"
      ? "12px"
      : isA4
        ? "15px"
        : "13px";

  const row = (
    label: string,
    amount: number,
    bold = false
  ) => (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        gap: 1,
        py: 0.25,
      }}
    >
      <Typography
        sx={{
          fontSize,
          fontWeight: bold ? 700 : 400,
        }}
      >
        {t(label)}
      </Typography>

      <Typography
        sx={{
          fontSize,
          fontWeight: bold ? 700 : 400,
          textAlign: "right",
          whiteSpace: "nowrap",
        }}
      >
        {money(amount)}
      </Typography>
    </Box>
  );

  return (
    <Paper
      className={className}
      lang={language === "SI" ? "si" : "en"}
      elevation={0}
      square
      sx={{
        width: receiptWidth,
        maxWidth: "100%",
        mx: "auto",
        p: isA4 ? "16mm" : "3mm",
        boxSizing: "border-box",
        bgcolor: "#ffffff",
        color: "#000000",
        fontFamily:
          language === "SI" ? '"Noto Sans Sinhala", "Nirmala UI", sans-serif' : '"Courier New", monospace',
        overflowWrap: "anywhere",
        "& .MuiTypography-root": {
          fontFamily: "inherit",
          color: "#000000",
        },
      }}
    >
      <Box sx={{ textAlign: "center" }}>
        <BusinessDocumentHeader business={data.business} language={language} compact={!isA4} showLogo={showLogo} receiptSizing />

        <Typography
          sx={{
            fontSize,
            fontWeight: 700,
            mt: 1,
          }}
        >
          {t("SALES RECEIPT")}
        </Typography>
      </Box>

      <Divider
        sx={{
          borderColor: "#000",
          borderStyle: "dashed",
          my: 1.5,
        }}
      />

      <Box sx={{ mb: 1 }}>
        <Typography sx={{ fontSize }}>
          {t("Receipt")}: {data.receiptNumber}
        </Typography>

        <Typography sx={{ fontSize }}>
          {t("Date")}: {formatReceiptDate(data.issuedAt, language)}
        </Typography>

        {data.cashier && (
          <Typography sx={{ fontSize }}>
            {t("Cashier")}: {data.cashier}
          </Typography>
        )}

        {showCustomer && data.customerName && (
          <Typography sx={{ fontSize }}>
            {t("Customer")}: {data.customerName}
          </Typography>
        )}
      </Box>

      <Divider
        sx={{
          borderColor: "#000",
          borderStyle: "dashed",
          my: 1,
        }}
      />

      {Boolean(data.returnedItems?.length) && <Box sx={{ mb: 1.5 }}>
        <Typography sx={{ fontSize, fontWeight: 700, mb: 0.5 }}>{t("Returned Items")}</Typography>
        {data.returnedItems?.map(item => (
          <Box key={item.id} sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto auto", alignItems: "center", gap: 1, py: 0.6, borderBottom: "1px solid #e1e5e9", breakInside: "avoid" }}>
            <Box>
              <Typography sx={{ fontSize }}>{item.name}</Typography>
              <Box sx={{ color: "#b42318", fontSize: `calc(${fontSize} - 1px)`, fontWeight: 700 }}>
                {t("Returned")} {item.quantity} / {item.originalQuantity}
              </Box>
            </Box>
            <Typography sx={{ fontSize, whiteSpace: "nowrap" }}>{quantityLabel(item.originalQuantity, item.unitLabel)}</Typography>
            <Box sx={{ textAlign: "right", whiteSpace: "nowrap" }}>
              <Typography sx={{ fontSize }}>{money(item.originalTotal)}</Typography>
              <Box component="s" sx={{ color: "#667085", fontSize: `calc(${fontSize} - 1px)` }}>− {money(item.returnAmount)}</Box>
            </Box>
          </Box>
        ))}
      </Box>}

      <Box>
        {Boolean(data.returnedItems?.length) && <Typography sx={{ fontSize, fontWeight: 700, mb: 0.5 }}>{t("Replacement Items")}</Typography>}
        {data.items.map((item) => {
          const lineTotal = roundReceiptMoney(
            Math.max(0, item.quantity) *
              Math.max(0, item.unitPrice)
          );

          const discount = Math.min(
            lineTotal,
            Math.max(
              0,
              item.discountAmount ?? 0
            )
          );

          const netLine = roundReceiptMoney(
            lineTotal - discount
          );

          return (
            <Box
              key={item.id}
              sx={{
                mb: 1.25,
                breakInside: "avoid",
              }}
            >
              <Typography
                sx={{
                  fontSize,
                  fontWeight: 600,
                }}
              >
                {item.name}
              </Typography>

              {item.sku && (
                <Typography
                  sx={{
                    fontSize: "11px",
                    color: "#444 !important",
                  }}
                >
                  {t("SKU")}: {item.sku}
                </Typography>
              )}

              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 1,
                }}
              >
                <Typography sx={{ fontSize }}>
                  {quantityLabel(item.quantity, item.unitLabel)} ×{" "}
                  {money(item.unitPrice)}
                </Typography>

                <Typography
                  sx={{
                    fontSize,
                    textAlign: "right",
                  }}
                >
                  {money(item.postedTotal ?? netLine)}
                </Typography>
              </Box>

              {showItemDiscounts &&
                discount > 0 && (
                  <Typography
                    sx={{
                      fontSize: "11px",
                    }}
                  >
                    {t("Discount")}: -{money(discount)}
                  </Typography>
                )}
            </Box>
          );
        })}
      </Box>

      <Divider
        sx={{
          borderColor: "#000",
          borderStyle: "dashed",
          my: 1.5,
        }}
      />

      {row("Subtotal", totals.subtotal)}

      {totals.itemDiscount > 0 &&
        row(
          "Item Discounts",
          -totals.itemDiscount
        )}

      {totals.billDiscount > 0 &&
        row(
          "Bill Discount",
          -totals.billDiscount
        )}

      {row(
        data.postedTotals
          ? "Tax"
          : data.taxMode === "none"
          ? "Tax (Not Applied)"
          : `${t("Tax")} (${data.taxRate}%)${
              data.taxMode === "inclusive"
                ? ` ${t("Included")}`
                : ""
            }`,
        totals.taxAmount
      )}

      <Divider
        sx={{
          borderColor: "#000",
          my: 1,
        }}
      />

      {row("TOTAL", totals.total, true)}
      {Boolean(data.exchangeCredit) && row("Exchange Credit", -Number(data.exchangeCredit))}

      <Divider
        sx={{
          borderColor: "#000",
          borderStyle: "dashed",
          my: 1.5,
        }}
      />

      <Typography
        sx={{
          fontSize,
          fontWeight: 700,
          mb: 1,
        }}
      >
        {t("PAYMENTS")}
      </Typography>

      {data.payments.map((payment) => (
        <Box
          key={payment.id}
          sx={{ mb: 1 }}
        >
          {row(
            RECEIPT_PAYMENT_LABELS[
              payment.method
            ],
            payment.amount
          )}

          {showPaymentReferences &&
            payment.reference && (
              <Typography
                sx={{
                  fontSize: "11px",
                  overflowWrap: "anywhere",
                }}
              >
                {t("Ref")}: {payment.reference}
              </Typography>
            )}
        </Box>
      ))}

      {row(
        "Amount Received",
        totals.amountReceived
      )}

      {totals.balanceDue > 0 &&
        row(
          "Balance Due",
          totals.balanceDue
        )}

      {totals.excessAmount > 0 &&
        row(
          "Excess Amount",
          totals.excessAmount
        )}

      {totals.cashChange > 0 &&
        row(
          "Cash Change",
          totals.cashChange
        )}

      <Divider
        sx={{
          borderColor: "#000",
          borderStyle: "dashed",
          my: 1.5,
        }}
      />

      {showBarcode && (
        <ReceiptBarcode
          value={data.barcodeValue ?? data.receiptNumber}
          label={data.receiptNumber}
          ariaLabel={`${t("Receipt barcode")} ${data.receiptNumber}`}
        />
      )}

      <Box
        sx={{
          textAlign: "center",
          mt: 2,
        }}
      >
        <Typography
          sx={{
            fontSize,
            fontWeight: 700,
          }}
        >
          {t("Thank you for shopping!")}
        </Typography>

        {data.footerMessage && (
          <Typography
            sx={{
              fontSize,
              mt: 0.5,
              whiteSpace: "pre-line",
            }}
          >
            {data.footerMessage}
          </Typography>
        )}
      </Box>
    </Paper>
  );
}

export default ReceiptPreview;
