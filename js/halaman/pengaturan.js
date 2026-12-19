/* Pengaturan (Admin) — Pengguna & akses proyek · Perusahaan & standar RAB · Notifikasi WA/Email + CRM + Blast · Penyedia AI · Log aktivitas. */
'use strict';
var TAB_SET = [['pengguna', 'Pengguna', 'users'], ['perusahaan', 'Perusahaan & RAB', 'building-2'], ['notif', 'Notifikasi & CRM', 'bell'], ['ai', 'Penyedia AI', 'sparkles'], ['log', 'Log aktivitas', 'history']];
var PERAN_OPSI = [['ADMIN', 'Admin/Pemilik'], ['ESTIMATOR', 'Estimator'], ['PENGAWAS', 'Pengawas/Mandor'], ['KLIEN', 'Klien']];
Router.daftar('pengaturan', {
  judul: 'Pengaturan', kerangka: 'tabel',
  muat: function (q) {
    var t = q.tab || 'pengguna';
    return t === 'pengguna' ? [['user.list', {}]] : t === 'perusahaan' ? [['set.get', {}]] : t === 'notif' ? [['notif.matriks', {}], ['crm.list', {}], ['blast.list', {}]] : t === 'log' ? [['log.list', { cari: (HST.pengaturan || {}).cari || '' }]] : [];
  },
  render: function (ctx) {
    var tab = ctx.q.tab || 'pengguna', def = this;
    var kepala = '<div class="tab-baris" role="tablist">' + TAB_SET.map(function (t) { return '<a role="tab" href="#/pengaturan?tab=' + t[0] + '" class="' + (t[0] === tab ? 'aktif' : '') + '">' + ik(t[2]) + t[1] + '</a>'; }).join('') + '</div>';
    if (tab === 'ai') { ctx.el.innerHTML = kepala + '<div id="panel-ai"></div>'; ctx.nanti(function () { pasangAi(ctx.el.querySelector('#panel-ai')); }); return; }
    return Promise.all(def.muat(ctx.q).map(function (x) { return Q(x[0], x[1]); })).then(function (h) {
      if (ctx.basi()) return;
      ctx.el.innerHTML = kepala + '<div id="isi-set"></div>';
      var el = ctx.el.querySelector('#isi-set');
      ({ pengguna: setPengguna, perusahaan: setPerusahaan, notif: setNotif, log: setLog })[tab](ctx, el, h);
    });
  }
});

function tampilPin(nama, pin) {
  UI.modal({ judul: 'PIN untuk ' + nama, isi: '<p>Berikan PIN ini <b>langsung</b> kepada pengguna (jangan lewat grup). PIN hanya tampil sekali dan tidak disimpan dalam bentuk terbaca.</p>' +
    '<div style="font-size:36px;font-weight:700;letter-spacing:.3em;text-align:center;padding:18px;background:var(--biru-tint);border-radius:12px;color:var(--biru)" class="angka">' + esc(pin) + '</div><p class="muted" style="font-size:13px">Pengguna bisa mengganti PIN di menu Akun.</p>',
    kaki: '<button class="btn" data-salin-pin>' + ik('copy') + 'Salin</button><button class="btn utama" data-tutup>Selesai</button>' }).el.querySelector('[data-salin-pin]').onclick = function () { navigator.clipboard.writeText(pin).then(function () { UI.toast('PIN disalin.', 'ok'); }); };
}
function setPengguna(ctx, el, h) {
  var daftar = h[0], proyek = Sesi.boot.proyek || [];
  el.innerHTML = '<div class="kartu rapat"><div class="kepala-kartu" style="padding:20px 22px 0"><div class="tumbuh"><h2>Pengguna</h2><p class="sub">Admin & Estimator melihat semua proyek; Pengawas & Klien hanya proyek yang ditugaskan.</p></div><button class="btn utama" data-aksi="tambah">' + ik('user-plus') + 'Tambah pengguna</button></div>' +
    '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Peran</th><th>Kontak</th><th>Proyek</th><th>Login terakhir</th><th>Status</th><th></th></tr></thead><tbody>' +
    daftar.map(function (u) { return '<tr><td><b style="font-weight:500">' + esc(u.nama) + '</b><div class="muted" style="font-size:13px">@' + esc(u.username) + '</div></td><td>' + esc(Shell.namaPeran(u.peran)) + '</td><td style="font-size:13px">' + esc(u.hp || '-') + '<div class="muted">' + esc(u.email || '') + '</div></td>' +
      '<td style="font-size:13px">' + (u.peran === 'ADMIN' || u.peran === 'ESTIMATOR' ? '<span class="muted">Semua</span>' : u.proyek_ids.length ? u.proyek_ids.map(function (id) { var p = proyek.filter(function (x) { return x.id === id; })[0]; return esc(p ? p.kode : id); }).join(', ') : '<span class="lencana amber">Belum ada</span>') + '</td>' +
      '<td style="font-size:13px">' + (u.login ? tglId(u.login) : '-') + '</td><td>' + lencana(u.status) + '</td><td class="n"><button class="btn kecil hantu" data-ubah="' + esc(u.id) + '">' + ik('pencil') + 'Ubah</button><button class="btn kecil hantu" data-reset="' + esc(u.id) + '">' + ik('key-round') + 'Reset PIN</button>' +
      (u.id !== Sesi.me.id ? '<button class="btn kecil hantu" data-status="' + esc(u.id) + '">' + (u.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan') + '</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  var form = function (u) {
    u = u || { peran: 'PENGAWAS', proyek_ids: [] };
    var m = UI.modal({ judul: u.id ? 'Ubah ' + u.nama : 'Tambah pengguna', isi: '<form id="f-user" class="grid" style="gap:14px">' + isian('nama', 'Nama lengkap', inp('nama', u.nama, { attr: ' required' })) +
      (u.id ? '' : isian('username', 'Nama pengguna (untuk masuk)', inp('username', '', { attr: ' required autocapitalize="off" pattern="[a-z0-9._\\-]{3,30}"' }), 'Huruf kecil, angka, titik. PIN 6 angka dibuat otomatis.')) +
      isian('peran', 'Peran', pilihan('peran', PERAN_OPSI, u.peran)) + '<div class="grid g2">' + isian('hp', 'No. WhatsApp', inp('hp', u.hp, { type: 'tel' })) + isian('email', 'Email', inp('email', u.email, { type: 'email' })) + '</div>' +
      '<div class="isian" data-proyek><span class="lbl">Proyek yang ditugaskan</span><div class="grid" style="gap:6px;max-height:200px;overflow:auto">' + (proyek.length ? proyek.map(function (p) { return '<label class="baris" style="gap:8px"><input type="checkbox" name="pj" value="' + esc(p.id) + '"' + (u.proyek_ids.indexOf(p.id) > -1 ? ' checked' : '') + '>' + esc(p.kode + ' — ' + p.nama) + '</label>'; }).join('') : '<span class="muted">Belum ada proyek.</span>') + '</div></div></form>',
      kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" type="submit" form="f-user">Simpan</button>' });
    var f = m.el.querySelector('form'), atur = function () { m.el.querySelector('[data-proyek]').hidden = /ADMIN|ESTIMATOR/.test(f.peran.value); };
    f.peran.onchange = atur; atur();
    f.onsubmit = function (e) {
      e.preventDefault(); var v = dataForm(f); v.proyek_ids = [].map.call(f.querySelectorAll('[name=pj]:checked'), function (x) { return x.value; }); v.id = u.id || ''; delete v.pj;
      UI.sibuk(m.el.querySelector('[type=submit]'), function () { return tulis('user.simpan', v, { form: f }).then(function (r) { m.tutup(); if (r && r.pin) tampilPin(v.nama, r.pin); }, function () { }); });
    };
  };
  ctx.aksi('tambah', function () { form(null); });
  ctx.on('click', '[data-ubah]', function (e, t) { form(daftar.filter(function (u) { return u.id === t.getAttribute('data-ubah'); })[0]); });
  ctx.on('click', '[data-reset]', function (e, t) {
    var u = daftar.filter(function (x) { return x.id === t.getAttribute('data-reset'); })[0];
    UI.konfirmasi('Buat PIN baru untuk <b>' + esc(u.nama) + '</b>? Pengguna ini akan keluar dari semua perangkat.', { ok: 'Buat PIN baru' }).then(function (y) { if (y) tulis('user.resetPin', { id: u.id }).then(function (r) { tampilPin(u.nama, r.pin); }, function () { }); });
  });
  ctx.on('click', '[data-status]', function (e, t) {
    var u = daftar.filter(function (x) { return x.id === t.getAttribute('data-status'); })[0], baru = u.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    UI.konfirmasi((baru === 'Nonaktif' ? 'Nonaktifkan' : 'Aktifkan') + ' akun <b>' + esc(u.nama) + '</b>?', { bahaya: baru === 'Nonaktif' }).then(function (y) { if (y) tulis('user.status', { id: u.id, status: baru }).catch(function () { }); });
  });
}

var KELOMPOK_SET = [['Perusahaan & dokumen', /^(NAMA_USAHA|ALAMAT_USAHA|LOGO_URL|KOTA_TTD|PENANDATANGAN|JABATAN_TTD|APP_URL)$/], ['Standar RAB & tender', /^(OH_|PPN|BATAS|WILAYAH|DEVIASI)/], ['Lainnya', /.*/]];
function setPerusahaan(ctx, el, h) {
  var d = h[0], dipakai = {}, grup = KELOMPOK_SET.map(function (k) { var s = d.setting.filter(function (x) { if (dipakai[x.kunci] || !k[1].test(x.kunci) || /^(NOTIF_|BLAST_)/.test(x.kunci)) return false; dipakai[x.kunci] = 1; return true; }); return [k[0], s]; });
  el.innerHTML = '<form id="f-set" class="grid" style="gap:20px">' + grup.filter(function (g) { return g[1].length; }).map(function (g) {
    return '<div class="kartu"><h2 style="margin-bottom:16px">' + g[0] + '</h2><div class="grid g2" style="gap:14px">' + g[1].map(function (s) { return isian(s.kunci, s.ket || s.kunci, inp(s.kunci, s.nilai, { attr: /^(OH_|PPN|BATAS|DEVIASI)/.test(s.kunci) ? ' inputmode="decimal"' : '' }), s.kunci); }).join('') + '</div></div>';
  }).join('') + '<div class="baris" style="justify-content:flex-end"><button class="btn utama" type="submit">' + ik('save') + 'Simpan pengaturan</button></div></form>' +
    '<div class="kartu" style="margin-top:20px"><h2>Kunci & token rahasia</h2><p class="sub" style="margin-bottom:14px">Disimpan di Script Properties, tidak di spreadsheet. Hanya tampil tersamar.</p>' +
    d.rahasia.map(function (r) { return '<div class="baris" style="padding:10px 0;border-top:1px solid var(--garis)"><b class="tumbuh" style="font-weight:500">' + esc(r.kunci) + '</b>' + (r.ada ? '<span class="kunci-samar">' + esc(r.samar) + '</span>' : '<span class="lencana amber">Belum diisi</span>') + '<input class="input" type="password" autocomplete="off" style="max-width:260px" data-rahasia="' + esc(r.kunci) + '" placeholder="Tempel nilai baru" aria-label="' + esc(r.kunci) + '"><button class="btn kecil biru" data-simpan-rahasia="' + esc(r.kunci) + '">Simpan</button>' + (r.ada ? '<button class="btn kecil hantu" data-hapus-rahasia="' + esc(r.kunci) + '">Hapus</button>' : '') + '</div>'; }).join('') + '</div>';
  ctx.on('submit', '#f-set', function (e, f) {
    e.preventDefault(); var v = dataForm(f);
    UI.sibuk(f.querySelector('[type=submit]'), function () { return tulis('set.simpan', { nilai: v }, { form: f, sesudah: [['set.get', {}], ['auth.boot', {}]] }).then(function () { return Sesi.muatBoot(); }, function () { }); });
  });
  var simpanR = function (k, nilai, b) { return UI.sibuk(b, function () { return T('rahasia.simpan', { kunci: k, nilai: nilai }, { lengkap: true }).then(function (r) { UI.toast(r.pesan, 'ok'); Router.muatUlang(); }, function (er) { UI.toast(er.message, 'bad'); }); }); };
  ctx.on('click', '[data-simpan-rahasia]', function (e, b) { var k = b.getAttribute('data-simpan-rahasia'), i = el.querySelector('[data-rahasia="' + k + '"]'); if (!i.value.trim()) { UI.toast('Tempel nilainya dulu.', 'warn'); return; } simpanR(k, i.value.trim(), b); i.value = ''; });
  ctx.on('click', '[data-hapus-rahasia]', function (e, b) { var k = b.getAttribute('data-hapus-rahasia'); UI.konfirmasi('Hapus ' + esc(k) + '?', { bahaya: true, ok: 'Hapus' }).then(function (y) { if (y) simpanR(k, '__HAPUS__', b); }); });
}

function setNotif(ctx, el, h) {
  var n = h[0], kontak = h[1], blast = h[2], st = ctx.st, segmen = Object.keys(kontak.reduce(function (o, k) { o[k.segmen] = 1; return o; }, {}));
  var sub = st.sub || 'kanal';
  el.innerHTML = '<div class="seg" style="margin-bottom:20px">' + [['kanal', 'Kanal & kejadian'], ['crm', 'CRM kontak (' + kontak.length + ')'], ['blast', 'Blast WA']].map(function (x) { return '<button data-sub="' + x[0] + '" class="' + (sub === x[0] ? 'aktif' : '') + '">' + x[1] + '</button>'; }).join('') + '</div><div id="sub-notif"></div>';
  var w = el.querySelector('#sub-notif');
  ctx.on('click', '[data-sub]', function (e, t) { st.sub = t.getAttribute('data-sub'); Router.tampilkan({ diam: true }); });
  if (sub === 'kanal') {
    w.innerHTML = '<div class="grid g2" style="margin-bottom:20px"><div class="kartu"><h2>WhatsApp (Fonnte)</h2><p class="sub" style="margin-bottom:12px">Token dari md.fonnte.com → Device → Token.</p>' +
        '<div class="baris" style="margin-bottom:12px">' + (n.fonnte.ada ? '<span class="kunci-samar">' + esc(n.fonnte.samar) + '</span>' : '<span class="lencana amber">Token belum diisi</span>') + '</div>' +
        '<div class="baris"><input class="input tumbuh" type="password" autocomplete="off" id="f-fonnte" placeholder="Tempel token Fonnte" aria-label="Token Fonnte"><button class="btn biru" data-aksi="fonnte">Simpan</button></div>' +
        '<label class="baris" style="gap:10px;margin-top:16px"><input type="checkbox" id="c-wa"' + (n.wa_aktif ? ' checked' : '') + '> <b style="font-weight:500">Kirim notifikasi WhatsApp</b></label></div>' +
      '<div class="kartu"><h2>Email</h2><p class="sub" style="margin-bottom:12px">Dikirim dari akun Google pemilik skrip (kuota harian Gmail berlaku).</p><label class="baris" style="gap:10px"><input type="checkbox" id="c-email"' + (n.email_aktif ? ' checked' : '') + '> <b style="font-weight:500">Kirim notifikasi email</b></label>' +
        '<div class="baris" style="margin-top:16px"><select class="input" id="u-kanal" style="max-width:110px" aria-label="Kanal uji"><option>WA</option><option>EMAIL</option></select><input class="input tumbuh" id="u-tujuan" placeholder="0812… atau email" aria-label="Tujuan uji"><button class="btn" data-aksi="uji">' + ik('send') + 'Uji</button></div></div></div>' +
      '<div class="kartu rapat"><div class="kepala-kartu" style="padding:20px 22px 0"><div class="tumbuh"><h2>Kejadian yang memicu notifikasi</h2><p class="sub">Notifikasi masuk antrean dan dikirim di latar, tanpa memperlambat aplikasi.</p></div><button class="btn utama" data-aksi="simpan-matriks">' + ik('save') + 'Simpan</button></div>' +
        '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Kejadian</th><th>WhatsApp</th><th>Email</th><th>Di aplikasi</th></tr></thead><tbody>' +
        n.event.map(function (e) { return '<tr data-ev="' + esc(e.id) + '"><td><b style="font-weight:500">' + esc(e.label) + '</b><div class="muted" style="font-size:12.5px;white-space:pre-line">' + esc(e.pesan).slice(0, 140) + '</div></td>' + ['wa', 'email', 'inapp'].map(function (k) { return '<td><input type="checkbox" data-k="' + k + '"' + (e[k] ? ' checked' : '') + ' aria-label="' + k + ' ' + esc(e.label) + '"></td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></div>' +
      '<div class="kartu rapat" style="margin-top:20px"><div class="kepala-kartu" style="padding:20px 22px 0"><h2 class="tumbuh">Antrean terakhir</h2><span class="lencana amber">' + n.antrean.antri + ' antri</span><span class="lencana merah">' + n.antrean.gagal + ' gagal</span></div><div class="tabel-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Kanal</th><th>Tujuan</th><th>Kejadian</th><th>Status</th><th>Respon</th></tr></thead><tbody>' +
        (n.antrean.terakhir.length ? n.antrean.terakhir.map(function (r) { return '<tr><td style="font-size:13px">' + tglId(r.dibuat) + '</td><td>' + esc(r.kanal) + '</td><td>' + esc(r.tujuan) + '</td><td>' + esc(r.event) + '</td><td>' + lencana(r.status) + '</td><td class="muted" style="font-size:12.5px">' + esc(r.respon || '') + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="muted">Belum ada pesan.</td></tr>') + '</tbody></table></div></div>';
    ctx.aksi('fonnte', function (b) { var i = el.querySelector('#f-fonnte'); if (!i.value.trim()) { UI.toast('Tempel token dulu.', 'warn'); return; } UI.sibuk(b, function () { return T('rahasia.simpan', { kunci: 'FONNTE_TOKEN', nilai: i.value.trim() }, { lengkap: true }).then(function (r) { UI.toast(r.pesan, 'ok'); Router.muatUlang(); }, function (er) { UI.toast(er.message, 'bad'); }); }); });
    ctx.aksi('simpan-matriks', function (b) {
      var ev = [].map.call(el.querySelectorAll('[data-ev]'), function (tr) { return { id: tr.getAttribute('data-ev'), wa: tr.querySelector('[data-k=wa]').checked, email: tr.querySelector('[data-k=email]').checked, inapp: tr.querySelector('[data-k=inapp]').checked }; });
      UI.sibuk(b, function () { return tulis('notif.simpanMatriks', { event: ev, wa_aktif: el.querySelector('#c-wa').checked, email_aktif: el.querySelector('#c-email').checked }).catch(function () { }); });
    });
    ctx.aksi('uji', function (b) { UI.sibuk(b, function () { return tulis('notif.uji', { kanal: el.querySelector('#u-kanal').value, tujuan: el.querySelector('#u-tujuan').value }).catch(function () { }); }); });
  } else if (sub === 'crm') {
    var q = (st.cariKontak || '').toLowerCase(), tampil = kontak.filter(function (k) { return !q || (k.nama + ' ' + k.hp + ' ' + k.email + ' ' + k.tag + ' ' + k.segmen).toLowerCase().indexOf(q) > -1; });
    w.innerHTML = '<div class="kartu rapat"><div class="kepala-kartu" style="padding:20px 22px 0;flex-wrap:wrap"><input class="input" style="max-width:280px" id="cari-kontak" placeholder="Cari nama, nomor, tag…" value="' + esc(st.cariKontak || '') + '" aria-label="Cari kontak"><span class="tumbuh"></span>' +
      '<button class="btn" data-aksi="sync">' + ik('refresh-cw') + 'Sinkron dari data</button><button class="btn" data-aksi="cekwa">' + ik('badge-check') + 'Cek nomor WA</button><button class="btn utama" data-aksi="kontak-baru">' + ik('user-plus') + 'Kontak</button></div>' +
      '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Segmen</th><th>WhatsApp</th><th>Email</th><th>Tag</th><th>Pesan</th><th></th></tr></thead><tbody>' +
      (tampil.length ? tampil.slice(0, 300).map(function (k) { return '<tr><td><b style="font-weight:500">' + esc(k.nama) + '</b><div class="muted" style="font-size:12.5px">' + esc(k.sumber) + '</div></td><td>' + esc(k.segmen) + '</td><td>' + esc(k.hp || '-') + (k.status_wa ? '<div>' + lencana(k.status_wa === 'Terdaftar' ? 'Aktif' : 'Gagal', k.status_wa) + '</div>' : '') + '</td><td style="font-size:13px">' + esc(k.email || '-') + '</td><td>' + esc(k.tag || '') + (k.opt_out ? ' <span class="lencana merah">opt-out</span>' : '') + '</td><td class="n">' + k.jumlah_pesan + '</td><td><button class="btn kecil hantu" data-kontak="' + esc(k.id) + '">' + ik('pencil') + '</button></td></tr>'; }).join('')
        : '<tr><td colspan="7">' + kosong('contact', 'Belum ada kontak', 'Tekan "Sinkron dari data" untuk mengambil kontak pengguna & klien proyek.') + '</td></tr>') + '</tbody></table></div></div>';
    ctx.on('input', '#cari-kontak', debounce(function (e, t) { st.cariKontak = t.value; Router.tampilkan({ diam: true }); setTimeout(function () { var c = document.getElementById('cari-kontak'); if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }, 0); }, 250));
    ctx.aksi('sync', function (b) { UI.sibuk(b, function () { return tulis('crm.sync', {}).catch(function () { }); }); });
    ctx.aksi('cekwa', function (b) { UI.sibuk(b, function () { return tulis('crm.cekWa', {}).catch(function () { }); }); });
    var formKontak = function (k) {
      k = k || {};
      var m = UI.modal({ judul: k.id ? k.nama : 'Kontak baru', isi: '<form id="f-kontak" class="grid" style="gap:14px">' + isian('nama', 'Nama', inp('nama', k.nama, { attr: ' required' })) + '<div class="grid g2">' + isian('hp', 'No. WhatsApp', inp('hp', k.hp, { type: 'tel' })) + isian('email', 'Email', inp('email', k.email, { type: 'email' })) + '</div>' +
        (k.id ? '' : isian('segmen', 'Segmen', inp('segmen', 'Manual'))) + isian('tag', 'Tag (pisahkan koma)', inp('tag', k.tag)) + isian('catatan', 'Catatan', '<textarea class="input" name="catatan" id="f-catatan" rows="3" style="height:auto;padding:10px 12px">' + esc(k.catatan || '') + '</textarea>') +
        '<label class="baris" style="gap:8px"><input type="checkbox" name="opt_out"' + (k.opt_out ? ' checked' : '') + '> Tidak mau menerima pesan promosi (opt-out)</label></form>',
        kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" type="submit" form="f-kontak">Simpan</button>' });
      var f = m.el.querySelector('form');
      f.onsubmit = function (e) { e.preventDefault(); var v = dataForm(f); v.opt_out = !!f.opt_out.checked; v.id = k.id || ''; UI.sibuk(m.el.querySelector('[type=submit]'), function () { return tulis('crm.simpan', v, { form: f }).then(function () { m.tutup(); }, function () { }); }); };
    };
    ctx.aksi('kontak-baru', function () { formKontak(null); });
    ctx.on('click', '[data-kontak]', function (e, t) { formKontak(kontak.filter(function (k) { return k.id === t.getAttribute('data-kontak'); })[0]); });
  } else {
    w.innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);align-items:start" id="blast-grid"><form class="kartu grid" id="f-blast" style="gap:14px"><h2>Blast WhatsApp baru</h2>' + isian('judul', 'Judul (internal)', inp('judul', '', { attr: ' required' })) +
      isian('pesan', 'Isi pesan', '<textarea class="input" name="pesan" id="f-pesan" rows="6" required style="height:auto;padding:10px 12px" placeholder="Halo {nama}, …"></textarea>', 'Gunakan {nama} dan {usaha}. Kontak opt-out & nomor tidak terdaftar otomatis dilewati.') +
      '<div class="grid g3">' + isian('segmen', 'Segmen', pilihan('segmen', segmen, '', { kosong: 'Semua' })) + isian('tag', 'Tag', inp('tag', '')) + isian('batch', 'Per menit', pilihan('batch', ['10', '20', '50'], '20')) + '</div>' +
      '<div class="spanduk amber">' + ik('triangle-alert') + '<div>Kirim hanya ke kontak yang mengenal usaha Anda. Pesan massal ke orang asing berisiko nomor diblokir WhatsApp.</div></div><button class="btn utama" type="submit">' + ik('send') + 'Jadwalkan blast</button></form>' +
      '<div class="kartu rapat"><div class="kepala-kartu" style="padding:20px 22px 0"><h2>Riwayat blast</h2></div><div class="tabel-wrap"><table class="tbl"><thead><tr><th>Judul</th><th>Sasaran</th><th>Terkirim</th><th>Status</th><th></th></tr></thead><tbody>' +
      (blast.length ? blast.map(function (b) { return '<tr><td><b style="font-weight:500">' + esc(b.judul) + '</b><div class="muted" style="font-size:12.5px">' + tglId(b.dibuat) + ' · ' + esc(b.oleh) + '</div></td><td>' + esc(b.sasaran) + '</td><td class="n">' + (+b.terkirim || 0) + '/' + b.total + (+b.gagal ? ' <span style="color:var(--merah)">(' + b.gagal + ' gagal)</span>' : '') + '</td><td>' + lencana(b.status) + '</td><td>' + (b.status === 'Berjalan' ? '<button class="btn kecil hantu" data-henti="' + esc(b.id) + '">Hentikan</button>' : '') + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="muted">Belum ada blast.</td></tr>') + '</tbody></table></div></div></div>';
    ctx.on('submit', '#f-blast', function (e, f) {
      e.preventDefault(); var v = dataForm(f);
      UI.konfirmasi('Jadwalkan blast <b>' + esc(v.judul) + '</b> ke segmen ' + esc(v.segmen || 'semua') + (v.tag ? ' dengan tag #' + esc(v.tag) : '') + '?', { ok: 'Jadwalkan' }).then(function (y) { if (y) UI.sibuk(f.querySelector('[type=submit]'), function () { return tulis('blast.buat', v, { form: f }).catch(function () { }); }); });
    });
    ctx.on('click', '[data-henti]', function (e, t) { UI.konfirmasi('Hentikan blast ini? Pesan yang belum terkirim dibatalkan.', { bahaya: true, ok: 'Hentikan' }).then(function (y) { if (y) tulis('blast.hentikan', { id: t.getAttribute('data-henti') }).catch(function () { }); }); });
  }
}

function setLog(ctx, el, h) {
  var d = h[0], st = ctx.st;
  el.innerHTML = '<div class="kartu rapat"><div class="kepala-kartu" style="padding:20px 22px 0"><input class="input" style="max-width:320px" id="cari-log" placeholder="Cari nama, aksi, objek…" value="' + esc(st.cari || '') + '" aria-label="Cari log"><span class="tumbuh"></span><button class="btn" data-aksi="unduh-log">' + ik('file-spreadsheet') + 'Excel</button></div>' +
    '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Ringkasan</th></tr></thead><tbody>' +
    (d.length ? d.map(function (r) { return '<tr><td style="font-size:13px;white-space:nowrap">' + tglId(r.waktu) + '</td><td>' + esc(r.nama) + '</td><td><span class="lencana">' + esc(r.aksi) + '</span></td><td>' + esc(r.objek) + '</td><td class="muted" style="font-size:13px">' + esc(r.ringkasan) + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="muted">Tidak ada catatan.</td></tr>') + '</tbody></table></div></div>';
  ctx.on('change', '#cari-log', function (e, t) { st.cari = t.value.trim(); Router.muatUlang(); });
  ctx.aksi('unduh-log', function () { Ekspor.unduh(Ekspor.xlsx([{ nama: 'Log', lebar: [20, 22, 22, 30, 60], baris: [['Waktu', 'Pengguna', 'Aksi', 'Objek', 'Ringkasan'].map(function (x) { return { v: x, b: true }; })].concat(d.map(function (r) { return [r.waktu, r.nama, r.aksi, r.objek, r.ringkasan]; })) }]), 'Log aktivitas ' + hariIni() + '.xlsx'); });
}

/* ---------------- Penyedia AI: komponen ai-setup.js (skill setup-ai-api), dimuat saat dibuka ---------------- */
var muatAiSetup = null;
function pasangAi(el) {
  el.innerHTML = '<div class="kartu">' + skel(20, '40%') + '<div style="height:14px"></div>' + skel(160) + '</div>';
  muatAiSetup = muatAiSetup || new Promise(function (ok, gagal) { if (window.AiSetup) return ok(); var s = document.createElement('script'); s.src = './js/ai-setup.js?v=' + (window.VERSI_APP || '1'); s.onload = ok; s.onerror = function () { muatAiSetup = null; gagal(new Error('Modul penyedia AI gagal dimuat.')); }; document.head.appendChild(s); });
  muatAiSetup.then(function () {
    if (!document.body.contains(el)) return;
    el.innerHTML = '';
    AiSetup.pasang(el, {
      // adaptor: kontrak app {ok,data,pesan} (dilempar bila gagal) → kontrak komponen {success,data,message}
      api: function (aksi, data) {
        if (aksi === 'ai.list' || aksi === 'ai.katalog') return Q(aksi, data, { paksa: true }).then(function (d) { return { success: true, data: d, message: '' }; }, function (er) { return { success: false, data: null, message: er.message }; });
        return API.panggil(aksi, data, { lengkap: true, diam: true, batasMs: 90000 }).then(function (r) { return { success: true, data: r.data, message: r.pesan || '' }; }, function (er) { return { success: false, data: null, message: er.message }; }); },
      toast: function (p, j) { UI.toast(p, j === 'ok' ? 'ok' : j === 'bad' ? 'bad' : j === 'warn' ? 'warn' : 'info'); },
      konfirmasi: function (html, op) { return UI.konfirmasi(html, op); },
      panel: function (o) { return UI.modal({ judul: o.judul, isi: o.isi, kaki: o.kaki }); },
      ikon: function (n) { return ik({ naik: 'arrow-up', turun: 'arrow-down', uji: 'zap', ubah: 'pencil', hapus: 'trash-2', tambah: 'plus', muat: 'refresh-cw', tautan: 'external-link', info: 'info' }[n] || 'circle', 'k'); },
      saatBerubah: debounce(function () { Data.hapusSemua(); Sesi.muatBoot().catch(function () { }); }, 800)
    });
  }, function (er) { el.innerHTML = '<div class="kartu">' + kosong('circle-alert', 'Gagal memuat', er.message) + '</div>'; });
}
