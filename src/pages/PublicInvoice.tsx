import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, CalendarClock, CheckCircle2, Download, FileX2 } from 'lucide-react';
import InvoicePreview from '../components/InvoicePreview';
import ClaimPaymentDialog from '../components/public/ClaimPaymentDialog';
import PreviewScaler from '../components/PreviewScaler';
import { Button, PageSpinner } from '../components/ui';
import { db, functions } from '../config/firebase';
import { usePdfExport } from '../hooks/usePdfExport';
import { useImageSrc } from '../hooks/useImageSrc';
import { getPublicInvoice, recordInvoiceView } from '../services/sharing';
import { displayStatus, todayIn } from '../../shared/invoiceStatus';
import { formatCurrency, formatDate } from '../utils/format';
import type { Invoice } from '../types/invoice';

const TEXT = {
  id: {
    invoiceFor: (n: string, c: string) => `Invoice ${n}${c ? ` untuk ${c}` : ''}`,
    due: 'Jumlah yang harus dibayar',
    dueBy: (d: string) => `Jatuh tempo ${d}`,
    overdue: (d: string) => `Lewat jatuh tempo sejak ${d}`,
    paid: 'Invoice ini sudah lunas. Terima kasih!',
    paidLabel: 'Lunas',
    total: 'Total invoice',
    download: 'Download PDF',
    downloading: 'Membuat PDF…',
    howToPay: 'Cara pembayaran',
    questions: (b: string, contact: string) => `Ada pertanyaan? Hubungi ${b}${contact ? ` di ${contact}` : ''}.`,
    voidTitle: 'Invoice ini dibatalkan',
    voidBody: (n: string, b: string) => `Invoice ${n} dari ${b} sudah dibatalkan dan tidak perlu dibayar.`,
    madeWith: 'Dibuat dengan',
    claim: 'Saya sudah bayar',
    claimAgain: 'Kirim konfirmasi lagi',
    claimSent: (b: string) => `Konfirmasi pembayaran terkirim. ${b || 'Penjual'} akan mengecek dan mencatatnya.`,
  },
  en: {
    invoiceFor: (n: string, c: string) => `Invoice ${n}${c ? ` for ${c}` : ''}`,
    due: 'Amount due',
    dueBy: (d: string) => `Due ${d}`,
    overdue: (d: string) => `Overdue since ${d}`,
    paid: 'This invoice has been paid. Thank you!',
    paidLabel: 'Paid',
    total: 'Invoice total',
    download: 'Download PDF',
    downloading: 'Creating PDF…',
    howToPay: 'How to pay',
    questions: (b: string, contact: string) => `Questions? Contact ${b}${contact ? ` at ${contact}` : ''}.`,
    voidTitle: 'This invoice was cancelled',
    voidBody: (n: string, b: string) => `Invoice ${n} from ${b} was cancelled and does not need to be paid.`,
    madeWith: 'Made with',
    claim: 'I have paid',
    claimAgain: 'Send another confirmation',
    claimSent: (b: string) => `Payment confirmation sent. ${b || 'The seller'} will check and record it.`,
  },
};

/** Hides the page from search engines while it is shown. */
const useNoIndex = () => {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
};

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-screen bg-neutral-50">
    <main className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-10">{children}</main>
    <footer className="pb-8 text-center text-xs text-neutral-400">
      <a href="/" className="hover:text-neutral-600">
        Tagihin
      </a>
    </footer>
  </div>
);

const NotFound = () => (
  <Shell>
    <div className="mx-auto mt-16 max-w-md rounded-2xl border border-neutral-100 bg-white p-8 text-center shadow-sm">
      <FileX2 size={36} className="mx-auto text-neutral-400" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold text-neutral-900">Link tidak ditemukan</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Link invoice ini salah atau sudah tidak berlaku. Minta link terbaru ke pengirim invoice.
      </p>
      <p className="mt-1 text-xs text-neutral-400">This invoice link is invalid or no longer active.</p>
    </div>
  </Shell>
);

/** Remembers on this device that a claim was sent for a link, to say so on the next visit. */
const claimKey = (token: string) => `tagihin:claimed:${token}`;
const readClaimed = (token: string) => {
  try {
    return !!localStorage.getItem(claimKey(token));
  } catch {
    return false;
  }
};

const InvoicePage = ({ invoice, token }: { invoice: Invoice; token: string }) => {
  const [today] = useState(() => todayIn());
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState(() => readClaimed(token));
  const t = TEXT[invoice.language === 'en' ? 'en' : 'id'];
  const template = invoice.template ?? 'modern';
  const { exportPdf, isExporting } = usePdfExport(invoice, template);
  const logo = useImageSrc(invoice.business?.logo);
  const status = displayStatus(invoice, today);
  const businessName = invoice.business?.name || '';
  const contact = invoice.business?.phone || invoice.business?.email || '';
  const money = (n = 0) => formatCurrency(n, invoice.currency);
  const due = invoice.balanceDue ?? invoice.total;

  useEffect(() => {
    document.title = `${invoice.invoiceNumber}${businessName ? ` · ${businessName}` : ''}`;
  }, [invoice.invoiceNumber, businessName]);

  const header = (
    <div className="mb-5 flex items-center gap-3">
      {logo ? (
        <img src={logo} alt="" className="h-10 w-10 rounded-lg border border-neutral-100 bg-white object-contain" />
      ) : (
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-100 font-bold text-primary-800" aria-hidden>
          {businessName.charAt(0).toUpperCase() || '#'}
        </span>
      )}
      <p className="truncate text-base font-semibold text-neutral-900">{businessName}</p>
    </div>
  );

  if (status === 'void') {
    return (
      <Shell>
        {header}
        <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm">
          <FileX2 size={36} className="mx-auto text-neutral-400" aria-hidden />
          <h1 className="mt-4 text-lg font-semibold text-neutral-900">{t.voidTitle}</h1>
          <p className="mt-2 text-sm text-neutral-600">{t.voidBody(invoice.invoiceNumber, businessName)}</p>
        </div>
      </Shell>
    );
  }

  const paid = status === 'paid' || due <= 0;

  return (
    <Shell>
      {header}
      <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-6">
        <section className="space-y-4 lg:sticky lg:top-6" aria-label={t.invoiceFor(invoice.invoiceNumber, invoice.customer?.name)}>
          <div className="rounded-2xl border border-neutral-100 bg-white p-5 shadow-sm">
            <h1 className="text-sm font-medium text-neutral-600">{t.invoiceFor(invoice.invoiceNumber, invoice.customer?.name)}</h1>
            {paid ? (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-success-50 p-3 text-success-800">
                <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden />
                <div>
                  <p className="font-semibold">{t.paidLabel}</p>
                  <p className="text-sm">{t.paid}</p>
                </div>
              </div>
            ) : (
              <>
                <p className="mt-3 text-xs uppercase tracking-wide text-neutral-500">{t.due}</p>
                <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-neutral-900">{money(due)}</p>
                <p
                  className={`mt-2 flex items-center gap-1.5 text-sm ${status === 'overdue' ? 'font-medium text-danger-700' : 'text-neutral-600'}`}
                >
                  {status === 'overdue' ? <AlertTriangle size={16} aria-hidden /> : <CalendarClock size={16} aria-hidden />}
                  {status === 'overdue'
                    ? t.overdue(formatDate(invoice.dueDate, invoice.language))
                    : t.dueBy(formatDate(invoice.dueDate, invoice.language))}
                </p>
                {due !== invoice.total && (
                  <p className="mt-1 text-xs text-neutral-500">
                    {t.total} {money(invoice.total)}
                  </p>
                )}
              </>
            )}
            {!paid && claimed && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-success-50 p-3 text-sm text-success-800" role="status">
                <BadgeCheck size={18} className="mt-0.5 shrink-0" aria-hidden />
                <p>{t.claimSent(businessName)}</p>
              </div>
            )}
            {!paid && (
              <Button onClick={() => setClaiming(true)} icon={<BadgeCheck size={16} />} className="mt-4 w-full" variant={claimed ? 'secondary' : 'primary'}>
                {claimed ? t.claimAgain : t.claim}
              </Button>
            )}
            <Button
              onClick={exportPdf}
              loading={isExporting}
              icon={<Download size={16} />}
              variant={paid ? 'primary' : 'secondary'}
              className={paid ? 'mt-4 w-full' : 'mt-2 w-full'}
            >
              {isExporting ? t.downloading : t.download}
            </Button>
          </div>

          {!paid && invoice.notes?.trim() && (
            <div className="rounded-2xl border border-neutral-100 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-neutral-900">{t.howToPay}</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{invoice.notes}</p>
            </div>
          )}

          {businessName && <p className="px-1 text-xs text-neutral-500">{t.questions(businessName, contact)}</p>}

          {!paid && (
            <ClaimPaymentDialog
              open={claiming}
              onClose={() => setClaiming(false)}
              token={token}
              invoice={invoice}
              balance={due}
              onSent={() => {
                setClaiming(false);
                setClaimed(true);
                try {
                  localStorage.setItem(claimKey(token), new Date().toISOString());
                } catch {
                  // Private browsing: only this visit shows it.
                }
              }}
            />
          )}
        </section>

        <div className="min-w-0 rounded-2xl bg-neutral-100 p-2 sm:p-4">
          <PreviewScaler className="rounded-lg bg-white shadow-md">
            <InvoicePreview invoice={invoice} template={template} />
          </PreviewScaler>
        </div>
      </div>
    </Shell>
  );
};

/**
 * The invoice as a customer sees it from a shared link (F5-03): no sign-in,
 * the amount due, how to pay, the document and its PDF.
 */
const PublicInvoice = () => {
  const { token = '' } = useParams();
  const [state, setState] = useState<{ status: 'loading' } | { status: 'missing' } | { status: 'ready'; invoice: Invoice }>({
    status: 'loading',
  });
  useNoIndex();

  useEffect(() => {
    let active = true;
    getPublicInvoice(db, token)
      .then(found => {
        if (!active) return;
        setState(found ? { status: 'ready', invoice: found.invoice } : { status: 'missing' });
        // Counted once per browser session.
        const key = `tagihin:viewed:${token}`;
        if (found && !sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, '1');
          recordInvoiceView(functions, token);
        }
      })
      .catch(error => {
        console.error('Failed to load the public invoice', error);
        if (active) setState({ status: 'missing' });
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (state.status === 'loading') return <PageSpinner label="Memuat invoice" />;
  if (state.status === 'missing') return <NotFound />;
  return <InvoicePage invoice={state.invoice} token={token} />;
};

export default PublicInvoice;
