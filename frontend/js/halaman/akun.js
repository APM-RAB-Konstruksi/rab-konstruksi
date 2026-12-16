/* Akun — profil, ganti PIN, keluar dari semua perangkat, pasang aplikasi (PWA), laporan luring yang tertunda. */
'use strict';
Router.daftar('akun', {
  judul: 'Akun', kerangka: 'hp',
  render: function (ctx) {
    var me = Sesi.me, antre = Antrean.daftar().length, standalone = window.matchMedia('(display-mode: standalone)').matches;
    ctx.el.innerHTML = '<div class="grid g2" style="align-items:start;max-width:980px">' +
      '<div class="grid" style="gap:20px"><div class="kartu"><div class="baris" style="gap:16px;flex-wrap:nowrap"><span class="kotak tint-biru" style="width:64px;height:64px;border-radius:50%;display:grid;place-items:center;font-size:22px;font-weight:700">' + esc((me.nama || '?').split(' ').map(function (x) { return x[0]; }).slice(0, 2).join('').toUpperCase()) + '</span>' +
        '<div><h2>' + esc(me.nama) + '</h2><div class="muted">@' + esc(me.username) + ' · ' + esc(Shell.namaPeran(me.peran)) + '</div></div></div>' +
        '<div class="grid" style="gap:8px;margin-top:16px;font-size:14px"><div class="baris" style="justify-content:space-between"><span class="muted">WhatsApp</span><b style="font-weight:500">' + esc(me.hp || '-') + '</b></div><div class="baris" style="justify-content:space-between"><span class="muted">Email</span><b style="font-weight:500">' + esc(me.email || '-') + '</b></div>' +
        '<div class="baris" style="justify-content:space-between"><span class="muted">Usaha</span><b style="font-weight:500">' + esc((Sesi.boot.usaha || {}).nama || '-') + '</b></div><div class="baris" style="justify-content:space-between"><span class="muted">Versi aplikasi</span><b style="font-weight:500">' + esc(Sesi.boot.versi || '') + '</b></div></div>' +
        (me.darurat ? '<div class="spanduk amber" style="margin-top:14px">' + ik('triangle-alert') + '<div>Anda masuk dengan <b>akses darurat</b>. Buat akun Admin biasa di Pengaturan → Pengguna, lalu jangan pakai akses ini sehari-hari.</div></div>' : '') + '</div>' +
        '<div class="kartu"><h2 style="margin-bottom:12px">Aplikasi di HP/laptop</h2>' + (standalone ? '<div class="spanduk hijau">' + ik('circle-check') + '<div>Aplikasi sudah terpasang.</div></div>' :
          App.pasangPwa ? '<p class="muted" style="margin-top:0">Pasang agar bisa dibuka dari layar utama seperti aplikasi biasa.</p><button class="btn utama penuh" data-aksi="pasang">' + ik('smartphone') + 'Pasang aplikasi</button>'
          : '<p class="muted" style="margin:0">Di Android/Chrome: menu ⋮ → <b>Tambahkan ke layar utama</b>. Di iPhone (Safari): tombol Bagikan → <b>Tambah ke Layar Utama</b>.</p>') +
          (antre ? '<div class="spanduk amber" style="margin-top:14px">' + ik('cloud-off') + '<div><b>' + antre + ' laporan lapangan</b> menunggu sinyal untuk dikirim.</div><div class="aksi"><button class="btn amber" data-aksi="kirim-antre">Kirim sekarang</button></div></div>' : '') + '</div></div>' +
      '<div class="grid" style="gap:20px"><form class="kartu grid" id="f-pin" style="gap:14px"><h2>Ganti PIN</h2>' + (me.darurat ? '<p class="muted" style="margin:0">Akses darurat diatur lewat fungsi <code>resetAksesDarurat()</code> di editor Apps Script.</p>' :
          isian('lama', 'PIN lama', inp('lama', '', { type: 'password', attr: ' inputmode="numeric" maxlength="6" autocomplete="current-password" required' })) +
          isian('baru', 'PIN baru (6 angka)', inp('baru', '', { type: 'password', attr: ' inputmode="numeric" maxlength="6" pattern="\\d{6}" autocomplete="new-password" required' })) +
          isian('ulang', 'Ulangi PIN baru', inp('ulang', '', { type: 'password', attr: ' inputmode="numeric" maxlength="6" autocomplete="new-password" required' })) + '<button class="btn utama" type="submit">' + ik('key-round') + 'Simpan PIN</button>') + '</form>' +
        '<div class="kartu"><h2>Keamanan</h2><p class="muted">HP hilang atau pernah masuk di komputer orang lain? Keluarkan semua perangkat; Anda perlu masuk lagi di perangkat ini.</p><button class="btn bahaya" data-aksi="keluar-semua">' + ik('log-out') + 'Keluar dari semua perangkat</button>' +
          '<button class="btn hantu" style="margin-left:8px" data-aksi="keluar">' + ik('log-out') + 'Keluar</button></div></div></div>';
    ctx.on('submit', '#f-pin', function (e, f) {
      e.preventDefault(); var v = dataForm(f);
      if (v.baru !== v.ulang) { UI.galatForm(f, { fields: { ulang: 'PIN tidak sama.' } }); return; }
      UI.sibuk(f.querySelector('[type=submit]'), function () { return T('auth.gantiPin', { lama: v.lama, baru: v.baru }, { lengkap: true }).then(function (r) { f.reset(); UI.galatForm(f, null); UI.toast(r.pesan, 'ok'); }, function (er) { UI.galatForm(f, er); UI.toast(er.message, 'bad'); }); });
    });
    ctx.aksi('pasang', function () { if (App.pasangPwa) App.pasangPwa(); });
    ctx.aksi('kirim-antre', function (b) { UI.sibuk(b, function () { return Antrean.kirimSemua().then(function () { Router.tampilkan({ diam: true }); }); }); });
    ctx.aksi('keluar', function () { App.keluar(); });
    ctx.aksi('keluar-semua', function (b) {
      UI.konfirmasi('Keluar dari <b>semua perangkat</b>, termasuk yang ini?', { bahaya: true, ok: 'Keluar semua' }).then(function (y) {
        if (y) UI.sibuk(b, function () { return T('auth.keluarSemua', {}).then(function () { UI.toast('Semua sesi diakhiri.', 'ok'); App.keluar(); }, function (er) { UI.toast(er.message, 'bad'); }); });
      });
    });
  }
});
