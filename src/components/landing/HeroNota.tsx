import { Link } from 'react-router-dom';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import { BrandMark } from '../BrandLogo';
import { BRAND } from '../../config/brand';
import { EXAMPLE } from './example';
import { Stamp } from './Mockups';

/*
 * The hero of the landing page: the promise printed as a shop receipt (nota),
 * each line one thing Tagihin does, totalled to "Sisa tagihan Rp 0" and
 * stamped LUNAS. Every line is something the app does today.
 */

const LINES: [string, string][] = [
  ['Kirim invoice ke klien', '1 link'],
  ['Klien membukanya', 'tanda Dilihat'],
  ['DP, cicilan, pelunasan', 'tercatat'],
  ['Ingatkan via WhatsApp Anda', '1 ketukan'],
  ['Bukti transfer dari klien', 'menempel'],
  ['Cap & tanda tangan', 'otomatis'],
  ['Nagih-nagih', '0×'],
];

/** Today as on a printed receipt: 07/12/2026. */
const today = () => new Date().toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });

const Leader = ({ label, value }: { label: string; value: string }) => (
  <li className="flex items-baseline gap-2">
    <span>{label}</span>
    <span className="mb-[0.3em] min-w-4 flex-1 border-b-2 border-dotted border-neutral-300" aria-hidden />
    <span className="whitespace-nowrap font-semibold text-neutral-950">{value}</span>
  </li>
);

const HeroNota = ({ to }: { to: string }) => (
  <div className="mx-auto w-full max-w-[34rem] -rotate-[0.6deg] drop-shadow-[0_18px_30px_rgba(60,45,20,0.16)]">
    <div className="nota-edges bg-white px-5 pb-12 pt-10 font-receipt text-[13px] text-neutral-700 sm:px-10 sm:text-[14.5px]">
      <div className="flex flex-col items-center text-center">
        <BrandMark className="h-9 w-9" />
        <p className="mt-2 font-semibold uppercase tracking-[0.35em] text-neutral-950">{BRAND.name}</p>
        <p className="mt-1 text-[11px] uppercase tracking-[0.2em] text-neutral-500 sm:text-xs">
          Nota No. {EXAMPLE.number.slice(-4)} · {today()}
        </p>
      </div>

      <h1 className="mt-6 border-y-2 border-dashed border-neutral-300 py-5 text-center type-display type-shout text-[2rem] text-neutral-950 sm:text-[2.9rem]">
        Dari DP sampai lunas, <span className="text-primary-700">tanpa nagih&#8209;nagih.</span>
      </h1>

      <ul className="mt-5 space-y-2.5">
        {LINES.map(([label, value]) => (
          <Leader key={label} label={label} value={value} />
        ))}
      </ul>

      <div className="relative mt-5 border-t-2 border-neutral-900 pt-4">
        <div className="flex items-baseline justify-between text-base font-semibold uppercase tracking-wider text-neutral-950 sm:text-lg">
          <span>Sisa tagihan</span>
          <span>Rp 0</span>
        </div>
        <Stamp className="stamp-in absolute left-1/2 top-[3.6rem] -translate-x-1/2 -rotate-[8deg] text-3xl sm:top-[3.9rem] sm:text-4xl">Lunas</Stamp>
      </div>

      <p className="mt-24 text-center text-[12px] leading-relaxed text-neutral-500 sm:text-[13px]">
        Uang klien masuk langsung ke rekening Anda.
        <br />
        Tagihin tidak memotong sepeser pun.
      </p>

      <Link
        to={to}
        className="mt-6 flex w-full items-center justify-center rounded-md bg-neutral-950 px-5 py-3.5 font-sans text-[15px] font-semibold text-white transition hover:bg-primary-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
      >
        Buat invoice pertama, gratis →
      </Link>
      <p className="mt-3 text-center text-[11px] uppercase tracking-[0.2em] text-neutral-500">Terima kasih · Tanpa kartu kredit</p>
    </div>
  </div>
);

export default HeroNota;
