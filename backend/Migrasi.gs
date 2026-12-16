/**
 * Migrasi.gs — Impor harga dasar & AHSP dan migrasi antar-versi aplikasi (skill: gas-migrasi-database)
 *  1. Sumber hanya DIBACA (spreadsheet lama tidak pernah ditulis).
 *  2. Pencocokan berdasarkan NAMA HEADER (posisi kolom bebas, nama kolom punya beberapa alias).
 *  3. Idempoten: upsert berdasarkan kunci alami (harga: kode+wilayah, AHSP: versi+kode) — aman diulang.
 *  4. Pindai (dry-run) dulu → tampil jumlah tambah/ubah/lewati → baru jalankan.
 *  5. Baca sekali, olah di memori, tulis sekali (mesin DB + flush_).
 *  6. Kolom yang boleh diperbarui dibatasi (updatable fields).
 */
var R = R || {};

var ALIAS_IMPOR = {
  harga: { kode: ['kode', 'kodeharga', 'kd'], jenis: ['jenis', 'kategori', 'tipe', 'golongan'], nama: ['nama', 'uraian', 'namabahan', 'namakomponen', 'namaupahbahanalat'],
    satuan: ['satuan', 'sat'], harga: ['harga', 'hargasatuan', 'hargadasar', 'nilai', 'hargarp'], wilayah: ['wilayah', 'daerah', 'lokasi', 'kabupatenkota'], sumber: ['sumber', 'keterangan', 'ket'] },
  ahsp: { kode_ahsp: ['kodeahsp', 'kodepekerjaan', 'kodeanalisa', 'kode'], uraian: ['uraian', 'uraianpekerjaan', 'pekerjaan', 'namapekerjaan'], satuan: ['satuan', 'satuanpekerjaan'],
    bidang: ['bidang'], divisi: ['divisi', 'kelompok', 'subbidang'], jenis: ['jenis', 'kategori', 'jeniskomponen'], kode_harga: ['kodeharga', 'kodekomponen', 'kodebahan'],
    nama_komponen: ['namakomponen', 'uraiankomponen', 'komponen'], satuan_komponen: ['satuankomponen'], harga_komponen: ['hargakomponen', 'hargadasar'],
    koefisien: ['koefisien', 'koef', 'indeks'], overhead: ['overhead', 'biayaumum', 'oh', 'biayaumumdankeuntungan'] }
};
function normKepala_(h) { return String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
/** Ubah baris mentah {Header Apa Saja: nilai} menjadi {kolomBaku: nilai} memakai alias. */
function petakanBaris_(rows, jenis) {
  if (!rows.length) return [];
  var alias = ALIAS_IMPOR[jenis], kepala = [], peta = {};
  rows.slice(0, 200).forEach(function (r) { Object.keys(r).forEach(function (h) { if (kepala.indexOf(h) < 0) kepala.push(h); }); });
  Object.keys(alias).forEach(function (k) {
    for (var i = 0; i < alias[k].length; i++) {
      var cocok = kepala.filter(function (h) { return normKepala_(h) === alias[k][i] && !Object.keys(peta).some(function (x) { return peta[x] === h; }); })[0];
      if (cocok) { peta[k] = cocok; break; }
    }
  });
  return rows.map(function (r) { var o = {}; Object.keys(peta).forEach(function (k) { o[k] = r[peta[k]]; }); return o; });
}
function normBidang_(v, def) {
  var s = String(v || '').toLowerCase();
  if (/jalan|jembatan|bina ?marga/.test(s)) return 'Jalan & Jembatan';
  if (/air|irigasi|sda|bendung|saluran/.test(s)) return 'Sumber Daya Air';
  if (/gedung|rumah|cipta|perumahan/.test(s)) return 'Gedung & Perumahan';
  return BIDANG.indexOf(def) > -1 ? def : 'Gedung & Perumahan';
}
function normJenis_(v, kode) {
  var s = String(v || '').toLowerCase();
  if (/upah|tenaga|pekerja/.test(s)) return 'Upah';
  if (/alat|peralatan|sewa/.test(s)) return 'Alat';
  if (/bahan|material/.test(s)) return 'Bahan';
  var k = String(kode || '').toUpperCase();
  return /^L\./.test(k) ? 'Upah' : /^E\./.test(k) ? 'Alat' : 'Bahan';
}

/* ------------------------------ Sumber data ------------------------------ */
function openSource_(idOrUrl) {
  var m = String(idOrUrl).match(/\/d\/([A-Za-z0-9_-]{20,})/), id = m ? m[1] : String(idOrUrl).trim();
  if (!/^[A-Za-z0-9_-]{20,}$/.test(id)) throw galat_('VALIDATION', 'Tautan/ID spreadsheet tidak valid.');
  if (id === prop_('SPREADSHEET_ID')) throw galat_('VALIDATION', 'Itu spreadsheet database aplikasi ini. Masukkan spreadsheet SUMBER (data lama / template impor).');
  try { return SpreadsheetApp.openById(id); }
  catch (e) { throw galat_('VALIDATION', 'Spreadsheet tidak bisa dibuka. Pastikan ada di akun Google yang sama atau sudah dibagikan ke akun pemilik aplikasi.'); }
}
function readSource_(ss, nama) {
  var sh = nama ? ss.getSheetByName(nama) : ss.getSheets()[0];
  if (!sh) throw galat_('VALIDATION', 'Tab "' + nama + '" tidak ditemukan di spreadsheet sumber.');
  var v = sh.getDataRange().getValues(); if (v.length <= 1) return [];
  if (v.length > 20001) throw galat_('VALIDATION', 'Maksimal 20.000 baris per impor. Pecah menjadi beberapa tab.');
  var h = v[0].map(String);
  return v.slice(1).filter(function (r) { return r.join('') !== ''; }).map(function (r) { var o = {}; h.forEach(function (k, i) { if (k) o[k] = keString_(r[i]); }); return o; });
}
function barisSumber_(p) {
  if (p.sumber === 'csv') { if (!Array.isArray(p.rows)) throw galat_('VALIDATION', 'Data CSV kosong.'); if (p.rows.length > 20000) throw galat_('VALIDATION', 'Maksimal 20.000 baris.'); return p.rows; }
  return readSource_(openSource_(p.url), trim_(p.tab));
}

/* ------------------------------ Rencana upsert ------------------------------ */
function rencanaImpor_(ctx, jenis, mentah, p, jalankan) {
  var rows = petakanBaris_(mentah, jenis), res = { tambah: 0, ubah: 0, lewati: 0, galat: [], contoh: [] };
  if (jenis === 'harga') {
    var idx = {}; DB.all('Master_Harga').forEach(function (h) { idx[h.kode + '|' + (h.wilayah || 'Umum')] = h; });
    var lihat = {};
    rows.forEach(function (r, i) {
      var kode = trim_(r.kode).toUpperCase(), harga = num_(r.harga, -1), wil = trim_(r.wilayah) || trim_(p.wilayah) || 'Umum';
      if (!kode || harga < 0 || !trim_(r.nama)) { res.lewati++; if (res.galat.length < 15) res.galat.push('Baris ' + (i + 2) + ': kode/nama/harga tidak lengkap.'); return; }
      var k = kode + '|' + wil; if (lihat[k]) { res.lewati++; return; } lihat[k] = 1;
      var rec = { kode: kode, jenis: normJenis_(r.jenis, kode), nama: trim_(r.nama), satuan: trim_(r.satuan) || '-', harga: harga, wilayah: wil, sumber: trim_(r.sumber) || 'Impor ' + today_(), diperbarui: nowIso_() };
      var lama = idx[k];
      if (lama) {
        var beda = ['jenis', 'nama', 'satuan', 'harga'].some(function (f) { return String(lama[f]) !== String(rec[f]); });
        if (!beda) { res.lewati++; return; }
        res.ubah++;
        if (jalankan) {
          if (num_(lama.harga) !== harga) DB.insert('Riwayat_Harga', [{ id: uuid_('RWH'), harga_id: lama.id, kode: kode, harga_lama: num_(lama.harga), harga_baru: harga, oleh: ctx.me.nama + ' (impor)', tanggal: nowIso_() }]);
          DB.update('Master_Harga', lama.id, rec);
        }
      } else {
        res.tambah++; if (res.contoh.length < 8) res.contoh.push(kode + ' · ' + rec.nama + ' · ' + harga);
        if (jalankan) { rec.id = uuid_('HRG'); DB.insert('Master_Harga', [rec]); }
      }
    });
    return res;
  }
  // AHSP: baris datar dikelompokkan per kode AHSP
  var v = p.versi_id || acuanAktif_().id, grup = {}, urut = [];
  var harga = {}; DB.all('Master_Harga').forEach(function (h) { harga[h.kode] = h; });
  rows.forEach(function (r, i) {
    var k = trim_(r.kode_ahsp); if (!k) { res.lewati++; return; }
    if (!grup[k]) { grup[k] = { kode: k, uraian: trim_(r.uraian), satuan: trim_(r.satuan), bidang: normBidang_(r.bidang, p.bidang), divisi: trim_(r.divisi), overhead: trim_(r.overhead), koef: [] }; urut.push(k); }
    var g = grup[k]; if (!g.uraian && r.uraian) g.uraian = trim_(r.uraian); if (!g.satuan && r.satuan) g.satuan = trim_(r.satuan);
    var kh = trim_(r.kode_harga).toUpperCase(), koef = num_(r.koefisien);
    if (!kh || !(koef > 0)) return;
    if (!harga[kh]) {
      if (num_(r.harga_komponen) > 0 && trim_(r.nama_komponen)) {
        harga[kh] = { kode: kh, jenis: normJenis_(r.jenis, kh), nama: trim_(r.nama_komponen), satuan: trim_(r.satuan_komponen) || '-', harga: num_(r.harga_komponen), wilayah: 'Umum', sumber: 'Impor AHSP ' + today_(), baru: true };
      } else { if (res.galat.length < 15) res.galat.push('AHSP ' + k + ': kode harga ' + kh + ' belum ada di harga dasar (tambahkan kolom nama_komponen & harga_komponen, atau impor harga dulu).'); }
    }
    g.koef.push([normJenis_(r.jenis || (harga[kh] || {}).jenis, kh), kh, koef]);
  });
  var idxA = {}; DB.filter('Master_AHSP', function (a) { return a.versi_id === v; }).forEach(function (a) { idxA[a.kode] = a; });
  if (jalankan) {
    var hb = Object.keys(harga).filter(function (k) { return harga[k].baru; }).map(function (k) { var h = harga[k]; delete h.baru; h.id = uuid_('HRG'); h.diperbarui = nowIso_(); return h; });
    if (hb.length) DB.insert('Master_Harga', hb);
  }
  urut.forEach(function (k) {
    var g = grup[k];
    if (!g.uraian || !g.satuan || !g.koef.length) { res.lewati++; if (res.galat.length < 15) res.galat.push('AHSP ' + k + ': uraian/satuan/koefisien belum lengkap.'); return; }
    var rec = { kode: k, versi_id: v, bidang: g.bidang, divisi: g.divisi, uraian: g.uraian, satuan: g.satuan, overhead: g.overhead === '' ? '' : num_(g.overhead),
      koefisien: JSON.stringify(g.koef), catatan: 'Impor ' + today_(), diperbarui: nowIso_() }, lama = idxA[k];
    if (lama) {
      if (['uraian', 'satuan', 'bidang', 'divisi', 'koefisien'].every(function (f) { return String(lama[f]) === String(rec[f]); })) { res.lewati++; return; }
      res.ubah++; if (jalankan) DB.update('Master_AHSP', lama.id, rec);
    } else {
      res.tambah++; if (res.contoh.length < 8) res.contoh.push(k + ' · ' + g.uraian + ' · ' + g.koef.length + ' komponen');
      if (jalankan) { rec.id = uuid_('AHS'); DB.insert('Master_AHSP', [rec]); }
    }
  });
  return res;
}

R['impor.pindai'] = { roles: 'AE', tulisManual: true, fn: function (ctx, p) {
  if (['harga', 'ahsp'].indexOf(p.jenis) < 0) return fail_('Jenis impor tidak dikenal.');
  var mentah = barisSumber_(p);
  if (!mentah.length) return fail_('Sumber tidak berisi data.');
  var r = rencanaImpor_(ctx, p.jenis, mentah, p, false);
  r.baris = mentah.length; r.kolom = Object.keys(mentah[0]);
  return ok_(r, 'Pindai selesai: ' + r.tambah + ' baru, ' + r.ubah + ' berubah, ' + r.lewati + ' dilewati. Belum ada yang ditulis.');
} };
R['impor.jalankan'] = { roles: 'AE', tulisManual: true, fn: function (ctx, p) {
  if (['harga', 'ahsp'].indexOf(p.jenis) < 0) return fail_('Jenis impor tidak dikenal.');
  var mentah = barisSumber_(p);                                   // baca sumber DI LUAR kunci
  if (!mentah.length) return fail_('Sumber tidak berisi data.');
  return kunci_(function () {
    var r = rencanaImpor_(ctx, p.jenis, mentah, p, true);
    catatLog_(ctx, 'IMPOR_' + p.jenis.toUpperCase(), p.sumber === 'csv' ? 'CSV' : 'Spreadsheet', '', r.tambah + ' baru, ' + r.ubah + ' diubah');
    return ok_(r, 'Impor selesai: ' + r.tambah + ' baru, ' + r.ubah + ' diperbarui, ' + r.lewati + ' dilewati. Aman dijalankan ulang.');
  });
} };

/* ============================================================================
 *  MIGRASI ANTAR-VERSI APLIKASI (jalankan dari editor)
 *  Upgrade di proyek Apps Script yang SAMA tidak perlu migrasi (cukup ganti kode + setupAppEnvironment()).
 *  Bila memakai proyek/spreadsheet baru: migrasiDariAppLama('ID_SPREADSHEET_LAMA', true) untuk memindai,
 *  lalu migrasiDariAppLama('ID_SPREADSHEET_LAMA', false) untuk menyalin. Ulangi sesaat sebelum pindah (delta-sync).
 *  PIN tersimpan di Script Properties proyek lama → setelah migrasi, reset PIN pengguna dari menu Pengaturan.
 * ========================================================================== */
function migrasiDariAppLama(idSpreadsheetLama, dryRun) {
  if (dryRun === undefined) dryRun = true;
  var src = openSource_(idSpreadsheetLama), total = { tambah: 0, lewati: 0 };
  _DB = {}; bersihkanCache();
  Object.keys(SKEMA).forEach(function (t) {
    if (t === 'Pengaturan_AI' || t === 'AntrianNotif') return;          // penyedia AI & antrean tidak dipindah
    var rows; try { rows = readSource_(src, t); } catch (e) { Logger.log('• ' + t + ': tidak ada di sumber, dilewati.'); return; }
    var ada = {}; DB.all(t).forEach(function (r) { ada[r.id] = 1; });
    var baru = rows.filter(function (r) { return r.id && !ada[r.id]; });
    Logger.log('• ' + t + ': ' + baru.length + ' baris baru, ' + (rows.length - baru.length) + ' sudah ada/dilewati.');
    total.tambah += baru.length; total.lewati += rows.length - baru.length;
    if (!dryRun && baru.length) DB.insert(t, baru);
  });
  if (!dryRun) { var l = LockService.getScriptLock(); l.waitLock(30000); try { flush_(); } finally { l.releaseLock(); } bersihkanCache(); }
  Logger.log((dryRun ? '🔎 PINDAI (belum menulis): ' : '✅ MIGRASI SELESAI: ') + total.tambah + ' baris baru, ' + total.lewati + ' dilewati.');
  if (!dryRun) Logger.log('ℹ PIN pengguna tidak ikut pindah. Reset PIN dari menu Pengaturan → Pengguna.');
}
