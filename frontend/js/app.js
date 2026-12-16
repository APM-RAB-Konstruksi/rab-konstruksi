/* app.js — Boot aplikasi, layar masuk (login 1 panggilan), F5 tanpa menunggu, PWA, antrean luring. */
'use strict';
var NAMA_APP = 'RAB Konstruksi';
var App = {
  pasangPwa: null,
  halamanAwal: function () { return Sesi.peran() === 'PENGAWAS' ? 'progres' : 'dashboard'; },
  mulai: function () {
    window.addEventListener('online', function () { API.setPutus(false); Antrean.kirimSemua(); });
    window.addEventListener('offline', function () { API.setPutus(true); });
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); App.pasangPwa = function () { e.prompt(); App.pasangPwa = null; }; });
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(function () { });
    API.hangatkan('app');
    if (!Sesi.muat()) return App.layarMasuk();
    var lama = Sesi.bootTersimpan();
    if (lama) {                                                   // F5: 0 menunggu — gambar dari boot tersimpan
      Sesi.terapkanBoot(lama); Data.pulihkanSesi(); App.masukShell();
      API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
        if (hashData(b) !== hashData(lama)) { Sesi.terapkanBoot(b); Shell.pasang(); Router.tampilkan({ diam: true }); }
      }).catch(function () { });
    } else {
      document.getElementById('app').innerHTML = '<div class="masuk-latar"><div class="kartu" style="width:min(420px,100%);text-align:center">' + ik('loader-circle', 'putar b') + '<p>Memuat aplikasi…</p></div></div>';
      Sesi.muatBoot().then(App.masukShell, function (er) { if (er.code !== 'AUTH_REQUIRED') App.layarMasuk(er.message); });
    }
  },
  masukShell: function () {
    document.getElementById('app').className = '';
    Shell.pasang(); Router.tampilkan(); Polling.mulai(); Antrean.kirimSemua();
    // prefetch idle: data halaman 4 menu teratas milik peran (kunci sama dengan render)
    var q = {}; Data.prefetch(Sesi.boot.menu.slice(0, 5).reduce(function (a, m) { var d = Halaman[m]; return d && d.muat ? a.concat(d.muat(q)) : a; }, []));
    var niat = {};
    ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        var a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a) return;
        var u = a.getAttribute('href').slice(2).split('?'), id = u[0], d = Halaman[id], qq = {};
        new URLSearchParams(u[1] || '').forEach(function (v, k) { qq[k] = v; });
        if (!d || !d.muat || Date.now() - (niat[a.getAttribute('href')] || 0) < 30000) return;
        niat[a.getAttribute('href')] = Date.now(); Data.prefetch(d.muat(qq), true);
      }, { passive: true });
    });
  },
  layarMasuk: function (pesan) {
    var u = {}; try { u = JSON.parse(localStorage.getItem('rab_usaha') || '{}'); } catch (e) { }
    var app = document.getElementById('app'); app.className = '';
    app.innerHTML = '<div class="masuk-latar"><div class="masuk-kartu">' +
      '<form class="masuk-form" id="form-masuk" novalidate><h1>Selamat datang di ' + NAMA_APP + '</h1><p class="sub">Semoga hari Anda produktif</p>' +
      '<div class="form"><div class="isian"><label class="lbl" for="f-username">Nama Pengguna</label><div class="ikon-isi">' + ik('user') + '<input class="input" id="f-username" name="username" autocomplete="username" autocapitalize="none" placeholder="Masukkan nama pengguna" required></div><div class="galat"></div></div>' +
      '<div class="isian"><label class="lbl" for="f-pin">PIN</label><div class="ikon-isi gelap">' + ik('lock') + '<input class="input gelap" id="f-pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="••••••" required><button type="button" class="lihat" aria-label="Tampilkan PIN">' + ik('eye') + '</button></div><div class="galat"></div></div>' +
      '<div class="galat" id="galat-masuk" role="alert">' + esc(pesan || '') + '</div>' +
      '<div class="baris" style="justify-content:space-between;margin-top:8px"><button class="btn utama" type="submit">Masuk ' + ik('arrow-right') + '</button><a href="#" id="lupa" style="color:#fff;text-decoration:none">Lupa PIN?</a></div></div></form>' +
      '<div class="masuk-sisi"><div class="usaha"><span class="kotak">' + ik('building-2') + '</span><div><div>' + esc(u.nama || 'PT Konstruksi Jaya') + '</div><small class="muted">Sistem Manajemen Proyek</small></div></div>' +
      '<div class="ilustrasi">' + App.ilustrasi() + '</div><div><h2>RAB KONSTRUKSI</h2><div class="garis-merek"></div><p class="muted">Manajemen Biaya, Tender &amp; Progres Lapangan Terpadu</p></div></div></div></div>';
    var f = document.getElementById('form-masuk');
    f.querySelector('.lihat').onclick = function () { var p = f.pin; p.type = p.type === 'password' ? 'text' : 'password'; };
    document.getElementById('lupa').onclick = function (e) { e.preventDefault(); UI.modal({ judul: 'Lupa PIN', isi: '<p>PIN hanya bisa direset oleh <b>Admin</b> dari menu <b>Pengaturan → Pengguna → Reset PIN</b>. Hubungi admin perusahaan Anda.</p><p class="muted">Admin yang lupa PIN dapat masuk memakai <b>akses darurat</b> (nama pengguna <code>darurat</code>) yang tercatat saat instalasi.</p>' }); };
    f.onsubmit = function (e) {
      e.preventDefault(); var d = dataForm(f), btn = f.querySelector('[type=submit]'), g = document.getElementById('galat-masuk'); g.textContent = '';
      if (!d.username || !d.pin) { g.textContent = 'Isi nama pengguna dan PIN.'; return; }
      UI.sibuk(btn, function () { return App.masuk(d.username, d.pin); }).then(App.masukShell, function (er) { g.textContent = er.message; f.pin.value = ''; f.pin.focus(); });
    };
    setTimeout(function () { f.username.focus(); }, 50);
  },
  /** Login → boot → data halaman awal dalam SATU panggilan (_sesudah). */
  masuk: function (u, pin) {
    Data.hapusSemua();
    return T('auth.login', { username: u, pin: pin }, { lengkap: true, sesudah: [['auth.boot', {}], ['dash.data', {}], ['progres.form', { proyek_id: '@pertama' }]] }).then(function (res) {
      Sesi.simpan(res.data.token, res.data.me);
      var boot = res.sesudah && res.sesudah[0];
      if (!boot || !boot.ok) return Sesi.muatBoot();
      Sesi.terapkanBoot(boot.data);
      var d = res.sesudah[1]; if (d && d.ok) Data.c[Data.kunci('dash.data', {})] = { d: d.data, t: Date.now(), h: hashData(d.data) };
      var f = res.sesudah[2]; if (f && f.ok && boot.data.proyek.length) Data.c[Data.kunci('progres.form', { proyek_id: boot.data.proyek[0].id })] = { d: f.data, t: Date.now(), h: hashData(f.data) };
      if (location.hash.replace(/^#\/?/, '').split('?')[0] === '') history.replaceState(null, '', '#/' + App.halamanAwal());
      return boot.data;
    });
  },
  keluar: function () { Sesi.hapus(); location.hash = ''; App.layarMasuk(); },
  ilustrasi: function () {
    return '<svg viewBox="0 0 460 300" class="grafik" role="img" aria-label="Ilustrasi laptop dan gedung"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1E6FD0"/><stop offset="1" stop-color="#0D4EA6"/></linearGradient></defs>' +
      '<rect x="0" y="0" width="460" height="300" rx="12" fill="#EEF3F9"/><g opacity=".5" fill="#C9D6EE">' + Array.from({ length: 40 }, function (_, i) { return '<circle cx="' + (20 + (i % 8) * 8) + '" cy="' + (240 + Math.floor(i / 8) * 8) + '" r="1.6"/>'; }).join('') + '</g>' +
      '<g transform="translate(40 60)"><rect x="0" y="0" width="250" height="160" rx="10" fill="#0F1E3D"/><rect x="8" y="8" width="234" height="144" rx="4" fill="#fff"/><rect x="8" y="8" width="40" height="144" fill="#0A2F6B"/>' +
      '<rect x="56" y="16" width="40" height="18" rx="3" fill="#D32F2F"/><rect x="100" y="16" width="40" height="18" rx="3" fill="#0D4EA6"/><rect x="144" y="16" width="40" height="18" rx="3" fill="#1E6FD0"/><rect x="188" y="16" width="46" height="18" rx="3" fill="#6B7280"/>' +
      '<polyline points="58,110 90,98 122,82 154,70 186,54 230,46" fill="none" stroke="#0D4EA6" stroke-width="3"/><polyline points="58,112 90,104 122,92 154,84 186,74" fill="none" stroke="#D32F2F" stroke-width="3"/>' +
      '<rect x="56" y="122" width="178" height="6" rx="3" fill="#DCE8FA"/><rect x="56" y="134" width="120" height="6" rx="3" fill="#DCE8FA"/><path d="M-20 160h290l-18 22H-2z" fill="#B9C6DA"/></g>' +
      '<g transform="translate(320 40)"><rect x="0" y="40" width="90" height="190" fill="url(#lg)"/><rect x="90" y="60" width="30" height="170" fill="#0A2F6B"/>' +
      Array.from({ length: 24 }, function (_, i) { return '<rect x="' + (10 + (i % 3) * 26) + '" y="' + (52 + Math.floor(i / 3) * 22) + '" width="18" height="12" fill="#BFD6F7"/>'; }).join('') +
      '<rect x="-20" y="228" width="160" height="10" rx="3" fill="#1B7F3B" opacity=".8"/><path d="M40 0v40M20 12h50" stroke="#B45309" stroke-width="4"/></g></svg>';
  }
};

/* ------------- Antrean laporan luring (sinyal lemah di lapangan) ------------- */
var Antrean = {
  kunci: function () { return 'antre_progres_' + (Sesi.uid || 'x'); },
  daftar: function () { try { return JSON.parse(localStorage.getItem(this.kunci()) || '[]'); } catch (e) { return []; } },
  simpan: function (d) { try { localStorage.setItem(this.kunci(), JSON.stringify(d)); } catch (e) { UI.toast('Memori HP penuh — foto laporan luring tidak bisa disimpan.', 'bad'); } },
  tambah: function (lap) { var d = this.daftar(); d.push(lap); this.simpan(d); },
  sedang: false,
  kirimSemua: function () {
    var self = this; if (self.sedang || !Sesi.me || navigator.onLine === false) return Promise.resolve();
    var d = self.daftar(); if (!d.length) return Promise.resolve();
    self.sedang = true; var terkirim = 0;
    return d.reduce(function (p, lap) {
      return p.then(function () {
        return T('progres.lapor', lap, { diam: true }).then(function () { terkirim++; self.simpan(self.daftar().filter(function (x) { return x.offline_id !== lap.offline_id; })); },
          function (er) { if (er.code !== 'JARINGAN') { self.simpan(self.daftar().filter(function (x) { return x.offline_id !== lap.offline_id; })); UI.toast('Laporan tersimpan ditolak: ' + er.message, 'bad'); } });
      });
    }, Promise.resolve()).finally(function () { self.sedang = false; if (terkirim) { UI.toast(terkirim + ' laporan yang tersimpan di HP sudah terkirim.', 'ok'); Router.muatUlang(); } });
  }
};
document.addEventListener('DOMContentLoaded', App.mulai);
