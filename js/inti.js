/* =============================================================================
 * inti.js — Inti aplikasi: utilitas, UI (toast/modal/laci), klien API, lapisan data
 * SWR + batch + prefetch (gas-scale-turbo2), sesi, router instan, kerangka shell.
 * ========================================================================== */
'use strict';
var CFG = window.CONFIG || {};

/* ------------------------------- Utilitas ------------------------------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
/** Angka dari input: "2.5" (input number / format JS) = 2,5; "1.250.000" atau "2,5" = format Indonesia. */
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = String(v == null ? '' : v).trim().replace(/\s|Rp/gi, ''), n;
  if (/^-?\d*\.?\d+(e-?\d+)?$/i.test(s)) n = Number(s);                 // satu titik → desimal (nilai <input type=number>)
  else n = Number(s.replace(/\./g, '').replace(',', '.'));
  return isFinite(n) ? n : 0;
}
function angka(n, d) { return Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d || 0, maximumFractionDigits: d === undefined ? 2 : d }); }
function rupiah(n) { return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID'); }
function ringkas(n) {
  n = Number(n) || 0; var a = Math.abs(n);
  if (a >= 1e12) return 'Rp ' + angka(n / 1e12, 2) + ' T'; if (a >= 1e9) return 'Rp ' + angka(n / 1e9, 2) + ' M';
  if (a >= 1e6) return 'Rp ' + angka(n / 1e6, 1) + ' Jt'; return rupiah(n);
}
function persen(n, d) { return angka(n, d === undefined ? 1 : d) + '%'; }
var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function tglId(s, panjang) {
  if (!s) return '-'; var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return s;
  var d = new Date(s.length > 10 ? s : m[1] + '-' + m[2] + '-' + m[3] + 'T00:00:00');
  var t = +m[3] + ' ' + (panjang ? ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][+m[2] - 1] : BULAN[+m[2] - 1]) + ' ' + m[1];
  return s.length > 10 && !isNaN(d) ? t + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : t;
}
function relatif(w) {
  var d = Math.max(0, Math.round((Date.now() - (typeof w === 'number' ? w : new Date(w).getTime())) / 1000));
  if (isNaN(d)) return ''; if (d < 10) return 'baru saja'; if (d < 60) return d + ' dtk lalu'; if (d < 3600) return Math.floor(d / 60) + ' mnt lalu';
  if (d < 86400) return Math.floor(d / 3600) + ' jam lalu'; return Math.floor(d / 86400) + ' hari lalu';
}
function hariIni() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function idAcak(n) { var s = ''; var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; var r = crypto.getRandomValues(new Uint8Array(n || 12)); r.forEach(function (x) { s += a[x % a.length]; }); return s; }
/** Terbilang bahasa Indonesia (untuk dokumen tender). */
function terbilang(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  var s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  function t(x) {
    if (x < 12) return s[x]; if (x < 20) return t(x - 10) + ' belas'; if (x < 100) return t(Math.floor(x / 10)) + ' puluh ' + t(x % 10);
    if (x < 200) return 'seratus ' + t(x - 100); if (x < 1000) return t(Math.floor(x / 100)) + ' ratus ' + t(x % 100);
    if (x < 2000) return 'seribu ' + t(x - 1000); if (x < 1e6) return t(Math.floor(x / 1000)) + ' ribu ' + t(x % 1000);
    if (x < 1e9) return t(Math.floor(x / 1e6)) + ' juta ' + t(x % 1e6); if (x < 1e12) return t(Math.floor(x / 1e9)) + ' miliar ' + t(x % 1e9);
    return t(Math.floor(x / 1e12)) + ' triliun ' + t(x % 1e12);
  }
  var h = n === 0 ? 'nol' : t(n).replace(/\s+/g, ' ').trim(); return h.charAt(0).toUpperCase() + h.slice(1) + ' rupiah';
}
var STATUS_GAYA = {
  'Selesai': ['hijau', 'circle-check'], 'Disetujui': ['hijau', 'lock'], 'Terkirim': ['hijau', 'check'], 'Aktif': ['hijau', 'circle-check'], 'Terbit': ['hijau', 'file-check'],
  'Berjalan': ['amber', 'circle-ellipsis'], 'Diajukan': ['amber', 'send'], 'Draft': ['', 'pencil'], 'Perencanaan': ['biru', 'clipboard-list'], 'Antri': ['amber', 'clock'],
  'Terlambat': ['merah', 'circle-alert'], 'Ditolak': ['merah', 'circle-x'], 'Gagal': ['merah', 'circle-x'], 'Nonaktif': ['', 'circle-x'], 'Ditunda': ['', 'pause'],
  'Diganti': ['', 'history'], 'Arsip': ['', 'folder-open'], 'Dihentikan': ['', 'pause'], 'Belum': ['', 'circle']
};
function lencana(st, teks) { var g = STATUS_GAYA[st] || ['', 'circle']; return '<span class="lencana ' + g[0] + '">' + ik(g[1]) + esc(teks || st) + '</span>'; }
function barMini(p, gaya) { return '<div class="baris" style="gap:10px;flex-wrap:nowrap"><div class="bar-mini ' + (gaya || '') + ' tumbuh"><i style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div><span class="angka" style="font-size:13px;min-width:44px">' + persen(p, 0) + '</span></div>'; }
function kosong(ikon, judul, teks, tombol) { return '<div class="kosong"><div class="ilus">' + ik(ikon, 'xl') + '</div><h3>' + esc(judul) + '</h3><p>' + esc(teks || '') + '</p>' + (tombol || '') + '</div>'; }
function skel(h, w) { return '<div class="skel" style="height:' + (h || 16) + 'px;width:' + (w || '100%') + '"></div>'; }

/* --------------------------------- UI ---------------------------------- */
var UI = {
  toast: function (pesan, jenis, ms) {
    var w = document.querySelector('.toast-wadah'); if (!w) { w = document.createElement('div'); w.className = 'toast-wadah'; w.setAttribute('role', 'status'); w.setAttribute('aria-live', 'polite'); document.body.appendChild(w); }
    var t = document.createElement('div'), ikon = { ok: 'circle-check', bad: 'circle-alert', warn: 'triangle-alert', info: 'info' }[jenis || 'info'];
    t.className = 'toast ' + (jenis || 'info'); t.innerHTML = ik(ikon) + '<div>' + esc(pesan) + '</div>'; w.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(function () { t.remove(); }, 300); }, ms || (jenis === 'bad' ? 6000 : 3500));
    return t;
  },
  modal: function (o) {
    var l = document.createElement('div'); l.className = 'lapis';
    l.innerHTML = '<div class="modal ' + (o.lebar || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.judul) + '"><div class="kepala"><h3>' + esc(o.judul) + '</h3><button class="btn hantu ikon kecil" data-tutup aria-label="Tutup">' + ik('x') + '</button></div>' +
      '<div class="badan">' + (o.isi || '') + '</div>' + (o.kaki !== false ? '<div class="kaki">' + (o.kaki || '<button class="btn" data-tutup>Tutup</button>') + '</div>' : '') + '</div>';
    document.body.appendChild(l);
    var tutup = function () { l.remove(); document.removeEventListener('keydown', esc_); if (o.saatTutup) o.saatTutup(); };
    var esc_ = function (e) { if (e.key === 'Escape') tutup(); };
    document.addEventListener('keydown', esc_);
    l.addEventListener('click', function (e) { if (e.target === l || e.target.closest('[data-tutup]')) tutup(); });
    var f = l.querySelector('input:not([type=hidden]),select,textarea,button.utama'); if (f) setTimeout(function () { f.focus(); }, 50);
    return { el: l, badan: l.querySelector('.badan'), tutup: tutup };
  },
  laci: function (o) {
    var l = document.createElement('div'); l.className = 'lapis'; l.style.justifyContent = 'flex-end'; l.style.padding = '0';
    l.innerHTML = '<div class="laci" role="dialog" aria-modal="true"><div class="kepala"><h3>' + esc(o.judul) + '</h3><button class="btn hantu ikon kecil" data-tutup aria-label="Tutup">' + ik('x') + '</button></div><div class="badan">' + (o.isi || '') + '</div></div>';
    document.body.appendChild(l);
    var tutup = function () { l.remove(); }; l.addEventListener('click', function (e) { if (e.target === l || e.target.closest('[data-tutup]')) tutup(); });
    return { el: l, badan: l.querySelector('.badan'), tutup: tutup };
  },
  konfirmasi: function (html, o) {
    o = o || {};
    return new Promise(function (ok) {
      var m = UI.modal({ judul: o.judul || 'Konfirmasi', isi: '<div style="font-size:15px">' + html + '</div>',
        kaki: '<button class="btn" data-tidak>Batal</button><button class="btn ' + (o.bahaya ? 'utama' : 'biru') + '" data-ya>' + esc(o.ok || 'Ya, lanjutkan') + '</button>', saatTutup: function () { ok(false); } });
      m.el.querySelector('[data-ya]').onclick = function () { o.saatTutup = null; m.el.remove(); ok(true); };
      m.el.querySelector('[data-tidak]').onclick = function () { m.tutup(); };
    });
  },
  menuLepas: function (anchor, html) {
    document.querySelectorAll('.menu-lepas').forEach(function (x) { x.remove(); });
    var r = anchor.getBoundingClientRect(), m = document.createElement('div'); m.className = 'menu-lepas'; m.innerHTML = html;
    document.body.appendChild(m);
    var kiri = Math.min(window.innerWidth - m.offsetWidth - 10, Math.max(10, r.right - m.offsetWidth));
    m.style.left = kiri + window.scrollX + 'px'; m.style.top = r.bottom + 8 + window.scrollY + 'px';
    setTimeout(function () { document.addEventListener('click', function f(e) { if (!m.contains(e.target) || e.target.closest('a,button[data-tutup]')) { m.remove(); document.removeEventListener('click', f); } }); }, 0);
    return m;
  },
  /** Tampilkan galat validasi di bawah kolom (fields dari server) */
  galatForm: function (form, err) {
    form.querySelectorAll('.galat').forEach(function (g) { g.textContent = ''; }); form.querySelectorAll('.salah').forEach(function (x) { x.classList.remove('salah'); });
    var f = err && err.fields; if (!f) return;
    Object.keys(f).forEach(function (k) { var el = form.querySelector('[name="' + k + '"]'); if (!el || !f[k]) return; el.classList.add('salah'); var g = el.closest('.isian'); g = g && g.querySelector('.galat'); if (g) g.textContent = f[k]; });
  },
  sibuk: function (btn, fn) {
    if (!btn) return fn(); var h = btn.innerHTML; btn.disabled = true; btn.innerHTML = ik('loader-circle', 'putar') + '<span>Memproses…</span>';
    return Promise.resolve().then(fn).finally(function () { btn.disabled = false; btn.innerHTML = h; });
  }
};
function dataForm(form) { var o = {}; new FormData(form).forEach(function (v, k) { o[k] = typeof v === 'string' ? v.trim() : v; }); return o; }
function isian(nama, label, html, bantu) { return '<div class="isian"><label class="lbl" for="f-' + nama + '">' + esc(label) + '</label>' + html + (bantu ? '<div class="bantu">' + esc(bantu) + '</div>' : '') + '<div class="galat"></div></div>'; }
function inp(nama, nilai, o) { o = o || {}; return '<input class="input ' + (o.kelas || '') + '" id="f-' + nama + '" name="' + nama + '" value="' + esc(nilai == null ? '' : nilai) + '" type="' + (o.type || 'text') + '"' + (o.attr || '') + '>'; }
function pilihan(nama, daftar, nilai, o) {
  o = o || {};
  return '<select class="input" id="f-' + nama + '" name="' + nama + '"' + (o.attr || '') + '>' + (o.kosong ? '<option value="">' + esc(o.kosong) + '</option>' : '') +
    daftar.map(function (x) { var v = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (String(v) === String(nilai) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>';
}

/* ------------------------------ Klien API ------------------------------ */
var BACA = {};
function aksiBaca(daftar) { daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; }); }
aksiBaca('auth.boot dash.data proyek.list proyek.detail harga.list harga.riwayat alat.list acuan.list ahsp.list ahsp.detail rab.detail rab.analisa rab.bandingkan ' +
  'jadwal.data progres.form progres.riwayat berkas.ambil tender.data m3d.data lap.data desain.list user.list set.get log.list notif.inapp notif.matriks ' +
  'live.cek crm.list crm.interaksi blast.list ai.list ai.katalog ai.model ai.uji dok.verifikasi ai.desain ai.ringkas ai.bandingTender ai.tanya ai.foto ai.draftRab ai.periksaRab');
function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
ApiError.prototype = Object.create(Error.prototype);
var Muat = { n: 0, el: null,
  mulai: function () { this.n++; this.el = this.el || document.getElementById('bilah-muat'); if (this.el) { this.el.classList.remove('jalan'); void this.el.offsetWidth; this.el.classList.add('jalan'); } },
  selesai: function () { this.n = Math.max(0, this.n - 1); if (!this.n && this.el) { this.el.classList.remove('jalan'); this.el.style.width = '100%'; var e = this.el; setTimeout(function () { e.style.width = ''; }, 250); } } };

var API = {
  token: '', putus: false, lastMs: 0, versiServer: '',
  panggil: function (action, payload, o) {
    o = o || {};
    var self = this, req = { action: action, token: this.token, payload: payload || {} };
    if (!CFG.GAS_API_URL || /XXXX/.test(CFG.GAS_API_URL)) return Promise.reject(new ApiError('CONFIG', 'Alamat backend belum diisi. Buka js/config.js dan tempel URL Web App (/exec).'));
    if (o.sesudah) req.payload._sesudah = o.sesudah;
    if (!o.diam) Muat.mulai();
    return this._kirim(req, o, 0).then(function (res) {
      if (!o.diam) Muat.selesai();
      if (res.tokenBaru) { self.token = res.tokenBaru; Sesi.simpanToken(res.tokenBaru); }
      if (res.ms != null) self.lastMs = res.ms; if (res.v) self.versiServer = res.v;
      if (res.nq > 0) kurasNotif();
      if (!res.ok) {
        var er = res.error || {};
        if (er.code === 'AUTH_REQUIRED' && action !== 'auth.login') Sesi.berakhir(er.message);
        throw new ApiError(er.code, er.message, er.fields);
      }
      if (!BACA[action] && action !== 'batch') Data.setelahTulis(o.sesudah, res.sesudah);
      return o.lengkap ? res : res.data;
    }, function (err) { if (!o.diam) Muat.selesai(); throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.'); });
  },
  _kirim: function (req, o, coba) {
    var self = this, ctrl = window.AbortController ? new AbortController() : null;
    var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
    var bolehUlang = BACA[req.action] || req.action === 'batch';
    return fetch(CFG.GAS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { clearTimeout(batas); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('Respons bukan JSON. Periksa URL /exec dan akses "Anyone".'); } })
      .then(function (res) {
        self.setPutus(false);
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        return res;
      }, function (err) {
        clearTimeout(batas);
        if (bolehUlang && coba < 2 && navigator.onLine !== false) return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        self.setPutus(true);
        throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : 'Tidak dapat terhubung ke server. Periksa internet.');
      });
  },
  setPutus: function (b) { this.putus = b; document.body.classList.toggle('putus', !!b || navigator.onLine === false); },
  hangatkan: function (lingkup) {
    try { var k = 'warm_' + lingkup, t = +sessionStorage.getItem(k) || 0; if (Date.now() - t < 240000 || !CFG.GAS_API_URL) return;
      sessionStorage.setItem(k, Date.now()); fetch(CFG.GAS_API_URL + '?w=' + lingkup, { mode: 'no-cors' }).catch(function () { }); } catch (e) { }
  }
};
var kurasNotif = debounce(function () { API.panggil('notif.kuras', {}, { diam: true }).catch(function () { }); }, 600);

/* -------------------- Lapisan data: SWR + dedupe + batch -------------------- */
function hashData(d) { var s = JSON.stringify(d), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }
var Data = {
  c: {}, inflight: {}, epoch: 0, dipakai: {}, antre: null, SEGAR: 30000, TANPA_SIMPAN: { 'berkas.ambil': 1 },
  kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
  ambil: function (a, p, o) {
    o = o || {}; var k = this.kunci(a, p), e = this.c[k], segar = o.ttl == null ? this.SEGAR : o.ttl;
    this.dipakai[k] = 1;
    if (e && !o.paksa && !e.tulis) { if (e.basi || Date.now() - e.t > segar) this._jaringan(a, p, k, true); return Promise.resolve(e.d); }
    return this._jaringan(a, p, k, false, o.paksa);
  },
  _jaringan: function (a, p, k, latar, segarServer) {
    var self = this, ep = this.epoch;
    if (this.inflight[k]) return this.inflight[k];
    var pr = this._antre(a, segarServer ? Object.assign({ _fresh: true }, p) : p, latar).then(function (d) {
      delete self.inflight[k];
      if (ep !== self.epoch && latar) return d;
      var lama = self.c[k], h = hashData(d);
      self.c[k] = { d: d, t: Date.now(), h: h };
      if (!self.TANPA_SIMPAN[a]) self.simpanSesi();
      if (latar && lama && lama.h !== h && self.dipakai[k]) { Router.kilau = true; Router.segarkanDiam(); }
      return d;
    }, function (er) { delete self.inflight[k]; if (latar) return null; throw er; });
    this.inflight[k] = pr; return pr;
  },
  _antre: function (a, p, diam) {
    var self = this;
    return new Promise(function (ok, gagal) {
      if (!self.antre) { self.antre = []; setTimeout(function () { self._kirimAntre(); }, 0); }
      self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
    });
  },
  _kirimAntre: function () {
    var q = this.antre; this.antre = null;
    while (q && q.length) {
      var paket = q.splice(0, 10);
      if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal); continue; }
      (function (paket) {
        API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) })
          .then(function (hasil) {
            paket.forEach(function (j, i) {
              var r = hasil[i] || {};
              if (r.tokenBaru) { API.token = r.tokenBaru; Sesi.simpanToken(r.tokenBaru); }
              if (r.ok) j.ok(r.data);
              else { if (r.error && r.error.code === 'AUTH_REQUIRED') Sesi.berakhir(r.error.message); j.gagal(new ApiError((r.error || {}).code, (r.error || {}).message)); }
            });
          }, function (er) { paket.forEach(function (j) { j.gagal(er); }); });
      })(paket);
    }
  },
  setelahTulis: function (minta, hasil) {
    this.epoch++; var c = this.c, self = this;
    Object.keys(c).forEach(function (k) { if (!/^berkas\.ambil\|/.test(k)) { c[k].basi = true; c[k].tulis = true; } });
    (hasil || []).forEach(function (r, i) { var q = minta && minta[i]; if (r && r.ok && q) self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) }; });
    this.simpanSesi();
  },
  basiSemua: function () { var c = this.c; Object.keys(c).forEach(function (k) { c[k].basi = true; }); },
  hapusSemua: function () { this.c = {}; this.inflight = {}; this.epoch++; try { sessionStorage.removeItem('swr_' + Sesi.uid); } catch (e) { } },
  prefetch: function (daftar, segera) {
    var self = this, f = function () { daftar.forEach(function (x) { var k = self.kunci(x[0], x[1]); if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true); }); };
    if (segera) f(); else if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 900);
  },
  simpanSesi: debounce(function () {
    try { var o = {}; Object.keys(Data.c).filter(function (k) { return !/^berkas\.ambil\|/.test(k); }).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 30).forEach(function (k) { o[k] = Data.c[k]; });
      sessionStorage.setItem('swr_' + Sesi.uid, JSON.stringify(o)); } catch (e) { }
  }, 1200),
  pulihkanSesi: function () { try { var o = JSON.parse(sessionStorage.getItem('swr_' + Sesi.uid) || '{}'); Object.keys(o).forEach(function (k) { o[k].basi = true; o[k].tulis = false; Data.c[k] = o[k]; }); } catch (e) { } }
};
function Q(a, p, o) { return Data.ambil(a, p, o); }
function T(a, p, o) { return API.panggil(a, p, o); }
/** Tulis lalu tampilkan pesan & segarkan halaman (1 panggilan bila halaman memberi daftar muat). */
function tulis(a, p, o) {
  o = o || {};
  var def = Halaman[Router.idKini] || {}, sesudah = o.sesudah || (def.muat ? def.muat(Router.q) : null);
  return T(a, p, { lengkap: true, sesudah: sesudah }).then(function (res) {
    if (res.pesan && o.diam !== true) UI.toast(res.pesan, 'ok');
    if (o.segarkan !== false) Router.muatUlang();
    return res.data;
  }, function (er) { if (o.form) UI.galatForm(o.form, er); UI.toast(er.message, er.code === 'VALIDATION' ? 'warn' : 'bad'); throw er; });
}

/* --------------------------------- Sesi --------------------------------- */
var Sesi = {
  uid: '', me: null, boot: null,
  muat: function () { try { var s = JSON.parse(localStorage.getItem('rab_sesi') || 'null'); if (s && s.token) { API.token = s.token; this.me = s.me; this.uid = s.me.id; return true; } } catch (e) { } return false; },
  simpan: function (token, me) { API.token = token; this.me = me; this.uid = me.id; try { localStorage.setItem('rab_sesi', JSON.stringify({ token: token, me: me })); } catch (e) { } },
  simpanToken: function (t) { try { var s = JSON.parse(localStorage.getItem('rab_sesi') || '{}'); s.token = t; localStorage.setItem('rab_sesi', JSON.stringify(s)); } catch (e) { } },
  terapkanBoot: function (b) { this.boot = b; this.me = b.me; try { sessionStorage.setItem('boot_' + this.uid, JSON.stringify(b)); localStorage.setItem('rab_usaha', JSON.stringify(b.usaha)); } catch (e) { } },
  bootTersimpan: function () { try { return JSON.parse(sessionStorage.getItem('boot_' + this.uid) || 'null'); } catch (e) { return null; } },
  muatBoot: function () { return API.panggil('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); return b; }); },
  hapus: function () {
    Data.hapusSemua(); try { sessionStorage.removeItem('boot_' + this.uid); localStorage.removeItem('rab_sesi'); } catch (e) { }
    API.token = ''; this.me = null; this.boot = null; this.uid = ''; HST = {};
  },
  berakhir: function (pesan) { if (!this.me) return; this.hapus(); UI.toast(pesan || 'Sesi berakhir. Silakan masuk lagi.', 'warn'); App.layarMasuk(); },
  peran: function () { return this.me ? this.me.peran : ''; },
  boleh: function (id) { return !!(this.boot && this.boot.menu.indexOf(id) > -1) || ['akun', 'rab', 'proyek-detail'].indexOf(id) > -1 && !!this.boot; },
  bisa: function (peran) { return peran.split(',').indexOf(this.peran()) > -1; },
  set: function (k, d) { var s = this.boot && this.boot.set; return s && s[k] !== undefined ? s[k] : d; }
};

/* --------------------------- Proyek aktif (konteks) --------------------------- */
var ProyekAktif = {
  id: function (q) {
    var daftar = (Sesi.boot && Sesi.boot.proyek) || [], dari = (q && q.p) || sessionStorage.getItem('proyek_' + Sesi.uid) || '';
    var ada = daftar.filter(function (p) { return p.id === dari; })[0] || daftar[0];
    if (ada) sessionStorage.setItem('proyek_' + Sesi.uid, ada.id);
    return ada ? ada.id : '';
  },
  info: function (id) { return ((Sesi.boot && Sesi.boot.proyek) || []).filter(function (p) { return p.id === id; })[0] || null; },
  pemilih: function (id, rute) {
    var daftar = (Sesi.boot && Sesi.boot.proyek) || [];
    if (daftar.length < 2) return '';
    return '<select class="input" style="max-width:360px" data-ganti-proyek="' + esc(rute) + '" aria-label="Pilih proyek">' + daftar.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === id ? ' selected' : '') + '>' + esc(p.kode + ' — ' + p.nama) + '</option>'; }).join('') + '</select>';
  }
};
document.addEventListener('change', function (e) {
  var s = e.target.closest && e.target.closest('[data-ganti-proyek]'); if (!s) return;
  sessionStorage.setItem('proyek_' + Sesi.uid, s.value); location.hash = '#/' + s.getAttribute('data-ganti-proyek') + '?p=' + encodeURIComponent(s.value);
});

/* -------------------------------- Router -------------------------------- */
var Halaman = {}, HST = {};
var Router = {
  seq: 0, idKini: '', q: {}, kotor: false,
  daftar: function (id, def) { Halaman[id] = def; },
  urai: function () {
    var h = location.hash.replace(/^#\/?/, ''), bag = h.split('?'), id = (bag[0] || '').split('/')[0], q = {};
    new URLSearchParams(bag[1] || '').forEach(function (v, k) { q[k] = v; });
    return { id: id, q: q };
  },
  tampilkan: function (o) {
    o = o || {};
    if (!Sesi.boot) return;
    var u = this.urai(), id = u.id;
    if (!Halaman[id] || !Sesi.boleh(id)) { id = App.halamanAwal(); if (location.hash !== '#/' + id) { history.replaceState(null, '', '#/' + id); } u.q = {}; }
    var def = Halaman[id], seq = ++this.seq, isi = document.getElementById('isi'), self = this;
    if (this.idKini !== id) this.kotor = false;
    this.idKini = id; this.q = u.q; Data.dipakai = {};
    Shell.aktifkanMenu(def.menu || id); Shell.judul(typeof def.judul === 'function' ? def.judul(u.q) : def.judul);
    var el = document.createElement('div'); el.className = 'isi-hal';
    var ctx = { el: el, q: u.q, id: id, seq: seq, _nanti: [], st: (HST[id] = HST[id] || {}),
      basi: function () { return seq !== self.seq; },
      nanti: function (fn) { this._nanti.push(fn); },
      on: function (ev, sel, fn) { el.addEventListener(ev, function (e) { var t = e.target.closest && e.target.closest(sel); if (t && el.contains(t)) fn(e, t); }); },
      aksi: function (nama, fn) { this.on('click', '[data-aksi="' + nama + '"]', function (e, t) { e.preventDefault(); fn(t, e); }); } };
    var tampil = false, gulir = window.scrollY;
    var t = setTimeout(function () { if (!ctx.basi() && !tampil && !o.diam) isi.innerHTML = Shell.kerangka(def.kerangka); }, 90);
    if (o.redup && isi.firstElementChild) isi.firstElementChild.classList.add('redup');
    Promise.resolve().then(function () { return def.render(ctx); }).then(function () {
      clearTimeout(t); if (ctx.basi()) return; tampil = true;
      if (o.diam) el.classList.add('tanpa-anim');
      if (o.diam && Router.kilau) { Router.kilau = false; el.classList.add('kilau-baru'); setTimeout(function () { el.classList.remove('kilau-baru'); }, 1600); }
      isi.replaceChildren(el); ctx._nanti.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
      if (!o.diam) Hidup.angka(el); Hidup.waktu(el);
      if (o.diam || o.redup) window.scrollTo(0, gulir); else window.scrollTo(0, 0);
    }).catch(function (er) {
      clearTimeout(t); if (ctx.basi()) return; console.error(er);
      isi.innerHTML = '<div class="kartu">' + kosong('circle-alert', 'Data belum bisa dimuat', er.message || String(er), '<button class="btn biru" onclick="Router.muatUlang()">' + ik('refresh-cw') + 'Coba lagi</button>') + '</div>';
    });
  },
  segarkanDiam: debounce(function () {
    var a = document.activeElement;
    if (Router.kotor || document.querySelector('.lapis') || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
    Router.tampilkan({ diam: true });
  }, 120),
  muatUlang: function () { this.tampilkan({ redup: true }); },
  ke: function (hash) { if (location.hash === hash) this.muatUlang(); else location.hash = hash; }
};
window.addEventListener('hashchange', function () {
  if (Router.kotor && !confirm('Ada perubahan yang belum disimpan. Tinggalkan halaman ini?')) { history.back(); return; }
  Router.kotor = false; Router.tampilkan();
});
window.addEventListener('beforeunload', function (e) { if (Router.kotor) { e.preventDefault(); e.returnValue = ''; } });

/* --------------------------------- Shell --------------------------------- */
var MENU = {
  dashboard: { label: 'Dashboard', ikon: 'layout-dashboard' }, proyek: { label: 'Proyek & RAB', ikon: 'calculator' }, harga: { label: 'Harga & AHSP', ikon: 'book-open' },
  tender: { label: 'Tender', ikon: 'gavel' }, progres: { label: 'Progres Lapangan', ikon: 'hard-hat', hp: 'Lapor' }, riwayat: { label: 'Riwayat Laporan', ikon: 'history', hp: 'Riwayat' },
  foto: { label: 'Foto Lapangan', ikon: 'image', hp: 'Foto' }, ruang3d: { label: 'Ruang Proyek 3D', ikon: 'box', hp: '3D' }, desain: { label: 'Studio Desain AI', ikon: 'sparkles' },
  laporan: { label: 'Laporan', ikon: 'chart-column' }, pengaturan: { label: 'Pengaturan', ikon: 'settings' }, akun: { label: 'Akun', ikon: 'user' }
};
var Shell = {
  pasang: function () {
    var b = Sesi.boot, menu = b.menu.filter(function (m) { return m !== 'pengaturan'; });
    var usaha = b.usaha || {}, me = b.me, ini = (me.nama || '?').split(' ').map(function (x) { return x[0]; }).slice(0, 2).join('').toUpperCase();
    var nav = function (kelas) { return menu.map(function (m) { var d = MENU[m]; return '<a href="#/' + m + '" data-menu="' + m + '" class="' + kelas + '"' + (kelas === 'rel-a' ? ' title="' + esc(d.label) + '" aria-label="' + esc(d.label) + '"' : '') + '>' + ik(d.ikon) + (kelas === 'rel-a' ? '' : '<span>' + esc(d.label) + '</span>') + '</a>'; }).join(''); };
    var pengaturan = b.menu.indexOf('pengaturan') > -1;
    var hp = Sesi.peran() === 'PENGAWAS' ? ['dashboard', 'progres', 'foto', 'riwayat', 'akun'] : menu.slice(0, 4).concat(['lainnya']);
    document.getElementById('app').innerHTML =
      '<aside class="rel" aria-label="Navigasi ikon"><button class="logo" data-lipat aria-label="Buka/tutup menu">' + ik('ruler') + '</button>' + nav('rel-a') +
        '<div class="bawahnya">' + (pengaturan ? '<a href="#/pengaturan" data-menu="pengaturan" title="Pengaturan" aria-label="Pengaturan">' + ik('settings') + '</a>' : '<a href="#/akun" data-menu="akun" title="Akun" aria-label="Akun">' + ik('user') + '</a>') + '</div></aside>' +
      '<div class="panel"><div class="merek"><b>' + esc(NAMA_APP) + '</b><small>' + esc(usaha.nama || 'Manajemen Biaya & Proyek') + '</small></div><nav aria-label="Menu utama">' + nav('') + '</nav>' +
        '<div class="bawahnya">' + (pengaturan ? '<a href="#/pengaturan" data-menu="pengaturan">' + ik('settings') + '<span>Pengaturan</span></a>' : '<a href="#/akun" data-menu="akun">' + ik('user') + '<span>Akun</span></a>') + '</div></div>' +
      '<div class="area-utama"><header class="atas"><button class="btn hantu ikon burger" data-lainnya aria-label="Menu">' + ik('menu') + '</button><h1 id="judul-hal">' + esc(NAMA_APP) + '</h1><span id="chip-hal"></span>' +
        '<div class="kanan"><button class="pil live" id="pil-live" data-live title="Data diperbarui otomatis" aria-live="polite"><i class="denyut"></i><b>LIVE</b><span id="live-teks">menyambung…</span></button><span class="pil tanggal">' + ik('calendar') + '<span id="tgl-atas">' + tglId(hariIni()) + '</span></span><span class="pil jam">' + ik('clock') + '<span id="jam-atas">--:--:--</span></span>' +
        '<button class="btn hantu ikon lonceng" data-notif aria-label="Notifikasi">' + ik('bell') + '<span class="titik" id="titik-notif" hidden></span></button>' +
        '<button class="avatar" data-akun aria-label="Menu akun"><span class="bulat">' + esc(ini) + '</span><span class="teks"><b>' + esc(me.nama) + '</b><small>' + esc(Shell.namaPeran(me.peran)) + '</small></span></button></div></header>' +
        '<main id="isi" tabindex="-1"></main></div>' +
      '<nav class="bawah" aria-label="Navigasi bawah">' + hp.map(function (m) {
        if (m === 'lainnya') return '<a href="#" data-lainnya>' + ik('ellipsis') + '<span>Lainnya</span></a>';
        var d = MENU[m]; return '<a href="#/' + m + '" data-menu="' + m + '">' + ik(m === 'dashboard' && Sesi.peran() === 'PENGAWAS' ? 'house' : d.ikon) + '<span>' + esc(m === 'dashboard' && Sesi.peran() === 'PENGAWAS' ? 'Beranda' : (d.hp || d.label.split(' ')[0])) + '</span></a>';
      }).join('') + '</nav>';
    var app = document.getElementById('app');
    if (window.innerWidth <= 1024) {
  var rel = app.querySelector('aside.rel'), pnl = app.querySelector('.panel');
  if (rel) rel.remove();
  if (pnl) pnl.remove();
  app.style.display = 'block';
  app.style.paddingLeft = '0';
  var brg = app.querySelector('.burger'), bwh = app.querySelector('nav.bawah');
  if (brg) brg.style.display = 'inline-flex';
  if (bwh) bwh.style.display = 'flex';
}

    app.onclick = function (e) {
      if (e.target.closest('[data-lipat]')) { app.classList.toggle(window.innerWidth <= 1024 ? 'buka' : 'lipat'); return; }
      if (e.target.closest('.panel a') && window.innerWidth <= 1024) app.classList.remove('buka');
      var l = e.target.closest('[data-lainnya]'); if (l) { e.preventDefault(); Shell.menuLengkap(); return; }
      if (e.target.closest('[data-live]')) { Live.cek(true); return; }
      if (e.target.closest('[data-notif]')) { Shell.notif(e.target.closest('[data-notif]')); return; }
      if (e.target.closest('[data-akun]')) Shell.menuAkun(e.target.closest('[data-akun]'));
    };
    Shell.jam(); setInterval(Shell.jam, 1000);
    Shell.lencanaNotif(b.notif_belum);
  },
  namaPeran: function (p) { return { ADMIN: 'Admin/Pemilik', ESTIMATOR: 'Estimator', PENGAWAS: 'Pengawas/Mandor', KLIEN: 'Klien' }[p] || p; },
  jam: function () { var j = document.getElementById('jam-atas'); if (j) j.textContent = new Date().toLocaleTimeString('id-ID', { hour12: false }); },
  judul: function (t) { var h = document.getElementById('judul-hal'); if (h) h.textContent = t; document.title = t + ' · ' + NAMA_APP; var c = document.getElementById('chip-hal'); if (c) c.innerHTML = ''; },
  chip: function (t) { var c = document.getElementById('chip-hal'); if (c) c.innerHTML = t ? '<span class="lencana biru chip-proyek" title="' + esc(t) + '">' + esc(t) + '</span>' : ''; },
  aktifkanMenu: function (id) { document.querySelectorAll('[data-menu]').forEach(function (a) { a.classList.toggle('aktif', a.getAttribute('data-menu') === id); }); },
  kerangka: function (jenis) {
    if (jenis === 'hp') return '<div class="hp-wrap">' + skel(120) + skel(260) + skel(140) + '</div>';
    var kartu = '<div class="kartu">' + skel(22, '40%') + '<div style="height:16px"></div>' + [1, 2, 3, 4, 5].map(function () { return skel(18) + '<div style="height:12px"></div>'; }).join('') + '</div>';
    return '<div class="grid">' + (jenis === 'dash' ? '<div class="grid g4">' + [1, 2, 3, 4].map(function () { return skel(120); }).join('') + '</div>' : '') + kartu + '</div>';
  },
  lencanaNotif: function (n) { Shell.nNotif = n || 0; var t = document.getElementById('titik-notif'); if (!t) return; t.hidden = !n; t.textContent = n > 9 ? '9+' : n; },
  menuLengkap: function () {
    var b = Sesi.boot;
    UI.laci({ judul: 'Menu', isi: '<div class="menu-lepas" style="position:static;box-shadow:none;border:0">' + b.menu.concat(['akun']).map(function (m) { var d = MENU[m]; return '<a href="#/' + m + '" data-tutup>' + ik(d.ikon) + esc(d.label) + '</a>'; }).join('') + '</div>' });
  },
  menuAkun: function (btn) {
    UI.menuLepas(btn, '<div style="padding:10px 12px"><b>' + esc(Sesi.me.nama) + '</b><div class="muted" style="font-size:13px">' + esc(Shell.namaPeran(Sesi.me.peran)) + ' · @' + esc(Sesi.me.username) + '</div></div>' +
      '<a href="#/akun">' + ik('user') + 'Akun & PIN</a>' + (App.pasangPwa ? '<button data-pasang>' + ik('smartphone') + 'Pasang aplikasi</button>' : '') +
      '<button data-keluar>' + ik('log-out') + 'Keluar</button>').onclick = function (e) {
      if (e.target.closest('[data-keluar]')) App.keluar();
      if (e.target.closest('[data-pasang]')) App.pasangPwa();
    };
  },
  notif: function (btn) {
    var m = UI.menuLepas(btn, '<div class="notif-daftar">' + skel(40) + '</div>');
    Q('notif.inapp', {}, { ttl: 0 }).then(function (d) {
      Shell.lencanaNotif(d.belum);
      m.querySelector('.notif-daftar').innerHTML = '<div class="baris" style="padding:8px 12px"><b class="tumbuh">Notifikasi</b>' + (d.belum ? '<button class="btn kecil hantu" data-baca-semua data-tutup>Tandai dibaca</button>' : '') + '</div>' +
        (d.daftar.length ? d.daftar.map(function (n) { return '<a class="notif-item' + (n.dibaca ? '' : ' baru') + '" href="' + esc(n.tautan || '#/dashboard') + '" data-notif-id="' + esc(n.id) + '"><b>' + esc(n.judul) + '</b><small>' + esc(n.isi) + '<br>' + tglId(n.dibuat) + '</small></a>'; }).join('') : '<div class="kosong" style="padding:24px">Belum ada notifikasi.</div>');
    }, function (er) { m.querySelector('.notif-daftar').innerHTML = '<div class="kosong" style="padding:20px">' + esc(er.message) + '</div>'; });
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-baca-semua]')) T('notif.baca', { semua: true }, { diam: true }).then(function () { Shell.lencanaNotif(0); });
      var a = e.target.closest('[data-notif-id]'); if (a && a.classList.contains('baru')) T('notif.baca', { id: a.getAttribute('data-notif-id') }, { diam: true }).catch(function () { });
    });
  }
};
/* ----------------------- Hidup: gerak kecil yang memberi umpan balik -----------------------
 * Angka KPI menghitung naik saat halaman dibuka, waktu "x mnt lalu" berjalan sendiri, lonceng bergoyang bila ada notifikasi. */
var Hidup = {
  diam: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  angka: function (akar) {
    if (this.diam) return;
    akar.querySelectorAll('.kpi b, .indikator b, [data-hitung]').forEach(function (el) {
      if (el.children.length) return;
      var teks = el.textContent, m = teks.match(/-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?/); if (!m) return;
      var s = m[0], des = (s.split(',')[1] || '').length, nilai = Number(s.replace(/\./g, '').replace(',', '.'));
      if (!isFinite(nilai) || nilai === 0) return;
      var awal = performance.now(), lama = 700, depan = teks.slice(0, m.index), belakang = teks.slice(m.index + s.length);
      var langkah = function (t) {
        var p = Math.min(1, (t - awal) / lama), e = 1 - Math.pow(1 - p, 3);
        el.textContent = depan + (nilai * e).toLocaleString('id-ID', { minimumFractionDigits: des, maximumFractionDigits: des }) + belakang;
        if (p < 1 && el.isConnected) requestAnimationFrame(langkah); else el.textContent = teks;
      };
      requestAnimationFrame(langkah);
    });
  },
  waktu: function (akar) { (akar || document).querySelectorAll('[data-waktu]').forEach(function (el) { el.textContent = relatif(el.getAttribute('data-waktu')); }); },
  goyang: function (el) { if (!el || this.diam) return; el.classList.remove('goyang'); void el.offsetWidth; el.classList.add('goyang'); }
};

/* ----------------------- Live: data & notifikasi selalu terbaru -----------------------
 * Cek ringan 'live.cek' (versi data + notifikasi baru) tiap 15 dtk saat aktif, 60 dtk saat diam, berhenti saat tab tersembunyi.
 * Versi berubah → semua cache ditandai basi → halaman yang terbuka diperbarui diam-diam (tanpa kedip, posisi gulir tetap). */
var Live = { v: '', t: null, sinkron: 0, sejak: '', aktifTerakhir: Date.now(), sedang: false,
  mulai: function () {
    var self = this; if (this.dipasang) { this.v = ''; this.sejak = new Date().toISOString(); this.cek(); return; } this.dipasang = true; this.sejak = new Date().toISOString();
    ['click', 'keydown', 'touchstart', 'scroll'].forEach(function (ev) { document.addEventListener(ev, function () { var lama = Date.now() - self.aktifTerakhir > 60000; self.aktifTerakhir = Date.now(); if (lama) self.cek(); }, { passive: true }); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) self.cek(); });
    window.addEventListener('online', function () { self.cek(); });
    setInterval(function () { self.tulis(); Hidup.waktu(document); }, 5000);
    this.jadwal(4000);
  },
  jadwal: function (ms) { var self = this; clearTimeout(this.t); this.t = setTimeout(function () { self.cek(); }, ms); },
  cek: function (paksa) {
    var self = this;
    if (!Sesi.me || this.sedang) return;
    if (document.hidden && !paksa) return this.jadwal(60000);
    this.sedang = true; this.tulis('memeriksa…');
    API.panggil('live.cek', { sejak: this.sejak }, { diam: true, batasMs: 20000 }).then(function (d) {
      self.sinkron = Date.now(); if (d.t) self.sejak = d.t;
      if (self.v && d.v !== self.v) { Data.basiSemua(); Router.segarkanDiam(); }
      self.v = d.v;
      var naik = d.belum > (Shell.nNotif || 0); Shell.lencanaNotif(d.belum);
      (d.baru || []).forEach(function (n) { UI.toast(n.judul + (n.isi ? ' — ' + n.isi : ''), 'info', 6000); });
      if (naik) Hidup.goyang(document.querySelector('[data-notif]'));
      if (paksa) UI.toast('Data sudah yang terbaru.', 'ok', 1800);
    }, function () { }).finally(function () { self.sedang = false; self.tulis(); self.jadwal(Date.now() - self.aktifTerakhir > 120000 ? 60000 : 15000); });
  },
  tulis: function (teks) {
    var el = document.getElementById('live-teks'), pil = document.getElementById('pil-live'); if (!el) return;
    var putus = API.putus || navigator.onLine === false;
    pil.classList.toggle('mati', putus);
    if (putus) { el.textContent = 'luring'; return; }
    if (teks) { el.textContent = teks; return; }
    el.textContent = this.sinkron ? relatif(this.sinkron) : 'menyambung…';
  } };
var Polling = { mulai: function () { Live.mulai(); } };

