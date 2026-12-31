import { describe, expect, it } from 'vitest';
import { claimPaymentNote, claimProblem, proofMatchesType } from './paymentClaims';

const claim = { amount: 500_000, date: '2026-12-07', method: 'transfer' as const };

describe('payment claims', () => {
  it('accepts a claim up to the balance, dated up to a day ahead', () => {
    expect(claimProblem(claim, 500_000, '2026-12-07')).toBeNull();
    expect(claimProblem({ ...claim, date: '2026-12-08' }, 500_000, '2026-12-07')).toBeNull();
    expect(claimProblem({ ...claim, payerName: 'Rina', note: 'via BCA' }, 1_000_000, '2026-12-07')).toBeNull();
  });

  it('refuses a missing or too large amount, a bad date or method, and long text', () => {
    expect(claimProblem({ ...claim, amount: 0 }, 500_000, '2026-12-07')).toBe('Isi jumlah yang dibayar.');
    expect(claimProblem({ ...claim, amount: NaN }, 500_000, '2026-12-07')).toBe('Isi jumlah yang dibayar.');
    expect(claimProblem({ ...claim, amount: 600_000 }, 500_000, '2026-12-07')).toBe('Jumlahnya melebihi sisa tagihan.');
    expect(claimProblem({ ...claim, date: '2026-12-09' }, 500_000, '2026-12-07')).toBe('Isi tanggal pembayaran.');
    expect(claimProblem({ ...claim, date: 'kemarin' }, 500_000, '2026-12-07')).toBe('Isi tanggal pembayaran.');
    expect(claimProblem({ ...claim, method: 'cash' as never }, 500_000, '2026-12-07')).toBe('Pilih cara pembayaran.');
    expect(claimProblem({ ...claim, payerName: 'x'.repeat(121) }, 500_000, '2026-12-07')).toBe('Nama terlalu panjang.');
    expect(claimProblem({ ...claim, amount: 0 }, 500_000, '2026-12-07', true)).toBe('Enter the amount you paid.');
  });

  it('checks that a proof file is what it says', () => {
    const bytes = (...b: number[]) => Uint8Array.from([...b, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(proofMatchesType(bytes(0xff, 0xd8, 0xff), 'image/jpeg')).toBe(true);
    expect(proofMatchesType(bytes(0x89, 0x50, 0x4e, 0x47), 'image/png')).toBe(true);
    expect(proofMatchesType(new TextEncoder().encode('%PDF-1.7'), 'application/pdf')).toBe(true);
    expect(proofMatchesType(new TextEncoder().encode('RIFF....WEBPVP8 '), 'image/webp')).toBe(true);
    expect(proofMatchesType(new TextEncoder().encode('<script>alert(1)</script>'), 'image/png')).toBe(false);
    expect(proofMatchesType(bytes(0xff, 0xd8, 0xff), 'text/html')).toBe(false);
  });

  it('notes where a payment came from', () => {
    expect(claimPaymentNote({})).toBe('Konfirmasi pelanggan');
    expect(claimPaymentNote({ payerName: ' Rina ', note: 'BCA' })).toBe('Konfirmasi pelanggan · a.n. Rina · BCA');
  });
});
