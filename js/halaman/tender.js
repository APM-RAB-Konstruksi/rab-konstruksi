/* Tender — HPS / Penawaran: daftar periksa 7 dokumen (PDF/Excel), pengecekan otomatis, penawaran vs HPS, paket dokumen ber-QR. */
'use strict';
var DOK_TENDER = [
  ['rekap', 'Rekapitulasi', 'Ringkasan total biaya per divisi pekerjaan', 'file-text'],
  ['boq', 'Daftar Kuantitas dan Harga', 'Bill of Quantities (BoQ) lengkap dengan volume', 'receipt-text'],
  ['analisa', 'Analisa per Item', 'Rincian koefisien tenaga kerja, bahan, dan alat', 'chart-column'],
  ['dasar', 'Daftar Harga Dasar', 'Harga satuan upah, material, dan sewa peralatan', 'database'],
  ['smkk', 'Rincian SMKK', 'Sistem Manajemen Keselamatan Konstruksi', 'shield-check'],
  ['jadwal', 'Jadwal dan Kurva S', 'Rencana bobot pelaksanaan mingguan (time schedule)', 'chart-line'],
  ['terbilang', 'Terbilang', 'Lembar pengesahan nilai total dalam huruf', 'pencil']
];
Router.daftar('tender', {
  judul: 'Tender', kerangka: 'tabel',
  muat: function (q) { var p = ProyekAktif.id(q); return p ? [['tender.data', { proyek_id: p }]] : []; },
  render: function (ctx) {
    var pid = ProyekAktif.id(ctx.q);
    if (!pid) { ctx.el.innerHTML = '<div class="kartu">' + kosong('gavel', 'Belum ada proyek', '') + '</div>'; return; }
    return Q('tender.data', { proyek_id: pid }).then(function (d) {
      if (ctx.basi()) return;
      Shell.chip('Paket Pekerjaan: ' + d.proyek.nama);
      if (!d.rab) { ctx.el.innerHTML = '<div class="kartu">' + kosong('calculator', 'RAB belum ada', 'Susun dan setujui RAB terlebih dahulu.', '<a class="btn utama" href="#/rab?p=' + esc(pid) + '">Susun RAB</a>') + '</div>'; return; }
      var st = ctx.st; st.mode = st.mode || 'HPS'; st.hps = st.hps || (st.mode === 'HPS' ? d.rab.total_bulat : 0);
      var nilai = d.rab.total_bulat, gagalCek = d.cek.filter(function (c) { return !c.ok && !c.peringatan; }).length;
      var lolosN = d.cek.filter(function (c) { return c.ok; }).length;
      ctx.el.innerHTML = '<div class="baris" style="margin-bottom:20px;align-items:flex-start"><div class="tab" role="tablist">' + ['HPS', 'Penawaran'].map(function (m) { return '<button role="tab" data-mode="' + m + '" class="' + (st.mode === m ? 'aktif' : '') + '">' + m + '</button>'; }).join('') + '</div>' +
        ProyekAktif.pemilih(pid, 'tender') + '<span class="tumbuh"></span><div style="text-align:right"><button class="btn utama" data-aksi="paket"' + (d.lolos ? '' : ' disabled aria-disabled="true"') + '>' + ik('download') + 'Unduh Paket Tender</button>' +
        (d.lolos ? '' : '<div class="galat" style="margin-top:6px">' + ik('circle-alert', 'k') + ' Belum semua pengecekan otomatis lolos</div>') + '</div></div>' +
        '<div class="grid grid-tender" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:start">' +
        '<div class="kartu rapat"><div class="baris" style="padding:22px 24px;border-bottom:1px solid var(--garis)"><div class="tumbuh"><h2>Daftar Periksa Paket Dokumen</h2><p class="sub">Dokumen standar kelengkapan ' + st.mode + ' · RAB Revisi ' + d.rab.no + ' (' + esc(d.rab.status) + ')</p></div><span class="lencana biru">7 Dokumen</span></div>' +
          DOK_TENDER.map(function (k) { return '<div class="baris" style="padding:16px 24px;border-bottom:1px solid var(--garis);flex-wrap:nowrap"><span class="kotak tint-biru" style="width:40px;height:40px;border-radius:10px;display:grid;place-items:center;flex-shrink:0">' + ik(k[3]) + '</span><div class="tumbuh"><b style="font-weight:500">' + k[1] + '</b><div class="muted" style="font-size:13.5px">' + k[2] + '</div></div>' +
            '<button class="btn kecil bahaya" data-dok="' + k[0] + '" data-jenis="pdf">' + ik('file-text', 'k') + 'PDF</button><button class="btn kecil" style="color:var(--hijau)" data-dok="' + k[0] + '" data-jenis="xlsx">' + ik('file-spreadsheet', 'k') + 'Excel</button></div>'; }).join('') + '</div>' +
        '<div class="grid" style="gap:24px">' +
          '<div class="kartu"><div class="baris" style="margin-bottom:14px"><h2 class="tumbuh">Pengecekan Otomatis</h2><span class="lencana ' + (gagalCek ? 'merah' : 'hijau') + '">' + lolosN + '/' + d.cek.length + ' Lolos</span></div><div class="grid" style="gap:12px">' +
            d.cek.map(function (c) { var w = c.ok ? 'hijau' : c.peringatan ? 'amber' : 'merah'; return '<div class="spanduk ' + w + '">' + ik(c.ok ? 'circle-check' : c.peringatan ? 'triangle-alert' : 'circle-x') + '<div><div style="color:var(--teks)">' + esc(c.judul) + '</div><div style="font-size:13.5px">' + esc(c.ket) + '</div></div></div>'; }).join('') + '</div></div>' +
          '<div class="kartu" id="banding"></div>' +
          (d.dokumen.length ? '<div class="kartu"><h3 style="margin-bottom:10px">Dokumen terbit</h3>' + d.dokumen.map(function (x) { return '<div class="baris" style="padding:8px 0;border-bottom:1px solid var(--garis);font-size:14px"><span class="tumbuh">' + lencana('Terbit', x.jenis) + ' <span class="muted">' + tglId(x.dibuat) + '</span></span><b class="angka">' + rupiah(x.nilai) + '</b><code style="font-size:12px">' + esc(x.kode) + '</code></div>'; }).join('') + '</div>' : '') +
        '</div></div>';
      var gambarBanding = function () {
        var el = ctx.el.querySelector('#banding'), batas = d.batas_wajar, tawar = nilai, hps = num(st.hps);
        if (st.mode === 'HPS') { el.innerHTML = '<h2>Nilai HPS</h2><p class="sub">Harga Perkiraan Sendiri dari RAB Revisi ' + d.rab.no + '</p><b class="angka" style="font-size:28px;display:block;margin:10px 0">' + rupiah(nilai) + '</b><p class="muted" style="margin:0">' + esc(terbilang(nilai)) + '</p>'; return; }
        var rasio = hps ? tawar / hps * 100 : 0, selisih = hps ? rasio - 100 : 0, rendah = hps && rasio < batas;
        el.innerHTML = '<div class="baris"><h2 class="tumbuh">Penawaran vs HPS</h2><span class="muted" style="font-size:13px">Batas wajar: ≥ ' + batas + '%</span></div>' +
          isian('hps', 'Nilai HPS pembanding (Rp)', '<input class="input n" id="f-hps" type="number" min="0" step="1000" value="' + (hps || '') + '" placeholder="Isi nilai HPS dari dokumen pengadaan">') +
          (hps ? '<div class="baris" style="margin:14px 0;justify-content:space-between"><div><div class="muted" style="font-size:13px">Selisih penawaran terhadap HPS</div><b class="angka" style="font-size:30px;color:' + (rendah ? 'var(--amber)' : 'var(--teks)') + '">' + (selisih > 0 ? '+' : '') + persen(selisih) + '</b></div><div style="text-align:right"><div class="muted" style="font-size:13px">Rasio terhadap HPS</div><b class="angka" style="font-size:22px">' + persen(rasio) + '</b></div></div>' +
            '<div class="baris" style="justify-content:space-between;font-size:14px"><span>HPS (100%)</span><b class="angka">' + rupiah(hps) + '</b></div><div class="bar-mini" style="height:12px;margin:6px 0 12px"><i style="width:100%"></i></div>' +
            '<div class="baris" style="justify-content:space-between;font-size:14px"><span>Penawaran (' + persen(rasio) + ')</span><b class="angka">' + rupiah(tawar) + '</b></div><div class="bar-mini ' + (rendah ? 'amber' : 'hijau') + '" style="height:12px;margin-top:6px;position:relative"><i style="width:' + Math.min(100, rasio) + '%"></i><span style="position:absolute;left:' + batas + '%;top:-3px;bottom:-3px;width:2px;background:var(--teks2)"></span></div>' +
            (rendah ? '<div class="spanduk amber" style="margin-top:16px">' + ik('triangle-alert') + '<div><b>Peringatan:</b> nilai penawaran di bawah batas wajar (' + batas + '% dari HPS). Siapkan klarifikasi kewajaran harga; ketentuan jaminan mengikuti dokumen pemilihan yang berlaku.</div></div>' : '<div class="spanduk hijau" style="margin-top:16px">' + ik('circle-check') + '<div>Penawaran di atas batas wajar.</div></div>') +
            (Sesi.boot.ai_aktif ? '<button class="btn hantu" style="margin-top:12px" data-aksi="ai-banding">' + ik('sparkles') + 'Analisis dengan AI</button><div id="hasil-ai"></div>' : '') : '');
      };
      gambarBanding();
      ctx.on('click', '[data-mode]', function (e, t) { st.mode = t.getAttribute('data-mode'); if (st.mode === 'Penawaran' && st.hps === d.rab.total_bulat) st.hps = 0; Router.tampilkan({ diam: true }); });
      ctx.on('change', '#f-hps', function (e, t) { st.hps = num(t.value); gambarBanding(); });
      ctx.on('click', '[data-dok]', function (e, t) { buatDokTender(d, st, t.getAttribute('data-dok'), t.getAttribute('data-jenis'), null); });
      ctx.aksi('ai-banding', function (b) {
        UI.sibuk(b, function () {
          return T('ai.bandingTender', { proyek_id: pid, nilai_hps: st.hps, nilai_penawaran: nilai }, { batasMs: 90000 }).then(function (h) {
            var x = h.hasil || {}; ctx.el.querySelector('#hasil-ai').innerHTML = '<div class="spanduk biru" style="margin-top:12px">' + ik('sparkles') + '<div><b>' + esc(x.posisi || '') + '</b>' + (x.risiko || []).map(function (r) { return '<div>• ' + esc(r) + '</div>'; }).join('') + '<div style="margin-top:6px"><b>Saran:</b></div>' + (x.saran || []).map(function (r) { return '<div>• ' + esc(r) + '</div>'; }).join('') + '<div class="muted" style="font-size:12px;margin-top:6px">Saran AI (' + esc(h.penyedia) + '), bukan nasihat hukum.</div></div></div>';
          }, function (er) { UI.toast(er.message, 'bad'); });
        });
      });
      ctx.aksi('paket', function (b) {
        if (!d.lolos) return;
        if (st.mode === 'Penawaran' && !num(st.hps)) { UI.toast('Isi nilai HPS pembanding dulu.', 'warn'); return; }
        var m = UI.modal({ judul: 'Terbitkan paket dokumen ' + st.mode, isi: '<p>Paket berisi 7 dokumen dengan <b>kode QR verifikasi</b>. Nomor dokumen dicatat di sistem agar keasliannya bisa dicek siapa saja.</p><p class="muted">Pilih format unduhan:</p>',
          kaki: '<button class="btn" data-tutup>Batal</button><button class="btn" data-fmt="xlsx">' + ik('file-spreadsheet') + 'Excel (7 lembar)</button><button class="btn utama" data-fmt="pdf">' + ik('printer') + 'PDF (cetak)</button>' });
        m.el.addEventListener('click', function (e) {
          var f = e.target.closest('[data-fmt]'); if (!f) return;
          UI.sibuk(f, function () {
            return T('tender.simpan', { proyek_id: pid, rab_id: d.rab.id, jenis: st.mode, nilai: nilai, nilai_hps: st.mode === 'HPS' ? nilai : st.hps }).then(function (r) {
              m.tutup(); buatDokTender(d, st, 'semua', f.getAttribute('data-fmt'), r.kode); UI.toast('Paket diterbitkan · kode ' + r.kode, 'ok'); Data.setelahTulis(); setTimeout(function () { Router.muatUlang(); }, 1500);
            }, function (er) { UI.toast(er.message, 'bad'); });
          });
        });
      });
    });
  }
});

function buatDokTender(d, st, dok, jenis, kode) {
  var r = d.rab, items = d.items, u = d.usaha, judulMode = st.mode === 'HPS' ? 'HARGA PERKIRAAN SENDIRI (HPS)' : 'PENAWARAN HARGA', sub = d.proyek.nama + ' · Revisi ' + r.no + ' · ' + tglId(hariIni(), true);
  var kel = []; items.forEach(function (it) { if (kel.indexOf(it.kelompok) < 0) kel.push(it.kelompok); });
  var sumKel = function (k) { return items.filter(function (it) { return it.kelompok === k; }).reduce(function (s, it) { return s + it.jumlah; }, 0); };
  var ttd = function (qr) { return '<div class="ttd"><div class="qr">' + (qr || '') + (kode ? '<div>Kode verifikasi: <b>' + kode + '</b></div>' : '<div>Draf — belum diterbitkan</div>') + '</div><div class="kanan">' + esc(u.kota || '') + ', ' + tglId(hariIni(), true) + '<br>' + esc(u.nama) + '<br>' + esc(u.jabatan || '') + '<br><br><br><br><b>' + esc(u.penandatangan || '(....................)') + '</b></div></div>'; };
  var cek = function (id) { return dok === 'semua' || dok === id; };
  var minggu = d.minggu, jadwal = {}; d.jadwal.forEach(function (j) { jadwal[j.kunci] = j; });
  if (jenis === 'xlsx') {
    var L = [], hdr = function (a) { return a.map(function (x) { return { v: x, b: true }; }); };
    if (cek('rekap')) L.push({ nama: 'Rekapitulasi', lebar: [6, 60, 22], baris: [[{ v: 'REKAPITULASI ' + judulMode, b: true }], [sub], [], hdr(['No', 'Divisi / Kelompok Pekerjaan', 'Jumlah (Rp)'])].concat(kel.map(function (k, i) { return [i + 1, k, sumKel(k)]; }),
      [[], ['', { v: 'A. Biaya langsung', b: true }, r.biaya_langsung], ['', 'B. Biaya penerapan SMKK', r.smkk], ['', 'C. Jumlah (A+B)', r.subtotal], ['', 'D. PPN ' + r.ppn + '%', r.ppn_nominal], ['', { v: 'E. TOTAL (C+D)', b: true }, { v: r.total, b: true }], ['', 'Dibulatkan', r.total_bulat], ['', 'Terbilang: ' + terbilang(r.total_bulat)]].concat(kode ? [['', 'Kode verifikasi: ' + kode]] : [])) });
    if (cek('boq')) { var b = [[{ v: 'DAFTAR KUANTITAS DAN HARGA', b: true }], [sub], [], hdr(['No', 'Kode', 'Uraian Pekerjaan', 'Satuan', 'Volume', 'Harga Satuan (Rp)', 'Jumlah (Rp)'])], no = 0;
      kel.forEach(function (k) { b.push([{ v: k, b: true }]); items.filter(function (it) { return it.kelompok === k; }).forEach(function (it) { b.push([++no, it.kode, it.uraian, it.satuan, { v: it.volume, f: 'des' }, it.harga_satuan, it.jumlah]); }); });
      b.push([], ['', '', { v: 'Biaya langsung', b: true }, '', '', '', { v: r.biaya_langsung, b: true }]); L.push({ nama: 'Daftar Kuantitas', baris: b, lebar: [6, 12, 55, 9, 12, 18, 20] }); }
    if (cek('analisa')) { var a = [[{ v: 'ANALISA HARGA SATUAN PEKERJAAN', b: true }], [sub + (r.beku ? ' · harga dibekukan' : '')], []];
      d.analisa.forEach(function (x) { a.push([{ v: (x.kode || '') + ' ' + x.uraian + ' (per ' + x.satuan + ')', b: true }]); if (x.manual) { a.push(['', 'Harga langsung / lump sum', '', '', '', x.hsp]); a.push([]); return; }
        a.push(hdr(['Jenis', 'Uraian', 'Kode', 'Satuan', 'Koefisien', 'Harga (Rp)', 'Jumlah (Rp)']));
        x.hitung.rinci.forEach(function (c) { a.push([c.jenis, c.uraian, c.kode, c.satuan, { v: c.koef, f: 'des' }, c.harga, c.jumlah]); });
        a.push(['', 'D. Jumlah', '', '', '', '', x.hitung.d], ['', 'E. Biaya umum & keuntungan ' + x.hitung.oh + '%', '', '', '', '', x.hitung.e], ['', { v: 'F. Harga satuan pekerjaan', b: true }, '', '', '', '', { v: x.hitung.hsp, b: true }], []); });
      L.push({ nama: 'Analisa', baris: a, lebar: [9, 45, 10, 9, 12, 16, 18] }); }
    if (cek('dasar')) L.push({ nama: 'Harga Dasar', lebar: [8, 12, 40, 10, 18], baris: [[{ v: 'DAFTAR HARGA DASAR', b: true }], [sub], [], hdr(['Jenis', 'Kode', 'Uraian', 'Satuan', 'Harga (Rp)'])].concat(d.harga_dasar.map(function (h) { return [h.jenis, h.kode, h.uraian, h.satuan, h.harga]; })) });
    if (cek('smkk')) L.push({ nama: 'SMKK', lebar: [6, 60, 22], baris: [[{ v: 'RINCIAN BIAYA PENERAPAN SMKK', b: true }], [sub], [], hdr(['No', 'Uraian', 'Jumlah (Rp)']), [1, 'Biaya penerapan Sistem Manajemen Keselamatan Konstruksi (rincian per komponen sesuai RKK)', r.smkk], ['', { v: 'Total biaya SMKK', b: true }, { v: r.smkk, b: true }]] });
    if (cek('jadwal')) { var j = [[{ v: 'JADWAL PELAKSANAAN & KURVA S', b: true }], [sub], [], hdr(['No', 'Uraian', 'Bobot (%)', 'Mulai', 'Durasi'].concat(Array.from({ length: minggu }, function (_, i) { return 'M' + (i + 1); })))];
      items.forEach(function (it, i) { var x = jadwal[it.kunci] || {}, per = x.durasi ? it.bobot / x.durasi : 0; j.push([i + 1, it.uraian, { v: it.bobot, f: 'des' }, x.mulai || '', x.durasi || ''].concat(Array.from({ length: minggu }, function (_, w) { return x.mulai && w + 1 >= x.mulai && w + 1 < x.mulai + x.durasi ? { v: Math.round(per * 1000) / 1000, f: 'des' } : ''; }))); });
      j.push(['', { v: 'Rencana kumulatif (%)', b: true }, '', '', ''].concat(d.rencana.slice(1).map(function (v) { return { v: v, f: 'des' }; }))); L.push({ nama: 'Jadwal Kurva S', baris: j, lebar: [5, 45, 10, 7, 7] }); }
    if (cek('terbilang')) L.push({ nama: 'Terbilang', lebar: [30, 70], baris: [[{ v: 'LEMBAR PENGESAHAN NILAI', b: true }], [], ['Pekerjaan', d.proyek.nama], ['Lokasi', d.proyek.lokasi || '-'], ['Jenis dokumen', st.mode], ['Nilai (Rp)', r.total_bulat], ['Terbilang', terbilang(r.total_bulat)], ['Kode verifikasi', kode || '(belum diterbitkan)']] });
    Ekspor.unduh(Ekspor.xlsx(L), (dok === 'semua' ? 'Paket ' + st.mode : DOK_TENDER.filter(function (x) { return x[0] === dok; })[0][1]) + ' ' + d.proyek.kode + '.xlsx');
    return;
  }
  var url = (u.app_url || location.origin + location.pathname.replace(/[^/]*$/, '')) .replace(/\/?$/, '/') + 'verifikasi.html?k=' + (kode || '');
  (kode ? Ekspor.qrSvg(url, 96) : Promise.resolve('')).then(function (qr) {
    var h = '', no = 0, pertama = true, bagian = function (judul) { var s = (pertama ? '' : '<div class="pecah"></div>') + Ekspor.kop(u, judul, sub); pertama = false; return s; };
    if (cek('rekap')) h += bagian('REKAPITULASI ' + judulMode) + '<table><thead><tr><th>No</th><th>Divisi / Kelompok Pekerjaan</th><th class="n">Jumlah</th></tr></thead><tbody>' + kel.map(function (k, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(k) + '</td><td class="n">' + rupiah(sumKel(k)) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><td colspan="2">A. Biaya langsung</td><td class="n">' + rupiah(r.biaya_langsung) + '</td></tr><tr><td colspan="2">B. Biaya penerapan SMKK</td><td class="n">' + rupiah(r.smkk) + '</td></tr><tr><td colspan="2">C. Jumlah (A+B)</td><td class="n">' + rupiah(r.subtotal) + '</td></tr><tr><td colspan="2">D. PPN ' + r.ppn + '%</td><td class="n">' + rupiah(r.ppn_nominal) + '</td></tr><tr><td colspan="2">E. TOTAL dibulatkan</td><td class="n">' + rupiah(r.total_bulat) + '</td></tr></tfoot></table><p><i>Terbilang: ' + esc(terbilang(r.total_bulat)) + '</i></p>' + ttd(qr);
    if (cek('boq')) { h += bagian('DAFTAR KUANTITAS DAN HARGA') + '<table><thead><tr><th>No</th><th>Kode</th><th>Uraian Pekerjaan</th><th>Sat.</th><th class="n">Volume</th><th class="n">Harga Satuan</th><th class="n">Jumlah</th></tr></thead><tbody>';
      kel.forEach(function (k) { h += '<tr class="g"><td colspan="7">' + esc(k) + '</td></tr>' + items.filter(function (it) { return it.kelompok === k; }).map(function (it) { return '<tr><td>' + (++no) + '</td><td>' + esc(it.kode) + '</td><td>' + esc(it.uraian) + '</td><td>' + esc(it.satuan) + '</td><td class="n">' + angka(it.volume, 3) + '</td><td class="n">' + rupiah(it.harga_satuan) + '</td><td class="n">' + rupiah(it.jumlah) + '</td></tr>'; }).join(''); });
      h += '</tbody><tfoot><tr><td colspan="6">Jumlah biaya langsung</td><td class="n">' + rupiah(r.biaya_langsung) + '</td></tr></tfoot></table>' + (dok === 'boq' ? ttd(qr) : ''); }
    if (cek('analisa')) { h += bagian('ANALISA HARGA SATUAN PEKERJAAN') + '<p class="kecil">Acuan: ' + esc(r.acuan) + (r.beku ? ' · harga dasar dibekukan saat RAB disetujui' : '') + '</p>';
      d.analisa.forEach(function (x) { h += '<h2>' + esc((x.kode || '') + ' — ' + x.uraian) + ' <span class="kecil">(per ' + esc(x.satuan) + ')</span></h2>';
        if (x.manual) { h += '<p>Harga langsung / lump sum: <b>' + rupiah(x.hsp) + '</b></p>'; return; }
        h += '<table><thead><tr><th>Jenis</th><th>Uraian</th><th>Kode</th><th>Sat.</th><th class="n">Koef.</th><th class="n">Harga</th><th class="n">Jumlah</th></tr></thead><tbody>' + x.hitung.rinci.map(function (c) { return '<tr><td>' + c.jenis + '</td><td>' + esc(c.uraian) + '</td><td>' + esc(c.kode) + '</td><td>' + esc(c.satuan) + '</td><td class="n">' + angka(c.koef, 4) + '</td><td class="n">' + rupiah(c.harga) + '</td><td class="n">' + rupiah(c.jumlah) + '</td></tr>'; }).join('') +
          '</tbody><tfoot><tr><td colspan="6">D. Jumlah</td><td class="n">' + rupiah(x.hitung.d) + '</td></tr><tr><td colspan="6">E. Biaya umum & keuntungan ' + x.hitung.oh + '%</td><td class="n">' + rupiah(x.hitung.e) + '</td></tr><tr><td colspan="6">F. Harga satuan pekerjaan</td><td class="n">' + rupiah(x.hitung.hsp) + '</td></tr></tfoot></table>'; }); }
    if (cek('dasar')) h += bagian('DAFTAR HARGA DASAR') + '<table><thead><tr><th>Jenis</th><th>Kode</th><th>Uraian</th><th>Sat.</th><th class="n">Harga</th></tr></thead><tbody>' + d.harga_dasar.map(function (x) { return '<tr><td>' + x.jenis + '</td><td>' + esc(x.kode) + '</td><td>' + esc(x.uraian) + '</td><td>' + esc(x.satuan) + '</td><td class="n">' + rupiah(x.harga) + '</td></tr>'; }).join('') + '</tbody></table>';
    if (cek('smkk')) h += bagian('RINCIAN BIAYA PENERAPAN SMKK') + '<table><thead><tr><th>No</th><th>Uraian</th><th class="n">Jumlah</th></tr></thead><tbody><tr><td>1</td><td>Biaya penerapan Sistem Manajemen Keselamatan Konstruksi (rincian per komponen sesuai Rencana Keselamatan Konstruksi)</td><td class="n">' + rupiah(r.smkk) + '</td></tr></tbody><tfoot><tr><td colspan="2">Total biaya SMKK</td><td class="n">' + rupiah(r.smkk) + '</td></tr></tfoot></table><p class="kecil">Biaya SMKK dicantumkan terpisah dari biaya langsung pekerjaan.</p>';
    if (cek('jadwal')) { var tampil = Math.min(minggu, 26); h += bagian('JADWAL PELAKSANAAN & KURVA S') + '<table style="font-size:7.5pt"><thead><tr><th>Uraian</th><th class="n">Bobot</th>' + Array.from({ length: tampil }, function (_, i) { return '<th class="n">' + (i + 1) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      items.map(function (it) { var x = jadwal[it.kunci] || {}; return '<tr><td>' + esc(it.uraian) + '</td><td class="n">' + angka(it.bobot, 2) + '</td>' + Array.from({ length: tampil }, function (_, w) { var on = x.mulai && w + 1 >= x.mulai && w + 1 < x.mulai + x.durasi; return '<td style="padding:2pt;' + (on ? 'background:#0D4EA6;-webkit-print-color-adjust:exact;print-color-adjust:exact' : '') + '"></td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody><tfoot><tr><td>Rencana kumulatif (%)</td><td></td>' + d.rencana.slice(1, tampil + 1).map(function (v) { return '<td class="n">' + angka(v, 0) + '</td>'; }).join('') + '</tr></tfoot></table>' + (minggu > tampil ? '<p class="kecil">Menampilkan 26 minggu pertama dari ' + minggu + '. Gunakan ekspor Excel untuk jadwal lengkap.</p>' : ''); }
    if (cek('terbilang')) h += bagian('LEMBAR PENGESAHAN NILAI') + '<table style="font-size:11pt"><tr><td style="width:30%">Pekerjaan</td><td><b>' + esc(d.proyek.nama) + '</b></td></tr><tr><td>Lokasi</td><td>' + esc(d.proyek.lokasi || '-') + '</td></tr><tr><td>Jenis dokumen</td><td>' + esc(st.mode) + '</td></tr><tr><td>Nilai</td><td><b>' + rupiah(r.total_bulat) + '</b></td></tr><tr><td>Terbilang</td><td><i>' + esc(terbilang(r.total_bulat)) + '</i></td></tr></table>' + ttd(qr);
    Ekspor.cetak((dok === 'semua' ? 'Paket ' + st.mode : 'Dokumen') + ' ' + d.proyek.kode, h, { lanskap: dok === 'jadwal' });
  });
}
