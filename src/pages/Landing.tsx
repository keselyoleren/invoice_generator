import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import '@fontsource-variable/archivo/wdth.css';
import BrandLogo, { BrandMark } from '../components/BrandLogo';
import HeroNota from '../components/landing/HeroNota';
import { ClaimMock, InvoiceMock, SheetMock, SignoffMock, Stamp, WhatsAppMock } from '../components/landing/Mockups';
import { EXAMPLE, rp } from '../components/landing/example';
import { BRAND } from '../config/brand';
import { cn } from '../components/ui/cn';

/*
 * The public front page, for visitors who are not signed in (signed-in users
 * get the dashboard at the same address). Written from what buyers said
 * stops them: chasing payments, strangers messaging their clients, corporate
 * clients wanting a stamp, and losing their data. Every claim here is
 * something the app does today; no reviews or user counts until there are
 * real ones.
 */

/** Sign-up CTAs open the sign-in page on the sign-up form. */
const SIGNUP = '/login?daftar';

/** Pricing as it stands; change here when paid plans start. */
const PRICING = {
  now: 'Gratis selama masa perkenalan',
  nowNote: 'Semua fitur di halaman ini bisa Anda pakai tanpa bayar dan tanpa kartu kredit.',
  later: `Nanti akan ada paket Pro ${rp(49_000)}/bulan. Kami kabari jauh hari sebelumnya, dan invoice dasar tetap gratis.`,
};

/** Headlines: Archivo, slightly narrowed; spacing lives in .type-display (index.css). */
const display = 'type-display';

const PAINS = [
  { quote: '“Kak, DP-nya sudah ditransfer ya.”', then: 'Ke rekening yang mana, untuk invoice yang mana? Anda buka m-banking dan mencocokkan satu per satu.' },
  { quote: 'Pelunasan proyek bulan lalu…', then: 'sudah masuk atau belum? Jawabannya tersebar di chat, Excel, dan ingatan Anda.' },
  { quote: '“Mohon invoice-nya dicap dan ditandatangani.”', then: 'Bagian keuangan klien korporat mengembalikan invoice Anda. Cetak, cap, scan, kirim ulang.' },
  { quote: 'Mau mengingatkan, tapi sungkan.', then: 'Jadi Anda menunggu. Uangnya juga ikut menunggu.' },
];

/** One job in December 2026; the weekdays are the real ones. */
const STEPS = [
  { day: 'Rab, 2 Des', title: 'Kirim invoice, minta DP 50%', text: 'Lewat WhatsApp atau email. Klien membuka link berisi invoice, rekening Anda, dan QRIS. Tanpa daftar, tanpa aplikasi.' },
  { day: 'Kam, 3 Des', title: 'Anda tahu invoicenya sudah dibuka', text: 'Tanda “Dilihat” muncul di daftar invoice. Tidak perlu bertanya “sudah diterima, Bu?”.' },
  { day: 'Sen, 7 Des', title: 'DP masuk, lengkap dengan bukti', text: 'Klien menekan “Saya sudah bayar” dan melampirkan bukti transfer. Anda cek mutasi, tekan Konfirmasi, dan invoice berstempel DP DITERIMA.' },
  { day: 'Jum, 18 Des', title: 'Pelunasan jatuh tempo Senin', text: '“Ingatkan via WhatsApp” membuka pesan sopan berisi sisa tagihan dan link. Dikirim dari nomor Anda sendiri, dengan satu ketukan.' },
  { day: 'Sen, 21 Des', title: 'Pelunasan lewat QRIS', text: 'Klien membayar dan menekan “Saya sudah bayar” lagi. Anda konfirmasi, sisa tagihan menjadi nol.' },
  { day: 'Sen, 21 Des', title: 'Lunas', text: 'PDF bercap dan bertanda tangan untuk arsip klien, dengan stempel LUNAS.', stamp: true },
];

const COMPARE: { row: string; old: string; ours: string }[] = [
  { row: 'Invoice PDF yang rapi', old: 'Bisa, dari template Word', ours: '4 template, siap kirim dari HP' },
  { row: 'Siapa masih utang DP atau pelunasan', old: 'Dicatat manual di Excel', ours: 'Terlihat di daftar invoice, sisa terhitung' },
  { row: 'Tahu invoice sudah dibuka klien', old: 'Tanya lewat chat', ours: 'Tanda “Dilihat”' },
  { row: 'Mengingatkan pembayaran', old: 'Ketik ulang setiap kali', ours: 'Satu ketukan, dari nomor Anda' },
  { row: 'Klien mengirim bukti transfer', old: 'Tenggelam di chat', ours: 'Menempel di invoice, tinggal konfirmasi' },
  { row: 'Cap dan tanda tangan', old: 'Cetak, cap, scan', ours: 'Otomatis di setiap PDF' },
  { row: 'Data bisa dibawa pergi', old: 'Ya', ours: 'Ya, ekspor ke Excel kapan saja' },
];

const FAQ = [
  {
    q: 'Apakah uang dari klien lewat Tagihin?',
    a: 'Tidak. Klien membayar langsung ke rekening atau QRIS Anda sendiri. Tagihin hanya mencatat, jadi tidak ada potongan per transaksi.',
  },
  {
    q: 'Apakah klien saya harus daftar atau memasang aplikasi?',
    a: 'Tidak. Klien cukup membuka link invoice dari WhatsApp atau email, di HP atau laptop.',
  },
  {
    q: 'Pengingatnya dikirim otomatis?',
    a: 'Belum. Saat ini pengingat disiapkan Tagihin lalu Anda kirim dengan satu ketukan dari WhatsApp Anda sendiri, jadi klien menerimanya dari nomor yang sudah mereka kenal. Riwayatnya tercatat di invoice.',
  },
  {
    q: 'Bisakah invoice dipakai untuk klien korporat?',
    a: 'Bisa. Logo, cap perusahaan, tanda tangan, nama dan jabatan penanda tangan, pajak per item, serta stempel LUNAS atau DP tercetak di PDF.',
  },
  {
    q: 'Data saya disimpan di mana, dan siapa yang bisa melihatnya?',
    a: 'Di Google Cloud melalui Firebase. Hanya akun di workspace Anda yang bisa membuka datanya. Link invoice hanya bisa dibuka orang yang memegang link-nya, dan bisa Anda matikan kapan saja.',
  },
  {
    q: 'Kalau suatu saat saya berhenti memakai Tagihin?',
    a: 'Unduh semuanya ke satu file Excel: invoice, item, pembayaran, dan pelanggan. Data Anda tetap milik Anda.',
  },
];

const SectionTitle = ({ kicker, children, className }: { kicker: string; children: React.ReactNode; className?: string }) => (
  <div className={className}>
    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-700">{kicker}</p>
    <h2 className={cn(display, 'mt-3 text-[2rem] sm:text-[2.75rem] text-neutral-950')}>{children}</h2>
  </div>
);

const Cta = ({ children = 'Buat invoice pertama', className }: { children?: React.ReactNode; className?: string }) => (
  <Link
    to={SIGNUP}
    className={cn(
      'group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary-700 px-5 py-3 text-[15px] font-semibold text-white shadow-sm transition hover:bg-primary-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2',
      className
    )}
  >
    {children}
    <ArrowRight size={17} className="transition group-hover:translate-x-0.5" aria-hidden />
  </Link>
);

/** Lands each .stamp-in stamp when it scrolls into view, once. */
const useStampsInView = (root: React.RefObject<HTMLElement>) => {
  useEffect(() => {
    const stamps = Array.from(root.current?.querySelectorAll<HTMLElement>('.stamp-in') ?? []);
    const land = (el: Element) => el.classList.add('is-stamped');
    if (typeof IntersectionObserver === 'undefined') {
      stamps.forEach(land);
      return;
    }
    const io = new IntersectionObserver(
      entries => {
        for (const e of entries) {
          if (e.isIntersecting) {
            land(e.target);
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.6 }
    );
    stamps.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [root]);
};

const Landing = () => {
  const root = useRef<HTMLDivElement>(null);
  useStampsInView(root);

  useEffect(() => {
    document.title = `${BRAND.name}: tagih DP sampai lunas, tanpa canggung`;
    return () => {
      document.title = BRAND.name;
    };
  }, []);

  return (
    <div ref={root} className="landing min-h-screen bg-[#faf8f3] text-neutral-800 antialiased">
      <a href="#isi" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
        Lewati ke isi
      </a>

      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-neutral-900/5 bg-[#faf8f3]/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6" aria-label="Utama">
          <Link to="/" aria-label={`${BRAND.name}, beranda`}>
            <BrandLogo markClassName="h-8 w-8" className="text-lg" />
          </Link>
          <div className="hidden items-center gap-7 text-sm text-neutral-600 md:flex">
            <a href="#cara-kerja" className="hover:text-neutral-950">Cara kerja</a>
            <a href="#fitur" className="hover:text-neutral-950">Fitur</a>
            <a href="#harga" className="hover:text-neutral-950">Harga</a>
            <a href="#tanya" className="hover:text-neutral-950">Tanya jawab</a>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/login" className="rounded-lg px-2.5 py-2 text-sm font-semibold text-neutral-700 hover:text-neutral-950 sm:px-3">
              Masuk
            </Link>
            <Link to={SIGNUP} className="rounded-lg bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-white hover:bg-neutral-800">
              Coba gratis
            </Link>
          </div>
        </nav>
      </header>

      <main id="isi">
        {/* Hero: the promise, printed as a receipt */}
        <section className="bg-[#ebe5d6] px-4 pb-16 pt-10 sm:px-6 sm:pb-20 sm:pt-14">
          <p className="mx-auto mb-8 max-w-[34rem] text-center text-sm text-neutral-600">
            Untuk agensi, studio, dan workshop yang dibayar bertahap.
          </p>
          <HeroNota to={SIGNUP} />
          <p className="mx-auto mt-10 max-w-xl text-center text-[15px] leading-relaxed text-neutral-700 sm:text-base">
            Klien membayar dari link invoice, menekan <span className="font-semibold text-neutral-950">“Saya sudah bayar”</span>, dan Anda
            tinggal konfirmasi.{' '}
            <a href="#cara-kerja" className="font-semibold text-neutral-950 underline decoration-neutral-400 underline-offset-4 hover:decoration-neutral-950">
              Lihat satu proyek dari awal sampai lunas
            </a>
          </p>
        </section>

        {/* The real problem */}
        <section className="border-y border-neutral-900/5 bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-24">
            <SectionTitle kicker="Masalahnya">
              Membuat invoice itu gampang.
              <br />
              <span className="text-neutral-500">Menagihnya yang capek.</span>
            </SectionTitle>
            <ul className="divide-y divide-neutral-100">
              {PAINS.map(p => (
                <li key={p.quote} className="grid gap-1 py-5 first:pt-0 sm:grid-cols-[14rem_1fr] sm:gap-6">
                  <p className="text-[17px] font-semibold leading-snug text-neutral-950">{p.quote}</p>
                  <p className="leading-relaxed text-neutral-600">{p.then}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* One job, start to finish */}
        <section id="cara-kerja" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24">
          <SectionTitle kicker="Cara kerja" className="max-w-2xl">
            Satu proyek {EXAMPLE.business} untuk {EXAMPLE.client}, {rp(EXAMPLE.total)}.
          </SectionTitle>
          <p className="mt-4 max-w-2xl text-lg text-neutral-600">Tiga minggu, satu link invoice, nol pesan canggung.</p>
          <ol className="relative mt-12 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative border-t-2 border-neutral-900 pt-5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-xs uppercase tracking-wider text-neutral-500">{s.day}</span>
                  <span className={cn(display, 'text-4xl text-neutral-200')} aria-hidden>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-neutral-950">
                  {s.stamp ? <Stamp className="stamp-in -rotate-3 text-base">Lunas</Stamp> : s.title}
                </h3>
                <p className="mt-2 leading-relaxed text-neutral-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features, each answering one doubt */}
        <section id="fitur" className="scroll-mt-20 bg-neutral-950 text-neutral-300">
          <div className="mx-auto max-w-6xl space-y-24 px-4 py-20 sm:px-6 lg:py-28">
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-300">Pembayaran</p>
                <h2 className={cn(display, 'mt-3 text-[2rem] sm:text-[2.75rem] text-white')}>
                  Bukti transfer tidak lagi tenggelam di chat.
                </h2>
                <p className="mt-4 text-lg leading-relaxed">
                  Di link invoice, klien melihat rekening dan QRIS Anda, lalu menekan “Saya sudah bayar” dan mengunggah bukti transfer. Bukti itu
                  menempel di invoice yang benar. Anda cek mutasi, tekan Konfirmasi, dan sisa tagihan berkurang sendiri.
                </p>
              </div>
              <div className="relative mx-auto w-full max-w-md">
                <InvoiceMock className="relative z-10" />
                <ClaimMock className="relative z-20 -mt-16 ml-auto mr-[-0.5rem] w-56 rotate-[2deg] sm:mr-[-2rem]" />
              </div>
            </div>

            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-300">Untuk klien korporat</p>
                <h2 className={cn(display, 'mt-3 text-[2rem] sm:text-[2.75rem] text-white')}>
                  Invoice yang tidak dikembalikan bagian keuangan.
                </h2>
                <p className="mt-4 text-lg leading-relaxed">
                  Unggah cap dan tanda tangan sekali di Pengaturan. Setiap PDF keluar lengkap dengan logo, nama dan jabatan penanda tangan, dan
                  stempel <span className="font-semibold text-white">LUNAS</span> atau <span className="font-semibold text-white">DP DITERIMA</span>{' '}
                  yang menyesuaikan sendiri dengan pembayaran.
                </p>
              </div>
              <SignoffMock className="lg:ml-8" />
            </div>

            <div className="grid items-center gap-10 lg:grid-cols-2">
              <WhatsAppMock className="order-2 mx-auto w-full max-w-sm lg:order-1" />
              <div className="order-1 lg:order-2">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-300">Pengingat</p>
                <h2 className={cn(display, 'mt-3 text-[2rem] sm:text-[2.75rem] text-white')}>
                  Dari nomor Anda, bukan nomor asing.
                </h2>
                <p className="mt-4 text-lg leading-relaxed">
                  Klien Anda kenal Anda, bukan kami. Tombol “Ingatkan via WhatsApp” membuka pesan yang sudah tertulis rapi: sisa tagihan, keterangan
                  jatuh tempo, dan link pembayaran. Ubah kata-katanya sesuka Anda di Pengaturan. Setiap pengingat tercatat, jadi Anda tahu kapan
                  terakhir mengingatkan.
                </p>
              </div>
            </div>

            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-300">Data Anda</p>
                <h2 className={cn(display, 'mt-3 text-[2rem] sm:text-[2.75rem] text-white')}>
                  Bisa dibawa pergi kapan saja.
                </h2>
                <p className="mt-4 text-lg leading-relaxed">
                  Satu tombol mengunduh seluruh invoice, item, pembayaran, dan pelanggan ke Excel. Tanggal tetap tanggal, angka tetap angka,
                  siap untuk akuntan Anda. Tidak ada yang ditahan.
                </p>
              </div>
              <SheetMock />
            </div>
          </div>
        </section>

        {/* Honest comparison */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <SectionTitle kicker="Dibanding cara sekarang" className="max-w-2xl">
            Word, Excel, dan WhatsApp masih bisa. Hanya saja, semuanya Anda kerjakan sendiri.
          </SectionTitle>
          {/* Phones: one card per job; a three-column table is too narrow there. */}
          <ul className="mt-8 space-y-3 sm:hidden">
            {COMPARE.map(c => (
              <li key={c.row} className="rounded-xl border border-neutral-900/10 bg-white p-4">
                <p className="font-semibold text-neutral-950">{c.row}</p>
                <dl className="mt-2 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-neutral-500">Sekarang</dt>
                  <dd className="text-neutral-600">{c.old}</dd>
                  <dt className="font-semibold text-primary-800">Tagihin</dt>
                  <dd className="font-medium text-neutral-950">{c.ours}</dd>
                </dl>
              </li>
            ))}
          </ul>
          <div className="mt-10 hidden overflow-hidden rounded-2xl border border-neutral-900/10 bg-white sm:block">
            <table className="w-full text-left text-sm sm:text-[15px]">
              <thead>
                <tr className="border-b border-neutral-100 text-xs uppercase tracking-wider text-neutral-500">
                  <th scope="col" className="w-[38%] px-4 py-3 font-semibold sm:px-6"><span className="sr-only">Pekerjaan</span></th>
                  <th scope="col" className="px-4 py-3 font-semibold sm:px-6">Word + Excel + WA</th>
                  <th scope="col" className="bg-primary-50 px-4 py-3 font-semibold text-primary-800 sm:px-6">Tagihin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {COMPARE.map(c => (
                  <tr key={c.row}>
                    <th scope="row" className="px-4 py-3.5 font-semibold text-neutral-900 sm:px-6">{c.row}</th>
                    <td className="px-4 py-3.5 text-neutral-500 sm:px-6">{c.old}</td>
                    <td className="bg-primary-50/60 px-4 py-3.5 font-medium text-neutral-900 sm:px-6">{c.ours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Pricing */}
        <section id="harga" className="scroll-mt-20 border-y border-neutral-900/5 bg-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1fr] lg:py-24">
            <SectionTitle kicker="Harga">{PRICING.now}.</SectionTitle>
            <div className="rounded-2xl border-2 border-neutral-950 p-6 sm:p-8">
              <p className={cn(display, 'text-7xl text-neutral-950')}>Rp 0</p>
              <p className="mt-3 text-lg text-neutral-700">{PRICING.nowNote}</p>
              <p className="mt-4 border-t border-dashed border-neutral-200 pt-4 text-sm leading-relaxed text-neutral-500">{PRICING.later}</p>
              <Cta className="mt-6 w-full">Mulai sekarang</Cta>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="tanya" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24">
          <SectionTitle kicker="Tanya jawab">Yang biasanya ditanyakan dulu.</SectionTitle>
          <div className="mt-10 divide-y divide-neutral-900/10 border-y border-neutral-900/10">
            {FAQ.map(f => (
              <details key={f.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-lg font-semibold text-neutral-950 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <Plus size={20} className="mt-1 shrink-0 text-neutral-400 group-open:hidden" aria-hidden />
                  <Minus size={20} className="mt-1 hidden shrink-0 text-neutral-400 group-open:block" aria-hidden />
                </summary>
                <p className="mt-3 leading-relaxed text-neutral-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section className="px-4 pb-16 sm:px-6">
          <div className="mx-auto max-w-6xl rounded-3xl bg-primary-800 px-6 py-14 text-center text-white sm:px-12 sm:py-20">
            <h2 className={cn(display, 'type-shout mx-auto max-w-3xl text-[2.4rem] sm:text-[3.5rem]')}>
              Proyek berikutnya, <span className="text-primary-200">tagih dengan tenang.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-primary-100">Daftar dengan Google atau email, lalu kirim invoice pertama hari ini.</p>
            <Link
              to={SIGNUP}
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-[15px] font-semibold text-primary-900 hover:bg-primary-50"
            >
              Coba gratis <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-900/5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-neutral-500 sm:flex-row sm:px-6">
          <span className="inline-flex items-center gap-2">
            <BrandMark className="h-6 w-6" /> {BRAND.name} · {BRAND.tagline}
          </span>
          <span>© {new Date().getFullYear()} {BRAND.name}</span>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
