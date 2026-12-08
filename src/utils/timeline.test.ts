import { describe, expect, it } from 'vitest';
import { buildTimeline } from './timeline';
import type { Invoice, InvoiceDelivery, InvoicePayment, PaymentClaim } from '../types/invoice';

const invoice = (extra: Partial<Invoice> = {}): Invoice =>
  ({
    id: 'inv1',
    invoiceNumber: 'INV-7',
    date: '2026-12-02',
    dueDate: '2026-12-21',
    customer: { name: 'PT Arunika', email: '', address: '' },
    business: { name: 'Studio', email: '', address: '' },
    items: [],
    status: 'sent',
    subtotal: 12_500_000,
    taxTotal: 0,
    total: 12_500_000,
    currency: 'idr',
    language: 'id',
    createdAt: '2026-12-02T02:00:00.000Z',
    ...extra,
  }) as Invoice;

const delivery = (id: string, createdAt: string, extra: Partial<InvoiceDelivery> = {}): InvoiceDelivery => ({
  id,
  channel: 'whatsapp',
  to: '6281234',
  status: 'opened',
  createdAt,
  createdBy: 'u',
  ...extra,
});

const payment = (id: string, createdAt: string, amount: number, extra: Partial<InvoicePayment> = {}): InvoicePayment => ({
  id,
  amount,
  date: createdAt.slice(0, 10),
  method: 'transfer',
  createdAt,
  createdBy: 'u',
  ...extra,
});

describe('buildTimeline', () => {
  it('tells the story of an invoice from made to paid, newest first', () => {
    const claim: PaymentClaim = {
      id: 'c1',
      amount: 6_250_000,
      date: '2026-12-21',
      method: 'qris',
      status: 'accepted',
      createdAt: '2026-12-21T03:00:00.000Z',
      resolvedAt: '2026-12-21T04:00:00.000Z',
      paymentId: 'p2',
    };
    const list = buildTimeline(
      invoice({ status: 'paid', viewedAt: '2026-12-03T01:00:00.000Z', lastViewedAt: '2026-12-20T01:00:00.000Z', viewCount: 4 }),
      {
        deliveries: [
          delivery('d2', '2026-12-18T02:00:00.000Z', { purpose: 'reminder' }),
          delivery('d1', '2026-12-02T03:00:00.000Z'),
        ],
        payments: [
          payment('p2', '2026-12-21T04:00:00.000Z', 6_250_000, { method: 'qris' }),
          payment('p1', '2026-12-07T05:00:00.000Z', 6_250_000, { source: 'down_payment', date: '2026-12-06' }),
        ],
        claims: [claim],
      },
      '2026-12-22'
    );
    expect(list.map(a => a.title)).toEqual([
      'Lunas',
      'Konfirmasi diterima, pembayaran dicatat',
      'Pelanggan mengonfirmasi sudah bayar',
      'Dibuka lagi',
      'Pengingat dikirim lewat WhatsApp',
      'DP diterima',
      'Dibuka pelanggan',
      'Dikirim lewat WhatsApp',
      'Invoice dibuat',
    ]);
    expect(list.find(a => a.id === 'payment-p1')?.detail).toMatch(/^Rp\s6\.250\.000 · Transfer bank · dibayar 6 Desember 2026$/);
    expect(list.find(a => a.id === 'viewed-last')?.detail).toBe('4× dibuka sejauh ini');
    expect(list.find(a => a.id === 'delivery-d1')?.detail).toBe('ke +6281234');
  });

  it('shows a rejected confirmation and a failed email', () => {
    const list = buildTimeline(
      invoice(),
      {
        deliveries: [delivery('e1', '2026-12-03T00:00:00.000Z', { channel: 'email', status: 'failed', to: 'a@b.id' })],
        claims: [
          { id: 'c1', amount: 100, date: '2026-12-04', method: 'transfer', status: 'rejected', createdAt: '2026-12-04T00:00:00.000Z', resolvedAt: '2026-12-05T00:00:00.000Z' },
        ],
      },
      '2026-12-06'
    );
    expect(list.map(a => a.kind)).toEqual(['rejected', 'claim', 'failed', 'created']);
  });

  it('marks an open invoice past its due date, after the due day', () => {
    const list = buildTimeline(invoice({ dueDate: '2026-12-21' }), { deliveries: [delivery('d1', '2026-12-21T09:00:00.000Z')] }, '2026-12-23');
    expect(list[0]).toMatchObject({ kind: 'overdue', at: '2026-12-21', dateOnly: true });
    expect(buildTimeline(invoice({ dueDate: '2026-12-21' }), {}, '2026-12-21').some(a => a.kind === 'overdue')).toBe(false);
  });

  it('works while the sources are still loading and ignores broken times', () => {
    expect(buildTimeline(invoice({ createdAt: 'x' }), { deliveries: null, payments: null, claims: null }, '2026-12-03')).toEqual([]);
  });

  it('does not call an invoice paid without a recorded payment', () => {
    expect(buildTimeline(invoice({ status: 'paid' }), { payments: [] }, '2026-12-03').some(a => a.kind === 'paid')).toBe(false);
  });
});
