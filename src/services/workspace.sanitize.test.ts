import { describe, expect, it } from 'vitest';
import { sanitizeLegacyInvoice } from './workspace';
import type { Invoice } from '../types/invoice';

const legacy = (extra: Record<string, unknown>) =>
  ({ id: 'abcdefghijk', userId: 'u', items: [], customer: { name: 'C' }, business: { name: 'B' }, ...extra }) as unknown as Invoice;

describe('sanitizeLegacyInvoice', () => {
  it('maps first-version values to the current ones', () => {
    expect(sanitizeLegacyInvoice(legacy({ status: 'paid', currency: 'USD', language: 'en' }), 'now')).toMatchObject({ status: 'paid', currency: 'usd', language: 'en' });
    expect(sanitizeLegacyInvoice(legacy({ status: 'draft', currency: 'IDR' }), 'now')).toMatchObject({ status: 'draft', currency: 'idr', language: 'id' });
    expect(sanitizeLegacyInvoice(legacy({ status: 'Dp' }), 'now').status).toBe('partially_paid');
    expect(sanitizeLegacyInvoice(legacy({ status: 'Belum Terbayar' }), 'now').status).toBe('sent');
    expect(sanitizeLegacyInvoice(legacy({ status: 'Lunas' }), 'now').status).toBe('paid');
  });

  it('keeps known fields only and fills required ones', () => {
    const out = sanitizeLegacyInvoice(legacy({ template: 'modern', total: 5, items: 'x', customer: null }), 'now');
    expect(out).not.toHaveProperty('template');
    expect(out).not.toHaveProperty('userId');
    expect(out).not.toHaveProperty('id');
    expect(out).not.toHaveProperty('total');
    expect(out).toMatchObject({ items: [], invoiceNumber: 'LAMA-abcdefgh', createdAt: 'now', date: '', dueDate: '' });
    expect(out.customer).toEqual({ name: '', email: '', address: '' });
  });
});
