import type { Invoice, InvoiceTemplate } from '../types/invoice';

/** File name of an invoice's PDF. */
export const invoicePdfFilename = (invoice: Pick<Invoice, 'invoiceNumber'> | null, fallback = 'invoice') =>
  `invoice-${(invoice?.invoiceNumber || fallback).replace(/[\\/:*?"<>|]+/g, '-')}.pdf`;

/**
 * Renders an invoice to a PDF with real, selectable text. The renderer is
 * large, so it is loaded only when a PDF is first made. `logo` is an image the
 * browser can show (data URL or URL); it is converted for embedding.
 */
export const renderInvoicePdf = async (invoice: Invoice, template: InvoiceTemplate, logo: string): Promise<Blob> => {
  const [{ pdf }, { default: InvoiceDocument }, { pdfLogo }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./InvoiceDocument'),
    import('./logo'),
  ]);
  const embeddable = await pdfLogo(logo);
  return pdf(<InvoiceDocument invoice={invoice} template={template} logo={embeddable} />).toBlob();
};

/** Saves a blob as a file download. */
export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before the URL goes away.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

/** A blob as base64 without the data URL prefix, e.g. for an email attachment. */
export const blobToBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('PDF could not be read'));
    reader.readAsDataURL(blob);
  });
