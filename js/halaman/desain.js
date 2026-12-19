/* Studio Desain AI — percakapan → denah (SVG) + 3D + volume otomatis; edit ruang manual;
 * ekspor DXF (CAD/SketchUp), OBJ (SketchUp/Blender), IFC4 (Revit/BIM); kirim volume ke RAB sebagai draft. */
'use strict';
var DSN = { v: null, wadah: null, hash: '', modul: null,
  lepas: function () { if (this.v) { this.v.hapus(); this.v = null; } this.wadah = null; this.hash = ''; } };
window.addEventListener('hashchange', function () { if (!/^#\/desain/.test(location.hash)) DSN.lepas(); });
var WARNA_RUANG = { kamar: '#DCE8FA', km: '#D7F0F5', dapur: '#FBF0E4', teras: '#E7F4EC', garasi: '#ECEFF3', tangga: '#F1E9FB', ruang: '#F4F7FB' };
var JENIS_RUANG = [['ruang', 'Ruang umum'], ['kamar', 'Kamar tidur'], ['km', 'Kamar mandi/WC'], ['dapur', 'Dapur'], ['teras', 'Teras'], ['garasi', 'Garasi/carport'], ['tangga', 'Tangga']];
function desainContoh() {
  return { judul: 'Rumah tipe 54', lantai: 1, tinggi_lantai: 3.2, tebal_dinding: 0.15, atap: 'pelana', catatan: '', pintu: [],
    ruang: [{ nama: 'Teras', lantai: 1, x: 0, y: 0, p: 9, l: 1.5, jenis: 'teras' }, { nama: 'Ruang tamu', lantai: 1, x: 0, y: 1.5, p: 4, l: 3.5, jenis: 'ruang' },
      { nama: 'Kamar utama', lantai: 1, x: 4, y: 1.5, p: 5, l: 3.5, jenis: 'kamar' }, { nama: 'Ruang keluarga', lantai: 1, x: 0, y: 5, p: 4, l: 3, jenis: 'ruang' },
      { nama: 'Kamar 2', lantai: 1, x: 4, y: 5, p: 3, l: 3, jenis: 'kamar' }, { nama: 'KM/WC', lantai: 1, x: 7, y: 5, p: 2, l: 3, jenis: 'km' }, { nama: 'Dapur', lantai: 1, x: 0, y: 8, p: 9, l: 2.5, jenis: 'dapur' }] };
}
function gambarDenah(ds, lantai, pilih) {
  var R = (ds.ruang || []).map(function (r, i) { return Object.assign({ i: i }, r); }).filter(function (r) { return (r.lantai || 1) === lantai; });
  if (!R.length) return '<svg class="denah" viewBox="0 0 400 300"><text x="200" y="150" text-anchor="middle" fill="#5B6B82">Lantai ' + lantai + ' belum berisi ruang</text></svg>';
  var x1 = Math.min.apply(null, R.map(function (r) { return r.x; })), y1 = Math.min.apply(null, R.map(function (r) { return r.y; }));
  var x2 = Math.max.apply(null, R.map(function (r) { return r.x + r.p; })), y2 = Math.max.apply(null, R.map(function (r) { return r.y + r.l; }));
  var pad = 1.6, W = x2 - x1 + pad * 2, H = y2 - y1 + pad * 2, s = '';
  for (var gx = Math.floor(x1 - pad); gx <= x2 + pad; gx++) s += '<line x1="' + gx + '" x2="' + gx + '" y1="' + (y1 - pad) + '" y2="' + (y2 + pad) + '" stroke="#EDF1F7" stroke-width="0.02"/>';
  for (var gy = Math.floor(y1 - pad); gy <= y2 + pad; gy++) s += '<line y1="' + gy + '" y2="' + gy + '" x1="' + (x1 - pad) + '" x2="' + (x2 + pad) + '" stroke="#EDF1F7" stroke-width="0.02"/>';
  var t = ds.tebal_dinding || 0.15, fs = Math.max(0.22, Math.min(0.42, W / 34));
  R.forEach(function (r) {
    s += '<g data-ruang="' + r.i + '" style="cursor:pointer"><rect x="' + r.x + '" y="' + r.y + '" width="' + r.p + '" height="' + r.l + '" fill="' + (WARNA_RUANG[r.jenis] || '#F4F7FB') + '" stroke="' + (r.i === pilih ? '#1E6FD0' : '#0F1E3D') + '" stroke-width="' + (r.i === pilih ? t * 1.6 : t) + '"/>' +
      '<text x="' + (r.x + r.p / 2) + '" y="' + (r.y + r.l / 2 - fs * 0.2) + '" text-anchor="middle" style="font-size:' + fs + 'px;font-weight:600">' + esc(r.nama) + '</text>' +
      '<text x="' + (r.x + r.p / 2) + '" y="' + (r.y + r.l / 2 + fs * 1.1) + '" text-anchor="middle" style="font-size:' + fs * 0.85 + 'px;fill:#5B6B82">' + angka(r.p, 1) + '×' + angka(r.l, 1) + ' m · ' + angka(r.p * r.l, 1) + ' m²</text></g>';
  });
  (ds.pintu || []).forEach(function (p) {
    var r = R.filter(function (x) { return x.nama === p.ruang; })[0]; if (!r) return;
    var c = { atas: [r.x + r.p / 2, r.y, 1], bawah: [r.x + r.p / 2, r.y + r.l, 1], kiri: [r.x, r.y + r.l / 2, 0], kanan: [r.x + r.p, r.y + r.l / 2, 0] }[p.sisi]; if (!c) return;
    s += c[2] ? '<line x1="' + (c[0] - 0.45) + '" x2="' + (c[0] + 0.45) + '" y1="' + c[1] + '" y2="' + c[1] + '" stroke="#E07A1F" stroke-width="' + t * 1.4 + '"/>' : '<line y1="' + (c[1] - 0.45) + '" y2="' + (c[1] + 0.45) + '" x1="' + c[0] + '" x2="' + c[0] + '" stroke="#E07A1F" stroke-width="' + t * 1.4 + '"/>';
  });
  s += '<line x1="' + x1 + '" x2="' + x2 + '" y1="' + (y2 + 0.8) + '" y2="' + (y2 + 0.8) + '" stroke="#5B6B82" stroke-width="0.03"/><text x="' + (x1 + x2) / 2 + '" y="' + (y2 + 1.3) + '" text-anchor="middle" style="font-size:' + fs * 0.9 + 'px;fill:#5B6B82">' + angka(x2 - x1, 2) + ' m</text>' +
    '<line y1="' + y1 + '" y2="' + y2 + '" x1="' + (x2 + 0.8) + '" x2="' + (x2 + 0.8) + '" stroke="#5B6B82" stroke-width="0.03"/><text x="' + (x2 + 1.15) + '" y="' + (y1 + y2) / 2 + '" style="font-size:' + fs * 0.9 + 'px;fill:#5B6B82" transform="rotate(90 ' + (x2 + 1.15) + ' ' + (y1 + y2) / 2 + ')" text-anchor="middle">' + angka(y2 - y1, 2) + ' m</text>';
  return '<svg class="denah" viewBox="' + (x1 - pad) + ' ' + (y1 - pad) + ' ' + W + ' ' + H + '" role="img" aria-label="Denah lantai ' + lantai + '" preserveAspectRatio="xMidYMid meet">' + s + '</svg>';
}
function tumpang(ds) {
  var R = ds.ruang || [], hasil = [];
  for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) {
    var a = R[i], b = R[j]; if ((a.lantai || 1) !== (b.lantai || 1)) continue;
    if (a.x + a.p - 0.01 > b.x && b.x + b.p - 0.01 > a.x && a.y + a.l - 0.01 > b.y && b.y + b.l - 0.01 > a.y) hasil.push(a.nama + ' & ' + b.nama);
  }
  return hasil;
}

Router.daftar('desain', {
  judul: 'Studio Desain AI', kerangka: 'tabel',
  muat: function () { return [['desain.list', {}]]; },
  render: function (ctx) {
    return Q('desain.list', {}).then(function (riwayat) {
      if (ctx.basi()) return;
      var st = ctx.st, pid = ProyekAktif.id(ctx.q), pr = ProyekAktif.info(pid), aiOn = !!Sesi.boot.ai_aktif;
      st.chat = st.chat || []; st.lantai = st.lantai || 1; st.tab = st.tab || 'denah';
      if (!st.ds) { var lama = riwayat.filter(function (x) { return x.proyek_id === pid; })[0]; if (lama) { st.ds = JSON.parse(JSON.stringify(lama.hasil)); st.judulSimpan = lama.judul; } }
      var ds = st.ds, nl = ds ? Math.max(1, Math.max.apply(null, ds.ruang.map(function (r) { return r.lantai || 1; }))) : 1;
      if (st.lantai > nl) st.lantai = nl;
      Shell.chip(pr ? 'Proyek: ' + pr.nama : '');
      var bentrok = ds ? tumpang(ds) : [];

      ctx.el.innerHTML = '<div class="baris" style="margin-bottom:16px">' + ProyekAktif.pemilih(pid, 'desain') + '<span class="tumbuh"></span>' +
        (riwayat.length ? '<button class="btn hantu" data-aksi="riwayat">' + ik('history') + 'Riwayat (' + riwayat.length + ')</button>' : '') +
        (ds ? '<button class="btn" data-aksi="simpan">' + ik('save') + 'Simpan</button><button class="btn" data-aksi="ekspor">' + ik('download') + 'Ekspor</button><button class="btn utama" data-aksi="ke-rab"' + (pid ? '' : ' disabled') + '>' + ik('calculator') + 'Kirim ke RAB</button>' : '') + '</div>' +
        '<div class="grid" style="grid-template-columns:380px minmax(0,1fr);align-items:start" id="dsn-grid">' +
        '<div class="kartu obrolan"><div class="baris" style="margin-bottom:12px"><span class="kotak tint-biru" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center">' + ik('sparkles') + '</span><div class="tumbuh"><b>Asisten desain</b><div class="muted" style="font-size:13px">' + (aiOn ? 'Ceritakan bangunan yang ingin dibuat' : 'AI belum aktif') + '</div></div>' + (st.chat.length ? '<button class="btn ikon kecil hantu" data-aksi="bersihkan" aria-label="Mulai percakapan baru">' + ik('rotate-ccw') + '</button>' : '') + '</div>' +
          '<div class="pesan" id="pesan">' + (st.chat.length ? st.chat.map(function (c) { return '<div class="gelembung ' + c.dari + '">' + esc(c.teks).replace(/\n/g, '<br>') + '</div>'; }).join('') :
            '<div class="gelembung ai">Halo! Contoh permintaan:<br>• "Rumah 1 lantai 8×12 m, 3 kamar, 2 KM, carport"<br>• "Ruko 2 lantai 5×15 m, lantai atas 2 kamar"<br>• "Ubah kamar 2 jadi 3,5×3 m"<br><br>Hasilnya rancangan awal; struktur & gambar izin tetap diperiksa ahli.</div>') +
            (st.menunggu ? '<div class="gelembung ai">' + ik('loader-circle', 'putar') + ' Sedang merancang…</div>' : '') + '</div>' +
          (aiOn ? '<form id="f-tanya" style="margin-top:12px"><div id="sketsa-pratinjau"></div><textarea class="input" name="prompt" rows="3" style="height:auto;padding:10px 12px;resize:vertical" placeholder="' + (ds ? 'Minta perubahan, mis. tambah teras belakang 2 m' : 'Jelaskan kebutuhan bangunan…') + '" aria-label="Pesan ke asisten desain"></textarea>' +
            '<div class="baris" style="margin-top:8px"><label class="btn hantu kecil">' + ik('image-plus') + 'Sketsa<input type="file" accept="image/*" hidden id="f-sketsa"></label><span class="tumbuh"></span><button class="btn biru" type="submit"' + (st.menunggu ? ' disabled' : '') + '>' + ik('send') + 'Kirim</button></div></form>'
            : '<div class="spanduk amber" style="margin-top:12px">' + ik('info') + '<div>' + (Sesi.bisa('ADMIN') ? 'Aktifkan penyedia AI di <a href="#/pengaturan?tab=ai">Pengaturan → Penyedia AI</a>.' : 'Minta Admin mengaktifkan penyedia AI.') + ' Denah tetap bisa dibuat manual.</div></div>') +
          (!ds ? '<button class="btn" style="margin-top:10px" data-aksi="contoh">' + ik('layout-template') + 'Mulai dari contoh denah</button>' : '') + '</div>' +
        '<div class="grid" style="gap:16px">' + (ds ? '<div class="kartu rapat" style="padding:0;overflow:hidden"><div class="baris" style="padding:14px 18px;border-bottom:1px solid var(--garis)"><div class="tumbuh"><b>' + esc(ds.judul) + '</b><div class="muted" style="font-size:13px">' + ds.ruang.length + ' ruang · ' + nl + ' lantai · luas ' + angka(ds.ruang.reduce(function (s, r) { return s + r.p * r.l; }, 0), 1) + ' m²</div></div>' +
            '<div class="seg" role="tablist">' + [['denah', 'Denah'], ['3d', '3D'], ['volume', 'Volume']].map(function (t) { return '<button role="tab" data-tab="' + t[0] + '" class="' + (st.tab === t[0] ? 'aktif' : '') + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
            (nl > 1 && st.tab === 'denah' ? '<div class="baris" style="padding:10px 18px 0">' + Array.from({ length: nl }, function (_, i) { return '<button class="btn kecil' + (st.lantai === i + 1 ? ' biru' : '') + '" data-lantai="' + (i + 1) + '">Lantai ' + (i + 1) + '</button>'; }).join('') + '</div>' : '') +
            '<div style="padding:14px 18px" id="tampil-dsn"></div>' +
            (bentrok.length ? '<div class="spanduk merah" style="margin:0 18px 16px">' + ik('triangle-alert') + '<div>Ruang tumpang tindih: ' + esc(bentrok.join(', ')) + '. Perbaiki ukuran/posisi.</div></div>' : '') +
            (ds.catatan ? '<div class="spanduk biru" style="margin:0 18px 16px">' + ik('info') + '<div>' + esc(ds.catatan) + '</div></div>' : '') + '</div>' +
          '<div class="kartu" id="edit-ruang"></div>'
          : '<div class="kartu">' + kosong('pencil-ruler', 'Belum ada rancangan', 'Mulai dengan percakapan di samping, atau pakai contoh denah lalu ubah ukurannya.') + '</div>') + '</div></div>';

      var tampil = ctx.el.querySelector('#tampil-dsn');
      var gambar = function () {
        if (!tampil) return;
        if (st.tab === 'denah') { DSN.lepas(); tampil.innerHTML = gambarDenah(ds, st.lantai, st.pilih); }
        else if (st.tab === 'volume') { DSN.lepas(); var v = null; tampil.innerHTML = '<div class="muted">Menghitung…</div>'; muatTiga().then(function (T3) { v = T3.hitungVolume(ds); tampil.innerHTML = tabelVolume(v); }); }
        else {
          var h = hashData(ds);
          if (DSN.wadah && DSN.hash === h) { tampil.replaceChildren(DSN.wadah); DSN.v && DSN.v.ukur(); return; }
          DSN.lepas(); var w = document.createElement('div'); w.className = 'viewport'; w.style.height = '520px'; w.innerHTML = '<div class="memuat3d">Menyiapkan 3D…</div>'; tampil.replaceChildren(w); DSN.wadah = w; DSN.hash = h;
          muatTiga().then(function (T3) { if (DSN.wadah !== w) return; w.innerHTML = ''; DSN.v = new T3.Penampil(w, {}); DSN.v.setModel(T3.buatDariDenah(ds)); DSN.v.putar = true; },
            function (er) { w.innerHTML = '<div class="memuat3d">' + esc(er.message) + '</div>'; });
        }
      };
      var editor = function () {
        var el = ctx.el.querySelector('#edit-ruang'); if (!el) return;
        var r = ds.ruang[st.pilih];
        el.innerHTML = '<div class="baris" style="margin-bottom:12px"><h3 class="tumbuh">' + (r ? 'Ubah ruang' : 'Ruang') + '</h3><button class="btn kecil" data-aksi="tambah-ruang">' + ik('plus') + 'Tambah ruang</button></div>' +
          (r ? '<form id="f-ruang"><div class="grid g3" style="gap:12px">' + isian('nama', 'Nama', inp('nama', r.nama)) + isian('jenis', 'Jenis', pilihan('jenis', JENIS_RUANG, r.jenis)) + isian('lantai', 'Lantai', inp('lantai', r.lantai || 1, { type: 'number', attr: ' min="1" max="20"' })) +
            isian('x', 'Posisi X (m)', inp('x', r.x, { type: 'number', attr: ' step="0.05"' })) + isian('y', 'Posisi Y (m)', inp('y', r.y, { type: 'number', attr: ' step="0.05"' })) + '<div></div>' +
            isian('p', 'Panjang (m)', inp('p', r.p, { type: 'number', attr: ' step="0.05" min="0.8"' })) + isian('l', 'Lebar (m)', inp('l', r.l, { type: 'number', attr: ' step="0.05" min="0.8"' })) + '</div>' +
            '<div class="baris" style="margin-top:12px"><button class="btn bahaya" type="button" data-aksi="hapus-ruang">' + ik('trash-2') + 'Hapus</button><span class="tumbuh"></span><button class="btn biru" type="submit">' + ik('check') + 'Terapkan</button></div></form>'
            : '<p class="muted" style="margin:0">Klik ruang pada denah untuk mengubah nama, posisi, atau ukurannya.</p>') +
          '<div class="grid g3" style="gap:12px;margin-top:16px;padding-top:16px;border-top:1px solid var(--garis)">' + isian('tl', 'Tinggi lantai (m)', inp('tl', ds.tinggi_lantai, { type: 'number', attr: ' step="0.1" min="2.4" max="6" data-umum' })) +
            isian('td', 'Tebal dinding (m)', inp('td', ds.tebal_dinding, { type: 'number', attr: ' step="0.01" min="0.1" max="0.4" data-umum' })) + isian('atap', 'Atap', pilihan('atap', [['pelana', 'Pelana'], ['limasan', 'Limasan'], ['datar', 'Dak datar']], ds.atap, { attr: ' data-umum' })) + '</div>';
      };
      var ubah = function () { st.ds = ds; Router.kotor = false; Router.tampilkan({ diam: true }); };
      if (ds) { gambar(); editor(); }
      var pesan = ctx.el.querySelector('#pesan'); if (pesan) ctx.nanti(function () { pesan.scrollTop = pesan.scrollHeight; });

      ctx.on('click', '[data-tab]', function (e, t) { st.tab = t.getAttribute('data-tab'); Router.tampilkan({ diam: true }); });
      ctx.on('click', '[data-lantai]', function (e, t) { st.lantai = +t.getAttribute('data-lantai'); st.pilih = null; Router.tampilkan({ diam: true }); });
      ctx.on('click', '[data-ruang]', function (e, t) { st.pilih = +t.getAttribute('data-ruang'); gambar(); editor(); });
      ctx.on('submit', '#f-ruang', function (e, f) {
        e.preventDefault(); var v = dataForm(f), r = ds.ruang[st.pilih];
        Object.assign(r, { nama: v.nama || 'Ruang', jenis: v.jenis, lantai: Math.max(1, Math.round(num(v.lantai) || 1)), x: num(v.x), y: num(v.y), p: Math.max(0.8, num(v.p)), l: Math.max(0.8, num(v.l)) });
        st.lantai = r.lantai; ubah();
      });
      ctx.on('change', '[data-umum]', function () { var f = ctx.el.querySelector('#edit-ruang'); ds.tinggi_lantai = Math.min(6, Math.max(2.4, num(f.querySelector('#f-tl').value))); ds.tebal_dinding = Math.min(0.4, Math.max(0.1, num(f.querySelector('#f-td').value))); ds.atap = f.querySelector('#f-atap').value; ubah(); });
      ctx.aksi('tambah-ruang', function () {
        var R = ds.ruang.filter(function (r) { return (r.lantai || 1) === st.lantai; }), xm = R.reduce(function (m, r) { return Math.max(m, r.x + r.p); }, 0);
        ds.ruang.push({ nama: 'Ruang baru', lantai: st.lantai, x: xm, y: 0, p: 3, l: 3, jenis: 'ruang' }); st.pilih = ds.ruang.length - 1; ubah();
      });
      ctx.aksi('hapus-ruang', function () { ds.ruang.splice(st.pilih, 1); st.pilih = null; if (!ds.ruang.length) st.ds = null; ubah(); });
      ctx.aksi('contoh', function () { st.ds = desainContoh(); st.judulSimpan = ''; Router.tampilkan({ diam: true }); });
      ctx.aksi('bersihkan', function () { st.chat = []; Router.tampilkan({ diam: true }); });
      ctx.on('change', '#f-sketsa', function (e, inp_) {
        var f = inp_.files[0]; if (!f) return;
        kecilkanGambar(f, 1280).then(function (d) { st.sketsa = d; ctx.el.querySelector('#sketsa-pratinjau').innerHTML = '<div class="baris" style="margin-bottom:8px"><img src="' + d + '" alt="Sketsa" style="height:56px;border-radius:8px"><span class="muted tumbuh" style="font-size:13px">Sketsa terlampir</span><button class="btn ikon kecil hantu" type="button" data-aksi="buang-sketsa" aria-label="Buang sketsa">' + ik('x') + '</button></div>'; });
      });
      ctx.aksi('buang-sketsa', function () { st.sketsa = null; ctx.el.querySelector('#sketsa-pratinjau').innerHTML = ''; });
      ctx.on('submit', '#f-tanya', function (e, f) {
        e.preventDefault(); var q = f.prompt.value.trim(); if (!q && !st.sketsa) return;
        st.chat.push({ dari: 'saya', teks: (q || '(sketsa)') + (st.sketsa ? ' 📎' : '') }); st.menunggu = true; Router.tampilkan({ diam: true });
        T('ai.desain', { prompt: q, sketsa: st.sketsa || '', mime: 'image/jpeg', sebelumnya: st.ds || null }, { batasMs: 120000 }).then(function (h) {
          st.ds = h.desain; st.pilih = null; st.lantai = 1; st.sketsa = null;
          st.chat.push({ dari: 'ai', teks: 'Rancangan "' + h.desain.judul + '" siap: ' + h.desain.ruang.length + ' ruang.' + (h.desain.catatan ? '\n' + h.desain.catatan : '') + '\n(' + h.penyedia + ')' });
        }, function (er) { st.chat.push({ dari: 'ai', teks: er.message + ' Anda tetap bisa mengubah denah secara manual.' }); })
          .then(function () { st.menunggu = false; if (/^#\/desain/.test(location.hash)) Router.tampilkan({ diam: true }); });
      });
      ctx.aksi('simpan', function (b) {
        UI.sibuk(b, function () { return T('desain.simpan', { proyek_id: pid, judul: ds.judul, prompt: st.chat.filter(function (c) { return c.dari === 'saya'; }).map(function (c) { return c.teks; }).join('\n'), hasil: ds }, { sesudah: [['desain.list', {}]] })
          .then(function (r) { UI.toast('Desain disimpan (versi ' + r.versi + ').', 'ok'); }, function (er) { UI.toast(er.message, 'bad'); }); });
      });
      ctx.aksi('riwayat', function () {
        var m = UI.laci({ judul: 'Riwayat desain', isi: '<div class="grid" style="gap:10px">' + riwayat.map(function (x, i) { var pp = ProyekAktif.info(x.proyek_id); return '<button class="kartu" style="text-align:left;cursor:pointer;padding:14px" data-buka="' + i + '"><b>' + esc(x.judul) + ' · v' + x.versi + '</b><div class="muted" style="font-size:13px">' + (pp ? esc(pp.kode) + ' · ' : '') + esc(x.oleh) + ' · ' + tglId(x.dibuat) + '</div></button>'; }).join('') + '</div>' });
        m.el.addEventListener('click', function (e) { var b = e.target.closest('[data-buka]'); if (!b) return; var x = riwayat[+b.getAttribute('data-buka')]; st.ds = JSON.parse(JSON.stringify(x.hasil)); st.pilih = null; st.lantai = 1; m.tutup(); Router.tampilkan({ diam: true }); });
      });
      ctx.aksi('ekspor', function (b) {
        var m = UI.menuLepas(b, '<button data-f="dxf">' + ik('file-code') + 'DXF — AutoCAD / SketchUp</button><button data-f="obj">' + ik('box') + 'OBJ — SketchUp / Blender</button><button data-f="ifc">' + ik('building-2') + 'IFC4 — Revit / BIM</button><button data-f="svg">' + ik('image') + 'SVG — denah lantai ini</button><button data-f="json">' + ik('file-json') + 'JSON — cadangan desain</button>');
        m.onclick = function (e) {
          var f = e.target.closest('[data-f]'); if (!f) return; var j = f.getAttribute('data-f'), nama = ds.judul.replace(/[^\w\- ]+/g, '').trim() || 'desain';
          if (j === 'json') return Ekspor.unduhTeks(JSON.stringify(ds, null, 2), nama + '.json', 'application/json');
          if (j === 'svg') return Ekspor.unduhTeks(gambarDenah(ds, st.lantai, -1).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" '), nama + ' lantai ' + st.lantai + '.svg', 'image/svg+xml');
          muatTiga().then(function (T3) {
            if (j === 'dxf') Ekspor.unduhTeks(T3.eksporDXF(ds), nama + '.dxf', 'application/dxf');
            if (j === 'obj') Ekspor.unduhTeks(T3.eksporOBJ(T3.buatDariDenah(ds)), nama + '.obj', 'text/plain');
            if (j === 'ifc') Ekspor.unduhTeks(T3.eksporIFC(ds, ds.judul), nama + '.ifc', 'application/x-step');
            UI.toast('Berkas ' + j.toUpperCase() + ' diunduh. Ini rancangan awal — periksa skala & detail di perangkat lunak CAD/BIM.', 'ok', 5000);
          }, function (er) { UI.toast(er.message, 'bad'); });
        };
      });
      ctx.aksi('ke-rab', function (b) {
        UI.sibuk(b, function () {
          return Promise.all([muatTiga(), Q('ahsp.list', { wilayah: Sesi.set('WILAYAH_DEFAULT', 'Umum') })]).then(function (h) {
            var vol = h[0].hitungVolume(ds), katalog = h[1].item;
            var items = vol.item.filter(function (x) { return x[4] > 0; }).map(function (x) {
              var a = katalog.filter(function (k) { return x[1].test(k.uraian); })[0];
              return a ? { kelompok: x[0], ahsp_id: a.id, kode: a.kode, uraian: a.uraian, satuan: a.satuan, volume: x[4], harga_satuan: a.hsp, upah: a.upah, bahan: a.bahan, alat: a.alat, sumberItem: 'Desain' }
                : { kelompok: x[0], uraian: x[2] + ' (perlu dicek)', satuan: x[3], volume: x[4], harga_satuan: 0, sumberItem: 'Desain' };
            });
            sessionStorage.setItem('draft_rab_' + pid, JSON.stringify({ sumber: 'Studio Desain', asumsi: 'volume dari denah "' + ds.judul + '", luas ' + angka(vol.luas_lantai, 1) + ' m²', items: items }));
            location.hash = '#/rab?p=' + encodeURIComponent(pid);
          }, function (er) { UI.toast(er.message, 'bad'); });
        });
      });
    });
  }
});
function muatTiga() { return R3D.muatModul(); }
function tabelVolume(v) {
  return '<div class="grid g3" style="margin-bottom:14px">' + [['Luas lantai total', angka(v.luas_lantai, 1) + ' m²'], ['Panjang dinding', angka(v.panjang_dinding, 1) + ' m'], ['Luas dinding', angka(v.luas_dinding, 1) + ' m²']].map(function (x) { return '<div class="kotak-angka"><div class="muted" style="font-size:13px">' + x[0] + '</div><b class="angka" style="font-size:20px">' + x[1] + '</b></div>'; }).join('') + '</div>' +
    '<div class="tabel-wrap"><table class="tbl"><thead><tr><th>Kelompok</th><th>Uraian</th><th class="n">Volume</th><th>Satuan</th></tr></thead><tbody>' +
    v.item.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[2]) + '</td><td class="n angka">' + angka(x[4], 2) + '</td><td>' + esc(x[3]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
    '<p class="muted" style="font-size:13px;margin:10px 0 0">Perkiraan kasar dari denah (asumsi pondasi batu kali, struktur beton bertulang). Tekan "Kirim ke RAB" untuk menjadikannya draft RAB yang bisa dicek.</p>';
}
