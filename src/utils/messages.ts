import { formatCurrency, formatDate } from './format';
import type { Invoice } from '../types/invoice';
import type { MessageTemplates } from '../types/organization';

/** Placeholders a message template may use, with what they become. */
export const MESSAGE_PLACEHOLDERS = [
  { key: 'pelanggan', label: 'Nama pelanggan' },
  { key: 'nomor', label: 'Nomor invoice' },
  { key: 'sisa', label: 'Jumlah yang harus dibayar' },
  { key: 'total', label: 'Total invoice' },
  { key: 'jatuh_tempo', label: 'Tanggal jatuh tempo' },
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
  },
  en: {
    whatsapp: 'Hi {pelanggan},\n\nHere is invoice {nomor} from {bisnis} for {sisa}, due {jatuh_tempo}.\n\nView & download:\n{link}\n\nThank you!',
    emailSubject: 'Invoice {nomor} from {bisnis}',
    emailBody:
      'Hi {pelanggan},\n\nAttached is invoice {nomor} for {sisa}, due {jatuh_tempo}. You can also view and download it here:\n{link}\n\nThank you for your business.\n\nBest regards,\n{bisnis}',
  },
};

/** Workspace templates; an empty field means the default in the invoice's language. */
export const messageTemplatesFor = (custom: Partial<MessageTemplates> | undefined, language: 'id' | 'en'): MessageTemplates => {
  const defaults = DEFAULT_MESSAGES[language] ?? DEFAULT_MESSAGES.id;
  return {
    whatsapp: custom?.whatsapp?.trim() || defaults.whatsapp,
    emailSubject: custom?.emailSubject?.trim() || defaults.emailSubject,
    emailBody: custom?.emailBody?.trim() || defaults.emailBody,
  };
};

/** Trimmed; text equal to the Indonesian default is stored as empty, so later default changes apply. */
export const normalizeMessages = (m: MessageTemplates | undefined): MessageTemplates => {
  const clean = (key: keyof MessageTemplates) => {
    const value = (m?.[key] ?? '').trim();
    return value === DEFAULT_MESSAGES.id[key] ? '' : value;
  };
  return { whatsapp: clean('whatsapp'), emailSubject: clean('emailSubject'), emailBody: clean('emailBody') };
};

export const messageVars = (invoice: Invoice, link: string): MessageVars => ({
  pelanggan: invoice.customer?.name || (invoice.language === 'en' ? 'there' : 'Bapak/Ibu'),
  nomor: invoice.invoiceNumber,
  sisa: formatCurrency(invoice.balanceDue ?? invoice.total, invoice.currency),
  total: formatCurrency(invoice.total, invoice.currency),
  jatuh_tempo: formatDate(invoice.dueDate, invoice.language),
  link,
  bisnis: invoice.business?.name || '',
});

/** Fills {placeholders}; unknown ones stay as written. */
export const renderMessage = (template: string, vars: MessageVars) =>
  template.replace(/\{([a-z_]+)\}/g, (match, key: string) => (key in vars ? vars[key as keyof MessageVars] : match));
