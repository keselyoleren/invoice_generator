# Pesanan Google Form → invoice

Setiap pesanan `DITERIMA` di tab **Pesanan** menjadi invoice **Draf** di Tagihin, paling lambat sekitar 5 menit setelah masuk. Pesanan yang sudah ada di sheet ikut diproses saat pemasangan.

```
Google Form → Apps Script yang sudah ada → tab Pesanan
                                              ↓  Tagihin.gs (tiap 5 menit)
                              Cloud Function createOrderInvoice
                                              ↓
                          invoice Draf + pelanggan; nomornya ditulis di kolom Invoice
```

## Pasang

**1. Kunci rahasia.** Perintah ini membuat kunci, menampilkannya sekali (salin untuk langkah 5), dan menyimpannya di Firebase:

```bash
openssl rand -hex 32 | tee /dev/tty | npx firebase functions:secrets:set ORDER_WEBHOOK_KEY --data-file -
```

**2. Workspace tujuan.** Di Firebase Console → Firestore → `users` → dokumen akun Anda, salin nilai `activeOrgId`:

```bash
echo "ORDER_ORG_ID=<activeOrgId>" >> functions/.env
```

**3. Deploy** (butuh paket Blaze). Salin URL function yang ditampilkan di akhir:

```bash
npx firebase deploy --only functions:createOrderInvoice
```

**4. Kolom Invoice.** Di tab Pesanan, tambahkan kolom **di dalam tabel** (tombol + di sebelah kanan `Keterangan`) dengan judul `Invoice`. Kalau di luar tabel, isinya tidak ikut pindah saat tabel diurutkan.

**5. Apps Script.** Di sheet: Ekstensi → Apps Script.

- Tambah file skrip baru bernama `Tagihin`, lalu tempel isi [`Tagihin.gs`](Tagihin.gs). File lain tidak perlu diubah.
- Setelan project → Properti skrip: `TAGIHIN_URL` = URL dari langkah 3, `TAGIHIN_KEY` = kunci dari langkah 1.
- Pilih fungsi `tagihinPasang` → **Jalankan**, lalu beri izin. Ini memasang jadwal dan langsung memproses semua pesanan yang ada.

## Aturan

- Satu invoice per pengisian form: baris dengan Waktu, WhatsApp, dan Nama yang sama digabung. Kalau `Waktu` hanya berisi tanggal tanpa jam, dua pesanan dari orang yang sama di hari yang sama dan diproses bersamaan akan tergabung.
- Harga dibaca dari nama produk: `(80k)`, `(62,5k)`, `(1,5jt)`, atau `(80.000)`. Kalau tidak terbaca, kolom Invoice berisi `GAGAL: …`. Perbaiki datanya, dan jadwal berikutnya mencoba lagi.
- Baris selain `DITERIMA` dan nama berawalan `TES -` dilewati.
- Baris yang baru menjadi `DITERIMA` setelah invoice dibuat akan mendapat invoice sendiri.
- Mengubah baris yang sudah punya nomor invoice tidak mengubah invoicenya. Untuk membuat ulang: hapus invoice di aplikasi, lalu kosongkan kolom Invoice.
- Ongkir tidak ada di sheet: tambahkan di invoice Draf sebelum dikirim.
- Jangan biarkan script lain mengosongkan dan menulis ulang tab Pesanan: kolom Invoice adalah penanda pesanan yang sudah diproses.

Ganti kunci: ulangi langkah 1, 3, dan isi `TAGIHIN_KEY` yang baru. Berhenti: hapus pemicu `tagihinBuatInvoice` di Apps Script → Pemicu.
