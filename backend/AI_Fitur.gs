/**
 * AI_Fitur.gs — Rute modul AI (khusus Admin) + fitur AI aplikasi RAB.
 * Semua hasil AI berstatus DRAFT/saran; data baru masuk RAB setelah disetujui Estimator.
 * Data margin (biaya umum & keuntungan) tidak dikirim ke AI kecuali fitur memerlukannya.
 * Pemanggilan AI terjadi DI LUAR kunci tulis; pemakaian dicatat ke AI_Log & kuota harian.
 */
var R = R || {};

/* --------------------------- Rute setup AI (Admin) --------------------------- */
R['ai.list']    = { roles: 'A', fn: function (ctx, p) { return apiAiList_(ctx, p); } };
R['ai.katalog'] = { roles: 'A', fn: function (ctx, p) { return apiAiKatalog_(ctx, p); } };
R['ai.model']   = { roles: 'A', tulisManual: true, fn: function (ctx, p) { return apiAiModel_(ctx, p); } };
R['ai.simpan']  = { roles: 'A', tulis: true, fn: function (ctx, p) { return apiAiSimpan_(ctx, p); } };
R['ai.kunci']   = { roles: 'A', tulisManual: true, fn: function (ctx, p) { return apiAiKunci_(ctx, p); } };
R['ai.hapus']   = { roles: 'A', tulis: true, fn: function (ctx, p) { return apiAiHapus_(ctx, p); } };
R['ai.uji']     = { roles: 'A', tulisManual: true, fn: function (ctx, p) { return apiAiUji_(ctx, p); } };

/* ------------------------------ Pembungkus pemanggilan ------------------------------ */
function aiPakaiKuota_(ctx) {
  var batas = num_(setting_('AI_KUOTA_HARIAN', 50)), k = 'AIQ_' + ctx.me.id, v = String(prop_(k, '')).split(':'), hari = today_();
  var n = v[0] === hari ? num_(v[1]) : 0;
  if (batas > 0 && n >= batas) throw galat_('KUOTA', 'Jatah AI harian Anda (' + batas + 'x) sudah habis. Coba lagi besok atau minta Admin menaikkan batas.');
  setProp_(k, hari + ':' + (n + 1));
}
function aiPanggil_(ctx, fitur, prompt, opsi) {
  aiPakaiKuota_(ctx);
  var t0 = Date.now();
  try {
    var h = aiJalankan_(prompt, opsi);
    DB.insert('AI_Log', [{ id: uuid_('AIL'), waktu: nowIso_(), user_id: ctx.me.id, fitur: fitur, penyedia: h.penyedia, model: h.model, ms: h.ms, ok: 'YA', pesan: '' }]);
    return h;
  } catch (e) {
    DB.insert('AI_Log', [{ id: uuid_('AIL'), waktu: nowIso_(), user_id: ctx.me.id, fitur: fitur, penyedia: '', model: '', ms: Date.now() - t0, ok: '', pesan: potong_(e.message, 200) }]);
    var g = galat_('AI_GAGAL', e.message || 'AI belum bisa memproses. Silakan lanjutkan secara manual.');
    g.fields = { percobaan: (e.percobaan || []).map(function (x) { return x.penyedia + ': ' + (x.ok ? 'ok' : x.pesan); }).join(' · ') };
    throw g;
  }
}
function b64_(s) { return String(s || '').replace(/^data:[^,]+,/, ''); }
function katalogAhspRingkas_(bidang, versiId, maks) {
  var v = versiId || acuanAktif_().id;
  return DB.filter('Master_AHSP', function (a) { return a.versi_id === v && (!bidang || a.bidang === bidang); }).slice(0, maks || 260)
    .map(function (a) { return a.kode + ' | ' + a.uraian + ' | ' + a.satuan; }).join('\n');
}

/* ------------------------------ 1. Draft RAB ------------------------------ */
R['ai.draftRab'] = { roles: 'AE', tulisManual: true, fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id); if (!pr) return fail_('Proyek tidak ditemukan.');
  if (!trim_(p.deskripsi) && !p.gambar) return fail_('Tulis deskripsi pekerjaan atau unggah gambar denah.');
  var v = p.versi_acuan || acuanAktif_().id, kat = katalogAhspRingkas_(pr.bidang, v);
  var prompt = 'Anda estimator RAB konstruksi Indonesia. Susun daftar pekerjaan untuk proyek bidang "' + pr.bidang + '" berdasarkan deskripsi' + (p.gambar ? ' dan gambar denah terlampir' : '') + '.\n' +
    'Deskripsi: ' + potong_(trim_(p.deskripsi), 1500) + '\n\nPilih kode AHSP HANYA dari katalog berikut (format: kode | uraian | satuan). Bila tidak ada yang cocok, isi kode_ahsp "" dan tulis uraian sendiri.\n' + kat +
    '\n\nPerkirakan volume secara wajar dari ukuran yang disebut. Balas HANYA JSON: {"items":[{"kelompok":"Pondasi","kode_ahsp":"","uraian":"","satuan":"m3","volume":0,"alasan":"rumus singkat volume"}],"asumsi":"..."}. Maks 40 item.';
  var h = aiPanggil_(ctx, 'draft_rab', prompt, { gambar: p.gambar ? b64_(p.gambar) : '', mime: p.mime || 'image/jpeg', json: true });
  var idx = {}; DB.filter('Master_AHSP', function (a) { return a.versi_id === v; }).forEach(function (a) { idx[a.kode] = a; });
  var peta = petaHarga_(pr.wilayah), oh = num_(p.overhead, num_(setting_('OH_DEFAULT', 10)));
  var items = ((h.data && h.data.items) || []).slice(0, 40).map(function (x) {
    var a = idx[trim_(x.kode_ahsp)], vol = Math.max(0, num_(x.volume));
    var c = a ? hitungAhsp_(a, peta, oh) : null;
    return { kelompok: trim_(x.kelompok) || (a ? a.divisi : 'Umum'), ahsp_id: a ? a.id : '', kode: a ? a.kode : '', uraian: a ? a.uraian : trim_(x.uraian), satuan: a ? a.satuan : trim_(x.satuan) || 'ls',
      volume: bulat_(vol, 3), harga_satuan: c ? c.hsp : 0, sumber: 'AI', alasan: potong_(x.alasan, 160), cocok: !!a };
  }).filter(function (x) { return x.uraian; });
  return ok_({ items: items, asumsi: potong_((h.data && h.data.asumsi) || '', 600), penyedia: h.penyedia, model: h.model },
    items.length + ' item draft dari AI (' + h.penyedia + '). Periksa volume & harga sebelum diterima.');
} };

/* ------------------------------ 2. Pemeriksa RAB ------------------------------ */
R['ai.periksaRab'] = { roles: 'AE', tulisManual: true, fn: function (ctx, p) {
  var rab = DB.get('Versi_RAB', p.rab_id); if (!rab) return fail_('Versi RAB tidak ditemukan.');
  bolehProyek_(ctx, rab.proyek_id);
  var pr = DB.get('Proyek', rab.proyek_id), items = itemRab_(rab.id), temuan = [];
  // pemeriksaan pasti (tanpa AI)
  items.forEach(function (it) {
    if (!(num_(it.volume) > 0)) temuan.push({ tingkat: 'tinggi', item: it.uraian, pesan: 'Volume kosong/0.' });
    if (!(num_(it.harga_satuan) > 0)) temuan.push({ tingkat: 'tinggi', item: it.uraian, pesan: 'Harga satuan 0 — lengkapi harga dasar atau AHSP.' });
  });
  if (!(num_(rab.smkk) > 0)) temuan.push({ tingkat: 'tinggi', item: 'SMKK', pesan: 'Biaya penerapan SMKK belum diisi.' });
  if (!(num_(rab.ppn) > 0)) temuan.push({ tingkat: 'sedang', item: 'PPN', pesan: 'PPN 0% — pastikan memang tidak dikenai PPN.' });
  var daftar = items.map(function (it) { return it.kelompok + ' | ' + it.uraian + ' | ' + num_(it.volume) + ' ' + it.satuan + ' | HSP ' + Math.round(num_(it.harga_satuan)); }).join('\n');
  var prompt = 'Anda reviewer RAB konstruksi Indonesia. Proyek: "' + pr.nama + '" (' + pr.bidang + ', lokasi ' + (pr.lokasi || '-') + ').\nDaftar item (kelompok | uraian | volume | harga satuan Rp):\n' + potong_(daftar, 9000) +
    '\n\nCari: volume yang janggal/tidak konsisten antar item, harga satuan yang tampak tidak wajar, dan pekerjaan penting yang kemungkinan terlewat. Jangan mengulang hal sepele.\nBalas HANYA JSON {"temuan":[{"tingkat":"tinggi|sedang|rendah","item":"","pesan":""}],"ringkasan":""}. Maks 12 temuan.';
  var ai = null, galat = '';
  try { var h = aiPanggil_(ctx, 'periksa_rab', prompt, { json: true }); ai = h.data || {}; ai.penyedia = h.penyedia; }
  catch (e) { galat = e.message; }
  ((ai && ai.temuan) || []).slice(0, 12).forEach(function (t) { temuan.push({ tingkat: ['tinggi', 'sedang', 'rendah'].indexOf(t.tingkat) > -1 ? t.tingkat : 'rendah', item: potong_(t.item, 120), pesan: potong_(t.pesan, 300), ai: true }); });
  return ok_({ temuan: temuan, ringkasan: ai ? potong_(ai.ringkasan, 500) : '', penyedia: ai ? ai.penyedia : '', galat_ai: galat },
    temuan.length ? temuan.length + ' temuan untuk diperiksa.' : 'Tidak ada temuan berarti.');
} };

/* ------------------------------ 3. Bantuan tender ------------------------------ */
R['ai.bandingTender'] = { roles: 'AE', tulisManual: true, fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id), rab = rabAktif_(p.proyek_id); if (!rab) return fail_('RAB belum ada.');
  var hps = num_(p.nilai_hps), tawar = num_(p.nilai_penawaran) || num_(rab.total); if (!hps) return fail_('Isi nilai HPS pembanding.');
  var kel = {}; itemRab_(rab.id).forEach(function (it) { kel[it.kelompok] = (kel[it.kelompok] || 0) + num_(it.jumlah); });
  var prompt = 'Anda konsultan tender konstruksi Indonesia. Nilai HPS: Rp ' + Math.round(hps) + '. Nilai penawaran: Rp ' + Math.round(tawar) + ' (' + bulat_(tawar / hps * 100, 2) + '% dari HPS). Batas wajar internal: ' + setting_('BATAS_WAJAR', 80) + '%.\n' +
    'Komposisi penawaran per kelompok (Rp): ' + JSON.stringify(kel) + '.\nJelaskan dalam bahasa Indonesia sederhana: posisi penawaran, risiko bila terlalu rendah/tinggi, dan 3 langkah konkret yang disarankan. Balas HANYA JSON {"posisi":"","risiko":[""],"saran":[""]}.';
  var h = aiPanggil_(ctx, 'banding_tender', prompt, { json: true });
  return ok_({ hasil: h.data, penyedia: h.penyedia });
} };

/* ------------------------------ 4. Ringkasan progres ------------------------------ */
R['ai.ringkas'] = { roles: 'AEP', tulisManual: true, fn: function (ctx, p) {
  bolehProyek_(ctx, p.proyek_id);
  var pr = DB.get('Proyek', p.proyek_id), a = analisisProyek_(pr), uraian = {};
  a.items.forEach(function (it) { uraian[it.kunci] = it.uraian; });
  var lap = DB.filter('Progres', function (x) { return x.proyek_id === pr.id; }).slice(-25).map(function (x) { return x.tanggal + ' · ' + (uraian[x.kunci] || '-') + ' +' + num_(x.volume) + ' · ' + potong_(x.catatan, 80); }).join('\n');
  var tertinggal = a.items.filter(function (it) { var j = a.jadwal[it.kunci]; return j && num_(j.mulai) && a.kini >= num_(j.mulai) + num_(j.durasi) - 1 && a.persenItem[it.kunci] < 100; })
    .map(function (it) { return it.uraian + ' (' + a.persenItem[it.kunci] + '%)'; }).slice(0, 15);
  var prompt = 'Buat laporan mingguan singkat proyek "' + pr.nama + '" minggu ke-' + a.kini + ' dari ' + a.minggu + '. Progres aktual ' + a.progres + '%, rencana ' + a.rencana_kini + '%, deviasi ' + a.deviasi + '%.\n' +
    'Pekerjaan melewati jadwal dan belum selesai: ' + (tertinggal.join('; ') || 'tidak ada') + '.\nLaporan lapangan terbaru:\n' + (lap || '-') +
    '\n\nTulis dalam bahasa Indonesia untuk pemilik proyek: ringkasan 3 kalimat, daftar kendala, dan rekomendasi. Balas HANYA JSON {"ringkasan":"","kendala":[""],"rekomendasi":[""],"status":"aman|waspada|terlambat"}.';
  var h = aiPanggil_(ctx, 'ringkas_progres', prompt, { json: true });
  return ok_({ hasil: h.data, penyedia: h.penyedia, progres: a.progres, rencana: a.rencana_kini, deviasi: a.deviasi });
} };

/* ------------------------------ 5. Perkiraan progres dari foto ------------------------------ */
R['ai.foto'] = { roles: 'AEP', tulisManual: true, fn: function (ctx, p) {
  if (!p.gambar) return fail_('Ambil foto dulu.');
  var prompt = 'Foto ini menunjukkan pekerjaan konstruksi "' + potong_(trim_(p.uraian), 200) + '". Perkirakan persentase penyelesaian pekerjaan tersebut yang TERLIHAT di foto (0–100). ' +
    'Sebutkan dasar perkiraan & keraguan. Balas HANYA JSON {"persen":0,"alasan":"","keyakinan":"rendah|sedang|tinggi"}.';
  var h = aiPanggil_(ctx, 'foto_progres', prompt, { gambar: b64_(p.gambar), mime: p.mime || 'image/jpeg', json: true });
  var d = h.data || {};
  return ok_({ persen: Math.max(0, Math.min(100, Math.round(num_(d.persen)))), alasan: potong_(d.alasan, 400), keyakinan: d.keyakinan || 'rendah', penyedia: h.penyedia },
    'Saran AI. Angka final tetap diisi pengawas.');
} };

/* ------------------------------ 6. Tanya jawab data proyek ------------------------------ */
R['ai.tanya'] = { roles: 'AE', tulisManual: true, fn: function (ctx, p) {
  var q = trim_(p.pertanyaan); if (!q) return fail_('Tulis pertanyaan Anda.');
  var data = proyekTerlihat_(ctx).map(function (pr) {
    var a = analisisProyek_(pr);
    return pr.kode + ' | ' + pr.nama + ' | ' + pr.bidang + ' | status ' + a.status + ' | progres ' + a.progres + '% vs rencana ' + a.rencana_kini + '% | nilai RAB Rp ' + Math.round(a.nilai_rab) +
      ' | minggu ' + a.kini + '/' + a.minggu + ' | kelompok: ' + Object.keys(a.items.reduce(function (o, it) { o[it.kelompok] = 1; return o; }, {})).join(', ');
  }).join('\n');
  var prompt = 'Anda asisten data proyek konstruksi. Jawab pertanyaan HANYA berdasarkan data berikut; bila datanya tidak ada, katakan tidak tersedia.\nDATA PROYEK:\n' + potong_(data, 9000) +
    '\n\nPERTANYAAN: ' + potong_(q, 500) + '\nBalas HANYA JSON {"jawaban":"(bahasa Indonesia, ringkas)","proyek_terkait":["kode"]}.';
  var h = aiPanggil_(ctx, 'tanya_data', prompt, { json: true });
  return ok_({ jawaban: potong_((h.data || {}).jawaban, 2000), terkait: (h.data || {}).proyek_terkait || [], penyedia: h.penyedia });
} };

/* ------------------------------ 7. Studio Desain AI ------------------------------ */
R['ai.desain'] = { roles: 'AE', tulisManual: true, fn: function (ctx, p) {
  var q = trim_(p.prompt); if (!q && !p.sketsa) return fail_('Tulis kebutuhan desain atau unggah sketsa.');
  var sebelumnya = p.sebelumnya ? '\nDESAIN SAAT INI (ubah sesuai permintaan, pertahankan yang tidak diminta berubah):\n' + potong_(JSON.stringify(p.sebelumnya), 6000) : '';
  var prompt = 'Anda arsitek. Buat rancangan awal denah bangunan sederhana (persegi panjang per ruang, satuan meter, sumbu x ke kanan, y ke bawah, titik (0,0) di pojok kiri atas).\n' +
    'Kebutuhan: ' + potong_(q, 1500) + (p.sketsa ? '\nGunakan juga sketsa terlampir sebagai acuan.' : '') + sebelumnya +
    '\nAturan: ruang tidak boleh saling tumpang tindih; ruang berdempetan berbagi dinding; ukuran wajar untuk rumah/gedung di Indonesia; lantai dimulai dari 1.' +
    '\nBalas HANYA JSON {"judul":"","lantai":1,"tinggi_lantai":3.2,"tebal_dinding":0.15,"atap":"pelana|limasan|datar","ruang":[{"nama":"","lantai":1,"x":0,"y":0,"p":3,"l":3,"jenis":"kamar|ruang|km|dapur|teras|garasi|tangga"}],"pintu":[{"ruang":"","sisi":"atas|bawah|kiri|kanan"}],"catatan":""}.';
  var h = aiPanggil_(ctx, 'studio_desain', prompt, { gambar: p.sketsa ? b64_(p.sketsa) : '', mime: p.mime || 'image/jpeg', json: true });
  var d = h.data || {};
  var ruang = (d.ruang || []).slice(0, 60).map(function (r) {
    return { nama: potong_(trim_(r.nama) || 'Ruang', 40), lantai: Math.max(1, Math.round(num_(r.lantai, 1))), x: bulat_(num_(r.x), 2), y: bulat_(num_(r.y), 2),
      p: Math.max(0.8, bulat_(num_(r.p, 3), 2)), l: Math.max(0.8, bulat_(num_(r.l, 3), 2)), jenis: trim_(r.jenis) || 'ruang' };
  });
  if (!ruang.length) return fail_('AI tidak menghasilkan ruang. Coba perjelas kebutuhan, atau tambah ruang secara manual.');
  return ok_({ desain: { judul: potong_(trim_(d.judul) || 'Rancangan awal', 80), lantai: Math.max(1, Math.round(num_(d.lantai, 1))), tinggi_lantai: Math.min(6, Math.max(2.4, num_(d.tinggi_lantai, 3.2))),
    tebal_dinding: Math.min(0.4, Math.max(0.1, num_(d.tebal_dinding, 0.15))), atap: ['pelana', 'limasan', 'datar'].indexOf(d.atap) > -1 ? d.atap : 'pelana', ruang: ruang,
    pintu: (d.pintu || []).slice(0, 60), catatan: potong_(d.catatan, 600) }, penyedia: h.penyedia, model: h.model }, 'Rancangan awal dari ' + h.penyedia + '. Perhitungan struktur & gambar izin harus diperiksa ahli.');
} };
