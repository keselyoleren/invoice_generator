import { isOpenStatus, normalizeStatus } from '../../shared/invoiceStatus';
import { invoiceBalance } from './payments';
import type { Invoice, InvoiceDelivery } from '../types/invoice';

/**
 * Payment reminders: a WhatsApp message the user sends from their own
 * WhatsApp to a customer who still owes money on an invoice. Only for an
 * invoice that was sent or is partly paid and has a balance left; a draft
 * has not been billed yet and a paid or void one is settled.
 */
export const canRemind = (invoice: Invoice): boolean =>
  isOpenStatus(normalizeStatus(invoice.status)) && invoiceBalance(invoice) > 0;

/** The latest reminder in a sending log (newest first, as subscribeDeliveries returns it). */
export const lastReminder = (deliveries: InvoiceDelivery[] | null | undefined): InvoiceDelivery | undefined =>
  deliveries?.find(d => d.purpose === 'reminder');

/** Whole days between an ISO time and now, never negative. */
export const daysSince = (iso: string, now: Date = new Date()): number => {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return 0;
  return Math.max(Math.floor((now.getTime() - then.getTime()) / 86_400_000), 0);
};

/** "hari ini", "kemarin", "3 hari lalu". */
export const daysAgoLabel = (iso: string, now: Date = new Date()): string => {
  const days = daysSince(iso, now);
  return days === 0 ? 'hari ini' : days === 1 ? 'kemarin' : `${days} hari lalu`;
};
