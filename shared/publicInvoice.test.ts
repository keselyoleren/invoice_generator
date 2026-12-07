import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { fitPublicImages, isPublicToken, newPublicToken, publicInvoiceData } from './publicInvoice';

describe('public invoice', () => {
  it('makes distinct tokens of 32 letters and digits', () => {
    const random = (b: Uint8Array) => Uint8Array.from(randomBytes(b.length));
    const tokens = new Set(Array.from({ length: 200 }, () => newPublicToken(random)));
    expect(tokens.size).toBe(200);
    for (const t of tokens) expect(isPublicToken(t)).toBe(true);
  });

  it('copies only public fields and replaces the logo', () => {
    const data = publicInvoiceData(
      { invoiceNumber: 'A', total: 5, createdBy: 'uid', customerId: 'c', publicToken: 't', viewedAt: 'x', business: { name: 'B', logo: 'asset:o/1' } },
      { logo: 'data:image/png;base64,xx' }
    );
    expect(data).toEqual({ invoiceNumber: 'A', total: 5, business: { name: 'B', logo: 'data:image/png;base64,xx' } });
  });

  it('replaces the QRIS image and keeps the bank accounts', () => {
    const bankAccounts = [{ bank: 'BCA', accountNumber: '1', accountName: 'R' }];
    const data = publicInvoiceData(
      { invoiceNumber: 'A', business: { name: 'B', logo: '', qris: 'asset:o/q', bankAccounts } },
      { logo: '', qris: 'data:image/png;base64,qq' }
    );
    expect(data.business).toEqual({ name: 'B', logo: '', qris: 'data:image/png;base64,qq', bankAccounts });
  });

  it('replaces the signature and stamp, and leaves out what the invoice does not have', () => {
    const data = publicInvoiceData(
      { invoiceNumber: 'A', business: { name: 'B', logo: '', signature: 'asset:o/s', stamp: 'asset:o/c', signerName: 'Rina' } },
      { logo: '', qris: 'data:q', signature: 'data:s', stamp: 'data:c' }
    );
    expect(data.business).toEqual({ name: 'B', logo: '', signature: 'data:s', stamp: 'data:c', signerName: 'Rina' });
  });

  it('drops the stamp, then the signature, when the images would not fit one document', () => {
    const images = { logo: 'L'.repeat(40), qris: 'Q'.repeat(40), signature: 'S'.repeat(15), stamp: 'C'.repeat(15) };
    expect(fitPublicImages(images, 110)).toEqual(images);
    expect(fitPublicImages(images, 100)).toEqual({ ...images, stamp: '' });
    expect(fitPublicImages(images, 90)).toEqual({ ...images, stamp: '', signature: '' });
  });
});
