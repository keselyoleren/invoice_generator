# Invoice Generator

Aplikasi pembuat invoice (React + Vite + Tailwind + Firebase) dengan dukungan DP dan pelunasan.

## Persyaratan

- Node.js 22 (lihat `.nvmrc`)
- Java 21+ untuk Firebase Emulator (Java 17 masih jalan, tapi tidak lagi didukung mulai firebase-tools 15)

## Menjalankan

```bash
npm install
cp .env.example .env   # isi dengan konfigurasi project Firebase
npm run dev
```

### Dengan Firebase Emulator (tanpa project Firebase sungguhan)

```bash
npm run emulators      # terminal 1: Auth, Firestore, Storage + UI di http://127.0.0.1:4000
npm run dev:emulator   # terminal 2: aplikasi memakai .env.emulator (project demo-invoice)
```

Data emulator disimpan di `.emulator-data/` saat emulator dihentikan, dan dimuat lagi saat dijalankan.

## Skrip

| Skrip | Fungsi |
|---|---|
| `npm run dev` | Dev server ke project Firebase di `.env` |
| `npm run dev:emulator` | Dev server ke Firebase Emulator |
| `npm run emulators` | Menjalankan Firebase Emulator Suite |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (`tsc -b`) |
| `npm test` | Unit test (Vitest) |
| `npm run test:watch` | Vitest mode watch |
| `npm run test:coverage` | Unit test + laporan coverage |
| `npm run build` | Build produksi |

CI (`.github/workflows/ci.yml`) menjalankan lint, typecheck, test, dan build di setiap PR ke `dev`/`main`.

## Firebase

- `firestore.rules`: setiap invoice hanya bisa dibaca dan diubah oleh pemiliknya (`userId`). Koleksi lain tertutup.
- `firestore.indexes.json`: index `userId` + `createdAt desc` untuk daftar invoice.
- `storage.rules`: semua ditutup, karena Storage belum dipakai.

Deploy rules dan index ke project sungguhan:

```bash
npx firebase login
npx firebase use --add          # pilih project, simpan alias
npx firebase deploy --only firestore:rules,firestore:indexes,storage
```

> Deploy akan **menggantikan** rules yang sekarang ada di Firebase Console. Bandingkan dulu sebelum deploy.
