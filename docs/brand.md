# Brand Tagihin

Panduan singkat identitas brand (F3-01) dan design token (F3-02).

## Nama & suara

- **Nama produk:** Tagihin. Ditulis dengan huruf T kapital saja, tanpa spasi dan tanpa titik.
- **Tagline:** Invoice rapi, tagihan cepat lunas.
- **Deskripsi singkat:** Buat invoice, catat DP & pelunasan, pantau jatuh tempo.
- **Bahasa:** Bahasa Indonesia yang ramah dan lugas, dengan sapaan "Anda". Hindari jargon akuntansi; pakai istilah yang dipakai UMKM sehari-hari (DP, pelunasan, jatuh tempo, lunas).
- Nama, tagline, dan deskripsi didefinisikan di `src/config/brand.ts`. `index.html` mengulangnya karena file itu statis, jadi ubah keduanya bersamaan.

## Logo

| Aset | File | Pakai untuk |
|---|---|---|
| Mark (SVG) | `public/favicon.svg`, komponen `BrandMark` | Favicon, ikon aplikasi, avatar |
| Wordmark | komponen `BrandLogo` (mark + nama) | Header, halaman login, onboarding |
| Apple touch icon | `public/apple-touch-icon.png` (sumber: `brand/apple-touch-icon.svg`) | Ikon di layar utama iOS |
| Open Graph | `public/og-image.png` 1200×630 (sumber: `brand/og-image.svg`) | Pratinjau link di WhatsApp, media sosial |

- **Mark:** struk/nota putih dengan tanda centang, di atas kotak teal bersudut membulat. Artinya: tagihan yang sudah lunas.
- **Jarak aman:** minimal ¼ lebar mark di semua sisi. Ukuran minimum 16 px (favicon) atau 24 px di UI.
- **Jangan:** mengubah warna mark selain teal atau putih, memberi gradien atau bayangan tebal, memutar, atau meregangkan mark.
- **Membuat ulang PNG dari sumber SVG:**
  ```bash
  rsvg-convert -w 180 -h 180 brand/apple-touch-icon.svg -o public/apple-touch-icon.png
  rsvg-convert -w 1200 -h 630 brand/og-image.svg -o public/og-image.png
  ```

## Warna

Semua warna UI berasal dari token di `src/index.css` (CSS variables), yang dipetakan ke Tailwind di `tailwind.config.js`. **Untuk mengganti warna brand, cukup ubah nilai `--primary-*`.** Komponen tidak boleh memakai palet mentah seperti `blue-600` atau `gray-500`; pakai token. Nantinya token ini juga bisa ditimpa per workspace.

| Token | Peran | Nilai utama |
|---|---|---|
| `primary` | Brand: tombol utama, link, fokus, elemen aktif | **#0F766E** (`primary-700`, juga `primary`) |
| `success` | Lunas, berhasil | emerald (#059669 = 600) |
| `warning` | Menunggu pembayaran, outstanding, sisa tagihan | amber (#D97706 = 600) |
| `danger` | Jatuh tempo, error, hapus | red (#DC2626 = 600) |
| `info` | DP / dibayar sebagian; sorotan netral. **Bukan** warna brand | blue (#2563EB = 600) |
| `neutral` | Teks, garis, latar | slate (#0F172A = 900 untuk teks utama) |

Setiap token punya skala 50–950. Aturan pemakaian:

- **Tombol utama:** `bg-primary-700 hover:bg-primary-800 text-white` (kontras 5,5:1).
- **Teks atau link teal di latar putih:** minimal `primary-700`. `primary-600` ke bawah hanya untuk ikon dan garis, karena kontrasnya 3,7:1 dan tidak cukup untuk teks kecil.
- **Fokus:** `focus:ring-primary-600`.
- **Latar halaman:** `neutral-50`; kartu: putih dengan `border-neutral-100/200`.
- **Gradien:** tidak dipakai, termasuk teks bergradien. Gunakan warna solid dari token.
- **Dokumen invoice** (`InvoicePreview`, swatch di `TemplateSelector`) memakai warna template miliknya sendiri, bukan token aplikasi, karena dokumen itu membawa brand bisnis pengguna (F4).

## Tipografi

- **Font:** Plus Jakarta Sans (variable, di-host sendiri lewat `@fontsource-variable/plus-jakarta-sans`, tanpa Google Fonts), dengan fallback ke font sistem. Dipasang sebagai `font-sans` Tailwind.
- **Skala:** pakai skala bawaan Tailwind.
  - Judul halaman: `text-2xl`–`text-3xl font-bold`
  - Judul kartu atau section: `text-base`–`text-lg font-semibold`
  - Isi: `text-sm`
  - Keterangan: `text-xs`
- **Angka uang:** `font-bold`; nilai besar boleh `font-extrabold`.

## Bentuk

- **Radius:** `rounded-xl` untuk tombol dan input, `rounded-2xl` untuk kartu dan panel, `rounded-full` untuk badge.
- **Bayangan:** `shadow-sm` untuk kartu, `shadow-md` untuk tombol utama. Hindari bayangan berwarna.

## Komponen UI

Komponen dasar ada di `src/components/ui` dan diimpor dari satu tempat: `import { Button, Field, Input } from '../components/ui'`. Halaman tidak menulis ulang kelas tombol, input, atau kartu; kalau butuh variasi, tambahkan prop di komponennya.

| Komponen | Pakai untuk |
|---|---|
| `Button`, `ButtonLink` | Aksi dan link berbentuk tombol. Varian `primary`, `secondary`, `ghost`, `danger`, `success`; ukuran `sm`, `md`, `lg`, `icon`; prop `loading` dan `icon` |
| `Field` | Label, hint, dan pesan error untuk satu kontrol. Menghubungkan `id`, `aria-describedby`, dan `aria-invalid` otomatis |
| `Input`, `Textarea`, `Select` | Kontrol teks. `Input` punya `leading`/`trailing` untuk ikon atau tombol di dalam field |
| `CurrencyInput` | Nominal IDR/USD dengan pemisah ribuan |
| `Combobox`, `Dropdown`, `Modal` | Berbasis Headless UI: keyboard dan fokus sudah ditangani |
| `Card`, `CardHeader` | Panel putih berbingkai |
| `Badge`, `StatusBadge` | Label kecil; `StatusBadge` untuk status invoice |
| `Alert` | Pesan error, berhasil, atau catatan |
| `EmptyState`, `Skeleton`, `Spinner`, `PageSpinner` | Keadaan kosong dan memuat |
| `SegmentedControl`, `Divider`, `Table` | Pilihan sebaris, pemisah berlabel, tabel data |
| `PageHeader` | Judul halaman, deskripsi, dan tombol aksi di kanan |

Kelas yang dipakai bersama (`buttonClasses`, `controlClasses`, `labelClasses`) ada di `src/components/ui/styles.ts`, untuk elemen yang harus tampil sama tetapi bukan komponen di atas. `InvoicePreview` tidak memakai komponen ini karena ia dokumen, bukan UI aplikasi.

## Navigasi (app shell)

Semua halaman setelah login dibungkus `AppLayout` (`src/components/layout`):

- **Desktop (`lg` ke atas):** sidebar kiri berisi logo, tombol "Invoice Baru", menu utama, Pengaturan, dan menu akun.
- **HP dan tablet:** bar atas (logo + avatar) dan bottom nav dengan tombol "+" di tengah. Bottom nav disembunyikan di editor invoice karena editor punya bar aksi sendiri.
- **Menu** didefinisikan di `src/config/navigation.ts`. Tambahkan menu di sana hanya jika halamannya sudah ada; jangan tampilkan menu "segera hadir".
- **Bar yang menempel di bawah halaman** (misalnya tombol Simpan di Pengaturan) memakai `bottom-[var(--app-bottom)]` dan `lg:left-64` agar tidak tertutup bottom nav atau sidebar.
- **Halaman di dalam shell** cukup memakai `PageHeader` dan pembungkus `mx-auto max-w-* px-3 py-5 sm:px-6 sm:py-8`, tanpa `min-h-screen`.

## Form

- **Validasi:** form memakai `react-hook-form` + `zod`. Skema ditaruh di samping form-nya (`invoice-form/schema.ts`, `customers/customerSchema.ts`), dan batas panjangnya sama dengan `firestore.rules`.
- **Pesan error:** tampil di bawah field lewat `Field error=…` dan memakai bahasa sehari-hari ("Isi nama pelanggan."). Saat disimpan, fokus pindah ke field pertama yang bermasalah.
- **Nominal uang:** pakai `CurrencyInput` (pemisah ribuan `1.500.000`), bukan `type="number"`.
- **Ukuran file:** satu komponen maksimal sekitar 300 baris. Form panjang dipecah per section (lihat `src/components/invoice-form/`).
- **Isian yang belum disimpan:** form invoice menyimpannya di `localStorage` perangkat (`useDraftAutosave`) dan menawarkan untuk memulihkannya saat halaman dibuka lagi.
