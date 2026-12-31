import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BellRing, Download, MoreHorizontal, Pencil, Send } from 'lucide-react';
import InvoicePreview from '../components/InvoicePreview';
import PreviewScaler from '../components/PreviewScaler';
import TemplateSelector, { InvoiceTemplate } from '../components/TemplateSelector';
import { Button, ButtonLink, Card, Dropdown, PageSpinner, StatusBadge } from '../components/ui';
import { useInvoices } from '../context/InvoiceContext';
import { useOrg } from '../context/OrgContext';
import { usePdfExport } from '../hooks/usePdfExport';
import ShareCard from '../components/invoice-share/ShareCard';
import SendDialog, { type SendChannel, type SendPurpose } from '../components/invoice-share/SendDialog';
import ViewedBadge from '../components/invoice-share/ViewedBadge';
import PaymentsCard from '../components/invoice-payments/PaymentsCard';
import PaymentClaimsCard from '../components/invoice-payments/PaymentClaimsCard';
import ActivityCard from '../components/invoice-activity/ActivityCard';
import { invoiceBalance, invoicePaid } from '../utils/payments';
import { useInvoiceActions } from '../hooks/useInvoiceActions';
import { useDeliveries } from '../hooks/useDeliveries';
import { canRemind, daysAgoLabel, lastReminder } from '../utils/reminders';
import { displayStatus, todayIn } from '../../shared/invoiceStatus';
import { formatCurrency, formatDate } from '../utils/format';
import { ROUTES } from '../config/navigation';

const Row = ({ label, strong, children }: { label: string; strong?: boolean; children: React.ReactNode }) => (
  <div className="flex justify-between gap-3">
    <dt className="shrink-0 text-neutral-500">{label}</dt>
    <dd className={`min-w-0 truncate text-right tabular-nums ${strong ? 'font-semibold text-neutral-900' : 'text-neutral-800'}`}>
      {children}
    </dd>
  </div>
);

/** One invoice: the document, its key facts and what can be done with it. */
const InvoiceView: React.FC = () => {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { getInvoice, loading, setInvoiceFields } = useInvoices();
  const actions = useInvoiceActions();
  const { role } = useOrg();
  const canSend = role === 'owner' || role === 'admin' || role === 'staff';
  const [today] = useState(() => todayIn());
  const invoice = getInvoice(id) ?? null;
  const template: InvoiceTemplate = invoice?.template ?? 'modern';
  const { exportPdf, isExporting, pdfBase64, filename } = usePdfExport(invoice, template);
  // "Kirim" and "Ingatkan pembayaran" from the list open this page with the dialog open.
  const [send, setSend] = useState<{ channel: SendChannel; purpose: SendPurpose } | null>(() => {
    const requested = (location.state as { send?: SendChannel | 'reminder' } | null)?.send;
    if (!requested) return null;
    return requested === 'reminder' ? { channel: 'whatsapp', purpose: 'reminder' } : { channel: requested, purpose: 'invoice' };
  });
  const openSend = (channel: SendChannel, purpose: SendPurpose = 'invoice') => setSend({ channel, purpose });
  const deliveries = useDeliveries(invoice?.id);
  const reminded = lastReminder(deliveries);

  // The template is part of the invoice: the public page and PDFs use it too.
  const setTemplate = (next: InvoiceTemplate) => {
    if (!invoice || next === template) return;
    setInvoiceFields(invoice.id, { template: next }).catch(error => console.error('Failed to save the template', error));
  };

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
  const money = (n = 0) => formatCurrency(n, invoice.currency);
  const paid = status === 'paid';
  const received = invoicePaid(invoice);
  const left = paid || status === 'void' ? 0 : invoiceBalance(invoice);

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <ButtonLink to={ROUTES.invoices} variant="ghost" size="sm" icon={<ArrowLeft size={16} />} className="-ml-2 mb-3">
        Semua invoice
      </ButtonLink>

      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="break-all text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">{invoice.invoiceNumber}</h1>
            <StatusBadge status={status} />
            <ViewedBadge invoice={invoice} status={status} />
          </div>
          <p className="mt-1 truncate text-sm text-neutral-600">
            {invoice.customerId ? (
              <Link to={ROUTES.customer(invoice.customerId)} className="font-medium text-primary-700 hover:underline">
                {invoice.customer.name}
              </Link>
            ) : (
              <span className="font-medium text-neutral-800">{invoice.customer.name}</span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {canSend && (
            <Button onClick={() => openSend('whatsapp')} icon={<Send size={16} />} className="flex-1 sm:flex-none">
              Kirim
            </Button>
          )}
          <Button variant="secondary" onClick={exportPdf} loading={isExporting} icon={<Download size={16} />} className="flex-1 sm:flex-none">
            <span className="sm:hidden">PDF</span>
            <span className="hidden sm:inline">{isExporting ? 'Membuat PDF…' : 'Download PDF'}</span>
          </Button>
          <ButtonLink to={ROUTES.editInvoice(invoice.id)} variant="secondary" icon={<Pencil size={16} />} aria-label="Edit invoice">
            <span className="hidden sm:inline">Edit</span>
          </ButtonLink>
          <Dropdown
            label="Aksi lain"
            triggerClassName="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
            trigger={<MoreHorizontal size={18} aria-hidden />}
            items={actions.menuItems(invoice, {
              omit: ['view', 'edit', 'download', 'send'],
              afterDelete: () => navigate(ROUTES.invoices, { replace: true }),
            })}
          />
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_auto_auto_1fr] lg:gap-6">
        <div className="min-w-0 rounded-2xl bg-neutral-100 p-3 sm:p-4 order-3 lg:order-none lg:col-start-1 lg:row-span-5 lg:row-start-1 lg:p-6">
          <PreviewScaler className="rounded-lg bg-white shadow-md">
            <InvoicePreview invoice={invoice} template={template} />
          </PreviewScaler>
        </div>

        <Card padding="sm" className="order-1 sm:p-5 lg:order-none lg:col-start-2 lg:row-start-1">
          <h2 className="mb-3 text-sm font-semibold text-neutral-900">Ringkasan</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Tanggal">{formatDate(invoice.date, invoice.language)}</Row>
            <Row label="Jatuh tempo">
              <span className={status === 'overdue' ? 'font-medium text-danger-700' : undefined}>
                {formatDate(invoice.dueDate, invoice.language)}
              </span>
            </Row>
            {invoice.customer.email && <Row label="Email">{invoice.customer.email}</Row>}
            {invoice.customer.phone && <Row label="Telepon">{invoice.customer.phone}</Row>}
          </dl>
          <dl className="mt-3 space-y-2 border-t border-neutral-100 pt-3 text-sm">
            <Row label="Subtotal">{money(invoice.subtotal)}</Row>
            {invoice.taxTotal ? <Row label="Pajak">{money(invoice.taxTotal)}</Row> : null}
            <Row label="Total" strong>
              {money(invoice.total)}
            </Row>
            {received > 0 ? <Row label="Sudah dibayar">{money(received)}</Row> : null}
          </dl>
          <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl bg-neutral-50 px-3 py-2.5">
            <span className="text-sm text-neutral-600">{left > 0 ? 'Sisa tagihan' : 'Status'}</span>
            <span className={`text-base font-bold tabular-nums ${left > 0 ? 'text-neutral-900' : 'text-success-700'}`}>
              {left > 0 ? money(left) : status === 'void' ? 'Dibatalkan' : 'Lunas'}
            </span>
          </div>
          {canSend && canRemind(invoice) && (
            <div className="mt-3">
              <Button
                size="sm"
                variant={status === 'overdue' ? 'primary' : 'secondary'}
                fullWidth
                icon={<BellRing size={14} />}
                onClick={() => openSend('whatsapp', 'reminder')}
              >
                Ingatkan via WhatsApp
              </Button>
              <p className="mt-1.5 text-center text-xs text-neutral-500">
                {reminded ? `Terakhir diingatkan ${daysAgoLabel(reminded.createdAt)}` : 'Belum pernah diingatkan'}
              </p>
            </div>
          )}
        </Card>
        <Card padding="sm" className="order-5 sm:p-5 lg:order-none lg:col-start-2 lg:row-start-5">
          <h2 className="mb-3 text-sm font-semibold text-neutral-900">Template</h2>
          <TemplateSelector compact selectedTemplate={template} onTemplateChange={setTemplate} />
        </Card>
        <div className="order-2 space-y-4 lg:order-none lg:col-start-2 lg:row-start-2">
          <PaymentClaimsCard invoice={invoice} />
          <PaymentsCard invoice={invoice} />
        </div>
        <div className="order-2 lg:order-none lg:col-start-2 lg:row-start-3">
          <ShareCard invoice={invoice} onSend={openSend} />
        </div>
        <div className="order-4 lg:order-none lg:col-start-2 lg:row-start-4">
          <ActivityCard invoice={invoice} deliveries={deliveries} today={today} />
        </div>
      </div>

      <SendDialog
        open={send !== null}
        onClose={() => setSend(null)}
        invoice={invoice}
        initialChannel={send?.channel ?? 'whatsapp'}
        purpose={send?.purpose ?? 'invoice'}
        lastReminderAt={reminded?.createdAt}
        pdfBase64={pdfBase64}
        pdfFilename={filename}
      />
      {actions.dialog}
    </div>
  );
};

export default InvoiceView;
