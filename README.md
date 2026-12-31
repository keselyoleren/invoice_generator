# Tagihin

Invoice rapi, tagihan cepat lunas. Aplikasi pembuat invoice (React + Vite + Tailwind + Firebase) dengan dukungan DP dan pelunasan.

Brand, warna (design token), dan font: lihat [`docs/brand.md`](docs/brand.md).

## Persyaratan

- Node.js 22 (lihat `.nvmrc`)
- Java 21+ untuk Firebase Emulator (Java 17 masih jalan, tapi tidak lagi didukung mulai firebase-tools 15)

## Menjalankan

```bash
npm install
npm install --prefix functions   # Cloud Functions
cp .env.example .env   # isi dengan konfigurasi project Firebase
npm run dev
```

### Dengan Firebase Emulator (tanpa project Firebase sungguhan)

```bash
npm run emulators      # terminal 1: Auth, Firestore, Storage + UI di http://127.0.0.1:4000
npm run dev:emulator   # terminal 2: aplikasi memakai .env.emulator (project demo-invoice)
```

Data emulator disimpan di `.emulator-data/` saat emulator dihentikan, dan dimuat lagi saat dijalankan.

Di mode emulator, halaman login menampilkan tombol **Emulator: masuk sebagai akun demo** (akun lokal dari `.env.emulator`), jadi tidak perlu login Google.

## Skrip

| Skrip | Fungsi |
|---|---|
| `npm run dev` | Dev server ke project Firebase di `.env` |
| `npm run dev:emulator` | Dev server ke Firebase Emulator |
| `npm run emulators` | Build Cloud Functions lalu menjalankan Firebase Emulator Suite |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (`tsc -b`) |
| `npm test` | Unit test (Vitest) |
| `npm run test:watch` | Vitest mode watch |
| `npm run test:coverage` | Unit test + laporan coverage |
| `npm run test:emulator` | Tes rules Firestore & migrasi workspace di Firebase Emulator (butuh Java) |
| `npm run test:functions` | Tes Cloud Functions di emulator Auth + Firestore + Functions (butuh Java) |
| `npm run build` | Build produksi |

CI (`.github/workflows/ci.yml`) menjalankan lint, typecheck, test, build, dan tes emulator di setiap PR ke `dev`/`main`.

## Model data

```
users/{uid}                            profil user + workspace aktif (activeOrgId)
organizations/{orgId}                  profil bisnis (workspace)
organizations/{orgId}/members/{uid}    keanggotaan + role (owner/admin/staff/viewer)
organizations/{orgId}/invoices/{id}    invoice milik workspace
organizations/{orgId}/invoices/{id}/deliveries/{id}  riwayat pengiriman (WhatsApp, email, link disalin)
organizations/{orgId}/customers/{id}   daftar pelanggan
organizations/{orgId}/settings/orderSheet  Google Sheet pesanan yang terhubung
organizations/{orgId}/orderImports/{id}    pesanan dari sheet yang sudah diproses
publicInvoices/{token}                 salinan publik invoice yang dibagikan (ditulis Cloud Function)
invoices/{id}                          data lama per-user (cadangan; dikunci setelah transisi)
```

Saat login, `bootstrapWorkspace` (`src/services/workspace.ts`) membuat workspace bila user belum punya, lalu menyalin invoice lama dari `invoices` ke workspace sekali saja (ID sama, aman diulang).

## Status invoice

Disimpan sebagai kode (`shared/invoiceStatus.ts`), label diterjemahkan di UI (`src/utils/invoiceStatus.ts`):

| Kode | Label | Arti |
|---|---|---|
| `draft` | Draf | Belum ditagihkan; tidak masuk Outstanding |
| `sent` | Terkirim | Sudah ditagihkan, belum dibayar (default invoice baru) |
| `partially_paid` | DP / Sebagian | DP sudah dibayar; sisa tagihan = total − DP |
| `paid` | Lunas | |
| `void` | Dibatalkan | Tidak masuk Outstanding |
| `overdue` | Jatuh Tempo | **Tidak disimpan**: `sent`/`partially_paid` yang `dueDate`-nya sudah lewat (hari H belum) |

Status versi lama (`Dp`, `Belum Terbayar`, `Lunas`) dibaca sebagai kode barunya, diubah oleh Cloud Function saat invoice disimpan, dan oleh migrasi sekali jalan per workspace (`src/services/statusMigration.ts`, dijalankan owner/admin, menandai `statusMigratedAt`).

## Firebase

- `firestore.rules`: akses berdasarkan keanggotaan workspace dan role; koleksi `invoices` lama masih memakai aturan per-user selama masa transisi (dikunci read-only setelah semua user termigrasi); koleksi lain tertutup. Diuji di `tests/emulator/firestore.rules.test.ts`.
- `firestore.indexes.json`: index `userId` + `createdAt desc` (data lama).
- `storage.rules`: semua ditutup, karena Storage belum dipakai.

### Login

Aplikasi mendukung **Google** dan **email + password** (daftar, masuk, lupa password). Untuk project sungguhan, aktifkan di Firebase Console → Authentication → Sign-in method:

- **Email/Password** (tanpa "Email link")
- Disarankan: Settings → **User account linking** = satu akun per email (default), dan **Email enumeration protection** aktif
- Opsional: Templates → ubah bahasa email reset password ke Indonesia

Tes alur login asli ada di `tests/emulator/auth.test.tsx` (Auth emulator).

## Pembayaran dan DP

Setiap pembayaran disimpan di `invoices/{id}/payments`. Aplikasi menulis pembayaran, `amountPaid`, dan status invoice dalam satu transaksi (`src/services/invoices.ts`), jadi sisa tagihan benar **tanpa Cloud Functions**. Kalau functions di-deploy, `onPaymentWritten` menjumlah ulang catatan yang sama, sehingga tidak ada yang terhitung dua kali.

DP versi lama tersimpan di invoice (`downPaymentAmount`) dan tetap dihitung apa adanya. DP itu baru menjadi catatan pembayaran saat invoicenya disimpan, ditandai lunas, atau menerima pembayaran.

## Pesanan dari Google Form

Di menu **Pesanan**, pemilik atau admin workspace memilih Google Sheet hasil Google Form mereka sendiri. Tab dan kolomnya dikenali otomatis (bisa diubah), pesanan yang sudah ada bisa langsung dibuatkan draf, dan pesanan berikutnya menjadi draf invoice dengan sendirinya. Tidak butuh Cloud Functions, Apps Script, atau paket Blaze.

- Sheet dibaca langsung dari browser (`src/services/googleSheets.ts`), tiap menit selama aplikasi terbuka. Izin yang diminta hanya `drive.file`: aplikasi cuma bisa membuka sheet yang dipilih, dan tidak pernah mengubahnya.
- Akses Google berlaku sekitar satu jam dan hanya disimpan di tab browser. Setelah itu, klik **Ambil pesanan** untuk menyambung lagi.
- Satu invoice per pengisian form: baris dengan waktu, nomor telepon, dan nama yang sama digabung. Yang sudah diproses dicatat di `orderImports`, jadi pesanan tidak ditagih dua kali walau sheet diurutkan ulang atau dibuka dua orang.
- Harga diambil dari kolom harga, dari nama produk seperti `Mug (80k)`, atau dari menu **Produk**. Kalau tidak jelas, pesanan ditampilkan di "perlu dibetulkan" dan tidak dibuatkan invoice.

Diaktifkan sekali oleh pengelola aplikasi, bukan per akun, di [Google Cloud Console](https://console.cloud.google.com) pada project yang sama dengan Firebase:

1. **APIs & Services → Library**: aktifkan **Google Sheets API** dan **Google Picker API**.
2. **Google Auth Platform → Clients**: buka client jenis *Web application* (Firebase biasanya sudah membuatnya untuk login Google), lalu tambahkan alamat aplikasi ke **Authorized JavaScript origins**, termasuk `http://localhost:5173` untuk pengembangan. Salin **Client ID**-nya.
3. **Google Auth Platform → Data Access**: tambahkan scope `.../auth/drive.file`. Di **Audience**, status aplikasi harus *In production*; selama *Testing*, hanya test user yang bisa menghubungkan sheet.
4. Isi `VITE_GOOGLE_CLIENT_ID` di `.env` dan di environment variable hosting, lalu deploy ulang aplikasi.
5. Deploy rules: `npx firebase deploy --only firestore:rules`.

Kalau API key Firebase dibatasi, izinkan juga Google Picker API dan situs `https://docs.google.com/*`, atau isi key terpisah di `VITE_GOOGLE_PICKER_API_KEY`.

## Cloud Functions

Kode ada di `functions/` (Node 22, region `us-west2`, sama dengan lokasi database Firestore). Butuh paket **Blaze**.

- `recomputeInvoiceTotals`: setiap invoice dibuat atau diubah, menghitung `subtotal`, `taxTotal`, `total`, `balanceDue` dan menormalkan DP dari item invoice. Aplikasi tidak pernah menulis field total; `firestore.rules` menolaknya. Logika hitungnya ada di `shared/invoiceTotals.ts`, dipakai juga oleh aplikasi untuk preview, jadi angkanya selalu sama.

- `syncPublicInvoice`: invoice yang punya `publicToken` disalin ke `publicInvoices/{token}`, hanya field yang aman dilihat pelanggan, dengan logo diubah jadi data URL. Salinan diperbarui setiap invoice berubah dan dihapus saat link dimatikan, diganti, atau invoice dihapus. Penghapusan invoice juga menghapus riwayat pengirimannya.
- `recordInvoiceView` (callable): dipanggil halaman publik `/i/{token}`. Mencatat `viewedAt`, `lastViewedAt`, dan `viewCount`, paling sering sekali per 10 menit; kunjungan anggota workspace tidak dihitung.
- `sendInvoiceEmail` (callable): mengirim invoice lewat [Resend](https://resend.com) dengan lampiran PDF dari aplikasi. Reply-To diisi email bisnis, dibatasi 100 email per workspace per hari, dan status Draf otomatis jadi Terkirim.

### Link publik & pengiriman (F5-03, F5-04)

- Link berbentuk `https://<domain>/i/<token>`: token 32 huruf/angka acak (±190 bit), bukan ID dokumen. `publicInvoices` hanya bisa dibaca per token, tidak bisa di-list.
- `vercel.json` mengarahkan semua path ke aplikasi, supaya link yang dibuka langsung tidak 404. Untuk `/i/*` ditambahkan `noindex` dan `Referrer-Policy: no-referrer`, supaya token tidak terkirim ke situs lain.
- WhatsApp memakai `wa.me` (click-to-chat). Aplikasi membuka WhatsApp dengan pesan terisi, dan pengguna menekan kirim sendiri.
- Teks pesan bisa diatur di **Pengaturan → Pesan pengiriman**, dengan placeholder `{pelanggan}`, `{nomor}`, `{sisa}`, `{total}`, `{jatuh_tempo}`, `{link}`, dan `{bisnis}`.

Konfigurasi email sebelum deploy functions:

```bash
# 1. Buat akun Resend, verifikasi domain pengirim, buat API key
npx firebase functions:secrets:set RESEND_API_KEY
# 2. Alamat pengirim (default: Tagihin <onboarding@resend.dev>, hanya bisa mengirim ke email pemilik akun Resend)
echo "EMAIL_FROM=Tagihin <invoice@domainanda.com>" >> functions/.env
# 3. Opsional: alamat aplikasi untuk tombol "Lihat invoice" di email
echo 'APP_URL=https://domainanda.com' >> functions/.env
```

Di emulator tanpa `RESEND_API_KEY`, email hanya dicatat di log functions dan riwayat diberi tanda "(emulator)".

Deploy (urutannya penting: function dulu, lalu aplikasi, terakhir rules, supaya invoice baru selalu mendapat total):

```bash
npx firebase deploy --only functions
# deploy aplikasi versi baru
npx firebase deploy --only firestore:rules
```

Deploy rules dan index ke project sungguhan:

```bash
npx firebase login
npx firebase use --add          # pilih project, simpan alias
npx firebase deploy --only firestore:rules,firestore:indexes,storage
```

> Deploy akan **menggantikan** rules yang sekarang ada di Firebase Console. Bandingkan dulu sebelum deploy.
