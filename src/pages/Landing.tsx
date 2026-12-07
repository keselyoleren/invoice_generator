import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import '@fontsource-variable/archivo/wdth.css';
import BrandLogo, { BrandMark } from '../components/BrandLogo';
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

const SIGNUP = '/login';

/** Pricing as it stands; change here when paid plans start. */
const PRICING = {
  now: 'Gratis selama masa perkenalan',
  nowNote: 'Semua fitur di halaman ini bisa Anda pakai tanpa bayar dan tanpa kartu kredit.',
  later: `Nanti akan ada paket Pro ${rp(49_000)}/bulan. Kami kabari jauh hari sebelumnya, dan invoice dasar tetap gratis.`,
};

/** Headlines: Archivo, narrowed, like the lettering on a receipt or a rubber stamp. */
const display = 'font-display [font-stretch:72%]';

const PAINS = [
  { quote: '“Kak, DP-nya sudah ditransfer ya.”', then: 'Ke rekening yang mana, untuk invoice yang mana? Anda buka m-banking dan mencocokkan satu per satu.' },
  { quote: 'Pelunasan proyek bulan lalu…', then: 'sudah masuk atau belum? Jawabannya tersebar di chat, Excel, dan ingatan Anda.' },
  { quote: '“Mohon invoice-nya dicap dan ditandatangani.”', then: 'Bagian keuangan klien korporat mengembalikan invoice Anda. Cetak, cap, scan, kirim ulang.' },
  { quote: 'Mau mengingatkan, tapi sungkan.', then: 'Jadi Anda menunggu. Uangnya juga ikut menunggu.' },
];

const STEPS = [
  { day: 'Sen, 2 Des', title: 'Kirim invoice DP 50%', text: 'Lewat WhatsApp atau email. Klien membuka link berisi invoice, rekening Anda, dan QRIS. Tanpa daftar, tanpa aplikasi.' },
  { day: 'Sel, 3 Des', title: 'Anda tahu invoicenya sudah dibuka', text: 'Tanda “Dilihat” muncul di daftar invoice. Tidak perlu bertanya “sudah diterima, Bu?”.' },
  { day: 'Jum, 6 Des', title: 'Belum bayar? Satu ketukan', text: '“Ingatkan via WhatsApp” membuka pesan sopan yang sudah tertulis, berisi sisa tagihan dan link. Dikirim dari nomor Anda sendiri.' },
  { day: 'Sab, 7 Des', title: 'Klien menekan “Saya sudah bayar”', text: 'Lengkap dengan jumlah dan foto bukti transfer. Anda cek mutasi, tekan Konfirmasi, dan pembayaran tercatat.' },
  { day: 'Kam, 19 Des', title: 'Invoice pelunasan dari invoice DP', text: 'Satu klik. Item dan klien terbawa, sisa tagihan terhitung sendiri.' },
  { day: 'Sen, 23 Des', title: 'Lunas', text: 'PDF bercap dan bertanda tangan untuk arsip klien, dengan stempel LUNAS.', stamp: true },
];

const COMPARE: { row: string; old: string; ours: string }[] = [
  { row: 'Invoice PDF yang rapi', old: 'Bisa, dari template Word', ours: '4 template, PDF dengan teks asli' },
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
    <h2 className={cn(display, 'mt-3 text-[2.1rem] font-extrabold leading-[1.02] tracking-[-0.01em] text-neutral-950 sm:text-5xl')}>{children}</h2>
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

const Landing = () => {
  useEffect(() => {
    document.title = `${BRAND.name}: tagih DP sampai lunas, tanpa canggung`;
    return () => {
      document.title = BRAND.name;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#faf8f3] text-neutral-800 antialiased">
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
            <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-700 hover:text-neutral-950">
              Masuk
            </Link>
            <Link to={SIGNUP} className="rounded-lg bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-white hover:bg-neutral-800">
              Coba gratis
            </Link>
          </div>
        </nav>
      </header>

      <main id="isi">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pb-24 lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-neutral-900/10 bg-white px-3 py-1 text-xs font-medium text-neutral-600">
              <span className="h-1.5 w-1.5 rounded-full bg-primary-600" aria-hidden />
              Untuk agensi, studio, dan workshop yang dibayar bertahap
            </p>
            <h1 className={cn(display, 'mt-6 text-[3.2rem] font-black uppercase leading-[0.9] tracking-[-0.01em] text-neutral-950 sm:text-7xl lg:text-[5.2rem]')}>
              Dari DP sampai
              <span className="my-2 block sm:my-3">
                <Stamp className="stamp-in -rotate-6 px-2 font-sans text-[0.7em] tracking-[0.1em]">Lunas</Stamp>
              </span>
              <span className="block text-primary-700">
                tanpa <span className="whitespace-nowrap">nagih&#8209;nagih.</span>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-neutral-600">
              Tagihin mencatat uang muka, cicilan, dan pelunasan setiap proyek. Klien membayar dari link invoice, menekan{' '}
              <span className="font-semibold text-neutral-900">“Saya sudah bayar”</span>, dan Anda tinggal konfirmasi. Kalau perlu mengingatkan,
              pesannya sudah siap dan dikirim dari WhatsApp Anda sendiri.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Cta>Buat invoice pertama, gratis</Cta>
              <a href="#cara-kerja" className="inline-flex items-center justify-center px-2 py-3 text-[15px] font-semibold text-neutral-700 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-700">
                Lihat satu proyek dari awal sampai lunas
              </a>
            </div>
            <p className="mt-5 text-sm text-neutral-500">
              Tanpa kartu kredit. Uang klien masuk langsung ke rekening Anda, tanpa potongan dari Tagihin.
            </p>
          </div>

          {/* The product, as one job in progress */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-[28rem]">
            <InvoiceMock className="relative z-10" />
            <ClaimMock className="relative z-20 -mt-16 ml-auto mr-[-0.5rem] w-56 rotate-[2deg] sm:mr-[-2rem]" />
          </div>
        </section>

        {/* The real problem */}
        <section className="border-y border-neutral-900/5 bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:py-24">
            <SectionTitle kicker="Masalahnya">
              Membuat invoice itu gampang.
              <br />
              <span className="text-neutral-400">Menagihnya yang capek.</span>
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
          <p className="mt-4 max-w-2xl text-lg text-neutral-600">Tiga minggu, dua invoice, nol pesan canggung.</p>
          <ol className="relative mt-12 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative border-t-2 border-neutral-900 pt-5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-xs uppercase tracking-wider text-neutral-500">{s.day}</span>
                  <span className={cn(display, 'text-4xl font-black text-neutral-200')} aria-hidden>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-neutral-950">
                  {s.stamp ? <Stamp className="-rotate-3 text-base">Lunas</Stamp> : s.title}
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
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-300">Untuk klien korporat</p>
                <h2 className={cn(display, 'mt-3 text-[2.1rem] font-extrabold leading-[1.02] text-white sm:text-5xl')}>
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
                <h2 className={cn(display, 'mt-3 text-[2.1rem] font-extrabold leading-[1.02] text-white sm:text-5xl')}>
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
                <h2 className={cn(display, 'mt-3 text-[2.1rem] font-extrabold leading-[1.02] text-white sm:text-5xl')}>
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
          <div className="mt-10 overflow-hidden rounded-2xl border border-neutral-900/10 bg-white">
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
              <p className={cn(display, 'text-7xl font-black text-neutral-950')}>Rp0</p>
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
            <h2 className={cn(display, 'mx-auto max-w-3xl text-[2.6rem] font-black uppercase leading-[0.95] sm:text-6xl')}>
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
