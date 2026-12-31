import { describe, expect, it } from 'vitest';
import { DEFAULT_MESSAGES, dueNote, messageTemplatesFor, messageVars, normalizeMessages, renderMessage } from './messages';
import { whatsappNumber, whatsappUrl } from './phone';
import type { Invoice } from '../types/invoice';

const invoice = {
  invoiceNumber: 'INV-7', dueDate: '2026-12-31', total: 1500000, balanceDue: 750000, currency: 'idr', language: 'id',
  customer: { name: 'Rina', email: '', address: '' }, business: { name: 'Studio Senja', email: '', address: '' },
} as Invoice;

describe('messages', () => {
  it('fills placeholders and keeps unknown ones', () => {
    const text = renderMessage('Halo {pelanggan}, {nomor} {sisa} dari {total} sebelum {jatuh_tempo}: {link} {lain}', messageVars(invoice, 'https://x/i/t'));
    // Currency formatting puts a no-break space after "Rp".
    expect(text.replace(/\u00a0/g, ' ')).toBe('Halo Rina, INV-7 Rp 750.000 dari Rp 1.500.000 sebelum 31 Desember 2026: https://x/i/t {lain}');
  });

  it('uses the default in the invoice language unless the workspace wrote one', () => {
    expect(messageTemplatesFor(undefined, 'en').emailSubject).toBe(DEFAULT_MESSAGES.en.emailSubject);
    expect(messageTemplatesFor({ whatsapp: ' Halo {pelanggan} ' }, 'en').whatsapp).toBe('Halo {pelanggan}');
  });

  it('stores the default as empty', () => {
    expect(normalizeMessages({ ...DEFAULT_MESSAGES.id, emailSubject: ' Tagihan {nomor} ' })).toEqual({
      whatsapp: '',
      emailSubject: 'Tagihan {nomor}',
      emailBody: '',
      reminder: '',
    });
  });

  it('describes the due date for reminders', () => {
    expect(dueNote('2026-12-31', 'id', '2026-12-07')).toBe('jatuh tempo 31 Desember 2026');
    expect(dueNote('2026-12-07', 'id', '2026-12-07')).toBe('jatuh tempo hari ini');
    expect(dueNote('2026-11-30', 'id', '2026-12-07')).toBe('lewat jatuh tempo sejak 30 November 2026');
    expect(dueNote('2026-11-30', 'en', '2026-12-07')).toMatch(/^overdue since /);
    expect(dueNote('', 'id', '2026-12-07')).toBe('mohon dapat segera diselesaikan');
  });

  it('renders the default reminder with what is still owed and what was paid', () => {
    const vars = messageVars({ ...invoice, amountPaid: 750000, status: 'partially_paid' } as Invoice, 'https://x/i/t', '2027-01-05');
    const text = renderMessage(messageTemplatesFor(undefined, 'id').reminder, vars).replace(/\u00a0/g, ' ');
    expect(text).toContain('invoice INV-7 dari Studio Senja masih memiliki sisa tagihan Rp 750.000 (lewat jatuh tempo sejak 31 Desember 2026)');
    expect(text).toContain('https://x/i/t');
    expect(renderMessage('{dibayar}', vars).replace(/\u00a0/g, ' ')).toBe('Rp 750.000');
  });
});

describe('whatsapp', () => {
  it('turns local numbers into international ones', () => {
    expect(whatsappNumber('0812-3456-7890')).toBe('6281234567890');
    expect(whatsappNumber('+62 812 3456 7890')).toBe('6281234567890');
    expect(whatsappNumber('812 3456 7890')).toBe('6281234567890');
    expect(whatsappNumber('0065 9123 4567')).toBe('6591234567');
    expect(whatsappNumber('123')).toBe('');
  });

  it('builds a wa.me link with the message', () => {
    expect(whatsappUrl('0812 3456 7890', 'Halo & terima kasih')).toBe('https://wa.me/6281234567890?text=Halo%20%26%20terima%20kasih');
    expect(whatsappUrl('', 'x')).toBe('https://wa.me/?text=x');
  });
});
