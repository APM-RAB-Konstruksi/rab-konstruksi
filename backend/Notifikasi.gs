/**
 * Notifikasi.gs — Notifikasi WA (Fonnte) + Email + In-App, antrean non-blocking, CRM Kontak, Blast WA.
 * (skill: gas-notifikasi-wa-crm)
 *  - Transaksi hanya MENULIS antrean; pemicu tiap menit yang MENGIRIM (respons tetap instan).
 *  - Dua lapis saklar: saklar kanal (NOTIF_WA_AKTIF / NOTIF_EMAIL_AKTIF) + matriks per kejadian.
 *  - Token Fonnte hanya di Script Properties (FONNTE_TOKEN), tampil tersamar di UI.
 *  - Nomor: disimpan 08…, dikirim 62…; blast ber-batch + jeda acak; kontak opt-out dilewati.
 */
var R = R || {};

var NOTIF_EVENTS = {
  RAB_DIAJUKAN:       { label: 'RAB diajukan untuk disetujui', wa: true, email: true, inapp: true, subjek: 'RAB {proyek} menunggu persetujuan',
                        pesan: 'Halo {nama},\nRAB *{proyek}* Revisi {revisi} senilai *{nilai}* diajukan oleh {oleh} dan menunggu persetujuan Anda.\n{link}\n— {usaha}' },
  RAB_DISETUJUI:      { label: 'RAB disetujui & dikunci', wa: true, email: true, inapp: true, subjek: 'RAB {proyek} disetujui',
                        pesan: 'Halo {nama},\nRAB *{proyek}* Revisi {revisi} senilai *{nilai}* telah disetujui dan dikunci.\n{link}\n— {usaha}' },
  RAB_DITOLAK:        { label: 'RAB dikembalikan', wa: true, email: false, inapp: true, subjek: 'RAB {proyek} dikembalikan',
                        pesan: 'Halo {nama},\nRAB *{proyek}* Revisi {revisi} dikembalikan.\nCatatan: {catatan}\n{link}\n— {usaha}' },
  PROGRES_DILAPORKAN: { label: 'Progres lapangan dilaporkan', wa: false, email: false, inapp: true, subjek: 'Progres baru: {proyek}',
                        pesan: '{oleh} melaporkan {pekerjaan} +{volume} pada proyek {proyek}.' },
  PROYEK_TERLAMBAT:   { label: 'Proyek terlambat dari rencana', wa: true, email: true, inapp: true, subjek: 'Peringatan keterlambatan: {proyek}',
                        pesan: 'Halo {nama},\nProyek *{proyek}* tertinggal dari rencana. Progres {progres} vs rencana {rencana} (deviasi {deviasi}).\n{link}\n— {usaha}' },
  AKUN_DIBUAT:        { label: 'Akun pengguna dibuat', wa: true, email: true, inapp: false, subjek: 'Akun {usaha} untuk Anda',
                        pesan: 'Halo {nama},\nAkun aplikasi RAB Anda sudah dibuat dengan nama pengguna *{username}*. PIN diberikan langsung oleh admin.\n{link}\n— {usaha}' }
};

/* ============================== NOMOR & TEMPLATE ============================== */
function hp08_(v) { var s = String(v || '').replace(/[^\d+]/g, ''); if (!s) return ''; if (s.indexOf('+62') === 0) s = '0' + s.slice(3); else if (s.indexOf('62') === 0) s = '0' + s.slice(2); else if (s[0] === '8') s = '0' + s; return s; }
function hp62_(v) { var s = hp08_(v); return s ? '62' + s.slice(1) : ''; }
function hpValid_(v) { return /^08\d{7,12}$/.test(hp08_(v)); }
function emailValid_(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()); }
function isiTemplate_(t, v) { return String(t || '').replace(/\{(\w+)\}/g, function (m, k) { return v[k] !== undefined && v[k] !== null ? String(v[k]) : ''; }); }
function waAktif_() { return setting_('NOTIF_WA_AKTIF', 'TIDAK') === 'YA' && !!prop_('FONNTE_TOKEN'); }
function emailAktif_() { return setting_('NOTIF_EMAIL_AKTIF', 'TIDAK') === 'YA'; }
function matriksNotif_() {
  var m = {}; try { m = JSON.parse(setting_('NOTIF_MATRIKS', '{}')) || {}; } catch (e) { m = {}; }
  var out = {};
  Object.keys(NOTIF_EVENTS).forEach(function (k) { var d = NOTIF_EVENTS[k], x = m[k] || {}; out[k] = { wa: x.wa !== undefined ? !!x.wa : d.wa, email: x.email !== undefined ? !!x.email : d.email, inapp: x.inapp !== undefined ? !!x.inapp : d.inapp }; });
  return out;
}
function penggunaPeran_(peran) { return DB.filter('Pengguna', function (u) { return u.status === 'Aktif' && peran.indexOf(u.peran) > -1; }); }
function penggunaProyek_(pid, peran) { return DB.filter('Pengguna', function (u) { return u.status === 'Aktif' && peran.indexOf(u.peran) > -1 && String(u.proyek_ids || '').split(',').indexOf(pid) > -1; }); }

/**
 * Hook notifikasi — dipanggil dari logika (di dalam kunci tulis). Hanya menulis antrean + notifikasi in-app.
 * penerima: [{ id?, nama, hp, email }]
 */
function kirimNotif_(event, penerima, vars, refId, tautan) {
  try {
    var ev = NOTIF_EVENTS[event], m = matriksNotif_()[event]; if (!ev || !m) return 0;
    var waOn = waAktif_() && m.wa, emOn = emailAktif_() && m.email, link = setting_('APP_URL') ? setting_('APP_URL') + (tautan || '') : '';
    var dasar = { usaha: setting_('NAMA_USAHA', NAMA_APP), link: link }, antre = [], inapp = [], lihat = {};
    (penerima || []).forEach(function (p) {
      if (!p || lihat[p.id || p.hp || p.email]) return; lihat[p.id || p.hp || p.email] = 1;
      var v = Object.assign({}, dasar, { nama: p.nama || 'Bapak/Ibu' }, vars || {});
      if (m.inapp && p.id) inapp.push({ id: uuid_('NTF'), user_id: p.id, judul: isiTemplate_(ev.subjek, v), isi: potong_(isiTemplate_(ev.pesan, v).replace(/\*/g, '').replace(/\n?—.*$/, ''), 400), tautan: tautan || '', dibaca: '', dibuat: nowIso_() });
      if (waOn && hpValid_(p.hp)) antre.push(barisAntrian_('WA', hp62_(p.hp), p.nama, '', isiTemplate_(ev.pesan, v), event, refId, ''));
      if (emOn && emailValid_(p.email)) antre.push(barisAntrian_('EMAIL', String(p.email).trim(), p.nama, isiTemplate_(ev.subjek, v), isiTemplate_(ev.pesan, v), event, refId, ''));
    });
    if (inapp.length) DB.insert('Notif_InApp', inapp);
    if (antre.length) { DB.insert('AntrianNotif', antre); setProp_('ANTRIAN_ADA', '1'); _NQ += antre.length; }
    return antre.length + inapp.length;
  } catch (e) { console.error('kirimNotif_ ' + event + ': ' + e.message); return 0; }
}
function barisAntrian_(kanal, tujuan, nama, subjek, pesan, event, refId, blastId) {
  return { id: uuid_('ANT'), kanal: kanal, tujuan: tujuan, nama: nama || '', subjek: subjek || '', pesan: pesan, event: event || '', ref_id: refId || '', blast_id: blastId || '',
    status: 'Antri', percobaan: 0, respon: '', dibuat: nowIso_(), dikirim: '' };
}

/* ============================== PEMROSES ANTREAN ============================== */
/**
 * Klaim (dalam kunci) → kirim (DI LUAR kunci) → catat hasil (dalam kunci).
 * Blast dibatasi BLAST_BATCH pesan per putaran; pesan biasa maks. 30 per putaran.
 */
function prosesAntrianNotif(opsi) {
  opsi = opsi || {};
  if (!opsi.paksa && prop_('ANTRIAN_ADA') !== '1') return { terkirim: 0, gagal: 0 };
  var klaim = kunci_(function () {
    var semua = DB.filter('AntrianNotif', function (r) { return r.status === 'Antri'; });
    if (!semua.length) { setProp_('ANTRIAN_ADA', '0'); return []; }
    var blastAktif = {}; DB.filter('BlastWA', function (b) { return b.status === 'Berjalan'; }).forEach(function (b) { blastAktif[b.id] = b; });
    var biasa = semua.filter(function (r) { return !r.blast_id; }).slice(0, opsi.maks || 30);
    var batasBlast = Math.max(5, Math.min(50, num_(setting_('BLAST_BATCH', 20))));
    var blast = semua.filter(function (r) { return r.blast_id && blastAktif[r.blast_id]; }).slice(0, opsi.maks ? Math.min(opsi.maks, batasBlast) : batasBlast);
    semua.filter(function (r) { return r.blast_id && !blastAktif[r.blast_id]; }).forEach(function (r) { DB.update('AntrianNotif', r.id, { status: 'Batal' }); });
    var ambil = biasa.concat(blast);
    ambil.forEach(function (r) { DB.update('AntrianNotif', r.id, { status: 'Proses', percobaan: num_(r.percobaan) + 1 }); });
    return ambil.map(function (r) { return Object.assign({}, r); });
  });
  if (!klaim.length) return { terkirim: 0, gagal: 0 };
  var hasil = {};
  var wa = klaim.filter(function (r) { return r.kanal === 'WA'; }), em = klaim.filter(function (r) { return r.kanal === 'EMAIL'; });
  if (wa.length) kirimFonnte_(wa, setting_('BLAST_JEDA', '3-8')).forEach(function (h) { hasil[h.id] = h; });
  em.forEach(function (r) {
    try { MailApp.sendEmail({ to: r.tujuan, subject: r.subjek || NAMA_APP, body: r.pesan.replace(/\*/g, ''), name: setting_('NAMA_USAHA', NAMA_APP) }); hasil[r.id] = { id: r.id, ok: true, respon: 'terkirim' }; }
    catch (e) { hasil[r.id] = { id: r.id, ok: false, respon: potong_(e.message, 200) }; }
  });
  var n = { terkirim: 0, gagal: 0 };
  kunci_(function () {
    var perBlast = {}, perKontak = {};
    klaim.forEach(function (r) {
      var h = hasil[r.id] || { ok: false, respon: 'tidak diproses' }, coba = num_(r.percobaan) + 1;
      var st = h.ok ? 'Terkirim' : coba >= 3 ? 'Gagal' : 'Antri';
      DB.update('AntrianNotif', r.id, { status: st, respon: potong_(h.respon, 300), dikirim: h.ok ? nowIso_() : '' });
      if (h.ok) n.terkirim++; else if (st === 'Gagal') n.gagal++;
      if (r.blast_id && st !== 'Antri') { perBlast[r.blast_id] = perBlast[r.blast_id] || { ok: 0, gagal: 0 }; perBlast[r.blast_id][h.ok ? 'ok' : 'gagal']++; }
      if (h.ok && r.kanal === 'WA') perKontak[hp08_(r.tujuan)] = r;
    });
    Object.keys(perBlast).forEach(function (id) {
      var b = DB.get('BlastWA', id); if (!b) return;
      var t = num_(b.terkirim) + perBlast[id].ok, g = num_(b.gagal) + perBlast[id].gagal;
      DB.update('BlastWA', id, { terkirim: t, gagal: g, status: t + g >= num_(b.total) ? 'Selesai' : b.status, selesai: t + g >= num_(b.total) ? nowIso_() : '' });
    });
    var interaksi = [];
    DB.all('CRM_Kontak').forEach(function (k) {
      var r = perKontak[hp08_(k.hp)]; if (!r) return;
      DB.update('CRM_Kontak', k.id, { jumlah_pesan: num_(k.jumlah_pesan) + 1, terakhir: nowIso_() });
      interaksi.push({ id: uuid_('INT'), kontak_id: k.id, kanal: 'WA', arah: 'Keluar', ringkasan: potong_(r.pesan, 200), ref_id: r.blast_id || r.ref_id, oleh: r.blast_id ? 'Blast' : 'Otomatis', tanggal: nowIso_() });
    });
    if (interaksi.length) DB.insert('CRM_Interaksi', interaksi);
    if (DB.filter('AntrianNotif', function (r) { return r.status === 'Antri'; }).length) setProp_('ANTRIAN_ADA', '1');
  });
  return n;
}

/** Kirim WA via Fonnte: satu request berisi banyak pesan (parameter data); bila ditolak → fetchAll paralel. */
function kirimFonnte_(rows, jeda) {
  var token = prop_('FONNTE_TOKEN');
  if (!token) return rows.map(function (r) { return { id: r.id, ok: false, respon: 'Token Fonnte belum diisi' }; });
  var url = 'https://api.fonnte.com/send';
  try {
    var data = rows.map(function (r) { return { target: r.tujuan, message: r.pesan, delay: r.blast_id ? String(jeda || '3-8') : '1' }; });
    var res = UrlFetchApp.fetch(url, { method: 'post', headers: { Authorization: token }, payload: { data: JSON.stringify(data) }, muteHttpExceptions: true });
    var j = {}; try { j = JSON.parse(res.getContentText()); } catch (e) { }
    if (res.getResponseCode() === 200 && j.status) return rows.map(function (r) { return { id: r.id, ok: true, respon: potong_(res.getContentText(), 200) }; });
  } catch (e) { }
  var reqs = rows.map(function (r) { return { url: url, method: 'post', headers: { Authorization: token }, payload: { target: r.tujuan, message: r.pesan, countryCode: '62' }, muteHttpExceptions: true }; });
  var hasil = UrlFetchApp.fetchAll(reqs);
  return rows.map(function (r, i) {
    var t = hasil[i].getContentText(), j = {}; try { j = JSON.parse(t); } catch (e) { }
    return { id: r.id, ok: hasil[i].getResponseCode() === 200 && !!j.status, respon: potong_(j.reason || j.detail || t, 200) };
  });
}

/* ============================== API NOTIFIKASI ============================== */
R['notif.inapp'] = { roles: 'SEMUA', fn: function (ctx) {
  var semua = DB.filter('Notif_InApp', function (n) { return n.user_id === ctx.me.id; });
  return { belum: semua.filter(function (n) { return !n.dibaca; }).length, daftar: semua.slice(-30).reverse() };
} };
R['notif.baca'] = { roles: 'SEMUA', tulis: true, fn: function (ctx, p) {
  DB.filter('Notif_InApp', function (n) { return n.user_id === ctx.me.id && !n.dibaca && (p.semua || n.id === p.id); })
    .forEach(function (n) { DB.update('Notif_InApp', n.id, { dibaca: nowIso_() }); });
  return ok_(null);
} };
/** Klien memanggil diam-diam bila respons membawa nq>0 → antrean dikirim tanpa menunggu pemicu. */
R['notif.kuras'] = { roles: 'SEMUA', tulisManual: true, fn: function () {
  var c = CacheService.getScriptCache(); if (c.get('kuras')) return ok_({ lewati: true }); c.put('kuras', '1', 20);
  return ok_(prosesAntrianNotif({ maks: 10 }));
} };
R['notif.matriks'] = { roles: 'A', fn: function () {
  var m = matriksNotif_();
  return { wa_aktif: setting_('NOTIF_WA_AKTIF', 'TIDAK') === 'YA', email_aktif: setting_('NOTIF_EMAIL_AKTIF', 'TIDAK') === 'YA', fonnte: { ada: !!prop_('FONNTE_TOKEN'), samar: samarkan_(prop_('FONNTE_TOKEN')) },
    event: Object.keys(NOTIF_EVENTS).map(function (k) { return { id: k, label: NOTIF_EVENTS[k].label, wa: m[k].wa, email: m[k].email, inapp: m[k].inapp, pesan: NOTIF_EVENTS[k].pesan }; }),
    antrean: { antri: DB.filter('AntrianNotif', function (r) { return r.status === 'Antri'; }).length, gagal: DB.filter('AntrianNotif', function (r) { return r.status === 'Gagal'; }).length,
      terakhir: DB.all('AntrianNotif').slice(-15).reverse().map(function (r) { return { kanal: r.kanal, tujuan: r.kanal === 'WA' ? hp08_(r.tujuan).replace(/(\d{4})\d+(\d{3})/, '$1•••$2') : r.tujuan, event: r.event, status: r.status, dibuat: r.dibuat, respon: r.respon }; }) } };
} };
R['notif.simpanMatriks'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var m = {}; (p.event || []).forEach(function (e) { if (NOTIF_EVENTS[e.id]) m[e.id] = { wa: !!e.wa, email: !!e.email, inapp: !!e.inapp }; });
  var v = { NOTIF_MATRIKS: JSON.stringify(m), NOTIF_WA_AKTIF: p.wa_aktif ? 'YA' : 'TIDAK', NOTIF_EMAIL_AKTIF: p.email_aktif ? 'YA' : 'TIDAK' };
  Object.keys(v).forEach(function (k) { if (DB.get('Pengaturan', k)) DB.update('Pengaturan', k, { nilai: v[k] }); else DB.insert('Pengaturan', [{ id: k, nilai: v[k], keterangan: '' }]); });
  _SET = null; catatLog_(ctx, 'NOTIF_MATRIKS', 'Notifikasi', '', 'WA ' + v.NOTIF_WA_AKTIF + ', Email ' + v.NOTIF_EMAIL_AKTIF);
  return ok_(null, 'Pengaturan notifikasi disimpan.');
} };
R['notif.uji'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var kanal = p.kanal === 'EMAIL' ? 'EMAIL' : 'WA', tujuan = kanal === 'WA' ? hp62_(p.tujuan) : trim_(p.tujuan);
  if (kanal === 'WA' && !hpValid_(p.tujuan)) return fail_('Nomor WA tidak valid (contoh 0812xxxxxxx).');
  if (kanal === 'EMAIL' && !emailValid_(tujuan)) return fail_('Alamat email tidak valid.');
  if (kanal === 'WA' && !prop_('FONNTE_TOKEN')) return fail_('Isi token Fonnte dulu.');
  DB.insert('AntrianNotif', [barisAntrian_(kanal, tujuan, ctx.me.nama, 'Uji notifikasi ' + NAMA_APP, 'Ini pesan uji dari ' + setting_('NAMA_USAHA', NAMA_APP) + '. Notifikasi berjalan dengan baik.', 'UJI', '', '')]);
  setProp_('ANTRIAN_ADA', '1'); _NQ++;
  return ok_(null, 'Pesan uji masuk antrean dan akan terkirim dalam beberapa detik.');
} };

/* ================================= CRM KONTAK ================================= */
R['crm.list'] = { roles: 'A', fn: function () {
  return DB.all('CRM_Kontak').map(function (k) { return { id: k.id, nama: k.nama, email: k.email, hp: hp08_(k.hp), segmen: k.segmen, sumber: k.sumber, tag: k.tag, status_wa: k.status_wa,
    opt_out: k.opt_out === 'YA', catatan: k.catatan, jumlah_pesan: num_(k.jumlah_pesan), terakhir: k.terakhir }; });
} };
/** Sinkron kontak dari Pengguna & klien proyek tanpa menimpa tag/catatan/opt-out buatan admin. */
R['crm.sync'] = { roles: 'A', tulis: true, fn: function (ctx) {
  var ada = {}, tambah = [], ubah = 0;
  DB.all('CRM_Kontak').forEach(function (k) { ada[k.sumber + '|' + k.ref_id] = k; });
  var sumber = [];
  DB.all('Pengguna').forEach(function (u) { sumber.push({ sumber: 'Pengguna', ref: u.id, nama: u.nama, hp: u.hp, email: u.email, segmen: { ADMIN: 'Admin', ESTIMATOR: 'Estimator', PENGAWAS: 'Pengawas', KLIEN: 'Klien' }[u.peran] || u.peran }); });
  DB.all('Proyek').forEach(function (p) { if (p.klien && (p.klien_hp || p.klien_email)) sumber.push({ sumber: 'Proyek', ref: p.id, nama: p.klien, hp: p.klien_hp, email: p.klien_email, segmen: 'Klien Proyek' }); });
  sumber.forEach(function (s) {
    var k = ada[s.sumber + '|' + s.ref], rec = { nama: s.nama, hp: hp08_(s.hp), email: trim_(s.email), segmen: s.segmen, diperbarui: nowIso_() };
    if (k) { if (k.nama !== rec.nama || hp08_(k.hp) !== rec.hp || k.email !== rec.email || k.segmen !== rec.segmen) { DB.update('CRM_Kontak', k.id, rec); ubah++; } }
    else tambah.push(Object.assign(rec, { id: uuid_('KTK'), sumber: s.sumber, ref_id: s.ref, tag: '', status_wa: '', cek_wa: '', opt_out: '', catatan: '', jumlah_pesan: 0, terakhir: '', dibuat: nowIso_() }));
  });
  if (tambah.length) DB.insert('CRM_Kontak', tambah);
  return ok_({ baru: tambah.length, diperbarui: ubah }, tambah.length + ' kontak baru, ' + ubah + ' diperbarui.');
} };
R['crm.simpan'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var rec = { tag: trim_(p.tag), opt_out: p.opt_out ? 'YA' : '', catatan: potong_(trim_(p.catatan), 1000), diperbarui: nowIso_() };
  if (p.id) { if (!DB.get('CRM_Kontak', p.id)) return fail_('Kontak tidak ditemukan.'); if (p.nama) rec.nama = trim_(p.nama); if (p.hp !== undefined) rec.hp = hp08_(p.hp); if (p.email !== undefined) rec.email = trim_(p.email);
    DB.update('CRM_Kontak', p.id, rec); return ok_(null, 'Kontak disimpan.'); }
  wajib_(p, ['nama']);
  if (!hpValid_(p.hp) && !emailValid_(p.email)) return fail_('Isi nomor WA atau email yang valid.');
  DB.insert('CRM_Kontak', [Object.assign(rec, { id: uuid_('KTK'), nama: trim_(p.nama), hp: hp08_(p.hp), email: trim_(p.email), segmen: trim_(p.segmen) || 'Manual', sumber: 'Manual', ref_id: '',
    status_wa: '', cek_wa: '', jumlah_pesan: 0, terakhir: '', dibuat: nowIso_() })]);
  return ok_(null, 'Kontak ditambahkan.');
} };
R['crm.interaksi'] = { roles: 'A', fn: function (ctx, p) { return DB.filter('CRM_Interaksi', function (i) { return i.kontak_id === p.kontak_id; }).slice(-50).reverse(); } };
R['crm.catat'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['kontak_id', 'ringkasan']);
  DB.insert('CRM_Interaksi', [{ id: uuid_('INT'), kontak_id: p.kontak_id, kanal: trim_(p.kanal) || 'Telepon', arah: p.arah === 'Masuk' ? 'Masuk' : 'Keluar', ringkasan: potong_(trim_(p.ringkasan), 500), ref_id: '', oleh: ctx.me.nama, tanggal: nowIso_() }]);
  return ok_(null, 'Interaksi dicatat.');
} };
/** Cek nomor terdaftar WhatsApp via Fonnte /validate (maks. 50 nomor per panggilan). */
R['crm.cekWa'] = { roles: 'A', tulisManual: true, fn: function (ctx, p) {
  var token = prop_('FONNTE_TOKEN'); if (!token) return fail_('Isi token Fonnte dulu.');
  var kontak = DB.filter('CRM_Kontak', function (k) { return hpValid_(k.hp) && (!p.ids || p.ids.indexOf(k.id) > -1); }).slice(0, 50);
  if (!kontak.length) return fail_('Tidak ada nomor valid untuk dicek.');
  var res = UrlFetchApp.fetch('https://api.fonnte.com/validate', { method: 'post', headers: { Authorization: token }, payload: { target: kontak.map(function (k) { return hp62_(k.hp); }).join(','), countryCode: '62' }, muteHttpExceptions: true });
  var j = {}; try { j = JSON.parse(res.getContentText()); } catch (e) { }
  if (!j.status) return fail_('Fonnte menolak permintaan: ' + potong_(j.reason || res.getContentText(), 120));
  var reg = (j.registered || []).map(String), un = (j.not_registered || []).map(String);
  return kunci_(function () {
    kontak.forEach(function (k) { var n = hp62_(k.hp); DB.update('CRM_Kontak', k.id, { status_wa: reg.indexOf(n) > -1 ? 'Terdaftar' : un.indexOf(n) > -1 ? 'Tidak Terdaftar' : k.status_wa, cek_wa: nowIso_() }); });
    return ok_({ terdaftar: reg.length, tidak: un.length }, reg.length + ' nomor terdaftar WA, ' + un.length + ' tidak terdaftar.');
  });
} };

/* ================================= BLAST WA ================================= */
R['blast.list'] = { roles: 'A', fn: function () { return DB.all('BlastWA').slice(-20).reverse(); } };
R['blast.buat'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['judul', 'pesan']);
  if (!prop_('FONNTE_TOKEN')) return fail_('Isi token Fonnte dulu di Pengaturan → Notifikasi.');
  var seg = p.segmen || '', tag = trim_(p.tag).toLowerCase();
  var sasaran = DB.filter('CRM_Kontak', function (k) {
    return k.opt_out !== 'YA' && hpValid_(k.hp) && k.status_wa !== 'Tidak Terdaftar' && (!seg || k.segmen === seg) &&
      (!tag || String(k.tag || '').toLowerCase().split(',').map(trim_).indexOf(tag) > -1);
  });
  if (!sasaran.length) return fail_('Tidak ada kontak yang cocok (opt-out & nomor tidak valid otomatis dikeluarkan).');
  var id = uuid_('BLW'), batch = [10, 20, 50].indexOf(num_(p.batch)) > -1 ? num_(p.batch) : 20, usaha = setting_('NAMA_USAHA', NAMA_APP);
  DB.insert('BlastWA', [{ id: id, judul: trim_(p.judul), pesan: potong_(p.pesan, 3000), sasaran: (seg || 'Semua') + (tag ? ' · #' + tag : ''), total: sasaran.length, terkirim: 0, gagal: 0,
    batch: batch, jeda: setting_('BLAST_JEDA', '3-8'), status: 'Berjalan', oleh: ctx.me.nama, dibuat: nowIso_(), selesai: '' }]);
  if (DB.get('Pengaturan', 'BLAST_BATCH')) DB.update('Pengaturan', 'BLAST_BATCH', { nilai: String(batch) });
  DB.insert('AntrianNotif', sasaran.map(function (k) { return barisAntrian_('WA', hp62_(k.hp), k.nama, '', isiTemplate_(p.pesan, { nama: k.nama, usaha: usaha }), 'BLAST', '', id); }));
  setProp_('ANTRIAN_ADA', '1');
  catatLog_(ctx, 'BLAST_WA', trim_(p.judul), '', sasaran.length + ' kontak');
  return ok_({ id: id, total: sasaran.length }, 'Blast dijadwalkan ke ' + sasaran.length + ' kontak, ' + batch + ' pesan per menit dengan jeda acak.');
} };
R['blast.hentikan'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var b = DB.get('BlastWA', p.id); if (!b) return fail_('Blast tidak ditemukan.');
  DB.update('BlastWA', b.id, { status: 'Dihentikan', selesai: nowIso_() });
  DB.filter('AntrianNotif', function (r) { return r.blast_id === b.id && r.status === 'Antri'; }).forEach(function (r) { DB.update('AntrianNotif', r.id, { status: 'Batal' }); });
  return ok_(null, 'Blast dihentikan. Pesan yang belum terkirim dibatalkan.');
} };
