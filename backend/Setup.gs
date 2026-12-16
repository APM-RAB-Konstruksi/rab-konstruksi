/**
 * Setup.gs — Skema database, setup otomatis (idempoten), data awal, pemicu.
 * Jalankan setupAppEnvironment() SEKALI dari editor Apps Script. Aman dijalankan ulang:
 * tidak menimpa data, rahasia, atau PIN yang sudah ada; hanya menambah tab/kolom yang belum ada.
 */
var SKEMA = {
  Pengguna:       { kol: ['id', 'username', 'nama', 'peran', 'hp', 'email', 'status', 'proyek_ids', 'dibuat'], angka: [] },
  Pengaturan:     { kol: ['id', 'nilai', 'keterangan'], angka: [] },
  Log_Aktivitas:  { kol: ['id', 'waktu', 'user_id', 'nama', 'aksi', 'objek', 'ringkasan'], angka: [] },
  Proyek:         { kol: ['id', 'kode', 'nama', 'lokasi', 'wilayah', 'bidang', 'klien', 'klien_hp', 'klien_email', 'tgl_mulai', 'tgl_selesai',
                          'nilai_kontrak', 'status', 'rab_aktif', 'catatan', 'dibuat', 'diperbarui'], angka: ['nilai_kontrak'] },
  Versi_Acuan:    { kol: ['id', 'nama', 'nomor_se', 'tgl_berlaku', 'status', 'catatan', 'dibuat'], angka: [] },
  Master_Harga:   { kol: ['id', 'kode', 'jenis', 'nama', 'satuan', 'harga', 'wilayah', 'sumber', 'diperbarui'], angka: ['harga'] },
  Riwayat_Harga:  { kol: ['id', 'harga_id', 'kode', 'harga_lama', 'harga_baru', 'oleh', 'tanggal'], angka: ['harga_lama', 'harga_baru'] },
  HSD_Alat:       { kol: ['id', 'kode', 'nama', 'kapasitas', 'sewa_jam', 'operator_jam', 'bbm_jam', 'lain_jam', 'total_jam', 'sumber', 'diperbarui'],
                    angka: ['sewa_jam', 'operator_jam', 'bbm_jam', 'lain_jam', 'total_jam'] },
  Master_AHSP:    { kol: ['id', 'kode', 'versi_id', 'bidang', 'divisi', 'uraian', 'satuan', 'overhead', 'koefisien', 'catatan', 'diperbarui'], angka: ['overhead'] },
  Versi_RAB:      { kol: ['id', 'proyek_id', 'no', 'status', 'versi_acuan', 'overhead', 'ppn', 'smkk', 'biaya_langsung', 'total', 'alasan',
                          'dibuat_oleh', 'dibuat', 'disetujui_oleh', 'disetujui', 'catatan', 'snapshot'], angka: ['no', 'overhead', 'ppn', 'smkk', 'biaya_langsung', 'total'] },
  RAB_Item:       { kol: ['id', 'rab_id', 'kunci', 'kelompok', 'urut', 'ahsp_id', 'kode', 'uraian', 'satuan', 'volume', 'harga_satuan',
                          'upah', 'bahan', 'alat', 'jumlah', 'bobot', 'sumber'], angka: ['urut', 'volume', 'harga_satuan', 'upah', 'bahan', 'alat', 'jumlah', 'bobot'] },
  Jadwal:         { kol: ['id', 'proyek_id', 'kunci', 'mulai', 'durasi'], angka: ['mulai', 'durasi'] },
  Progres:        { kol: ['id', 'proyek_id', 'kunci', 'tanggal', 'minggu', 'volume', 'persen', 'catatan', 'foto', 'pelapor', 'pelapor_nama', 'offline_id', 'dibuat'],
                    angka: ['minggu', 'volume', 'persen'] },
  Model_3D:       { kol: ['id', 'proyek_id', 'nama', 'mode', 'format', 'file_id', 'ukuran', 'param', 'versi', 'dibuat'], angka: ['ukuran', 'versi'] },
  Elemen_3D:      { kol: ['id', 'model_id', 'ref', 'kunci', 'label'], angka: [] },
  Desain_AI:      { kol: ['id', 'proyek_id', 'judul', 'prompt', 'hasil', 'versi', 'oleh', 'dibuat'], angka: ['versi'] },
  Dokumen_Tender: { kol: ['id', 'proyek_id', 'rab_id', 'jenis', 'nilai', 'nilai_hps', 'rasio', 'kode', 'status', 'oleh', 'dibuat'], angka: ['nilai', 'nilai_hps', 'rasio'] },
  Berkas:         { kol: ['id', 'file_id', 'nama', 'mime', 'ukuran', 'jenis', 'proyek_id', 'oleh', 'dibuat'], angka: ['ukuran'] },
  AI_Log:         { kol: ['id', 'waktu', 'user_id', 'fitur', 'penyedia', 'model', 'ms', 'ok', 'pesan'], angka: ['ms'] },
  AI_Kuota:       { kol: ['id', 'user_id', 'tanggal', 'jumlah'], angka: ['jumlah'] },
  Pengaturan_AI:  { get kol() { return AI_KOLOM; }, angka: ['Urutan_Prioritas', 'Pemakaian_Hari_Ini', 'Total_Berhasil', 'Total_Gagal', 'Rata_ms'] },
  AntrianNotif:   { kol: ['id', 'kanal', 'tujuan', 'nama', 'subjek', 'pesan', 'event', 'ref_id', 'blast_id', 'status', 'percobaan', 'respon', 'dibuat', 'dikirim'], angka: ['percobaan'] },
  BlastWA:        { kol: ['id', 'judul', 'pesan', 'sasaran', 'total', 'terkirim', 'gagal', 'batch', 'jeda', 'status', 'oleh', 'dibuat', 'selesai'], angka: ['total', 'terkirim', 'gagal', 'batch'] },
  CRM_Kontak:     { kol: ['id', 'nama', 'email', 'hp', 'segmen', 'sumber', 'ref_id', 'tag', 'status_wa', 'cek_wa', 'opt_out', 'catatan', 'jumlah_pesan', 'terakhir', 'dibuat', 'diperbarui'], angka: ['jumlah_pesan'] },
  CRM_Interaksi:  { kol: ['id', 'kontak_id', 'kanal', 'arah', 'ringkasan', 'ref_id', 'oleh', 'tanggal'], angka: [] },
  Notif_InApp:    { kol: ['id', 'user_id', 'judul', 'isi', 'tautan', 'dibaca', 'dibuat'], angka: [] }
};

/** Pengaturan bawaan (Kelas C — boleh di Sheets). Hanya kunci yang belum ada yang ditambahkan. */
var SETTING_BAWAAN = [
  ['NAMA_USAHA', 'PT Konstruksi Jaya', 'Nama usaha/kontraktor yang tampil di aplikasi & dokumen'],
  ['ALAMAT_USAHA', '', 'Alamat untuk kop dokumen'],
  ['LOGO_URL', '', 'Tautan gambar logo (opsional)'],
  ['WILAYAH_DEFAULT', 'Umum', 'Wilayah harga bawaan untuk proyek baru'],
  ['OH_MIN', '10', 'Batas bawah biaya umum & keuntungan (%)'],
  ['OH_MAX', '15', 'Batas atas biaya umum & keuntungan (%)'],
  ['OH_DEFAULT', '10', 'Biaya umum & keuntungan bawaan untuk RAB baru (%)'],
  ['PPN_DEFAULT', '11', 'Tarif PPN bawaan untuk RAB baru (%)'],
  ['BATAS_WAJAR', '80', 'Batas wajar penawaran terhadap HPS (%)'],
  ['DEVIASI_TERLAMBAT', '10', 'Proyek dianggap terlambat bila aktual tertinggal lebih dari … % dari rencana'],
  ['KOTA_TTD', 'Makassar', 'Kota pada blok tanda tangan dokumen'],
  ['PENANDATANGAN', '', 'Nama penanda tangan dokumen'],
  ['JABATAN_TTD', 'Direktur', 'Jabatan penanda tangan'],
  ['APP_URL', '', 'Alamat aplikasi di GitHub Pages (untuk tautan di pesan & QR)'],
  ['NOTIF_WA_AKTIF', 'TIDAK', 'Saklar utama notifikasi WhatsApp (YA/TIDAK)'],
  ['NOTIF_EMAIL_AKTIF', 'TIDAK', 'Saklar utama notifikasi email (YA/TIDAK)'],
  ['NOTIF_MATRIKS', '', 'Matriks notifikasi per kejadian (JSON, diatur dari menu Pengaturan)'],
  ['BLAST_BATCH', '20', 'Jumlah pesan blast per menit (10/20/50)'],
  ['BLAST_JEDA', '3-8', 'Jeda acak antarpesan blast (detik)'],
  ['AI_KUOTA_HARIAN', '50', 'Batas pemakaian fitur AI per pengguna per hari']
];

/* ============================================================================
 *  SETUP UTAMA — jalankan sekali dari editor
 * ========================================================================== */
function setupAppEnvironment() {
  var log = [];
  // 1) Folder root & spreadsheet (pakai yang lama bila sudah ada)
  var root = folderDariProp_('ROOT_FOLDER_ID');
  if (!root) { root = DriveApp.createFolder('📁 ' + NAMA_APP); setProp_('ROOT_FOLDER_ID', root.getId()); log.push('Folder Drive dibuat.'); }
  var ss = null;
  try { if (prop_('SPREADSHEET_ID')) ss = SpreadsheetApp.openById(prop_('SPREADSHEET_ID')); } catch (e) { ss = null; }
  if (!ss) {
    ss = SpreadsheetApp.create('🗃️ Database — ' + NAMA_APP);
    DriveApp.getFileById(ss.getId()).moveTo(root);
    setProp_('SPREADSHEET_ID', ss.getId()); log.push('Spreadsheet database dibuat.');
  }
  _SS = ss;
  ['Proyek', 'Model_3D', 'Desain_AI', 'Dokumen_Tender', 'Impor'].forEach(function (nm) {
    if (!folderDariProp_('FOLDER_' + nm.toUpperCase())) setProp_('FOLDER_' + nm.toUpperCase(), root.createFolder(nm).getId());
  });

  // 2) Tab & kolom (tambah yang belum ada, tanpa menghapus)
  Object.keys(SKEMA).forEach(function (t) { siapkanTab_(ss, t, SKEMA[t]); });
  var awal = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (awal && ss.getSheets().length > 1 && awal.getLastRow() === 0) ss.deleteSheet(awal);
  flushProp_();

  // 3) Rahasia & data awal
  setupRahasia_();
  _DB = {}; bersihkanCache();
  var ada = {}; DB.all('Pengaturan').forEach(function (r) { ada[r.id] = 1; });
  DB.insert('Pengaturan', SETTING_BAWAAN.filter(function (s) { return !ada[s[0]]; }).map(function (s) { return { id: s[0], nilai: s[1], keterangan: s[2] }; }));
  var pinAdmin = '';
  if (!DB.count('Pengguna')) {
    var idAdmin = uuid_('USR'); pinAdmin = pinAcak_();
    DB.insert('Pengguna', [{ id: idAdmin, username: 'admin', nama: 'Administrator', peran: P_ADMIN, hp: '', email: Session.getActiveUser().getEmail() || '',
      status: 'Aktif', proyek_ids: '', dibuat: nowIso_() }]);
    simpanPin_(idAdmin, pinAdmin);
  }
  if (!DB.count('Versi_Acuan')) seedAcuanHargaAhsp_();
  aiSeed_();
  if (!DB.count('Proyek')) isiDataContoh_();
  flush_();

  // 4) Pemicu (dipasang sekali)
  pasangPemicu_();
  flushProp_(); bersihkanCache();

  Logger.log('✅ SETUP SELESAI — ' + NAMA_APP + ' v' + APP_VERSION);
  log.forEach(function (x) { Logger.log('   • ' + x); });
  Logger.log('   Spreadsheet : ' + ss.getUrl());
  if (pinAdmin) {
    Logger.log('👤 AKUN ADMIN PERTAMA (catat sekarang — hanya tampil SEKALI):');
    Logger.log('   Nama pengguna : admin');
    Logger.log('   PIN           : ' + pinAdmin);
  } else Logger.log('ℹ Akun pengguna sudah ada — PIN tidak diubah.');
  Logger.log('➡ Langkah berikutnya: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).');
}

function folderDariProp_(k) { try { return prop_(k) ? DriveApp.getFolderById(prop_(k)) : null; } catch (e) { return null; } }

function siapkanTab_(ss, nama, def) {
  var sh = ss.getSheetByName(nama);
  if (!sh) sh = ss.insertSheet(nama);
  var lastCol = sh.getLastColumn(), head = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  var kurang = def.kol.filter(function (k) { return head.indexOf(k) < 0; });
  if (kurang.length) {
    sh.getRange(1, head.length + 1, 1, kurang.length).setValues([kurang]);
    head = head.concat(kurang);
  }
  // kolom teks diformat '@' agar kode/no HP/ID tidak berubah jadi angka/tanggal
  head.forEach(function (h, i) {
    if (def.angka.indexOf(h) < 0) sh.getRange(1, i + 1, Math.max(sh.getMaxRows(), 2), 1).setNumberFormat('@');
  });
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#0D4EA6').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
}

function pasangPemicu_() {
  var ada = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (ada.indexOf('pemicuMenit') < 0) ScriptApp.newTrigger('pemicuMenit').timeBased().everyMinutes(1).create();
  if (ada.indexOf('pemicuHarian') < 0) ScriptApp.newTrigger('pemicuHarian').timeBased().everyDays(1).atHour(6).create();
}

/** Rapikan baris kosong sisa hapus (jalankan manual sesekali, mis. sebulan sekali). */
function rapikanTabel() {
  var ss = ss_(), n = 0;
  Object.keys(SKEMA).forEach(function (t) {
    var sh = ss.getSheetByName(t); if (!sh || sh.getLastRow() < 2) return;
    var v = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    var isi = v.filter(function (r) { return r.join('') !== ''; });
    if (isi.length === v.length) return;
    sh.getRange(2, 1, v.length, v[0].length).clearContent();
    if (isi.length) sh.getRange(2, 1, isi.length, isi[0].length).setValues(isi);
    n += v.length - isi.length;
  });
  bersihkanCache();
  Logger.log('✅ ' + n + ' baris kosong dirapikan.');
}

/* ============================================================================
 *  DATA AWAL — CONTOH. Ganti dengan AHSP resmi & harga satuan daerah lewat menu Impor.
 * ========================================================================== */
function seedAcuanHargaAhsp_() {
  var idV = uuid_('ACU');
  DB.insert('Versi_Acuan', [{ id: idV, nama: 'Data Contoh (ganti dengan AHSP SE 47/SE/Dk/2026)', nomor_se: 'CONTOH', tgl_berlaku: today_(), status: 'Aktif',
    catatan: 'Koefisien contoh untuk uji coba. Impor AHSP resmi sebelum dipakai untuk tender.', dibuat: nowIso_() }]);
  var H = [
    ['L.01', 'Upah', 'Pekerja', 'OH', 120000], ['L.02', 'Upah', 'Tukang', 'OH', 150000], ['L.03', 'Upah', 'Kepala tukang', 'OH', 165000],
    ['L.04', 'Upah', 'Mandor', 'OH', 175000],
    ['M.01', 'Bahan', 'Semen Portland', 'kg', 1500], ['M.02', 'Bahan', 'Pasir pasang', 'm3', 280000], ['M.03', 'Bahan', 'Pasir beton', 'm3', 300000],
    ['M.04', 'Bahan', 'Batu pecah 1-2 cm', 'm3', 350000], ['M.05', 'Bahan', 'Air kerja', 'liter', 50], ['M.06', 'Bahan', 'Bata merah', 'buah', 900],
    ['M.07', 'Bahan', 'Besi beton polos', 'kg', 14000], ['M.08', 'Bahan', 'Kawat beton', 'kg', 25000], ['M.09', 'Bahan', 'Kayu bekisting kelas III', 'm3', 3500000],
    ['M.10', 'Bahan', 'Paku 5-12 cm', 'kg', 22000], ['M.11', 'Bahan', 'Keramik 40x40 cm', 'm2', 75000], ['M.12', 'Bahan', 'Cat tembok', 'kg', 35000],
    ['M.13', 'Bahan', 'Batu kali', 'm3', 300000], ['M.14', 'Bahan', 'Semen warna (nat)', 'kg', 15000], ['M.15', 'Bahan', 'Plamir tembok', 'kg', 20000],
    ['E.01', 'Alat', 'Molen beton 0,35 m3', 'jam', 75000], ['E.02', 'Alat', 'Excavator 0,8 m3', 'jam', 450000], ['E.03', 'Alat', 'Dump truck 5 ton', 'jam', 250000]
  ];
  DB.insert('Master_Harga', H.map(function (h) {
    return { id: uuid_('HRG'), kode: h[0], jenis: h[1], nama: h[2], satuan: h[3], harga: h[4], wilayah: 'Umum', sumber: 'CONTOH — ganti dengan HSPK daerah', diperbarui: nowIso_() };
  }));
  DB.insert('HSD_Alat', [
    { id: uuid_('ALT'), kode: 'E.02', nama: 'Excavator 0,8 m3', kapasitas: '0,8 m3', sewa_jam: 330000, operator_jam: 45000, bbm_jam: 65000, lain_jam: 10000, total_jam: 450000, sumber: 'CONTOH', diperbarui: nowIso_() }
  ]);
  var G = 'Gedung & Perumahan', J = 'Jalan & Jembatan', S = 'Sumber Daya Air';
  var A = [
    ['A.2.2.1.1', G, 'Persiapan & Tanah', 'Galian tanah biasa sedalam s.d. 1 m', 'm3', [['L.01', 0.75], ['L.04', 0.025]]],
    ['A.2.2.1.9', G, 'Persiapan & Tanah', 'Urugan pasir bawah pondasi/lantai', 'm3', [['L.01', 0.3], ['L.04', 0.01], ['M.02', 1.2]]],
    ['A.3.2.1.1', G, 'Pondasi', 'Pasangan pondasi batu kali campuran 1 PC : 5 PP', 'm3', [['L.01', 1.5], ['L.02', 0.75], ['L.03', 0.075], ['L.04', 0.075], ['M.13', 1.2], ['M.01', 136], ['M.02', 0.544]]],
    ['A.4.1.1.7', G, 'Struktur Beton', 'Beton mutu fc 19,3 MPa (K-225) — sloof, kolom, balok', 'm3', [['L.01', 1.65], ['L.02', 0.275], ['L.03', 0.028], ['L.04', 0.083], ['M.01', 371], ['M.03', 0.499], ['M.04', 0.776], ['M.05', 215], ['E.01', 0.25]]],
    ['A.4.1.1.17', G, 'Struktur Beton', 'Pembesian dengan besi polos (per kg)', 'kg', [['L.01', 0.007], ['L.02', 0.007], ['L.03', 0.0007], ['L.04', 0.0004], ['M.07', 1.05], ['M.08', 0.015]]],
    ['A.4.1.1.20', G, 'Struktur Beton', 'Bekisting kolom/balok kayu', 'm2', [['L.01', 0.3], ['L.02', 0.33], ['L.03', 0.033], ['L.04', 0.006], ['M.09', 0.04], ['M.10', 0.4]]],
    ['A.4.4.1.9', G, 'Dinding', 'Pasangan dinding bata merah campuran 1 PC : 4 PP', 'm2', [['L.01', 0.3], ['L.02', 0.1], ['L.03', 0.01], ['L.04', 0.015], ['M.06', 70], ['M.01', 11.5], ['M.02', 0.043]]],
    ['A.4.4.2.4', G, 'Dinding', 'Plesteran 1 PC : 4 PP tebal 15 mm', 'm2', [['L.01', 0.3], ['L.02', 0.15], ['L.03', 0.015], ['L.04', 0.015], ['M.01', 6.24], ['M.02', 0.024]]],
    ['A.4.4.2.27', G, 'Dinding', 'Acian dinding', 'm2', [['L.01', 0.2], ['L.02', 0.1], ['L.03', 0.01], ['L.04', 0.01], ['M.01', 3.25]]],
    ['A.4.4.3.36', G, 'Lantai', 'Pemasangan lantai keramik 40x40 cm', 'm2', [['L.01', 0.7], ['L.02', 0.35], ['L.03', 0.035], ['L.04', 0.035], ['M.11', 1.06], ['M.01', 10], ['M.02', 0.045], ['M.14', 1.5]]],
    ['A.4.7.1.10', G, 'Finishing', 'Pengecatan tembok baru (1 lapis plamir, 2 lapis cat)', 'm2', [['L.01', 0.02], ['L.02', 0.063], ['L.03', 0.0063], ['L.04', 0.0025], ['M.15', 0.1], ['M.12', 0.26]]],
    ['B.3.1.1', J, 'Pekerjaan Tanah', 'Galian biasa dengan excavator', 'm3', [['L.01', 0.04], ['L.04', 0.004], ['E.02', 0.03], ['E.03', 0.05]]],
    ['C.4.1.1', S, 'Saluran', 'Pasangan batu kali saluran campuran 1 PC : 4 PP', 'm3', [['L.01', 1.5], ['L.02', 0.75], ['L.03', 0.075], ['L.04', 0.075], ['M.13', 1.2], ['M.01', 163], ['M.02', 0.52]]]
  ];
  var jenis = {}; H.forEach(function (h) { jenis[h[0]] = h[1]; });
  DB.insert('Master_AHSP', A.map(function (a) {
    return { id: uuid_('AHS'), kode: a[0], versi_id: idV, bidang: a[1], divisi: a[2], uraian: a[3], satuan: a[4], overhead: '',
      koefisien: JSON.stringify(a[5].map(function (k) { return [jenis[k[0]], k[0], k[1]]; })), catatan: 'CONTOH', diperbarui: nowIso_() };
  }));
  return idV;
}

/** Satu proyek contoh agar dashboard langsung terisi. Hapus (arsipkan) kapan saja dari menu Proyek. */
function isiDataContoh_() {
  var mulai = new Date(Date.now() - 6 * 7 * 864e5), selesai = new Date(mulai.getTime() + 16 * 7 * 864e5);
  var pid = uuid_('PRJ'), f = function (d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); };
  DB.insert('Proyek', [{ id: pid, kode: 'PRJ-01', nama: 'Contoh: Rumah Tinggal 1 Lantai Tipe 54', lokasi: 'Makassar', wilayah: 'Umum', bidang: 'Gedung & Perumahan',
    klien: 'Bapak Contoh', klien_hp: '', klien_email: '', tgl_mulai: f(mulai), tgl_selesai: f(selesai), nilai_kontrak: 0, status: 'Berjalan',
    rab_aktif: '', catatan: 'Proyek contoh — boleh diarsipkan.', dibuat: nowIso_(), diperbarui: nowIso_() }]);
  var acuan = DB.all('Versi_Acuan')[0], ahsp = {}; DB.all('Master_AHSP').forEach(function (a) { ahsp[a.kode] = a; });
  var isi = [['Persiapan & Tanah', 'A.2.2.1.1', 38], ['Persiapan & Tanah', 'A.2.2.1.9', 6], ['Pondasi', 'A.3.2.1.1', 24], ['Struktur Beton', 'A.4.1.1.7', 9.5],
    ['Struktur Beton', 'A.4.1.1.17', 1150], ['Struktur Beton', 'A.4.1.1.20', 84], ['Dinding', 'A.4.4.1.9', 160], ['Dinding', 'A.4.4.2.4', 320],
    ['Dinding', 'A.4.4.2.27', 320], ['Lantai', 'A.4.4.3.36', 54], ['Finishing', 'A.4.7.1.10', 320]];
  var items = isi.map(function (x, i) { var a = ahsp[x[1]]; return { kelompok: x[0], urut: i + 1, ahsp_id: a.id, kode: a.kode, uraian: a.uraian, satuan: a.satuan, volume: x[2], sumber: 'Manual' }; });
  var rab = simpanRabInti_({ me: { id: 'setup', nama: 'Setup' } }, { proyek_id: pid, header: { versi_acuan: acuan.id, overhead: 10, ppn: 11, smkk: 3500000, catatan: 'RAB contoh' }, items: items });
  DB.update('Versi_RAB', rab.id, { status: 'Disetujui', disetujui_oleh: 'Setup', disetujui: nowIso_() });
  DB.update('Proyek', pid, { rab_aktif: rab.id, nilai_kontrak: rab.total });
  var rows = DB.filter('RAB_Item', function (r) { return r.rab_id === rab.id; }), m = 1;
  DB.insert('Jadwal', rows.map(function (r, i) { var d = [1, 2, 3, 4, 5, 5, 6, 8, 9, 11, 13][i] || (i + 1); return { id: uuid_('JDW'), proyek_id: pid, kunci: r.kunci, mulai: d, durasi: i < 2 ? 2 : 3 }; }));
  var lap = [[0, 100], [1, 100], [2, 90], [3, 60], [4, 55], [5, 50], [6, 15]];
  lap.forEach(function (x) {
    var r = rows[x[0]], tgl = new Date(mulai.getTime() + (x[0] + 2) * 7 * 864e5);
    DB.insert('Progres', [{ id: uuid_('PRG'), proyek_id: pid, kunci: r.kunci, tanggal: f(tgl), minggu: mingguKe_(f(mulai), f(tgl)), volume: Math.round(num_(r.volume) * x[1]) / 100,
      persen: x[1], catatan: 'Data contoh', foto: '', pelapor: 'setup', pelapor_nama: 'Setup', offline_id: '', dibuat: nowIso_() }]);
    m++;
  });
}
