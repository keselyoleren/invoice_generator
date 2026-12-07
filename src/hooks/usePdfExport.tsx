import { useState } from 'react';
import type { InvoiceTemplate } from '../components/TemplateSelector';
import { db } from '../config/firebase';
import { useToast } from '../context/ToastContext';
import { blobToBase64, downloadBlob, invoicePdfFilename, renderInvoicePdf } from '../pdf';
import { resolveImageSrc } from '../services/assets';
import type { Invoice } from '../types/invoice';

/** PDF download of an invoice, rendered as real text (F4-01). */
export const usePdfExport = (invoice: Invoice | null, template: InvoiceTemplate, fallbackName = 'invoice') => {
  const { showToast } = useToast();
  const [isExporting, setIsExporting] = useState(false);
  const filename = invoicePdfFilename(invoice, fallbackName);

  const build = async () => {
    if (!invoice) throw new Error('Invoice not ready');
    const b = invoice.business;
    const [logo, qris, signature, stamp] = await Promise.all(
      [b?.logo, b?.qris, b?.signature, b?.stamp].map(src => resolveImageSrc(db, src))
    );
    return renderInvoicePdf(invoice, template, { logo, qris, signature, stamp });
  };

  const exportPdf = async () => {
    if (!invoice || isExporting) return;
    setIsExporting(true);
    try {
      downloadBlob(await build(), filename);
    } catch (error) {
      console.error('Failed to generate PDF', error);
      showToast('Gagal membuat PDF. Silakan coba lagi.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  /** The PDF as base64, e.g. to attach to an email. Throws when it cannot be made. */
  const pdfBase64 = async () => blobToBase64(await build());

  return { exportPdf, isExporting, pdfBase64, filename };
};
