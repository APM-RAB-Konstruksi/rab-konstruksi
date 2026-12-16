/* Uji backend di simulator GAS: alur lengkap + RBAC + anggaran baca/tulis Sheets (turbo2 §5) */
const { buatSim } = require('./gas-sim');
const S = buatSim();
let lulus = 0, gagal = 0; const catatan = [];
function cek(nama, kondisi, info) { if (kondisi) { lulus++; } else { gagal++; console.log('  ✗ ' + nama + (info ? ' → ' + JSON.stringify(info).slice(0, 400) : '')); } }
function ok(nama, r) { cek(nama, r && r.ok, r && r.error); return r && r.data; }
function ukur(label, fn) { const m = S.ukur(fn); catatan.push([label, m.eksekusi, m.baca, m.tulis, m.res && m.res.cached ? 'ya' : '']); return m; }

// ---------------- Setup ----------------
S.jalankan('setupAppEnvironment');
const pinAdmin = (S.log.find(l => /PIN\s+:/.test(l)) || '').split(':').pop().trim();
const sandiDarurat = (S.log.find(l => /Kata sandi\s+:/.test(l)) || '').split(':').pop().trim();
cek('setup menghasilkan PIN admin', /^\d{6}$/.test(pinAdmin), S.log);
cek('setup membuat SESSION_SECRET', !!S.props.SESSION_SECRET);
cek('PIN tidak disimpan di Sheets', !JSON.stringify(Object.values(S.spreadsheets).map(s => s.sheets.map(x => x.data))).includes(pinAdmin));
S.jalankan('setupAppEnvironment');   // idempoten
cek('setup kedua tidak membuat admin ganda', S.log.filter(l => /AKUN ADMIN PERTAMA/.test(l)).length === 1);

// ---------------- Login 1 panggilan ----------------
cek('login PIN salah ditolak', S.post('auth.login', { username: 'admin', pin: '000000' }).ok === false);
let m = ukur('login → boot + dashboard (1 panggilan)', () => S.post('auth.login', { username: 'admin', pin: pinAdmin, _sesudah: [['auth.boot', {}], ['dash.data', {}]] }));
const L = ok('login', m.res); const T = L.token;
cek('login _sesudah berisi boot & dashboard', m.res.sesudah && m.res.sesudah[0].ok && m.res.sesudah[1].ok, m.res.sesudah);
cek('boot berisi menu admin', m.res.sesudah[0].data.menu.indexOf('pengaturan') > -1);
cek('dashboard terisi proyek contoh', m.res.sesudah[1].data.proyek.length === 1, m.res.sesudah[1].data);
m = ukur('auth.boot diulang (cache L2)', () => S.post('auth.boot', {}, T));
cek('boot ulang dari cache & 0 baca Sheets', m.res.cached && m.baca === 0, m);
cek('tanpa token ditolak', S.post('dash.data', {}).error.code === 'AUTH_REQUIRED');
cek('token palsu ditolak', S.post('dash.data', {}, T.slice(0, -3) + 'abc').error.code === 'AUTH_REQUIRED');

// ---------------- Batch ----------------
m = ukur('5 baca dalam 1 batch', () => S.post('batch', { calls: [{ action: 'harga.list' }, { action: 'acuan.list' }, { action: 'proyek.list' }, { action: 'user.list' }, { action: 'alat.list' }] }, T));
cek('batch 5 baca = 1 eksekusi', m.eksekusi === 1 && m.res.data.every(x => x.ok), m.res);
cek('batch menolak aksi tulis', S.post('batch', { calls: [{ action: 'harga.simpan', payload: {} }] }, T).data[0].ok === false);

// ---------------- Harga & AHSP ----------------
const harga = ok('harga.list', S.post('harga.list', {}, T));
cek('harga contoh 22 item', harga.length === 22, harga.length);
S.post('harga.simpan', { id: harga[0].id, kode: 'L.01', jenis: 'Upah', nama: 'Pekerja', satuan: 'OH', harga: 124000, wilayah: 'Umum' }, T);   // tulis pertama: tabel riwayat masih dingin
m = ukur('simpan 1 harga (L1 hangat)', () => S.post('harga.simpan', { id: harga[0].id, kode: 'L.01', jenis: 'Upah', nama: 'Pekerja', satuan: 'OH', harga: 125000, wilayah: 'Umum' }, T));
ok('harga.simpan', m.res);
cek('simpan 1 baris: 0 baca, ≤2 tulis', m.baca === 0 && m.tulis <= 2, m);
m = ukur('harga.list setelah tulis', () => S.post('harga.list', {}, T));
cek('data baru langsung terlihat, 0 baca Sheets', m.res.data.find(h => h.kode === 'L.01').harga === 125000 && m.baca === 0, m);
cek('riwayat harga tercatat', ok('harga.riwayat', S.post('harga.riwayat', { kode: 'L.01' }, T)).length >= 1);
const ah = ok('ahsp.list', S.post('ahsp.list', {}, T));
const beton = ah.item.find(a => a.kode === 'A.4.1.1.7');
cek('AHSP beton punya harga satuan', beton && beton.hsp > 1000000, beton);
const det = ok('ahsp.detail', S.post('ahsp.detail', { id: beton.id }, T));
const d = det.hitung; cek('rumus HSP = D × (1+OH)', Math.abs(d.hsp - Math.round(d.d * 1.1 * 100) / 100) < 0.02 && d.rinci.length === 9, d);
cek('AHSP ganda ditolak', S.post('ahsp.simpan', { kode: 'A.4.1.1.7', uraian: 'x', satuan: 'm3', bidang: 'Gedung & Perumahan', koefisien: [{ kode: 'L.01', koef: 1 }] }, T).ok === false);
ok('alat.simpan sinkron ke harga', S.post('alat.simpan', { kode: 'E.04', nama: 'Vibrator', sewa_jam: 30000, operator_jam: 10000, bbm_jam: 5000 }, T));
cek('HSD alat → harga dasar', S.post('harga.list', {}, T).data.some(h => h.kode === 'E.04' && h.harga === 45000));

// ---------------- Impor CSV (dry-run → jalankan → ulang = idempoten) ----------------
const rowsH = [{ 'Kode': 'M.20', 'Jenis': 'Bahan', 'Nama Bahan': 'Pasir urug', 'Satuan': 'm3', 'Harga Satuan': 180000 }, { 'Kode': 'L.01', 'Jenis': 'Upah', 'Nama Bahan': 'Pekerja', 'Satuan': 'OH', 'Harga Satuan': 130000 }];
const pindai = ok('impor.pindai', S.post('impor.pindai', { jenis: 'harga', sumber: 'csv', rows: rowsH }, T));
cek('pindai: 1 baru, 1 berubah', pindai.tambah === 1 && pindai.ubah === 1, pindai);
cek('pindai tidak menulis', !S.post('harga.list', {}, T).data.some(h => h.kode === 'M.20'));
ok('impor.jalankan', S.post('impor.jalankan', { jenis: 'harga', sumber: 'csv', rows: rowsH }, T));
const ulang = ok('impor ulang', S.post('impor.jalankan', { jenis: 'harga', sumber: 'csv', rows: rowsH }, T));
cek('impor ulang idempoten (0 baru, 0 ubah)', ulang.tambah === 0 && ulang.ubah === 0, ulang);
const rowsA = [{ kode_ahsp: 'X.1', uraian: 'Urugan pasir uji', satuan: 'm3', bidang: 'Cipta Karya', jenis: 'Upah', kode_harga: 'L.01', koefisien: 0.3 },
  { kode_ahsp: 'X.1', jenis: 'Bahan', kode_harga: 'M.99', nama_komponen: 'Sirtu', satuan_komponen: 'm3', harga_komponen: 150000, koefisien: 1.2 }];
const impA = ok('impor AHSP', S.post('impor.jalankan', { jenis: 'ahsp', sumber: 'csv', rows: rowsA }, T));
cek('impor AHSP + komponen harga baru', impA.tambah === 1 && S.post('harga.list', {}, T).data.some(h => h.kode === 'M.99'), impA);

// ---------------- Proyek & RAB ----------------
const pr = ok('proyek.simpan', S.post('proyek.simpan', { nama: 'Gedung Kantor 2 Lantai', bidang: 'Gedung & Perumahan', tgl_mulai: '2026-11-02', tgl_selesai: '2027-04-30', lokasi: 'Makassar', klien: 'PT Uji', klien_hp: '0812 3456 7890' }, T));
cek('kode proyek otomatis', /^PRJ-\d+/.test(pr.kode), pr);
const ahIdx = {}; ok('ahsp', S.post('ahsp.list', {}, T)).item.forEach(a => ahIdx[a.kode] = a);
const items = [
  { kelompok: 'Persiapan', ahsp_id: ahIdx['A.2.2.1.1'].id, uraian: 'Galian', volume: 50 },
  { kelompok: 'Struktur', ahsp_id: ahIdx['A.4.1.1.7'].id, uraian: 'Beton', volume: 20 },
  { kelompok: 'Lain', uraian: 'Mobilisasi', satuan: 'ls', volume: 1, harga_satuan: 5000000 }
];
cek('overhead di luar 10–15% ditolak', S.post('rab.simpan', { proyek_id: pr.id, header: { overhead: 20 }, items }, T).ok === false);
cek('volume 0 ditolak', S.post('rab.simpan', { proyek_id: pr.id, header: { overhead: 12 }, items: [{ uraian: 'x', volume: 0 }] }, T).ok === false);
m = ukur('simpan RAB + baca ulang (_sesudah, 1 panggilan)', () => S.post('rab.simpan', { proyek_id: pr.id, header: { overhead: 12, ppn: 11, smkk: 2000000 }, items, _sesudah: [['rab.detail', { proyek_id: pr.id }]] }, T));
const rab1 = ok('rab.simpan', m.res);
cek('_sesudah berisi RAB baru', m.res.sesudah && m.res.sesudah[0].ok && m.res.sesudah[0].data.items.length === 3, m.res.sesudah);
const RD = m.res.sesudah[0].data;
const bl = RD.items.reduce((s, x) => s + x.jumlah, 0);
cek('total = (BL + SMKK) × 1,11', RD.rab.total === bl + 2000000 + Math.round((bl + 2000000) * 0.11), RD.rab);
cek('bobot total 100%', Math.abs(RD.items.reduce((s, x) => s + x.bobot, 0) - 100) < 0.01);
// edit draft = tetap revisi 1
const edit = RD.items.map(x => Object.assign({}, x, { volume: x.volume + 1 }));
const rab1b = ok('rab edit draft', S.post('rab.simpan', { proyek_id: pr.id, rab_id: rab1.id, header: { overhead: 12, ppn: 11, smkk: 2000000 }, items: edit }, T));
cek('edit draft tidak membuat versi baru', rab1b.id === rab1.id && !rab1b.baru, rab1b);
ok('rab.ajukan', S.post('rab.ajukan', { rab_id: rab1.id }, T));
ok('rab.setujui', S.post('rab.setujui', { rab_id: rab1.id }, T));
const RD2 = ok('rab.detail', S.post('rab.detail', { proyek_id: pr.id }, T));
cek('RAB terkunci (Disetujui) & aktif', RD2.rab.status === 'Disetujui' && RD2.rab.aktif, RD2.rab);
// ubah harga lalu analisa RAB terkunci tetap pakai snapshot
S.post('harga.simpan', { id: harga.find(h => h.kode === 'M.01').id, kode: 'M.01', jenis: 'Bahan', nama: 'Semen Portland', satuan: 'kg', harga: 9999, wilayah: 'Umum' }, T);
const kunciBeton = RD2.items.find(x => x.uraian.indexOf('Beton') > -1).kunci;
const an = ok('rab.analisa', S.post('rab.analisa', { rab_id: rab1.id, kunci: kunciBeton }, T));
cek('analisa RAB terkunci memakai harga beku', an.beku && Math.abs(an.hitung.hsp - an.tersimpan) < 1, an);
const rev = ok('edit RAB terkunci → revisi baru', S.post('rab.simpan', { proyek_id: pr.id, rab_id: rab1.id, header: { overhead: 12, ppn: 11, smkk: 2000000 }, items: RD2.items }, T));
cek('RAB terkunci tidak berubah, jadi Revisi 2', rev.baru && rev.no === 2, rev);
const cmp = ok('rab.bandingkan', S.post('rab.bandingkan', { a: rab1.id, b: rev.id }, T));
cek('bandingkan: beton berubah harga (semen naik)', cmp.baris.some(b => b.status === 'Berubah'), cmp.baris);
ok('rab.hapus draft', S.post('rab.hapus', { rab_id: rev.id }, T));

// ---------------- Jadwal & progres ----------------
ok('jadwal.simpan', S.post('jadwal.simpan', { proyek_id: pr.id, baris: RD2.items.map((x, i) => ({ kunci: x.kunci, mulai: i + 1, durasi: 4 })) }, T));
const jd = ok('jadwal.data', S.post('jadwal.data', { proyek_id: pr.id }, T));
cek('jadwal tersimpan', jd.baris.every(b => b.durasi === 4), jd.baris);
const fotoKecil = Buffer.from('fake-jpeg-bytes').toString('base64');
const lap = ok('progres.lapor', S.post('progres.lapor', { proyek_id: pr.id, kunci: RD2.items[0].kunci, mode: 'volume', nilai: 10, catatan: 'Galian lancar', offline_id: 'OFF-123', foto: [{ data: fotoKecil, thumb: fotoKecil, mime: 'image/jpeg' }] }, T));
const lap2 = ok('progres.lapor ulang (offline)', S.post('progres.lapor', { proyek_id: pr.id, kunci: RD2.items[0].kunci, mode: 'volume', nilai: 10, offline_id: 'OFF-123' }, T));
cek('kirim ulang offline tidak ganda', lap2.ganda === true, lap2);
cek('melebihi sisa ditolak', S.post('progres.lapor', { proyek_id: pr.id, kunci: RD2.items[0].kunci, mode: 'persen', nilai: 150 }, T).ok === false);
const form = ok('progres.form', S.post('progres.form', { proyek_id: pr.id }, T));
cek('terpasang ter-update', form.item[0].terpasang === 10, form.item[0]);
const riw = ok('progres.riwayat', S.post('progres.riwayat', { proyek_id: pr.id }, T));
cek('riwayat berisi foto', riw[0].foto.length === 1, riw[0]);
const ft = ok('berkas.ambil foto', S.post('berkas.ambil', { id: riw[0].foto[0][1] }, T));
cek('foto bisa diambil kembali', Buffer.from(ft.data, 'base64').toString() === 'fake-jpeg-bytes');

// ---------------- Peran: estimator, pengawas, klien ----------------
const est = ok('user estimator', S.post('user.simpan', { username: 'estimator1', nama: 'Budi Estimator', peran: 'ESTIMATOR', hp: '081234567890' }, T));
const pgw = ok('user pengawas', S.post('user.simpan', { username: 'pengawas1', nama: 'Andi Pengawas', peran: 'PENGAWAS', proyek_ids: [pr.id] }, T));
const kln = ok('user klien', S.post('user.simpan', { username: 'klien1', nama: 'PT Uji', peran: 'KLIEN', proyek_ids: [pr.id] }, T));
cek('PIN pengguna baru 6 digit', /^\d{6}$/.test(est.pin));
cek('username ganda ditolak', S.post('user.simpan', { username: 'estimator1', nama: 'X', peran: 'ESTIMATOR' }, T).ok === false);
const TP = S.post('auth.login', { username: 'pengawas1', pin: pgw.pin }).data.token, TK = S.post('auth.login', { username: 'klien1', pin: kln.pin }).data.token;
cek('pengawas tidak bisa simpan RAB', S.post('rab.simpan', { proyek_id: pr.id, items }, TP).error.code === 'FORBIDDEN');
cek('pengawas tidak bisa lihat harga', S.post('harga.list', {}, TP).error.code === 'FORBIDDEN');
const prContoh = S.post('proyek.list', {}, T).data.find(p => p.kode === 'PRJ-01');
cek('pengawas tidak bisa akses proyek lain', S.post('progres.form', { proyek_id: prContoh.id }, TP).error.code === 'FORBIDDEN');
ok('pengawas lapor progres', S.post('progres.lapor', { proyek_id: pr.id, kunci: RD2.items[1].kunci, mode: 'persen', nilai: 25 }, TP));
const rk = ok('klien rab.detail', S.post('rab.detail', { proyek_id: pr.id }, TK));
cek('klien tidak melihat overhead & analisa', rk.rab.overhead === undefined && rk.items[0].upah === undefined && rk.items[0].ahsp_id === undefined, rk.items[0]);
cek('klien hanya proyek sendiri', S.post('proyek.list', {}, TK).data.length === 1);
cek('klien tidak bisa tender', S.post('tender.data', { proyek_id: pr.id }, TK).error.code === 'FORBIDDEN');
ok('nonaktifkan klien', S.post('user.status', { id: kln.id, status: 'Nonaktif' }, T));
cek('sesi klien nonaktif berakhir', S.post('dash.data', {}, TK).error.code === 'AUTH_REQUIRED');

// ---------------- Dashboard, laporan, tender, 3D ----------------
const dash = ok('dash.data', S.post('dash.data', { _fresh: true }, T));
cek('dashboard 2 proyek + kurva', dash.proyek.length === 2 && dash.kurva.label.length > 0, dash.kurva);
const lp = ok('lap.data', S.post('lap.data', { proyek_id: pr.id }, T));
cek('laporan kelompok & biaya', lp.detail.kelompok.length === 3 && lp.detail.biaya_rencana.length === lp.detail.minggu + 1, lp.detail.kelompok);
const td = ok('tender.data', S.post('tender.data', { proyek_id: pr.id }, T));
cek('tender: 6 pengecekan & analisa', td.cek.length === 6 && td.analisa.length === 3 && td.harga_dasar.length > 5, td.cek);
cek('tender lolos (SMKK & OH ok)', td.lolos === true, td.cek);
const ts = ok('tender.simpan', S.post('tender.simpan', { proyek_id: pr.id, rab_id: td.rab.id, jenis: 'Penawaran', nilai: td.rab.total, nilai_hps: td.rab.total * 1.2 }, T));
const vf = ok('dok.verifikasi publik', S.post('dok.verifikasi', { kode: ts.kode }));
cek('verifikasi QR valid tanpa login', vf.valid && vf.nilai === td.rab.total, vf);
cek('kode palsu tidak valid', S.post('dok.verifikasi', { kode: 'ABCDEFGHJK' }).data.valid === false);
ok('m3d.simpan param', S.post('m3d.simpan', { proyek_id: pr.id, mode: 'param', nama: 'Gedung 2 lantai', param: { jenis: 'gedung', p: 12, l: 8, lantai: 2, tinggi: 3.5 }, tautan: [{ ref: 'pondasi', kunci: RD2.items[0].kunci, label: 'Pondasi' }] }, T));
const m3 = ok('m3d.data', S.post('m3d.data', { proyek_id: pr.id }, T));
cek('3D: model + tautan + item per minggu', m3.model.length === 1 && m3.tautan.length === 1 && m3.item[0].minggu.length === m3.minggu + 1, m3.tautan);
// unggah model berpotongan
const b1 = Buffer.from('glTF-part-1').toString('base64'), b2 = Buffer.from('-part-2').toString('base64');
const u1 = ok('unggah potongan 1', S.post('berkas.unggah', { proyek_id: pr.id, uploadId: 'UPL123456789', idx: 0, total: 2, nama: 'gedung.glb', data: b1, ukuran: 18 }, T));
const u2 = ok('unggah potongan 2', S.post('berkas.unggah', { proyek_id: pr.id, uploadId: 'UPL123456789', idx: 1, total: 2, nama: 'gedung.glb', data: b2, ukuran: 18 }, T));
cek('unggah selesai setelah potongan terakhir', !u1.selesai && u2.selesai && u2.potongan === 2, u2);
const g1 = ok('ambil potongan', S.post('berkas.ambil', { id: u2.berkas_id, idx: 1 }, T));
cek('potongan bisa diambil', Buffer.from(g1.data, 'base64').toString() === '-part-2' && g1.total === 2);

// ---------------- AI (failover Gemini 429 → Groq) ----------------
const ai = ok('ai.list', S.post('ai.list', {}, T));
cek('4 penyedia AI bawaan', ai.length === 4, ai.map(x => x.penyedia));
ok('ai.kunci gemini', S.post('ai.kunci', { id: ai[0].id, nilai: 'AIzaKUNCIRAHASIA123456' }, T));
ok('ai.kunci groq', S.post('ai.kunci', { id: ai[1].id, nilai: 'gsk_RAHASIAGROQ987654' }, T));
cek('kunci AI tersamar di respons', !JSON.stringify(S.post('ai.list', {}, T)).includes('KUNCIRAHASIA'));
cek('pengawas tidak bisa ai.list', S.post('ai.list', {}, TP).error.code === 'FORBIDDEN');
S.setFetch((url, o) => {
  if (url.indexOf('generativelanguage') > -1) return { code: 429, body: { error: { message: 'Resource exhausted (quota)' } } };
  if (url.indexOf('groq.com') > -1) {
    const body = JSON.parse(o.payload), isi = body.messages[0].content, teks = typeof isi === 'string' ? isi : isi[0].text;
    let jawab = { ok: true };
    if (teks.indexOf('Susun daftar pekerjaan') > -1) jawab = { items: [{ kelompok: 'Struktur', kode_ahsp: 'A.4.1.1.7', uraian: 'Beton', satuan: 'm3', volume: 12, alasan: '3x4x1' }, { kelompok: 'Lain', kode_ahsp: '', uraian: 'Pagar sementara', satuan: 'm', volume: 30 }], asumsi: 'uji' };
    if (teks.indexOf('arsitek') > -1) jawab = { judul: 'Rumah uji', lantai: 1, ruang: [{ nama: 'Kamar', x: 0, y: 0, p: 3, l: 3 }, { nama: 'Ruang tamu', x: 3, y: 0, p: 4, l: 3 }] };
    return { code: 200, body: { choices: [{ message: { content: '<think>hmm</think>```json\n' + JSON.stringify(jawab) + '\n```' } }] } };
  }
  return { code: 404, body: {} };
});
const dr = ok('ai.draftRab (failover)', S.post('ai.draftRab', { proyek_id: pr.id, deskripsi: 'Ruko 1 lantai 4x12 m' }, T));
cek('draft RAB: kode cocok dihitung, sisanya manual', dr.items.length === 2 && dr.items[0].cocok && dr.items[0].harga_satuan > 0 && !dr.items[1].cocok, dr.items);
cek('failover memakai Groq', dr.penyedia === 'Groq', dr.penyedia);
const ds = ok('ai.desain', S.post('ai.desain', { prompt: 'Rumah 2 kamar' }, T));
cek('desain berisi ruang', ds.desain.ruang.length === 2, ds);
ok('desain.simpan', S.post('desain.simpan', { proyek_id: pr.id, judul: 'Rumah uji', prompt: 'x', hasil: ds.desain }, T));
cek('desain tersimpan', ok('desain.list', S.post('desain.list', { proyek_id: pr.id }, T)).length === 1);
const per = ok('ai.periksaRab', S.post('ai.periksaRab', { rab_id: rab1.id }, T));
cek('pemeriksa RAB jalan', Array.isArray(per.temuan), per);

// ---------------- Notifikasi WA (antrean → Fonnte) ----------------
ok('rahasia fonnte', S.post('rahasia.simpan', { kunci: 'FONNTE_TOKEN', nilai: 'FONNTETOKENRAHASIA' }, T));
ok('aktifkan WA', S.post('notif.simpanMatriks', { wa_aktif: true, email_aktif: true, event: [{ id: 'RAB_DIAJUKAN', wa: true, email: true, inapp: true }] }, T));
ok('admin punya HP', S.post('user.simpan', { id: S.post('user.list', {}, T).data.find(u => u.username === 'admin').id, nama: 'Administrator', peran: 'ADMIN', hp: '081299998888', email: 'admin@contoh.id' }, T));
const rv = ok('revisi untuk diajukan', S.post('rab.revisi', { rab_id: rab1.id }, T));
let fonnte = 0; S.setFetch((url) => { if (url.indexOf('fonnte') > -1) { fonnte++; return { code: 200, body: { status: true } }; } return { code: 404, body: {} }; });
const aj = S.post('rab.ajukan', { rab_id: rv.id }, T);
cek('respons membawa nq (antrean)', aj.nq > 0, aj);
const kur = ok('notif.kuras', S.post('notif.kuras', {}, T));
cek('antrean terkirim via Fonnte & email', kur.terkirim >= 2 && fonnte >= 1 && S.surel.length >= 1, kur);
const ni = ok('notif.inapp', S.post('notif.inapp', {}, T));
cek('notifikasi in-app untuk admin', ni.belum >= 1, ni);
ok('crm.sync', S.post('crm.sync', {}, T));
const crm = ok('crm.list', S.post('crm.list', {}, T));
cek('CRM berisi pengguna & klien proyek', crm.some(k => k.segmen === 'Klien Proyek') && crm.some(k => k.segmen === 'Estimator'), crm.map(k => k.segmen));
const bl1 = ok('blast.buat', S.post('blast.buat', { judul: 'Info', pesan: 'Halo {nama}', segmen: 'Klien Proyek', batch: 10 }, T));
cek('blast mengecualikan opt-out & nomor tidak valid', bl1.total === 1, bl1);

// ---------------- Kunci sibuk & rahasia ----------------
S.setSibuk(true);
cek('kunci sibuk → SERVER_BUSY', S.post('harga.simpan', { kode: 'Z.1', jenis: 'Bahan', nama: 'z', satuan: 'kg', harga: 1 }, T).error.code === 'SERVER_BUSY');
S.setSibuk(false);
const semuaRespons = JSON.stringify([S.post('set.get', {}, T), S.post('notif.matriks', {}, T), S.post('user.list', {}, T), S.post('auth.boot', {}, T)]);
cek('tidak ada rahasia di respons', !semuaRespons.includes('FONNTETOKENRAHASIA') && !semuaRespons.includes(S.props.SESSION_SECRET) && !semuaRespons.includes(S.props.EMERGENCY_PASS_HASH), '');
const isiSheet = JSON.stringify(Object.values(S.spreadsheets).map(s => s.sheets.map(x => x.data)));
cek('tidak ada rahasia di Sheets', !isiSheet.includes('FONNTETOKENRAHASIA') && !isiSheet.includes('AIzaKUNCIRAHASIA') && !isiSheet.includes(S.props.SESSION_SECRET));
cek('akses darurat jalan', S.post('auth.login', { username: 'darurat', pin: sandiDarurat }).ok, sandiDarurat);
cek('keluar semua perangkat', S.post('auth.keluarSemua', {}, TP).ok && S.post('dash.data', {}, TP).error.code === 'AUTH_REQUIRED');
cek('tidak ada galat server tak terduga', !S.log.some(l => l.startsWith('ERR')), S.log.filter(l => l.startsWith('ERR')));

console.log('\nAnggaran baca/tulis Sheets (simulator):');
console.table(catatan.map(r => ({ momen: r[0], eksekusi: r[1], baca: r[2], tulis: r[3], cache: r[4] })));
console.log(`\nHasil: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
