interface FormatOptions {
  locale: string;
  currency: string;
  minimumFractionDigits: number;
  maximumFractionDigits: number;
}

const currencyFormats: Record<string, FormatOptions> = {
  idr: {
    locale: 'id-ID',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  },
  usd: {
    locale: 'en-US',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }
};

// Tolerant of data from older app versions (currency 'IDR'/'USD', missing amounts):
// one odd invoice must not break a whole list.
export const formatCurrency = (amount: number, currency: 'idr' | 'usd' = 'idr'): string => {
  const options = currencyFormats[String(currency || '').toLowerCase()] ?? currencyFormats.idr;
  return new Intl.NumberFormat(options.locale, {
    style: 'currency',
    currency: options.currency,
    minimumFractionDigits: options.minimumFractionDigits,
    maximumFractionDigits: options.maximumFractionDigits
  }).format(Number.isFinite(Number(amount)) ? Number(amount) : 0);
};

interface DateFormatOptions {
  locale: string;
  year: 'numeric';
  month: 'long' | 'short';
  day: 'numeric';
}

const dateFormats: Record<string, DateFormatOptions> = {
  id: {
    locale: 'id-ID',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  },
  en: {
    locale: 'en-US',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }
};

const shortDateFormats: Record<string, DateFormatOptions> = {
  id: {
    locale: 'id-ID',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  },
  en: {
    locale: 'en-US',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }
};

const formatWith = (formats: Record<string, DateFormatOptions>, dateString: string, language: string) => {
  const options = formats[language] ?? formats.id;
  const date = new Date(dateString);
  // Missing or invalid dates (possible in invoices from older versions) show as a dash.
  if (!dateString || Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(options.locale, options).format(date);
};

export const formatDate = (dateString: string, language: 'id' | 'en' = 'id'): string =>
  formatWith(dateFormats, dateString, language);

export const shortFormatDate = (dateString: string, language: 'id' | 'en' = 'id'): string =>
  formatWith(shortDateFormats, dateString, language);
/** Short amount for chart axes and tight spots: "1,5 jt", "$12K". */
export const formatCompactCurrency = (amount: number, currency: 'idr' | 'usd' = 'idr'): string =>
  currency === 'usd'
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(amount)
    : new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(amount);

/** Date and time of an ISO timestamp, e.g. "4 Des 2026, 14.05". */
export const formatDateTime = (iso: string | undefined, language: 'id' | 'en' = 'id'): string => {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(language === 'en' ? 'en-US' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' });
};
