/**
 * ============================================================================
 *  RAB KONSTRUKSI — Backend REST API (Google Apps Script)
 *  Pola: gas-pro-api (REST JSON murni) + gas-scale-turbo2 (mesin performa)
 *        + gas-rahasia-script-properties (rahasia hanya di Script Properties)
 *
 *  Kontrak: POST text/plain { action, token, payload }
 *        →  { ok, data, pesan, error:{code,message,fields}, ms, v, cached?, tokenBaru?, nq?, sesudah? }
 *
 *  File ini berisi: pintu masuk (doPost/doGet), cache 2 lapis, mesin DB di memori,
 *  kunci tulis, router + RBAC, dan pemicu berkala. Logika bisnis ada di Logika_*.gs.
 * ============================================================================
 */
var APP_VERSION = '1.0.1';
var NAMA_APP = 'RAB Konstruksi';
var R = R || {};                         // registry aksi: R[aksi] = { roles, tulis, tulisManual, publik, fn(ctx, p) }

/* Peran */
var P_ADMIN = 'ADMIN', P_EST = 'ESTIMATOR', P_PENGAWAS = 'PENGAWAS', P_KLIEN = 'KLIEN';
var ROL_A = [P_ADMIN], ROL_AE = [P_ADMIN, P_EST], ROL_AEP = [P_ADMIN, P_EST, P_PENGAWAS],
    ROL_SEMUA = [P_ADMIN, P_EST, P_PENGAWAS, P_KLIEN];
/* Rute memakai kode peran berupa teks ('A','AE','AEP','SEMUA') agar urutan muat berkas .gs tidak berpengaruh */
var PERAN_SET = { A: ROL_A, AE: ROL_AE, AEP: ROL_AEP, SEMUA: ROL_SEMUA };

/* Aksi baca berat yang hasilnya di-cache per pengguna (L2, 5 menit, kunci memuat versi 'data') */
var CACHE_AKSI = {
  'auth.boot': 1, 'dash.data': 1, 'proyek.list': 1, 'proyek.detail': 1, 'harga.list': 1, 'alat.list': 1,
  'acuan.list': 1, 'ahsp.list': 1, 'ahsp.detail': 1, 'rab.detail': 1, 'jadwal.data': 1, 'progres.form': 1,
  'progres.riwayat': 1, 'tender.data': 1, 'm3d.data': 1, 'lap.data': 1, 'user.list': 1, 'desain.list': 1,
  'crm.list': 1, 'set.get': 1, 'rab.analisa': 1
};
/* Tabel log/antrean: tulis ke sini tidak mematikan cache respons (versi 'data' tidak naik) */
var TANPA_BUMP_DATA = { 'Log_Aktivitas': 1, 'AI_Log': 1, 'AntrianNotif': 1, 'CRM_Interaksi': 1 };

/* ============================================================================
 *  PINTU MASUK
 * ========================================================================== */
function doPost(e) {
  var t0 = Date.now(), req;
  try { req = JSON.parse(e.postData.contents); }
  catch (x) { return json_({ ok: false, error: { code: 'VALIDATION', message: 'Format permintaan tidak valid.' } }); }
  var res;
  if (req.action === 'batch') {                                      // maks. 10 aksi BACA dalam 1 eksekusi
    var calls = (req.payload && req.payload.calls) || [];
    res = { ok: true, data: calls.slice(0, 10).map(function (c) {
      var a = R[c.action];
      if (!a || a.tulis || a.tulisManual) return { ok: false, error: { code: 'VALIDATION', message: 'Batch hanya untuk aksi baca.' } };
      return jalankan_({ action: c.action, token: req.token, payload: c.payload || {} });
    }) };
  } else {
    var sesudah = req.payload && req.payload._sesudah;
    if (sesudah) delete req.payload._sesudah;
    res = jalankan_(req);
    if (res.ok && sesudah) res.sesudah = bacaSesudah_(sesudah, res, req.token);
  }
  res.ms = Date.now() - t0; res.v = APP_VERSION;
  if (_NQ > 0) res.nq = _NQ;
  if (res.ms > 5000) console.warn('LAMBAT ' + req.action + ' ' + res.ms + ' ms');
  return json_(res);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.w) return json_({ ok: true, data: hangatkan_(String(p.w)) });     // ping ringan saat app dibuka
  return json_({ ok: true, data: { app: NAMA_APP, versi: APP_VERSION, siap: !!prop_('SPREADSHEET_ID') } });
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Tulis + baca dalam satu eksekusi (_sesudah): klien menyebut data yang dibutuhkan setelah tulis. */
function bacaSesudah_(daftar, res, tokenAwal) {
  var token = res.tokenBaru || (res.data && res.data.token) || tokenAwal;
  var boot = null;
  return (daftar || []).slice(0, 6).map(function (c) {
    var a = R[c[0]], p = c[1] || {};
    if (!a || a.tulis || a.tulisManual) return { ok: false, error: { code: 'VALIDATION', message: '_sesudah hanya untuk aksi baca.' } };
    if (p.proyek_id === '@pertama') {                       // login: halaman awal butuh proyek pertama dari boot di daftar yang sama
      if (!boot || !boot.proyek || !boot.proyek.length) return { ok: false, error: { code: 'VALIDATION', message: 'Belum ada proyek.' } };
      p = Object.assign({}, p, { proyek_id: boot.proyek[0].id });
    }
    var r = jalankan_({ action: c[0], token: token, payload: p });
    if (c[0] === 'auth.boot' && r.ok) boot = r.data;
    return r;
  });
}

/* ============================================================================
 *  ROUTER + RBAC + CACHE RESPONS (L2)
 * ========================================================================== */
function jalankan_(req) {
  var a = R[req.action];
  if (!a) return { ok: false, error: { code: 'NOT_FOUND', message: 'Aksi tidak dikenal: ' + req.action } };
  var p = req.payload || {}, ctx = { token: req.token, sesi: {}, aksi: req.action }, kunciL2 = null;
  try {
    if (!a.publik) {
      var me = sesiDari_(req.token, ctx.sesi);
      if (!me) return { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Sesi berakhir. Silakan masuk lagi.' } };
      var boleh = typeof a.roles === 'string' ? PERAN_SET[a.roles] : a.roles;
      if (boleh && boleh.indexOf(me.peran) < 0) return { ok: false, error: { code: 'FORBIDDEN', message: 'Anda tidak memiliki akses ke fitur ini.' } };
      ctx.me = me;
    }
    if (!a.tulis && !a.tulisManual && CACHE_AKSI[req.action] && !p._fresh) {
      kunciL2 = 'r_' + versi_('data') + '_' + (ctx.me ? ctx.me.id + '_' + ctx.me.peran : 'publik') + '_' + req.action + '_' + hashPendek_(JSON.stringify(p));
      var hit = CacheX.get(kunciL2);
      if (hit) { hit.cached = true; if (ctx.sesi.tokenBaru) hit.tokenBaru = ctx.sesi.tokenBaru; return hit; }
    }
    delete p._fresh;
    var hasil = a.tulis ? kunci_(function () { return a.fn(ctx, p); }) : a.fn(ctx, p);
    var res = amplop_(hasil);
    if (kunciL2 && res.ok) CacheX.put(kunciL2, res, 300);
    if (ctx.sesi.tokenBaru) res.tokenBaru = ctx.sesi.tokenBaru;
    if (Object.keys(_PEND).length || Object.keys(_PROP_UBAH).length) kunciDanFlush_();   // baca yang mencatat log
    return res;
  } catch (e) {
    if (!e.code) console.error(req.action + ': ' + (e.stack || e.message));
    _PEND = {};
    try { flushProp_(); } catch (x) { }                     // kuota/statistik AI di luar kunci tetap tercatat
    return { ok: false, error: { code: e.code || 'SERVER', message: e.message || 'Terjadi kesalahan di server.', fields: e.fields || null } };
  }
}

/** Ubah hasil logika (ok_/fail_ atau data mentah) menjadi amplop respons. */
function amplop_(h) {
  if (h && h.__amp) {
    if (h.success) return { ok: true, data: h.data, pesan: h.message || '' };
    return { ok: false, error: { code: h.code || 'VALIDATION', message: h.message, fields: h.fields || null } };
  }
  return { ok: true, data: h === undefined ? null : h };
}
function ok_(data, pesan) { return { __amp: 1, success: true, data: data === undefined ? null : data, message: pesan || '' }; }
function fail_(pesan, extra) { var o = { __amp: 1, success: false, data: null, message: pesan || 'Gagal.' }; if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return o; }
function galat_(code, message, fields) { var e = new Error(message); e.code = code; if (fields) e.fields = fields; return e; }
function hashPendek_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s)).slice(0, 16); }

/** Pengguna dari token HMAC (tanpa membaca Sheets bila L1 hangat). */
function sesiDari_(token, sesi) {
  var t = verifyToken_(token);
  if (!t) return null;
  var me;
  if (t.d) me = { id: 'darurat', username: 'darurat', nama: 'Akses Darurat', peran: P_ADMIN, proyek_ids: [], darurat: true };
  else {
    var u = DB.get('Pengguna', t.u);
    if (!u || u.status !== 'Aktif') return null;
    me = { id: u.id, username: u.username, nama: u.nama, peran: u.peran, hp: u.hp, email: u.email,
           proyek_ids: String(u.proyek_ids || '').split(',').map(trim_).filter(String) };
  }
  if (Date.now() - t.i > SESI_JAM * 3600e3 / 2) sesi.tokenBaru = buatSesi_(me);   // sliding session
  return me;
}

/* ============================================================================
 *  SCRIPT PROPERTIES — baca sekali, tulis sekali per eksekusi
 * ========================================================================== */
var PROPS = PropertiesService.getScriptProperties();
var _PROP = null, _PROP_UBAH = {};
function prop_(k, def) { if (!_PROP) _PROP = PROPS.getProperties(); var v = _PROP[k]; return v === undefined || v === null || v === '' ? (def === undefined ? '' : def) : v; }
function setProp_(k, v) { if (!_PROP) _PROP = PROPS.getProperties(); _PROP[k] = String(v); _PROP_UBAH[k] = String(v); }
function setProps_(o) { Object.keys(o).forEach(function (k) { setProp_(k, o[k]); }); }
function delProp_(k) { if (!_PROP) _PROP = PROPS.getProperties(); delete _PROP[k]; delete _PROP_UBAH[k]; PROPS.deleteProperty(k); }
function flushProp_() { if (Object.keys(_PROP_UBAH).length) { PROPS.setProperties(_PROP_UBAH); _PROP_UBAH = {}; } }

/* ============================================================================
 *  CACHE: CacheX (nilai besar dipecah) + versi berlingkup
 * ========================================================================== */
var CacheX = {
  SZ: 90000,
  c: function () { return CacheService.getScriptCache(); },
  get: function (key) {
    try {
      var c = this.c(), head = c.get(key); if (head == null) return null;
      if (head.indexOf('__chunks:') !== 0) return JSON.parse(head);
      var n = +head.slice(9), keys = []; for (var i = 0; i < n; i++) keys.push(key + '#' + i);
      var parts = c.getAll(keys), s = '';
      for (var j = 0; j < n; j++) { if (parts[keys[j]] == null) return null; s += parts[keys[j]]; }
      return JSON.parse(s);
    } catch (e) { return null; }
  },
  put: function (key, val, ttl) {
    try {
      var s = JSON.stringify(val), c = this.c();
      if (s.length <= this.SZ) { c.put(key, s, ttl); return true; }
      var n = Math.ceil(s.length / this.SZ); if (n > 30) return false;
      var m = {}; for (var i = 0; i < n; i++) m[key + '#' + i] = s.substr(i * this.SZ, this.SZ);
      c.putAll(m, ttl); c.put(key, '__chunks:' + n, ttl); return true;
    } catch (e) { return false; }
  }
};

var _VERS = null;
function versi_(lingkup) {
  if (!_VERS) { var raw = CacheService.getScriptCache().get('vers'); _VERS = raw ? JSON.parse(raw) : {}; }
  if (!_VERS[lingkup]) { _VERS[lingkup] = Utilities.getUuid().slice(0, 8); CacheService.getScriptCache().put('vers', JSON.stringify(_VERS), 21600); }
  return _VERS[lingkup];
}
function naikkanVersi_(lingkup) {
  var c = CacheService.getScriptCache(), raw = c.get('vers'); _VERS = raw ? JSON.parse(raw) : {};
  lingkup.forEach(function (s) { _VERS[s] = Utilities.getUuid().slice(0, 8); });
  c.put('vers', JSON.stringify(_VERS), 21600);
}
/** Jalankan manual dari editor setelah mengedit data langsung di Google Sheets. */
function bersihkanCache() { CacheService.getScriptCache().remove('vers'); _VERS = null; Logger.log('✅ Cache dibersihkan. Data dibaca ulang dari Sheets.'); }

/* Cache berversi untuk modul lain (memo_/bump_ — kontrak setup-ai-api) */
function memo_(nama, scopes, ttl, fn) {
  var k = 'm_' + nama + '_' + scopes.map(function (s) { return versi_('s_' + s); }).join('.');
  var hit = CacheX.get(k); if (hit !== null) return hit;
  var v = fn(); CacheX.put(k, v, Math.min(ttl || 600, 21600)); return v;
}
function bump_(scope) { naikkanVersi_(['s_' + scope, 'data']); }

/* ============================================================================
 *  MESIN DB: tabel penuh di memori + unit-of-work + cache tabel write-through (L1)
 * ========================================================================== */
var _SS = null, _DB = {}, _PEND = {}, _NQ = 0, _SEQ = {};
function ss_() {
  if (!_SS) {
    var id = prop_('SPREADSHEET_ID');
    if (!id) throw galat_('SETUP', 'Aplikasi belum di-setup. Jalankan fungsi setupAppEnvironment() di editor Apps Script.');
    _SS = SpreadsheetApp.openById(id);
  }
  return _SS;
}
function sheet_(t) { var sh = ss_().getSheetByName(t); if (!sh) throw galat_('SETUP', 'Tab "' + t + '" tidak ada. Jalankan setupAppEnvironment() sekali lagi.'); return sh; }
function keString_(v) {
  if (v instanceof Date) {
    var tz = Session.getScriptTimeZone(), jam = Utilities.formatDate(v, tz, 'HH:mm');
    return v.getFullYear() < 1901 ? jam : Utilities.formatDate(v, tz, jam === '00:00' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss");
  }
  return v;
}
function muatTabel_(t) {
  if (_DB[t]) return _DB[t];
  var key = 't_' + t + '_' + versi_('tab_' + t), hit = CacheX.get(key);
  if (hit) { _DB[t] = { head: hit.head, rows: hit.rows, n0: hit.rows.length, idx: null }; return _DB[t]; }
  var sh = sheet_(t), last = sh.getLastRow(), lastCol = Math.max(1, sh.getLastColumn());
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  var vals = last > 1 ? sh.getRange(2, 1, last - 1, head.length).getValues() : [];
  var rows = vals.map(function (r) {
    var o = {}, kosong = true;
    head.forEach(function (h, j) { if (h) { o[h] = keString_(r[j]); if (o[h] !== '') kosong = false; } });
    if (kosong) o.__kosong = true;
    return o;
  });
  _DB[t] = { head: head, rows: rows, n0: rows.length, idx: null };
  CacheX.put(key, { head: head, rows: rows }, 3600);
  return _DB[t];
}
function indeks_(t) {
  var d = muatTabel_(t);
  if (!d.idx || d.idxN !== d.rows.length) { d.idx = {}; d.rows.forEach(function (r, i) { if (r.id && !r.__kosong) d.idx[r.id] = i; }); d.idxN = d.rows.length; }
  return d.idx;
}
function sel_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'YA' : '';
  if (typeof v === 'object') v = JSON.stringify(v);
  if (typeof v === 'string') {
    if (/^[=+\-@]/.test(v) && !/^-?\d/.test(v)) v = "'" + v;      // anti formula injection
    if (v.length > 49000) v = v.slice(0, 49000);                    // batas sel Sheets 50.000 karakter
  }
  return v;
}
function tandaiUbah_(t, i) {
  var d = _DB[t], p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {} };
  if (i < d.n0) p.ubah[i] = 1;
}
var DB = {
  all: function (t) { return muatTabel_(t).rows.filter(function (r) { return !r.__kosong; }); },
  get: function (t, id) { if (!id) return null; var i = indeks_(t)[id]; return i === undefined ? null : muatTabel_(t).rows[i]; },
  find: function (t, kol, nilai) { var s = String(nilai); return DB.all(t).filter(function (r) { return String(r[kol]) === s; })[0] || null; },
  filter: function (t, fn) { return DB.all(t).filter(fn); },
  count: function (t) { return DB.all(t).length; },
  insert: function (t, rows) {
    var d = muatTabel_(t), p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {} };
    rows.forEach(function (r) { d.rows.push(r); p.tambah.push(r); });
    return rows;
  },
  update: function (t, id, patch) {
    var d = muatTabel_(t), i = indeks_(t)[id];
    if (i === undefined) throw galat_('NOT_FOUND', 'Data ' + id + ' tidak ditemukan di ' + t + '.');
    Object.keys(patch).forEach(function (k) { if (k !== 'id') d.rows[i][k] = patch[k]; });
    tandaiUbah_(t, i);
    return d.rows[i];
  },
  /** Hapus = kosongkan baris (posisi baris tetap, dirapikan oleh rapikanTabel()). */
  hapus: function (t, id) {
    var d = muatTabel_(t), i = indeks_(t)[id]; if (i === undefined) return false;
    var r = d.rows[i]; Object.keys(r).forEach(function (k) { r[k] = ''; }); r.__kosong = true; d.idx = null;
    tandaiUbah_(t, i); return true;
  },
  /* Kontrak tambahan untuk modul AI (setup-ai-api) */
  appendBatch: function (t, rows) { return DB.insert(t, rows); },
  updateBatch: function (t, kunci, rows) {
    var d = muatTabel_(t);
    rows.forEach(function (o) {
      var i = -1, s = String(o[kunci]);
      if (kunci === 'id') { var x = indeks_(t)[s]; i = x === undefined ? -1 : x; }
      else for (var j = 0; j < d.rows.length; j++) if (!d.rows[j].__kosong && String(d.rows[j][kunci]) === s) { i = j; break; }
      if (i < 0) return;
      Object.keys(o).forEach(function (k) { if (k !== kunci) d.rows[i][k] = o[k]; });
      tandaiUbah_(t, i);
    });
  },
  deleteWhere: function (t, fn) {
    var d = muatTabel_(t), n = 0;
    d.rows.forEach(function (r, i) {
      if (r.__kosong || !fn(r)) return;
      Object.keys(r).forEach(function (k) { r[k] = ''; }); r.__kosong = true; tandaiUbah_(t, i); n++;
    });
    d.idx = null; return n;
  }
};

function flush_() {
  var ubahTab = [];
  Object.keys(_PEND).forEach(function (t) {
    var p = _PEND[t], d = _DB[t], sh = sheet_(t), head = d.head;
    var baris = function (r) { return head.map(function (c) { return c && !r.__kosong ? sel_(r[c]) : ''; }); };
    var idx = Object.keys(p.ubah).map(Number).sort(function (a, b) { return a - b; }), i = 0;
    while (i < idx.length) {                                         // baris bersebelahan → 1 setValues per blok
      var a = idx[i], b = a;
      while (i + 1 < idx.length && idx[i + 1] - b <= 1) { i++; b = idx[i]; }
      sh.getRange(a + 2, 1, b - a + 1, head.length).setValues(d.rows.slice(a, b + 1).map(baris));
      i++;
    }
    if (p.tambah.length) {                                           // semua baris baru: 1 setValues
      var mulai = d.n0 + 2, perlu = mulai + p.tambah.length - 1, maks = sh.getMaxRows();
      if (perlu > maks) sh.insertRowsAfter(maks, perlu - maks + 500);
      sh.getRange(mulai, 1, p.tambah.length, head.length).setValues(p.tambah.map(baris));
      d.n0 = d.rows.length;
    }
    ubahTab.push(t);
  });
  if (ubahTab.length) {
    var lingkup = ubahTab.map(function (t) { return 'tab_' + t; });
    if (ubahTab.some(function (t) { return !TANPA_BUMP_DATA[t]; })) lingkup.push('data');
    naikkanVersi_(lingkup);
    ubahTab.forEach(function (t) { var d = _DB[t]; CacheX.put('t_' + t + '_' + versi_('tab_' + t), { head: d.head, rows: d.rows }, 3600); });
  }
  _PEND = {};
  Object.keys(_SEQ).forEach(function (k) { setProp_(k, _SEQ[k]); }); _SEQ = {};
  flushProp_();
}

/* ============================================================================
 *  KUNCI TULIS (pendek, aman bersarang)
 * ========================================================================== */
var _DALAM_KUNCI = 0;
function kunci_(fn) {
  if (_DALAM_KUNCI) return fn();
  var l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw galat_('SERVER_BUSY', 'Server sedang sibuk. Mencoba ulang otomatis…');
  _DALAM_KUNCI = 1;
  try { _DB = {}; _VERS = null; var r = fn(); flush_(); return r; }      // baca versi TERBARU di dalam kunci
  catch (e) { _PEND = {}; _DB = {}; _SEQ = {}; _PROP_UBAH = {}; throw e; }  // gagal = tidak ada yang tertulis
  finally { _DALAM_KUNCI = 0; l.releaseLock(); }
}
var withLock_ = kunci_;                                                  // alias untuk modul AI
function kunciDanFlush_() {
  if (_DALAM_KUNCI) return;
  var l = LockService.getScriptLock(); if (!l.tryLock(15000)) return;
  try { flush_(); } finally { l.releaseLock(); }
}

/** ID nomor urut per tabel (mis. AI-001) — dipakai modul AI & kode manusia. */
function reserveIds_(tabel, n, prefix) {
  var k = 'SEQ_' + tabel, a = Number(_SEQ[k] !== undefined ? _SEQ[k] : prop_(k, '0')) || 0, out = [];
  prefix = prefix || (tabel === 'Pengaturan_AI' ? 'AI-' : tabel.slice(0, 3).toUpperCase() + '-');
  for (var i = 1; i <= n; i++) out.push(prefix + ('00' + (a + i)).slice(-3));
  _SEQ[k] = String(a + n);
  return out;
}

/* ============================================================================
 *  HANGATKAN & PEMICU BERKALA
 * ========================================================================== */
function hangatkan_(lingkup) {
  var c = CacheService.getScriptCache(), flag = 'warm_' + lingkup;
  if (c.get(flag)) return 'lewati';
  c.put(flag, '1', lingkup === 'tick' ? 50 : 60);
  try { ['Pengguna', 'Pengaturan', 'Proyek', 'Versi_RAB', 'RAB_Item', 'Jadwal', 'Progres'].forEach(function (t) { muatTabel_(t); }); }
  catch (e) { return 'belum-setup'; }
  return 'ok';
}

/** Dipasang setup sebagai pemicu tiap 1 menit: antrean notifikasi + blast + hangatkan cache. */
function pemicuMenit() {
  try { prosesAntrianNotif({}); } catch (e) { console.error('antrean: ' + e.message); }
  if (prop_('KEEP_WARM', 'on') !== 'off') hangatkan_('tick');
  if (new Date().getMinutes() % 10 === 0) { try { aiFlushPemakaian_(); } catch (e) { } }
  flushProp_();
}

/** Dipasang setup sebagai pemicu harian: cek proyek terlambat → notifikasi. */
function pemicuHarian() {
  try { cekProyekTerlambat_(); } catch (e) { console.error('harian: ' + e.message); }
  flushProp_();
}
