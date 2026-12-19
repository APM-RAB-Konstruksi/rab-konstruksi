/* Harga & AHSP — harga dasar (+riwayat), AHSP (+koefisien), HSD alat, versi acuan, impor CSV/Spreadsheet (pindai → jalankan). */
'use strict';
Router.daftar('harga', {
  judul: 'Harga & AHSP', kerangka: 'tabel',
  muat: function (q) { var t = q.tab || 'harga'; return t === 'harga' ? [['harga.list', {}]] : t === 'ahsp' ? [['acuan.list', {}], ['ahsp.list', q.v ? { versi_id: q.v } : {}]] : t === 'alat' ? [['alat.list', {}]] : t === 'acuan' ? [['acuan.list', {}]] : [['acuan.list', {}]]; },
  render: function (ctx) {
    var tab = ctx.q.tab || 'harga', admin = Sesi.peran() === 'ADMIN';
    var tabs = [['harga', 'Harga Dasar'], ['ahsp', 'AHSP'], ['alat', 'HSD Alat'], ['acuan', 'Versi Acuan'], ['impor', 'Impor']];
    var kepala = '<div class="tab" style="margin-bottom:18px">' + tabs.map(function (t) { return '<a href="#/harga?tab=' + t[0] + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + t[1] + '</a>'; }).join('') + '</div><div id="isi-harga"></div>';
    var f = { harga: tabHarga, ahsp: tabAhsp, alat: tabAlat, acuan: tabAcuan, impor: tabImpor }[tab] || tabHarga;
    return f(ctx).then(function (html) { if (!ctx.basi()) ctx.el.innerHTML = kepala + html; });
  }
});

/* ------------------------------ Harga dasar ------------------------------ */
function tabHarga(ctx) {
  return Q('harga.list', {}).then(function (rows) {
    var st = ctx.st; st.jenis = st.jenis || ''; st.cari = st.cari || ''; st.wil = st.wil || '';
    var wil = rows.map(function (r) { return r.wilayah; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    ctx.nanti(function () {
      var gambar = function () {
        var q = st.cari.toLowerCase(), isi = rows.filter(function (r) { return (!st.jenis || r.jenis === st.jenis) && (!st.wil || r.wilayah === st.wil) && (!q || (r.kode + ' ' + r.nama).toLowerCase().indexOf(q) > -1); });
        ctx.el.querySelector('#tbl-harga').innerHTML = isi.length ? '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Jenis</th><th>Nama</th><th>Satuan</th><th class="n">Harga (Rp)</th><th>Wilayah</th><th>Sumber</th><th>Diperbarui</th><th></th></tr></thead><tbody>' +
          isi.map(function (r) { return '<tr><td class="uraian-kode">' + esc(r.kode) + '</td><td>' + lencana(r.jenis === 'Upah' ? 'Perencanaan' : r.jenis === 'Alat' ? 'Selesai' : 'Draft', r.jenis) + '</td><td>' + esc(r.nama) + '</td><td>' + esc(r.satuan) + '</td><td class="n">' + rupiah(r.harga) + '</td><td class="muted">' + esc(r.wilayah) + '</td><td class="muted" style="font-size:12.5px">' + esc(r.sumber || '-') + '</td><td class="muted">' + tglId((r.diperbarui || '').slice(0, 10)) + '</td>' +
            '<td><div class="baris" style="gap:2px;flex-wrap:nowrap"><button class="btn hantu ikon kecil" data-riwayat="' + esc(r.kode) + '" aria-label="Riwayat harga">' + ik('history', 'k') + '</button><button class="btn hantu ikon kecil" data-ubah="' + esc(r.id) + '" aria-label="Ubah">' + ik('pencil', 'k') + '</button>' + (Sesi.peran() === 'ADMIN' ? '<button class="btn hantu ikon kecil" data-hapus="' + esc(r.id) + '" aria-label="Hapus">' + ik('trash-2', 'k') + '</button>' : '') + '</div></td></tr>'; }).join('') + '</tbody></table></div><div class="halaman">' + isi.length + ' dari ' + rows.length + ' harga dasar</div>'
          : kosong('search', 'Harga tidak ditemukan', 'Ubah filter, atau tambah/impor harga dasar.');
      };
      gambar();
      ctx.on('input', '[data-fh]', debounce(function (e, t) { st[t.getAttribute('data-fh')] = t.value; gambar(); }, 120));
      ctx.on('change', 'select[data-fh]', function (e, t) { st[t.getAttribute('data-fh')] = t.value; gambar(); });
      ctx.aksi('tambah-harga', function () { formHarga({}); });
      ctx.on('click', '[data-ubah]', function (e, t) { formHarga(rows.filter(function (r) { return r.id === t.getAttribute('data-ubah'); })[0]); });
      ctx.on('click', '[data-hapus]', function (e, t) { var r = rows.filter(function (x) { return x.id === t.getAttribute('data-hapus'); })[0]; UI.konfirmasi('Hapus harga <b>' + esc(r.kode + ' ' + r.nama) + '</b>? AHSP yang memakainya akan bernilai 0 untuk komponen ini.', { bahaya: true, ok: 'Hapus' }).then(function (y) { if (y) tulis('harga.hapus', { id: r.id }).catch(function () { }); }); });
      ctx.on('click', '[data-riwayat]', function (e, t) {
        var kode = t.getAttribute('data-riwayat'), l = UI.laci({ judul: 'Riwayat harga ' + kode, isi: skel(200) });
        Q('harga.riwayat', { kode: kode }, { ttl: 0 }).then(function (rw) {
          var urut = rw.slice().reverse();
          l.badan.innerHTML = (urut.length > 1 ? '<div id="spark" style="margin-bottom:16px"></div>' : '') + (rw.length ? '<table class="tbl"><thead><tr><th>Tanggal</th><th class="n">Lama</th><th class="n">Baru</th><th>Oleh</th></tr></thead><tbody>' + rw.map(function (x) { return '<tr><td>' + tglId(x.tanggal) + '</td><td class="n">' + (x.harga_lama === '' ? '-' : rupiah(x.harga_lama)) + '</td><td class="n">' + rupiah(x.harga_baru) + '</td><td class="muted">' + esc(x.oleh) + '</td></tr>'; }).join('') + '</tbody></table>' : kosong('history', 'Belum ada riwayat', ''));
          if (urut.length > 1) Grafik.garis(l.badan.querySelector('#spark'), urut.map(function (x) { return tglId(x.tanggal.slice(0, 10)); }), [{ nama: 'Harga', warna: '#0D4EA6', data: urut.map(function (x) { return num(x.harga_baru); }) }], { tinggi: 180, kiri: 70, fmt: ringkas, legenda: false });
        });
      });
    });
    return '<div class="kartu rapat"><div class="baris" style="padding:18px 20px"><h2 class="tumbuh" style="margin:0">Harga Dasar</h2>' +
      '<select class="input" style="width:auto" data-fh="jenis" aria-label="Jenis"><option value="">Semua jenis</option>' + ['Upah', 'Bahan', 'Alat'].map(function (j) { return '<option' + (st.jenis === j ? ' selected' : '') + '>' + j + '</option>'; }).join('') + '</select>' +
      '<select class="input" style="width:auto" data-fh="wil" aria-label="Wilayah"><option value="">Semua wilayah</option>' + wil.map(function (w) { return '<option' + (st.wil === w ? ' selected' : '') + '>' + esc(w) + '</option>'; }).join('') + '</select>' +
      '<div class="pencarian" style="min-width:220px">' + ik('search') + '<input class="input" data-fh="cari" placeholder="Cari kode / nama…" value="' + esc(st.cari) + '" aria-label="Cari"></div>' +
      '<button class="btn utama" data-aksi="tambah-harga">' + ik('plus') + 'Tambah</button></div><div id="tbl-harga"></div></div>';
  });
}
function formHarga(r) {
  var m = UI.modal({ judul: r.id ? 'Ubah harga ' + r.kode : 'Tambah harga dasar', isi: '<form class="form" novalidate><div class="grid g2">' + isian('kode', 'Kode', inp('kode', r.kode, { attr: ' placeholder="mis. M.21"' })) + isian('jenis', 'Jenis', pilihan('jenis', ['Upah', 'Bahan', 'Alat'], r.jenis || 'Bahan')) + '</div>' +
    isian('nama', 'Nama', inp('nama', r.nama)) + '<div class="grid g2">' + isian('satuan', 'Satuan', inp('satuan', r.satuan)) + isian('harga', 'Harga (Rp)', inp('harga', r.harga, { type: 'number', kelas: 'n', attr: ' min="0" step="any"' })) + '</div>' +
    '<div class="grid g2">' + isian('wilayah', 'Wilayah', inp('wilayah', r.wilayah || Sesi.set('WILAYAH_DEFAULT', 'Umum'))) + isian('sumber', 'Sumber', inp('sumber', r.sumber, { attr: ' placeholder="mis. HSPK Kota 2026"' })) + '</div></form>',
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-ok>' + ik('save') + 'Simpan</button>' });
  m.el.querySelector('[data-ok]').onclick = function (e) { var f = m.el.querySelector('form'), d = dataForm(f); d.id = r.id || ''; UI.sibuk(e.currentTarget, function () { return tulis('harga.simpan', d, { form: f }).then(m.tutup, function () { }); }); };
}

/* ---------------------------------- AHSP ---------------------------------- */
function tabAhsp(ctx) {
  return Promise.all([Q('acuan.list', {}), Q('ahsp.list', ctx.q.v ? { versi_id: ctx.q.v } : {})]).then(function (h) {
    var acuan = h[0], d = h[1], st = ctx.st; st.cariA = st.cariA || ''; st.bid = st.bid || '';
    ctx.nanti(function () {
      var gambar = function () {
        var q = st.cariA.toLowerCase(), isi = d.item.filter(function (a) { return (!st.bid || a.bidang === st.bid) && (!q || (a.kode + ' ' + a.uraian + ' ' + a.divisi).toLowerCase().indexOf(q) > -1); }), lim = isi.slice(0, 300);
        ctx.el.querySelector('#tbl-ahsp').innerHTML = isi.length ? '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Uraian pekerjaan</th><th>Bidang · Divisi</th><th>Satuan</th><th class="n">Upah</th><th class="n">Bahan</th><th class="n">Alat</th><th class="n">HSP (OH ' + (d.item[0] ? d.item[0].oh : 10) + '%)</th></tr></thead><tbody>' +
          lim.map(function (a) { return '<tr class="klik" data-ahsp="' + esc(a.id) + '" tabindex="0"><td class="uraian-kode">' + esc(a.kode) + (a.contoh ? ' <span class="lencana amber" style="height:18px">contoh</span>' : '') + '</td><td>' + esc(a.uraian) + '</td><td class="muted">' + esc(a.bidang) + '<br>' + esc(a.divisi) + '</td><td>' + esc(a.satuan) + '</td><td class="n">' + rupiah(a.upah) + '</td><td class="n">' + rupiah(a.bahan) + '</td><td class="n">' + rupiah(a.alat) + '</td><td class="n"><b>' + rupiah(a.hsp) + '</b></td></tr>'; }).join('') +
          '</tbody></table></div><div class="halaman">' + (isi.length > 300 ? 'Menampilkan 300 pertama dari ' : '') + isi.length + ' AHSP</div>' : kosong('book-open', 'AHSP tidak ditemukan', 'Ubah filter, tambah AHSP, atau impor dari template.');
      };
      gambar();
      ctx.on('input', '[data-fa]', debounce(function (e, t) { st[t.getAttribute('data-fa')] = t.value; gambar(); }, 120));
      ctx.on('change', 'select[data-fa]', function (e, t) { st[t.getAttribute('data-fa')] = t.value; gambar(); });
      ctx.on('change', '[data-versi-ahsp]', function (e, t) { location.hash = '#/harga?tab=ahsp&v=' + t.value; });
      ctx.on('click', '[data-ahsp]', function (e, t) { detailAhsp(t.getAttribute('data-ahsp'), d.versi_id); });
      ctx.aksi('tambah-ahsp', function () { formAhsp({ versi_id: d.versi_id }); });
    });
    return '<div class="kartu rapat"><div class="baris" style="padding:18px 20px"><h2 class="tumbuh" style="margin:0">Analisa Harga Satuan Pekerjaan</h2>' +
      '<select class="input" style="width:auto;max-width:320px" data-versi-ahsp aria-label="Versi acuan">' + acuan.map(function (v) { return '<option value="' + esc(v.id) + '"' + (v.id === d.versi_id ? ' selected' : '') + '>' + esc(v.nama) + (v.status === 'Aktif' ? ' (aktif)' : '') + '</option>'; }).join('') + '</select>' +
      '<select class="input" style="width:auto" data-fa="bid" aria-label="Bidang"><option value="">Semua bidang</option>' + Sesi.boot.bidang.map(function (b) { return '<option' + (st.bid === b ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select>' +
      '<div class="pencarian" style="min-width:220px">' + ik('search') + '<input class="input" data-fa="cariA" placeholder="Cari AHSP…" value="' + esc(st.cariA) + '" aria-label="Cari AHSP"></div>' +
      '<button class="btn utama" data-aksi="tambah-ahsp">' + ik('plus') + 'Tambah AHSP</button></div><div id="tbl-ahsp"></div></div>';
  });
}
function detailAhsp(id, versi) {
  var l = UI.laci({ judul: 'Detail AHSP', isi: skel(240) });
  Q('ahsp.detail', { id: id }).then(function (a) {
    var c = a.hitung;
    l.badan.innerHTML = '<div class="uraian-kode">' + esc(a.kode) + '</div><h3>' + esc(a.uraian) + '</h3><p class="sub">' + esc(a.bidang + ' · ' + a.divisi + ' · per ' + a.satuan) + '</p>' +
      '<table class="tbl" style="margin:14px 0"><thead><tr><th>Komponen</th><th class="n">Koef.</th><th class="n">Harga</th><th class="n">Jumlah</th></tr></thead><tbody>' +
      ['Upah', 'Bahan', 'Alat'].map(function (j) { var r = c.rinci.filter(function (x) { return x.jenis === j; }); return r.length ? '<tr class="grup"><td colspan="4">' + j + '</td></tr>' + r.map(function (x) { return '<tr><td>' + esc(x.uraian) + '<div class="muted" style="font-size:12px">' + esc(x.kode + ' · ' + x.satuan) + (x.ada ? '' : ' · <b style="color:var(--merah)">harga belum ada</b>') + '</div></td><td class="n">' + angka(x.koef, 4) + '</td><td class="n">' + rupiah(x.harga) + '</td><td class="n">' + rupiah(x.jumlah) + '</td></tr>'; }).join('') : ''; }).join('') +
      '</tbody><tfoot><tr><td colspan="3">D. Jumlah upah + bahan + alat</td><td class="n">' + rupiah(c.d) + '</td></tr><tr><td colspan="3">E. Biaya umum & keuntungan ' + persen(c.oh) + '</td><td class="n">' + rupiah(c.e) + '</td></tr><tr><td colspan="3">F. Harga satuan pekerjaan (D+E)</td><td class="n">' + rupiah(c.hsp) + '</td></tr></tfoot></table>' +
      (a.catatan ? '<p class="muted">Catatan: ' + esc(a.catatan) + '</p>' : '') + '<div class="baris"><button class="btn biru" data-ubah-ahsp>' + ik('pencil') + 'Ubah</button>' + (Sesi.peran() === 'ADMIN' ? '<button class="btn bahaya" data-hapus-ahsp>' + ik('trash-2') + 'Hapus</button>' : '') + '</div>';
    l.badan.querySelector('[data-ubah-ahsp]').onclick = function () { l.tutup(); formAhsp(Object.assign({}, a, { koef: c.rinci })); };
    var h = l.badan.querySelector('[data-hapus-ahsp]'); if (h) h.onclick = function () { UI.konfirmasi('Hapus AHSP <b>' + esc(a.kode) + '</b>? RAB yang sudah memakainya tetap menyimpan harganya.', { bahaya: true, ok: 'Hapus' }).then(function (y) { if (y) { l.tutup(); tulis('ahsp.hapus', { id: a.id }).catch(function () { }); } }); };
  }, function (er) { l.badan.innerHTML = '<div class="galat">' + esc(er.message) + '</div>'; });
}
function formAhsp(a) {
  var koef = (a.koef || []).map(function (k) { return { kode: k.kode, koef: k.koef }; }); if (!koef.length) koef = [{ kode: '', koef: '' }];
  Q('harga.list', {}).then(function (harga) {
    var dl = '<datalist id="dl-harga">' + harga.map(function (h) { return '<option value="' + esc(h.kode) + '">' + esc(h.jenis + ' · ' + h.nama + ' · ' + h.satuan) + '</option>'; }).join('') + '</datalist>';
    var m = UI.modal({ judul: a.id ? 'Ubah AHSP ' + a.kode : 'Tambah AHSP', lebar: 'lebar', isi: '<form class="form" novalidate>' + dl + '<div class="grid g3">' + isian('kode', 'Kode AHSP', inp('kode', a.kode)) + isian('bidang', 'Bidang', pilihan('bidang', Sesi.boot.bidang, a.bidang || Sesi.boot.bidang[0])) + isian('divisi', 'Divisi / kelompok', inp('divisi', a.divisi)) + '</div>' +
      '<div class="grid" style="grid-template-columns:1fr 140px 160px;gap:16px">' + isian('uraian', 'Uraian pekerjaan', inp('uraian', a.uraian)) + isian('satuan', 'Satuan', inp('satuan', a.satuan)) + isian('overhead', 'Biaya umum khusus (%)', inp('overhead', a.overhead, { type: 'number', kelas: 'n' }), 'Kosong = ikut RAB') + '</div>' +
      '<div><span class="lbl">Komponen & koefisien</span><table class="tbl"><thead><tr><th>Kode harga dasar</th><th class="n">Koefisien</th><th></th></tr></thead><tbody id="baris-koef"></tbody></table><button type="button" class="btn kecil" data-tambah-koef style="margin-top:8px">' + ik('plus', 'k') + 'Tambah komponen</button></div>' +
      isian('catatan', 'Catatan / sumber', inp('catatan', a.catatan === 'CONTOH' ? '' : a.catatan)) + '</form>', kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-ok>' + ik('save') + 'Simpan</button>' });
    var tb = m.el.querySelector('#baris-koef'), nama = {}; harga.forEach(function (h) { nama[h.kode] = h.jenis + ' · ' + h.nama + ' (' + h.satuan + ')'; });
    var gambar = function () { tb.innerHTML = koef.map(function (k, i) { return '<tr><td><input class="input" list="dl-harga" data-kk="' + i + '" value="' + esc(k.kode) + '" aria-label="Kode harga"><div class="muted" style="font-size:12px">' + esc(nama[String(k.kode).toUpperCase()] || (k.kode ? 'kode belum ada di harga dasar' : '')) + '</div></td><td class="n"><input class="input n" type="number" step="any" min="0" data-kv="' + i + '" value="' + esc(k.koef) + '" aria-label="Koefisien"></td><td><button type="button" class="btn hantu ikon kecil" data-hk="' + i + '" aria-label="Hapus">' + ik('trash-2', 'k') + '</button></td></tr>'; }).join(''); };
    gambar();
    m.el.addEventListener('change', function (e) { var i = e.target.getAttribute('data-kk'); if (i != null) { koef[+i].kode = e.target.value.toUpperCase(); gambar(); } });
    m.el.addEventListener('input', function (e) { var i = e.target.getAttribute('data-kv'); if (i != null) koef[+i].koef = e.target.value; });
    m.el.addEventListener('click', function (e) { if (e.target.closest('[data-tambah-koef]')) { koef.push({ kode: '', koef: '' }); gambar(); } var h = e.target.closest('[data-hk]'); if (h) { koef.splice(+h.getAttribute('data-hk'), 1); gambar(); } });
    m.el.querySelector('[data-ok]').onclick = function (e) {
      var f = m.el.querySelector('form'), d = dataForm(f); d.id = a.id || ''; d.versi_id = a.versi_id; d.koefisien = koef.map(function (k) { return { kode: k.kode, koef: num(k.koef) }; });
      UI.sibuk(e.currentTarget, function () { return tulis('ahsp.simpan', d, { form: f }).then(m.tutup, function () { }); });
    };
  });
}

/* -------------------------------- HSD alat -------------------------------- */
function tabAlat(ctx) {
  return Q('alat.list', {}).then(function (rows) {
    ctx.nanti(function () {
      ctx.aksi('tambah-alat', function () { formAlat({}); });
      ctx.on('click', '[data-alat]', function (e, t) { formAlat(rows.filter(function (r) { return r.id === t.getAttribute('data-alat'); })[0]); });
    });
    return '<div class="kartu rapat"><div class="baris" style="padding:18px 20px"><div class="tumbuh"><h2 style="margin:0">Harga Satuan Dasar Alat Berat</h2><p class="sub">Biaya per jam = sewa + operator + BBM + lain-lain. Tersinkron otomatis ke harga dasar jenis Alat.</p></div><button class="btn utama" data-aksi="tambah-alat">' + ik('plus') + 'Tambah alat</button></div>' +
      (rows.length ? '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Nama alat</th><th>Kapasitas</th><th class="n">Sewa/jam</th><th class="n">Operator/jam</th><th class="n">BBM/jam</th><th class="n">Lain/jam</th><th class="n">Total/jam</th></tr></thead><tbody>' +
        rows.map(function (r) { return '<tr class="klik" data-alat="' + esc(r.id) + '"><td class="uraian-kode">' + esc(r.kode) + '</td><td>' + esc(r.nama) + '</td><td>' + esc(r.kapasitas) + '</td><td class="n">' + rupiah(r.sewa_jam) + '</td><td class="n">' + rupiah(r.operator_jam) + '</td><td class="n">' + rupiah(r.bbm_jam) + '</td><td class="n">' + rupiah(r.lain_jam) + '</td><td class="n"><b>' + rupiah(r.total_jam) + '</b></td></tr>'; }).join('') + '</tbody></table></div>'
        : kosong('hammer', 'Belum ada data alat', 'Tambahkan alat berat untuk proyek jalan & irigasi.')) + '</div>';
  });
}
function formAlat(r) {
  var m = UI.modal({ judul: r.id ? 'Ubah HSD ' + r.kode : 'Tambah HSD alat', isi: '<form class="form"><div class="grid g2">' + isian('kode', 'Kode', inp('kode', r.kode, { attr: ' placeholder="mis. E.05"' })) + isian('kapasitas', 'Kapasitas', inp('kapasitas', r.kapasitas)) + '</div>' + isian('nama', 'Nama alat', inp('nama', r.nama)) +
    '<div class="grid g2">' + ['sewa_jam', 'operator_jam', 'bbm_jam', 'lain_jam'].map(function (k) { return isian(k, { sewa_jam: 'Sewa / jam', operator_jam: 'Operator / jam', bbm_jam: 'BBM & pelumas / jam', lain_jam: 'Lain-lain / jam' }[k], inp(k, r[k], { type: 'number', kelas: 'n', attr: ' min="0"' })); }).join('') + '</div>' +
    '<div class="baris"><span class="muted tumbuh">Total per jam</span><b class="angka" id="tot-alat" style="font-size:20px">' + rupiah(r.total_jam || 0) + '</b></div>' + isian('sumber', 'Sumber', inp('sumber', r.sumber)) + '</form>',
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-ok>' + ik('save') + 'Simpan</button>' });
  m.el.addEventListener('input', function () { var d = dataForm(m.el.querySelector('form')); m.el.querySelector('#tot-alat').textContent = rupiah(num(d.sewa_jam) + num(d.operator_jam) + num(d.bbm_jam) + num(d.lain_jam)); });
  m.el.querySelector('[data-ok]').onclick = function (e) { var f = m.el.querySelector('form'), d = dataForm(f); d.id = r.id || ''; UI.sibuk(e.currentTarget, function () { return tulis('alat.simpan', d, { form: f }).then(m.tutup, function () { }); }); };
}

/* ------------------------------- Versi acuan ------------------------------- */
function tabAcuan(ctx) {
  return Q('acuan.list', {}).then(function (rows) {
    var admin = Sesi.peran() === 'ADMIN';
    ctx.nanti(function () {
      ctx.on('click', '[data-aktifkan]', function (e, t) { UI.konfirmasi('Jadikan versi ini acuan aktif untuk RAB baru? RAB lama tetap memakai acuannya sendiri.', { ok: 'Aktifkan' }).then(function (y) { if (y) tulis('acuan.aktifkan', { id: t.getAttribute('data-aktifkan') }).catch(function () { }); }); });
      ctx.aksi('tambah-acuan', function () {
        var m = UI.modal({ judul: 'Versi acuan baru', isi: '<form class="form">' + isian('nama', 'Nama versi', inp('nama', '', { attr: ' placeholder="mis. AHSP SE 47/SE/Dk/2026"' })) + '<div class="grid g2">' + isian('nomor_se', 'Nomor SE / dasar', inp('nomor_se', '')) + isian('tgl_berlaku', 'Tanggal berlaku', inp('tgl_berlaku', hariIni(), { type: 'date' })) + '</div>' +
          isian('salinDari', 'Salin AHSP dari versi', pilihan('salinDari', rows.map(function (v) { return [v.id, v.nama + ' (' + v.jumlah + ' AHSP)']; }), '', { kosong: 'Tidak menyalin (kosong, isi lewat impor)' })) + isian('catatan', 'Catatan', inp('catatan', '')) + '</form>',
          kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" data-ok>' + ik('save') + 'Simpan</button>' });
        m.el.querySelector('[data-ok]').onclick = function (e) { var f = m.el.querySelector('form'); UI.sibuk(e.currentTarget, function () { return tulis('acuan.simpan', dataForm(f), { form: f }).then(m.tutup, function () { }); }); };
      });
    });
    return '<div class="kartu rapat"><div class="baris" style="padding:18px 20px"><div class="tumbuh"><h2 style="margin:0">Versi Acuan AHSP</h2><p class="sub">Saat SE baru terbit: buat versi baru (salin dari versi lama), impor perubahan, lalu aktifkan. RAB lama tidak berubah.</p></div>' + (admin ? '<button class="btn utama" data-aksi="tambah-acuan">' + ik('plus') + 'Versi baru</button>' : '') + '</div>' +
      '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Nomor SE</th><th>Berlaku</th><th class="n">Jumlah AHSP</th><th>Status</th><th></th></tr></thead><tbody>' +
      rows.map(function (v) { return '<tr><td><b>' + esc(v.nama) + '</b><div class="muted" style="font-size:12.5px">' + esc(v.catatan || '') + '</div></td><td>' + esc(v.nomor_se || '-') + '</td><td>' + tglId(v.tgl_berlaku) + '</td><td class="n">' + v.jumlah + '</td><td>' + lencana(v.status) + '</td><td>' +
        '<div class="baris" style="gap:6px"><a class="btn kecil" href="#/harga?tab=ahsp&v=' + esc(v.id) + '">Lihat AHSP</a>' + (admin && v.status !== 'Aktif' ? '<button class="btn kecil biru" data-aktifkan="' + esc(v.id) + '">Aktifkan</button>' : '') + '</div></td></tr>'; }).join('') + '</tbody></table></div></div>';
  });
}

/* ---------------------------------- Impor ---------------------------------- */
function bacaCsv(teks) {
  var baris = [], sel = '', row = [], kutip = false, pemisah = (teks.split('\n')[0].match(/;/g) || []).length > (teks.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (var i = 0; i < teks.length; i++) {
    var c = teks[i];
    if (kutip) { if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; } else if (c === '"') kutip = false; else sel += c; }
    else if (c === '"') kutip = true; else if (c === pemisah) { row.push(sel); sel = ''; } else if (c === '\n') { row.push(sel); baris.push(row); row = []; sel = ''; } else if (c !== '\r') sel += c;
  }
  if (sel || row.length) { row.push(sel); baris.push(row); }
  var h = (baris.shift() || []).map(function (x) { return x.trim(); });
  return baris.filter(function (r) { return r.join('').trim(); }).map(function (r) { var o = {}; h.forEach(function (k, j) { var v = (r[j] || '').trim(); o[k] = /^-?\d+([.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : v; }); return o; });
}
function tabImpor(ctx) {
  return Q('acuan.list', {}).then(function (acuan) {
    var st = ctx.st; st.jenis = st.jenis || 'harga'; st.sumber = st.sumber || 'csv';
    ctx.nanti(function () {
      var rows = null, hasil = ctx.el.querySelector('#hasil-impor');
      var payload = function () { var f = ctx.el.querySelector('#form-impor'), d = dataForm(f); return { jenis: d.jenis, sumber: d.sumber, url: d.url, tab: d.tab, versi_id: d.versi_id, wilayah: d.wilayah, bidang: d.bidang, rows: d.sumber === 'csv' ? rows : undefined }; };
      ctx.on('change', '#form-impor [name=jenis], #form-impor [name=sumber]', function (e, t) { st[t.name] = t.value; Router.tampilkan({ diam: true }); });
      ctx.on('change', '#f-csv', function (e, t) { var f = t.files[0]; if (!f) return; f.text().then(function (s) { rows = bacaCsv(s); ctx.el.querySelector('#info-csv').textContent = f.name + ' · ' + rows.length + ' baris · kolom: ' + (rows[0] ? Object.keys(rows[0]).join(', ') : '-'); }); });
      var tampilkanHasil = function (r, jalan) {
        hasil.innerHTML = '<div class="spanduk ' + (jalan ? 'hijau' : 'biru') + '" style="margin-top:16px">' + ik(jalan ? 'circle-check' : 'scan-line', 'b') + '<div class="tumbuh"><b>' + (jalan ? 'Impor selesai' : 'Hasil pindai (belum menulis apa pun)') + '</b><div class="baris" style="margin-top:8px"><span class="lencana hijau">' + r.tambah + ' baru</span><span class="lencana amber">' + r.ubah + ' berubah</span><span class="lencana">' + r.lewati + ' dilewati</span></div>' +
          (r.contoh && r.contoh.length ? '<div class="muted" style="font-size:13px;margin-top:8px">Contoh: ' + r.contoh.map(esc).join(' · ') + '</div>' : '') +
          (r.galat && r.galat.length ? '<ul style="margin:8px 0 0;padding-left:18px;font-size:13px;color:var(--merah)">' + r.galat.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
          (!jalan && (r.tambah || r.ubah) ? '<div class="aksi"><button class="btn utama" data-aksi="jalankan">' + ik('database') + 'Jalankan impor</button></div>' : '') + '</div>';
      };
      ctx.aksi('pindai', function (b) {
        var p = payload(); if (p.sumber === 'csv' && !rows) { UI.toast('Pilih berkas CSV dulu.', 'warn'); return; } if (p.sumber === 'url' && !p.url) { UI.toast('Tempel tautan Google Sheets.', 'warn'); return; }
        UI.sibuk(b, function () { return T('impor.pindai', p, { batasMs: 120000 }).then(function (r) { tampilkanHasil(r, false); }, function (er) { UI.toast(er.message, 'bad'); }); });
      });
      ctx.aksi('jalankan', function (b) { UI.sibuk(b, function () { return T('impor.jalankan', payload(), { batasMs: 180000 }).then(function (r) { tampilkanHasil(r, true); UI.toast('Impor selesai. Aman dijalankan ulang (tidak membuat data ganda).', 'ok'); }, function (er) { UI.toast(er.message, 'bad'); }); }); });
      ctx.aksi('templat', function (b) {
        var h = st.jenis === 'harga' ? 'kode,jenis,nama,satuan,harga,wilayah,sumber\nL.01,Upah,Pekerja,OH,120000,Umum,HSPK 2026\nM.01,Bahan,Semen Portland,kg,1500,Umum,HSPK 2026\n'
          : 'kode_ahsp,uraian,satuan,bidang,divisi,jenis,kode_harga,nama_komponen,satuan_komponen,harga_komponen,koefisien\nA.4.4.1.9,Pasangan dinding bata merah 1:4,m2,Gedung & Perumahan,Dinding,Upah,L.01,,,,0.3\nA.4.4.1.9,,,,,Bahan,M.06,Bata merah,buah,900,70\n';
        Ekspor.unduhTeks('﻿' + h, 'Template_Impor_' + (st.jenis === 'harga' ? 'Harga' : 'AHSP') + '.csv', 'text/csv');
      });
    });
    return '<div class="grid" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);align-items:start"><div class="kartu"><h2>Impor data</h2><p class="sub">Langkah aman: <b>Pindai</b> dulu untuk melihat jumlah data baru/berubah, lalu <b>Jalankan</b>. Pencocokan berdasarkan nama kolom; impor ulang tidak membuat data ganda.</p>' +
      '<form class="form" id="form-impor" style="margin-top:16px" onsubmit="return false"><div class="grid g2">' + isian('jenis', 'Jenis data', pilihan('jenis', [['harga', 'Harga dasar'], ['ahsp', 'AHSP (koefisien)']], st.jenis)) + isian('sumber', 'Sumber', pilihan('sumber', [['csv', 'Berkas CSV (Excel → Simpan sebagai CSV)'], ['url', 'Google Sheets (tautan)']], st.sumber)) + '</div>' +
      (st.sumber === 'csv' ? '<div class="isian"><span class="lbl">Berkas CSV</span><label class="foto-drop">' + ik('upload') + '<span>Pilih berkas .csv</span><input type="file" id="f-csv" accept=".csv,text/csv" hidden></label><div class="bantu" id="info-csv"></div></div>'
        : '<div class="grid" style="grid-template-columns:1fr 180px;gap:16px">' + isian('url', 'Tautan Google Sheets sumber', inp('url', '', { attr: ' placeholder="https://docs.google.com/spreadsheets/d/…"' }), 'Harus milik / dibagikan ke akun pemilik aplikasi') + isian('tab', 'Nama tab (opsional)', inp('tab', '')) + '</div>') +
      (st.jenis === 'ahsp' ? '<div class="grid g2">' + isian('versi_id', 'Masukkan ke versi acuan', pilihan('versi_id', acuan.map(function (v) { return [v.id, v.nama + (v.status === 'Aktif' ? ' (aktif)' : '')]; }), (acuan.filter(function (v) { return v.status === 'Aktif'; })[0] || {}).id)) + isian('bidang', 'Bidang bawaan (bila kolom bidang kosong)', pilihan('bidang', Sesi.boot.bidang, Sesi.boot.bidang[0])) + '</div>'
        : isian('wilayah', 'Wilayah bawaan (bila kolom wilayah kosong)', inp('wilayah', Sesi.set('WILAYAH_DEFAULT', 'Umum')))) +
      '<div class="baris"><button class="btn biru" data-aksi="pindai">' + ik('scan-line') + 'Pindai</button><button class="btn hantu" data-aksi="templat">' + ik('download') + 'Unduh template CSV</button></div></form><div id="hasil-impor"></div></div>' +
      '<div class="kartu"><h3>Kolom yang dikenali</h3><p class="sub" style="margin-bottom:10px">Nama kolom tidak harus persis; beberapa alias dikenali otomatis.</p>' +
      (st.jenis === 'harga' ? '<ul style="padding-left:18px;margin:0;line-height:1.9"><li><b>kode</b> (wajib)</li><li><b>jenis</b>: Upah / Bahan / Alat</li><li><b>nama</b> / uraian (wajib)</li><li><b>satuan</b></li><li><b>harga</b> / harga satuan (wajib)</li><li><b>wilayah</b>, <b>sumber</b></li></ul>'
        : '<ul style="padding-left:18px;margin:0;line-height:1.9"><li>Satu baris = satu komponen; baris dengan <b>kode_ahsp</b> sama digabung</li><li><b>kode_ahsp, uraian, satuan, bidang, divisi</b></li><li><b>jenis</b> komponen, <b>kode_harga</b>, <b>koefisien</b></li><li>Opsional: <b>nama_komponen, satuan_komponen, harga_komponen</b> untuk membuat harga dasar yang belum ada</li></ul>') +
      '<div class="spanduk amber" style="margin-top:16px">' + ik('info') + '<div>Data AHSP bawaan adalah <b>contoh</b>. Untuk tender, impor AHSP resmi sesuai SE Dirjen Bina Konstruksi yang berlaku (mis. 47/SE/Dk/2026).</div></div></div></div>';
  });
}
