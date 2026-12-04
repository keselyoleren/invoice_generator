import { useRef, useState } from 'react';
import InvoicePreview from '../components/InvoicePreview';
import type { InvoiceTemplate } from '../components/TemplateSelector';
import { useToast } from '../context/ToastContext';
import { buildInvoicePdf, downloadInvoicePdf } from '../utils/pdf';
import type { Invoice } from '../types/invoice';

/**
 * PDF download of an invoice. Render `captureArea` once on the page: a
 * full-size, invisible copy of the document, free of the scaling the visible
 * preview uses, which is what gets captured.
 */
export const usePdfExport = (invoice: Invoice | null, template: InvoiceTemplate, fallbackName = 'invoice') => {
  const { showToast } = useToast();
  const [isExporting, setIsExporting] = useState(false);
  const targetRef = useRef<HTMLDivElement>(null);

  const exportPdf = async () => {
    if (!invoice || !targetRef.current || isExporting) return;
    setIsExporting(true);
    try {
      await downloadInvoicePdf(targetRef.current, { filename });
    } catch (error) {
      console.error('Failed to generate PDF', error);
      showToast('Gagal membuat PDF. Silakan coba lagi.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const filename = `invoice-${invoice?.invoiceNumber || fallbackName}.pdf`;

  /** The PDF as base64, e.g. to attach to an email. Throws when it cannot be made. */
  const pdfBase64 = async () => {
    if (!invoice || !targetRef.current) throw new Error('Invoice not ready');
    // A smaller scale keeps attachments light; text stays sharp enough to read and print.
    const pdf = await buildInvoicePdf(targetRef.current, 1.5);
    return pdf.output('datauristring').split(',')[1] ?? '';
  };

  const captureArea = (
    <div aria-hidden style={{ position: 'fixed', top: 0, left: 0, width: '210mm', opacity: 0, pointerEvents: 'none', zIndex: -1 }}>
      <div ref={targetRef}>{invoice && <InvoicePreview invoice={invoice} template={template} />}</div>
    </div>
  );

  return { exportPdf, isExporting, captureArea, pdfBase64, filename };
};
