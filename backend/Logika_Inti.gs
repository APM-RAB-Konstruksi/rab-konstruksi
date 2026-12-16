/**
 * Logika_Inti.gs — Utilitas, autentikasi, boot, pengguna, pengaturan, log audit.
 */
var R = R || {};

/* ============================== UTILITAS ============================== */
function num_(v, def) {
  if (v === '' || v === null || v === undefined) return def === undefined ? 0 : def;
  var n = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return isFinite(n) ? n : (def === undefined ? 0 : def);
}
function trim_(v) { return String(v == null ? '' : v).trim(); }
function nowIso_() { return new Date().toISOString(); }
function tz_() { return Session.getScriptTimeZone() || 'Asia/Makassar'; }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function potong_(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
function uuid_(prefix) { return (prefix ? prefix + '-' : '') + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(); }
function bulat_(n, d) { var f = Math.pow(10, d || 0); return Math.round(num_(n) * f) / f; }
function tgl_(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
/** Minggu ke-n sejak tanggal mulai proyek (minggu pertama = 1). */
function mingguKe_(mulai, tanggal) {
  var a = tgl_(mulai), b = tgl_(tanggal); if (!a || !b) return 1;
  return Math.max(1, Math.floor((b - a) / (7 * 864e5)) + 1);
}
function jumlahMinggu_(proyek) {
  var a = tgl_(proyek.tgl_mulai), b = tgl_(proyek.tgl_selesai);
  if (!a || !b || b <= a) return 12;
  return Math.max(1, Math.ceil((b - a + 864e5) / (7 * 864e5)));
}
function wajib_(p, daftar) {
  var f = {};
  daftar.forEach(function (k) { if (p[k] === undefined || p[k] === null || trim_(p[k]) === '') f[k] = 'Wajib diisi.'; });
  if (Object.keys(f).length) throw galat_('VALIDATION', 'Lengkapi isian yang ditandai.', f);
}
var _SET = null;
function setting_(k, def) {
  if (!_SET) { _SET = {}; try { DB.all('Pengaturan').forEach(function (r) { _SET[r.id] = r.nilai; }); } catch (e) { } }
  var v = _SET[k]; return v === undefined || v === '' ? (def === undefined ? '' : def) : v;
}
function catatLog_(ctx, aksi, objek, lama, baru) {
  try {
    var me = (ctx && ctx.me) || {};
    DB.insert('Log_Aktivitas', [{ id: uuid_('LOG'), waktu: nowIso_(), user_id: me.id || '', nama: me.nama || '', aksi: aksi, objek: potong_(objek, 120),
      ringkasan: potong_((lama ? lama + ' → ' : '') + (baru || ''), 300) }]);
  } catch (e) { }
}
/** Akses proyek: Admin & Estimator semua proyek; Pengawas & Klien hanya proyek yang ditugaskan. */
function bolehProyek_(ctx, pid) {
  if (!pid) throw galat_('VALIDATION', 'Proyek belum dipilih.');
  var me = ctx.me;
  if (me.peran === P_ADMIN || me.peran === P_EST) return true;
  if (me.proyek_ids.indexOf(pid) > -1) return true;
  throw galat_('FORBIDDEN', 'Anda tidak ditugaskan pada proyek ini.');
}
function proyekTerlihat_(ctx) {
  var me = ctx.me;
  return DB.all('Proyek').filter(function (p) {
    if (p.status === 'Arsip') return false;
    return me.peran === P_ADMIN || me.peran === P_EST || me.proyek_ids.indexOf(p.id) > -1;
  });
}

/* ============================== AUTENTIKASI ============================== */
var MENU_PERAN = {
  ADMIN: ['dashboard', 'proyek', 'harga', 'tender', 'progres', 'riwayat', 'ruang3d', 'desain', 'laporan', 'pengaturan'],
  ESTIMATOR: ['dashboard', 'proyek', 'harga', 'tender', 'progres', 'riwayat', 'ruang3d', 'desain', 'laporan'],
  PENGAWAS: ['dashboard', 'progres', 'foto', 'riwayat', 'ruang3d'],
  KLIEN: ['dashboard', 'proyek', 'ruang3d', 'laporan']
};

R['auth.login'] = { publik: true, fn: function (ctx, p) {
  var u = trim_(p.username).toLowerCase(), pin = String(p.pin || '');
  if (!u || !pin) return fail_('Isi nama pengguna dan PIN.', { fields: { username: !u ? 'Wajib diisi.' : '', pin: !pin ? 'Wajib diisi.' : '' } });
  var c = CacheService.getScriptCache(), kg = 'gagal_' + u, gagal = Number(c.get(kg) || 0);
  if (gagal >= 5) return fail_('Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.', { code: 'LOCKED' });
  var me = null;
  if (u === prop_('EMERGENCY_USER', 'darurat') && prop_('EMERGENCY_PASS_HASH')) {
    if (cekDarurat_(pin)) me = { id: 'darurat', username: 'darurat', nama: 'Akses Darurat', peran: P_ADMIN, darurat: true };
  } else {
    var user = DB.find('Pengguna', 'username', u);
    if (user && user.status === 'Aktif' && cekPin_(user.id, pin)) me = { id: user.id, username: user.username, nama: user.nama, peran: user.peran };
  }
  if (!me) { c.put(kg, String(gagal + 1), 900); return fail_('Nama pengguna atau PIN salah.', { code: 'AUTH_FAILED' }); }
  c.remove(kg);
  setProp_('LOGIN_' + me.id, nowIso_());
  return ok_({ token: buatSesi_(me), me: me });
} };

R['auth.boot'] = { roles: 'SEMUA', fn: function (ctx) {
  var me = ctx.me;
  var ai = false; try { ai = aiDaftar_().some(function (x) { return x.aktif && x.punyaKunci; }); } catch (e) { }
  return {
    me: { id: me.id, nama: me.nama, username: me.username, peran: me.peran, hp: me.hp || '', email: me.email || '', darurat: !!me.darurat },
    menu: MENU_PERAN[me.peran] || [],
    usaha: { nama: setting_('NAMA_USAHA', NAMA_APP), alamat: setting_('ALAMAT_USAHA'), logo: setting_('LOGO_URL') },
    set: { OH_MIN: num_(setting_('OH_MIN', 10)), OH_MAX: num_(setting_('OH_MAX', 15)), OH_DEFAULT: num_(setting_('OH_DEFAULT', 10)),
           PPN_DEFAULT: num_(setting_('PPN_DEFAULT', 11)), BATAS_WAJAR: num_(setting_('BATAS_WAJAR', 80)), DEVIASI: num_(setting_('DEVIASI_TERLAMBAT', 10)),
           WILAYAH_DEFAULT: setting_('WILAYAH_DEFAULT', 'Umum'), APP_URL: setting_('APP_URL'), KOTA_TTD: setting_('KOTA_TTD'),
           PENANDATANGAN: setting_('PENANDATANGAN'), JABATAN_TTD: setting_('JABATAN_TTD') },
    proyek: proyekTerlihat_(ctx).map(function (p) { return { id: p.id, kode: p.kode, nama: p.nama, bidang: p.bidang, status: p.status }; }),
    notif_belum: DB.filter('Notif_InApp', function (n) { return n.user_id === me.id && !n.dibaca; }).length,
    ai_aktif: ai, bidang: BIDANG, versi: APP_VERSION
  };
} };

R['auth.gantiPin'] = { roles: 'SEMUA', fn: function (ctx, p) {
  if (ctx.me.darurat) return fail_('Akses darurat tidak memakai PIN. Gunakan resetAksesDarurat() di editor.');
  if (!cekPin_(ctx.me.id, String(p.lama || ''))) return fail_('PIN lama salah.', { fields: { lama: 'PIN lama salah.' } });
  if (!/^\d{6}$/.test(String(p.baru || ''))) return fail_('PIN baru harus 6 angka.', { fields: { baru: 'Harus 6 angka.' } });
  simpanPin_(ctx.me.id, String(p.baru));
  catatLog_(ctx, 'GANTI_PIN', ctx.me.username, '', 'PIN diganti');
  return ok_(null, 'PIN berhasil diganti.');
} };

R['auth.keluarSemua'] = { roles: 'SEMUA', fn: function (ctx) { revokeAll_(ctx.me.id); return ok_(null, 'Anda keluar dari semua perangkat.'); } };

/* ============================== PENGGUNA ============================== */
R['user.list'] = { roles: 'A', fn: function () {
  return DB.all('Pengguna').map(function (u) {
    return { id: u.id, username: u.username, nama: u.nama, peran: u.peran, hp: u.hp, email: u.email, status: u.status,
      proyek_ids: String(u.proyek_ids || '').split(',').filter(String), dibuat: u.dibuat, login: prop_('LOGIN_' + u.id) };
  });
} };

R['user.simpan'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  wajib_(p, ['nama', 'peran']);
  if ([P_ADMIN, P_EST, P_PENGAWAS, P_KLIEN].indexOf(p.peran) < 0) return fail_('Peran tidak valid.');
  var proyek = (p.proyek_ids || []).filter(function (x) { return DB.get('Proyek', x); }).join(',');
  var hp = hp08_(p.hp);
  if (p.id) {
    var lama = DB.get('Pengguna', p.id); if (!lama) return fail_('Pengguna tidak ditemukan.');
    DB.update('Pengguna', p.id, { nama: trim_(p.nama), peran: p.peran, hp: hp, email: trim_(p.email), proyek_ids: proyek });
    catatLog_(ctx, 'UBAH_PENGGUNA', lama.username, lama.peran, p.peran);
    return ok_({ id: p.id }, 'Data pengguna disimpan.');
  }
  var u = trim_(p.username).toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(u)) return fail_('Nama pengguna 3–30 karakter: huruf kecil, angka, titik, garis bawah.', { fields: { username: 'Format tidak valid.' } });
  if (u === 'darurat' || DB.find('Pengguna', 'username', u)) return fail_('Nama pengguna sudah dipakai.', { fields: { username: 'Sudah dipakai.' } });
  var pin = /^\d{6}$/.test(String(p.pin || '')) ? String(p.pin) : pinAcak_(), id = uuid_('USR');
  DB.insert('Pengguna', [{ id: id, username: u, nama: trim_(p.nama), peran: p.peran, hp: hp, email: trim_(p.email), status: 'Aktif', proyek_ids: proyek, dibuat: nowIso_() }]);
  simpanPin_(id, pin);
  catatLog_(ctx, 'TAMBAH_PENGGUNA', u, '', p.peran);
  kirimNotif_('AKUN_DIBUAT', [{ id: id, nama: trim_(p.nama), hp: hp, email: trim_(p.email) }], { username: u }, id);
  return ok_({ id: id, pin: pin }, 'Pengguna ditambahkan. Berikan PIN kepada pengguna secara langsung.');
} };

R['user.resetPin'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var u = DB.get('Pengguna', p.id); if (!u) return fail_('Pengguna tidak ditemukan.');
  var pin = pinAcak_(); simpanPin_(u.id, pin); revokeAll_(u.id);
  catatLog_(ctx, 'RESET_PIN', u.username, '', 'PIN direset');
  return ok_({ pin: pin }, 'PIN baru dibuat. Sesi lama pengguna ini sudah diakhiri.');
} };

R['user.status'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var u = DB.get('Pengguna', p.id); if (!u) return fail_('Pengguna tidak ditemukan.');
  if (u.id === ctx.me.id) return fail_('Anda tidak bisa menonaktifkan akun sendiri.');
  var st = p.status === 'Aktif' ? 'Aktif' : 'Nonaktif';
  DB.update('Pengguna', u.id, { status: st }); if (st === 'Nonaktif') revokeAll_(u.id);
  catatLog_(ctx, 'STATUS_PENGGUNA', u.username, u.status, st);
  return ok_(null, 'Akun ' + u.username + ' ' + (st === 'Aktif' ? 'diaktifkan.' : 'dinonaktifkan.'));
} };

/* ============================== PENGATURAN ============================== */
R['set.get'] = { roles: 'A', fn: function () {
  var peta = {}; DB.all('Pengaturan').forEach(function (r) { peta[r.id] = { nilai: r.nilai, ket: r.keterangan }; });
  return {
    setting: SETTING_BAWAAN.map(function (s) { var x = peta[s[0]] || {}; return { kunci: s[0], nilai: x.nilai !== undefined ? x.nilai : s[1], ket: s[2] }; }),
    rahasia: RAHASIA_DASHBOARD.map(function (k) { return { kunci: k, ada: !!prop_(k), samar: samarkan_(prop_(k)) }; })
  };
} };
R['set.simpan'] = { roles: 'A', tulis: true, fn: function (ctx, p) {
  var n = p.nilai || {}, ubah = [];
  Object.keys(n).forEach(function (k) {
    if (!SETTING_BAWAAN.some(function (s) { return s[0] === k; })) return;
    var v = trim_(n[k]).slice(0, 4000), lama = DB.get('Pengaturan', k);
    if (lama) { if (String(lama.nilai) !== v) { DB.update('Pengaturan', k, { nilai: v }); ubah.push(k); } }
    else { DB.insert('Pengaturan', [{ id: k, nilai: v, keterangan: '' }]); ubah.push(k); }
  });
  var mn = num_(n.OH_MIN, null), mx = num_(n.OH_MAX, null);
  if (mn !== null && mx !== null && mn > mx) throw galat_('VALIDATION', 'Batas bawah biaya umum tidak boleh melebihi batas atas.');
  if (ubah.length) catatLog_(ctx, 'UBAH_PENGATURAN', 'Pengaturan', '', ubah.join(', '));
  return ok_(null, ubah.length ? 'Pengaturan disimpan.' : 'Tidak ada perubahan.');
} };
/** Simpan rahasia pihak ketiga (allowlist). Kosong = tidak berubah; "__HAPUS__" = hapus. Balasan hanya versi tersamar. */
R['rahasia.simpan'] = { roles: 'A', fn: function (ctx, p) {
  if (RAHASIA_DASHBOARD.indexOf(p.kunci) < 0) return fail_('Kunci tidak diizinkan.');
  var v = trim_(p.nilai);
  if (!v) return ok_({ ada: !!prop_(p.kunci), samar: samarkan_(prop_(p.kunci)) }, 'Tidak ada perubahan.');
  if (v === '__HAPUS__') delProp_(p.kunci);
  else { if (v.length > 300 || /\s/.test(v)) return fail_('Format token tidak valid.'); setProp_(p.kunci, v); }
  catatLog_(ctx, 'UBAH_RAHASIA', p.kunci, '', v === '__HAPUS__' ? 'dihapus' : 'diperbarui');
  return ok_({ ada: !!prop_(p.kunci), samar: samarkan_(prop_(p.kunci)) }, v === '__HAPUS__' ? 'Token dihapus.' : 'Token tersimpan.');
} };
R['log.list'] = { roles: 'A', fn: function (ctx, p) {
  var q = trim_(p.cari).toLowerCase();
  return DB.all('Log_Aktivitas').filter(function (r) { return !q || (r.nama + ' ' + r.aksi + ' ' + r.objek + ' ' + r.ringkasan).toLowerCase().indexOf(q) > -1; })
    .slice(-300).reverse();
} };
