/* Susun RAB — editor RAB berkelompok, hitung instan di peramban, panel Analisa AHSP, draft AI/desain, revisi & kunci, ekspor. */
'use strict';
function hsItem(it, oh) { return it.ahsp_id ? Math.round((num(it.upah) + num(it.bahan) + num(it.alat)) * (1 + oh / 100) * 100) / 100 : num(it.harga_satuan); }
function totalRab(items, h) {
  var bl = 0; items.forEach(function (it) { it._hs = hsItem(it, h.overhead); it._jml = Math.round(num(it.volume) * it._hs); bl += it._jml; });
  items.forEach(function (it) { it._bobot = bl ? it._jml / bl * 100 : 0; });
  var sub = bl + num(h.smkk), ppn = Math.round(sub * num(h.ppn) / 100);
  return { bl: bl, smkk: num(h.smkk), sub: sub, ppn: ppn, total: sub + ppn, bulat: Math.floor((sub + ppn) / 1000) * 1000 };
}
/** Gambar ke base64 diperkecil (untuk AI & foto lapangan). */
function kecilkanGambar(file, maks, mutu) {
  return new Promise(function (ok, gagal) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var s = Math.min(1, (maks || 1280) / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', mutu || 0.72));
    };
    img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Berkas bukan gambar yang bisa dibaca.')); };
    img.src = url;
  });
}

Router.daftar('rab', {
  judul: 'Susun RAB', menu: 'proyek', kerangka: 'tabel',
  muat: function (q) { var p = ProyekAktif.id(q); return p ? [['rab.detail', q.v ? { proyek_id: p, rab_id: q.v } : { proyek_id: p }]] : []; },
  render: function (ctx) {
    var pid = ProyekAktif.id(ctx.q);
    if (!pid) { ctx.el.innerHTML = '<div class="kartu">' + kosong('building-2', 'Belum ada proyek', 'Buat proyek terlebih dahulu.', '<a class="btn utama" href="#/proyek?baru=1">' + ik('plus') + 'Proyek Baru</a>') + '</div>'; return; }
    var kunciQ = ctx.q.v ? { proyek_id: pid, rab_id: ctx.q.v } : { proyek_id: pid };
    return Q('rab.detail', kunciQ).then(function (d) { if (!ctx.basi()) editorRab(ctx, pid, d); });
  }
});

function editorRab(ctx, pid, d) {
  var ae = Sesi.bisa('ADMIN,ESTIMATOR'), admin = Sesi.peran() === 'ADMIN', klien = Sesi.peran() === 'KLIEN', p = d.proyek, r = d.rab;
  Shell.chip(p.kode + ' · ' + p.nama);
  if (!r && !ae) { ctx.el.innerHTML = '<div class="kartu">' + kosong('calculator', 'RAB belum tersedia', 'RAB proyek ini belum disetujui.') + '</div>'; return; }
  var S = ctx.st.editor && ctx.st.editor.rabId === (r ? r.id : 'baru') && ctx.st.editor.kotor ? ctx.st.editor : null;
  if (!S) {
    S = ctx.st.editor = { rabId: r ? r.id : 'baru', kotor: false, pilih: null, cari: '', hal: 1, panel: ae,
      header: { overhead: r ? (r.overhead != null ? r.overhead : Sesi.set('OH_DEFAULT', 10)) : Sesi.set('OH_DEFAULT', 10), ppn: r ? r.ppn : Sesi.set('PPN_DEFAULT', 11), smkk: r ? r.smkk : 0, catatan: r ? r.catatan || '' : '' },
      items: (d.items || []).map(function (x) { return Object.assign({}, x); }) };
  }
  Router.kotor = S.kotor;
  var terkunci = r && (r.status === 'Disetujui' || r.status === 'Diganti'), bisaUbah = ae;
  var draft = null; try { draft = JSON.parse(sessionStorage.getItem('draft_rab_' + pid) || 'null'); } catch (e) { }
  var tandaiKotor = function () { S.kotor = true; Router.kotor = true; var b = ctx.el.querySelector('[data-aksi="simpan"]'); if (b) b.classList.add('utama'); };

  ctx.el.innerHTML =
    '<div class="kartu" style="margin-bottom:16px"><div class="kepala-kartu" style="margin:0;align-items:center"><div class="tumbuh">' +
      '<div class="baris" style="gap:8px;margin-bottom:10px"><span class="lencana biru">' + ik('building-2') + esc(p.bidang) + '</span>' + (r ? '<span class="lencana biru">' + ik('shield-check') + esc(r.acuan_se || r.acuan_nama) + '</span><span class="lencana">' + ik('history') + 'Revisi ' + r.no + '</span>' + lencana(r.status) : '<span class="lencana amber">' + ik('pencil') + 'RAB baru</span>') + '</div>' +
      '<h2>' + esc(p.nama) + '</h2><p class="sub">' + esc(p.kode) + ' · ' + esc(p.lokasi || '-') + ' · wilayah harga ' + esc(p.wilayah || 'Umum') + (r ? ' · disusun ' + esc(r.dibuat_oleh || '') : '') + '</p></div>' +
      '<div class="aksi" style="align-items:center">' + (d.versi.length > 1 && ae ? '<select class="input" style="width:auto" data-versi aria-label="Pilih revisi">' + d.versi.map(function (v) { return '<option value="' + esc(v.id) + '"' + (r && v.id === r.id ? ' selected' : '') + '>Revisi ' + v.no + ' · ' + esc(v.status) + '</option>'; }).join('') + '</select><button class="btn hantu" data-aksi="banding">' + ik('git-compare') + 'Bandingkan Revisi</button>' : '') +
      (bisaUbah ? '<button class="btn garis-biru" data-aksi="tambah">' + ik('circle-plus') + 'Tambah Item dari AHSP</button>' : '') +
      (ae && r && (r.status === 'Draft' || r.status === 'Ditolak') ? '<button class="btn hijau" data-aksi="ajukan">' + ik('send') + 'Ajukan Persetujuan</button>' : '') +
      (admin && r && (r.status === 'Diajukan' || r.status === 'Draft') ? '<button class="btn hijau" data-aksi="setujui">' + ik('lock') + 'Setujui & Kunci</button>' : '') +
      (bisaUbah ? '<button class="btn' + (S.kotor ? ' utama' : '') + '" data-aksi="simpan">' + ik('save') + 'Simpan</button>' : '') + '</div></div></div>' +
    (draft && bisaUbah ? '<div class="spanduk amber" style="margin-bottom:16px">' + ik('sparkles', 'b') + '<div><b>Draft dari ' + esc(draft.sumber || 'AI') + ', perlu dicek</b> — ' + draft.items.length + ' item pekerjaan disiapkan otomatis' + (draft.asumsi ? ' (' + esc(draft.asumsi) + ')' : '') + '. Periksa volume & harga sebelum menyimpan.</div><div class="aksi"><button class="btn" data-aksi="tolak-draft">Tolak</button><button class="btn amber" data-aksi="terima-draft">Terima</button></div></div>' : '') +
    (terkunci && bisaUbah ? '<div class="spanduk biru" style="margin-bottom:16px">' + ik('lock', 'b') + '<div><b>RAB dikunci pada Revisi ' + r.no + '</b> — harga dibekukan. Perubahan volume/item akan disimpan sebagai <b>draft Revisi baru</b> secara otomatis.</div></div>' : '') +
    (r && r.status === 'Ditolak' && r.catatan ? '<div class="spanduk merah" style="margin-bottom:16px">' + ik('circle-x', 'b') + '<div><b>Dikembalikan Admin:</b> ' + esc(r.catatan) + '</div></div>' : '') +
    '<div class="grid rab-grid" style="grid-template-columns:minmax(0,1fr)' + (S.panel && !klien ? ' 360px' : '') + ';align-items:start">' +
      '<div class="kartu rapat"><div class="baris" style="padding:16px 20px;border-bottom:1px solid var(--garis)">' +
        '<div class="pencarian tumbuh" style="min-width:200px">' + ik('search') + '<input class="input" data-cari placeholder="Filter uraian / kode / kelompok…" value="' + esc(S.cari) + '" aria-label="Filter item"></div>' +
        (bisaUbah ? '<div class="baris" style="gap:8px;flex-wrap:nowrap"><label class="muted" for="oh" style="font-size:13px;white-space:nowrap">Biaya umum & keuntungan</label><input id="oh" class="input n" style="width:76px" type="number" step="0.5" min="0" data-h="overhead" value="' + esc(S.header.overhead) + '"><span class="muted">%</span></div>' +
          '<div class="baris" style="gap:8px;flex-wrap:nowrap"><label class="muted" for="ppn" style="font-size:13px">PPN</label><input id="ppn" class="input n" style="width:66px" type="number" step="0.5" min="0" data-h="ppn" value="' + esc(S.header.ppn) + '"><span class="muted">%</span></div>' : '') +
        '<button class="btn hantu kecil" data-aksi="xlsx">' + ik('file-spreadsheet', 'k') + 'Excel</button><button class="btn hantu kecil" data-aksi="pdf">' + ik('printer', 'k') + 'PDF</button>' +
        (ae && Sesi.boot.ai_aktif ? '<button class="btn hantu kecil" data-aksi="ai-draft">' + ik('sparkles', 'k') + 'Draft AI</button>' + (r ? '<button class="btn hantu kecil" data-aksi="ai-periksa">' + ik('shield-check', 'k') + 'Periksa AI</button>' : '') : '') +
        (ae && !S.panel ? '<button class="btn hantu kecil" data-aksi="panel">' + ik('panel-left', 'k') + 'Panel AHSP</button>' : '') + '</div>' +
        '<div id="tabel-rab"></div><div class="rab-total" id="total-rab"></div></div>' +
      (S.panel && !klien ? '<div class="kartu rapat analisa" id="panel-ahsp"></div>' : '') + '</div>';

  var gambarTotal = function () {
    var t = totalRab(S.items, S.header);
    ctx.el.querySelector('#total-rab').innerHTML = '<div><small>Biaya langsung</small><b>' + rupiah(t.bl) + '</b></div>' +
      '<div><small>Biaya SMKK</small>' + (bisaUbah ? '<input class="input n" style="width:150px;height:32px" type="number" min="0" step="1000" data-h="smkk" value="' + esc(S.header.smkk) + '" aria-label="Biaya SMKK">' : '<b>' + rupiah(t.smkk) + '</b>') + '</div>' +
      '<div><small>PPN ' + esc(S.header.ppn) + '%</small><b>' + rupiah(t.ppn) + '</b></div><div class="besar"><small>Total RAB</small><b>' + rupiah(t.total) + '</b></div>' +
      '<div><small>Dibulatkan</small><b>' + rupiah(t.bulat) + '</b></div><div class="muted" style="font-size:12.5px;flex-basis:100%">' + esc(terbilang(t.bulat)) + '</div>';
    return t;
  };
  var gambarTabel = function () {
    var t = totalRab(S.items, S.header), q = S.cari.toLowerCase(), no = 0, grup = '', per = 40;
    var tampil = S.items.map(function (it, i) { return { it: it, i: i }; }).filter(function (x) { return !q || (x.it.uraian + ' ' + (x.it.kode || '') + ' ' + x.it.kelompok).toLowerCase().indexOf(q) > -1; });
    var hal = Math.min(S.hal, Math.max(1, Math.ceil(tampil.length / per))), potong = tampil.slice((hal - 1) * per, hal * per);
    var el = ctx.el.querySelector('#tabel-rab');
    if (!S.items.length) { el.innerHTML = kosong('calculator', 'RAB masih kosong', 'Tambahkan pekerjaan dari daftar AHSP; harga satuan dihitung otomatis dari harga dasar.', bisaUbah ? '<button class="btn utama" data-aksi="tambah">' + ik('plus') + 'Tambah Item dari AHSP</button>' : ''); gambarTotal(); return; }
    el.innerHTML = '<div class="tabel-wrap"><table class="tbl"><thead><tr><th style="width:44px">No</th><th>Uraian Pekerjaan</th><th class="n" style="width:130px">Volume</th><th>Satuan</th><th class="n">Harga Satuan</th><th class="n">Jumlah</th><th class="n">Bobot</th>' + (bisaUbah ? '<th style="width:96px"></th>' : '') + '</tr></thead><tbody>' +
      potong.map(function (x) {
        var it = x.it, h = '';
        if (it.kelompok !== grup) { grup = it.kelompok; var sumGrup = S.items.filter(function (y) { return y.kelompok === grup; }).reduce(function (s, y) { return s + y._jml; }, 0); h += '<tr class="grup"><td colspan="5">' + esc(grup) + '</td><td class="n">' + rupiah(sumGrup) + '</td><td colspan="' + (bisaUbah ? 2 : 1) + '"></td></tr>'; }
        no++;
        var hsSel = !it.ahsp_id && bisaUbah ? '<input class="input n" style="width:130px" type="number" min="0" step="100" data-hs="' + x.i + '" value="' + esc(it.harga_satuan) + '" aria-label="Harga satuan">' : rupiah(it._hs);
        return h + '<tr class="' + (S.pilih === x.i ? 'dipilih' : '') + (ae ? ' klik' : '') + '" data-baris="' + x.i + '"><td class="muted">' + ((hal - 1) * per + no) + '</td><td>' + (it.kode ? '<div class="uraian-kode">' + esc(it.kode) + '</div>' : '') + esc(it.uraian) +
          (it.sumber === 'AI' || it.sumber === 'Desain' ? ' <span class="lencana amber" style="height:20px">' + ik('sparkles') + esc(it.sumber) + '</span>' : '') + '</td>' +
          '<td class="n">' + (bisaUbah ? '<input class="input n' + (num(it.volume) > 0 ? '' : ' salah') + '" type="number" min="0" step="any" data-vol="' + x.i + '" value="' + esc(it.volume) + '" aria-label="Volume ' + esc(it.uraian) + '">' : angka(it.volume, 3)) + '</td>' +
          '<td>' + esc(it.satuan) + '</td><td class="n">' + hsSel + '</td><td class="n">' + rupiah(it._jml) + '</td><td class="n">' + persen(it._bobot, 2) + '</td>' +
          (bisaUbah ? '<td><div class="baris" style="gap:2px;flex-wrap:nowrap"><button class="btn hantu ikon kecil" data-naik="' + x.i + '" aria-label="Naikkan">' + ik('arrow-up', 'k') + '</button><button class="btn hantu ikon kecil" data-turun="' + x.i + '" aria-label="Turunkan">' + ik('arrow-down', 'k') + '</button><button class="btn hantu ikon kecil" data-hapus="' + x.i + '" aria-label="Hapus item">' + ik('trash-2', 'k') + '</button></div></td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      (tampil.length > per ? '<div class="halaman">Item ' + ((hal - 1) * per + 1) + '–' + Math.min(hal * per, tampil.length) + ' dari ' + tampil.length + '<div class="nomor">' + Array.from({ length: Math.ceil(tampil.length / per) }, function (_, i) { return '<button class="' + (i + 1 === hal ? 'aktif' : '') + '" data-hal="' + (i + 1) + '">' + (i + 1) + '</button>'; }).join('') + '</div></div>' : '');
    gambarTotal();
  };
  var gambarPanel = function () {
    var el = ctx.el.querySelector('#panel-ahsp'); if (!el) return;
    var it = S.items[S.pilih];
    var kepala = '<div class="baris" style="padding:18px 20px;background:var(--biru-muda);border-bottom:1px solid var(--garis)">' + ik('chart-column') + '<h3 class="tumbuh">Analisa AHSP</h3><button class="btn hantu ikon kecil" data-aksi="tutup-panel" aria-label="Tutup panel">' + ik('x') + '</button></div>';
    if (!it) { el.innerHTML = kepala + '<div style="padding:20px" class="muted">Klik baris pekerjaan untuk melihat rincian upah, bahan, alat, dan biaya umum.</div>'; return; }
    if (!it.ahsp_id) { el.innerHTML = kepala + '<div style="padding:20px"><b>' + esc(it.uraian) + '</b><p class="muted">Item manual (lump sum / harga langsung) — tanpa analisa koefisien.</p><div class="baris"><span class="tumbuh muted">Harga satuan</span><b class="angka">' + rupiah(it._hs) + '</b></div></div>'; return; }
    el.innerHTML = kepala + '<div style="padding:20px">' + skel(60) + '</div>';
    var pakaiBeku = terkunci && r && !S.kotor && it.kunci;
    var janji = pakaiBeku ? Q('rab.analisa', { rab_id: r.id, kunci: it.kunci }) : Q('ahsp.detail', { id: it.ahsp_id, wilayah: p.wilayah, oh: S.header.overhead });
    janji.then(function (a) {
      if (S.items[S.pilih] !== it) return;
      var c = a.hitung; if (!c) return;
      var w = { Upah: '#0D4EA6', Bahan: '#1E6FD0', Alat: '#1B7F3B' };
      el.innerHTML = kepala + '<div style="padding:20px"><div style="background:var(--biru-muda);border:1px solid #C9D8F2;border-radius:10px;padding:14px 16px;margin-bottom:8px"><div class="uraian-kode">Kode: ' + esc(a.kode || (a.item && a.item.kode)) + '</div><b>' + esc(it.uraian) + '</b><div class="muted" style="font-size:13px">per ' + esc(it.satuan) + (a.beku ? ' · harga dibekukan saat disetujui' : ' · harga dasar terkini') + '</div></div>' +
        ['Upah', 'Bahan', 'Alat'].map(function (j) { return '<div class="baris-an"><span class="titik-warna" style="background:' + w[j] + '"></span>' + (j === 'Upah' ? 'Upah Tenaga Kerja' : j === 'Bahan' ? 'Bahan / Material' : 'Peralatan') + '<b>' + rupiah(c[j.toLowerCase()]) + '</b></div>'; }).join('') +
        '<div class="baris-an"><span class="titik-warna" style="background:var(--amber)"></span>Biaya umum & keuntungan<b>' + persen(c.oh, 1) + '</b></div>' +
        '<div class="baris" style="padding-top:14px"><span class="muted tumbuh">Harga Satuan Pekerjaan</span><b class="angka" style="font-size:20px;color:var(--biru)">' + rupiah(c.hsp) + '</b></div>' +
        '<details style="margin-top:14px"><summary style="cursor:pointer;font-weight:600">Rincian koefisien (' + c.rinci.length + ')</summary><div class="tabel-wrap" style="margin-top:8px"><table class="tbl" style="font-size:12.5px"><thead><tr><th>Komponen</th><th class="n">Koef</th><th class="n">Harga</th><th class="n">Jumlah</th></tr></thead><tbody>' +
          c.rinci.map(function (x) { return '<tr><td>' + esc(x.uraian) + '<div class="muted">' + esc(x.kode + ' · ' + x.satuan) + (x.ada ? '' : ' · <b style="color:var(--merah)">harga belum ada</b>') + '</div></td><td class="n">' + angka(x.koef, 4) + '</td><td class="n">' + rupiah(x.harga) + '</td><td class="n">' + rupiah(x.jumlah) + '</td></tr>'; }).join('') + '</tbody></table></div></details></div>';
    }, function (er) { el.innerHTML = kepala + '<div style="padding:20px" class="galat">' + esc(er.message) + '</div>'; });
  };
  gambarTabel(); gambarPanel();

  ctx.on('input', '[data-vol]', function (e, t) { var i = +t.getAttribute('data-vol'); S.items[i].volume = t.value; t.classList.toggle('salah', !(num(t.value) > 0)); tandaiKotor(); perbaruiBaris(i); });
  ctx.on('input', '[data-hs]', function (e, t) { var i = +t.getAttribute('data-hs'); S.items[i].harga_satuan = t.value; tandaiKotor(); perbaruiBaris(i); });
  ctx.on('input', '[data-h]', function (e, t) { S.header[t.getAttribute('data-h')] = num(t.value); tandaiKotor(); if (t.getAttribute('data-h') === 'smkk') { totalRab(S.items, S.header); var tt = totalRab(S.items, S.header); ctx.el.querySelectorAll('#total-rab b')[2].textContent = rupiah(tt.ppn); ctx.el.querySelectorAll('#total-rab b')[3].textContent = rupiah(tt.total); ctx.el.querySelectorAll('#total-rab b')[4].textContent = rupiah(tt.bulat); } else { gambarTabel(); if (S.pilih != null) gambarPanel(); } });
  function perbaruiBaris(i) {          // hitung ulang instan tanpa menggambar ulang input (fokus tetap)
    totalRab(S.items, S.header);
    var tr = ctx.el.querySelector('tr[data-baris="' + i + '"]'); if (tr) { var td = tr.children; td[5].textContent = rupiah(S.items[i]._jml); td[6].textContent = persen(S.items[i]._bobot, 2); }
    var semua = ctx.el.querySelectorAll('tr[data-baris]'); semua.forEach(function (row) { var k = +row.getAttribute('data-baris'); row.children[6].textContent = persen(S.items[k]._bobot, 2); });
    var tt = gambarTotal(); return tt;
  }
  ctx.on('input', '[data-cari]', debounce(function (e, t) { S.cari = t.value; S.hal = 1; gambarTabel(); }, 150));
  ctx.on('click', '[data-hal]', function (e, t) { S.hal = +t.getAttribute('data-hal'); gambarTabel(); });
  ctx.on('click', 'tr[data-baris]', function (e, t) {
    if (e.target.closest('input,button')) return; if (!ae) return;
    S.pilih = +t.getAttribute('data-baris');
    if (!S.panel) { S.panel = true; Router.tampilkan({ diam: true }); return; }
    ctx.el.querySelectorAll('tr.dipilih').forEach(function (x) { x.classList.remove('dipilih'); }); t.classList.add('dipilih'); gambarPanel();
  });
  ctx.on('click', '[data-hapus]', function (e, t) { var i = +t.getAttribute('data-hapus'); S.items.splice(i, 1); S.pilih = null; tandaiKotor(); gambarTabel(); gambarPanel(); });
  ctx.on('click', '[data-naik],[data-turun]', function (e, t) {
    var i = +(t.getAttribute('data-naik') || t.getAttribute('data-turun')), j = t.hasAttribute('data-naik') ? i - 1 : i + 1;
    if (j < 0 || j >= S.items.length) return; var a = S.items[i]; S.items[i] = S.items[j]; S.items[j] = a;
    if (S.items[i].kelompok !== S.items[j].kelompok) S.items[j].kelompok = S.items[i].kelompok;
    tandaiKotor(); gambarTabel();
  });
  ctx.aksi('panel', function () { S.panel = true; Router.tampilkan({ diam: true }); });
  ctx.aksi('tutup-panel', function () { S.panel = false; S.pilih = null; Router.tampilkan({ diam: true }); });
  ctx.on('change', '[data-versi]', function (e, t) { if (S.kotor && !confirm('Perubahan belum disimpan. Pindah revisi?')) { t.value = r.id; return; } S.kotor = false; Router.kotor = false; location.hash = '#/rab?p=' + pid + '&v=' + t.value; });

  ctx.aksi('simpan', function (b) {
    if (!S.items.length) { UI.toast('RAB belum berisi item.', 'warn'); return; }
    var nol = S.items.filter(function (it) { return !(num(it.volume) > 0); }).length;
    if (nol) { UI.toast(nol + ' item volumenya masih 0/kosong. Lengkapi dulu (kotak merah).', 'warn'); return; }
    var ohMin = Sesi.set('OH_MIN', 10), ohMax = Sesi.set('OH_MAX', 15);
    if (S.header.overhead < ohMin || S.header.overhead > ohMax) { UI.toast('Biaya umum & keuntungan harus ' + ohMin + '–' + ohMax + '%.', 'warn'); return; }
    var lanjut = function (alasan) {
      var payload = { proyek_id: pid, rab_id: r ? r.id : '', alasan: alasan || '', header: S.header, items: S.items.map(function (it) {
        return { id: terkunci ? '' : it.id, kunci: it.kunci, kelompok: it.kelompok, ahsp_id: it.ahsp_id, kode: it.kode, uraian: it.uraian, satuan: it.satuan, volume: num(it.volume), harga_satuan: num(it.harga_satuan || it._hs), sumber: it.sumber || 'Manual' }; }) };
      return UI.sibuk(b, function () {
        return T('rab.simpan', payload, { lengkap: true, sesudah: r && !terkunci ? [['rab.detail', { proyek_id: pid, rab_id: r.id }]] : null }).then(function (res) {
          S.kotor = false; Router.kotor = false; ctx.st.editor = null; UI.toast(res.pesan, 'ok');
          if (!r || terkunci || ctx.q.v !== res.data.id) location.hash = '#/rab?p=' + pid + '&v=' + res.data.id; else Router.muatUlang();
        }, function (er) { UI.toast(er.message, 'warn'); });
      });
    };
    if (terkunci) {
      var m = UI.modal({ judul: 'Simpan sebagai revisi baru', isi: '<p>RAB Revisi ' + r.no + ' sudah dikunci. Perubahan akan disimpan sebagai <b>draft Revisi baru</b> dengan harga dasar terkini.</p>' + isian('alasan', 'Alasan revisi', inp('alasan', '', { attr: ' placeholder="Contoh: penambahan pekerjaan pagar"' })),
        kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-ok>' + ik('save') + 'Simpan revisi</button>' });
      m.el.querySelector('[data-ok]').onclick = function () { var a = m.el.querySelector('input').value; m.tutup(); lanjut(a); };
    } else lanjut();
  });
  ctx.aksi('ajukan', function (b) { if (S.kotor) { UI.toast('Simpan perubahan dulu sebelum mengajukan.', 'warn'); return; } UI.sibuk(b, function () { return tulis('rab.ajukan', { rab_id: r.id }).catch(function () { }); }); });
  ctx.aksi('setujui', function () {
    if (S.kotor) { UI.toast('Simpan perubahan dulu.', 'warn'); return; }
    UI.konfirmasi('Setujui dan <b>kunci</b> RAB Revisi ' + r.no + '? Harga dasar & koefisien akan dibekukan untuk dokumen tender.', { ok: 'Setujui & kunci' }).then(function (y) { if (y) tulis('rab.setujui', { rab_id: r.id }).catch(function () { }); });
  });
  ctx.aksi('tambah', function () { dialogTambahItem(p, S, function () { tandaiKotor(); gambarTabel(); }); });
  ctx.aksi('terima-draft', function () {
    draft.items.forEach(function (x) { S.items.push({ kunci: '', kelompok: x.kelompok || 'Umum', ahsp_id: x.ahsp_id || '', kode: x.kode || '', uraian: x.uraian, satuan: x.satuan, volume: x.volume, harga_satuan: x.harga_satuan || 0, upah: x.upah || 0, bahan: x.bahan || 0, alat: x.alat || 0, sumber: x.sumberItem || 'AI' }); });
    sessionStorage.removeItem('draft_rab_' + pid); tandaiKotor();
    // item AHSP dari draft butuh komponen upah/bahan/alat → ambil dari katalog
    Q('ahsp.list', { wilayah: p.wilayah }).then(function (k) { var ix = {}; k.item.forEach(function (a) { ix[a.id] = a; }); S.items.forEach(function (it) { var a = ix[it.ahsp_id]; if (a && !num(it.upah) && !num(it.bahan) && !num(it.alat)) { it.upah = a.upah; it.bahan = a.bahan; it.alat = a.alat; } }); Router.tampilkan({ diam: true }); UI.toast('Draft diterima. Periksa lalu tekan Simpan.', 'ok'); });
  });
  ctx.aksi('tolak-draft', function () { sessionStorage.removeItem('draft_rab_' + pid); Router.tampilkan({ diam: true }); });
  ctx.aksi('banding', function () { dialogBanding(pid, d.versi); });
  ctx.aksi('xlsx', function () { eksporRab('xlsx', p, r, S); });
  ctx.aksi('pdf', function () { eksporRab('pdf', p, r, S); });
  ctx.aksi('ai-draft', function () { dialogDraftAi(pid, S); });
  ctx.aksi('ai-periksa', function (b) {
    UI.sibuk(b, function () {
      return T('ai.periksaRab', { rab_id: r.id }).then(function (h) {
        UI.modal({ judul: 'Hasil pemeriksaan RAB', lebar: 'lebar', isi: (h.ringkasan ? '<p>' + esc(h.ringkasan) + '</p>' : '') + (h.galat_ai ? '<div class="spanduk amber" style="margin-bottom:12px">' + ik('triangle-alert') + '<div>AI tidak tersedia: ' + esc(h.galat_ai) + '. Hanya pemeriksaan otomatis yang ditampilkan.</div></div>' : '') +
          (h.temuan.length ? '<div class="grid" style="gap:10px">' + h.temuan.map(function (t) { return '<div class="spanduk ' + (t.tingkat === 'tinggi' ? 'merah' : t.tingkat === 'sedang' ? 'amber' : 'biru') + '">' + ik(t.tingkat === 'tinggi' ? 'circle-alert' : 'info') + '<div><b>' + esc(t.item) + '</b> — ' + esc(t.pesan) + (t.ai ? ' <span class="lencana" style="height:20px">AI</span>' : '') + '</div></div>'; }).join('') + '</div>' : kosong('circle-check', 'Tidak ada temuan berarti', 'RAB terlihat wajar. Tetap periksa ulang secara manual.')) });
      }, function (er) { UI.toast(er.message, 'bad'); });
    });
  });
}

function dialogTambahItem(p, S, selesai) {
  var kelompokAda = S.items.map(function (x) { return x.kelompok; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
  var m = UI.modal({ judul: 'Tambah item pekerjaan', lebar: 'sangat-lebar', isi:
    '<div class="tab" style="margin-bottom:14px"><button class="aktif" data-mode="ahsp">Dari daftar AHSP</button><button data-mode="manual">Item manual / lump sum</button></div>' +
    '<div class="grid g3" style="margin-bottom:14px;gap:12px">' + isian('kelompok', 'Masukkan ke kelompok', '<input class="input" id="f-kelompok" name="kelompok" list="dl-kel" placeholder="Kosong = pakai divisi AHSP"><datalist id="dl-kel">' + kelompokAda.map(function (k) { return '<option value="' + esc(k) + '">'; }).join('') + '</datalist>') +
      '<div class="isian"><label class="lbl" for="f-bid">Bidang</label><select class="input" id="f-bid"><option value="">Semua bidang</option>' + Sesi.boot.bidang.map(function (b) { return '<option' + (b === p.bidang ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></div>' +
      '<div class="isian"><label class="lbl" for="f-q">Cari</label><input class="input" id="f-q" placeholder="mis. beton, galian, bata"></div></div><div id="daftar-ahsp">' + skel(200) + '</div>',
    kaki: '<span class="muted tumbuh" id="jml-tambah">0 item ditambahkan</span><button class="btn biru" data-tutup>Selesai</button>' });
  var tambah = 0, mode = 'ahsp', katalog = [], el = m.el.querySelector('#daftar-ahsp');
  var kel = function () { return m.el.querySelector('#f-kelompok').value.trim(); };
  var gambar = function () {
    if (mode === 'manual') {
      el.innerHTML = '<form class="form" id="f-manual"><div class="grid g3">' + isian('uraian', 'Uraian pekerjaan', inp('uraian', '')) + isian('satuan', 'Satuan', inp('satuan', 'ls')) + isian('harga_satuan', 'Harga satuan (Rp)', inp('harga_satuan', '', { type: 'number', kelas: 'n', attr: ' min="0"' })) + '</div>' +
        '<div class="grid g3">' + isian('volume', 'Volume', inp('volume', '1', { type: 'number', kelas: 'n', attr: ' step="any" min="0"' })) + '</div><div><button class="btn utama" type="submit">' + ik('plus') + 'Tambahkan</button></div></form>';
      el.querySelector('form').onsubmit = function (e) { e.preventDefault(); var d = dataForm(e.target); if (!d.uraian) { UI.toast('Isi uraian.', 'warn'); return; }
        S.items.push({ kunci: '', kelompok: kel() || 'Umum', ahsp_id: '', kode: '', uraian: d.uraian, satuan: d.satuan || 'ls', volume: num(d.volume) || 1, harga_satuan: num(d.harga_satuan), sumber: 'Manual' });
        tambah++; m.el.querySelector('#jml-tambah').textContent = tambah + ' item ditambahkan'; e.target.reset(); selesai(); };
      return;
    }
    var bid = m.el.querySelector('#f-bid').value, q = m.el.querySelector('#f-q').value.toLowerCase();
    var rows = katalog.filter(function (a) { return (!bid || a.bidang === bid) && (!q || (a.kode + ' ' + a.uraian + ' ' + a.divisi).toLowerCase().indexOf(q) > -1); }).slice(0, 150);
    el.innerHTML = rows.length ? '<div class="tabel-wrap" style="max-height:52vh"><table class="tbl"><thead><tr><th>Kode</th><th>Uraian</th><th>Divisi</th><th>Satuan</th><th class="n">Harga satuan</th><th></th></tr></thead><tbody>' +
      rows.map(function (a) { return '<tr><td class="uraian-kode">' + esc(a.kode) + (a.contoh ? ' <span class="lencana amber" style="height:18px">contoh</span>' : '') + '</td><td>' + esc(a.uraian) + '</td><td class="muted">' + esc(a.divisi) + '</td><td>' + esc(a.satuan) + '</td><td class="n">' + rupiah(a.hsp) + '</td><td><button class="btn kecil biru" data-ambil="' + esc(a.id) + '">' + ik('plus', 'k') + 'Tambah</button></td></tr>'; }).join('') + '</tbody></table></div>'
      : kosong('search', 'AHSP tidak ditemukan', 'Ubah kata pencarian atau bidang. Tambah/impor AHSP di menu Harga & AHSP.');
  };
  Q('ahsp.list', { wilayah: p.wilayah }).then(function (k) { katalog = k.item; gambar(); }, function (er) { el.innerHTML = '<div class="galat">' + esc(er.message) + '</div>'; });
  m.el.addEventListener('input', debounce(function (e) { if (e.target.id === 'f-q') gambar(); }, 120));
  m.el.addEventListener('change', function (e) { if (e.target.id === 'f-bid') gambar(); });
  m.el.addEventListener('click', function (e) {
    var md = e.target.closest('[data-mode]'); if (md) { mode = md.getAttribute('data-mode'); m.el.querySelectorAll('[data-mode]').forEach(function (b) { b.classList.toggle('aktif', b === md); }); gambar(); return; }
    var b = e.target.closest('[data-ambil]'); if (!b) return;
    var a = katalog.filter(function (x) { return x.id === b.getAttribute('data-ambil'); })[0];
    S.items.push({ kunci: '', kelompok: kel() || a.divisi || 'Umum', ahsp_id: a.id, kode: a.kode, uraian: a.uraian, satuan: a.satuan, volume: '', upah: a.upah, bahan: a.bahan, alat: a.alat, sumber: 'Manual' });
    // urutkan agar item satu kelompok berdampingan
    var urut = []; S.items.forEach(function (x) { if (urut.indexOf(x.kelompok) < 0) urut.push(x.kelompok); });
    S.items.sort(function (x, y) { return urut.indexOf(x.kelompok) - urut.indexOf(y.kelompok); });
    tambah++; m.el.querySelector('#jml-tambah').textContent = tambah + ' item ditambahkan — isi volumenya di tabel'; b.innerHTML = ik('check', 'k') + 'Ditambah'; b.classList.remove('biru'); selesai();
  });
}

function dialogBanding(pid, versi) {
  var opsi = versi.map(function (v) { return [v.id, 'Revisi ' + v.no + ' · ' + v.status]; });
  var m = UI.modal({ judul: 'Bandingkan revisi RAB', lebar: 'sangat-lebar', isi: '<div class="grid g2" style="gap:12px;margin-bottom:14px">' + isian('a', 'Revisi lama', pilihan('a', opsi, versi[versi.length > 1 ? 1 : 0].id)) + isian('b', 'Revisi baru', pilihan('b', opsi, versi[0].id)) + '</div><div id="hasil-banding"></div>' });
  var muat = function () {
    var a = m.el.querySelector('[name=a]').value, b = m.el.querySelector('[name=b]').value, el = m.el.querySelector('#hasil-banding'); el.innerHTML = skel(160);
    Q('rab.bandingkan', { a: a, b: b }).then(function (h) {
      var beda = h.baris.filter(function (x) { return x.status !== 'Sama'; });
      el.innerHTML = '<div class="baris" style="margin-bottom:10px"><span class="lencana">Revisi ' + h.a.no + ': ' + rupiah(h.a.total) + '</span>' + ik('arrow-right') + '<span class="lencana biru">Revisi ' + h.b.no + ': ' + rupiah(h.b.total) + '</span><b style="color:' + (h.b.total > h.a.total ? 'var(--merah)' : 'var(--hijau)') + '">' + (h.b.total >= h.a.total ? '+' : '') + rupiah(h.b.total - h.a.total) + '</b></div>' +
        (beda.length ? '<div class="tabel-wrap" style="max-height:55vh"><table class="tbl"><thead><tr><th>Status</th><th>Uraian</th><th class="n">Volume lama → baru</th><th class="n">Harga satuan lama → baru</th><th class="n">Selisih jumlah</th></tr></thead><tbody>' +
          beda.map(function (x) { return '<tr><td>' + lencana(x.status === 'Baru' ? 'Berjalan' : x.status === 'Dihapus' ? 'Ditolak' : 'Diajukan', x.status) + '</td><td>' + esc(x.uraian) + '</td><td class="n">' + angka(x.vol_a, 3) + ' → ' + angka(x.vol_b, 3) + '</td><td class="n">' + rupiah(x.hs_a) + ' → ' + rupiah(x.hs_b) + '</td><td class="n">' + rupiah(x.jml_b - x.jml_a) + '</td></tr>'; }).join('') + '</tbody></table></div>' : kosong('circle-check', 'Tidak ada perbedaan', 'Kedua revisi berisi item yang sama.'));
    }, function (er) { el.innerHTML = '<div class="galat">' + esc(er.message) + '</div>'; });
  };
  m.el.addEventListener('change', muat); muat();
}

function dialogDraftAi(pid, S) {
  var gambar = null;
  var m = UI.modal({ judul: 'Draft RAB dengan AI', lebar: 'lebar', isi: '<form class="form">' + isian('deskripsi', 'Deskripsi pekerjaan', '<textarea class="input" id="f-deskripsi" name="deskripsi" placeholder="Contoh: Rumah tinggal 1 lantai 8×12 m, pondasi batu kali, dinding bata plester aci, lantai keramik 40×40, atap baja ringan"></textarea>') +
    '<div class="isian"><span class="lbl">Gambar denah (opsional)</span><label class="foto-drop">' + ik('upload') + '<span id="nama-denah">Pilih gambar denah / sketsa</span><input type="file" accept="image/*" hidden id="f-denah"></label></div>' +
    '<div class="spanduk amber">' + ik('triangle-alert') + '<div>Hasil AI berupa <b>draft</b>: volume diberi tanda "perlu dicek" dan baru masuk RAB setelah Anda menerimanya lalu menyimpan.</div></div></form>',
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-ok>' + ik('sparkles') + 'Buat draft</button>' });
  m.el.querySelector('#f-denah').onchange = function (e) { var f = e.target.files[0]; if (!f) return; kecilkanGambar(f, 1600, 0.8).then(function (u) { gambar = u; m.el.querySelector('#nama-denah').textContent = f.name; }, function (er) { UI.toast(er.message, 'bad'); }); };
  m.el.querySelector('[data-ok]').onclick = function (e) {
    var des = m.el.querySelector('textarea').value.trim(); if (!des && !gambar) { UI.toast('Tulis deskripsi atau pilih gambar denah.', 'warn'); return; }
    UI.sibuk(e.currentTarget, function () {
      return T('ai.draftRab', { proyek_id: pid, deskripsi: des, gambar: gambar, mime: 'image/jpeg', overhead: S.header.overhead }, { batasMs: 120000 }).then(function (h) {
        sessionStorage.setItem('draft_rab_' + pid, JSON.stringify({ sumber: 'AI (' + h.penyedia + ')', asumsi: h.asumsi, items: h.items.map(function (x) { x.sumberItem = 'AI'; x.uraian = x.uraian + (x.cocok ? '' : ' (perlu dicek)'); return x; }) }));
        m.tutup(); Router.tampilkan({ diam: true });
      }, function (er) { UI.toast(er.message + ' Anda tetap bisa menambah item secara manual.', 'bad'); });
    });
  };
}

function eksporRab(jenis, p, r, S) {
  var t = totalRab(S.items, S.header), u = Sesi.boot.usaha, judul = 'RAB ' + p.nama + (r ? ' — Revisi ' + r.no : '');
  if (jenis === 'xlsx') {
    var baris = [[{ v: judul, b: true }], [p.kode + ' · ' + (p.lokasi || '') + ' · ' + p.bidang], [], ['No', 'Uraian Pekerjaan', 'Kode', 'Volume', 'Satuan', 'Harga Satuan (Rp)', 'Jumlah (Rp)', 'Bobot (%)'].map(function (x) { return { v: x, b: true }; })];
    var grup = '', no = 0;
    S.items.forEach(function (it) { if (it.kelompok !== grup) { grup = it.kelompok; baris.push([{ v: grup, b: true }]); } baris.push([++no, it.uraian, it.kode || '', { v: num(it.volume), f: 'des' }, it.satuan, it._hs, it._jml, { v: Math.round(it._bobot * 100) / 100, f: 'des' }]); });
    baris.push([], ['', { v: 'Biaya langsung', b: true }, '', '', '', '', { v: t.bl, b: true }], ['', 'Biaya penerapan SMKK', '', '', '', '', t.smkk], ['', 'PPN ' + S.header.ppn + '%', '', '', '', '', t.ppn], ['', { v: 'TOTAL', b: true }, '', '', '', '', { v: t.total, b: true }], ['', 'Dibulatkan', '', '', '', '', t.bulat], ['', 'Terbilang: ' + terbilang(t.bulat)]);
    Ekspor.unduh(Ekspor.xlsx([{ nama: 'RAB', baris: baris, lebar: [6, 60, 14, 12, 9, 18, 20, 10] }]), 'RAB ' + p.kode + (r ? ' Rev' + r.no : '') + '.xlsx');
    return;
  }
  var grup = '', no = 0;
  var isi = Ekspor.kop(u, 'RENCANA ANGGARAN BIAYA', (r ? 'Revisi ' + r.no + ' · ' + r.status : 'Draft') + ' · dicetak ' + tglId(hariIni(), true)) +
    '<table style="width:auto;margin-bottom:10pt"><tr><td>Pekerjaan</td><td><b>' + esc(p.nama) + '</b></td></tr><tr><td>Lokasi</td><td>' + esc(p.lokasi || '-') + '</td></tr><tr><td>Bidang</td><td>' + esc(p.bidang) + '</td></tr>' + (r ? '<tr><td>Acuan</td><td>' + esc(r.acuan_nama) + '</td></tr>' : '') + '</table>' +
    '<table><thead><tr><th>No</th><th>Uraian Pekerjaan</th><th class="n">Volume</th><th>Sat.</th><th class="n">Harga Satuan</th><th class="n">Jumlah</th></tr></thead><tbody>' +
    S.items.map(function (it) { var h = ''; if (it.kelompok !== grup) { grup = it.kelompok; h = '<tr class="g"><td colspan="6">' + esc(grup) + '</td></tr>'; } return h + '<tr><td>' + (++no) + '</td><td>' + esc(it.uraian) + '</td><td class="n">' + angka(it.volume, 3) + '</td><td>' + esc(it.satuan) + '</td><td class="n">' + rupiah(it._hs) + '</td><td class="n">' + rupiah(it._jml) + '</td></tr>'; }).join('') +
    '</tbody><tfoot><tr><td colspan="5">Biaya langsung</td><td class="n">' + rupiah(t.bl) + '</td></tr><tr><td colspan="5">Biaya penerapan SMKK</td><td class="n">' + rupiah(t.smkk) + '</td></tr><tr><td colspan="5">PPN ' + esc(S.header.ppn) + '%</td><td class="n">' + rupiah(t.ppn) + '</td></tr>' +
    '<tr><td colspan="5">TOTAL (dibulatkan)</td><td class="n">' + rupiah(t.bulat) + '</td></tr></tfoot></table><p><i>Terbilang: ' + esc(terbilang(t.bulat)) + '</i></p>' +
    '<div class="ttd"><div class="kecil">Dibuat dengan ' + NAMA_APP + '</div><div class="kanan">' + esc(Sesi.set('KOTA_TTD', '')) + ', ' + tglId(hariIni(), true) + '<br>' + esc(Sesi.set('JABATAN_TTD', '')) + '<br><br><br><br><b>' + esc(Sesi.set('PENANDATANGAN', '') || '(....................)') + '</b></div></div>';
  Ekspor.cetak(judul, isi);
}
