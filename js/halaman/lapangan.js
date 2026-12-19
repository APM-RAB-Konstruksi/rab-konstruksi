/* Progres Lapangan (HP, offline-safe) · Riwayat laporan · Foto lapangan */
'use strict';
/** Muat foto pribadi dari Drive lewat API (bukan tautan publik), lazy saat terlihat. */
var FotoMuat = { obs: null,
  pasang: function (akar) {
    var self = this;
    if (!this.obs) this.obs = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { self.obs.unobserve(e.target); self.muat(e.target); } }); }, { rootMargin: '200px' });
    akar.querySelectorAll('img[data-berkas]').forEach(function (i) { self.obs.observe(i); });
  },
  muat: function (img) {
    Q('berkas.ambil', { id: img.getAttribute('data-berkas') }, { ttl: 864e5 }).then(function (b) { img.src = 'data:' + (b.mime || 'image/jpeg') + ';base64,' + b.data; img.removeAttribute('data-berkas'); }, function () { img.alt = 'Foto gagal dimuat'; });
  }
};
function lihatFoto(id) { var m = UI.modal({ judul: 'Foto lapangan', lebar: 'lebar', isi: '<img alt="Foto lapangan" style="width:100%;border-radius:10px" data-berkas="' + esc(id) + '">' }); FotoMuat.muat(m.el.querySelector('img')); }

Router.daftar('progres', {
  judul: 'Progres Lapangan', kerangka: 'hp',
  muat: function (q) { var p = ProyekAktif.id(q); return p ? [['progres.form', { proyek_id: p }]] : []; },
  render: function (ctx) {
    var pid = ProyekAktif.id(ctx.q);
    if (!pid) { ctx.el.innerHTML = '<div class="kartu">' + kosong('hard-hat', 'Belum ada proyek', 'Anda belum ditugaskan pada proyek. Hubungi Admin.') + '</div>'; return; }
    return Q('progres.form', { proyek_id: pid }).then(function (d) { if (!ctx.basi()) formProgres(ctx, pid, d); });
  }
});

function formProgres(ctx, pid, d) {
  var S = ctx.st[pid] = ctx.st[pid] || { kunci: '', mode: 'volume', nilai: 0, foto: [], catatan: '', cari: '' };
  var antre = Antrean.daftar().filter(function (x) { return x.proyek_id === pid; });
  var item = d.item, pilih = item.filter(function (x) { return x.kunci === S.kunci; })[0];
  ctx.el.innerHTML = '<div class="hp-wrap">' +
    '<div class="hp-atas"><div class="baris" style="justify-content:space-between">' + (antre.length ? '<span class="chip-status">' + ik('smartphone', 'k') + antre.length + ' tersimpan di HP</span>' : '<span class="chip-status ok">' + ik('circle-check', 'k') + 'Semua terkirim</span>') +
      '<span style="font-size:13px;color:#D5E3FA">' + esc(NAMA_APP) + '</span></div><h2>' + esc(d.proyek.nama) + '</h2><small>Progres Lapangan · minggu ' + Math.max(0, d.proyek.kini) + '/' + d.proyek.minggu + ' · progres ' + persen(d.proyek.progres) + '</small>' +
      ((Sesi.boot.proyek || []).length > 1 ? '<div style="margin-top:12px">' + ProyekAktif.pemilih(pid, 'progres').replace('class="input"', 'class="input" style="background:#fff;color:var(--teks)"') + '</div>' : '') + '</div>' +
    (d.rab_status !== 'Disetujui' ? '<div class="spanduk amber">' + ik('triangle-alert') + '<div>RAB proyek ini belum disetujui. Laporan dicatat pada RAB terbaru.</div></div>' : '') +
    (!item.length ? '<div class="kartu">' + kosong('clipboard-list', 'Belum ada pekerjaan', 'RAB proyek belum disusun.') + '</div>' :
    '<div class="kartu"><div class="langkah"><span class="no">1</span><h3>Pilih Pekerjaan</h3></div><div class="pencarian" style="margin-bottom:12px">' + ik('search') + '<input class="input" data-cari-item placeholder="Cari item pekerjaan…" value="' + esc(S.cari) + '" aria-label="Cari pekerjaan"></div><div class="pilih-item" id="daftar-item"></div></div>' +
    '<div class="kartu"><div class="langkah"><span class="no">2</span><h3 class="tumbuh">Tambahan Hari Ini</h3><div class="seg" role="group" aria-label="Mode isian"><button data-mode="volume" class="' + (S.mode === 'volume' ? 'aktif' : '') + '">Volume' + (pilih ? ' (' + esc(pilih.satuan) + ')' : '') + '</button><button data-mode="persen" class="' + (S.mode === 'persen' ? 'aktif' : '') + '">Persen (%)</button></div></div>' +
      '<div class="stepper"><button type="button" data-step="-1" aria-label="Kurangi">−</button><input class="input" id="nilai-progres" type="number" inputmode="decimal" min="0" step="any" value="' + esc(S.nilai || '') + '" aria-label="Tambahan volume atau persen"><button type="button" class="plus" data-step="1" aria-label="Tambah">+</button></div><div class="bantu" id="info-sisa" style="margin-top:8px"></div></div>' +
    '<div class="kartu"><div class="langkah"><span class="no">3</span><h3 class="tumbuh">Tambah Foto</h3>' + (Sesi.boot.ai_aktif ? '<button class="btn kecil hantu" data-aksi="ai-foto">' + ik('sparkles', 'k') + 'Perkiraan AI</button>' : '') + '</div><label class="foto-drop">' + ik('camera') + 'Ambil Foto Lapangan<input type="file" accept="image/*" capture="environment" multiple hidden id="f-foto"></label><div class="foto-grid" id="foto-pratinjau"></div></div>' +
    '<div class="kartu"><div class="langkah"><span class="no">4</span><h3>Catatan Lapangan</h3></div>' + isian('catatan', 'Keterangan kondisi / kendala', '<textarea class="input" id="f-catatan" name="catatan" placeholder="Contoh: cuaca cerah, pengecoran berjalan lancar sesuai spesifikasi">' + esc(S.catatan) + '</textarea>') +
      '<button class="btn utama penuh" data-aksi="kirim" style="margin-top:16px">' + ik('send') + 'Kirim Laporan</button></div>') + '</div>';
  if (!item.length) return;
  var gambarItem = function () {
    var q = S.cari.toLowerCase(), isi = item.filter(function (x) { return !q || (x.uraian + ' ' + x.kelompok).toLowerCase().indexOf(q) > -1; });
    ctx.el.querySelector('#daftar-item').innerHTML = isi.map(function (x) {
      return '<label><input type="radio" name="item" value="' + esc(x.kunci) + '"' + (x.kunci === S.kunci ? ' checked' : '') + '><span class="tumbuh"><b style="font-weight:500">' + esc(x.uraian) + '</b><small>Target: ' + angka(x.volume, 2) + ' ' + esc(x.satuan) + ' • Terpasang: ' + angka(x.terpasang, 2) + ' ' + esc(x.satuan) + '</small></span>' + (x.persen >= 100 ? lencana('Selesai', '100%') : '<span class="lencana">' + persen(x.persen, 0) + '</span>') + '</label>';
    }).join('') || '<p class="muted">Tidak ada pekerjaan yang cocok.</p>';
  };
  var infoSisa = function () {
    var x = item.filter(function (y) { return y.kunci === S.kunci; })[0], el = ctx.el.querySelector('#info-sisa'); if (!x) { el.textContent = 'Pilih pekerjaan terlebih dahulu.'; return; }
    var sisa = Math.max(0, x.volume - x.terpasang), v = S.mode === 'persen' ? x.volume * num(S.nilai) / 100 : num(S.nilai);
    el.innerHTML = 'Sisa: <b>' + angka(sisa, 2) + ' ' + esc(x.satuan) + '</b>' + (num(S.nilai) ? ' · setelah laporan ini: <b>' + persen(Math.min(100, (x.terpasang + v) / x.volume * 100)) + '</b>' : '') + (v > sisa * 1.05 ? ' · <b style="color:var(--merah)">melebihi sisa</b>' : '');
  };
  var gambarFoto = function () { ctx.el.querySelector('#foto-pratinjau').innerHTML = S.foto.map(function (f, i) { return '<figure><img src="' + f.thumb + '" alt="Foto ' + (i + 1) + '"><button type="button" data-hapus-foto="' + i + '" aria-label="Hapus foto">' + ik('trash-2', 'k') + '</button></figure>'; }).join(''); };
  gambarItem(); infoSisa(); gambarFoto();
  ctx.on('input', '[data-cari-item]', debounce(function (e, t) { S.cari = t.value; gambarItem(); }, 120));
  ctx.on('change', 'input[name=item]', function (e, t) { S.kunci = t.value; infoSisa(); Router.tampilkan({ diam: true }); });
  ctx.on('click', '[data-mode]', function (e, t) { S.mode = t.getAttribute('data-mode'); Router.tampilkan({ diam: true }); });
  ctx.on('click', '[data-step]', function (e, t) { var inp = ctx.el.querySelector('#nilai-progres'), lang = S.mode === 'persen' ? 5 : 1; S.nilai = Math.max(0, Math.round((num(inp.value) + lang * num(t.getAttribute('data-step'))) * 1000) / 1000); inp.value = S.nilai; infoSisa(); });
  ctx.on('input', '#nilai-progres', function (e, t) { S.nilai = t.value; infoSisa(); });
  ctx.on('input', '#f-catatan', function (e, t) { S.catatan = t.value; });
  ctx.on('click', '[data-hapus-foto]', function (e, t) { S.foto.splice(+t.getAttribute('data-hapus-foto'), 1); gambarFoto(); });
  ctx.on('change', '#f-foto', function (e, t) {
    [].slice.call(t.files, 0, 4 - S.foto.length).forEach(function (f) {
      Promise.all([kecilkanGambar(f, 1280, 0.72), kecilkanGambar(f, 360, 0.6)]).then(function (h) { S.foto.push({ data: h[0], thumb: h[1], mime: 'image/jpeg' }); gambarFoto(); }, function (er) { UI.toast(er.message, 'bad'); });
    });
    if (t.files.length > 4 - S.foto.length) UI.toast('Maksimal 4 foto per laporan.', 'warn');
    t.value = '';
  });
  ctx.aksi('ai-foto', function (b) {
    var x = item.filter(function (y) { return y.kunci === S.kunci; })[0];
    if (!x || !S.foto.length) { UI.toast('Pilih pekerjaan dan ambil foto dulu.', 'warn'); return; }
    UI.sibuk(b, function () {
      return T('ai.foto', { gambar: S.foto[0].data, mime: 'image/jpeg', uraian: x.uraian }, { batasMs: 90000 }).then(function (h) {
        UI.modal({ judul: 'Perkiraan AI dari foto', isi: '<div style="text-align:center">' + Grafik.donat(h.persen, '#B45309', 130, 'Perkiraan') + '</div><p>' + esc(h.alasan) + '</p><p class="muted">Keyakinan: ' + esc(h.keyakinan) + '. Ini hanya saran — angka final tetap diisi pengawas.</p>',
          kaki: '<button class="btn" data-tutup>Tutup</button><button class="btn biru" data-tutup data-pakai-ai>Pakai sebagai acuan</button>' }).el.querySelector('[data-pakai-ai]').onclick = function () {
          var tambah = Math.max(0, h.persen - x.persen); S.mode = 'persen'; S.nilai = Math.round(tambah * 10) / 10; Router.tampilkan({ diam: true }); };
      }, function (er) { UI.toast(er.message, 'bad'); });
    });
  });
  ctx.aksi('kirim', function (b) {
    if (!S.kunci) { UI.toast('Pilih pekerjaan terlebih dahulu.', 'warn'); return; }
    if (!(num(S.nilai) > 0)) { UI.toast('Isi tambahan volume/persen lebih dari 0.', 'warn'); ctx.el.querySelector('#nilai-progres').focus(); return; }
    var lap = { proyek_id: pid, kunci: S.kunci, mode: S.mode, nilai: num(S.nilai), catatan: S.catatan, tanggal: hariIni(), offline_id: 'OFF-' + idAcak(14), foto: S.foto.map(function (f) { return { data: f.data, thumb: f.thumb, mime: f.mime }; }) };
    var bersih = function () { ctx.st[pid] = { kunci: '', mode: S.mode, nilai: 0, foto: [], catatan: '', cari: '' }; };
    var simpanLuring = function () { Antrean.tambah(lap); bersih(); UI.toast('Sinyal lemah — laporan disimpan di HP dan akan terkirim otomatis saat online.', 'warn', 6000); Router.tampilkan({ diam: true }); };
    if (navigator.onLine === false) { simpanLuring(); return; }
    UI.sibuk(b, function () {
      return T('progres.lapor', lap, { lengkap: true, batasMs: 90000, sesudah: [['progres.form', { proyek_id: pid }]] }).then(function (res) { bersih(); UI.toast(res.pesan, 'ok'); Router.muatUlang(); },
        function (er) { if (er.code === 'JARINGAN') simpanLuring(); else UI.toast(er.message, 'warn'); });
    });
  });
}

Router.daftar('riwayat', {
  judul: 'Riwayat Laporan', kerangka: 'tabel',
  muat: function (q) { return [['progres.riwayat', q.p ? { proyek_id: q.p } : {}]]; },
  render: function (ctx) {
    var p = ctx.q.p || '';
    return Q('progres.riwayat', p ? { proyek_id: p } : {}).then(function (rows) {
      if (ctx.basi()) return;
      var antre = Antrean.daftar(), ae = Sesi.bisa('ADMIN,ESTIMATOR');
      ctx.el.innerHTML = '<div class="baris" style="margin-bottom:16px"><select class="input" style="max-width:380px" data-saring aria-label="Saring proyek"><option value="">Semua proyek saya</option>' + (Sesi.boot.proyek || []).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === p ? ' selected' : '') + '>' + esc(x.kode + ' — ' + x.nama) + '</option>'; }).join('') + '</select>' +
        '<span class="tumbuh"></span>' + (Sesi.bisa('ADMIN,ESTIMATOR,PENGAWAS') ? '<a class="btn utama" href="#/progres' + (p ? '?p=' + esc(p) : '') + '">' + ik('plus') + 'Lapor Progres</a>' : '') + '</div>' +
        (antre.length ? '<div class="spanduk amber" style="margin-bottom:16px">' + ik('wifi-off', 'b') + '<div class="tumbuh"><b>' + antre.length + ' laporan tersimpan di HP</b> — menunggu sinyal untuk dikirim.</div><div class="aksi"><button class="btn amber" data-aksi="kirim-antre">Kirim sekarang</button></div></div>' : '') +
        (rows.length ? '<div class="grid" style="gap:12px">' + rows.map(function (x) {
          return '<div class="kartu" style="padding:16px 18px"><div class="baris" style="align-items:flex-start;flex-wrap:nowrap"><div class="tumbuh"><div class="uraian-kode">' + esc(x.proyek) + '</div><b>' + esc(x.uraian) + '</b>' +
            '<div class="muted" style="font-size:13.5px">' + tglId(x.tanggal) + ' · minggu ' + x.minggu + ' · oleh ' + esc(x.pelapor) + '</div>' + (x.catatan ? '<p style="margin:6px 0 0">' + esc(x.catatan) + '</p>' : '') + '</div>' +
            '<div style="text-align:right"><b class="angka" style="font-size:18px">+' + angka(x.volume, 3) + ' ' + esc(x.satuan) + '</b><div class="muted">' + persen(x.persen) + '</div>' + (ae ? '<button class="btn hantu ikon kecil" data-hapus="' + esc(x.id) + '" aria-label="Hapus laporan">' + ik('trash-2', 'k') + '</button>' : '') + '</div></div>' +
            (x.foto.length ? '<div class="foto-grid" style="grid-template-columns:repeat(auto-fill,minmax(90px,110px))">' + x.foto.map(function (f) { return '<figure data-lihat="' + esc(f[0]) + '" style="cursor:pointer"><img data-berkas="' + esc(f[1]) + '" alt="Foto progres" loading="lazy"></figure>'; }).join('') + '</div>' : '') + '</div>';
        }).join('') + '</div>' : '<div class="kartu">' + kosong('history', 'Belum ada laporan', 'Laporan progres lapangan akan muncul di sini.') + '</div>');
      ctx.nanti(function () { FotoMuat.pasang(ctx.el); });
      ctx.on('change', '[data-saring]', function (e, t) { location.hash = '#/riwayat' + (t.value ? '?p=' + t.value : ''); });
      ctx.on('click', '[data-lihat]', function (e, t) { lihatFoto(t.getAttribute('data-lihat')); });
      ctx.aksi('kirim-antre', function () { Antrean.kirimSemua(); });
      ctx.on('click', '[data-hapus]', function (e, t) { UI.konfirmasi('Hapus laporan progres ini? Persentase progres akan dihitung ulang.', { bahaya: true, ok: 'Hapus' }).then(function (y) { if (y) tulis('progres.hapus', { id: t.getAttribute('data-hapus') }).catch(function () { }); }); });
    });
  }
});

Router.daftar('foto', {
  judul: 'Foto Lapangan', kerangka: 'tabel',
  muat: function (q) { return [['progres.riwayat', q.p ? { proyek_id: q.p } : {}]]; },
  render: function (ctx) {
    var p = ctx.q.p || '';
    return Q('progres.riwayat', p ? { proyek_id: p } : {}).then(function (rows) {
      if (ctx.basi()) return;
      var foto = []; rows.forEach(function (x) { x.foto.forEach(function (f) { foto.push({ f: f, x: x }); }); });
      ctx.el.innerHTML = '<div class="baris" style="margin-bottom:16px"><select class="input" style="max-width:380px" data-saring aria-label="Saring proyek"><option value="">Semua proyek saya</option>' + (Sesi.boot.proyek || []).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === p ? ' selected' : '') + '>' + esc(x.kode + ' — ' + x.nama) + '</option>'; }).join('') + '</select></div>' +
        (foto.length ? '<div class="foto-grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px">' + foto.map(function (o) {
          return '<figure data-lihat="' + esc(o.f[0]) + '" style="cursor:pointer;aspect-ratio:auto;background:#fff;border:1px solid var(--garis)"><img data-berkas="' + esc(o.f[1]) + '" alt="' + esc(o.x.uraian) + '" style="aspect-ratio:1;height:auto"><figcaption style="padding:8px 10px;font-size:12.5px"><b>' + esc(o.x.uraian) + '</b><br><span class="muted">' + tglId(o.x.tanggal) + '</span></figcaption></figure>';
        }).join('') + '</div>' : '<div class="kartu">' + kosong('image', 'Belum ada foto', 'Foto dari laporan progres lapangan akan tampil di sini.', '<a class="btn utama" href="#/progres">' + ik('camera') + 'Lapor dengan foto</a>') + '</div>');
      ctx.nanti(function () { FotoMuat.pasang(ctx.el); });
      ctx.on('change', '[data-saring]', function (e, t) { location.hash = '#/foto' + (t.value ? '?p=' + t.value : ''); });
      ctx.on('click', '[data-lihat]', function (e, t) { lihatFoto(t.getAttribute('data-lihat')); });
    });
  }
});
