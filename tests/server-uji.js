/* Server uji browser: frontend statis (port 8098) + backend GAS di simulator (port 8099/exec) dengan latensi buatan.
 * Mencatat setiap aksi & jumlah baca Sheets, serta permintaan OPTIONS (preflight CORS tidak boleh muncul). */
const http = require('http'), fs = require('fs'), path = require('path');
const { buatSim } = require('./gas-sim');
const LATENSI = +process.env.LATENSI || 1000;
const S = buatSim();
// AI tiruan (format Gemini generateContent) agar fitur AI bisa diuji tanpa kunci asli
S.setFetch((url, o) => {
  if (/generateContent/.test(url)) {
    const body = JSON.parse(o.payload), teks = body.contents[0].parts[0].text;
    let jawab = { ok: true, pesan: 'siap' };
    if (/arsitek/i.test(teks)) jawab = { judul: 'Rumah 2 kamar', lantai: 1, tinggi_lantai: 3.2, tebal_dinding: 0.15, atap: 'pelana', ruang: [
      { nama: 'Teras', lantai: 1, x: 0, y: 0, p: 8, l: 1.5, jenis: 'teras' }, { nama: 'Ruang tamu', lantai: 1, x: 0, y: 1.5, p: 4, l: 4, jenis: 'ruang' },
      { nama: 'Kamar 1', lantai: 1, x: 4, y: 1.5, p: 4, l: 4, jenis: 'kamar' }, { nama: 'Dapur', lantai: 1, x: 0, y: 5.5, p: 5, l: 3, jenis: 'dapur' }, { nama: 'KM', lantai: 1, x: 5, y: 5.5, p: 3, l: 3, jenis: 'km' }], pintu: [{ ruang: 'Ruang tamu', sisi: 'atas' }], catatan: 'Contoh dari AI tiruan.' };
    else if (/laporan mingguan/i.test(teks)) jawab = { ringkasan: 'Progres sesuai rencana.', kendala: ['Cuaca'], rekomendasi: ['Tambah tenaga'], status: 'aman' };
    return { code: 200, body: { candidates: [{ content: { parts: [{ text: JSON.stringify(jawab) }] } }] } };
  }
  return { code: 404, body: '{}' };
});
S.jalankan('setupAppEnvironment');
const pin = (S.log.find(l => /PIN\s+:/.test(l)) || '').split(':').pop().trim();
const T = S.post('auth.login', { username: 'admin', pin }).data.token;
const boot = S.post('auth.boot', {}, T).data, pid = boot.proyek[0].id;
S.post('ai.kunci', { id: 'AI-001', nilai: 'AIzaUJI1234567890' }, T);
const pw = S.post('user.simpan', { nama: 'Budi Pengawas', username: 'budi', peran: 'PENGAWAS', pin: '222222', proyek_ids: [pid] }, T);
S.post('user.simpan', { nama: 'Klien Contoh', username: 'klien', peran: 'KLIEN', pin: '333333', proyek_ids: [pid] }, T);
S.post('m3d.simpan', { proyek_id: pid, mode: 'param', param: { jenis: 'gedung', p: 12, l: 8, lantai: 2, tinggi: 3.5, atap: 'pelana' }, nama: 'Model uji', tautan: [] }, T);
fs.writeFileSync(path.join(__dirname, '.pin-uji.json'), JSON.stringify({ admin: pin, pengawas: '222222', klien: '333333', okPengawas: pw.ok }));

const log = [];
http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') { log.push({ aksi: 'OPTIONS' }); res.writeHead(405, cors); return res.end(); }
  if (req.url === '/log') { res.writeHead(200, cors); return res.end(JSON.stringify(log)); }
  if (req.url === '/log/reset') { log.length = 0; res.writeHead(200, cors); return res.end('[]'); }
  if (req.method === 'GET') { res.writeHead(200, cors); return res.end('{"ok":true}'); }   // ?w= hangatkan
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    let aksi = '?'; try { aksi = JSON.parse(b).action; } catch (e) { }
    const m = S.ukur(() => S.postMentah(b));
    log.push({ aksi, baca: m.baca, tulis: m.tulis, cached: !!m.res.cached, t: Date.now(), ct: req.headers['content-type'] });
    setTimeout(() => { res.writeHead(200, cors); res.end(JSON.stringify(m.res)); }, LATENSI);
  });
}).listen(8099);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const ROOT = path.join(__dirname, '..', 'frontend');
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
  if (p === '/js/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.CONFIG={GAS_API_URL:'http://localhost:8099/exec'};"); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(8098, () => console.log('siap · latensi ' + LATENSI + ' ms · PIN admin ' + pin));
