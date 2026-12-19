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
  },  sudahSambutan: false,

  layarSambutan: function () {
    var u = {}; try { u = JSON.parse(localStorage.getItem('rab_usaha') || '{}'); } catch (e) { }
    var app = document.getElementById('app'); app.className = '';
    app.innerHTML =
      '<div class="fixed inset-0 z-50 overflow-y-auto bg-gradient-to-br from-[#06152D] via-[#0A2F6B] to-[#155CB9] text-white flex items-center justify-center p-4">' +
        '<div class="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-sky-400/15 blur-3xl pointer-events-none"></div>' +
        '<div class="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-blue-500/20 blur-3xl pointer-events-none"></div>' +
        '<div class="animasi-sambutan relative z-10 w-full max-w-md bg-[#091C3E]/85 border border-sky-400/30 backdrop-blur-md rounded-2xl p-6 sm:p-8 shadow-2xl text-center">' +
          '<div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 mb-4">' +
            '<span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>' +
            '<span class="text-[11px] font-semibold tracking-wider text-sky-200 uppercase">' + esc(u.nama || 'PT Konstruksi Jaya') + '</span>' +
          '</div>' +
          '<div class="relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-[#06152D] border border-sky-400/30 shadow-inner mb-5">' +
            '<img src="./ikon/bim-5d.png" alt="5D BIM" class="w-full h-full object-cover" onerror="if(!this.dataset.t){this.dataset.t=1;this.src=\'./ikon/bim-5d.jpg\';}else if(this.dataset.t==1){this.dataset.t=2;this.src=\'./bim-5d.png\';}"/>' +
            '<div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06152D]/90 via-transparent to-transparent"></div>' +
            '<div class="pointer-events-none absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-sky-400 to-transparent shadow-[0_0_12px_#38bdf8] garis-scan-5d"></div>' +
            '<div class="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px]">' +
              '<span class="text-sky-200 font-medium">3D Struktur • 4D Jadwal • 5D Biaya</span>' +
              '<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-400/30">SIAP</span>' +
            '</div>' +
          '</div>' +
          '<h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">' + NAMA_APP + '</h1>' +
          '<p class="mt-2 text-xs sm:text-sm text-sky-100/80 leading-relaxed">Platform Terpadu Rencana Anggaran Biaya, Kurva S, Tender &amp; Monitoring Progres Lapangan.</p>' +
          '<div class="mt-6 space-y-2.5">' +
            '<button id="btn-mulai-app" type="button" class="w-full h-11 px-6 bg-tertiary-container hover:bg-tertiary active:scale-[0.98] text-white font-semibold text-sm rounded-xl shadow-lg shadow-tertiary-container/40 transition-all flex items-center justify-center gap-2">' +
              '<span>Masuk ke Sistem</span>' + ik('arrow-right') +
            '</button>' +
            '<p class="text-[11px] text-sky-300/70" id="status-sambutan">Memuat modul proyek &amp; sinkronisasi siap...</p>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('btn-mulai-app').onclick = function () {
      App.sudahSambutan = true;
      App.layarMasuk();
    };
  },
  layarMasuk: function (pesan) {
    if (!pesan && !App.sudahSambutan) { App.layarSambutan(); return; }
    var u = {}; try { u = JSON.parse(localStorage.getItem('rab_usaha') || '{}'); } catch (e) { }
    var app = document.getElementById('app'); app.className = '';
            app.innerHTML =
      '<div style="position:fixed;inset:0;z-index:50;overflow-y:auto;background:#EEF3F9;display:flex;align-items:center;justify-content:center;padding:16px">' +
        '<div style="display:block;width:100%;max-width:420px;background:#FFFFFF;border-radius:16px;box-shadow:0 10px 25px rgba(15,30,61,0.1);border:1px solid #DDE5F0;overflow:hidden">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:#F1F3FF;border-bottom:1px solid #DDE5F0">' +
            '<div style="display:flex;align-items:center;gap:10px">' +
              '<div style="width:32px;height:32px;border-radius:8px;background:#0D4EA6;display:flex;align-items:center;justify-content:center;color:#FFFFFF">' + ik('building-2') + '</div>' +
              '<div>' +
                '<p style="margin:0;font-size:13px;font-weight:700;color:#0F1E3D;line-height:1.2">' + esc(u.nama || 'PT Konstruksi Jaya') + '</p>' +
                '<p style="margin:2px 0 0;font-size:11px;color:#5B6882;line-height:1.2">RAB Konstruksi</p>' +
              '</div>' +
            '</div>' +
            '<button type="button" id="btn-kembali-sambutan" style="background:#D8E2FF;color:#00387E;border:none;border-radius:999px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer">Info 5D</button>' +
          '</div>' +
          '<div style="padding:14px">' +
            '<div style="border-radius:12px;background:linear-gradient(135deg,#0D4EA6 0%,#155CB9 50%,#0A2F6B 100%);padding:22px 20px;color:#FFFFFF;box-shadow:0 8px 20px rgba(13,78,166,0.25)">' +
              '<div style="margin-bottom:20px">' +
                '<h1 style="margin:0;font-size:20px;font-weight:700;color:#FFFFFF;line-height:1.3">Selamat datang di ' + NAMA_APP + '</h1>' +
                '<p style="margin:4px 0 0;font-size:13px;color:#D8E2FF">Semoga hari Anda produktif</p>' +
              '</div>' +
              '<form id="form-masuk" novalidate style="display:flex;flex-direction:column;gap:14px">' +
                '<div>' +
                  '<label style="display:block;font-size:12px;font-weight:600;color:#FFFFFF;margin-bottom:6px" for="f-username">Nama Pengguna</label>' +
                  '<div style="position:relative">' +
                    '<span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#5B6882;display:flex">' + ik('user') + '</span>' +
                    '<input autocomplete="username" autocapitalize="none" id="f-username" name="username" placeholder="Masukkan nama pengguna" required type="text" style="width:100%;height:44px;padding:0 12px 0 38px;background:#FFFFFF;color:#0F1E3D;border-radius:8px;border:1px solid #DDE5F0;font-size:14px;box-sizing:border-box"/>' +
                  '</div>' +
                '</div>' +
                '<div>' +
                  '<label style="display:block;font-size:12px;font-weight:600;color:#FFFFFF;margin-bottom:6px" for="f-pin">PIN</label>' +
                  '<div style="position:relative">' +
                    '<span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#D8E2FF;display:flex">' + ik('lock') + '</span>' +
                    '<input autocomplete="current-password" id="f-pin" inputmode="numeric" name="pin" placeholder="••••••" required type="password" style="width:100%;height:44px;padding:0 40px 0 38px;background:rgba(255,255,255,0.08);color:#FFFFFF;border-radius:8px;border:1px solid rgba(216,226,255,0.5);font-size:14px;box-sizing:border-box"/>' +
                    '<button aria-label="Tampilkan PIN" class="lihat" type="button" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:none;color:#D8E2FF;display:flex;cursor:pointer">' + ik('eye') + '</button>' +
                  '</div>' +
                '</div>' +
                '<div id="galat-masuk" role="alert" style="font-size:12px;color:#FFDAD6;min-height:16px">' + esc(pesan || '') + '</div>' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:2px">' +
                  '<button type="submit" style="flex:1;height:44px;padding:0 18px;background:#A60414;color:#FFFFFF;border:none;border-radius:8px;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;box-shadow:0 4px 12px rgba(166,4,20,0.4)"><span>Masuk</span>' + ik('arrow-right') + '</button>' +
                  '<a href="#" id="lupa" style="font-size:12px;font-weight:600;color:#D8E2FF;text-decoration:none;white-space:nowrap;padding:8px 4px">Lupa PIN?</a>' +
                '</div>' +
              '</form>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var btnKembali = document.getElementById('btn-kembali-sambutan');
    if (btnKembali) btnKembali.onclick = function () { App.sudahSambutan = false; App.layarSambutan(); };



    var f = document.getElementById('form-masuk');
    f.querySelector('.lihat').onclick = function () { var p = f.pin; p.type = p.type === 'password' ? 'text' : 'password'; };
    document.getElementById('lupa').onclick = function (e) {
      e.preventDefault();
      UI.modal({ judul: 'Lupa PIN', isi: '<p>PIN hanya bisa direset oleh <b>Admin</b> dari menu <b>Pengaturan → Pengguna → Reset PIN</b>.</p>' });
    };
    f.onsubmit = function (e) {
      e.preventDefault();
      var d = dataForm(f), btn = f.querySelector('[type=submit]'), g = document.getElementById('galat-masuk');
      g.textContent = '';
      if (!d.username || !d.pin) { g.textContent = 'Isi nama pengguna dan PIN.'; return; }
      UI.sibuk(btn, function () { return App.masuk(d.username, d.pin); }).then(App.masukShell, function (er) { g.textContent = er.message; f.pin.value = ''; f.pin.focus(); });
    };

          var wadah = document.getElementById('wadah-gedung-3d');
    if (wadah) {
      wadah.className = 'relative w-full aspect-square sm:aspect-[4/3] rounded-xl overflow-hidden bg-[#0B1324] border border-secondary/40 shadow-lg select-none';
      wadah.innerHTML =
        '<img src="./ikon/bim-5d.png" alt="Live 5D BIM Konstruksi" class="w-full h-full object-cover transition-transform duration-300" id="img-bim-5d" onerror="if(!this.dataset.t){this.dataset.t=1;this.src=\'./ikon/bim-5d.jpg\';}else if(this.dataset.t==1){this.dataset.t=2;this.src=\'./bim-5d.png\';}/>' +
        '<div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06152D]/80 via-transparent to-transparent"></div>' +
        '<div class="pointer-events-none absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-sky-400 to-transparent shadow-[0_0_12px_#38bdf8] garis-scan-5d"></div>' +
        '<div class="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#06152D]/80 border border-sky-400/40 backdrop-blur-sm">' +
          '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>' +
          '<span class="text-[10px] font-semibold text-sky-200">LIVE 5D BIM</span>' +
        '</div>' +
        '<div class="kartu-melayang-5d absolute top-2 right-2 px-2 py-1 rounded-lg bg-[#0A2F6B]/85 border border-sky-400/40 backdrop-blur-sm text-right">' +
          '<div class="text-[9px] text-sky-300 leading-tight">BIAYA (5D)</div>' +
          '<div class="text-[11px] font-bold text-white leading-tight" id="live-biaya-5d">Rp 211,1 Jt</div>' +
        '</div>' +
        '<div class="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 rounded-lg bg-[#06152D]/80 border border-sky-400/30 backdrop-blur-sm flex items-center justify-between gap-2">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex justify-between text-[10px] text-sky-200 mb-1">' +
              '<span class="truncate">Progres 4D</span>' +
              '<span class="font-bold text-amber-400 ml-1" id="live-persen-4d">68%</span>' +
            '</div>' +
            '<div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">' +
              '<div id="live-bar-4d" class="h-full bg-gradient-to-r from-sky-400 to-amber-400 transition-all duration-500" style="width:68%"></div>' +
            '</div>' +
          '</div>' +
          '<svg width="48" height="20" viewBox="0 0 64 24" class="shrink-0">' +
            '<path d="M2 22 C 18 21, 28 10, 44 7 C 52 5, 58 3, 62 2" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round" class="kurva-live-5d"/>' +
          '</svg>' +
        '</div>';

      if (wadah.nextElementSibling) {
        wadah.nextElementSibling.textContent = 'Simulasi 3D Struktur, 4D Jadwal & 5D Biaya Real-Time';
      }

      var img5d = document.getElementById('img-bim-5d');
      wadah.onpointermove = function (e) {
        var r = wadah.getBoundingClientRect();
        var dx = ((e.clientX - r.left) / r.width - 0.5) * -10;
        var dy = ((e.clientY - r.top) / r.height - 0.5) * -10;
        img5d.style.transform = 'scale(1.08) translate(' + dx + 'px, ' + dy + 'px)';
      };
      wadah.onpointerleave = function () { img5d.style.transform = 'scale(1)'; };

      var langkah = 0;
      var timer5d = setInterval(function () {
        if (!document.getElementById('wadah-gedung-3d')) { clearInterval(timer5d); return; }
        langkah = (langkah + 1) % 4;
        var data = [
          { p: '35,3%', b: 'Rp 74,5 Jt' },
          { p: '58,0%', b: 'Rp 122,4 Jt' },
          { p: '82,5%', b: 'Rp 174,1 Jt' },
          { p: '100%', b: 'Rp 211,1 Jt' }
        ][langkah];
        var elP = document.getElementById('live-persen-4d');
        var elB = document.getElementById('live-biaya-5d');
        var elBar = document.getElementById('live-bar-4d');
        if (elP) elP.textContent = data.p;
        if (elB) elB.textContent = data.b;
        if (elBar) elBar.style.width = data.p;
      }, 2200);
    }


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
