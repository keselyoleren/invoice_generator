import { ReactNode, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Eye, FileText, Pencil } from 'lucide-react';
import InvoicePreview from './InvoicePreview';
import PreviewScaler from './PreviewScaler';
import { InvoiceTemplate } from './TemplateSelector';
import { Badge, Button, Card, SegmentedControl } from './ui';
import { ROUTES } from '../config/navigation';
import { usePdfExport } from '../hooks/usePdfExport';
import type { Invoice } from '../types/invoice';

type MobileTab = 'form' | 'preview';

interface InvoiceEditorLayoutProps {
  title: string;
  subtitle: string;
  /** Shown above the editor, e.g. the settlement notice. */
  banner?: ReactNode;
  /** The saved invoice to preview and export, or null before the first save. */
  invoice: Invoice | null;
  /** Used in the PDF file name when the invoice has no number yet. */
  fallbackName: string;
  /** The form; gets the chosen template so it can offer the picker. */
  children: (template: InvoiceTemplate, setTemplate: (t: InvoiceTemplate) => void) => ReactNode;
  /** Tab shown first on phones, e.g. the preview right after creating. */
  initialTab?: MobileTab;
}

/**
 * Page frame shared by creating and editing an invoice: back link, form and
 * live preview side by side (tabs on phones), and PDF download.
 */
const InvoiceEditorLayout = ({ title, subtitle, banner, invoice, fallbackName, children, initialTab = 'form' }: InvoiceEditorLayoutProps) => {
  const navigate = useNavigate();
  const [template, setTemplate] = useState<InvoiceTemplate>('modern');
  const [mobileTab, setMobileTab] = useState<MobileTab>(initialTab);

  const switchTab = (tab: MobileTab) => {
    setMobileTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // After the first save of a new invoice, show it.
  const hadInvoice = useRef(!!invoice);
  useEffect(() => {
    if (invoice && !hadInvoice.current) {
      setMobileTab('preview');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    hadInvoice.current = !!invoice;
  }, [invoice]);

  const { exportPdf, isExporting, captureArea } = usePdfExport(invoice, template, fallbackName);

  const downloadLabel = isExporting ? 'Membuat PDF…' : 'Download PDF';

  return (
    <div className="pb-8">
      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
          <Button variant="ghost" onClick={() => navigate(ROUTES.invoices)} icon={<ArrowLeft size={16} />} className="-ml-2">
            <span className="hidden sm:inline">Kembali ke Daftar Invoice</span>
            <span className="sm:hidden">Kembali</span>
          </Button>
          {invoice && (
            <Button onClick={exportPdf} loading={isExporting} icon={<Download size={16} />}>
              <span className="hidden sm:inline">{downloadLabel}</span>
              <span className="sm:hidden">PDF</span>
            </Button>
          )}
        </div>

        {banner}

        <SegmentedControl
          className="mb-4 lg:hidden"
          fullWidth
          label="Tampilan"
          value={mobileTab}
          onChange={switchTab}
          options={[
            { value: 'form', label: 'Form', icon: <Pencil size={14} /> },
            { value: 'preview', label: 'Preview', icon: <Eye size={14} />, disabled: !invoice },
          ]}
        />

        <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-8">
          <div className={`w-full lg:w-1/2 ${mobileTab === 'form' ? 'block' : 'hidden lg:block'}`}>
            <Card padding="none">
              <div className="border-b border-neutral-100 px-4 py-4 sm:px-6 sm:py-5">
                <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">{title}</h1>
                <p className="mt-1 text-xs text-neutral-500 sm:text-sm">{subtitle}</p>
              </div>
              <div className="p-4 sm:p-6">{children(template, setTemplate)}</div>
            </Card>
          </div>

          <div className={`w-full lg:sticky lg:top-6 lg:w-1/2 ${mobileTab === 'preview' ? 'block' : 'hidden lg:block'}`}>
            <div className="custom-scrollbar rounded-2xl bg-neutral-100 p-3 shadow-inner sm:p-4 lg:h-[calc(100vh-2rem)] lg:overflow-auto lg:p-6">
              <div className="mb-3 flex items-center justify-between sm:mb-4">
                <h2 className="text-base font-semibold text-neutral-700 sm:text-lg">Live Preview</h2>
                {invoice && <Badge tone="primary">{template.charAt(0).toUpperCase() + template.slice(1)}</Badge>}
              </div>
              <PreviewScaler className="rounded-lg bg-white shadow-lg">
                {invoice ? (
                  <InvoicePreview invoice={invoice} template={template} />
                ) : (
                  <div
                    className="flex flex-col items-center justify-center border-2 border-dashed border-neutral-200 bg-white text-neutral-400"
                    style={{ width: '210mm', height: '297mm' }}
                  >
                    <div className="mb-4 rounded-full bg-neutral-50 p-4">
                      <FileText size={32} />
                    </div>
                    <p className="text-lg font-medium">Belum Ada Data</p>
                    <p className="mt-1 text-sm">Isi form untuk melihat preview invoice</p>
                  </div>
                )}
              </PreviewScaler>
            </div>
          </div>
        </div>
      </div>

      {captureArea}
    </div>
  );
};

export default InvoiceEditorLayout;
