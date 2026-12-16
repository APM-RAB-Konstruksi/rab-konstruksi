/* Proyek & RAB — daftar proyek, detail (versi RAB + persetujuan), jadwal pelaksanaan (Gantt sederhana), form proyek. */
'use strict';
function formProyek(p) {
  p = p || {}; var bidang = Sesi.boot.bidang;
  var m = UI.modal({ judul: p.id ? 'Ubah Proyek ' + p.kode : 'Proyek Baru', lebar: 'lebar', isi: '<form class="form" id="form-proyek" novalidate>' +
    '<div class="grid g2">' + isian('nama', 'Nama proyek', inp('nama', p.nama, { attr: ' required' })) + isian('kode', 'Kode (kosong = otomatis)', inp('kode', p.kode, { attr: p.id ? ' disabled' : '' })) + '</div>' +
    '<div class="grid g3">' + isian('bidang', 'Bidang', pilihan('bidang', bidang, p.bidang || bidang[0])) + isian('lokasi', 'Lokasi', inp('lokasi', p.lokasi)) + isian('wilayah', 'Wilayah harga', inp('wilayah', p.wilayah || Sesi.set('WILAYAH_DEFAULT', 'Umum')), 'Harus sama dengan kolom wilayah di harga dasar') + '</div>' +
    '<div class="grid g3">' + isian('tgl_mulai', 'Tanggal mulai', inp('tgl_mulai', p.tgl_mulai || hariIni(), { type: 'date' })) + isian('tgl_selesai', 'Tanggal selesai', inp('tgl_selesai', p.tgl_selesai, { type: 'date' })) +
      isian('nilai_kontrak', 'Nilai kontrak (Rp, opsional)', inp('nilai_kontrak', p.nilai_kontrak || '', { kelas: 'n', type: 'number', attr: ' min="0" step="1000"' })) + '</div>' +
    '<div class="grid g3">' + isian('klien', 'Nama klien / pemilik', inp('klien', p.klien)) + isian('klien_hp', 'No. WA klien', inp('klien_hp', p.klien_hp, { type: 'tel', attr: ' inputmode="tel"' })) + isian('klien_email', 'Email klien', inp('klien_email', p.klien_email, { type: 'email' })) + '</div>' +
    (p.id ? isian('status', 'Status manual', pilihan('status', [['', 'Otomatis (dihitung dari progres)'], 'Perencanaan', 'Berjalan', 'Selesai', 'Ditunda'], ['Selesai', 'Ditunda'].indexOf(p.status_manual) > -1 ? p.status_manual : '')) : '') +
    isian('catatan', 'Catatan', '<textarea class="input" name="catatan" id="f-catatan">' + esc(p.catatan || '') + '</textarea>') + '</form>',
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-simpan>' + ik('save') + 'Simpan</button>' });
  m.el.querySelector('[data-simpan]').onclick = function (e) {
    var f = m.el.querySelector('form'), d = dataForm(f); d.id = p.id || ''; if (!d.status) delete d.status;
    UI.sibuk(e.currentTarget, function () {
      return T('proyek.simpan', d, { lengkap: true, sesudah: [['auth.boot', {}]] }).then(function (res) {
        if (res.sesudah && res.sesudah[0] && res.sesudah[0].ok) Sesi.terapkanBoot(res.sesudah[0].data);
        UI.toast(res.pesan, 'ok'); m.tutup();
        if (!p.id) location.hash = '#/proyek?id=' + res.data.id; else Router.muatUlang();
      }, function (er) { UI.galatForm(f, er); UI.toast(er.message, 'warn'); });
    });
  };
}

Router.daftar('proyek', {
  judul: function (q) { return q.id ? 'Detail Proyek' : 'Proyek & RAB'; }, kerangka: 'tabel',
  muat: function (q) { return q.id ? [['proyek.detail', { id: q.id }], ['jadwal.data', { proyek_id: q.id }]] : [['proyek.list', {}]]; },
  render: function (ctx) { return ctx.q.id ? detailProyek(ctx) : daftarProyek(ctx); }
});

function daftarProyek(ctx) {
  return Q('proyek.list', {}).then(function (daftar) {
    if (ctx.basi()) return;
    var bisa = Sesi.bisa('ADMIN,ESTIMATOR');
    ctx.el.innerHTML = '<div class="kepala-kartu"><div><h2 class="judul-kartu">' + daftar.length + ' Proyek</h2><p class="sub">Klik proyek untuk melihat versi RAB, persetujuan, dan jadwal.</p></div>' +
      '<div class="aksi">' + (bisa ? '<button class="btn utama" data-aksi="baru">' + ik('plus') + 'Proyek Baru</button>' : '') + '</div></div>' +
      (daftar.length ? '<div class="grid g3">' + daftar.map(function (p) {
        return '<a class="kartu" href="#/proyek?id=' + esc(p.id) + '" style="text-decoration:none;color:inherit;display:grid;gap:12px">' +
          '<div class="baris"><span class="lencana biru">' + esc(p.kode) + '</span>' + lencana(p.status) + '</div><div><h3>' + esc(p.nama) + '</h3><p class="sub">' + ik('map-pin', 'k') + ' ' + esc(p.lokasi || '-') + ' · ' + esc(p.bidang) + '</p></div>' +
          barMini(p.progres, p.status === 'Terlambat' ? 'merah' : p.status === 'Selesai' ? 'hijau' : '') +
          '<div class="baris" style="justify-content:space-between"><span class="muted">Nilai RAB</span><b class="angka">' + rupiah(p.nilai_rab) + '</b></div>' +
          '<div class="baris" style="justify-content:space-between;font-size:13px"><span class="muted">' + (p.rab_no ? 'Revisi ' + p.rab_no + ' · ' + esc(p.rab_status) : 'RAB belum dibuat') + '</span><span class="muted">' + tglId(p.tgl_mulai) + ' – ' + tglId(p.tgl_selesai) + '</span></div></a>';
      }).join('') + '</div>' : '<div class="kartu">' + kosong('building-2', 'Belum ada proyek', 'Buat proyek pertama Anda.', bisa ? '<button class="btn utama" data-aksi="baru">' + ik('plus') + 'Proyek Baru</button>' : '') + '</div>');
    ctx.aksi('baru', function () { formProyek(); });
    if (ctx.q.baru && bisa) ctx.nanti(function () { history.replaceState(null, '', '#/proyek'); formProyek(); });
  });
}

function detailProyek(ctx) {
  var id = ctx.q.id;
  return Promise.all([Q('proyek.detail', { id: id }), Q('jadwal.data', { proyek_id: id })]).then(function (h) {
    if (ctx.basi()) return;
    var d = h[0], j = h[1], p = d.proyek, peran = Sesi.peran(), ae = Sesi.bisa('ADMIN,ESTIMATOR'), admin = peran === 'ADMIN';
    Shell.chip(p.kode + ' · ' + p.nama);
    var tab = ctx.st.tab || 'versi';
    ctx.el.innerHTML =
      '<div class="kartu" style="margin-bottom:24px"><div class="kepala-kartu" style="margin:0"><div class="tumbuh"><div class="baris" style="margin-bottom:8px"><span class="lencana biru">' + esc(p.kode) + '</span>' + lencana(p.status) + '<span class="lencana">' + ik('building-2') + esc(p.bidang) + '</span></div>' +
        '<h2>' + esc(p.nama) + '</h2><p class="sub">' + ik('map-pin', 'k') + ' ' + esc(p.lokasi || '-') + ' · Klien: ' + esc(p.klien || '-') + ' · ' + tglId(p.tgl_mulai) + ' s.d. ' + tglId(p.tgl_selesai) + ' (minggu ' + Math.max(0, p.kini) + '/' + p.minggu + ')</p></div>' +
        '<div class="aksi">' + (ae ? '<button class="btn" data-aksi="ubah">' + ik('pencil') + 'Ubah</button>' : '') + (admin ? '<button class="btn bahaya" data-aksi="arsip">' + ik('folder-open') + 'Arsipkan</button>' : '') +
        '<a class="btn biru" href="#/rab?p=' + esc(id) + '">' + ik('calculator') + (ae ? 'Susun RAB' : 'Lihat RAB') + '</a></div></div>' +
        '<div class="grid g4" style="margin-top:20px">' + info('Nilai RAB', rupiah(p.nilai_rab)) + info('Progres aktual', persen(p.progres)) + info('Rencana s.d. minggu ini', persen(p.rencana)) +
          info('Deviasi', '<span style="color:' + (p.deviasi < 0 ? 'var(--merah)' : 'var(--hijau)') + '">' + (p.deviasi > 0 ? '+' : '') + persen(p.deviasi) + '</span>') + '</div></div>' +
      '<div class="tab" role="tablist" style="margin-bottom:16px">' + [['versi', 'Versi RAB'], ['jadwal', 'Jadwal Pelaksanaan']].map(function (t) { return '<button role="tab" data-tab="' + t[0] + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + t[1] + '</button>'; }).join('') +
        '<a href="#/laporan?p=' + esc(id) + '">Laporan</a><a href="#/ruang3d?p=' + esc(id) + '">3D</a>' + (ae ? '<a href="#/tender?p=' + esc(id) + '">Tender</a>' : '') + '</div><div id="isi-tab"></div>';
    var isiTab = ctx.el.querySelector('#isi-tab');
    var gambar = function () {
      if (tab === 'versi') {
        isiTab.innerHTML = '<div class="kartu rapat">' + (d.versi.length ? '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Revisi</th><th>Status</th><th>Alasan</th><th>Dibuat</th><th class="n">Total</th><th></th></tr></thead><tbody>' +
          d.versi.map(function (v) {
            var tombol = '<a class="btn kecil" href="#/rab?p=' + esc(id) + '&v=' + esc(v.id) + '">' + ik('eye', 'k') + 'Buka</a>';
            if (admin && v.status === 'Diajukan') tombol += '<button class="btn kecil hijau" data-setujui="' + esc(v.id) + '">' + ik('lock', 'k') + 'Setujui & kunci</button><button class="btn kecil bahaya" data-tolak="' + esc(v.id) + '">Tolak</button>';
            if (ae && (v.status === 'Draft' || v.status === 'Ditolak')) tombol += '<button class="btn kecil" data-ajukan="' + esc(v.id) + '">' + ik('send', 'k') + 'Ajukan</button>';
            if (admin && (v.status === 'Draft' || v.status === 'Ditolak')) tombol += '<button class="btn kecil hantu" data-hapus="' + esc(v.id) + '" aria-label="Hapus draft">' + ik('trash-2', 'k') + '</button>';
            return '<tr><td><b>Revisi ' + v.no + '</b></td><td>' + lencana(v.status) + '</td><td class="muted">' + esc(v.alasan || '-') + '</td><td class="muted">' + tglId(v.dibuat) + '<br>' + esc(v.dibuat_oleh || '') + '</td><td class="n">' + rupiah(v.total) + '</td><td><div class="baris" style="justify-content:flex-end;gap:6px">' + tombol + '</div></td></tr>';
          }).join('') + '</tbody></table></div>' : kosong('calculator', 'RAB belum disusun', 'Susun RAB dari daftar AHSP — harga satuan & total dihitung otomatis.', ae ? '<a class="btn utama" href="#/rab?p=' + esc(id) + '">' + ik('plus') + 'Susun RAB</a>' : '')) + '</div>';
      } else gambarJadwal();
    };
    var gambarJadwal = function () {
      if (!j.baris.length) { isiTab.innerHTML = '<div class="kartu">' + kosong('calendar', 'Jadwal belum bisa diisi', 'Susun RAB terlebih dahulu.') + '</div>'; return; }
      var n = j.minggu, sel = Math.max(14, Math.min(28, 900 / n));
      isiTab.innerHTML = '<div class="kartu rapat"><div class="baris" style="padding:18px 24px"><div class="tumbuh"><h2 style="margin:0">Jadwal Pelaksanaan</h2><p class="sub">Isi minggu mulai & durasi tiap pekerjaan. Kurva S rencana dihitung dari sini.</p></div>' +
        (ae ? '<button class="btn utama" data-aksi="simpan-jadwal">' + ik('save') + 'Simpan Jadwal</button>' : '') + '</div><div class="tabel-wrap"><table class="tbl"><thead><tr><th>Pekerjaan</th><th class="n">Bobot</th><th>Mulai</th><th>Durasi</th><th>Minggu 1 – ' + n + '</th></tr></thead><tbody>' +
        j.baris.map(function (b) {
          var bar = '<div style="display:flex;gap:1px">' + Array.from({ length: n }, function (_, i) { var on = b.mulai && i + 1 >= b.mulai && i + 1 < b.mulai + b.durasi; return '<i style="display:block;width:' + sel + 'px;height:14px;border-radius:2px;background:' + (on ? 'var(--biru)' : '#EEF2F8') + '"></i>'; }).join('') + '</div>';
          return '<tr data-kunci="' + esc(b.kunci) + '"><td><div class="uraian-kode">' + esc(b.kelompok) + '</div>' + esc(b.uraian) + '</td><td class="n">' + persen(b.bobot, 2) + '</td>' +
            '<td><input class="input n" style="width:72px" type="number" min="0" max="' + n + '" name="mulai" value="' + (b.mulai || '') + '"' + (ae ? '' : ' disabled') + ' aria-label="Minggu mulai"></td>' +
            '<td><input class="input n" style="width:72px" type="number" min="0" max="' + n + '" name="durasi" value="' + (b.durasi || '') + '"' + (ae ? '' : ' disabled') + ' aria-label="Durasi minggu"></td><td style="overflow-x:auto">' + bar + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    };
    gambar();
    ctx.on('click', '[data-tab]', function (e, t) { tab = ctx.st.tab = t.getAttribute('data-tab'); ctx.el.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('aktif', b === t); }); gambar(); });
    ctx.on('input', '#isi-tab input', function () { Router.kotor = true; });
    ctx.aksi('simpan-jadwal', function (b) {
      var baris = [].map.call(isiTab.querySelectorAll('tr[data-kunci]'), function (tr) { return { kunci: tr.getAttribute('data-kunci'), mulai: num(tr.querySelector('[name=mulai]').value), durasi: num(tr.querySelector('[name=durasi]').value) }; });
      UI.sibuk(b, function () { Router.kotor = false; return tulis('jadwal.simpan', { proyek_id: id, baris: baris }).catch(function () { }); });
    });
    ctx.aksi('ubah', function () { formProyek(p); });
    ctx.aksi('arsip', function () { UI.konfirmasi('Arsipkan proyek <b>' + esc(p.nama) + '</b>? Proyek hilang dari daftar, tetapi datanya tetap tersimpan di spreadsheet.', { bahaya: true, ok: 'Arsipkan' }).then(function (y) { if (y) T('proyek.hapus', { id: id }, { lengkap: true, sesudah: [['auth.boot', {}]] }).then(function (r) { if (r.sesudah && r.sesudah[0].ok) Sesi.terapkanBoot(r.sesudah[0].data); UI.toast(r.pesan, 'ok'); location.hash = '#/proyek'; }, function (er) { UI.toast(er.message, 'bad'); }); }); });
    ctx.on('click', '[data-ajukan]', function (e, t) { UI.sibuk(t, function () { return tulis('rab.ajukan', { rab_id: t.getAttribute('data-ajukan') }).catch(function () { }); }); });
    ctx.on('click', '[data-setujui]', function (e, t) {
      UI.konfirmasi('Setujui dan <b>kunci</b> RAB ini? Harga dibekukan. Perubahan berikutnya otomatis menjadi revisi baru.', { ok: 'Setujui & kunci' }).then(function (y) { if (y) tulis('rab.setujui', { rab_id: t.getAttribute('data-setujui') }).catch(function () { }); });
    });
    ctx.on('click', '[data-tolak]', function (e, t) {
      var m = UI.modal({ judul: 'Kembalikan RAB', isi: isian('catatan', 'Catatan untuk penyusun', '<textarea class="input" id="f-catatan" name="catatan" placeholder="Contoh: volume pembesian perlu dicek ulang"></textarea>'), kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-ok>Kembalikan</button>' });
      m.el.querySelector('[data-ok]').onclick = function () { var c = m.el.querySelector('textarea').value; m.tutup(); tulis('rab.tolak', { rab_id: t.getAttribute('data-tolak'), catatan: c }).catch(function () { }); };
    });
    ctx.on('click', '[data-hapus]', function (e, t) { UI.konfirmasi('Hapus draft RAB ini? Tindakan ini tidak bisa dibatalkan.', { bahaya: true, ok: 'Hapus' }).then(function (y) { if (y) tulis('rab.hapus', { rab_id: t.getAttribute('data-hapus') }).catch(function () { }); }); });
  });
  function info(l, v) { return '<div style="padding:14px 16px;border:1px solid var(--garis);border-radius:10px"><div class="muted" style="font-size:13px">' + l + '</div><b class="angka" style="font-size:20px">' + v + '</b></div>'; }
}
