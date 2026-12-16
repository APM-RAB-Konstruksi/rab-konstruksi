/* grafik.js — Grafik SVG buatan sendiri (tanpa pustaka): garis (kurva S), donat, batang. Tooltip + legenda + label angka. */
'use strict';
var Grafik = {
  /** seri: [{nama, warna, data:[angka|null], garis:'putus'?}], label: [teks], o: {tinggi, maks, satuan, fmt} */
  garis: function (el, label, seri, o) {
    o = o || {}; var W = 720, H = o.tinggi || 260, kiri = o.kiri || 46, bawah = 28, atas = 12, kanan = 12;
    var maks = o.maks || Math.max(1, Math.max.apply(null, seri.reduce(function (a, s) { return a.concat(s.data.filter(function (x) { return x != null; })); }, [0]))) * 1.08;
    var n = Math.max(1, label.length - 1), X = function (i) { return kiri + (W - kiri - kanan) * i / n; }, Y = function (v) { return atas + (H - atas - bawah) * (1 - v / maks); };
    var fmt = o.fmt || function (v) { return persen(v, 0); };
    var g = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="grafik" role="img" aria-label="' + esc(o.judul || 'Grafik') + '">';
    for (var k = 0; k <= 4; k++) { var v = maks * k / 4; g += '<line x1="' + kiri + '" x2="' + (W - kanan) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#E3E9F2" stroke-dasharray="3 4"/><text x="' + (kiri - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + esc(fmt(v)) + '</text>'; }
    var langkah = Math.ceil(label.length / 12);
    label.forEach(function (l, i) { if (i % langkah === 0 || i === label.length - 1) g += '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(l) + '</text>'; });
    seri.forEach(function (s) {
      var d = '', mulai = true;
      s.data.forEach(function (v, i) { if (v == null) { mulai = true; return; } d += (mulai ? 'M' : 'L') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); mulai = false; });
      g += '<path d="' + d + '" fill="none" stroke="' + s.warna + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"' + (s.garis === 'putus' ? ' stroke-dasharray="7 5" class="garis-pudar"' : ' pathLength="1" class="garis-anim"') + '/>';
      var akhir = -1; s.data.forEach(function (v, i) { if (v != null) akhir = i; });
      if (akhir >= 0 && o.titikAkhir !== false) g += '<circle cx="' + X(akhir) + '" cy="' + Y(s.data[akhir]) + '" r="4.5" fill="#fff" stroke="' + s.warna + '" stroke-width="2.5"/>';
    });
    g += '<line class="kursor" x1="0" x2="0" y1="' + atas + '" y2="' + (H - bawah) + '" stroke="#9AA9C0" stroke-width="1" visibility="hidden"/><rect x="' + kiri + '" y="0" width="' + (W - kiri - kanan) + '" height="' + H + '" fill="transparent" class="area"/></svg>';
    el.style.position = 'relative';
    el.innerHTML = (o.legenda !== false ? '<div class="legenda" style="margin-bottom:8px">' + seri.map(function (s) { return '<span><i style="background:' + s.warna + '"></i>' + esc(s.nama) + '</span>'; }).join('') + '</div>' : '') + g + '<div class="tip" hidden></div>';
    var svg = el.querySelector('svg'), tip = el.querySelector('.tip'), kur = svg.querySelector('.kursor');
    var gerak = function (e) {
      var r = svg.getBoundingClientRect(), x = ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) / r.width * W;
      var i = Math.max(0, Math.min(label.length - 1, Math.round((x - kiri) / (W - kiri - kanan) * n)));
      kur.setAttribute('x1', X(i)); kur.setAttribute('x2', X(i)); kur.setAttribute('visibility', 'visible');
      tip.hidden = false; tip.innerHTML = '<b>' + esc(label[i]) + '</b>' + seri.map(function (s) { return '<div style="color:' + s.warna + '">' + esc(s.nama) + ': <b>' + (s.data[i] == null ? '-' : esc(fmt(s.data[i]))) + '</b></div>'; }).join('');
      var px = X(i) / W * r.width; tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(4, px + 12)) + 'px'; tip.style.top = '30px';
    };
    svg.addEventListener('mousemove', gerak); svg.addEventListener('touchstart', gerak, { passive: true }); svg.addEventListener('touchmove', gerak, { passive: true });
    svg.addEventListener('mouseleave', function () { tip.hidden = true; kur.setAttribute('visibility', 'hidden'); });
  },
  donat: function (nilai, warna, ukuran, label) {
    var u = ukuran || 120, r = u / 2 - 9, k = 2 * Math.PI * r, p = Math.max(0, Math.min(100, nilai || 0));
    return '<div class="donat" style="width:' + u + 'px;height:' + u + 'px" role="img" aria-label="' + esc((label || '') + ' ' + persen(p, 0)) + '"><svg width="' + u + '" height="' + u + '" viewBox="0 0 ' + u + ' ' + u + '"><circle cx="' + u / 2 + '" cy="' + u / 2 + '" r="' + r + '" fill="none" stroke="#E6EDF7" stroke-width="12"/>' +
      '<circle cx="' + u / 2 + '" cy="' + u / 2 + '" r="' + r + '" fill="none" stroke="' + warna + '" stroke-width="12" stroke-linecap="round" class="donat-isi" style="--k:' + k + '" stroke-dasharray="' + (k * p / 100) + ' ' + k + '" transform="rotate(-90 ' + u / 2 + ' ' + u / 2 + ')"/></svg><b style="font-size:' + Math.round(u / 5.5) + 'px">' + persen(p, 0) + '</b></div>';
  },
  /** Batang horizontal: data [{label, nilai, warna?, teks?}] */
  batang: function (data, o) {
    o = o || {}; var maks = o.maks || Math.max(1, Math.max.apply(null, data.map(function (d) { return d.nilai; })));
    return '<div style="display:grid;gap:12px">' + data.map(function (d) {
      return '<div><div class="baris" style="justify-content:space-between;font-size:14px;margin-bottom:4px;flex-wrap:nowrap"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(d.label) + '</span><b class="angka">' + esc(d.teks || persen(d.nilai, 0)) + '</b></div>' +
        '<div class="bar-mini" style="height:12px"><i style="width:' + Math.max(0, Math.min(100, d.nilai / maks * 100)) + '%;background:' + (d.warna || 'var(--biru)') + '"></i></div></div>';
    }).join('') + '</div>';
  }
};
