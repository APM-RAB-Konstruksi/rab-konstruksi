/**
 * Logika_Lapangan.gs — Analisis progres & kurva S, dashboard, progres lapangan (offline-safe),
 * berkas (foto & model 3D berpotongan), tender + verifikasi QR, ruang proyek 3D, laporan, desain.
 */
var R = R || {};

/* ===================== ANALISIS PROYEK (kurva S rencana vs aktual) ===================== */
var _ANALISIS = {};
function analisisProyek_(pr) {
  if (_ANALISIS[pr.id]) return _ANALISIS[pr.id];
  var rab = rabAktif_(pr.id), n = jumlahMinggu_(pr), kini = mingguKe_(pr.tgl_mulai, today_());
  if (tgl_(today_()) < tgl_(pr.tgl_mulai)) kini = 0;
  var items = rab ? itemRab_(rab.id) : [], jad = {}, rencanaM = [], i, w;
  DB.filter('Jadwal', function (x) { return x.proyek_id === pr.id; }).forEach(function (x) { jad[x.kunci] = x; });
  for (w = 0; w <= n; w++) rencanaM.push(0);
  items.forEach(function (it) {
    var j = jad[it.kunci], m = j && num_(j.mulai) > 0 ? num_(j.mulai) : 1, d = j && num_(j.durasi) > 0 ? num_(j.durasi) : n;
    m = Math.min(m, n); d = Math.max(1, Math.min(d, n - m + 1));
    for (w = m; w < m + d; w++) rencanaM[w] += num_(it.bobot) / d;
  });
  var rencana = [0]; for (w = 1; w <= n; w++) rencana.push(Math.min(100, rencana[w - 1] + rencanaM[w]));
  // aktual: volume terpasang kumulatif per item per minggu
  var vol = {}, delta = {}, terpasang = {}, fotoTerakhir = {};
  items.forEach(function (it) { vol[it.kunci] = num_(it.volume); delta[it.kunci] = []; terpasang[it.kunci] = 0; });
  DB.filter('Progres', function (x) { return x.proyek_id === pr.id; }).sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); })
    .forEach(function (x) {
      if (!(x.kunci in vol)) return;
      var mw = Math.min(n, Math.max(1, mingguKe_(pr.tgl_mulai, x.tanggal)));
      delta[x.kunci][mw] = (delta[x.kunci][mw] || 0) + num_(x.volume);
      terpasang[x.kunci] += num_(x.volume);
      var f = fotoDari_(x.foto); if (f.length) fotoTerakhir[x.kunci] = { foto: f[f.length - 1], tanggal: x.tanggal };
    });
  var persenItem = {}, mingguItem = {}, aktual = [0], batas = Math.min(Math.max(kini, 0), n);
  items.forEach(function (it) {
    var k = it.kunci, c = 0, arr = [0];
    for (w = 1; w <= n; w++) { c += delta[k][w] || 0; arr.push(vol[k] ? Math.min(100, bulat_(c / vol[k] * 100, 1)) : 0); }
    mingguItem[k] = arr; persenItem[k] = vol[k] ? Math.min(100, bulat_(terpasang[k] / vol[k] * 100, 1)) : 0;
  });
  for (w = 1; w <= batas; w++) aktual.push(bulat_(items.reduce(function (s, it) { return s + num_(it.bobot) * mingguItem[it.kunci][w] / 100; }, 0), 2));
  var progres = bulat_(items.reduce(function (s, it) { return s + num_(it.bobot) * persenItem[it.kunci] / 100; }, 0), 2);
  var rencanaKini = kini > n ? 100 : bulat_(rencana[Math.max(0, kini)] || 0, 2), deviasi = bulat_(progres - rencanaKini, 2);
  var status = pr.status;
  if (['Selesai', 'Ditunda', 'Arsip'].indexOf(status) < 0) {
    if (!rab || rab.status !== 'Disetujui') status = 'Perencanaan';
    else if (progres >= 99.95) status = 'Selesai';
    else if (kini >= 1 && deviasi < -num_(setting_('DEVIASI_TERLAMBAT', 10))) status = 'Terlambat';
    else status = kini >= 1 ? 'Berjalan' : 'Perencanaan';
  }
  var nilai = rab ? num_(rab.total) : 0;
  return (_ANALISIS[pr.id] = { rab: rab, items: items, jadwal: jad, minggu: n, kini: kini, rencana: rencana.map(function (x) { return bulat_(x, 2); }), aktual: aktual,
    progres: progres, rencana_kini: rencanaKini, deviasi: deviasi, status: status, persenItem: persenItem, mingguItem: mingguItem, terpasang: terpasang,
    fotoTerakhir: fotoTerakhir, nilai_rab: nilai, nilai_aktual: Math.round(items.reduce(function (s, it) { return s + num_(it.jumlah) * persenItem[it.kunci] / 100; }, 0)) });
}
function ringkasProyek_(pr, peran) {
  var a = analisisProyek_(pr);
  var o = { id: pr.id, kode: pr.kode, nama: pr.nama, lokasi: pr.lokasi, wilayah: pr.wilayah, bidang: pr.bidang, klien: pr.klien,
    tgl_mulai: pr.tgl_mulai, tgl_selesai: pr.tgl_selesai, nilai_kontrak: num_(pr.nilai_kontrak), status: a.status, status_manual: pr.status,
    progres: a.progres, rencana: a.rencana_kini, deviasi: a.deviasi, nilai_rab: a.nilai_rab, rab_id: a.rab ? a.rab.id : '', rab_status: a.rab ? a.rab.status : '',
    rab_no: a.rab ? num_(a.rab.no) : 0, minggu: a.minggu, kini: a.kini, catatan: pr.catatan };
  if (peran !== P_KLIEN && peran !== P_PENGAWAS) { o.klien_hp = pr.klien_hp; o.klien_email = pr.klien_email; }
  return o;
}
function fotoDari_(s) { if (!s) return []; try { var a = JSON.parse(s); return Array.isArray(a) ? a : []; } catch (e) { return String(s).split(',').filter(String).map(function (x) { return [x, x]; }); } }

/* ================================ DASHBOARD ================================ */
R['dash.data'] = { roles: 'SEMUA', fn: function (ctx) {
  var daftar = proyekTerlihat_(ctx), ring = daftar.map(function (p) { return ringkasProyek_(p, ctx.me.peran); });
  var aktif = ring.filter(function (p) { return p.status !== 'Selesai'; });
  var rata = function (arr, k) { return arr.length ? bulat_(arr.reduce(function (s, x) { return s + num_(x[k]); }, 0) / arr.length, 1) : 0; };
  // kurva agregat per bulan (bobot = nilai RAB)
  var bulan = [], kini = tgl_(today_()), mulai = null, akhir = null;
  daftar.forEach(function (p) { var a = tgl_(p.tgl_mulai), b = tgl_(p.tgl_selesai); if (a && (!mulai || a < mulai)) mulai = a; if (b && (!akhir || b > akhir)) akhir = b; });
  if (mulai && akhir) {
    var d = new Date(mulai.getFullYear(), mulai.getMonth(), 1);
    while (d <= akhir && bulan.length < 24) { bulan.push(new Date(d.getFullYear(), d.getMonth() + 1, 0)); d = new Date(d.getFullYear(), d.getMonth() + 1, 1); }
  }
  var fmt = function (x) { return Utilities.formatDate(x, tz_(), 'yyyy-MM-dd'); };
  var kurva = { label: bulan.map(function (b) { return Utilities.formatDate(b, tz_(), 'MMM yy'); }), rencana: [], aktual: [] };
  bulan.forEach(function (b, bi) {
    var sr = 0, sa = 0, sn = 0, adaAktual = b <= kini || (bi > 0 && bulan[bi - 1] < kini);
    daftar.forEach(function (p) {
      var a = analisisProyek_(p); if (!a.nilai_rab) return;
      var w = Math.min(a.minggu, mingguKe_(p.tgl_mulai, fmt(b))); if (tgl_(fmt(b)) < tgl_(p.tgl_mulai)) w = 0;
      sr += a.nilai_rab * (a.rencana[w] || 0); sn += a.nilai_rab;
      sa += a.nilai_rab * (a.aktual[Math.min(w, a.aktual.length - 1)] || 0);
    });
    kurva.rencana.push(sn ? bulat_(sr / sn, 1) : 0);
    kurva.aktual.push(adaAktual && sn ? bulat_(sa / sn, 1) : null);
  });
  return {
    kpi: { nilai_rab: ring.reduce(function (s, p) { return s + p.nilai_rab; }, 0), aktif: aktif.length, progres: rata(aktif.length ? aktif : ring, 'progres'),
           terlambat: ring.filter(function (p) { return p.status === 'Terlambat'; }).length },
    indikator: { berjalan: ring.filter(function (p) { return p.status === 'Berjalan'; }).length, selesai: ring.filter(function (p) { return p.status === 'Selesai'; }).length,
      terlambat: ring.filter(function (p) { return p.status === 'Terlambat'; }).length, perencanaan: ring.filter(function (p) { return p.status === 'Perencanaan'; }).length,
      revisi: DB.filter('Versi_RAB', function (v) { return (v.status === 'Draft' || v.status === 'Diajukan') && daftar.some(function (p) { return p.id === v.proyek_id; }); }).length },
    target: rata(aktif.length ? aktif : ring, 'rencana'), kurva: kurva, proyek: ring, aktivitas: aktivitas_(ctx, daftar)
  };
} };

/** Umpan aktivitas terkini untuk dashboard (progres lapangan + kejadian penting RAB/tender bagi Admin & Estimator). */
var AKSI_FEED = { RAB_SIMPAN: 'menyimpan RAB', SIMPAN_RAB: 'menyimpan RAB', RAB_AJUKAN: 'mengajukan RAB', RAB_SETUJUI: 'menyetujui & mengunci RAB', RAB_TOLAK: 'menolak RAB', RAB_REVISI: 'membuat revisi RAB',
  TERBIT_DOKUMEN: 'menerbitkan dokumen tender', MODEL_3D: 'memperbarui model 3D', TAMBAH_PROYEK: 'membuat proyek', UBAH_PROYEK: 'mengubah proyek', ARSIP_PROYEK: 'mengarsipkan proyek',
  JADWAL_SIMPAN: 'menyusun jadwal', AKTIFKAN_ACUAN: 'mengaktifkan versi acuan', TAMBAH_PENGGUNA: 'menambah pengguna' };
function aktivitas_(ctx, daftar) {
  var id = {}, nama = {}, uraian = {}, out = [];
  daftar.forEach(function (p) { id[p.id] = 1; nama[p.id] = p.nama; });
  var prog = DB.filter('Progres', function (x) { return id[x.proyek_id]; }).slice(-8);
  prog.forEach(function (x) {
    if (!uraian[x.proyek_id]) { uraian[x.proyek_id] = {}; itemRab_((rabAktif_(x.proyek_id) || {}).id || '').forEach(function (it) { uraian[x.proyek_id][it.kunci] = it.uraian; }); }
    out.push({ jenis: 'progres', siapa: x.pelapor_nama || 'Pengawas', teks: 'melapor ' + (uraian[x.proyek_id][x.kunci] || 'pekerjaan') + ' +' + num_(x.volume), proyek: nama[x.proyek_id] || '', proyek_id: x.proyek_id, waktu: x.dibuat || x.tanggal });
  });
  if (ctx.me.peran === P_ADMIN || ctx.me.peran === P_EST) {
    DB.all('Log_Aktivitas').slice(-60).forEach(function (l) {
      var teks = AKSI_FEED[l.aksi] || (/^IMPOR_/.test(l.aksi) ? 'mengimpor data' : ''); if (!teks) return;
      out.push({ jenis: 'log', siapa: l.nama || 'Sistem', teks: teks + (l.objek ? ' · ' + potong_(l.objek, 40) : ''), proyek: '', waktu: l.waktu });
    });
  }
  return out.sort(function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); }).slice(0, 8);
}

/* =============================== LIVE (ringan) =============================== */
/** Dipanggil klien tiap 15–60 dtk: versi data (dari cache, tanpa baca Sheets bila L1 hangat) + notifikasi baru. */
R['live.cek'] = { roles: 'SEMUA', fn: function (ctx, p) {
  var milik = DB.filter('Notif_InApp', function (n) { return n.user_id === ctx.me.id && !n.dibaca; }), sejak = String(p.sejak || '');
  return { v: versi_('data'), belum: milik.length, baru: milik.filter(function (n) { return sejak && String(n.dibuat) > sejak; }).slice(-3).reverse().map(function (n) { return { id: n.id, judul: n.judul, isi: potong_(n.isi, 140), tautan: n.tautan }; }), t: nowIso_() };
} };

/* ============================= PROGRES LAPANGAN ============================= */
R['progres.form'] = { roles: 'AEP', fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) return fail_('Proyek tidak ditemukan.');
  var a = analisisProyek_(pr);
  return { proyek: { id: pr.id, kode: pr.kode, nama: pr.nama, lokasi: pr.lokasi, kini: a.kini, minggu: a.minggu, progres: a.progres },
    rab_status: a.rab ? a.rab.status : '',
    item: a.items.map(function (it) { return { kunci: it.kunci, kelompok: it.kelompok, uraian: it.uraian, satuan: it.satuan, volume: num_(it.volume),
      terpasang: bulat_(a.terpasang[it.kunci], 3), persen: a.persenItem[it.kunci] }; }) };
} };

R['progres.lapor'] = { roles: 'AEP', tulisManual: true, fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  if (p.offline_id && DB.find('Progres', 'offline_id', p.offline_id)) return ok_({ ganda: true }, 'Laporan ini sudah tercatat sebelumnya.');
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) return fail_('Proyek tidak ditemukan.');
  var a = analisisProyek_(pr), it = a.items.filter(function (x) { return x.kunci === p.kunci; })[0];
  if (!it) return fail_('Pekerjaan tidak ditemukan di RAB aktif proyek ini.');
  var target = num_(it.volume), nilai = num_(p.nilai);
  if (!(nilai > 0)) return fail_('Isi tambahan volume atau persen lebih dari 0.', { fields: { nilai: 'Harus lebih dari 0.' } });
  var volume = p.mode === 'persen' ? bulat_(target * nilai / 100, 4) : bulat_(nilai, 4);
  var sisa = target - a.terpasang[it.kunci];
  if (volume > sisa * 1.05 + 1e-9) return fail_('Melebihi sisa pekerjaan. Sisa: ' + bulat_(Math.max(0, sisa), 3) + ' ' + it.satuan + '.', { fields: { nilai: 'Melebihi sisa.' } });
  var tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal || '')) ? p.tanggal : today_();
  if (tanggal > today_()) tanggal = today_();
  // foto disimpan ke Drive DI LUAR kunci (pekerjaan lambat tidak menahan pengguna lain)
  var foto = (p.foto || []).slice(0, 4).map(function (f) { return simpanFoto_(ctx, pr, f); });
  return kunci_(function () {
    if (p.offline_id && DB.find('Progres', 'offline_id', p.offline_id)) return ok_({ ganda: true }, 'Laporan ini sudah tercatat sebelumnya.');
    var id = uuid_('PRG');
    DB.insert('Progres', [{ id: id, proyek_id: pr.id, kunci: it.kunci, tanggal: tanggal, minggu: mingguKe_(pr.tgl_mulai, tanggal), volume: volume,
      persen: target ? bulat_(volume / target * 100, 2) : 0, catatan: potong_(trim_(p.catatan), 1000), foto: foto.length ? JSON.stringify(foto) : '',
      pelapor: ctx.me.id, pelapor_nama: ctx.me.nama, offline_id: trim_(p.offline_id), dibuat: nowIso_() }]);
    kirimNotif_('PROGRES_DILAPORKAN', penggunaPeran_([P_ADMIN, P_EST]).filter(function (u) { return u.id !== ctx.me.id; }),
      { proyek: pr.nama, pekerjaan: it.uraian, volume: volume + ' ' + it.satuan, oleh: ctx.me.nama }, id, '#/riwayat?p=' + pr.id);
    return ok_({ id: id, volume: volume }, 'Laporan progres terkirim: ' + it.uraian + ' +' + bulat_(volume, 3) + ' ' + it.satuan + '.');
  });
} };

R['progres.riwayat'] = { roles: 'SEMUA', fn: function (ctx, p) {
  var ids = {};
  if (p.proyek_id) { bolehProyek_(ctx, p.proyek_id); ids[p.proyek_id] = DB.get('Proyek', p.proyek_id); }
  else proyekTerlihat_(ctx).forEach(function (x) { ids[x.id] = x; });
  var uraian = {};
  Object.keys(ids).forEach(function (pid) { if (!ids[pid]) return; var a = analisisProyek_(ids[pid]); a.items.forEach(function (it) { uraian[pid + '|' + it.kunci] = [it.uraian, it.satuan]; }); });
  return DB.filter('Progres', function (x) { return ids[x.proyek_id] && (!p.dari || x.tanggal >= p.dari); })
    .sort(function (a, b) { return String(b.tanggal + b.dibuat).localeCompare(String(a.tanggal + a.dibuat)); }).slice(0, num_(p.batas, 200))
    .map(function (x) { var u = uraian[x.proyek_id + '|' + x.kunci] || ['(pekerjaan dari revisi lama)', '']; return { id: x.id, proyek_id: x.proyek_id, proyek: ids[x.proyek_id].nama,
      kunci: x.kunci, uraian: u[0], satuan: u[1], tanggal: x.tanggal, minggu: num_(x.minggu), volume: num_(x.volume), persen: num_(x.persen), catatan: x.catatan,
      foto: fotoDari_(x.foto), pelapor: x.pelapor_nama }; });
} };
R['progres.hapus'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var x = DB.get('Progres', p.id); if (!x) return fail_('Laporan tidak ditemukan.');
  DB.hapus('Progres', p.id); catatLog_(ctx, 'HAPUS_PROGRES', x.proyek_id, x.tanggal, 'volume ' + x.volume);
  return ok_(null, 'Laporan progres dihapus.');
} };

/* ============================== BERKAS (Drive) ============================== */
/** Folder per proyek (dibuat saat pertama dipakai): "KODE - Nama" / subfolder. */
function folderProyek_(pr, sub) {
  var k = 'FDR_' + pr.id + '_' + sub, id = prop_(k);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var kp = 'FDR_' + pr.id, induk = null;
  try { induk = prop_(kp) ? DriveApp.getFolderById(prop_(kp)) : null; } catch (e) { induk = null; }
  if (!induk) { induk = DriveApp.getFolderById(prop_('FOLDER_PROYEK')).createFolder(pr.kode + ' - ' + pr.nama); setProp_(kp, induk.getId()); }
  var f = induk.createFolder(sub); setProp_(k, f.getId()); return f;
}
function simpanFoto_(ctx, pr, f) {
  var mime = /^image\/(jpeg|png|webp)$/.test(f.mime || '') ? f.mime : 'image/jpeg', ext = mime.split('/')[1];
  var stamp = Utilities.formatDate(new Date(), tz_(), 'yyyyMMdd-HHmmss'), folder = folderProyek_(pr, 'Foto_Progres'), hasil = [];
  [['data', ''], ['thumb', '_kecil']].forEach(function (x) {
    if (!f[x[0]]) return;
    var bytes = Utilities.base64Decode(String(f[x[0]]).replace(/^data:[^,]+,/, ''));
    if (bytes.length > 4 * 1024 * 1024) throw galat_('VALIDATION', 'Ukuran foto terlalu besar (maks. 4 MB).');
    var file = folder.createFile(Utilities.newBlob(bytes, mime, 'progres_' + stamp + x[1] + '.' + ext));
    hasil.push({ id: uuid_('BRK'), file_id: file.getId(), nama: file.getName(), mime: mime, ukuran: bytes.length, jenis: 'foto', proyek_id: pr.id, oleh: ctx.me.id, dibuat: nowIso_() });
  });
  if (!hasil.length) return null;
  kunci_(function () { DB.insert('Berkas', hasil); });
  return [hasil[0].id, (hasil[1] || hasil[0]).id];
}
/** Unggah berkas besar (model 3D) per potongan ≤ 3 MB. Tiap potongan = 1 file Drive; tidak digabung di server. */
R['berkas.unggah'] = { roles: 'AEP', tulisManual: true, fn: function (ctx, p) {
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) return fail_('Proyek tidak ditemukan.'); bolehProyek_(ctx, pr.id);
  var idx = Math.round(num_(p.idx)), total = Math.round(num_(p.total));
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(String(p.uploadId || ''))) return fail_('ID unggahan tidak valid.');
  if (total < 1 || total > 12 || idx < 0 || idx >= total) return fail_('Berkas terlalu besar (maks. 36 MB) atau potongan tidak valid.');
  var bytes = Utilities.base64Decode(String(p.data || ''));
  if (bytes.length > 3.2 * 1024 * 1024) return fail_('Potongan terlalu besar.');
  var nama = potong_(String(p.nama || 'berkas').replace(/[^\w.\- ]+/g, '_'), 80);
  var file = folderProyek_(pr, p.jenis === 'gambar' ? 'Gambar_Kerja' : 'Model_3D').createFile(Utilities.newBlob(bytes, 'application/octet-stream', nama + (total > 1 ? '.part' + (idx + 1) : '')));
  var kp = 'UPL_' + p.uploadId, daftar = {}; try { daftar = JSON.parse(prop_(kp, '{}')); } catch (e) { }
  daftar[idx] = file.getId(); setProp_(kp, JSON.stringify(daftar));
  if (Object.keys(daftar).length < total) { flushProp_(); return ok_({ selesai: false, idx: idx }); }
  var ids = []; for (var i = 0; i < total; i++) { if (!daftar[i]) return fail_('Potongan ' + (i + 1) + ' hilang. Ulangi unggahan.'); ids.push(daftar[i]); }
  delProp_(kp);
  var rec = { id: uuid_('BRK'), file_id: ids.join(','), nama: nama, mime: p.mime || 'application/octet-stream', ukuran: num_(p.ukuran), jenis: p.jenis || 'model', proyek_id: pr.id, oleh: ctx.me.id, dibuat: nowIso_() };
  kunci_(function () { DB.insert('Berkas', [rec]); });
  return ok_({ selesai: true, berkas_id: rec.id, potongan: total }, 'Berkas ' + nama + ' terunggah.');
} };
/** Ambil satu potongan berkas (base64). Akses dicek lewat proyek pemilik berkas. */
R['berkas.ambil'] = { roles: 'SEMUA', fn: function (ctx, p) {
  var b = DB.get('Berkas', p.id); if (!b) return fail_('Berkas tidak ditemukan.');
  bolehProyek_(ctx, b.proyek_id);
  var parts = String(b.file_id).split(','), idx = Math.max(0, Math.min(parts.length - 1, Math.round(num_(p.idx))));
  var blob = DriveApp.getFileById(parts[idx]).getBlob();
  return { id: b.id, idx: idx, total: parts.length, nama: b.nama, mime: b.mime, ukuran: num_(b.ukuran), data: Utilities.base64Encode(blob.getBytes()) };
} };

/* ================================== TENDER ================================== */
R['tender.data'] = { roles: 'AE', fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id), rab = p.rab_id ? DB.get('Versi_RAB', p.rab_id) : rabAktif_(p.proyek_id);
  if (!rab) return { proyek: { id: pr.id, nama: pr.nama }, rab: null };
  var items = itemRab_(rab.id), sh = sumberHarga_(rab, pr), oh = num_(rab.overhead), dipakai = {}, analisa = [];
  items.forEach(function (it) {
    var a = it.ahsp_id ? sh.ahsp(it.ahsp_id) : null;
    if (!a) { analisa.push({ kunci: it.kunci, kode: it.kode, uraian: it.uraian, satuan: it.satuan, manual: true, hsp: num_(it.harga_satuan) }); return; }
    var c = hitungAhsp_(a, sh.peta, oh, true);
    c.rinci.forEach(function (r) { dipakai[r.kode] = { kode: r.kode, jenis: r.jenis, uraian: r.uraian, satuan: r.satuan, harga: r.harga }; });
    analisa.push({ kunci: it.kunci, kode: a.kode, uraian: it.uraian, satuan: it.satuan, hitung: c });
  });
  var ohMin = num_(setting_('OH_MIN', 10)), ohMax = num_(setting_('OH_MAX', 15)), acuan = DB.get('Versi_Acuan', rab.versi_acuan) || {};
  var kosong = items.filter(function (it) { return !(num_(it.volume) > 0) || !(num_(it.harga_satuan) > 0); }).length;
  var cek = [
    { id: 'oh', ok: oh >= ohMin && oh <= ohMax, judul: 'Biaya umum dan keuntungan ' + oh + '% (' + ohMin + '–' + ohMax + '%)', ket: oh >= ohMin && oh <= ohMax ? 'Memenuhi standar kewajaran' : 'Ubah persentase pada RAB' },
    { id: 'kosong', ok: kosong === 0, judul: kosong ? kosong + ' item volume/harga kosong' : 'Semua item memiliki volume & harga', ket: kosong ? 'Perlu dilengkapi pada RAB sebelum ekspor' : 'Lengkap' },
    { id: 'smkk', ok: num_(rab.smkk) > 0, judul: num_(rab.smkk) > 0 ? 'Biaya penerapan SMKK ' + rupiah_(rab.smkk) : 'Biaya penerapan SMKK belum diisi', ket: num_(rab.smkk) > 0 ? 'Tercantum terpisah dari biaya langsung' : 'Isi biaya SMKK di RAB' },
    { id: 'ppn', ok: num_(rab.ppn) > 0, peringatan: true, judul: num_(rab.ppn) > 0 ? 'PPN ' + num_(rab.ppn) + '%' : 'PPN belum diatur', ket: num_(rab.ppn) > 0 ? 'Tarif sesuai pengaturan RAB' : 'Atur tarif PPN di RAB bila pekerjaan dikenai PPN' },
    { id: 'kunci', ok: rab.status === 'Disetujui', peringatan: true, judul: rab.status === 'Disetujui' ? 'RAB sudah disetujui & dikunci' : 'RAB masih ' + rab.status, ket: rab.status === 'Disetujui' ? 'Harga dibekukan' : 'Sebaiknya setujui RAB sebelum tender' },
    { id: 'acuan', ok: acuan.nomor_se !== 'CONTOH', peringatan: true, judul: 'Acuan: ' + (acuan.nama || '-'), ket: acuan.nomor_se === 'CONTOH' ? 'Masih memakai data contoh — impor AHSP resmi' : 'Acuan resmi' }
  ];
  var a = analisisProyek_(pr), jadwal = items.map(function (it) { var j = a.jadwal[it.kunci] || {}; return { kunci: it.kunci, mulai: num_(j.mulai), durasi: num_(j.durasi) }; });
  return {
    proyek: { id: pr.id, kode: pr.kode, nama: pr.nama, lokasi: pr.lokasi, bidang: pr.bidang, klien: pr.klien, tgl_mulai: pr.tgl_mulai, tgl_selesai: pr.tgl_selesai },
    rab: Object.assign({ id: rab.id, no: num_(rab.no), status: rab.status, overhead: oh, ppn: num_(rab.ppn), acuan: acuan.nama || '-', acuan_se: acuan.nomor_se || '', beku: sh.beku }, totalRab_(rab.biaya_langsung, rab.smkk, rab.ppn)),
    items: items.map(function (it) { return { kunci: it.kunci, kelompok: it.kelompok, kode: it.kode, uraian: it.uraian, satuan: it.satuan, volume: num_(it.volume), harga_satuan: num_(it.harga_satuan), jumlah: num_(it.jumlah), bobot: num_(it.bobot) }; }),
    analisa: analisa, harga_dasar: Object.keys(dipakai).sort().map(function (k) { return dipakai[k]; }),
    cek: cek, lolos: cek.every(function (c) { return c.ok || c.peringatan; }), minggu: a.minggu, rencana: a.rencana, jadwal: jadwal,
    dokumen: DB.filter('Dokumen_Tender', function (d) { return d.proyek_id === pr.id; }).slice(-20).reverse(),
    usaha: { nama: setting_('NAMA_USAHA', NAMA_APP), alamat: setting_('ALAMAT_USAHA'), kota: setting_('KOTA_TTD'), penandatangan: setting_('PENANDATANGAN'), jabatan: setting_('JABATAN_TTD'), app_url: setting_('APP_URL') },
    batas_wajar: num_(setting_('BATAS_WAJAR', 80))
  };
} };
R['tender.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var pr = DB.get('Proyek', p.proyek_id), rab = DB.get('Versi_RAB', p.rab_id);
  if (!pr || !rab) return fail_('Proyek atau RAB tidak ditemukan.');
  var jenis = p.jenis === 'Penawaran' ? 'Penawaran' : 'HPS', nilai = num_(p.nilai) || num_(rab.total), hps = num_(p.nilai_hps);
  var kode = acak_(10, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
  DB.insert('Dokumen_Tender', [{ id: uuid_('DOK'), proyek_id: pr.id, rab_id: rab.id, jenis: jenis, nilai: nilai, nilai_hps: hps, rasio: hps ? bulat_(nilai / hps * 100, 2) : '',
    kode: kode, status: 'Terbit', oleh: ctx.me.nama, dibuat: nowIso_() }]);
  catatLog_(ctx, 'TERBIT_DOKUMEN', pr.kode, '', jenis + ' ' + rupiah_(nilai));
  return ok_({ kode: kode }, 'Paket dokumen ' + jenis + ' diterbitkan dengan kode verifikasi ' + kode + '.');
} };
/** Publik: cek keaslian dokumen dari QR. Hanya ringkasan, tanpa rincian harga. */
R['dok.verifikasi'] = { publik: true, fn: function (ctx, p) {
  var k = trim_(p.kode).toUpperCase();
  if (!/^[A-Z0-9]{10}$/.test(k)) return { valid: false };
  var d = DB.find('Dokumen_Tender', 'kode', k); if (!d) return { valid: false };
  var pr = DB.get('Proyek', d.proyek_id) || {}, rab = DB.get('Versi_RAB', d.rab_id) || {};
  return { valid: true, jenis: d.jenis, proyek: pr.nama, kode_proyek: pr.kode, lokasi: pr.lokasi, nilai: num_(d.nilai), revisi: num_(rab.no), tanggal: d.dibuat, oleh: d.oleh,
    usaha: setting_('NAMA_USAHA', NAMA_APP), status: d.status };
} };

/* ============================= RUANG PROYEK 3D ============================= */
R['m3d.data'] = { roles: 'SEMUA', fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id), a = analisisProyek_(pr);
  var model = DB.filter('Model_3D', function (m) { return m.proyek_id === pr.id; }).sort(function (x, y) { return String(y.dibuat).localeCompare(String(x.dibuat)); });
  var m0 = model[0] || null, tautan = m0 ? DB.filter('Elemen_3D', function (e) { return e.model_id === m0.id; }) : [];
  var klien = ctx.me.peran === P_KLIEN;
  return {
    proyek: { id: pr.id, kode: pr.kode, nama: pr.nama, bidang: pr.bidang, tgl_mulai: pr.tgl_mulai, progres: a.progres, status: a.status },
    minggu: a.minggu, kini: Math.min(Math.max(a.kini, 0), a.minggu), rencana: a.rencana, aktual: a.aktual,
    model: model.map(function (m) { var o = { id: m.id, nama: m.nama, mode: m.mode, format: m.format, ukuran: num_(m.ukuran), versi: num_(m.versi), dibuat: m.dibuat };
      if (m.mode === 'param') { try { o.param = JSON.parse(m.param); } catch (e) { o.param = null; } } else o.berkas_id = m.file_id; return o; }),
    tautan: tautan.map(function (e) { return { ref: e.ref, kunci: e.kunci, label: e.label }; }),
    item: a.items.map(function (it) { var j = a.jadwal[it.kunci] || {}, f = a.fotoTerakhir[it.kunci]; return { kunci: it.kunci, kelompok: it.kelompok, kode: it.kode, uraian: it.uraian, satuan: it.satuan,
      volume: num_(it.volume), jumlah: klien ? num_(it.jumlah) : num_(it.jumlah), persen: a.persenItem[it.kunci], terpasang: bulat_(a.terpasang[it.kunci], 3),
      mulai: num_(j.mulai), durasi: num_(j.durasi), minggu: a.mingguItem[it.kunci], foto: f ? f.foto : null, foto_tgl: f ? f.tanggal : '' }; })
  };
} };
R['m3d.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) return fail_('Proyek tidak ditemukan.');
  var mode = p.mode === 'file' ? 'file' : 'param';
  if (mode === 'file' && !DB.get('Berkas', p.berkas_id)) return fail_('Berkas model belum terunggah.');
  if (mode === 'param' && !p.param) return fail_('Parameter model kosong.');
  var versi = DB.filter('Model_3D', function (m) { return m.proyek_id === pr.id; }).length + 1, id = uuid_('M3D');
  DB.insert('Model_3D', [{ id: id, proyek_id: pr.id, nama: trim_(p.nama) || (mode === 'file' ? 'Model unggahan' : 'Model ukuran'), mode: mode, format: trim_(p.format) || (mode === 'param' ? 'param' : ''),
    file_id: mode === 'file' ? p.berkas_id : '', ukuran: num_(p.ukuran), param: mode === 'param' ? JSON.stringify(p.param) : '', versi: versi, dibuat: nowIso_() }]);
  if (p.tautan && p.tautan.length) DB.insert('Elemen_3D', p.tautan.filter(function (t) { return t.ref && t.kunci; }).map(function (t) { return { id: uuid_('EL'), model_id: id, ref: String(t.ref), kunci: t.kunci, label: potong_(t.label, 80) }; }));
  catatLog_(ctx, 'MODEL_3D', pr.kode, '', mode + ' v' + versi);
  return ok_({ id: id, versi: versi }, 'Model 3D versi ' + versi + ' disimpan.');
} };
R['m3d.tautkan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var m = DB.get('Model_3D', p.model_id); if (!m) return fail_('Model tidak ditemukan.');
  var ada = DB.filter('Elemen_3D', function (e) { return e.model_id === m.id && e.ref === String(p.ref); })[0];
  if (!p.kunci) { if (ada) DB.hapus('Elemen_3D', ada.id); return ok_(null, 'Tautan elemen dilepas.'); }
  if (ada) DB.update('Elemen_3D', ada.id, { kunci: p.kunci, label: potong_(p.label, 80) });
  else DB.insert('Elemen_3D', [{ id: uuid_('EL'), model_id: m.id, ref: String(p.ref), kunci: p.kunci, label: potong_(p.label, 80) }]);
  return ok_(null, 'Elemen ditautkan ke item RAB.');
} };

/* ================================== LAPORAN ================================== */
R['lap.data'] = { roles: 'SEMUA', fn: function (ctx, p) {
  var daftar = proyekTerlihat_(ctx).filter(function (x) { return !p.bidang || x.bidang === p.bidang; });
  var baris = daftar.map(function (x) { var r = ringkasProyek_(x, ctx.me.peran), a = analisisProyek_(x); r.nilai_aktual = a.nilai_aktual; return r; });
  var pilih = p.proyek_id ? daftar.filter(function (x) { return x.id === p.proyek_id; })[0] : daftar[0];
  var detail = null;
  if (pilih) {
    var a = analisisProyek_(pilih), kel = {};
    a.items.forEach(function (it) { var k = it.kelompok || 'Umum'; kel[k] = kel[k] || { kelompok: k, bobot: 0, capai: 0, nilai: 0 }; kel[k].bobot += num_(it.bobot); kel[k].capai += num_(it.bobot) * a.persenItem[it.kunci] / 100; kel[k].nilai += num_(it.jumlah); });
    detail = { id: pilih.id, nama: pilih.nama, minggu: a.minggu, kini: a.kini, rencana: a.rencana, aktual: a.aktual, nilai: a.nilai_rab,
      biaya_rencana: a.rencana.map(function (x) { return Math.round(a.nilai_rab * x / 100); }), biaya_aktual: a.aktual.map(function (x) { return Math.round(a.nilai_rab * x / 100); }),
      kelompok: Object.keys(kel).map(function (k) { var o = kel[k]; return { kelompok: k, bobot: bulat_(o.bobot, 2), persen: o.bobot ? bulat_(o.capai / o.bobot * 100, 1) : 0, nilai: o.nilai }; }),
      item: a.items.map(function (it) { return { kelompok: it.kelompok, uraian: it.uraian, satuan: it.satuan, volume: num_(it.volume), terpasang: bulat_(a.terpasang[it.kunci], 3), persen: a.persenItem[it.kunci], bobot: num_(it.bobot), jumlah: num_(it.jumlah) }; }) };
  }
  return { baris: baris, detail: detail };
} };

/* ============================ STUDIO DESAIN (riwayat) ============================ */
R['desain.list'] = { roles: 'AE', fn: function (ctx, p) {
  return DB.filter('Desain_AI', function (d) { return !p.proyek_id || d.proyek_id === p.proyek_id; }).slice(-30).reverse().map(function (d) {
    var h = null; try { h = JSON.parse(d.hasil); } catch (e) { }
    return { id: d.id, proyek_id: d.proyek_id, judul: d.judul, prompt: d.prompt, hasil: h, versi: num_(d.versi), oleh: d.oleh, dibuat: d.dibuat };
  });
} };
R['desain.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  if (!p.hasil || !p.hasil.ruang || !p.hasil.ruang.length) return fail_('Desain belum berisi ruang.');
  var judul = trim_(p.judul || p.hasil.judul) || 'Desain tanpa judul';
  var versi = DB.filter('Desain_AI', function (d) { return d.proyek_id === (p.proyek_id || '') && d.judul === judul; }).length + 1, id = uuid_('DSN');
  DB.insert('Desain_AI', [{ id: id, proyek_id: p.proyek_id || '', judul: judul, prompt: potong_(p.prompt, 2000), hasil: JSON.stringify(p.hasil), versi: versi, oleh: ctx.me.nama, dibuat: nowIso_() }]);
  return ok_({ id: id, versi: versi }, 'Desain "' + judul + '" versi ' + versi + ' disimpan.');
} };

/* ====================== PEMICU HARIAN: proyek terlambat ====================== */
function cekProyekTerlambat_() {
  var kirim = [];
  DB.all('Proyek').forEach(function (pr) {
    if (pr.status === 'Arsip') return;
    var a = analisisProyek_(pr);
    if (a.status !== 'Terlambat' || prop_('TELAT_' + pr.id) === today_()) return;
    kirim.push([pr, a]);
  });
  if (!kirim.length) return;
  kunci_(function () {
    kirim.forEach(function (x) {
      var pr = x[0], a = x[1];
      kirimNotif_('PROYEK_TERLAMBAT', penggunaPeran_([P_ADMIN, P_EST]).concat(penggunaProyek_(pr.id, [P_PENGAWAS])),
        { proyek: pr.nama, progres: a.progres + '%', rencana: a.rencana_kini + '%', deviasi: a.deviasi + '%' }, pr.id, '#/laporan?p=' + pr.id);
      setProp_('TELAT_' + pr.id, today_());
    });
  });
}
