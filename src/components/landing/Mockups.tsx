import { Check, CheckCheck, FileText, Paperclip } from 'lucide-react';
import { DEFAULT_MESSAGES, renderMessage } from '../../utils/messages';
import { EXAMPLE, rp } from './example';
import { cn } from '../ui/cn';

/*
 * Pieces of the product drawn in HTML for the landing page. One example job
 * runs through all of them (Studio Senja billing PT Arunika Kreasi), so the
 * page tells a single story. The amounts and texts are the app's own: the
 * reminder is the default template, rendered.
 */



/** The rubber stamp of the invoice document (LUNAS, DP DITERIMA), the page's motif. */
export const Stamp = ({ children, className, tone = 'teal' }: { children: string; className?: string; tone?: 'teal' | 'amber' }) => (
  <span
    className={cn(
      'inline-block select-none rounded-md border-[3px] px-3 py-0.5 font-sans font-extrabold uppercase leading-tight tracking-[0.14em]',
      tone === 'teal' ? 'border-primary-700 text-primary-700' : 'border-warning-600 text-warning-700',
      className
    )}
  >
    {children}
  </span>
);

const Row = ({ label, value, strong, className }: { label: string; value: string; strong?: boolean; className?: string }) => (
  <div className={cn('flex items-baseline justify-between gap-4', className)}>
    <span className="text-neutral-500">{label}</span>
    <span className={cn('tabular-nums', strong ? 'font-bold text-neutral-900' : 'text-neutral-700')}>{value}</span>
  </div>
);

/** The invoice as the client sees it, a down payment received. */
export const InvoiceMock = ({ className }: { className?: string }) => (
  <div className={cn('relative rounded-2xl border border-neutral-200 bg-white p-5 text-[13px] shadow-[0_1px_0_rgba(0,0,0,0.04),0_24px_48px_-24px_rgba(15,118,110,0.35)] sm:p-6', className)}>
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-400">Invoice</p>
        <p className="mt-0.5 font-mono text-[13px] text-neutral-700">{EXAMPLE.number}</p>
      </div>
      <p className="text-right text-sm font-bold text-neutral-900">{EXAMPLE.business}</p>
    </div>
    <div className="mt-5 grid grid-cols-2 gap-4 text-[12px]">
      <div>
        <p className="text-neutral-400">Tagihan kepada</p>
        <p className="font-semibold text-neutral-900">{EXAMPLE.client}</p>
      </div>
      <div className="text-right">
        <p className="text-neutral-400">Jatuh tempo</p>
        <p className="font-semibold text-neutral-900">{EXAMPLE.due}</p>
      </div>
    </div>
    <div className="mt-5 border-y border-dashed border-neutral-200 py-3">
      <Row label="Desain identitas brand" value={rp(9_000_000)} />
      <Row label="Panduan brand 40 hlm." value={rp(3_500_000)} className="mt-1.5" />
    </div>
    <div className="mt-3 space-y-1.5">
      <Row label="Total" value={rp(EXAMPLE.total)} strong />
      <Row label="DP 50% diterima" value={`− ${rp(EXAMPLE.dp)}`} />
      <Row label="Sisa tagihan" value={rp(EXAMPLE.total - EXAMPLE.dp)} strong className="text-[15px]" />
    </div>
    <div className="mt-4 border-t border-neutral-100 pt-4 pb-10">
      <Stamp className="stamp-in -rotate-[7deg] text-base opacity-90">DP diterima</Stamp>
    </div>
  </div>
);

/** The reminder as it arrives in the client's WhatsApp, from the business's own number. */
export const WhatsAppMock = ({ className }: { className?: string }) => {
  const text = renderMessage(DEFAULT_MESSAGES.id.reminder, {
    pelanggan: EXAMPLE.contact,
    nomor: EXAMPLE.number,
    bisnis: EXAMPLE.business,
    sisa: rp(EXAMPLE.total - EXAMPLE.dp),
    tempo: `jatuh tempo ${EXAMPLE.dueLong}`,
    link: 'tagihin.app/i/7Kq…',
    total: rp(EXAMPLE.total),
    jatuh_tempo: EXAMPLE.dueLong,
    dibayar: rp(EXAMPLE.dp),
  });
  return (
    <div className={cn('overflow-hidden rounded-[1.75rem] border border-neutral-200 bg-[#efeae2] shadow-xl', className)}>
      <div className="flex items-center gap-2.5 bg-[#075e54] px-4 py-3 text-white">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold">SS</span>
        <div className="leading-tight">
          <p className="text-sm font-semibold">{EXAMPLE.business}</p>
          <p className="text-[11px] text-white/75">nomor yang sudah klien simpan</p>
        </div>
      </div>
      <div className="p-3">
        <div className="ml-auto max-w-[92%] whitespace-pre-line rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[12.5px] leading-snug text-neutral-800 shadow-sm">
          {text}
          <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-neutral-500">
            09.12 <CheckCheck size={13} className="text-sky-500" aria-hidden />
          </span>
        </div>
      </div>
    </div>
  );
};

/** What the owner sees after the client taps "Saya sudah bayar". */
export const ClaimMock = ({ className }: { className?: string }) => (
  <div className={cn('rounded-2xl border border-warning-200 bg-white p-4 text-[13px] shadow-lg', className)}>
    <p className="text-[11px] font-semibold uppercase tracking-wider text-warning-700">Menunggu konfirmasi</p>
    <p className="mt-1.5 text-base font-bold tabular-nums text-neutral-900">{rp(EXAMPLE.dp)}</p>
    <p className="text-xs text-neutral-500">21 Des · QRIS · a.n. Arunika Kreasi</p>
    <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary-700">
      <Paperclip size={12} aria-hidden /> bukti-transfer.jpg
    </p>
    <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-semibold">
      <span className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary-700 py-1.5 text-white">
        <Check size={13} aria-hidden /> Konfirmasi
      </span>
      <span className="rounded-lg border border-neutral-200 py-1.5 text-center text-neutral-700">Tolak</span>
    </div>
  </div>
);

/** The bottom of a PDF: company stamp over the signature, and the LUNAS stamp. */
export const SignoffMock = ({ className }: { className?: string }) => (
  <div className={cn('rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6', className)}>
    <div className="space-y-1.5 text-[13px]">
      <Row label="Total" value={rp(EXAMPLE.total)} />
      <Row label="Sudah dibayar" value={rp(EXAMPLE.total)} strong />
    </div>
    <div className="mt-8 flex items-end justify-between gap-2 sm:gap-4">
      <Stamp className="stamp-in mb-6 shrink-0 -rotate-[10deg] text-lg xs:text-xl sm:text-2xl">Lunas</Stamp>
      <div className="w-[8.5rem] min-w-0 text-center xs:w-40 sm:w-52">
        <p className="text-[11px] text-neutral-500">Hormat kami,</p>
        <div className="relative mx-auto h-20 w-[8.5rem] xs:w-40 sm:w-48">
          {/* Company stamp */}
          <svg viewBox="0 0 100 100" className="absolute left-0 top-0 h-16 w-16 xs:h-[4.5rem] xs:w-[4.5rem] text-violet-600/70 sm:h-20 sm:w-20" aria-hidden>
            <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="4" />
            <circle cx="50" cy="50" r="31" fill="none" stroke="currentColor" strokeWidth="2" />
            <text x="50" y="47" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">STUDIO</text>
            <text x="50" y="60" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">SENJA</text>
          </svg>
          {/* Signature */}
          <svg viewBox="0 0 160 70" className="absolute right-0 top-3 h-16 w-24 text-[#1e3a8a] xs:w-28 sm:w-36" aria-hidden>
            <path
              d="M8 50 C 22 10, 34 12, 36 44 S 52 62, 60 30 S 74 6, 82 40 C 88 62, 104 54, 112 32 S 132 20, 152 30"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="border-t border-neutral-300 pt-1">
          <p className="text-sm font-bold text-neutral-900">Rina Wijaya</p>
          <p className="text-[11px] text-neutral-500">Direktur</p>
        </div>
      </div>
    </div>
  </div>
);

/** A few rows of the Excel export. */
export const SheetMock = ({ className }: { className?: string }) => {
  const rows = [
    ['INV/2026/11/0031', 'CV Bumi Raya', 'Lunas', '8.400.000', '0'],
    ['INV/2026/12/0004', 'Kopi Tepian', 'Jatuh Tempo', '3.250.000', '3.250.000'],
    ['INV/2026/12/0007', 'PT Arunika Kreasi', 'DP / Sebagian', '12.500.000', '6.250.000'],
  ];
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-neutral-200 bg-white text-[12px] shadow-sm', className)}>
      <div className="flex items-center gap-2 border-b border-neutral-200 bg-[#107c41] px-3 py-2 text-white">
        <FileText size={14} aria-hidden />
        <span className="font-semibold">tagihin-studio-senja-2026-12-07.xlsx</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] border-collapse">
          <thead>
            <tr className="bg-[#e6f4f1] text-left text-neutral-800">
              {['Nomor', 'Pelanggan', 'Status', 'Total', 'Sisa'].map(h => (
                <th key={h} className="border border-neutral-200 px-2 py-1.5 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r[0]}>
                {r.map((c, i) => (
                  <td key={i} className={cn('border border-neutral-200 px-2 py-1.5 text-neutral-700', i >= 3 && 'text-right tabular-nums', i === 0 && 'font-mono')}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-1 border-t border-neutral-200 bg-neutral-50 px-2 pt-1 text-[11px]">
        {['Invoice', 'Item', 'Pembayaran', 'Pelanggan'].map((s, i) => (
          <span key={s} className={cn('rounded-t px-2 py-1', i === 0 ? 'bg-white font-semibold text-[#107c41] shadow-sm' : 'text-neutral-500')}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
};
