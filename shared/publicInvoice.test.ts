import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { isPublicToken, newPublicToken, publicInvoiceData } from './publicInvoice';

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
      'data:image/png;base64,xx'
    );
    expect(data).toEqual({ invoiceNumber: 'A', total: 5, business: { name: 'B', logo: 'data:image/png;base64,xx' } });
  });
});
