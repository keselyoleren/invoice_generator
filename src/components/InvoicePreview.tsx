import { forwardRef, ForwardedRef } from 'react';
import { Invoice } from '../types/invoice';
import { formatCurrency, formatDate } from '../utils/format';
import { InvoiceTemplate } from './TemplateSelector';
import { useImageSrc } from '../hooks/useImageSrc';
import { todayIn } from '../../shared/invoiceStatus';
import { statusLabel, statusStyle } from '../utils/invoiceStatus';
import { invoiceLabels } from '../utils/invoiceLabels';
import { documentSummary } from '../utils/invoiceDocument';

interface InvoicePreviewProps {
  invoice: Invoice;
  template?: InvoiceTemplate;
}

interface TemplateStyles {
  container: string;
  header: string;
  headerContent: string;
  /** Header with a dark background: white text and a framed logo. */
  dark: boolean;
  subHeader: string;
  /** The amount-due card. */
  card: string;
  content: string;
  accent: string;
  tableHeader: string;
  tableRow: string;
  totalSection: string;
  footer: string;
}

const TEMPLATES: Record<InvoiceTemplate, TemplateStyles> = {
  modern: {
    container: 'bg-white font-sans',
    header: 'bg-slate-900 text-white px-10 py-6',
    headerContent: 'flex justify-between items-center',
    dark: true,
    subHeader: 'bg-slate-50 px-10 py-5 border-b border-slate-100',
    card: 'bg-white border border-slate-200',
    content: 'px-10 py-6',
    accent: 'text-slate-900',
    tableHeader: 'bg-slate-900 text-white',
    tableRow: 'border-b border-slate-100',
    totalSection: 'bg-slate-50',
    footer: 'bg-slate-900 text-white px-10 py-4 text-center text-sm opacity-90',
  },
  classic: {
    container: 'bg-white font-serif',
    header: 'bg-white px-10 py-6 border-b-2 border-gray-900',
    headerContent: 'flex flex-row-reverse justify-between items-start',
    dark: false,
    subHeader: 'px-10 py-5 border-b border-gray-200',
    card: 'border-2 border-gray-900',
    content: 'px-10 py-6',
    accent: 'text-gray-900',
    tableHeader: 'bg-gray-100 text-gray-900 border-y-2 border-gray-900',
    tableRow: 'border-b border-gray-200',
    totalSection: 'bg-transparent',
    footer: 'px-10 py-4 text-center border-t border-gray-200 text-gray-600',
  },
  minimal: {
    container: 'bg-white font-sans',
    header: 'bg-white px-10 py-6',
    headerContent: 'flex justify-between items-start',
    dark: false,
    subHeader: 'px-10 py-5',
    card: 'bg-gray-50',
    content: 'px-10 py-6',
    accent: 'text-black',
    tableHeader: 'border-b-2 border-black text-black bg-transparent',
    tableRow: 'border-b border-gray-100',
    totalSection: 'bg-transparent',
    footer: 'px-10 py-5 text-center text-gray-500 text-sm',
  },
  professional: {
    container: 'bg-white font-sans',
    header: 'bg-blue-800 text-white px-10 py-6',
    headerContent: 'flex justify-between items-center',
    dark: true,
    subHeader: 'bg-blue-50 px-10 py-5 border-b border-blue-100',
    card: 'bg-white border border-blue-200',
    content: 'px-10 py-6',
    accent: 'text-blue-800',
    tableHeader: 'bg-blue-800 text-white',
    tableRow: 'border-b border-blue-50',
    totalSection: 'bg-blue-50',
    footer: 'bg-blue-800 text-white px-10 py-4 text-center text-sm',
  },
};

const caption = 'text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2';

/**
 * The invoice document on screen. Mirrors the PDF (src/pdf/InvoiceDocument):
 * the amount due and due date first, then the items, where to pay and the
 * totals (F4-02).
 */
const InvoicePreview = forwardRef(
  ({ invoice, template = 'modern' }: InvoicePreviewProps, ref: ForwardedRef<HTMLDivElement>) => {
    const styles = TEMPLATES[template] ?? TEMPLATES.modern;
    const summary = documentSummary(invoice, todayIn());
    const { status } = summary;
    const logoSrc = useImageSrc(invoice.business.logo);
    const qrisSrc = useImageSrc(summary.qris);
    const { signoff, paymentStamp } = summary;
    const signatureSrc = useImageSrc(signoff?.signature);
    const stampSrc = useImageSrc(signoff?.stamp);

    const t = invoiceLabels(invoice.language);
    const currency = invoice.currency || 'idr';
    const money = (n: number | undefined) => formatCurrency(n ?? 0, currency);
    const settlement = summary.settles !== null;
    const hasPayment = summary.accounts.length > 0 || !!summary.qris;
    const onBand = styles.dark ? 'text-white' : styles.accent;
    const muted = styles.dark ? 'text-white/80' : 'text-gray-500';
    const headlineColor =
      status === 'paid'
        ? 'text-emerald-700'
        : status === 'void'
          ? 'text-gray-500 line-through'
          : summary.overdue
            ? 'text-red-600'
            : styles.accent;

    const party = (p: { name: string; email: string; address: string; phone?: string }) => (
      <div className="text-gray-700 text-xs leading-relaxed">
        <p className="font-bold text-gray-900 text-sm">{p.name}</p>
        {p.email && <p>{p.email}</p>}
        {p.address && <p className="whitespace-pre-line">{p.address}</p>}
        {p.phone && <p>{p.phone}</p>}
      </div>
    );

    return (
      <div
        ref={ref}
        className={`${styles.container} mx-auto`}
        style={{
          width: '210mm',
          minHeight: '297mm',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
        }}
      >
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerContent}>
            <div>
              {logoSrc && (
                <img
                  src={logoSrc}
                  alt="Business Logo"
                  className={`h-12 w-auto max-w-[180px] object-contain mb-3 ${styles.dark ? 'rounded-lg bg-white p-1.5 shadow-sm' : ''}`}
                />
              )}
              <h2 className={`text-xl font-bold tracking-tight ${onBand}`}>{invoice.business.name}</h2>
            </div>
            <div className="text-right">
              <h1 className={`text-4xl font-extrabold tracking-tight leading-tight ${onBand}`}>
                {settlement ? t.settlementInvoice : t.invoice}
              </h1>
              <p className={`mt-1 text-base font-medium ${muted}`}>#{invoice.invoiceNumber}</p>
              {settlement && summary.settles && (
                <p className={`mt-1 text-xs font-medium ${muted}`}>
                  {t.settlementFor} <span className="font-mono font-bold">#{summary.settles}</span>
                </p>
              )}
              <div className="mt-3 flex justify-end">
                <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wide uppercase shadow-sm border ${statusStyle(status).badge}`}>
                  {statusLabel(status, invoice.language)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bill to, from, and the amount due with its due date */}
        <div className={styles.subHeader}>
          <div className="flex items-start gap-6">
            <div className="grid flex-1 grid-cols-2 gap-6">
              <div>
                <h3 className={caption}>{t.billTo}</h3>
                {party(invoice.customer)}
              </div>
              <div>
                <h3 className={caption}>{t.from}</h3>
                {party(invoice.business)}
              </div>
            </div>
            <div className={`w-[275px] shrink-0 rounded-xl p-4 ${styles.card}`}>
              <h3 className={caption}>{t[summary.headline]}</h3>
              <p className={`-mt-1 text-[26px] font-extrabold leading-tight tracking-tight ${headlineColor}`}>{money(summary.amount)}</p>
              <div className="my-3 border-t border-gray-200" />
              <div className="flex items-baseline justify-between gap-3">
                <span className={`text-[11px] ${summary.overdue ? 'text-red-700' : 'text-gray-500'}`}>{t.dueDate}</span>
                <span className={`text-sm font-bold ${summary.overdue ? 'text-red-700' : 'text-gray-900'}`}>
                  {formatDate(invoice.dueDate, invoice.language)}
                </span>
              </div>
              {summary.overdue && (
                <p className="text-right text-[10px] font-bold uppercase tracking-wide text-red-700">{t.overdue}</p>
              )}
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <span className="text-[11px] text-gray-500">{t.invoiceDate}</span>
                <span className="text-xs text-gray-700">{formatDate(invoice.date, invoice.language)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className={styles.content} style={{ flex: '1 1 auto' }}>
          {/* Items */}
          <div className="mb-6">
            <table className="w-full border-collapse">
              <thead>
                <tr className={styles.tableHeader}>
                  <th className="py-2.5 px-4 text-left text-[10px] font-bold uppercase tracking-wider w-1/2 rounded-tl-lg rounded-bl-lg">{t.description}</th>
                  <th className="py-2.5 px-4 text-right text-[10px] font-bold uppercase tracking-wider w-20">{t.qty}</th>
                  <th className="py-2.5 px-4 text-right text-[10px] font-bold uppercase tracking-wider w-28">{t.price}</th>
                  <th className="py-2.5 px-4 text-right text-[10px] font-bold uppercase tracking-wider w-20">{t.tax}</th>
                  <th className="py-2.5 px-4 text-right text-[10px] font-bold uppercase tracking-wider w-28 rounded-tr-lg rounded-br-lg">{t.amount}</th>
                </tr>
              </thead>
              <tbody className="bg-white">
                {invoice.items.map(item => (
                  <tr key={item.id} className={styles.tableRow}>
                    <td className="py-2.5 px-4 text-sm text-gray-900 font-medium">{item.description}</td>
                    <td className="py-2.5 px-4 text-right text-sm text-gray-600 font-medium">{item.quantity}</td>
                    <td className="py-2.5 px-4 text-right text-sm text-gray-600 font-medium">{money(item.price)}</td>
                    <td className="py-2.5 px-4 text-right text-sm text-gray-600 font-medium">{item.tax ? `${item.tax}%` : '-'}</td>
                    <td className="py-2.5 px-4 text-right text-sm font-bold text-gray-900">{money(item.quantity * item.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Where to pay and notes; totals */}
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-7 space-y-4">
              {hasPayment && (
                <div>
                  <h3 className={caption}>{t.payment}</h3>
                  <div className="flex gap-4 rounded-lg border border-gray-200 p-3">
                    <div className="flex-1 space-y-2.5">
                      {summary.accounts.length > 0 && <p className="text-[11px] text-gray-500">{t.bankTransfer}</p>}
                      {summary.accounts.map((a, i) => (
                        <div key={i}>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">{a.bank}</p>
                          <p className="text-base font-bold tracking-wide text-gray-900">{a.accountNumber}</p>
                          {a.accountName && (
                            <p className="text-[11px] text-gray-600">
                              {t.accountName}: {a.accountName}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    {summary.qris && (
                      <div className="w-[112px] shrink-0 text-center">
                        {qrisSrc && <img src={qrisSrc} alt="QRIS" className="h-[104px] w-[104px] object-contain mx-auto" />}
                        <p className="mt-1 text-[9px] text-gray-500">{t.scanQris}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {invoice.notes && (
                <div>
                  <h3 className={caption}>{summary.structuredPayment ? t.notes : t.paymentInfo}</h3>
                  <p className="text-xs text-gray-600 whitespace-pre-line bg-gray-50 p-3 rounded-lg border border-gray-100 leading-relaxed">
                    {invoice.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="col-span-5">
              <div className={`rounded-xl p-4 ${styles.totalSection}`}>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm text-gray-600">
                    <span className="font-medium">{t.subtotal}</span>
                    <span className="font-bold text-gray-900">{money(invoice.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600">
                    <span className="font-medium">{t.taxTotal}</span>
                    <span className="font-bold text-gray-900">{money(invoice.taxTotal)}</span>
                  </div>
                  <div className="pt-3 border-t border-gray-200 flex justify-between items-center">
                    <span className="text-base font-bold text-gray-900">{t.total}</span>
                    <span className={summary.downPayment ? 'text-base font-bold text-gray-900' : `text-lg font-extrabold ${styles.accent}`}>
                      {money(invoice.total)}
                    </span>
                  </div>
                  {summary.downPayment && (
                    <>
                      <div className="flex justify-between text-xs text-blue-800">
                        <span>
                          {t[summary.downPayment.label]} ({summary.downPayment.percentage.toFixed(1)}%)
                        </span>
                        <span className="font-bold">- {money(summary.downPayment.amount)}</span>
                      </div>
                      <div className="pt-2 border-t border-gray-200 flex justify-between items-center">
                        <span className="text-base font-bold text-orange-700">{t.balanceDue}</span>
                        <span className="text-lg font-extrabold text-orange-600">{money(summary.amount)}</span>
                      </div>
                    </>
                  )}
                  {status === 'paid' && (
                    <div className="mt-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-[10px] text-emerald-800">
                      <p className="font-semibold uppercase tracking-wider">{t.paidInFull}</p>
                      {settlement && summary.settles && (
                        <p className="mt-0.5 leading-relaxed">
                          {t.settlementFor} <span className="font-mono font-bold">#{summary.settles}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {invoice.terms && (
            <div className="mt-6">
              <h3 className={caption}>{t.terms}</h3>
              <p className="text-[10px] text-gray-500 whitespace-pre-line leading-relaxed">{invoice.terms}</p>
            </div>
          )}

          {/* Closing (F4-03): the payment stamp, and who signs with the company stamp */}
          {(paymentStamp || signoff) && (
            <div className="mt-6 flex items-end justify-between gap-6 break-inside-avoid">
              {paymentStamp && (
                <span
                  data-testid="payment-stamp"
                  className={`ml-4 mb-5 inline-block -rotate-[10deg] rounded-lg border-[3px] px-4 py-1 text-2xl font-extrabold tracking-[0.15em] opacity-85 ${
                    paymentStamp === 'stampPaid' ? 'border-emerald-700 text-emerald-700' : 'border-blue-800 text-blue-800'
                  }`}
                >
                  {t[paymentStamp]}
                </span>
              )}
              {signoff && (
                <div className="ml-auto w-[240px] text-center" data-testid="signoff">
                  <p className="text-[11px] text-gray-500">{t.sincerely}</p>
                  <div className="relative mx-auto h-[88px] w-[240px]">
                    {stampSrc && <img src={stampSrc} alt="Cap" className="absolute left-5 top-0 h-[88px] w-[88px] object-contain opacity-90" />}
                    {signatureSrc && (
                      <img src={signatureSrc} alt="Tanda tangan" className="absolute inset-x-10 top-2 mx-auto h-[72px] w-auto max-w-[180px] object-contain" />
                    )}
                  </div>
                  <div className="mx-auto w-[210px] border-t border-gray-400 pt-1">
                    <p className="text-sm font-bold text-gray-900">{signoff.name || invoice.business.name}</p>
                    {signoff.title && <p className="text-[11px] text-gray-500">{signoff.title}</p>}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          <p className="font-bold text-sm">{invoice.business.name}</p>
          <p className="mt-0.5 opacity-75 font-medium text-xs">{t.thankYou}</p>
        </div>
      </div>
    );
  }
);

InvoicePreview.displayName = 'InvoicePreview';

export default InvoicePreview;
