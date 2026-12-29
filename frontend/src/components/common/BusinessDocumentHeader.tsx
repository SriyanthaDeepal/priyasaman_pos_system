import { useState } from "react";
import type { ReceiptBusiness } from "./ReceiptPreview/receipt-preview-models";

export default function BusinessDocumentHeader({ business, language, compact = false, showLogo = true, receiptSizing = false }: {
  business: ReceiptBusiness;
  language: "EN" | "SI";
  compact?: boolean;
  showLogo?: boolean;
  receiptSizing?: boolean;
}) {
  const [failedLogo, setFailedLogo] = useState<string>();
  const logo = showLogo && business.logoUrl !== failedLogo ? business.logoUrl : undefined;
  const si = language === "SI";
  return <div className="business-document-header" style={{ textAlign: "center", overflowWrap: "anywhere", marginBottom: 4 }}>
    {logo ? <img src={logo} alt={business.name} onError={() => setFailedLogo(logo)}
      style={{ display: "block", margin: "0 auto 4px", maxWidth: receiptSizing ? (compact ? "min(100%, calc(90% + 2px))" : "min(100%, calc(56mm + 2px))") : (compact ? "90%" : "min(100%, 56mm)"), maxHeight: receiptSizing ? (compact ? "calc(18mm + 2px)" : "calc(22mm + 2px)") : (compact ? "18mm" : "22mm"), objectFit: "contain" }} />
      : <strong style={{ display: "block", fontSize: (compact ? 15 : 18) + (receiptSizing ? 2 : 0) }}>{business.name}</strong>}
    <div style={{ fontSize: (compact ? 10 : 12) + (receiptSizing ? 2 : 0), lineHeight: 1.35, fontWeight: 400 }}>
      {business.address && <div style={{ whiteSpace: "pre-line" }}>{business.address}</div>}
      {business.phone && <div>{si ? "දුරකථන" : "Tel."} {business.phone}</div>}
      {business.email && <div>{business.email}</div>}
      {business.website && <div>{business.website}</div>}
      {business.taxRegistrationNumber && <div>{si ? "බදු ලියාපදිංචි අංකය" : "Tax registration"} {business.taxRegistrationNumber}</div>}
    </div>
  </div>;
}
