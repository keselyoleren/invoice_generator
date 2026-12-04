import { ReactNode, useCallback, useState } from 'react';
import { ArrowLeft, Download, Eye, Pencil } from 'lucide-react';
import InvoicePreview from './InvoicePreview';
import PreviewScaler from './PreviewScaler';
import TemplateSelector, { InvoiceTemplate } from './TemplateSelector';
import { Button, ButtonLink, Card, SegmentedControl } from './ui';
import { ROUTES } from '../config/navigation';
import { usePdfExport } from '../hooks/usePdfExport';
import { useInvoices } from '../context/InvoiceContext';
import { previewInvoice } from '../utils/invoicePreview';
import type { Invoice, InvoiceFormData } from '../types/invoice';

type MobileTab = 'form' | 'preview';

interface InvoiceEditorLayoutProps {
  title: string;
  subtitle: string;
  /** Shown above the editor, e.g. the settlement notice. */
  banner?: ReactNode;
  /** The saved invoice, exported as PDF; null before the first save. */
  invoice: Invoice | null;
  /** Used in the PDF file name when the invoice has no number yet. */
  fallbackName: string;
  /** The form; gets a callback for its values as typed, for the live preview. */
  children: (onPreviewChange: (data: InvoiceFormData) => void, template: InvoiceTemplate) => ReactNode;
  /** Tab shown first on phones, e.g. the preview right after creating. */
  initialTab?: MobileTab;
}

/**
 * Page frame shared by creating and editing an invoice: header, form, and a
 * live preview that follows the form (beside it on wide screens, a tab on
 * smaller ones) with the template picker. PDF download exports the saved invoice.
 */
const InvoiceEditorLayout = ({ title, subtitle, banner, invoice, fallbackName, children, initialTab = 'form' }: InvoiceEditorLayoutProps) => {
  const { setInvoiceFields } = useInvoices();
  const [template, setTemplateState] = useState<InvoiceTemplate>(invoice?.template ?? 'modern');
  // A saved invoice keeps its template (the public page and PDFs use it); a new
  // one gets it when created.
  const setTemplate = (next: InvoiceTemplate) => {
    setTemplateState(next);
    if (invoice?.id && next !== invoice.template) {
      setInvoiceFields(invoice.id, { template: next }).catch(error => console.error('Failed to save the template', error));
    }
  };
  const [mobileTab, setMobileTab] = useState<MobileTab>(initialTab);
  const [draft, setDraft] = useState<InvoiceFormData | null>(null);
  const onPreviewChange = useCallback((data: InvoiceFormData) => setDraft(data), []);
  const live = draft ? previewInvoice(draft, invoice) : invoice;

  const { exportPdf, isExporting, captureArea } = usePdfExport(invoice, template, fallbackName);

  const switchTab = (tab: MobileTab) => {
    setMobileTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-6">
      <ButtonLink to={ROUTES.invoices} variant="ghost" size="sm" icon={<ArrowLeft size={16} />} className="-ml-2 mb-3">
        Semua invoice
      </ButtonLink>

      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>
        </div>
        {invoice && (
          <Button variant="secondary" onClick={exportPdf} loading={isExporting} icon={<Download size={16} />} className="shrink-0">
            <span className="hidden sm:inline">{isExporting ? 'Membuat PDF…' : 'Download PDF'}</span>
            <span className="sm:hidden">PDF</span>
          </Button>
        )}
      </div>

      {banner}

      <SegmentedControl
        className="mb-4 xl:hidden"
        fullWidth
        label="Tampilan"
        value={mobileTab}
        onChange={switchTab}
        options={[
          { value: 'form', label: 'Form', icon: <Pencil size={14} /> },
          { value: 'preview', label: 'Preview', icon: <Eye size={14} /> },
        ]}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className={mobileTab === 'form' ? 'min-w-0' : 'hidden xl:block'}>
          <Card padding="none" className="p-4 sm:p-6">
            {children(onPreviewChange, template)}
          </Card>
        </div>

        <aside
          aria-label="Preview invoice"
          className={`${mobileTab === 'preview' ? '' : 'hidden xl:block'} custom-scrollbar space-y-3 rounded-2xl bg-neutral-100 p-3 sm:p-4 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-auto`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-700">Preview</h2>
          </div>
          <TemplateSelector compact selectedTemplate={template} onTemplateChange={setTemplate} />
          <PreviewScaler className="rounded-lg bg-white shadow-md">
            {live ? (
              <InvoicePreview invoice={live} template={template} />
            ) : (
              <div style={{ width: '210mm', height: '297mm' }} className="bg-white" />
            )}
          </PreviewScaler>
        </aside>
      </div>

      {captureArea}
    </div>
  );
};

export default InvoiceEditorLayout;
