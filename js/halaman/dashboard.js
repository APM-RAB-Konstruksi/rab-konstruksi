/* Dashboard — KPI, kurva S agregat, progres vs target, indikator, daftar proyek (filter + halaman). */
'use strict';
Router.daftar('dashboard', {
  judul: function () { return Sesi.peran() === 'PENGAWAS' ? 'Beranda' : 'Dashboard'; }, kerangka: 'dash',
  muat: function () { return [['dash.data', {}]]; },
  render: function (ctx) {
    return Q('dash.data', {}).then(function (d) {
      if (ctx.basi()) return;
      var st = ctx.st; st.hal = st.hal || 1; st.bidang = st.bidang || ''; st.status = st.status || ''; st.cari = st.cari || '';
      var pengawas = Sesi.peran() === 'PENGAWAS', bisaBaru = Sesi.bisa('ADMIN,ESTIMATOR');
      var k = d.kpi, ind = d.indikator, dev = Math.round((k.progres - d.target) * 10) / 10;
      if (!d.proyek.length) {
        ctx.el.innerHTML = '<div class="kartu">' + kosong('building-2', 'Belum ada proyek', bisaBaru ? 'Mulai dengan membuat proyek pertama, lalu susun RAB-nya.' : 'Anda belum ditugaskan pada proyek mana pun. Hubungi Admin.',
          bisaBaru ? '<a class="btn utama" href="#/proyek?baru=1">' + ik('plus') + 'Proyek Baru</a>' : '') + '</div>';
        return;
      }
      ctx.el.innerHTML =
        '<div class="grid g4" style="margin-bottom:24px">' +
          kpi('merah', 'Total Nilai RAB', ringkas(k.nilai_rab), 'calculator') + kpi('navy', 'Proyek Aktif', k.aktif, 'building-2') +
          kpi('biru', 'Progres Rata-rata', persen(k.progres), 'trending-up') + kpi('abu', 'Proyek Terlambat', k.terlambat, 'triangle-alert') + '</div>' +
        '<div class="grid dash-tengah" style="grid-template-columns:minmax(0,1.9fr) minmax(0,1fr) minmax(220px,.8fr);margin-bottom:24px">' +
          '<div class="kartu"><h2>Kurva S — Progres Fisik Proyek</h2><p class="sub">Perbandingan rencana vs aktual kumulatif (%), tertimbang nilai RAB</p><div id="kurva-dash" style="margin-top:14px"></div></div>' +
          '<div class="kartu"><h2>Progres vs Target</h2><p class="sub">Capaian kinerja saat ini</p><div class="baris" style="justify-content:space-around;margin:26px 0 14px">' +
            '<div style="text-align:center">' + Grafik.donat(k.progres, '#0D4EA6', 124, 'Progres') + '<div class="muted" style="margin-top:6px">Progres</div></div>' +
            '<div style="text-align:center">' + Grafik.donat(d.target, '#1B7F3B', 124, 'Target') + '<div class="muted" style="margin-top:6px">Target</div></div></div>' +
            '<div class="baris" style="border-top:1px solid var(--garis);padding-top:14px"><span class="muted tumbuh">Deviasi</span><b class="angka" style="color:' + (dev < 0 ? 'var(--merah)' : 'var(--hijau)') + '">' + (dev > 0 ? '+' : '') + persen(dev) + '</b></div></div>' +
          '<div class="grid" style="gap:16px;align-content:start">' + indik('tint-biru', 'refresh-cw', ind.berjalan, 'Berjalan') + indik('tint-hijau', 'circle-check', ind.selesai, 'Selesai') +
            indik('tint-merah', 'triangle-alert', ind.terlambat, 'Terlambat') + (pengawas ? indik('tint-amber', 'clipboard-list', ind.perencanaan, 'Perencanaan') : indik('tint-amber', 'file-text', ind.revisi, 'Revisi RAB')) + '</div></div>' +
        ((d.aktivitas || []).length ? '<div class="kartu" style="margin-bottom:24px"><div class="baris" style="margin-bottom:6px"><h2 class="tumbuh" style="margin:0">Aktivitas Terkini</h2><span class="lencana hijau"><i class="denyut" style="width:7px;height:7px"></i>Live</span></div><ul class="feed">' +
          d.aktivitas.map(function (a) { var ini = (a.siapa || '?').split(' ').map(function (x) { return x[0]; }).slice(0, 2).join('').toUpperCase(), baru = Date.now() - new Date(a.waktu).getTime() < 10 * 60000;
            return '<li class="' + (baru ? 'segar' : '') + '"><span class="av' + (a.jenis === 'progres' ? ' lap' : '') + '">' + esc(ini) + '</span><p><b>' + esc(a.siapa) + '</b> ' + esc(a.teks) + (a.proyek ? '<br><span class="muted" style="font-size:12.5px">' + esc(a.proyek) + '</span>' : '') + '</p><small data-waktu="' + esc(a.waktu) + '">' + esc(relatif(a.waktu)) + '</small></li>'; }).join('') + '</ul></div>' : '') +
        '<div class="kartu rapat"><div class="baris" style="padding:20px 24px"><h2 class="tumbuh" style="margin:0">Daftar Proyek</h2>' +
          '<select class="input" style="width:auto" data-f="bidang" aria-label="Filter bidang"><option value="">Semua Bidang</option>' + Sesi.boot.bidang.map(function (b) { return '<option' + (st.bidang === b ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select>' +
          '<select class="input" style="width:auto" data-f="status" aria-label="Filter status"><option value="">Semua Status</option>' + ['Perencanaan', 'Berjalan', 'Terlambat', 'Selesai', 'Ditunda'].map(function (s) { return '<option' + (st.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
          '<div class="pencarian" style="min-width:240px">' + ik('search') + '<input class="input" data-f="cari" placeholder="Cari proyek…" value="' + esc(st.cari) + '" aria-label="Cari proyek"></div>' +
          (bisaBaru ? '<a class="btn utama" href="#/proyek?baru=1">' + ik('plus') + 'Proyek Baru</a>' : '') + '</div><div id="tabel-proyek"></div></div>';
      var gambarTabel = function () {
        var q = st.cari.toLowerCase(), rows = d.proyek.filter(function (p) {
          return (!st.bidang || p.bidang === st.bidang) && (!st.status || p.status === st.status) && (!q || (p.kode + ' ' + p.nama + ' ' + (p.klien || '')).toLowerCase().indexOf(q) > -1);
        }), per = 8, hal = Math.min(st.hal, Math.max(1, Math.ceil(rows.length / per))), isi = rows.slice((hal - 1) * per, hal * per);
        ctx.el.querySelector('#tabel-proyek').innerHTML = rows.length ? '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Nama Proyek</th><th>Bidang</th><th>Klien</th><th class="n">Nilai RAB</th><th style="min-width:160px">Progres</th><th>Status</th></tr></thead><tbody>' +
          isi.map(function (p) {
            var gaya = p.status === 'Terlambat' ? 'merah' : p.status === 'Selesai' ? 'hijau' : '';
            return '<tr class="klik" data-buka="' + esc(p.id) + '" tabindex="0"><td>' + esc(p.kode) + '</td><td><b>' + esc(p.nama) + '</b><div class="muted" style="font-size:12.5px">Minggu ' + Math.max(0, p.kini) + ' dari ' + p.minggu + '</div></td><td class="muted">' + esc(p.bidang) + '</td><td class="muted">' + esc(p.klien || '-') + '</td>' +
              '<td class="n">' + rupiah(p.nilai_rab) + '</td><td>' + barMini(p.progres, gaya) + '</td><td>' + lencana(p.status) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<div class="halaman">Menampilkan ' + ((hal - 1) * per + 1) + '–' + Math.min(hal * per, rows.length) + ' dari ' + rows.length + ' proyek<div class="nomor">' +
          Array.from({ length: Math.ceil(rows.length / per) }, function (_, i) { return '<button class="' + (i + 1 === hal ? 'aktif' : '') + '" data-hal="' + (i + 1) + '" aria-label="Halaman ' + (i + 1) + '">' + (i + 1) + '</button>'; }).join('') + '</div></div>'
          : kosong('search', 'Tidak ada proyek yang cocok', 'Ubah filter atau kata pencarian.');
      };
      gambarTabel();
      ctx.on('input', '[data-f]', debounce(function (e, t) { st[t.getAttribute('data-f')] = t.value; st.hal = 1; gambarTabel(); }, 150));
      ctx.on('change', 'select[data-f]', function (e, t) { st[t.getAttribute('data-f')] = t.value; st.hal = 1; gambarTabel(); });
      ctx.on('click', '[data-hal]', function (e, t) { st.hal = +t.getAttribute('data-hal'); gambarTabel(); });
      var buka = function (id) { location.hash = pengawas ? '#/progres?p=' + id : '#/proyek?id=' + id; };
      ctx.on('click', '[data-buka]', function (e, t) { buka(t.getAttribute('data-buka')); });
      ctx.on('keydown', '[data-buka]', function (e, t) { if (e.key === 'Enter') buka(t.getAttribute('data-buka')); });
      ctx.nanti(function () {
        var el = ctx.el.querySelector('#kurva-dash'); if (!el) return;
        if (!d.kurva.label.length) { el.innerHTML = kosong('chart-line', 'Belum ada kurva', 'Kurva muncul setelah RAB disetujui dan jadwal diisi.'); return; }
        Grafik.garis(el, d.kurva.label, [{ nama: 'Rencana', warna: '#0D4EA6', data: d.kurva.rencana }, { nama: 'Aktual', warna: '#D32F2F', data: d.kurva.aktual }], { maks: 100, judul: 'Kurva S' });
      });
    });
    function kpi(w, l, v, ikon) { return '<div class="kpi ' + w + '"><div><small>' + l + '</small><b>' + esc(v) + '</b></div><span class="ikon-kpi">' + ik(ikon, 'b') + '</span></div>'; }
    function indik(t, ikon, n, l) { return '<div class="kartu indikator"><span class="kotak ' + t + '">' + ik(ikon, 'b') + '</span><div><b>' + n + '</b><span>' + l + '</span></div></div>'; }
  }
});
