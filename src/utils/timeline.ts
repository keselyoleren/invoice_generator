import { displayStatus, normalizeStatus } from '../../shared/invoiceStatus';
import { formatCurrency, formatDate } from './format';
import { paymentMethodLabel } from './payments';
import type { Invoice, InvoiceDelivery, InvoicePayment, PaymentClaim } from '../types/invoice';

/** What happened to an invoice, for its activity timeline (F5-08). */
export type ActivityKind = 'created' | 'sent' | 'reminder' | 'link' | 'failed' | 'viewed' | 'claim' | 'rejected' | 'payment' | 'paid' | 'overdue' | 'void';

export interface Activity {
  id: string;
  kind: ActivityKind;
  /** ISO time, or YYYY-MM-DD when only the day is known (`dateOnly`). */
  at: string;
  dateOnly?: boolean;
  title: string;
  detail?: string;
}

export interface ActivitySources {
  deliveries?: InvoiceDelivery[] | null;
  payments?: InvoicePayment[] | null;
  claims?: PaymentClaim[] | null;
}

const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(new Date(v).getTime());

/** Sort key: a day-only entry counts as the end of that day (overdue starts after the due date). */
const sortKey = (a: Activity) => (a.dateOnly ? new Date(`${a.at}T23:59:59.999`).toISOString() : new Date(a.at).toISOString());

const deliveryActivity = (d: InvoiceDelivery): Activity => {
  const base = { id: `delivery-${d.id}`, at: d.createdAt };
  if (d.channel === 'link') return { ...base, kind: 'link', title: 'Link invoice disalin' };
  if (d.channel === 'email') {
    return d.status === 'failed'
      ? { ...base, kind: 'failed', title: 'Email gagal terkirim', detail: d.to }
      : { ...base, kind: 'sent', title: 'Dikirim lewat email', detail: d.to };
  }
  const to = d.to ? `ke +${d.to}` : undefined;
  return d.purpose === 'reminder'
    ? { ...base, kind: 'reminder', title: 'Pengingat dikirim lewat WhatsApp', detail: to }
    : { ...base, kind: 'sent', title: 'Dikirim lewat WhatsApp', detail: to };
};

/**
 * Everything recorded about an invoice, newest first: made, sent, opened by
 * the customer, payment confirmations, payments, settled. Only what was
 * recorded is shown, with the time it was recorded; nothing is guessed.
 */
export const buildTimeline = (invoice: Invoice, sources: ActivitySources, today: string): Activity[] => {
  const money = (n: number) => formatCurrency(n, invoice.currency);
  const out: Activity[] = [];

  if (isTime(invoice.createdAt)) out.push({ id: 'created', kind: 'created', at: invoice.createdAt, title: 'Invoice dibuat' });

  for (const d of sources.deliveries ?? []) if (isTime(d.createdAt)) out.push(deliveryActivity(d));

  if (isTime(invoice.viewedAt)) {
    out.push({ id: 'viewed-first', kind: 'viewed', at: invoice.viewedAt, title: 'Dibuka pelanggan' });
    const count = invoice.viewCount ?? 1;
    if (count > 1 && isTime(invoice.lastViewedAt) && invoice.lastViewedAt !== invoice.viewedAt) {
      out.push({ id: 'viewed-last', kind: 'viewed', at: invoice.lastViewedAt, title: 'Dibuka lagi', detail: `${count}× dibuka sejauh ini` });
    }
  }

  const fromClaim = new Set<string>();
  for (const c of sources.claims ?? []) {
    if (!isTime(c.createdAt)) continue;
    if (c.paymentId) fromClaim.add(c.paymentId);
    out.push({
      id: `claim-${c.id}`,
      kind: 'claim',
      at: c.createdAt,
      title: 'Pelanggan mengonfirmasi sudah bayar',
      detail: [money(c.amount), paymentMethodLabel(c.method), c.status === 'pending' ? 'menunggu dicek' : ''].filter(Boolean).join(' · '),
    });
    if (c.status === 'rejected' && isTime(c.resolvedAt)) {
      out.push({ id: `rejected-${c.id}`, kind: 'rejected', at: c.resolvedAt, title: 'Konfirmasi pembayaran ditolak', detail: money(c.amount) });
    }
  }

  const payments = (sources.payments ?? []).filter(p => isTime(p.createdAt));
  for (const p of payments) {
    const paidOn = p.date && p.date !== p.createdAt.slice(0, 10) ? `dibayar ${formatDate(p.date, invoice.language)}` : '';
    out.push({
      id: `payment-${p.id}`,
      kind: 'payment',
      at: p.createdAt,
      title: p.source === 'down_payment' ? 'DP diterima' : fromClaim.has(p.id) ? 'Konfirmasi diterima, pembayaran dicatat' : 'Pembayaran dicatat',
      detail: [money(p.amount), paymentMethodLabel(p.method), paidOn].filter(Boolean).join(' · '),
    });
  }

  const status = normalizeStatus(invoice.status);
  if (status === 'paid' && payments.length > 0) {
    const last = payments.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
    out.push({ id: 'paid', kind: 'paid', at: last.createdAt, title: 'Lunas' });
  }
  // Voiding is the invoice's last change in practice; its time is that of the last change.
  if (status === 'void' && isTime(invoice.updatedAt)) {
    out.push({ id: 'void', kind: 'void', at: invoice.updatedAt, title: 'Invoice dibatalkan' });
  }
  if (displayStatus(invoice, today) === 'overdue' && /^\d{4}-\d{2}-\d{2}$/.test(invoice.dueDate)) {
    out.push({ id: 'overdue', kind: 'overdue', at: invoice.dueDate, dateOnly: true, title: 'Lewat jatuh tempo' });
  }

  // Newest first; at the same moment, the later step of the story first (paid after its payment).
  const order = out.map((a, i) => ({ a, i }));
  order.sort((x, y) => sortKey(y.a).localeCompare(sortKey(x.a)) || y.i - x.i);
  return order.map(o => o.a);
};
