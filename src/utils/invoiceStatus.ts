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
  draft: { badge: 'bg-gray-100 text-gray-700 border-gray-200', dot: 'bg-gray-400' },
  sent: { badge: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  partially_paid: { badge: 'bg-blue-100 text-blue-800 border-blue-200', dot: 'bg-blue-500' },
  paid: { badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  overdue: { badge: 'bg-red-100 text-red-800 border-red-200', dot: 'bg-red-500' },
  void: { badge: 'bg-slate-100 text-slate-500 border-slate-200 line-through', dot: 'bg-slate-400' },
};

export const statusStyle = (status: DisplayStatus): StatusStyle => STYLES[status];
