/**
 * Rahasia.gs — Penyimpanan rahasia & sesi (skill: gas-rahasia-script-properties)
 * Aturan emas: token, API key, secret sesi, hash PIN HANYA di Script Properties.
 *  - SESSION_SECRET dibangkitkan otomatis saat setup (R3).
 *  - PIN pengguna = hash iteratif + salt, disimpan di Properties PIN_<idPengguna> (R4).
 *  - Token sesi HMAC stateless dikirim lewat body POST, bukan URL (R8).
 *  - Akses darurat terkunci 15 menit setelah 5x gagal (R9).
 */
var SESI_JAM = 12;
var RAHASIA_DASHBOARD = ['FONNTE_TOKEN'];          // allowlist kunci yang boleh disimpan dari UI Admin (R5)

/* ------------------------------ Kriptografi ------------------------------ */
function acak_(n, huruf) {
  huruf = huruf || 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  var s = '';
  while (s.length < n) {
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid())
      .forEach(function (b) { if (s.length < n) s += huruf[(b & 0xff) % huruf.length]; });
  }
  return s;
}
function sandiAcak_(n) { var s = acak_(n || 16); return /\d/.test(s) && /[A-Za-z]/.test(s) ? s : sandiAcak_(n); }
function pinAcak_() { return acak_(6, '0123456789'); }
function hashPass_(pass, salt) {
  var h = String(pass);
  for (var i = 0; i < 300; i++) h = Utilities.base64Encode(Utilities.computeHmacSha256Signature(h + salt, salt));
  return h;
}
function samaAman_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function samarkan_(v) { v = String(v || ''); return !v ? '' : v.length <= 8 ? '••••••' : v.slice(0, 4) + '••••••' + v.slice(-3); }

/* ------------------------------ PIN pengguna ----------------------------- */
function simpanPin_(idPengguna, pin) {
  var salt = Utilities.getUuid();
  setProp_('PIN_' + idPengguna, salt + ':' + hashPass_(pin, salt));
}
function cekPin_(idPengguna, pin) {
  var v = prop_('PIN_' + idPengguna); if (!v) return false;
  var i = v.indexOf(':'); return samaAman_(hashPass_(pin, v.slice(0, i)), v.slice(i + 1));
}

/* --------------------------- Token sesi HMAC ----------------------------- */
function secret_() {
  var s = prop_('SESSION_SECRET');
  if (!s) { s = acak_(64); setProp_('SESSION_SECRET', s); }
  return s;
}
function hmac_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret_())).replace(/=+$/, ''); }
function signToken_(p) { var body = Utilities.base64EncodeWebSafe(JSON.stringify(p)).replace(/=+$/, ''); return body + '.' + hmac_(body); }
function buatSesi_(me) {
  var now = Date.now();
  return signToken_({ u: me.id, r: me.peran, n: me.nama || '', i: now, x: now + SESI_JAM * 3600e3, d: me.darurat ? 1 : 0 });
}
function verifyToken_(t) {
  try {
    var parts = String(t || '').split('.');
    if (parts.length !== 2 || !samaAman_(hmac_(parts[0]), parts[1])) return null;
    var b = parts[0]; while (b.length % 4) b += '=';
    var p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString());
    if (!p.x || p.x < Date.now()) return null;
    var rev = Number(CacheService.getScriptCache().get('rev_' + p.u) || prop_('REV_' + p.u) || 0);
    if (p.i < rev) return null;                                     // sesi sudah dicabut
    return p;
  } catch (e) { return null; }
}
/** Cabut semua sesi milik satu pengguna (keluar dari semua perangkat / akun dinonaktifkan). */
function revokeAll_(idPengguna) {
  var t = String(Date.now());
  setProp_('REV_' + idPengguna, t);
  CacheService.getScriptCache().put('rev_' + idPengguna, t, 21600);
}
/** Jalankan manual dari editor bila curiga token bocor: semua sesi aktif berakhir. */
function rotasiSecretSesi() { setProp_('SESSION_SECRET', acak_(64)); flushProp_(); Logger.log('✅ SESSION_SECRET dirotasi — semua pengguna harus masuk lagi.'); }

/* ----------------------------- Akses darurat ----------------------------- */
function setupRahasia_() {
  secret_();
  if (!prop_('EMERGENCY_PASS_HASH')) {
    var sandi = sandiAcak_(16), salt = Utilities.getUuid();
    setProps_({ EMERGENCY_USER: 'darurat', EMERGENCY_SALT: salt, EMERGENCY_PASS_HASH: hashPass_(sandi, salt) });
    Logger.log('🔐 AKSES DARURAT (catat sekarang — hanya tampil SEKALI di log ini):');
    Logger.log('   Nama pengguna : darurat');
    Logger.log('   Kata sandi    : ' + sandi);
  }
}
function resetAksesDarurat() {
  var p = sandiAcak_(16), salt = Utilities.getUuid();
  setProps_({ EMERGENCY_USER: 'darurat', EMERGENCY_SALT: salt, EMERGENCY_PASS_HASH: hashPass_(p, salt) });
  delProp_('DARURAT_KUNCI_SAMPAI'); delProp_('DARURAT_GAGAL');
  revokeAll_('darurat'); flushProp_();
  Logger.log('🔐 Akses darurat baru → nama pengguna: darurat · kata sandi: ' + p);
}
function cekDarurat_(sandi) {
  var sampai = Number(prop_('DARURAT_KUNCI_SAMPAI', '0'));
  if (sampai > Date.now()) throw galat_('LOCKED', 'Akses darurat terkunci sementara. Coba lagi ' + Math.ceil((sampai - Date.now()) / 60000) + ' menit lagi.');
  var ok = samaAman_(hashPass_(sandi, prop_('EMERGENCY_SALT')), prop_('EMERGENCY_PASS_HASH'));
  if (ok) { setProp_('DARURAT_GAGAL', '0'); return true; }
  var n = Number(prop_('DARURAT_GAGAL', '0')) + 1;
  setProp_('DARURAT_GAGAL', String(n));
  if (n >= 5) { setProp_('DARURAT_KUNCI_SAMPAI', String(Date.now() + 15 * 60000)); setProp_('DARURAT_GAGAL', '0'); }
  return false;
}

/* --------------------------- Redaksi log & audit -------------------------- */
var POLA_RAHASIA = /(token|password|passwd|sandi|secret|rahasia|credential|kredensial|api[_-]?key|apikey|hash|salt|authorization|otp|pin)/i;
function redaksi_(o, depth) {
  depth = depth || 0;
  if (o === null || typeof o !== 'object' || depth > 4) return o;
  if (Array.isArray(o)) return o.map(function (x) { return redaksi_(x, depth + 1); });
  var out = {};
  Object.keys(o).forEach(function (k) { out[k] = POLA_RAHASIA.test(k) ? '[DISAMARKAN]' : redaksi_(o[k], depth + 1); });
  return out;
}
