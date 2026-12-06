import BusinessDocumentHeader from "../../components/common/BusinessDocumentHeader";
import { documentBusiness } from "../settings/businessProfile";
import { useRef, useState } from "react";
import { PictureAsPdfOutlined, PrintOutlined } from "@mui/icons-material";
import { Paper } from "@mui/material";
import ReceiptPrintDialog from "../../components/common/PrintButton/ReceiptPrintDialog";
import { requestMessage } from "../../retailApi";

type OrderDocument = {
  id: string; supplier: string; warehouse: string; date: string; expected: string; status: string;
  lines: { productId: string; name: string; qty: number; receivedQty?: number; unitPrice: number }[];
  billedTotal?: number;
  outstanding?: number;
};

export default function PurchaseOrderActions({ order, language, businessName, t, money, dateLabel, onError }: {
  order: OrderDocument; language: "EN" | "SI"; businessName: string; t: (key: string) => string;
  money: (value: number) => string; dateLabel: (date: string) => string; onError: (message: string) => void;
}) {
  const exportRef = useRef<HTMLDivElement>(null);
  const exporting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const businessLabel = language === "SI" && businessName === "Priyasaman POS" ? "ප්‍රියසමන් වෙළඳසැල" : businessName;
  const business = documentBusiness(businessLabel);
  const pageSize = 15;
  const pages = Array.from({ length: Math.max(1, Math.ceil(order.lines.length / pageSize)) }, (_, index) =>
    order.lines.slice(index * pageSize, (index + 1) * pageSize));
  const content = <>
    <style>{`
      .purchase-document-page { box-sizing: border-box; padding: 5mm 4mm; background: #fff; color: #17263b; font: 12px/1.5 "Noto Sans Sinhala", "Nirmala UI", Arial, sans-serif; }
      .purchase-document-page:not(:last-child) { break-after: page; }
      .purchase-document-page h1, .purchase-document-page p { margin: 0; }
      .purchase-document-page h1 { margin-top: 4px; color: #08682c; font-size: 22px; }
      .purchase-document-page header { border-bottom: 2px solid #08783a; padding-bottom: 10px; }
      .purchase-document-page dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 12px; margin: 13px 0; }
      .purchase-document-page dd { margin: 0; font-weight: 600; }
      .purchase-document-page table { width: 100%; border-collapse: collapse; text-align: left; }
      .purchase-document-page th, .purchase-document-page td { border-bottom: 1px solid #dfe7e4; padding: 7px 5px; overflow-wrap: anywhere; }
      .purchase-document-page th { background: #eef6f0; }
      .purchase-document-page th:nth-child(n+3), .purchase-document-page td:nth-child(n+3) { text-align: right; }
      .purchase-document-page tr { break-inside: avoid; }
      .purchase-document-page footer { margin-top: 12px; text-align: right; }
    `}</style>
    {pages.map((lines, index) => <section key={index} className="purchase-document-page" lang={language === "SI" ? "si" : "en"}>
      <header><BusinessDocumentHeader business={business} language={language} /><h1>{t("Purchase Order")} · {order.id}</h1></header>
      <dl>
        <dt>{t("Supplier")}</dt><dd>{order.supplier}</dd>
        <dt>{t("Warehouse")}</dt><dd>{order.warehouse}</dd>
        <dt>{t("Date")}</dt><dd>{dateLabel(order.date)}</dd>
        <dt>{t("Expected Date")}</dt><dd>{order.expected ? dateLabel(order.expected) : "—"}</dd>
        <dt>{t("Order Status")}</dt><dd>{t(order.status)}</dd>
      </dl>
      <table><thead><tr><th scope="col">#</th><th scope="col">{t("Product")}</th><th scope="col">{t("Ordered")}</th><th scope="col">{t("Received")}</th><th scope="col">{t("Unit Price")}</th></tr></thead>
        <tbody>{lines.map((line, row) => <tr key={line.productId}><td>{index * pageSize + row + 1}</td><td>{line.name}</td><td>{line.qty}</td><td>{line.receivedQty ?? 0}</td><td>{(line.receivedQty ?? 0) > 0 ? money(line.unitPrice) : "—"}</td></tr>)}</tbody>
      </table>
      {index === pages.length - 1 && order.billedTotal !== undefined && <footer>
        <p>{t("Total Bill")} · <strong>{money(order.billedTotal)}</strong></p>
        <p>{t("Remaining Balance")} · <strong>{money(order.outstanding ?? 0)}</strong></p>
      </footer>}
      {pages.length > 1 && <footer>{index + 1} / {pages.length}</footer>}
    </section>)}
  </>;

  const thermalContent = <article className="purchase-thermal" lang={language === "SI" ? "si" : "en"}>
    <style>{`
      .purchase-thermal { padding: 0 3mm; color: #000; font: 11px/1.45 "Noto Sans Sinhala", "Nirmala UI", Arial, sans-serif; overflow-wrap: anywhere; }
      .purchase-thermal h1, .purchase-thermal p { margin: 0; }
      .purchase-thermal header { text-align: center; font-weight: 700; }
      .purchase-thermal h1 { font-size: 17px; margin-bottom: 2px; }
      .purchase-thermal .purchase-thermal-meta { margin: 9px 0 5px; padding-block: 8px; border-block: 1px dashed #000; }
      .purchase-thermal ul { list-style: none; margin: 0; padding: 0; }
      .purchase-thermal li { padding: 5px 0; break-inside: avoid; }
      .purchase-thermal li div, .purchase-thermal footer p { display: flex; justify-content: space-between; gap: 2px 6px; }
      .purchase-thermal .purchase-thermal-amount { white-space: nowrap; }
      .purchase-thermal footer { margin-top: 6px; padding-top: 6px; border-top: 1px dashed #000; }
    `}</style>
    <header><BusinessDocumentHeader business={business} language={language} compact /><p>{t("Purchase Order")}</p></header>
    <div className="purchase-thermal-meta">
      <p>{t("PO No.")} {order.id}</p>
      <p>{t("Date")}: {dateLabel(order.date)}</p>
      <p>{t("Supplier")}: {order.supplier}</p>
      <p>{t("Warehouse")}: {order.warehouse}</p>
      {order.expected && <p>{t("Expected Date")}: {dateLabel(order.expected)}</p>}
      <p>{t("Order Status")}: {t(order.status)}</p>
    </div>
    <ul>{order.lines.map(line => {
      const received = line.receivedQty ?? 0;
      return <li key={line.productId}>
        <strong>{line.name}</strong>
        <div><span>{t("Ordered")} {line.qty}</span><span>{t("Received")} {received}</span></div>
        {received > 0 && <div><span>{received} × {money(line.unitPrice)}</span><span className="purchase-thermal-amount">{money(received * line.unitPrice)}</span></div>}
      </li>;
    })}</ul>
    {order.billedTotal !== undefined && <footer>
      <p><span>{t("Total Bill")}</span><strong>{money(order.billedTotal)}</strong></p>
      <p><span>{t("Remaining Balance")}</span><strong>{money(order.outstanding ?? 0)}</strong></p>
    </footer>}
  </article>;

  const exportPdf = async () => {
    const sections = Array.from(exportRef.current?.querySelectorAll<HTMLElement>(".purchase-document-page") ?? []);
    if (exporting.current || !sections.length) return;
    exporting.current = true;
    setBusy(true);
    try {
      const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import("jspdf"), import("html2canvas")]);
      await document.fonts.ready;
      await Promise.all(sections.flatMap(section => Array.from(section.querySelectorAll("img"), img => img.decode().catch(() => undefined))));
      const pdf = new jsPDF({ format: "a4", unit: "mm", compress: true });
      pdf.setProperties({ title: order.id });
      const availableWidth = pdf.internal.pageSize.getWidth() - 24;
      const availableHeight = pdf.internal.pageSize.getHeight() - 24;
      for (const [index, section] of sections.entries()) {
        const canvas = await html2canvas(section, { scale: 2, backgroundColor: "#fff", logging: false, onclone: cloned => {
          const root = cloned.querySelector<HTMLElement>("[data-purchase-pdf]");
          if (root) root.style.insetInlineStart = "0";
        } });
        if (!canvas.width || !canvas.height) throw new Error(t("Unable to create the purchase PDF."));
        const scale = Math.min(availableWidth / canvas.width, availableHeight / canvas.height);
        if (index > 0) pdf.addPage();
        pdf.addImage(canvas, "PNG", 12, 12, canvas.width * scale, canvas.height * scale);
      }
      pdf.save(`${order.id}.pdf`);
    } catch (error) { onError(requestMessage(error)); }
    finally { exporting.current = false; setBusy(false); }
  };

  return <>
    <button type="button" disabled={busy} onClick={() => setPreviewOpen(true)}><PrintOutlined /> {t("Print")}</button>
    <button type="button" disabled={busy} aria-label={t("Download PDF")} onClick={() => void exportPdf()}><PictureAsPdfOutlined /> PDF</button>
    {previewOpen && <ReceiptPrintDialog title={t("Purchase Order")} documentTitle={order.id} language={language}
      content={<Paper elevation={0} sx={{ width: "80mm", maxWidth: "100%", mx: "auto", py: 1.5 }}>{thermalContent}</Paper>}
      printContent={thermalContent} onClose={() => setPreviewOpen(false)} onPrintError={onError} />}
    <div ref={exportRef} data-purchase-pdf aria-hidden="true" style={{ position: "fixed", insetInlineStart: "-10000px", top: 0, width: "186mm", pointerEvents: "none" }}>{content}</div>
  </>;
}
