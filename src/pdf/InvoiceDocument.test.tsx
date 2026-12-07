// @vitest-environment node
// Rendered in plain Node, as a server would: no browser APIs involved.
import { inflateSync } from 'node:zlib';
import { renderToBuffer } from '@react-pdf/renderer';
import { describe, expect, it } from 'vitest';
import type { Invoice, InvoiceTemplate } from '../types/invoice';
import { INVOICE_TEMPLATES } from '../../shared/publicInvoice';
import InvoiceDocument from './InvoiceDocument';

// A 1x1 PNG.
const LOGO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const invoice = (extra: Partial<Invoice> = {}): Invoice => ({
  id: 'i1',
  invoiceNumber: 'INV-2026-0042',
  date: '2026-12-01',
  dueDate: '2026-12-15',
  customer: { name: 'Toko Sinar Jaya', email: 'halo@sinar.test', address: 'Jl. Merdeka 1\nBandung', phone: '0812' },
  business: { name: 'Studio Rina', email: 'rina@studio.test', address: 'Jl. Asia Afrika 2', logo: '' },
  items: [
    { id: 'a', description: 'Desain logo', quantity: 1, price: 1_500_000, tax: 11 },
    { id: 'b', description: 'Kartu nama', quantity: 2, price: 250_000 },
  ],
  notes: 'BCA 1234567890 a.n. Rina',
  terms: 'Bayar dalam 14 hari.',
  status: 'sent',
  subtotal: 2_000_000,
  taxTotal: 165_000,
  total: 2_165_000,
  currency: 'idr',
  language: 'id',
  createdAt: '2026-12-01T00:00:00Z',
  ...extra,
});

const render = (inv: Invoice, template: InvoiceTemplate = 'modern', logo = '', qris = '', signature = '', stamp = '') =>
  renderToBuffer(
    <InvoiceDocument invoice={inv} template={template} logo={logo} qris={qris} signature={signature} stamp={stamp} today="2026-12-04" />
  );

const imageCount = (buf: Buffer) => (buf.toString('latin1').match(/\/Subtype\s*\/Image/g) ?? []).length;

/** The text drawn on the pages, from the (compressed) content streams. */
const pdfText = (buf: Buffer): string => {
  const raw = buf.toString('latin1');
  const out: string[] = [];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length;
    const end = raw.indexOf('endstream', start);
    let body: string;
    try {
      body = inflateSync(buf.subarray(start, end)).toString('latin1');
    } catch {
      continue;
    }
    for (const tj of body.matchAll(/\[(.*?)\]\s*TJ/g)) {
      const parts = [...tj[1].matchAll(/<([0-9a-fA-F]*)>/g)].map(h => Buffer.from(h[1], 'hex').toString('latin1'));
      out.push(parts.join(''));
    }
  }
  return out.join(' ');
};

/** Text compared without spaces and case: labels are drawn in capitals and runs are split. */
const squash = (text: string) => text.replace(/\s+/g, '').toLowerCase();
const has = (text: string, expected: string) => expect(squash(text)).toContain(squash(expected));

const pageCount = (buf: Buffer) => (buf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;

describe('InvoiceDocument', () => {
  it('renders real, selectable text', async () => {
    const text = pdfText(await render(invoice()));
    for (const expected of [
      'INVOICE',
      'INV-2026-0042',
      'Studio Rina',
      'Toko Sinar Jaya',
      'Tagihan Kepada',
      'Desain logo',
      'Rp 1.500.000',
      'Rp 2.165.000',
      '1 Desember 2026',
      'BCA 1234567890',
      'Terkirim',
    ]) {
      has(text, expected);
    }
  });

  it('stays well under 200 KB for a standard invoice, in every template', async () => {
    for (const template of INVOICE_TEMPLATES) {
      const buf = await render(invoice(), template, LOGO);
      expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(buf.length).toBeLessThan(200 * 1024);
      expect(pageCount(buf)).toBe(1);
    }
  });

  it('uses the invoice language and currency', async () => {
    const text = pdfText(await render(invoice({ language: 'en', currency: 'usd', total: 1234.5 })));
    has(text, 'Bill To');
    has(text, '$1,234.50');
    has(text, 'December 1, 2026');
  });

  it('runs long invoices over several pages with the table header and page numbers on each', async () => {
    const items = Array.from({ length: 80 }, (_, i) => ({ id: `r${i}`, description: `Baris ${i + 1}`, quantity: 1, price: 1000 }));
    const buf = await render(invoice({ items }));
    const pages = pageCount(buf);
    expect(pages).toBeGreaterThan(1);
    const text = pdfText(buf);
    has(text, 'Baris 80');
    expect(squash(text).match(/deskripsi/g)?.length).toBe(pages);
    has(text, `1 / ${pages}`);
    has(text, `${pages} / ${pages}`);
  });

  it('shows the overdue status, down payment and settlement details', async () => {
    const overdue = pdfText(await render(invoice({ dueDate: '2026-12-01' })));
    has(overdue, 'Jatuh Tempo');

    const dp = pdfText(
      await render(invoice({ status: 'partially_paid', downPaymentAmount: 500_000, downPaymentPercentage: 23.1, balanceDue: 1_665_000 }))
    );
    has(dp, 'Uang muka diterima (23.1%)');
    has(dp, 'Sisa Tagihan');
    has(dp, 'Rp 1.665.000');

    const settlement = pdfText(await render(invoice({ invoiceType: 'pelunasan', parentInvoiceNumber: 'INV-2026-0040' })));
    has(settlement, 'INVOICE PELUNASAN');
    has(settlement, 'INV-2026-0040');
  });

  it('leads with the amount due and the due date', async () => {
    const text = pdfText(await render(invoice()));
    has(text, 'Total Tagihan');
    has(text, 'Jatuh Tempo 15 Desember 2026');
    has(pdfText(await render(invoice({ dueDate: '2026-12-01' }))), 'Lewat jatuh tempo');
    has(pdfText(await render(invoice({ status: 'paid' }))), 'Lunas');
  });

  it('prints the bank accounts and QRIS from the business, not the notes', async () => {
    const business = {
      name: 'Studio Rina',
      email: '',
      address: '',
      bankAccounts: [{ bank: 'BCA', accountNumber: '4400136641', accountName: 'Rina Wijaya' }],
      qris: 'asset:o/q',
    };
    const buf = await render(invoice({ business, notes: 'Mohon cantumkan nomor invoice.' }), 'modern', '', LOGO);
    const text = pdfText(buf);
    has(text, 'Pembayaran');
    has(text, 'Transfer bank');
    has(text, '4400136641');
    has(text, 'Atas nama: Rina Wijaya');
    has(text, 'Scan QRIS untuk membayar');
    has(text, 'Catatan');
    expect(imageCount(buf)).toBeGreaterThan(0);
    expect(imageCount(await render(invoice({ business: { ...business, qris: '' } }), 'modern', '', LOGO))).toBe(0);

    // Nothing left to pay: no payment block.
    const paid = pdfText(await render(invoice({ business, status: 'paid' }), 'modern', '', LOGO));
    expect(squash(paid)).not.toContain('4400136641');
  });

  it('signs off with the signature, company stamp, signer and a LUNAS stamp (F4-03)', async () => {
    const business = {
      name: 'Studio Rina',
      email: '',
      address: '',
      signature: 'asset:o/s',
      stamp: 'asset:o/c',
      signerName: 'Rina Wijaya',
      signerTitle: 'Direktur',
    };
    for (const template of INVOICE_TEMPLATES) {
      const buf = await render(invoice({ business, status: 'paid' }), template, '', '', LOGO, LOGO);
      const text = pdfText(buf);
      has(text, 'Hormat kami,');
      has(text, 'Rina Wijaya');
      has(text, 'Direktur');
      expect(squash(text).match(/lunas/g)?.length).toBeGreaterThanOrEqual(2);
      expect(imageCount(buf)).toBeGreaterThan(0);
      expect(pageCount(buf)).toBe(1);
    }

    const dp = pdfText(await render(invoice({ status: 'partially_paid', invoiceType: 'dp', amountPaid: 500_000, balanceDue: 1_665_000 })));
    has(dp, 'DP DITERIMA');
    has(pdfText(await render(invoice({ status: 'paid', language: 'en' }))), 'PAID');

    // Nothing to sign or stamp: no closing.
    const plain = pdfText(await render(invoice()));
    expect(squash(plain)).not.toContain('hormatkami');
  });
});
