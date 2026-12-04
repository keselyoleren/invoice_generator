import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, MoreHorizontal, Pencil } from 'lucide-react';
import InvoicePreview from '../components/InvoicePreview';
import PreviewScaler from '../components/PreviewScaler';
import TemplateSelector, { InvoiceTemplate } from '../components/TemplateSelector';
import { Button, ButtonLink, Card, Dropdown, PageSpinner, StatusBadge } from '../components/ui';
import { useInvoices } from '../context/InvoiceContext';
import { usePdfExport } from '../hooks/usePdfExport';
import { useInvoiceActions } from '../hooks/useInvoiceActions';
import { displayStatus, todayIn } from '../../shared/invoiceStatus';
import { formatCurrency, formatDate } from '../utils/format';
import { ROUTES } from '../config/navigation';

/** One invoice: the document, its key facts and what can be done with it. */
const InvoiceView: React.FC = () => {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { getInvoice, loading } = useInvoices();
  const actions = useInvoiceActions();
  const [template, setTemplate] = useState<InvoiceTemplate>('modern');
  const [today] = useState(() => todayIn());
  const invoice = getInvoice(id) ?? null;
  const { exportPdf, isExporting, captureArea } = usePdfExport(invoice, template);

  // "Download PDF" from the list opens this page and downloads once.
  const wantsDownload = useRef(!!(location.state as { download?: boolean } | null)?.download);
  useEffect(() => {
    if (!invoice || !wantsDownload.current) return;
    wantsDownload.current = false;
    navigate(location.pathname, { replace: true, state: null });
    const timer = setTimeout(exportPdf, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice]);

  if (loading) return <PageSpinner />;
  if (!invoice) return <Navigate to={ROUTES.invoices} replace />;

  const status = displayStatus(invoice, today);

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <ButtonLink to={ROUTES.invoices} variant="ghost" size="sm" icon={<ArrowLeft size={16} />} className="-ml-2 mb-3">
        Semua invoice
      </ButtonLink>

      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">{invoice.invoiceNumber}</h1>
            <StatusBadge status={status} />
          </div>
          <p className="mt-1 text-sm text-neutral-600">
            {invoice.customerId ? (
              <Link to={ROUTES.customer(invoice.customerId)} className="font-medium text-primary-700 hover:underline">{invoice.customer.name}</Link>
            ) : (
              <span className="font-medium text-neutral-800">{invoice.customer.name}</span>
            )}
            {' · '}
            {formatDate(invoice.date, invoice.language)} · jatuh tempo {formatDate(invoice.dueDate, invoice.language)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button onClick={exportPdf} loading={isExporting} icon={<Download size={16} />}>
            {isExporting ? 'Membuat PDF…' : 'Download PDF'}
          </Button>
          <ButtonLink to={ROUTES.editInvoice(invoice.id)} variant="secondary" icon={<Pencil size={16} />}>
            Edit
          </ButtonLink>
          <Dropdown
            label="Aksi lain"
            triggerClassName="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
            trigger={<MoreHorizontal size={18} aria-hidden />}
            items={actions.menuItems(invoice, {
              omit: ['view', 'edit', 'download'],
              afterDelete: () => navigate(ROUTES.invoices, { replace: true }),
            })}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6">
        <div className="min-w-0 rounded-2xl bg-neutral-100 p-3 shadow-inner sm:p-4 lg:p-6">
          <PreviewScaler className="rounded-lg bg-white shadow-lg">
            <InvoicePreview invoice={invoice} template={template} />
          </PreviewScaler>
        </div>
        <div className="space-y-4">
          <Card padding="sm" className="sm:p-5">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-neutral-500">Total</dt><dd className="font-semibold text-neutral-900">{formatCurrency(invoice.total, invoice.currency)}</dd></div>
              {invoice.downPaymentAmount ? (
                <div className="flex justify-between gap-3"><dt className="text-neutral-500">DP dibayar</dt><dd className="text-neutral-800">{formatCurrency(invoice.downPaymentAmount, invoice.currency)}</dd></div>
              ) : null}
              <div className="flex justify-between gap-3"><dt className="text-neutral-500">Sisa tagihan</dt><dd className="font-semibold text-neutral-900">{formatCurrency(invoice.balanceDue ?? invoice.total, invoice.currency)}</dd></div>
            </dl>
          </Card>
          <Card padding="sm" className="sm:p-5">
            <TemplateSelector selectedTemplate={template} onTemplateChange={setTemplate} />
          </Card>
        </div>
      </div>

      {captureArea}
      {actions.dialog}
    </div>
  );
};

export default InvoiceView;
