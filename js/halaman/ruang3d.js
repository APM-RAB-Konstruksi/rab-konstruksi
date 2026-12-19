/* Ruang Proyek 3D — model ukuran (parametrik) atau unggahan GLB/OBJ, klik elemen → detail item RAB,
 * garis waktu mingguan (masa lalu = progres aktual, masa depan = rencana jadwal). three.js dimuat hanya di sini. */
'use strict';
var R3D = {
  modul: null, v: null, wadah: null, kunci: '', buf: {}, elemen: [], pilih: '', main: null,
  muatModul: function () { return this.modul || (this.modul = import(new URL('js/tiga.js', document.baseURI).href)); },
  lepas: function () { if (this.main) { clearInterval(this.main); this.main = null; } if (this.v) { this.v.hapus(); this.v = null; } this.wadah = null; this.kunci = ''; this.elemen = []; this.pilih = ''; }
};
window.addEventListener('hashchange', function () { if (!/^#\/ruang3d/.test(location.hash)) R3D.lepas(); });

function b64keU8(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function ambilBerkasModel(id, saat) {
  if (R3D.buf[id]) return Promise.resolve(R3D.buf[id]);
  var bagian = [];
  var ambil = function (i) {
    return API.panggil('berkas.ambil', { id: id, idx: i }, { diam: true, batasMs: 90000 }).then(function (b) {
      bagian.push(b64keU8(b.data)); if (saat) saat(i + 1, b.total);
      return i + 1 < b.total ? ambil(i + 1) : b;
    });
  };
  return ambil(0).then(function () {
    var n = bagian.reduce(function (s, x) { return s + x.length; }, 0), u = new Uint8Array(n), o = 0;
    bagian.forEach(function (x) { u.set(x, o); o += x.length; });
    R3D.buf[id] = u.buffer; return u.buffer;
  });
}
/** Unggah berkas besar per potongan 3 MB (maks. 12 potongan = 36 MB). */
function unggahPotongan(berkas, pid, jenis, saat) {
  var UK = 3 * 1024 * 1024, total = Math.ceil(berkas.size / UK), uid = idAcak(20);
  if (total > 12) return Promise.reject(new Error('Berkas maksimal 36 MB.'));
  var kirim = function (i) {
    return berkas.slice(i * UK, (i + 1) * UK).arrayBuffer().then(function (ab) {
      var u = new Uint8Array(ab), s = ''; for (var j = 0; j < u.length; j += 0x8000) s += String.fromCharCode.apply(null, u.subarray(j, j + 0x8000));
      return API.panggil('berkas.unggah', { proyek_id: pid, uploadId: uid, idx: i, total: total, nama: berkas.name, mime: berkas.type, ukuran: berkas.size, jenis: jenis, data: btoa(s) }, { diam: true, batasMs: 120000 });
    }).then(function (r) { if (saat) saat(i + 1, total); return i + 1 < total ? kirim(i + 1) : r; });
  };
  return kirim(0);
}
var POLA_TAUT = [['pondasi', /pondasi|galian|urugan|lantai kerja/i], ['sloof', /sloof/i], ['kolom', /kolom/i], ['balok', /balok|ring/i], ['pelat', /pelat|plat|dak/i],
  ['dinding', /dinding|bata|hebel|plester|acian|cat/i], ['lantai', /keramik|granit|lantai/i], ['atap', /atap|genteng|rangka/i],
  ['_tanah', /galian|timbunan|tanah/i], ['_pondasi', /pondasi|agregat|base|sub ?base/i], ['_perkerasan', /aspal|beton|perkerasan|lapen|rigid|ac-wc|ac-bc/i],
  ['_galian', /galian|lantai kerja/i], ['_dinding', /pasangan|saluran|batu|beton/i]];
function tebakTautan(elemen, item) {
  return elemen.map(function (e) {
    var pola = POLA_TAUT.filter(function (p) { return e.ref.indexOf(p[0]) === 0 || (p[0][0] === '_' && e.ref.indexOf(p[0]) > 0); })[0];
    var it = pola && item.filter(function (x) { return pola[1].test(x.uraian) || pola[1].test(x.kelompok); })[0];
    return it ? { ref: e.ref, kunci: it.kunci, label: e.label } : null;
  }).filter(Boolean);
}
function statusPada(it, w, kini) {
  if (!it) return null;
  var akhir = it.mulai ? it.mulai + it.durasi - 1 : 0;
  if (w > kini) { if (!it.mulai) return 'Belum'; return w > akhir ? 'Selesai' : w >= it.mulai ? 'Berjalan' : 'Belum'; }   // masa depan = rencana
  var p = (it.minggu || [])[Math.max(0, Math.min(w, (it.minggu || []).length - 1))] || 0;
  if (p >= 100) return 'Selesai'; if (akhir && w > akhir) return 'Terlambat'; return p > 0 ? 'Berjalan' : 'Belum';
}
function tglMinggu(mulai, w) { if (!mulai) return ''; var d = new Date(mulai + 'T00:00:00'); d.setDate(d.getDate() + (Math.max(1, w) - 1) * 7); return tglId(d.toISOString().slice(0, 10)); }

Router.daftar('ruang3d', {
  judul: 'Ruang Proyek 3D', kerangka: 'tabel',
  muat: function (q) { var p = ProyekAktif.id(q); return p ? [['m3d.data', { proyek_id: p }]] : []; },
  render: function (ctx) {
    var pid = ProyekAktif.id(ctx.q);
    if (!pid) { ctx.el.innerHTML = '<div class="kartu">' + kosong('box', 'Belum ada proyek', 'Proyek yang Anda ikuti akan tampil di sini.') + '</div>'; return; }
    return Q('m3d.data', { proyek_id: pid }).then(function (d) {
      if (ctx.basi()) return;
      Shell.chip('Proyek: ' + d.proyek.nama);
      var st = ctx.st, bolehUbah = Sesi.bisa('ADMIN,ESTIMATOR'), m = d.model.filter(function (x) { return x.id === st.model; })[0] || d.model[0];
      if (st.pid !== pid) { st.pid = pid; st.w = d.kini; st.bangun = true; }
      st.w = Math.max(0, Math.min(d.minggu, st.w == null ? d.kini : st.w));
      var peta = {}, itemPeta = {}; d.tautan.forEach(function (t) { peta[t.ref] = t.kunci; }); d.item.forEach(function (it) { itemPeta[it.kunci] = it; });
      var w = st.w, rencana = d.rencana[w] || 0, aktual = w <= d.kini ? d.aktual[w] : null;

      ctx.el.innerHTML = '<div class="baris" style="margin-bottom:16px">' + ProyekAktif.pemilih(pid, 'ruang3d') +
        (d.model.length > 1 ? '<select class="input" style="max-width:260px" id="pilih-model" aria-label="Versi model">' + d.model.map(function (x) { return '<option value="' + esc(x.id) + '"' + (m && x.id === m.id ? ' selected' : '') + '>v' + x.versi + ' · ' + esc(x.nama) + '</option>'; }).join('') + '</select>' : '') +
        '<span class="tumbuh"></span>' + (bolehUbah ? '<button class="btn" data-aksi="param">' + ik('ruler') + 'Buat dari ukuran</button><label class="btn biru">' + ik('upload') + 'Unggah model<input type="file" accept=".glb,.obj" hidden id="f-model"></label>' : '') + '</div>' +
        '<div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start" id="r3d-grid">' +
          '<div class="kartu rapat" style="padding:0;overflow:hidden"><div id="slot-3d"></div>' +
            '<div class="garis-waktu" style="padding:16px 20px;border-top:1px solid var(--garis)"><div class="baris" style="flex-wrap:nowrap"><button class="btn ikon biru" data-aksi="main" aria-label="' + (R3D.main ? 'Jeda' : 'Putar') + ' garis waktu">' + ik(R3D.main ? 'pause' : 'play') + '</button>' +
              '<div class="tumbuh"><div class="baris" style="justify-content:space-between;font-size:14px"><b>Minggu ' + w + ' / ' + d.minggu + (w > d.kini ? ' <span class="lencana abu">Rencana</span>' : w === d.kini ? ' <span class="lencana biru">Minggu ini</span>' : '') + '</b><span class="muted">' + tglMinggu(d.proyek.tgl_mulai, w) + '</span></div>' +
              '<input type="range" min="0" max="' + d.minggu + '" value="' + w + '" id="geser-w" aria-label="Pilih minggu"></div>' +
              '<label class="baris" style="gap:6px;font-size:14px;flex-wrap:nowrap"><input type="checkbox" id="c-bangun"' + (st.bangun ? ' checked' : '') + '> Tampilkan bertahap</label></div>' +
              '<div class="legenda" style="margin-top:10px">' + [['Selesai', '#1B7F3B'], ['Berjalan', '#B45309'], ['Terlambat', '#D32F2F'], ['Belum dimulai', '#B8C2D1'], ['Belum ditautkan', '#C9D1DD']].map(function (x) { return '<span><i style="background:' + x[1] + ';height:10px;width:10px;border-radius:3px"></i>' + x[0] + '</span>'; }).join('') + '</div></div></div>' +
          '<div class="grid" style="gap:16px"><div class="kartu"><div class="baris" style="flex-wrap:nowrap;gap:16px"><div class="lingkar">' + Grafik.donat(d.proyek.progres, '#0D4EA6', 84, 'Progres') + '</div><div><div class="muted" style="font-size:13px">Progres aktual</div><b class="angka" style="font-size:24px">' + persen(d.proyek.progres) + '</b><div>' + lencana(d.proyek.status) + '</div></div></div>' +
            '<div class="baris" style="justify-content:space-between;margin-top:14px;font-size:14px"><span>Rencana minggu ' + w + '</span><b class="angka">' + persen(rencana) + '</b></div>' +
            '<div class="baris" style="justify-content:space-between;font-size:14px"><span>Aktual minggu ' + w + '</span><b class="angka">' + (aktual == null ? '—' : persen(aktual)) + '</b></div></div>' +
            '<div class="kartu" id="detail-el"></div></div></div>';

      var detail = function () {
        var el = ctx.el.querySelector('#detail-el'), ref = R3D.pilih, e = R3D.elemen.filter(function (x) { return x.ref === ref; })[0];
        if (!ref || !e) { el.innerHTML = '<h3>Detail elemen</h3><p class="muted" style="margin:8px 0 0">Klik bagian model untuk melihat item RAB, progres, dan foto terakhirnya.</p>' + (R3D.elemen.length ? '<div class="muted" style="font-size:13px;margin-top:10px">' + R3D.elemen.length + ' elemen · ' + R3D.elemen.filter(function (x) { return peta[x.ref]; }).length + ' tertaut ke RAB</div>' : ''); return; }
        var it = itemPeta[peta[ref]], s = statusPada(it, w, d.kini);
        el.innerHTML = '<div class="baris"><h3 class="tumbuh">' + esc(e.label) + '</h3><button class="btn ikon kecil hantu" data-aksi="tutup-el" aria-label="Tutup detail">' + ik('x') + '</button></div>' +
          (it ? '<div style="margin:8px 0 12px"><div class="muted" style="font-size:13px">' + esc(it.kelompok) + ' · ' + esc(it.kode || '') + '</div><b>' + esc(it.uraian) + '</b></div>' +
            '<div class="baris" style="justify-content:space-between;font-size:14px"><span>Status minggu ' + w + '</span>' + lencana(s) + '</div>' +
            '<div class="baris" style="justify-content:space-between;font-size:14px;margin-top:8px"><span>Terpasang</span><b class="angka">' + angka(it.terpasang, 2) + ' / ' + angka(it.volume, 2) + ' ' + esc(it.satuan) + '</b></div>' +
            barMini(it.persen, it.persen >= 100 ? 'hijau' : '') + '<div class="baris" style="justify-content:space-between;font-size:14px;margin-top:8px"><span>Jadwal</span><b>' + (it.mulai ? 'Minggu ' + it.mulai + '–' + (it.mulai + it.durasi - 1) : 'Belum dijadwalkan') + '</b></div>' +
            (Sesi.peran() !== 'KLIEN' || it.jumlah ? '<div class="baris" style="justify-content:space-between;font-size:14px;margin-top:8px"><span>Nilai item</span><b class="angka">' + rupiah(it.jumlah) + '</b></div>' : '') +
            (it.foto ? '<button class="btn hantu" style="padding:0;height:auto;margin-top:12px;width:100%" data-foto="' + esc(it.foto[0]) + '" aria-label="Perbesar foto"><img data-berkas="' + esc(it.foto[1] || it.foto[0]) + '" alt="Foto terakhir ' + esc(it.uraian) + '" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px;background:var(--abu-tint)"></button><div class="muted" style="font-size:12px;margin-top:4px">Foto ' + tglId(it.foto_tgl) + '</div>' : '')
            : '<div class="spanduk amber" style="margin-top:8px">' + ik('link') + '<div>Elemen ini belum ditautkan ke item RAB.</div></div>') +
          (bolehUbah && m ? isian('taut', 'Tautkan ke item RAB', '<select class="input" id="f-taut"><option value="">— tidak ditautkan —</option>' + d.item.map(function (x) { return '<option value="' + esc(x.kunci) + '"' + (x.kunci === peta[ref] ? ' selected' : '') + '>' + esc((x.kode ? x.kode + ' · ' : '') + x.uraian) + '</option>'; }).join('') + '</select>') : '');
        FotoMuat.pasang(el);
      };
      var warnai = function () { if (!R3D.v) return; var s = {}; R3D.elemen.forEach(function (e) { var it = itemPeta[peta[e.ref]]; if (it) s[e.ref] = statusPada(it, w, d.kini); }); R3D.v.warnai(s, R3D.pilih, st.bangun); };

      // ---- viewport persisten: tidak dibangun ulang saat halaman disegarkan di latar ----
      var slot = ctx.el.querySelector('#slot-3d'), kunciModel = m ? m.id : 'kosong';
      if (!m) { R3D.lepas(); slot.innerHTML = '<div class="viewport">' + kosong('box', 'Belum ada model 3D', bolehUbah ? 'Buat model dari ukuran bangunan, atau unggah GLB/OBJ dari SketchUp/Revit/Blender.' : 'Model 3D proyek belum diunggah oleh tim.') + '</div>'; detail(); }
      else if (R3D.wadah && R3D.kunci === kunciModel) { slot.replaceWith(R3D.wadah); ctx.nanti(function () { R3D.v && R3D.v.ukur(); warnai(); detail(); }); }
      else {
        R3D.lepas(); R3D.kunci = kunciModel;
        var wadah = document.createElement('div'); wadah.className = 'viewport'; wadah.id = 'slot-3d';
        wadah.innerHTML = '<div class="memuat3d">Menyiapkan tampilan 3D…</div><div class="pilihan" hidden></div><div class="alat"><button class="btn ikon kecil hantu" data-3d="dekat" aria-label="Perbesar">' + ik('zoom-in') + '</button><button class="btn ikon kecil hantu" data-3d="jauh" aria-label="Perkecil">' + ik('zoom-out') + '</button><button class="btn ikon kecil hantu" data-3d="pas" aria-label="Pas layar">' + ik('maximize') + '</button><button class="btn ikon kecil hantu" data-3d="putar" aria-label="Putar otomatis">' + ik('rotate-3d') + '</button><button class="btn ikon kecil hantu" data-3d="foto" aria-label="Simpan gambar">' + ik('camera') + '</button></div>';
        slot.replaceWith(wadah); R3D.wadah = wadah; detail();
        var info = wadah.querySelector('.memuat3d');
        ctx.nanti(function () {
          R3D.muatModul().then(function (T3) {
            if (R3D.wadah !== wadah) return;
            var buat = m.mode === 'param' ? Promise.resolve(T3.buatParametrik(m.param || {}).grup)
              : ambilBerkasModel(m.berkas_id, function (i, n) { info.textContent = 'Mengunduh model ' + i + '/' + n + '…'; }).then(function (buf) { info.textContent = 'Membaca model…'; return T3.muatBerkas(buf, m.format); });
            return buat.then(function (g) {
              if (R3D.wadah !== wadah) return;
              info.remove();
              R3D.v = new T3.Penampil(wadah, { saatPilih: function (ref) { R3D.pilih = ref || ''; var p = wadah.querySelector('.pilihan'), e = R3D.elemen.filter(function (x) { return x.ref === ref; })[0]; p.hidden = !e; if (e) p.innerHTML = ik('mouse-pointer-click', 'k') + esc(e.label); HALAMAN_3D.ulang(); } });
              R3D.v.setModel(g); R3D.elemen = T3.daftarElemen(g); HALAMAN_3D.ulang();
            });
          }).catch(function (er) { info.innerHTML = '<div style="text-align:center;padding:20px">' + ik('circle-alert') + '<p>' + esc(er.message || 'Tampilan 3D tidak bisa dibuka di perangkat ini.') + '</p></div>'; });
        });
      }
      HALAMAN_3D.ulang = function () { warnai(); detail(); };
      if (R3D.v) ctx.nanti(function () { warnai(); });

      if (R3D.wadah) R3D.wadah.onclick = function (e) {
        var b = e.target.closest('[data-3d]'); if (!b || !R3D.v) return;
        var a = b.getAttribute('data-3d');
        if (a === 'dekat') R3D.v.zoom(0.8); if (a === 'jauh') R3D.v.zoom(1.25); if (a === 'pas') R3D.v.paskan();
        if (a === 'putar') { R3D.v.putar = !R3D.v.putar; b.classList.toggle('aktif', R3D.v.putar); }
        if (a === 'foto') { R3D.v.renderer.render(R3D.v.scene, R3D.v.kamera); R3D.v.renderer.domElement.toBlob(function (bl) { Ekspor.unduh(bl, 'Model ' + d.proyek.kode + ' minggu ' + w + '.png'); }); }
      };
      var keMinggu = function (n) { st.w = n; Router.tampilkan({ diam: true }); };
      ctx.on('input', '#geser-w', function (e, t) { st.w = +t.value; ctx.el.querySelector('.garis-waktu b').firstChild.textContent = 'Minggu ' + st.w + ' / ' + d.minggu; });
      ctx.on('change', '#geser-w', function (e, t) { keMinggu(+t.value); });
      ctx.on('change', '#c-bangun', function (e, t) { st.bangun = t.checked; warnai(); });
      ctx.on('change', '#pilih-model', function (e, t) { st.model = t.value; Router.tampilkan({ diam: true }); });
      ctx.on('click', '[data-foto]', function (e, t) { lihatFoto(t.getAttribute('data-foto')); });
      ctx.aksi('tutup-el', function () { R3D.pilih = ''; var p = R3D.wadah && R3D.wadah.querySelector('.pilihan'); if (p) p.hidden = true; warnai(); detail(); });
      ctx.aksi('main', function () {
        if (R3D.main) { clearInterval(R3D.main); R3D.main = null; Router.tampilkan({ diam: true }); return; }
        if (st.w >= d.minggu) st.w = 0;
        R3D.main = setInterval(function () { if (!/^#\/ruang3d/.test(location.hash) || st.w >= d.minggu) { clearInterval(R3D.main); R3D.main = null; } else st.w++; Router.tampilkan({ diam: true }); }, 800);
        Router.tampilkan({ diam: true });
      });
      ctx.on('change', '#f-taut', function (e, t) {
        var ref = R3D.pilih, e0 = R3D.elemen.filter(function (x) { return x.ref === ref; })[0];
        T('m3d.tautkan', { model_id: m.id, ref: ref, kunci: t.value, label: e0 ? e0.label : ref }, { diam: true, sesudah: [['m3d.data', { proyek_id: pid }]] })
          .then(function () { UI.toast(t.value ? 'Elemen ditautkan.' : 'Tautan dilepas.', 'ok'); Router.tampilkan({ diam: true }); }, function (er) { UI.toast(er.message, 'bad'); });
      });
      ctx.aksi('param', function () { dialogModelUkuran(d, pid); });
      ctx.on('change', '#f-model', function (e, inp) {
        var f = inp.files[0]; inp.value = ''; if (!f) return;
        var fmt = /\.obj$/i.test(f.name) ? 'obj' : /\.glb$/i.test(f.name) ? 'glb' : '';
        if (!fmt) { UI.toast('Gunakan berkas .glb atau .obj (ekspor dari SketchUp/Revit/Blender).', 'warn'); return; }
        if (f.size > 36 * 1024 * 1024) { UI.toast('Berkas maksimal 36 MB. Kurangi detail/tekstur model lalu ekspor ulang.', 'warn'); return; }
        var t0 = UI.toast('Mengunggah model… 0%', 'info', 600000), ab = null;
        f.arrayBuffer().then(function (x) { ab = x; return unggahPotongan(f, pid, 'model', function (i, n) { t0.querySelector('div').textContent = 'Mengunggah model… ' + Math.round(i / n * 100) + '%'; }); })
          .then(function (r) {
            R3D.buf[r.berkas_id] = ab;
            return T('m3d.simpan', { proyek_id: pid, mode: 'file', berkas_id: r.berkas_id, format: fmt, ukuran: f.size, nama: f.name.replace(/\.[^.]+$/, '') }, { sesudah: [['m3d.data', { proyek_id: pid }]] });
          }).then(function (r) { t0.remove(); UI.toast('Model diunggah. Klik elemen untuk menautkannya ke item RAB.', 'ok'); st.model = r.id; Router.tampilkan({ diam: true }); },
            function (er) { t0.remove(); UI.toast(er.message, 'bad'); });
      });
    });
  }
});
var HALAMAN_3D = { ulang: function () { } };

function dialogModelUkuran(d, pid) {
  var bid = d.proyek.bidang || '', jenis = /jalan|jembatan/i.test(bid) ? 'jalan' : /air|irigasi|saluran|drainase/i.test(bid) ? 'saluran' : 'gedung';
  var m = UI.modal({ judul: 'Model 3D dari ukuran', isi: '<form id="f-param" class="grid" style="gap:14px">' +
    isian('jenis', 'Jenis pekerjaan', pilihan('jenis', [['gedung', 'Gedung / rumah'], ['jalan', 'Jalan'], ['saluran', 'Saluran / drainase']], jenis)) +
    '<div class="grid g2">' + isian('p', 'Panjang (m)', inp('p', jenis === 'gedung' ? 12 : 200, { type: 'number', attr: ' step="0.1" min="1" required' })) + isian('l', 'Lebar (m)', inp('l', jenis === 'gedung' ? 8 : jenis === 'jalan' ? 6 : 1, { type: 'number', attr: ' step="0.1" min="0.3" required' })) + '</div>' +
    '<div class="grid g2" data-gedung>' + isian('lantai', 'Jumlah lantai', inp('lantai', 1, { type: 'number', attr: ' min="1" max="20"' })) + isian('tinggi', 'Tinggi per lantai (m)', inp('tinggi', 3.5, { type: 'number', attr: ' step="0.1" min="2.4" max="8"' })) + '</div>' +
    '<div data-gedung>' + isian('atap', 'Atap', pilihan('atap', [['pelana', 'Pelana'], ['datar', 'Dak datar']], 'pelana')) + '</div>' +
    '<div data-linier hidden>' + isian('segmen', 'Jumlah segmen (STA)', inp('segmen', 5, { type: 'number', attr: ' min="1" max="40"' })) + '</div>' +
    '<label class="baris" style="gap:8px"><input type="checkbox" name="auto" checked> Tautkan otomatis ke item RAB yang namanya cocok</label>' +
    '<p class="muted" style="margin:0;font-size:13px">Model ini skematis untuk memantau progres, bukan gambar kerja.</p></form>',
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn utama" form="f-param" type="submit">' + ik('box') + 'Buat model</button>' });
  var f = m.el.querySelector('form'), atur = function () { var g = f.jenis.value === 'gedung'; m.el.querySelectorAll('[data-gedung]').forEach(function (x) { x.hidden = !g; }); m.el.querySelector('[data-linier]').hidden = g; };
  f.jenis.onchange = atur; atur();
  f.onsubmit = function (e) {
    e.preventDefault(); var v = dataForm(f), btn = m.el.querySelector('[type=submit]');
    var param = { jenis: v.jenis, p: num(v.p), l: num(v.l), lantai: num(v.lantai), tinggi: num(v.tinggi), atap: v.atap, segmen: num(v.segmen) };
    UI.sibuk(btn, function () {
      return R3D.muatModul().then(function (T3) {
        var el = T3.buatParametrik(param).elemen, tautan = f.auto.checked ? tebakTautan(el, d.item) : [];
        return T('m3d.simpan', { proyek_id: pid, mode: 'param', param: param, nama: 'Model ' + (v.jenis === 'gedung' ? param.lantai + ' lantai ' : '') + param.p + '×' + param.l + ' m', tautan: tautan }, { sesudah: [['m3d.data', { proyek_id: pid }]] })
          .then(function (r) { m.tutup(); HST.ruang3d = Object.assign(HST.ruang3d || {}, { model: r.id }); UI.toast('Model dibuat · ' + tautan.length + ' elemen tertaut otomatis.', 'ok'); Router.tampilkan({ diam: true }); });
      }).catch(function (er) { UI.toast(er.message, 'bad'); });
    });
  };
}
