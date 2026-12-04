import { describe, expect, it } from 'vitest';
import { emailHtml, isEmail, pdfFilename, senderAddress } from './emailMessage';

describe('email message', () => {
  it('checks addresses', () => {
    expect(isEmail('a@b.co')).toBe(true);
    expect(isEmail('a@b')).toBe(false);
    expect(isEmail('a@b.co, c@d.co')).toBe(false);
  });

  it('names the sender after the business without letting it change the address', () => {
    expect(senderAddress('Tagihin <invoice@tagihin.app>', 'Studio "Kopi" <x@evil>')).toBe('"Studio Kopi x@evil via Tagihin" <invoice@tagihin.app>');
    expect(senderAddress('invoice@tagihin.app', '')).toBe('Tagihin <invoice@tagihin.app>');
  });

  it('escapes the message and links the invoice', () => {
    const html = emailHtml('Halo <b>Rina</b>\nLihat https://x.test/i/abc', { link: 'https://x.test/i/abc', buttonLabel: 'Lihat invoice', footer: 'Dikirim' });
    expect(html).toContain('Halo &lt;b&gt;Rina&lt;/b&gt;<br>');
    expect(html).toContain('<a href="https://x.test/i/abc" style="color:#0F766E">https://x.test/i/abc</a>');
    expect(html).toContain('>Lihat invoice</a>');
  });

  it('makes safe file names', () => {
    expect(pdfFilename('invoice-INV/2026/12/0001.pdf')).toBe('invoice-INV-2026-12-0001.pdf');
    expect(pdfFilename('../../etc')).toBe('..-..-etc.pdf');
    expect(pdfFilename(undefined)).toBe('invoice.pdf');
  });
});
