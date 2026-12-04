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
| `npm run test:functions` | Tes trigger Cloud Functions di emulator Firestore + Functions (butuh Java) |
| `npm run build` | Build produksi |

CI (`.github/workflows/ci.yml`) menjalankan lint, typecheck, test, build, dan tes emulator di setiap PR ke `dev`/`main`.

## Model data

```
users/{uid}                            profil user + workspace aktif (activeOrgId)
organizations/{orgId}                  profil bisnis (workspace)
organizations/{orgId}/members/{uid}    keanggotaan + role (owner/admin/staff/viewer)
organizations/{orgId}/invoices/{id}    invoice milik workspace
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

## Cloud Functions

Kode ada di `functions/` (Node 22, region `us-west2`, sama dengan lokasi database Firestore). Butuh paket **Blaze**.

- `recomputeInvoiceTotals`: setiap invoice dibuat atau diubah, menghitung `subtotal`, `taxTotal`, `total`, `balanceDue` dan menormalkan DP dari item invoice. Aplikasi tidak pernah menulis field total; `firestore.rules` menolaknya. Logika hitungnya ada di `shared/invoiceTotals.ts`, dipakai juga oleh aplikasi untuk preview, jadi angkanya selalu sama.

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
