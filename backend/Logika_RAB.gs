/**
 * Logika_RAB.gs — Harga dasar, HSD alat, versi acuan, AHSP, proyek, RAB (versi/revisi/kunci), jadwal.
 * Rumus harga satuan pekerjaan (pola AHSP):
 *   D = Σ(koef × harga dasar upah/bahan/alat),  E = D × biaya umum & keuntungan (%),  HSP = D + E
 * Total RAB = (Σ volume × HSP + biaya SMKK) × (1 + PPN %)
 */
var R = R || {};
var BIDANG = ['Gedung & Perumahan', 'Jalan & Jembatan', 'Sumber Daya Air'];
var JENIS_HARGA = ['Upah', 'Bahan', 'Alat'];

/* ============================ PERHITUNGAN ============================ */
var _PETA = {};
function petaHarga_(wilayah) {
  wilayah = wilayah || 'Umum';
  if (_PETA[wilayah]) return _PETA[wilayah];
  var m = {};
  DB.all('Master_Harga').forEach(function (h) {
    var cocok = String(h.wilayah || 'Umum') === wilayah;
    if (!m[h.kode] || (cocok && !m[h.kode].cocok)) m[h.kode] = { harga: num_(h.harga), nama: h.nama, satuan: h.satuan, jenis: h.jenis, cocok: cocok };
  });
  return (_PETA[wilayah] = m);
}
function koefDari_(a) { try { var k = JSON.parse(a.koefisien || '[]'); return Array.isArray(k) ? k : []; } catch (e) { return []; } }
/** Hitung harga satuan pekerjaan satu AHSP. koef = [[jenis, kodeHarga, koefisien], ...] */
function hitungAhsp_(a, peta, oh, rinci) {
  var t = { Upah: 0, Bahan: 0, Alat: 0 }, baris = [];
  koefDari_(a).forEach(function (x) {
    var h = peta[x[1]] || {}, harga = num_(h.harga), j = num_(x[2]) * harga, jenis = JENIS_HARGA.indexOf(x[0]) > -1 ? x[0] : (h.jenis || 'Bahan');
    t[jenis] += j;
    if (rinci) baris.push({ jenis: jenis, kode: x[1], uraian: h.nama || x[3] || x[1], satuan: h.satuan || x[4] || '', koef: num_(x[2]), harga: harga, jumlah: bulat_(j, 2), ada: !!h.nama });
  });
  var d = t.Upah + t.Bahan + t.Alat, ohp = oh !== undefined && oh !== null ? num_(oh) : num_(a.overhead, num_(setting_('OH_DEFAULT', 10)));
  return { upah: bulat_(t.Upah, 2), bahan: bulat_(t.Bahan, 2), alat: bulat_(t.Alat, 2), d: bulat_(d, 2), oh: ohp, e: bulat_(d * ohp / 100, 2), hsp: bulat_(d * (1 + ohp / 100), 2), rinci: baris };
}
function acuanAktif_() { var v = DB.all('Versi_Acuan'); return v.filter(function (x) { return x.status === 'Aktif'; })[0] || v[v.length - 1] || { id: '', nama: '-' }; }

/* ============================ HARGA DASAR ============================ */
R['harga.list'] = { roles: 'AE', fn: function () {
  return DB.all('Master_Harga').map(function (h) {
    return { id: h.id, kode: h.kode, jenis: h.jenis, nama: h.nama, satuan: h.satuan, harga: num_(h.harga), wilayah: h.wilayah || 'Umum', sumber: h.sumber, diperbarui: h.diperbarui };
  });
} };
R['harga.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['kode', 'jenis', 'nama', 'satuan']);
  if (JENIS_HARGA.indexOf(p.jenis) < 0) return fail_('Jenis harus Upah, Bahan, atau Alat.');
  var harga = num_(p.harga, -1); if (harga < 0) return fail_('Harga harus angka ≥ 0.', { fields: { harga: 'Harus angka.' } });
  var kode = trim_(p.kode).toUpperCase(), wil = trim_(p.wilayah) || 'Umum';
  var kembar = DB.filter('Master_Harga', function (h) { return h.kode === kode && (h.wilayah || 'Umum') === wil && h.id !== p.id; })[0];
  if (kembar) return fail_('Kode ' + kode + ' untuk wilayah ' + wil + ' sudah ada.', { fields: { kode: 'Sudah ada.' } });
  var rec = { kode: kode, jenis: p.jenis, nama: trim_(p.nama), satuan: trim_(p.satuan), harga: harga, wilayah: wil, sumber: trim_(p.sumber), diperbarui: nowIso_() };
  if (p.id) {
    var lama = DB.get('Master_Harga', p.id); if (!lama) return fail_('Data harga tidak ditemukan.');
    if (num_(lama.harga) !== harga) DB.insert('Riwayat_Harga', [{ id: uuid_('RWH'), harga_id: p.id, kode: kode, harga_lama: num_(lama.harga), harga_baru: harga, oleh: ctx.me.nama, tanggal: nowIso_() }]);
    DB.update('Master_Harga', p.id, rec);
    return ok_({ id: p.id }, 'Harga ' + kode + ' disimpan.');
  }
  rec.id = uuid_('HRG'); DB.insert('Master_Harga', [rec]);
  DB.insert('Riwayat_Harga', [{ id: uuid_('RWH'), harga_id: rec.id, kode: kode, harga_lama: '', harga_baru: harga, oleh: ctx.me.nama, tanggal: nowIso_() }]);
  return ok_({ id: rec.id }, 'Harga ' + kode + ' ditambahkan.');
} };
R['harga.hapus'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var h = DB.get('Master_Harga', p.id); if (!h) return fail_('Data tidak ditemukan.');
  DB.hapus('Master_Harga', p.id); catatLog_(ctx, 'HAPUS_HARGA', h.kode, h.nama, 'dihapus');
  return ok_(null, 'Harga ' + h.kode + ' dihapus.');
} };
R['harga.riwayat'] = { roles: 'AE', fn: function (ctx, p) {
  return DB.filter('Riwayat_Harga', function (r) { return r.kode === p.kode; }).slice(-50).reverse();
} };

/* ============================ HSD ALAT BERAT ============================ */
R['alat.list'] = { roles: 'AE', fn: function () { return DB.all('HSD_Alat'); } };
R['alat.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['kode', 'nama']);
  var kode = trim_(p.kode).toUpperCase(), total = ['sewa_jam', 'operator_jam', 'bbm_jam', 'lain_jam'].reduce(function (s, k) { return s + Math.max(0, num_(p[k])); }, 0);
  var rec = { kode: kode, nama: trim_(p.nama), kapasitas: trim_(p.kapasitas), sewa_jam: num_(p.sewa_jam), operator_jam: num_(p.operator_jam), bbm_jam: num_(p.bbm_jam),
    lain_jam: num_(p.lain_jam), total_jam: bulat_(total, 2), sumber: trim_(p.sumber), diperbarui: nowIso_() };
  if (p.id) DB.update('HSD_Alat', p.id, rec); else { rec.id = uuid_('ALT'); DB.insert('HSD_Alat', [rec]); }
  // sinkron ke harga dasar (jenis Alat, satuan jam, wilayah Umum)
  var h = DB.filter('Master_Harga', function (x) { return x.kode === kode && (x.wilayah || 'Umum') === 'Umum'; })[0];
  if (h) { if (num_(h.harga) !== rec.total_jam) DB.insert('Riwayat_Harga', [{ id: uuid_('RWH'), harga_id: h.id, kode: kode, harga_lama: num_(h.harga), harga_baru: rec.total_jam, oleh: ctx.me.nama, tanggal: nowIso_() }]);
    DB.update('Master_Harga', h.id, { nama: rec.nama, harga: rec.total_jam, jenis: 'Alat', satuan: 'jam', diperbarui: nowIso_() }); }
  else DB.insert('Master_Harga', [{ id: uuid_('HRG'), kode: kode, jenis: 'Alat', nama: rec.nama, satuan: 'jam', harga: rec.total_jam, wilayah: 'Umum', sumber: 'HSD Alat', diperbarui: nowIso_() }]);
  return ok_({ id: rec.id || p.id, total: rec.total_jam }, 'HSD alat disimpan dan harga dasar ' + kode + ' diperbarui.');
} };

/* ============================ VERSI ACUAN ============================ */
R['acuan.list'] = { roles: 'AE', fn: function () {
  var n = {}; DB.all('Master_AHSP').forEach(function (a) { n[a.versi_id] = (n[a.versi_id] || 0) + 1; });
  return DB.all('Versi_Acuan').map(function (v) { return Object.assign({}, v, { jumlah: n[v.id] || 0 }); });
} };
R['acuan.simpan'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['nama']);
  var rec = { nama: trim_(p.nama), nomor_se: trim_(p.nomor_se), tgl_berlaku: trim_(p.tgl_berlaku), catatan: trim_(p.catatan) };
  if (p.id) { DB.update('Versi_Acuan', p.id, rec); return ok_({ id: p.id }, 'Versi acuan disimpan.'); }
  rec.id = uuid_('ACU'); rec.status = 'Arsip'; rec.dibuat = nowIso_();
  if (p.salinDari) {
    var asal = DB.filter('Master_AHSP', function (a) { return a.versi_id === p.salinDari; });
    DB.insert('Master_AHSP', asal.map(function (a) { var b = Object.assign({}, a); b.id = uuid_('AHS'); b.versi_id = rec.id; b.diperbarui = nowIso_(); return b; }));
  }
  DB.insert('Versi_Acuan', [rec]);
  catatLog_(ctx, 'TAMBAH_ACUAN', rec.nama, '', p.salinDari ? 'disalin dari versi lain' : 'kosong');
  return ok_({ id: rec.id }, 'Versi acuan ditambahkan' + (p.salinDari ? ' beserta salinan AHSP.' : '.'));
} };
R['acuan.aktifkan'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var v = DB.get('Versi_Acuan', p.id); if (!v) return fail_('Versi tidak ditemukan.');
  DB.all('Versi_Acuan').forEach(function (x) { var st = x.id === p.id ? 'Aktif' : 'Arsip'; if (x.status !== st) DB.update('Versi_Acuan', x.id, { status: st }); });
  catatLog_(ctx, 'AKTIFKAN_ACUAN', v.nama, '', 'Aktif');
  return ok_(null, v.nama + ' sekarang menjadi acuan aktif untuk RAB baru. RAB lama tetap memakai acuannya sendiri.');
} };

/* ================================ AHSP ================================ */
R['ahsp.list'] = { roles: 'AE', fn: function (ctx, p) {
  var v = p.versi_id || acuanAktif_().id, peta = petaHarga_(p.wilayah), oh = p.oh !== undefined && p.oh !== '' ? num_(p.oh) : null;
  return { versi_id: v, item: DB.filter('Master_AHSP', function (a) { return a.versi_id === v; }).map(function (a) {
    var c = hitungAhsp_(a, peta, oh);
    return { id: a.id, kode: a.kode, bidang: a.bidang, divisi: a.divisi, uraian: a.uraian, satuan: a.satuan, hsp: c.hsp, upah: c.upah, bahan: c.bahan, alat: c.alat, oh: c.oh, contoh: a.catatan === 'CONTOH' };
  }) };
} };
R['ahsp.detail'] = { roles: 'AE', fn: function (ctx, p) {
  var a = DB.get('Master_AHSP', p.id); if (!a) return fail_('AHSP tidak ditemukan.');
  var c = hitungAhsp_(a, petaHarga_(p.wilayah), p.oh !== undefined && p.oh !== '' ? num_(p.oh) : null, true);
  return { id: a.id, kode: a.kode, versi_id: a.versi_id, bidang: a.bidang, divisi: a.divisi, uraian: a.uraian, satuan: a.satuan, overhead: a.overhead, catatan: a.catatan, hitung: c };
} };
R['ahsp.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['kode', 'uraian', 'satuan', 'bidang']);
  var v = p.versi_id || acuanAktif_().id, kode = trim_(p.kode);
  if (DB.filter('Master_AHSP', function (a) { return a.versi_id === v && a.kode === kode && a.id !== p.id; }).length) return fail_('Kode AHSP ' + kode + ' sudah ada di versi ini.', { fields: { kode: 'Sudah ada.' } });
  var harga = {}; DB.all('Master_Harga').forEach(function (h) { harga[h.kode] = h.jenis; });
  var koef = (p.koefisien || []).filter(function (k) { return trim_(k.kode) && num_(k.koef) > 0; }), salah = koef.filter(function (k) { return !harga[trim_(k.kode).toUpperCase()]; });
  if (!koef.length) return fail_('Isi minimal satu komponen koefisien.');
  if (salah.length) return fail_('Kode harga belum ada di daftar harga dasar: ' + salah.map(function (k) { return k.kode; }).join(', '));
  var oh = trim_(p.overhead) === '' ? '' : num_(p.overhead);
  var rec = { kode: kode, versi_id: v, bidang: p.bidang, divisi: trim_(p.divisi), uraian: trim_(p.uraian), satuan: trim_(p.satuan), overhead: oh,
    koefisien: JSON.stringify(koef.map(function (k) { var kd = trim_(k.kode).toUpperCase(); return [harga[kd], kd, num_(k.koef)]; })), catatan: trim_(p.catatan), diperbarui: nowIso_() };
  if (p.id) { DB.update('Master_AHSP', p.id, rec); return ok_({ id: p.id }, 'AHSP ' + kode + ' disimpan.'); }
  rec.id = uuid_('AHS'); DB.insert('Master_AHSP', [rec]);
  return ok_({ id: rec.id }, 'AHSP ' + kode + ' ditambahkan.');
} };
R['ahsp.hapus'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var a = DB.get('Master_AHSP', p.id); if (!a) return fail_('AHSP tidak ditemukan.');
  DB.hapus('Master_AHSP', p.id); catatLog_(ctx, 'HAPUS_AHSP', a.kode, a.uraian, 'dihapus');
  return ok_(null, 'AHSP ' + a.kode + ' dihapus. RAB yang sudah memakainya tetap menyimpan harganya.');
} };

/* ================================ PROYEK ================================ */
R['proyek.list'] = { roles: 'SEMUA', fn: function (ctx) {
  return proyekTerlihat_(ctx).map(function (p) { return ringkasProyek_(p, ctx.me.peran); });
} };
R['proyek.detail'] = { roles: 'SEMUA', fn: function (ctx, p) {
  bolehProyek_(ctx, p.id);
  var pr = DB.get('Proyek', p.id); if (!pr) return fail_('Proyek tidak ditemukan.');
  return { proyek: ringkasProyek_(pr, ctx.me.peran), versi: daftarVersi_(pr.id, ctx.me.peran) };
} };
R['proyek.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['nama', 'bidang', 'tgl_mulai', 'tgl_selesai']);
  if (BIDANG.indexOf(p.bidang) < 0) return fail_('Bidang tidak valid.');
  if (!tgl_(p.tgl_mulai) || !tgl_(p.tgl_selesai) || tgl_(p.tgl_selesai) <= tgl_(p.tgl_mulai)) return fail_('Tanggal selesai harus setelah tanggal mulai.', { fields: { tgl_selesai: 'Periksa tanggal.' } });
  var rec = { nama: trim_(p.nama), lokasi: trim_(p.lokasi), wilayah: trim_(p.wilayah) || setting_('WILAYAH_DEFAULT', 'Umum'), bidang: p.bidang, klien: trim_(p.klien),
    klien_hp: hp08_(p.klien_hp), klien_email: trim_(p.klien_email), tgl_mulai: trim_(p.tgl_mulai), tgl_selesai: trim_(p.tgl_selesai), nilai_kontrak: num_(p.nilai_kontrak),
    catatan: trim_(p.catatan), diperbarui: nowIso_() };
  if (p.id) {
    var lama = DB.get('Proyek', p.id); if (!lama) return fail_('Proyek tidak ditemukan.');
    if (p.status && ['Perencanaan', 'Berjalan', 'Selesai', 'Ditunda'].indexOf(p.status) > -1) rec.status = p.status;
    DB.update('Proyek', p.id, rec); catatLog_(ctx, 'UBAH_PROYEK', lama.kode, '', rec.nama);
    return ok_({ id: p.id }, 'Proyek disimpan.');
  }
  var semua = DB.all('Proyek'), n = semua.length + 1, kode = trim_(p.kode).toUpperCase();
  if (!kode) { do { kode = 'PRJ-' + ('0' + n).slice(-2); n++; } while (semua.some(function (x) { return x.kode === kode; })); }
  else if (semua.some(function (x) { return x.kode === kode; })) return fail_('Kode proyek sudah dipakai.', { fields: { kode: 'Sudah dipakai.' } });
  rec.id = uuid_('PRJ'); rec.kode = kode; rec.status = 'Perencanaan'; rec.rab_aktif = ''; rec.dibuat = nowIso_();
  DB.insert('Proyek', [rec]); catatLog_(ctx, 'TAMBAH_PROYEK', kode, '', rec.nama);
  return ok_({ id: rec.id, kode: kode }, 'Proyek ' + kode + ' dibuat. Lanjutkan dengan menyusun RAB.');
} };
R['proyek.hapus'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var pr = DB.get('Proyek', p.id); if (!pr) return fail_('Proyek tidak ditemukan.');
  DB.update('Proyek', p.id, { status: 'Arsip', diperbarui: nowIso_() }); catatLog_(ctx, 'ARSIP_PROYEK', pr.kode, pr.status, 'Arsip');
  return ok_(null, 'Proyek ' + pr.kode + ' diarsipkan. Datanya tetap tersimpan di spreadsheet.');
} };

function daftarVersi_(pid, peran) {
  return DB.filter('Versi_RAB', function (v) { return v.proyek_id === pid && (peran !== P_KLIEN || v.status === 'Disetujui'); })
    .sort(function (a, b) { return num_(b.no) - num_(a.no); })
    .map(function (v) { return { id: v.id, no: num_(v.no), status: v.status, total: num_(v.total), dibuat: v.dibuat, dibuat_oleh: v.dibuat_oleh, disetujui: v.disetujui, alasan: v.alasan }; });
}
/** RAB acuan proyek: versi Disetujui yang aktif; bila belum ada, versi terbaru. */
function rabAktif_(pid) {
  var pr = DB.get('Proyek', pid), v = pr && pr.rab_aktif ? DB.get('Versi_RAB', pr.rab_aktif) : null;
  if (v && v.status === 'Disetujui') return v;
  var semua = DB.filter('Versi_RAB', function (x) { return x.proyek_id === pid; }).sort(function (a, b) { return num_(b.no) - num_(a.no); });
  return semua.filter(function (x) { return x.status === 'Disetujui'; })[0] || semua[0] || null;
}
function itemRab_(rabId) {
  return DB.filter('RAB_Item', function (r) { return r.rab_id === rabId; }).sort(function (a, b) { return num_(a.urut) - num_(b.urut); });
}

/* ================================ RAB ================================ */
function totalRab_(bl, smkk, ppn) {
  var sub = num_(bl) + num_(smkk), nPpn = Math.round(sub * num_(ppn) / 100), total = sub + nPpn;
  return { biaya_langsung: num_(bl), smkk: num_(smkk), subtotal: sub, ppn_nominal: nPpn, total: total, total_bulat: Math.floor(total / 1000) * 1000 };
}

/** Simpan RAB: buat versi baru bila versi lama sudah dikunci (Disetujui); selain itu perbarui versi Draft. */
function simpanRabInti_(ctx, p) {
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) throw galat_('NOT_FOUND', 'Proyek tidak ditemukan.');
  var h = p.header || {}, lama = p.rab_id ? DB.get('Versi_RAB', p.rab_id) : null;
  if (p.rab_id && !lama) throw galat_('NOT_FOUND', 'Versi RAB tidak ditemukan.');
  if (lama && lama.proyek_id !== pr.id) throw galat_('VALIDATION', 'Versi RAB bukan milik proyek ini.');
  var ohMin = num_(setting_('OH_MIN', 10)), ohMax = num_(setting_('OH_MAX', 15));
  var oh = num_(h.overhead, num_(setting_('OH_DEFAULT', 10))), ppn = num_(h.ppn, num_(setting_('PPN_DEFAULT', 11))), smkk = Math.max(0, num_(h.smkk));
  if (oh < ohMin || oh > ohMax) throw galat_('VALIDATION', 'Biaya umum & keuntungan harus di rentang ' + ohMin + '–' + ohMax + '%.', { overhead: ohMin + '–' + ohMax + '%' });
  if (ppn < 0 || ppn > 25) throw galat_('VALIDATION', 'Tarif PPN tidak wajar.', { ppn: '0–25%' });
  var items = p.items || [];
  if (!items.length) throw galat_('VALIDATION', 'RAB belum berisi item pekerjaan.');
  var f = {};
  items.forEach(function (it, i) {
    if (!trim_(it.uraian)) f['item_' + i] = 'Uraian kosong';
    else if (!(num_(it.volume) > 0)) f['item_' + i] = 'Volume harus lebih dari 0';
  });
  if (Object.keys(f).length) throw galat_('VALIDATION', Object.keys(f).length + ' item belum lengkap: uraian kosong atau volume 0.', f);
  var peta = petaHarga_(pr.wilayah), ahsp = {};
  DB.all('Master_AHSP').forEach(function (a) { ahsp[a.id] = a; });
  var rows = items.map(function (it, i) {
    var a = it.ahsp_id ? ahsp[it.ahsp_id] : null, hs, c = null;
    if (a) { c = hitungAhsp_(a, peta, oh); hs = c.hsp; } else hs = Math.max(0, bulat_(it.harga_satuan, 2));
    var vol = bulat_(it.volume, 4);
    return { id: it.id || '', kunci: it.kunci || uuid_('K'), kelompok: trim_(it.kelompok) || 'Umum', urut: i + 1, ahsp_id: a ? a.id : '', kode: a ? a.kode : trim_(it.kode),
      uraian: trim_(it.uraian), satuan: trim_(it.satuan) || (a ? a.satuan : 'ls'), volume: vol, harga_satuan: hs,
      upah: c ? c.upah : 0, bahan: c ? c.bahan : 0, alat: c ? c.alat : 0, jumlah: Math.round(vol * hs), sumber: it.sumber || 'Manual' };
  });
  var bl = rows.reduce(function (s, r) { return s + r.jumlah; }, 0);
  rows.forEach(function (r) { r.bobot = bl ? bulat_(r.jumlah / bl * 100, 4) : 0; });
  var t = totalRab_(bl, smkk, ppn);
  var head = { overhead: oh, ppn: ppn, smkk: smkk, biaya_langsung: bl, total: t.total, catatan: trim_(h.catatan),
    versi_acuan: h.versi_acuan || (lama && lama.versi_acuan) || acuanAktif_().id };
  var baru = !lama || lama.status === 'Disetujui' || lama.status === 'Diganti';
  var rabId;
  if (baru) {
    var no = DB.filter('Versi_RAB', function (v) { return v.proyek_id === pr.id; }).reduce(function (m, v) { return Math.max(m, num_(v.no)); }, 0) + 1;
    rabId = uuid_('RAB');
    DB.insert('Versi_RAB', [Object.assign({ id: rabId, proyek_id: pr.id, no: no, status: 'Draft', alasan: trim_(p.alasan) || (no === 1 ? 'RAB awal' : 'Revisi'),
      dibuat_oleh: ctx.me.nama, dibuat: nowIso_(), disetujui_oleh: '', disetujui: '' }, head)]);
    DB.insert('RAB_Item', rows.map(function (r) { r.id = uuid_('ITM'); r.rab_id = rabId; return r; }));
  } else {
    rabId = lama.id;
    DB.update('Versi_RAB', rabId, Object.assign(head, { status: 'Draft', alasan: trim_(p.alasan) || lama.alasan }));
    var ada = {}; itemRab_(rabId).forEach(function (r) { ada[r.id] = r; });
    var tambah = [];
    rows.forEach(function (r) {
      if (r.id && ada[r.id]) { DB.update('RAB_Item', r.id, r); delete ada[r.id]; }
      else { r.id = uuid_('ITM'); r.rab_id = rabId; tambah.push(r); }
    });
    if (tambah.length) DB.insert('RAB_Item', tambah);
    Object.keys(ada).forEach(function (id) { DB.hapus('RAB_Item', id); });
  }
  if (pr.status === 'Perencanaan' && !pr.rab_aktif) DB.update('Proyek', pr.id, { diperbarui: nowIso_() });
  var v = DB.get('Versi_RAB', rabId);
  return { id: rabId, no: num_(v.no), baru: baru, total: t.total };
}

R['rab.detail'] = { roles: 'SEMUA', fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) return fail_('Proyek tidak ditemukan.');
  var klien = ctx.me.peran === P_KLIEN, versi = daftarVersi_(pr.id, ctx.me.peran);
  var rab = p.rab_id ? DB.get('Versi_RAB', p.rab_id) : rabAktif_(pr.id);
  if (rab && (rab.proyek_id !== pr.id || (klien && rab.status !== 'Disetujui'))) rab = null;
  if (klien && !rab) { var ok = versi[0]; rab = ok ? DB.get('Versi_RAB', ok.id) : null; }
  var proyek = { id: pr.id, kode: pr.kode, nama: pr.nama, bidang: pr.bidang, wilayah: pr.wilayah, lokasi: pr.lokasi, klien: pr.klien, tgl_mulai: pr.tgl_mulai, tgl_selesai: pr.tgl_selesai, rab_aktif: pr.rab_aktif };
  if (!rab) return { proyek: proyek, versi: versi, rab: null, items: [] };
  var acuan = DB.get('Versi_Acuan', rab.versi_acuan) || {};
  var items = itemRab_(rab.id).map(function (r) {
    var o = { id: r.id, kunci: r.kunci, kelompok: r.kelompok, urut: num_(r.urut), kode: r.kode, uraian: r.uraian, satuan: r.satuan, volume: num_(r.volume),
      harga_satuan: num_(r.harga_satuan), jumlah: num_(r.jumlah), bobot: num_(r.bobot) };
    if (!klien) { o.ahsp_id = r.ahsp_id; o.upah = num_(r.upah); o.bahan = num_(r.bahan); o.alat = num_(r.alat); o.sumber = r.sumber; }
    return o;
  });
  var t = totalRab_(rab.biaya_langsung, rab.smkk, rab.ppn);
  var head = { id: rab.id, no: num_(rab.no), status: rab.status, ppn: num_(rab.ppn), smkk: num_(rab.smkk), alasan: rab.alasan, catatan: rab.catatan,
    dibuat_oleh: rab.dibuat_oleh, dibuat: rab.dibuat, disetujui_oleh: rab.disetujui_oleh, disetujui: rab.disetujui,
    versi_acuan: rab.versi_acuan, acuan_nama: acuan.nama || '-', acuan_se: acuan.nomor_se || '', aktif: pr.rab_aktif === rab.id };
  if (!klien) head.overhead = num_(rab.overhead);
  return { proyek: proyek, versi: versi, rab: Object.assign(head, t), items: items };
} };

R['rab.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var r = simpanRabInti_(ctx, p);
  catatLog_(ctx, r.baru ? 'RAB_VERSI_BARU' : 'RAB_SIMPAN', p.proyek_id, '', 'Revisi ' + r.no + ' · Rp ' + r.total);
  return ok_(r, r.baru && p.rab_id ? 'RAB yang terkunci tidak diubah. Perubahan disimpan sebagai Revisi ' + r.no + ' (draft).' : 'RAB Revisi ' + r.no + ' disimpan.');
} };

R['rab.revisi'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var v = DB.get('Versi_RAB', p.rab_id); if (!v) return fail_('Versi RAB tidak ditemukan.');
  var items = itemRab_(v.id).map(function (r) { return { kunci: r.kunci, kelompok: r.kelompok, ahsp_id: r.ahsp_id, kode: r.kode, uraian: r.uraian, satuan: r.satuan, volume: r.volume, harga_satuan: r.harga_satuan, sumber: r.sumber }; });
  var hasil = simpanRabInti_(ctx, { proyek_id: v.proyek_id, rab_id: v.status === 'Disetujui' || v.status === 'Diganti' ? v.id : '', alasan: trim_(p.alasan) || 'Revisi dari Revisi ' + v.no,
    header: { overhead: v.overhead, ppn: v.ppn, smkk: v.smkk, versi_acuan: p.versi_acuan || v.versi_acuan, catatan: v.catatan }, items: items });
  catatLog_(ctx, 'RAB_REVISI', v.proyek_id, 'Revisi ' + v.no, 'Revisi ' + hasil.no);
  return ok_(hasil, 'Revisi ' + hasil.no + ' dibuat sebagai draft. Harga dihitung ulang dengan harga dasar terbaru.');
} };

function ubahStatusRab_(ctx, p, dari, ke, pesan) {
  var v = DB.get('Versi_RAB', p.rab_id); if (!v) throw galat_('NOT_FOUND', 'Versi RAB tidak ditemukan.');
  if (dari.indexOf(v.status) < 0) throw galat_('VALIDATION', 'RAB berstatus ' + v.status + ' tidak bisa ' + pesan + '.');
  return v;
}
R['rab.ajukan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var v = ubahStatusRab_(ctx, p, ['Draft', 'Ditolak'], 'Diajukan', 'diajukan'), pr = DB.get('Proyek', v.proyek_id);
  DB.update('Versi_RAB', v.id, { status: 'Diajukan' });
  kirimNotif_('RAB_DIAJUKAN', penggunaPeran_([P_ADMIN]), { proyek: pr.nama, revisi: v.no, oleh: ctx.me.nama, nilai: rupiah_(v.total) }, v.id, '#/rab?p=' + pr.id + '&v=' + v.id);
  catatLog_(ctx, 'RAB_AJUKAN', pr.kode, v.status, 'Diajukan');
  return ok_(null, 'RAB Revisi ' + v.no + ' diajukan ke Admin untuk disetujui.');
} };
R['rab.setujui'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var v = ubahStatusRab_(ctx, p, ['Draft', 'Diajukan'], 'Disetujui', 'disetujui'), pr = DB.get('Proyek', v.proyek_id);
  DB.filter('Versi_RAB', function (x) { return x.proyek_id === pr.id && x.status === 'Disetujui'; }).forEach(function (x) { DB.update('Versi_RAB', x.id, { status: 'Diganti' }); });
  DB.update('Versi_RAB', v.id, { status: 'Disetujui', disetujui_oleh: ctx.me.nama, disetujui: nowIso_(), snapshot: buatSnapshot_(v, pr) });
  var patch = { rab_aktif: v.id, diperbarui: nowIso_() }; if (pr.status === 'Perencanaan') patch.status = 'Berjalan'; if (!num_(pr.nilai_kontrak)) patch.nilai_kontrak = num_(v.total);
  DB.update('Proyek', pr.id, patch);
  var pembuat = DB.find('Pengguna', 'nama', v.dibuat_oleh), tujuan = penggunaProyek_(pr.id, [P_KLIEN]);
  if (pembuat) tujuan.push(pembuat);
  kirimNotif_('RAB_DISETUJUI', tujuan, { proyek: pr.nama, revisi: v.no, nilai: rupiah_(v.total) }, v.id, '#/rab?p=' + pr.id + '&v=' + v.id);
  catatLog_(ctx, 'RAB_SETUJUI', pr.kode, v.status, 'Disetujui & dikunci (Revisi ' + v.no + ')');
  return ok_(null, 'RAB Revisi ' + v.no + ' disetujui dan dikunci. Harga dibekukan; perubahan berikutnya otomatis menjadi revisi baru.');
} };
R['rab.tolak'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var v = ubahStatusRab_(ctx, p, ['Diajukan'], 'Ditolak', 'ditolak'), pr = DB.get('Proyek', v.proyek_id);
  DB.update('Versi_RAB', v.id, { status: 'Ditolak', catatan: trim_(p.catatan) || v.catatan });
  var pembuat = DB.find('Pengguna', 'nama', v.dibuat_oleh);
  if (pembuat) kirimNotif_('RAB_DITOLAK', [pembuat], { proyek: pr.nama, revisi: v.no, catatan: trim_(p.catatan) || '-' }, v.id, '#/rab?p=' + pr.id + '&v=' + v.id);
  catatLog_(ctx, 'RAB_TOLAK', pr.kode, 'Diajukan', 'Ditolak: ' + trim_(p.catatan));
  return ok_(null, 'RAB dikembalikan ke penyusun dengan catatan.');
} };
R['rab.hapus'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var v = DB.get('Versi_RAB', p.rab_id); if (!v) return fail_('Versi RAB tidak ditemukan.');
  if (['Draft', 'Ditolak'].indexOf(v.status) < 0) return fail_('Hanya draft yang bisa dihapus. RAB yang sudah diajukan/disetujui tetap tersimpan sebagai riwayat.');
  itemRab_(v.id).forEach(function (r) { DB.hapus('RAB_Item', r.id); }); DB.hapus('Versi_RAB', v.id);
  catatLog_(ctx, 'RAB_HAPUS', v.proyek_id, 'Revisi ' + v.no, 'dihapus');
  return ok_(null, 'Draft Revisi ' + v.no + ' dihapus.');
} };
R['rab.bandingkan'] = { roles: 'AE', fn: function (ctx, p) {
  var a = DB.get('Versi_RAB', p.a), b = DB.get('Versi_RAB', p.b); if (!a || !b) return fail_('Pilih dua versi RAB.');
  bolehProyek_(ctx, a.proyek_id);
  var ia = {}, ib = {}; itemRab_(a.id).forEach(function (r) { ia[r.kunci] = r; }); itemRab_(b.id).forEach(function (r) { ib[r.kunci] = r; });
  var baris = [];
  Object.keys(ia).concat(Object.keys(ib).filter(function (k) { return !ia[k]; })).forEach(function (k) {
    var x = ia[k], y = ib[k], st = !x ? 'Baru' : !y ? 'Dihapus' : (num_(x.volume) !== num_(y.volume) || num_(x.harga_satuan) !== num_(y.harga_satuan)) ? 'Berubah' : 'Sama';
    var r = y || x;
    baris.push({ kunci: k, status: st, uraian: r.uraian, satuan: r.satuan, vol_a: x ? num_(x.volume) : 0, vol_b: y ? num_(y.volume) : 0,
      hs_a: x ? num_(x.harga_satuan) : 0, hs_b: y ? num_(y.harga_satuan) : 0, jml_a: x ? num_(x.jumlah) : 0, jml_b: y ? num_(y.jumlah) : 0 });
  });
  return { a: { id: a.id, no: num_(a.no), total: num_(a.total) }, b: { id: b.id, no: num_(b.no), total: num_(b.total) }, baris: baris };
} };

/* ================================ JADWAL ================================ */
R['jadwal.data'] = { roles: 'SEMUA', fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id), rab = rabAktif_(p.proyek_id);
  var j = {}; DB.filter('Jadwal', function (x) { return x.proyek_id === p.proyek_id; }).forEach(function (x) { j[x.kunci] = x; });
  return { proyek: { id: pr.id, nama: pr.nama, tgl_mulai: pr.tgl_mulai, tgl_selesai: pr.tgl_selesai }, minggu: jumlahMinggu_(pr), rab_id: rab ? rab.id : '',
    baris: rab ? itemRab_(rab.id).map(function (r) { var x = j[r.kunci] || {}; return { kunci: r.kunci, kelompok: r.kelompok, uraian: r.uraian, bobot: num_(r.bobot), mulai: num_(x.mulai, 0), durasi: num_(x.durasi, 0) }; }) : [] };
} };
R['jadwal.simpan'] = { roles: 'AE', tulis: true, fn: function (ctx, p) {
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) return fail_('Proyek tidak ditemukan.');
  var n = jumlahMinggu_(pr), ada = {}, tambah = [];
  DB.filter('Jadwal', function (x) { return x.proyek_id === pr.id; }).forEach(function (x) { ada[x.kunci] = x; });
  (p.baris || []).forEach(function (b) {
    var mulai = Math.max(0, Math.min(n, Math.round(num_(b.mulai)))), durasi = Math.max(0, Math.min(n, Math.round(num_(b.durasi))));
    if (mulai && mulai + durasi - 1 > n) durasi = n - mulai + 1;
    if (ada[b.kunci]) DB.update('Jadwal', ada[b.kunci].id, { mulai: mulai, durasi: durasi });
    else tambah.push({ id: uuid_('JDW'), proyek_id: pr.id, kunci: b.kunci, mulai: mulai, durasi: durasi });
  });
  if (tambah.length) DB.insert('Jadwal', tambah);
  catatLog_(ctx, 'JADWAL_SIMPAN', pr.kode, '', (p.baris || []).length + ' baris');
  return ok_(null, 'Jadwal pelaksanaan disimpan. Kurva S rencana diperbarui.');
} };

/* ======================= SNAPSHOT HARGA (RAB dikunci) ======================= */
/** Bekukan harga dasar & koefisien yang dipakai RAB saat disetujui, agar analisa & dokumen tender tetap sama. */
function buatSnapshot_(rab, pr) {
  var peta = petaHarga_(pr.wilayah), h = {}, a = {};
  itemRab_(rab.id).forEach(function (r) {
    if (!r.ahsp_id) return; var x = DB.get('Master_AHSP', r.ahsp_id); if (!x) return;
    a[x.id] = [x.kode, x.uraian, x.satuan, x.koefisien];
    koefDari_(x).forEach(function (k) { var q = peta[k[1]]; if (q) h[k[1]] = [q.harga, q.nama, q.satuan, q.jenis]; });
  });
  var s = JSON.stringify({ h: h, a: a, t: nowIso_() });
  if (s.length > 48000) s = JSON.stringify({ h: h, t: nowIso_() });
  return s.length > 48000 ? '' : s;
}
/** Sumber harga untuk analisa: snapshot bila RAB dikunci, harga terkini bila draft. */
function sumberHarga_(rab, pr) {
  var snap = null; try { snap = rab && rab.snapshot ? JSON.parse(rab.snapshot) : null; } catch (e) { snap = null; }
  var peta = petaHarga_(pr.wilayah);
  if (snap && snap.h) { peta = {}; Object.keys(snap.h).forEach(function (k) { var x = snap.h[k]; peta[k] = { harga: num_(x[0]), nama: x[1], satuan: x[2], jenis: x[3] }; }); }
  return { peta: peta, beku: !!snap, ahsp: function (id) {
    if (snap && snap.a && snap.a[id]) { var x = snap.a[id]; return { id: id, kode: x[0], uraian: x[1], satuan: x[2], koefisien: x[3] }; }
    return DB.get('Master_AHSP', id);
  } };
}
R['rab.analisa'] = { roles: 'AE', fn: function (ctx, p) {
  var rab = DB.get('Versi_RAB', p.rab_id); if (!rab) return fail_('Versi RAB tidak ditemukan.');
  bolehProyek_(ctx, rab.proyek_id);
  var it = DB.filter('RAB_Item', function (r) { return r.rab_id === rab.id && r.kunci === p.kunci; })[0];
  if (!it) return fail_('Item tidak ditemukan.');
  if (!it.ahsp_id) return { item: { uraian: it.uraian, satuan: it.satuan, kode: it.kode }, manual: true, hsp: num_(it.harga_satuan) };
  var sh = sumberHarga_(rab, DB.get('Proyek', rab.proyek_id)), a = sh.ahsp(it.ahsp_id);
  if (!a) return { item: { uraian: it.uraian, satuan: it.satuan, kode: it.kode }, manual: true, hsp: num_(it.harga_satuan) };
  return { item: { uraian: it.uraian, satuan: it.satuan, kode: a.kode }, beku: sh.beku, hitung: hitungAhsp_(a, sh.peta, num_(rab.overhead), true), tersimpan: num_(it.harga_satuan) };
} };

/* Format rupiah untuk pesan notifikasi */
function rupiah_(n) { return 'Rp ' + Math.round(num_(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
