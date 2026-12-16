/**
 * Simulator Google Apps Script untuk Node (skill gas-scale-turbo2 §6.1).
 * Menjalankan *.gs apa adanya di vm dengan tiruan layanan GAS yang MENGHITUNG getValues/setValues.
 * Setiap eksekusi mereset variabel global seperti GAS.
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

function buatSim(opsi = {}) {
  const hitung = { baca: 0, tulis: 0, eksekusi: 0 };
  const log = [];
  const surel = [];
  const fetchLog = [];
  let fetchHandler = opsi.fetch || (() => ({ code: 404, body: '{}' }));

  /* ---------------- Utilities ---------------- */
  const keSigned = (buf) => Array.from(buf).map(b => (b > 127 ? b - 256 : b));
  const keBuf = (x) => Buffer.isBuffer(x) ? x : Array.isArray(x) ? Buffer.from(x.map(b => b & 0xff)) : Buffer.from(String(x), 'utf8');
  const TZ = 'Asia/Makassar';
  function bagian(d) {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const o = {}; f.formatToParts(d).forEach(p => o[p.type] = p.value); if (o.hour === '24') o.hour = '00'; return o;
  }
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const Utilities = {
    DigestAlgorithm: { MD5: 'md5', SHA_256: 'sha256' },
    getUuid: () => crypto.randomUUID(),
    computeDigest: (alg, s) => keSigned(crypto.createHash(alg).update(keBuf(s)).digest()),
    computeHmacSha256Signature: (v, k) => keSigned(crypto.createHmac('sha256', keBuf(k)).update(keBuf(v)).digest()),
    base64Encode: (x) => keBuf(x).toString('base64'),
    base64EncodeWebSafe: (x) => keBuf(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64Decode: (s) => keSigned(Buffer.from(String(s), 'base64')),
    base64DecodeWebSafe: (s) => keSigned(Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
    newBlob: (data, mime, name) => blob(keBuf(data), mime, name),
    formatDate: (d, tz, pola) => {
      const o = bagian(d);
      return pola.replace(/'T'/g, '§').replace('yyyy', o.year).replace('MMM', BLN[+o.month - 1]).replace('MM', o.month).replace('dd', o.day)
        .replace('HH', o.hour).replace('mm', o.minute).replace('ss', o.second).replace('yy', o.year.slice(2)).replace('§', 'T');
    },
    sleep: () => { }
  };
  function blob(buf, mime, name) {
    return { getBytes: () => keSigned(buf), getDataAsString: () => buf.toString('utf8'), getContentType: () => mime, getName: () => name, _buf: buf, setName(n) { name = n; return this; } };
  }

  /* ---------------- Spreadsheet ---------------- */
  const spreadsheets = {};
  function buatSheet(nama) {
    const sh = { nama, data: [], maks: 1000 };
    const api = {
      getName: () => sh.nama,
      getLastRow: () => { for (let i = sh.data.length - 1; i >= 0; i--) if ((sh.data[i] || []).some(v => v !== '' && v !== null && v !== undefined)) return i + 1; return 0; },
      getLastColumn: () => sh.data.reduce((m, r) => { let c = 0; (r || []).forEach((v, i) => { if (v !== '' && v !== undefined) c = i + 1; }); return Math.max(m, c); }, 0),
      getMaxRows: () => Math.max(sh.maks, sh.data.length),
      insertRowsAfter: (a, n) => { sh.maks += n; },
      setFrozenRows: () => { },
      getRange: (r, c, nr = 1, nc = 1) => range(sh, r, c, nr, nc),
      getDataRange: () => range(sh, 1, 1, Math.max(1, api.getLastRow()), Math.max(1, api.getLastColumn()))
    };
    sh.api = api; return sh;
  }
  function range(sh, r, c, nr, nc) {
    return {
      getValues: () => { hitung.baca++; const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = (sh.data[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined || v === null ? '' : v); } out.push(row); } return out; },
      setValues: (v) => {
        hitung.tulis++;
        if (v.length !== nr || v[0].length !== nc) throw new Error('Ukuran setValues tidak cocok ' + v.length + 'x' + v[0].length + ' vs ' + nr + 'x' + nc);
        v.forEach((row, i) => { sh.data[r - 1 + i] = sh.data[r - 1 + i] || []; row.forEach((x, j) => { sh.data[r - 1 + i][c - 1 + j] = x; }); });
        return this;
      },
      clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (sh.data[r - 1 + i]) sh.data[r - 1 + i][c - 1 + j] = ''; },
      setNumberFormat() { return this; }, setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; }
    };
  }
  function buatSS(nama) {
    const id = 'SS' + crypto.randomBytes(12).toString('hex');
    const ss = { id, nama, sheets: [buatSheet('Sheet1')] };
    const api = {
      getId: () => id, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + id,
      getSheetByName: (n) => { const s = ss.sheets.find(x => x.nama === n); return s ? s.api : null; },
      insertSheet: (n) => { const s = buatSheet(n); ss.sheets.push(s); return s.api; },
      getSheets: () => ss.sheets.map(s => s.api), getActiveSheet: () => ss.sheets[0].api,
      deleteSheet: (a) => { ss.sheets = ss.sheets.filter(s => s.api !== a); }
    };
    ss.api = api; spreadsheets[id] = ss; return ss;
  }
  const SpreadsheetApp = {
    create: (n) => buatSS(n).api,
    openById: (id) => { if (!spreadsheets[id]) throw new Error('Tidak ditemukan'); return spreadsheets[id].api; },
    _semua: spreadsheets
  };

  /* ---------------- Drive ---------------- */
  const files = {}, folders = {};
  function buatFolder(nama) {
    const id = 'FD' + crypto.randomBytes(8).toString('hex');
    const f = { id, nama, anak: [] };
    f.api = { getId: () => id, getName: () => nama, createFolder: (n) => buatFolder(n), createFile: (b) => buatFile(b, f), getFilesByName: () => ({ hasNext: () => false }) };
    folders[id] = f; return f.api;
  }
  function buatFile(b, folder) {
    const id = 'FL' + crypto.randomBytes(8).toString('hex');
    const f = { id, b }; files[id] = f;
    if (folder) folder.anak.push(id);
    return { getId: () => id, getName: () => b.getName(), getBlob: () => b, moveTo() { }, setSharing() { } };
  }
  const DriveApp = {
    createFolder: (n) => buatFolder(n),
    getFolderById: (id) => { if (!folders[id]) throw new Error('folder?'); return folders[id].api; },
    getFileById: (id) => { if (files[id]) return { getId: () => id, getName: () => files[id].b.getName(), getBlob: () => files[id].b, moveTo() { }, setSharing() { } }; if (spreadsheets[id]) return { moveTo() { } }; throw new Error('file?'); },
    Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 }, _files: files
  };

  /* ---------------- Cache / Properties / Lock ---------------- */
  const cache = new Map();
  const CacheService = { getScriptCache: () => ({
    get: (k) => cache.has(k) ? cache.get(k) : null,
    getAll: (ks) => { const o = {}; ks.forEach(k => { if (cache.has(k)) o[k] = cache.get(k); }); return o; },
    put: (k, v) => { if (String(v).length > 100000) throw new Error('Nilai cache > 100KB'); cache.set(k, String(v)); },
    putAll: (m) => Object.keys(m).forEach(k => { if (String(m[k]).length > 100000) throw new Error('Nilai cache > 100KB'); cache.set(k, String(m[k])); }),
    remove: (k) => cache.delete(k), removeAll: (ks) => ks.forEach(k => cache.delete(k))
  }), _cache: cache };
  const props = {};
  const PropertiesService = { getScriptProperties: () => ({
    getProperties: () => Object.assign({}, props), getProperty: (k) => (k in props ? props[k] : null),
    setProperty: (k, v) => { props[k] = String(v); }, setProperties: (o) => Object.keys(o).forEach(k => props[k] = String(o[k])),
    deleteProperty: (k) => { delete props[k]; }
  }), _props: props };
  let kunciAktif = false, paksaSibuk = false;
  const LockService = { getScriptLock: () => ({
    tryLock: () => { if (kunciAktif || paksaSibuk) return false; kunciAktif = true; return true; },
    waitLock: () => { if (kunciAktif) throw new Error('Lock timeout'); kunciAktif = true; },
    releaseLock: () => { kunciAktif = false; }
  }) };

  const ctx = {
    console: { log: () => { }, warn: (m) => log.push('WARN ' + m), error: (m) => log.push('ERR ' + m) },
    Logger: { log: (m) => log.push(String(m)) },
    Utilities, SpreadsheetApp, DriveApp, CacheService, PropertiesService, LockService,
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, getContent: () => s }) },
    Session: { getScriptTimeZone: () => TZ, getActiveUser: () => ({ getEmail: () => 'pemilik@contoh.id' }) },
    MailApp: { sendEmail: (o) => surel.push(o) },
    UrlFetchApp: {
      fetch: (url, o = {}) => { fetchLog.push({ url, o }); const r = fetchHandler(url, o); return { getResponseCode: () => r.code, getContentText: () => typeof r.body === 'string' ? r.body : JSON.stringify(r.body) }; },
      fetchAll: (reqs) => reqs.map(q => ctx.UrlFetchApp.fetch(q.url, q))
    },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() { } }), everyDays: () => ({ atHour: () => ({ create() { } }) }) }) }) },
    Date, JSON, Math, Object, Array, String, Number, Boolean, RegExp, Error, isFinite, parseInt, parseFloat, Intl, Promise, Buffer
  };
  vm.createContext(ctx);
  const dir = path.join(__dirname, '..', 'backend');
  // urutan dibalik untuk memastikan tidak ada ketergantungan urutan muat berkas
  const berkas = fs.readdirSync(dir).filter(f => f.endsWith('.gs')).sort().reverse();
  berkas.forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));

  const RESET = '_DB={};_PEND={};_NQ=0;_SEQ={};_PROP=null;_PROP_UBAH={};_VERS=null;_SS=null;_SET=null;_PETA={};_ANALISIS={};_DALAM_KUNCI=0;';
  function eks(fn) { hitung.eksekusi++; vm.runInContext(RESET, ctx); return fn(); }
  function post(action, payload, token) {
    return eks(() => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, payload: payload || {}, token }) } }).getContent()));
  }
  function postMentah(body) { return eks(() => JSON.parse(ctx.doPost({ postData: { contents: body } }).getContent())); }
  function jalankan(nama, ...args) { return eks(() => ctx[nama](...args)); }
  function ukur(fn) { const r0 = hitung.baca, w0 = hitung.tulis, e0 = hitung.eksekusi; const res = fn(); return { res, baca: hitung.baca - r0, tulis: hitung.tulis - w0, eksekusi: hitung.eksekusi - e0 }; }
  return { ctx, post, postMentah, jalankan, ukur, hitung, log, surel, fetchLog, props, cache, files, spreadsheets,
    setFetch: (h) => { fetchHandler = h; }, setSibuk: (b) => { paksaSibuk = b; }, eks };
}
module.exports = { buatSim };
