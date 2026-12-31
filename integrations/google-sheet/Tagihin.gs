/**
 * Tagihin: membuat invoice Draf untuk setiap pesanan DITERIMA di tab "Pesanan".
 *
 * Tambahkan sebagai file baru di project Apps Script sheet ini (file lain tidak
 * perlu diubah). Cara pasang: integrations/google-sheet/README.md
 *
 * - tagihinPasang        jalankan sekali: cek pengaturan, pasang jadwal, proses semua pesanan yang ada
 * - tagihinBuatInvoice   dijalankan jadwal tiap 5 menit; boleh juga dijalankan manual
 *
 * Kolom "Invoice" adalah penandanya: kosong atau GAGAL = akan diproses,
 * terisi = dilewati. Semua nama diawali "tagihin" supaya tidak bentrok dengan
 * script lain di project yang sama.
 */
var TAGIHIN = {
  SHEET: 'Pesanan',
  STATUS: 'DITERIMA',
  /** Pesanan percobaan, mis. "TES - Budi Dummy", tidak dibuatkan invoice. */
  LEWATI_NAMA: /^TES\s*-/i,
  KOLOM: {
    waktu: 'Waktu',
    nama: 'Nama',
    wa: 'WhatsApp',
    alamat: 'Alamat',
    produk: 'Produk & Varian',
    qty: 'Qty',
    status: 'Status',
    invoice: 'Invoice',
  },
  MENIT: 5,
  /** Jeda antara dua pembacaan, supaya pesanan yang baris-barisnya masih ditulis tidak terpotong. */
  JEDA_MS: 10000,
  /** Berhenti sebelum batas 6 menit Apps Script; sisanya dikerjakan jadwal berikutnya. */
  MAKS_MS: 4 * 60 * 1000,
};

function tagihinPasang() {
  tagihinPengaturan_();
  tagihinBaca_();
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'tagihinBuatInvoice') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('tagihinBuatInvoice').timeBased().everyMinutes(TAGIHIN.MENIT).create();
  tagihinBuatInvoice();
}

function tagihinBuatInvoice() {
  // User lock, bukan script lock: tidak pernah menahan script form yang sedang memproses pesanan.
  var lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    var mulai = Date.now();
    var pertama = tagihinPesanan_(tagihinBaca_());
    if (!pertama.length) return;
    Utilities.sleep(TAGIHIN.JEDA_MS);
    var stabil = {};
    pertama.forEach(function (p) { stabil[p.id] = true; });

    tagihinPesanan_(tagihinBaca_()).forEach(function (pesanan) {
      if (!stabil[pesanan.id] || Date.now() - mulai > TAGIHIN.MAKS_MS) return;
      tagihinTandai_(pesanan, tagihinKirim_(pesanan));
    });
  } finally {
    lock.releaseLock();
  }
}

function tagihinPengaturan_() {
  var props = PropertiesService.getScriptProperties();
  var url = (props.getProperty('TAGIHIN_URL') || '').trim();
  var kunci = (props.getProperty('TAGIHIN_KEY') || '').trim();
  if (!/^https:\/\//.test(url) || !kunci) {
    throw new Error('Isi TAGIHIN_URL dan TAGIHIN_KEY di Setelan project > Properti skrip.');
  }
  return { url: url, kunci: kunci };
}

/** Isi tab Pesanan. Kolom dicari dari judulnya, jadi urutannya boleh berubah. */
function tagihinBaca_() {
  var ss = SpreadsheetApp.getActive();
  var sheet = ss.getSheetByName(TAGIHIN.SHEET);
  if (!sheet) throw new Error('Tab "' + TAGIHIN.SHEET + '" tidak ditemukan.');
  SpreadsheetApp.flush();
  var range = sheet.getDataRange();
  var nilai = range.getValues();
  var tampil = range.getDisplayValues();
  var judul = tampil[0].map(function (j) { return j.trim().toLowerCase(); });
  var kolom = {};
  Object.keys(TAGIHIN.KOLOM).forEach(function (k) {
    kolom[k] = judul.indexOf(TAGIHIN.KOLOM[k].toLowerCase());
    if (kolom[k] < 0) throw new Error('Kolom "' + TAGIHIN.KOLOM[k] + '" tidak ada di baris 1 tab ' + TAGIHIN.SHEET + '.');
  });

  var baris = [];
  for (var i = 1; i < tampil.length; i++) {
    var t = tampil[i];
    if (!t[kolom.nama].trim() && !t[kolom.produk].trim()) continue;
    var waktu = nilai[i][kolom.waktu];
    var tanggalAsli = Object.prototype.toString.call(waktu) === '[object Date]';
    baris.push({
      nomor: i + 1,
      // Tanggal dan jam lengkap bila ada, walau kolomnya hanya menampilkan tanggal.
      waktu: tanggalAsli ? String(waktu.getTime()) : t[kolom.waktu].trim(),
      tanggal: tanggalAsli
        ? Utilities.formatDate(waktu, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd')
        : tagihinTanggal_(t[kolom.waktu]),
      nama: t[kolom.nama].trim(),
      wa: t[kolom.wa].trim(),
      alamat: t[kolom.alamat].trim(),
      produk: t[kolom.produk].trim(),
      qty: Number(nilai[i][kolom.qty]),
      status: t[kolom.status].trim().toUpperCase(),
      invoice: t[kolom.invoice].trim(),
    });
  }
  return { sheet: sheet, kolomInvoice: kolom.invoice + 1, baris: baris };
}

/** "31/12/2026 0:48:02" (tanggal berupa teks) menjadi "2026-12-31". */
function tagihinTanggal_(teks) {
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(teks.trim());
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}

/** Baris yang belum punya invoice, dikumpulkan per pengisian form: waktu, WhatsApp, dan nama yang sama. */
function tagihinPesanan_(data) {
  var grup = {};
  var urutan = [];
  data.baris.forEach(function (b) {
    if (b.status !== TAGIHIN.STATUS || TAGIHIN.LEWATI_NAMA.test(b.nama)) return;
    if (b.invoice && !/^GAGAL/i.test(b.invoice)) return;
    var kunci = [b.waktu, b.wa.replace(/\D/g, ''), b.nama.toLowerCase()].join('|');
    if (!grup[kunci]) {
      grup[kunci] = { kunci: kunci, baris: [] };
      urutan.push(kunci);
    }
    grup[kunci].baris.push(b);
  });
  return urutan.map(function (kunci) {
    var pesanan = grup[kunci];
    // Dari isi pesanan, bukan nomor baris: tetap sama walau tabel diurutkan ulang atau dikirim dua kali.
    var isi = pesanan.baris.map(function (b) { return b.produk + ' x ' + b.qty; }).sort();
    pesanan.id = tagihinHash_([kunci].concat(isi).join('\n'));
    return pesanan;
  });
}

function tagihinHash_(teks) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, teks, Utilities.Charset.UTF_8)
    .map(function (byte) { return ('0' + (byte & 255).toString(16)).slice(-2); })
    .join('');
}

/** Mengirim satu pesanan. Hasilnya teks untuk kolom Invoice: nomor invoice, atau "GAGAL: ...". */
function tagihinKirim_(pesanan) {
  var atur = tagihinPengaturan_();
  var b = pesanan.baris[0];
  for (var ke = 1; ke <= 20; ke++) {
    var status, isi;
    try {
      var res = UrlFetchApp.fetch(atur.url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'X-Tagihin-Key': atur.kunci },
        muteHttpExceptions: true,
        payload: JSON.stringify({
          orderId: pesanan.id + '-' + ke,
          date: b.tanggal,
          customer: { name: b.nama, phone: b.wa, address: b.alamat },
          items: pesanan.baris.map(function (x) { return { product: x.produk, quantity: x.qty }; }),
        }),
      });
      status = res.getResponseCode();
      isi = JSON.parse(res.getContentText());
    } catch (e) {
      console.error(e);
      return 'GAGAL: server tidak bisa dihubungi (' + (status || 'jaringan') + ')';
    }
    if (status !== 200 && status !== 201) return 'GAGAL: ' + (isi.error || status);
    // Invoice sudah ada dan nomornya dipakai baris lain: ini pesanan kedua yang isinya persis sama.
    if (!isi.created && tagihinPesananKembar_(pesanan, isi.invoiceNumber)) continue;
    return isi.invoiceNumber;
  }
  return 'GAGAL: terlalu banyak pesanan yang sama persis';
}

function tagihinPesananKembar_(pesanan, nomor) {
  var data = tagihinBaca_();
  // Bila baris pesanan ini sendiri sudah ditandai (dijalankan bersamaan oleh orang lain), bukan kembar.
  var belumDitandai = tagihinPesanan_(data).some(function (p) { return p.id === pesanan.id; });
  return belumDitandai && data.baris.some(function (b) { return b.invoice === nomor; });
}

/**
 * Menulis hasil di baris pesanan. Baris dicari ulang karena tabel bisa berubah
 * selama pengiriman; bila tidak ketemu, jadwal berikutnya mengirim lagi dan
 * server mengembalikan invoice yang sama.
 */
function tagihinTandai_(pesanan, hasil) {
  var data = tagihinBaca_();
  tagihinPesanan_(data).forEach(function (p) {
    if (p.id !== pesanan.id) return;
    p.baris.forEach(function (b) {
      // Tanda petik di depan: simpan sebagai teks, supaya nomor seperti 2026/12/1 tidak dibaca sebagai tanggal.
      if (b.invoice !== hasil) data.sheet.getRange(b.nomor, data.kolomInvoice).setValue("'" + hasil);
    });
  });
  SpreadsheetApp.flush();
}
