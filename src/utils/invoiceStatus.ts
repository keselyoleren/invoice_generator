import type { DisplayStatus } from '../types/invoice';

type Lang = 'id' | 'en';

const LABELS: Record<DisplayStatus, Record<Lang, string>> = {
  draft: { id: 'Draf', en: 'Draft' },
  sent: { id: 'Terkirim', en: 'Sent' },
  partially_paid: { id: 'DP / Sebagian', en: 'Partially paid' },
  paid: { id: 'Lunas', en: 'Paid' },
  overdue: { id: 'Jatuh Tempo', en: 'Overdue' },
  void: { id: 'Dibatalkan', en: 'Void' },
};

/** The label of a status in the given language (Indonesian for anything else). */
export const statusLabel = (status: DisplayStatus, lang: string = 'id'): string =>
  LABELS[status][lang === 'en' ? 'en' : 'id'];

export interface StatusStyle {
  /** Pill: background, text and border. */
  badge: string;
  dot: string;
}

const STYLES: Record<DisplayStatus, StatusStyle> = {
  draft: { badge: 'bg-neutral-100 text-neutral-700 border-neutral-200', dot: 'bg-neutral-400' },
  sent: { badge: 'bg-warning-100 text-warning-800 border-warning-200', dot: 'bg-warning-500' },
  partially_paid: { badge: 'bg-info-100 text-info-800 border-info-200', dot: 'bg-info-500' },
  paid: { badge: 'bg-success-100 text-success-800 border-success-200', dot: 'bg-success-500' },
  overdue: { badge: 'bg-danger-100 text-danger-800 border-danger-200', dot: 'bg-danger-500' },
  void: { badge: 'bg-neutral-100 text-neutral-500 border-neutral-200 line-through', dot: 'bg-neutral-400' },
};

export const statusStyle = (status: DisplayStatus): StatusStyle => STYLES[status];
