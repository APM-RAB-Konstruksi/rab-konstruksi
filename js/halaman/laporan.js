/* Laporan — grafik kurva S (progres & biaya), capaian per kelompok, tabel semua proyek & item; Excel/PDF; ringkasan AI. */
'use strict';
Router.daftar('laporan', {
  judul: 'Laporan', kerangka: 'dash',
  muat: function (q) { return [['lap.data', { bidang: (HST.laporan || {}).bidang || '', proyek_id: ProyekAktif.id(q) }]]; },
  render: function (ctx) {
    var st = ctx.st, pid = ProyekAktif.id(ctx.q);
    return Q('lap.data', { bidang: st.bidang || '', proyek_id: pid }).then(function (d) {
      if (ctx.basi()) return;
      var b = d.baris, dt = d.detail, klien = Sesi.peran() === 'KLIEN';
      st.mode = st.mode || 'persen';
      var total = b.reduce(function (s, x) { return s + x.nilai_rab; }, 0), capai = b.reduce(function (s, x) { return s + (x.nilai_aktual || 0); }, 0);
      var rata = b.length ? b.reduce(function (s, x) { return s + x.progres; }, 0) / b.length : 0, telat = b.filter(function (x) { return x.status === 'Terlambat'; }).length;
      Shell.chip(dt ? 'Detail: ' + dt.nama : '');
      ctx.el.innerHTML = '<div class="baris" style="margin-bottom:20px"><select class="input" style="max-width:240px" id="f-bidang" aria-label="Filter bidang"><option value="">Semua bidang</option>' + (Sesi.boot.bidang || []).map(function (x) { return '<option' + (x === st.bidang ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
          ProyekAktif.pemilih(pid, 'laporan') + '<span class="tumbuh"></span>' + (dt && Sesi.boot.ai_aktif && !klien ? '<button class="btn hantu" data-aksi="ai">' + ik('sparkles') + 'Ringkasan AI</button>' : '') +
          '<button class="btn" data-aksi="xlsx">' + ik('file-spreadsheet') + 'Excel</button><button class="btn" data-aksi="pdf">' + ik('printer') + 'PDF</button></div>' +
        '<div class="grid g4" style="margin-bottom:24px">' +
          kpiLap('navy', 'wallet', 'Total nilai RAB', ringkas(total), b.length + ' proyek') + kpiLap('biru', 'trending-up', 'Nilai pekerjaan tercapai', ringkas(capai), total ? persen(capai / total * 100) + ' dari total' : '-') +
          kpiLap('hijau', 'gauge', 'Rata-rata progres', persen(rata), 'semua proyek') + kpiLap(telat ? 'merah' : 'abu', 'circle-alert', 'Proyek terlambat', String(telat), 'deviasi melewati batas') + '</div>' +
        (dt ? '<div class="grid lap-grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:start;margin-bottom:24px">' +
          '<div class="kartu"><div class="kepala-kartu"><div class="tumbuh"><h2>Kurva S — ' + esc(dt.nama) + '</h2><p class="sub">Minggu ke-' + Math.max(0, dt.kini) + ' dari ' + dt.minggu + '</p></div><div class="seg">' + [['persen', 'Progres %'], ['biaya', 'Biaya (Rp)']].map(function (m) { return '<button data-mode="' + m[0] + '" class="' + (st.mode === m[0] ? 'aktif' : '') + '">' + m[1] + '</button>'; }).join('') + '</div></div><div id="g-kurva"></div></div>' +
          '<div class="kartu"><h2 style="margin-bottom:14px">Capaian per kelompok</h2>' + (dt.kelompok.length ? Grafik.batang(dt.kelompok.map(function (k) { return { label: k.kelompok, nilai: k.persen, teks: persen(k.persen), warna: k.persen >= 100 ? 'var(--hijau)' : 'var(--biru)' }; }), { maks: 100 }) : '<p class="muted">Belum ada item RAB.</p>') + '</div></div>' : '') +
        '<div class="kartu rapat" style="margin-bottom:24px"><div class="kepala-kartu" style="padding:20px 22px 0"><h2>Rekap semua proyek</h2></div><div class="tabel-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Nama proyek</th><th>Bidang</th><th class="n">Nilai RAB</th><th>Progres</th><th class="n">Rencana</th><th class="n">Deviasi</th><th>Status</th></tr></thead><tbody>' +
          (b.length ? b.map(function (x) { return '<tr class="klik' + (dt && x.id === dt.id ? ' dipilih' : '') + '" data-proyek="' + esc(x.id) + '"><td>' + esc(x.kode) + '</td><td><b style="font-weight:500">' + esc(x.nama) + '</b><div class="muted" style="font-size:13px">' + esc(x.lokasi || '') + '</div></td><td>' + esc(x.bidang) + '</td><td class="n">' + rupiah(x.nilai_rab) + '</td><td style="min-width:150px">' + barMini(x.progres, x.status === 'Terlambat' ? 'merah' : x.progres >= 100 ? 'hijau' : '') + '</td><td class="n">' + persen(x.rencana) + '</td><td class="n" style="color:' + (x.deviasi < 0 ? 'var(--merah)' : 'var(--hijau)') + '">' + (x.deviasi > 0 ? '+' : '') + persen(x.deviasi) + '</td><td>' + lencana(x.status) + '</td></tr>'; }).join('')
            : '<tr><td colspan="8">' + kosong('folder-open', 'Belum ada proyek', '') + '</td></tr>') + '</tbody></table></div></div>' +
        (dt ? '<div class="kartu rapat"><div class="kepala-kartu" style="padding:20px 22px 0"><h2>Rincian item — ' + esc(dt.nama) + '</h2></div><div class="tabel-wrap"><table class="tbl"><thead><tr><th>Uraian pekerjaan</th><th class="n">Volume</th><th class="n">Terpasang</th><th>Progres</th><th class="n">Bobot</th>' + (klien ? '' : '<th class="n">Jumlah</th>') + '</tr></thead><tbody>' +
          (function () { var g = '', h = ''; dt.item.forEach(function (it) { if (it.kelompok !== g) { g = it.kelompok; h += '<tr class="grup"><td colspan="' + (klien ? 5 : 6) + '">' + esc(g) + '</td></tr>'; }
            h += '<tr><td>' + esc(it.uraian) + '</td><td class="n">' + angka(it.volume, 2) + ' ' + esc(it.satuan) + '</td><td class="n">' + angka(it.terpasang, 2) + '</td><td style="min-width:140px">' + barMini(it.persen, it.persen >= 100 ? 'hijau' : '') + '</td><td class="n">' + persen(it.bobot, 2) + '</td>' + (klien ? '' : '<td class="n">' + rupiah(it.jumlah) + '</td>') + '</tr>'; }); return h; })() +
          '</tbody></table></div></div>' : '');

      if (dt) ctx.nanti(function () {
        var label = Array.from({ length: dt.minggu + 1 }, function (_, i) { return 'M' + i; }), biaya = st.mode === 'biaya';
        Grafik.garis(ctx.el.querySelector('#g-kurva'), label, [
          { nama: 'Rencana', warna: '#9AA9C0', garis: 'putus', data: biaya ? dt.biaya_rencana : dt.rencana },
          { nama: 'Aktual', warna: '#0D4EA6', data: (biaya ? dt.biaya_aktual : dt.aktual).concat(Array(Math.max(0, dt.minggu + 1 - dt.aktual.length)).fill(null)) }
        ], biaya ? { maks: dt.nilai * 1.05 || 1, kiri: 64, fmt: ringkas, judul: 'Kurva S biaya' } : { maks: 105, judul: 'Kurva S progres' });
      });
      ctx.on('change', '#f-bidang', function (e, t) { st.bidang = t.value; Router.muatUlang(); });
      ctx.on('click', '[data-mode]', function (e, t) { st.mode = t.getAttribute('data-mode'); Router.tampilkan({ diam: true }); });
      ctx.on('click', '[data-proyek]', function (e, t) { var id = t.getAttribute('data-proyek'); sessionStorage.setItem('proyek_' + Sesi.uid, id); location.hash = '#/laporan?p=' + encodeURIComponent(id); });
      ctx.aksi('xlsx', function () { eksporLaporan('xlsx', d, klien); });
      ctx.aksi('pdf', function () { eksporLaporan('pdf', d, klien); });
      ctx.aksi('ai', function (btn) {
        UI.sibuk(btn, function () {
          return T('ai.ringkas', { proyek_id: dt.id }, { batasMs: 90000 }).then(function (h) {
            var x = h.hasil || {}, teks = (x.ringkasan || '') + '\n\nKendala:\n' + (x.kendala || []).map(function (k) { return '- ' + k; }).join('\n') + '\n\nRekomendasi:\n' + (x.rekomendasi || []).map(function (k) { return '- ' + k; }).join('\n');
            var m = UI.modal({ judul: 'Ringkasan mingguan — ' + dt.nama, lebar: 'lebar', isi: '<div class="baris" style="margin-bottom:12px">' + lencana(x.status === 'terlambat' ? 'Terlambat' : x.status === 'waspada' ? 'Berjalan' : 'Selesai', 'Status: ' + (x.status || '-')) + '<span class="muted">Progres ' + persen(h.progres) + ' · rencana ' + persen(h.rencana) + ' · deviasi ' + persen(h.deviasi) + '</span></div>' +
              '<p>' + esc(x.ringkasan || '') + '</p>' + ((x.kendala || []).length ? '<h3>Kendala</h3><ul>' + x.kendala.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>' : '') +
              ((x.rekomendasi || []).length ? '<h3>Rekomendasi</h3><ul>' + x.rekomendasi.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>' : '') + '<p class="muted" style="font-size:13px">Disusun AI (' + esc(h.penyedia) + ') dari data lapangan. Periksa sebelum dikirim ke klien.</p>',
              kaki: '<button class="btn" data-tutup>Tutup</button><button class="btn biru" data-salin>' + ik('copy') + 'Salin teks</button>' });
            m.el.querySelector('[data-salin]').onclick = function () { navigator.clipboard.writeText(teks).then(function () { UI.toast('Teks disalin.', 'ok'); }); };
          }, function (er) { UI.toast(er.message, 'bad'); });
        });
      });
    });
  }
});
function kpiLap(warna, ikon, label, nilai, sub) { return '<div class="kpi ' + warna + '"><div><small>' + esc(label) + '</small><b>' + esc(nilai) + '</b><small style="margin-top:4px;opacity:.8;font-size:13px">' + esc(sub) + '</small></div><span class="ikon-kpi">' + ik(ikon, 'b') + '</span></div>'; }
function eksporLaporan(jenis, d, klien) {
  var b = d.baris, dt = d.detail, u = Sesi.boot.usaha, judul = 'Laporan Proyek ' + tglId(hariIni(), true);
  if (jenis === 'xlsx') {
    var L = [{ nama: 'Rekap proyek', lebar: [12, 40, 18, 18, 11, 11, 11, 14], baris: [[{ v: judul, b: true }], [], ['Kode', 'Nama proyek', 'Bidang', 'Nilai RAB (Rp)', 'Progres (%)', 'Rencana (%)', 'Deviasi (%)', 'Status'].map(function (x) { return { v: x, b: true }; })]
      .concat(b.map(function (x) { return [x.kode, x.nama, x.bidang, x.nilai_rab, { v: x.progres, f: 'des' }, { v: x.rencana, f: 'des' }, { v: x.deviasi, f: 'des' }, x.status]; })) }];
    if (dt) {
      L.push({ nama: 'Kurva S', lebar: [10, 14, 14, 20, 20], baris: [[{ v: 'Kurva S — ' + dt.nama, b: true }], [], ['Minggu', 'Rencana (%)', 'Aktual (%)', 'Biaya rencana (Rp)', 'Biaya aktual (Rp)'].map(function (x) { return { v: x, b: true }; })]
        .concat(dt.rencana.map(function (r, i) { return [i, { v: r, f: 'des' }, dt.aktual[i] == null ? '' : { v: dt.aktual[i], f: 'des' }, dt.biaya_rencana[i], dt.biaya_aktual[i] == null ? '' : dt.biaya_aktual[i]]; })) });
      L.push({ nama: 'Rincian item', lebar: [22, 45, 12, 12, 9, 12, 10, 18], baris: [[{ v: 'Rincian item — ' + dt.nama, b: true }], [], ['Kelompok', 'Uraian', 'Volume', 'Terpasang', 'Satuan', 'Progres (%)', 'Bobot (%)'].concat(klien ? [] : ['Jumlah (Rp)']).map(function (x) { return { v: x, b: true }; })]
        .concat(dt.item.map(function (it) { return [it.kelompok, it.uraian, { v: it.volume, f: 'des' }, { v: it.terpasang, f: 'des' }, it.satuan, { v: it.persen, f: 'des' }, { v: it.bobot, f: 'des' }].concat(klien ? [] : [it.jumlah]); })) });
    }
    Ekspor.unduh(Ekspor.xlsx(L), 'Laporan proyek ' + hariIni() + '.xlsx'); return;
  }
  var h = Ekspor.kop(u, 'LAPORAN PROYEK', tglId(hariIni(), true)) + '<table><thead><tr><th>Kode</th><th>Nama proyek</th><th>Bidang</th><th class="n">Nilai RAB</th><th class="n">Progres</th><th class="n">Rencana</th><th class="n">Deviasi</th><th>Status</th></tr></thead><tbody>' +
    b.map(function (x) { return '<tr><td>' + esc(x.kode) + '</td><td>' + esc(x.nama) + '</td><td>' + esc(x.bidang) + '</td><td class="n">' + rupiah(x.nilai_rab) + '</td><td class="n">' + persen(x.progres) + '</td><td class="n">' + persen(x.rencana) + '</td><td class="n">' + persen(x.deviasi) + '</td><td>' + esc(x.status) + '</td></tr>'; }).join('') + '</tbody></table>';
  if (dt) {
    var W = 680, H = 220, n = Math.max(1, dt.minggu), X = function (i) { return 40 + (W - 50) * i / n; }, Y = function (v) { return 10 + (H - 40) * (1 - v / 105); };
    var jalur = function (a) { return a.map(function (v, i) { return v == null ? '' : (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(''); };
    h += '<h2>Kurva S — ' + esc(dt.nama) + '</h2><svg width="100%" viewBox="0 0 ' + W + ' ' + H + '" style="max-height:240px">' + [0, 25, 50, 75, 100].map(function (v) { return '<line x1="40" x2="' + (W - 10) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#DDE3EC"/><text x="34" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="#5B6B82">' + v + '%</text>'; }).join('') +
      '<path d="' + jalur(dt.rencana) + '" fill="none" stroke="#9AA9C0" stroke-width="2" stroke-dasharray="6 4"/><path d="' + jalur(dt.aktual) + '" fill="none" stroke="#0D4EA6" stroke-width="2.5"/>' +
      '<text x="' + (W - 10) + '" y="' + (H - 6) + '" font-size="10" text-anchor="end" fill="#5B6B82">Minggu ke-0 s.d. ' + dt.minggu + ' · garis putus = rencana · garis biru = aktual</text></svg>' +
      '<h2>Rincian item</h2><table><thead><tr><th>Uraian</th><th class="n">Volume</th><th class="n">Terpasang</th><th class="n">Progres</th><th class="n">Bobot</th>' + (klien ? '' : '<th class="n">Jumlah</th>') + '</tr></thead><tbody>';
    var g = ''; dt.item.forEach(function (it) { if (it.kelompok !== g) { g = it.kelompok; h += '<tr class="g"><td colspan="' + (klien ? 5 : 6) + '">' + esc(g) + '</td></tr>'; }
      h += '<tr><td>' + esc(it.uraian) + '</td><td class="n">' + angka(it.volume, 2) + ' ' + esc(it.satuan) + '</td><td class="n">' + angka(it.terpasang, 2) + '</td><td class="n">' + persen(it.persen) + '</td><td class="n">' + persen(it.bobot, 2) + '</td>' + (klien ? '' : '<td class="n">' + rupiah(it.jumlah) + '</td>') + '</tr>'; });
    h += '</tbody></table>';
  }
  Ekspor.cetak(judul, h, { lanskap: true });
}
