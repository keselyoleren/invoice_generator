import { formatCurrency, formatDate } from './format';
import { invoicePaid } from './payments';
import { todayIn } from '../../shared/invoiceStatus';
import type { Invoice } from '../types/invoice';
import type { MessageTemplates } from '../types/organization';

/** Placeholders a message template may use, with what they become. */
export const MESSAGE_PLACEHOLDERS = [
  { key: 'pelanggan', label: 'Nama pelanggan' },
  { key: 'nomor', label: 'Nomor invoice' },
  { key: 'sisa', label: 'Jumlah yang harus dibayar' },
  { key: 'total', label: 'Total invoice' },
  { key: 'jatuh_tempo', label: 'Tanggal jatuh tempo' },
  { key: 'tempo', label: 'Keterangan jatuh tempo (mis. "lewat jatuh tempo sejak …")' },
  { key: 'dibayar', label: 'Yang sudah dibayar' },
  { key: 'link', label: 'Link invoice' },
  { key: 'bisnis', label: 'Nama bisnis Anda' },
] as const;

export type MessageVars = Record<(typeof MESSAGE_PLACEHOLDERS)[number]['key'], string>;

export const DEFAULT_MESSAGES: Record<'id' | 'en', MessageTemplates> = {
  id: {
    whatsapp:
      'Halo {pelanggan},\n\nBerikut invoice {nomor} dari {bisnis} sebesar {sisa}, jatuh tempo {jatuh_tempo}.\n\nLihat & unduh invoice:\n{link}\n\nTerima kasih!',
    emailSubject: 'Invoice {nomor} dari {bisnis}',
    emailBody:
      'Halo {pelanggan},\n\nTerlampir invoice {nomor} sebesar {sisa} dengan jatuh tempo {jatuh_tempo}. Invoice juga bisa dilihat dan diunduh di:\n{link}\n\nTerima kasih atas kerja samanya.\n\nSalam,\n{bisnis}',
    reminder:
      'Halo {pelanggan},\n\nMengingatkan dengan hormat, invoice {nomor} dari {bisnis} masih memiliki sisa tagihan {sisa} ({tempo}).\n\nDetail dan cara pembayaran:\n{link}\n\nJika sudah membayar, mohon abaikan pesan ini. Terima kasih!',
  },
  en: {
    whatsapp: 'Hi {pelanggan},\n\nHere is invoice {nomor} from {bisnis} for {sisa}, due {jatuh_tempo}.\n\nView & download:\n{link}\n\nThank you!',
    emailSubject: 'Invoice {nomor} from {bisnis}',
    emailBody:
      'Hi {pelanggan},\n\nAttached is invoice {nomor} for {sisa}, due {jatuh_tempo}. You can also view and download it here:\n{link}\n\nThank you for your business.\n\nBest regards,\n{bisnis}',
    reminder:
      'Hi {pelanggan},\n\nA friendly reminder that invoice {nomor} from {bisnis} still has {sisa} outstanding ({tempo}).\n\nDetails and how to pay:\n{link}\n\nIf you have already paid, please disregard this message. Thank you!',
  },
};

/** Workspace templates; an empty field means the default in the invoice's language. */
export const messageTemplatesFor = (custom: Partial<MessageTemplates> | undefined, language: 'id' | 'en'): MessageTemplates => {
  const defaults = DEFAULT_MESSAGES[language] ?? DEFAULT_MESSAGES.id;
  return {
    whatsapp: custom?.whatsapp?.trim() || defaults.whatsapp,
    emailSubject: custom?.emailSubject?.trim() || defaults.emailSubject,
    emailBody: custom?.emailBody?.trim() || defaults.emailBody,
    reminder: custom?.reminder?.trim() || defaults.reminder,
  };
};

/** Trimmed; text equal to the Indonesian default is stored as empty, so later default changes apply. */
export const normalizeMessages = (m: MessageTemplates | undefined): MessageTemplates => {
  const clean = (key: keyof MessageTemplates) => {
    const value = (m?.[key] ?? '').trim();
    return value === DEFAULT_MESSAGES.id[key] ? '' : value;
  };
  return { whatsapp: clean('whatsapp'), emailSubject: clean('emailSubject'), emailBody: clean('emailBody'), reminder: clean('reminder') };
};

/**
 * Where the invoice stands against its due date, in words: "jatuh tempo
 * 31 Desember 2026", "jatuh tempo hari ini" or "lewat jatuh tempo sejak …".
 */
export const dueNote = (dueDate: string | undefined, language: 'id' | 'en', today: string): string => {
  const en = language === 'en';
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return en ? 'please settle at your earliest convenience' : 'mohon dapat segera diselesaikan';
  const date = formatDate(dueDate, language);
  if (dueDate === today) return en ? 'due today' : 'jatuh tempo hari ini';
  if (dueDate < today) return en ? `overdue since ${date}` : `lewat jatuh tempo sejak ${date}`;
  return en ? `due ${date}` : `jatuh tempo ${date}`;
};

export const messageVars = (invoice: Invoice, link: string, today: string = todayIn()): MessageVars => {
  const language = invoice.language === 'en' ? 'en' : 'id';
  return {
    pelanggan: invoice.customer?.name || (language === 'en' ? 'there' : 'Bapak/Ibu'),
    nomor: invoice.invoiceNumber,
    sisa: formatCurrency(invoice.balanceDue ?? invoice.total, invoice.currency),
    total: formatCurrency(invoice.total, invoice.currency),
    jatuh_tempo: formatDate(invoice.dueDate, invoice.language),
    tempo: dueNote(invoice.dueDate, language, today),
    dibayar: formatCurrency(invoicePaid(invoice), invoice.currency),
    link,
    bisnis: invoice.business?.name || '',
  };
};

/** Fills {placeholders}; unknown ones stay as written. */
export const renderMessage = (template: string, vars: MessageVars) =>
  template.replace(/\{([a-z_]+)\}/g, (match, key: string) => (key in vars ? vars[key as keyof MessageVars] : match));
