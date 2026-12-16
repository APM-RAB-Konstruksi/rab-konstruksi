/* tiga.js — Modul 3D (ES module, dimuat hanya di halaman 3D/Desain). three.js lokal (MIT), tanpa CDN.
 * Penampil hemat baterai (render saat perlu), model parametrik dari ukuran, model dari denah,
 * pemuat GLB/OBJ, pewarnaan status per minggu, ekspor OBJ / DXF / IFC4. */
import * as THREE from 'three';
import { OrbitControls } from './../vendor/three/controls/OrbitControls.js';
import { GLTFLoader } from './../vendor/three/loaders/GLTFLoader.js';
import { OBJLoader } from './../vendor/three/loaders/OBJLoader.js';

export const WARNA = { Belum: 0xB8C2D1, Berjalan: 0xB45309, Selesai: 0x1B7F3B, Terlambat: 0xD32F2F, Netral: 0xC9D1DD, Pilih: 0x1E6FD0 };

export class Penampil {
  constructor(wadah, o = {}) {
    this.wadah = wadah; this.saatPilih = o.saatPilih || (() => { });
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    wadah.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.kamera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
    this.kontrol = new OrbitControls(this.kamera, this.renderer.domElement);
    this.kontrol.enableDamping = true; this.kontrol.addEventListener('change', () => this.minta());
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xC9D6EE, 1.6));
    const mat = new THREE.DirectionalLight(0xffffff, 1.6); mat.position.set(30, 60, 40); this.scene.add(mat);
    this.grid = new THREE.GridHelper(200, 100, 0xC5CEDC, 0xE1E7F0); this.scene.add(this.grid);
    this.model = null; this.ray = new THREE.Raycaster(); this.titik = new THREE.Vector2(); this.pilih = null;
    let turun = null;
    this.renderer.domElement.addEventListener('pointerdown', e => { turun = [e.clientX, e.clientY]; });
    this.renderer.domElement.addEventListener('pointerup', e => { if (turun && Math.hypot(e.clientX - turun[0], e.clientY - turun[1]) < 5) this.klik(e); turun = null; });
    this.ro = new ResizeObserver(() => this.ukur()); this.ro.observe(wadah); this.ukur();
    this.putar = false; this.loop();
  }
  ukur() { const w = this.wadah.clientWidth || 600, h = this.wadah.clientHeight || 400; this.renderer.setSize(w, h, false); this.kamera.aspect = w / h; this.kamera.updateProjectionMatrix(); this.minta(); }
  minta() { this.perlu = true; }
  loop() {
    if (this.mati) return; requestAnimationFrame(() => this.loop());
    if (this.putar) { this.kontrol.autoRotate = true; this.kontrol.autoRotateSpeed = 1.2; this.perlu = true; } else this.kontrol.autoRotate = false;
    this.kontrol.update();
    if (this.perlu) { this.renderer.render(this.scene, this.kamera); this.perlu = false; }
  }
  setModel(g) {
    if (this.model) { this.scene.remove(this.model); buang(this.model); }
    this.model = g; this.scene.add(g); this.paskan();
  }
  paskan() {
    if (!this.model) return;
    const box = new THREE.Box3().setFromObject(this.model), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z) || 10;
    this.kontrol.target.copy(c); this.kamera.position.set(c.x + r * 1.15, c.y + r * 0.85, c.z + r * 1.3); this.kamera.near = r / 500; this.kamera.far = r * 50; this.kamera.updateProjectionMatrix();
    this.grid.position.y = box.min.y; this.minta();
  }
  zoom(f) { const v = new THREE.Vector3().subVectors(this.kamera.position, this.kontrol.target).multiplyScalar(f); this.kamera.position.copy(this.kontrol.target).add(v); this.minta(); }
  klik(e) {
    if (!this.model) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.titik.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.titik, this.kamera);
    const kena = this.ray.intersectObject(this.model, true).filter(h => h.object.isMesh && h.object.visible)[0];
    this.saatPilih(kena ? refDari(kena.object) : null);
  }
  /** status: { ref: 'Belum'|'Berjalan'|'Selesai'|'Terlambat' } ; bangun=true → elemen "Belum" dibuat transparan */
  warnai(status, pilih, bangun) {
    if (!this.model) return;
    this.model.traverse(o => {
      if (!o.isMesh) return; const ref = refDari(o), st = status[ref];
      if (!o.userData.matAsli) o.userData.matAsli = o.material;
      const w = ref === pilih ? WARNA.Pilih : st ? WARNA[st] : WARNA.Netral;
      const transparan = bangun && st === 'Belum' && ref !== pilih;
      o.material = new THREE.MeshStandardMaterial({ color: w, roughness: 0.8, metalness: 0.02, transparent: transparan, opacity: transparan ? 0.16 : 1, depthWrite: !transparan });
    });
    this.minta();
  }
  hapus() { this.mati = true; this.ro.disconnect(); this.kontrol.dispose(); if (this.model) buang(this.model); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
function refDari(o) { let x = o; while (x && !x.userData.ref) x = x.parent; return x ? x.userData.ref : o.name || o.uuid; }
function buang(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
function kotak(lx, ly, lz, x, y, z, ref, label) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), new THREE.MeshStandardMaterial({ color: WARNA.Netral }));
  m.position.set(x, y, z); m.userData.ref = ref; m.userData.label = label || ref; return m;
}
function grupRef(ref, label) { const g = new THREE.Group(); g.userData.ref = ref; g.userData.label = label; return g; }

/** Model parametrik dari ukuran. param: {jenis:'gedung'|'jalan'|'saluran', p, l, lantai, tinggi, segmen} */
export function buatParametrik(param) {
  const g = new THREE.Group(), el = [], tambah = (o, label) => { o.userData.label = label; g.add(o); el.push({ ref: o.userData.ref, label }); };
  const p = +param.p || 12, l = +param.l || 8, n = Math.max(1, Math.min(20, +param.lantai || 1)), h = +param.tinggi || 3.5;
  if (param.jenis === 'jalan' || param.jenis === 'saluran') {
    const seg = Math.max(1, Math.min(40, +param.segmen || 5)), pj = p / seg;
    for (let i = 0; i < seg; i++) {
      const x = -p / 2 + pj * (i + 0.5), k = 'Segmen ' + (i + 1) + ' (STA ' + Math.round(pj * i) + '–' + Math.round(pj * (i + 1)) + ' m)';
      if (param.jenis === 'jalan') {
        const a = grupRef('seg' + (i + 1) + '_tanah'); a.add(kotak(pj * 0.98, 0.5, l + 1.5, x, -0.85, 0)); tambah(a, k + ' — galian & timbunan');
        const b = grupRef('seg' + (i + 1) + '_pondasi'); b.add(kotak(pj * 0.98, 0.35, l + 0.6, x, -0.42, 0)); tambah(b, k + ' — lapis pondasi');
        const c = grupRef('seg' + (i + 1) + '_perkerasan'); c.add(kotak(pj * 0.98, 0.12, l, x, -0.19, 0)); tambah(c, k + ' — perkerasan');
      } else {
        const tg = +param.tinggi || 1.2, a = grupRef('seg' + (i + 1) + '_galian'); a.add(kotak(pj * 0.98, 0.15, l + 0.8, x, -tg - 0.15, 0)); tambah(a, k + ' — galian & lantai kerja');
        const b = grupRef('seg' + (i + 1) + '_dinding'); b.add(kotak(pj * 0.98, tg, 0.3, x, -tg / 2, l / 2 + 0.15)); b.add(kotak(pj * 0.98, tg, 0.3, x, -tg / 2, -l / 2 - 0.15)); b.add(kotak(pj * 0.98, 0.25, l + 0.6, x, -tg + 0.05, 0)); tambah(b, k + ' — pasangan saluran');
      }
    }
    return { grup: g, elemen: el };
  }
  const kx = Math.max(2, Math.round(p / 4) + 1), kz = Math.max(2, Math.round(l / 4) + 1);
  const fon = grupRef('pondasi'); [[p + 0.6, 0.6, l / 2], [p + 0.6, 0.6, -l / 2]].forEach(s => fon.add(kotak(s[0], 0.8, s[1], 0, -0.6, s[2]))); [[p / 2], [-p / 2]].forEach(s => fon.add(kotak(0.6, 0.8, l, s[0], -0.6, 0))); tambah(fon, 'Pondasi & galian');
  const slf = grupRef('sloof'); slf.add(kotak(p, 0.3, 0.2, 0, -0.05, l / 2)); slf.add(kotak(p, 0.3, 0.2, 0, -0.05, -l / 2)); slf.add(kotak(0.2, 0.3, l, p / 2, -0.05, 0)); slf.add(kotak(0.2, 0.3, l, -p / 2, -0.05, 0)); tambah(slf, 'Sloof');
  for (let i = 0; i < n; i++) {
    const y0 = i * h, L = ' Lantai ' + (i + 1);
    const lan = grupRef('lantai_L' + (i + 1)); lan.add(kotak(p, 0.06, l, 0, y0 + 0.13, 0)); tambah(lan, 'Penutup lantai' + L);
    const kol = grupRef('kolom_L' + (i + 1));
    for (let a = 0; a < kx; a++) for (let b = 0; b < kz; b++) { if (a > 0 && a < kx - 1 && b > 0 && b < kz - 1 && (a + b) % 2) continue; kol.add(kotak(0.3, h, 0.3, -p / 2 + p * a / (kx - 1), y0 + h / 2 + 0.1, -l / 2 + l * b / (kz - 1))); }
    tambah(kol, 'Kolom struktur' + L);
    const bal = grupRef('balok_L' + (i + 1)); bal.add(kotak(p, 0.4, 0.25, 0, y0 + h - 0.1, l / 2)); bal.add(kotak(p, 0.4, 0.25, 0, y0 + h - 0.1, -l / 2)); bal.add(kotak(0.25, 0.4, l, p / 2, y0 + h - 0.1, 0)); bal.add(kotak(0.25, 0.4, l, -p / 2, y0 + h - 0.1, 0)); tambah(bal, 'Balok struktur' + L);
    const pel = grupRef('pelat_L' + (i + 1)); pel.add(kotak(p + 0.3, 0.14, l + 0.3, 0, y0 + h + 0.17, 0)); tambah(pel, (i === n - 1 ? 'Dak / pelat atap' : 'Pelat lantai') + L);
    const din = grupRef('dinding_L' + (i + 1)), tw = h - 0.5;
    din.add(kotak(p * 0.92, tw, 0.15, 0, y0 + tw / 2 + 0.16, l / 2)); din.add(kotak(p * 0.92, tw, 0.15, 0, y0 + tw / 2 + 0.16, -l / 2)); din.add(kotak(0.15, tw, l * 0.9, p / 2, y0 + tw / 2 + 0.16, 0)); din.add(kotak(0.15, tw, l * 0.9, -p / 2, y0 + tw / 2 + 0.16, 0));
    tambah(din, 'Dinding, plester & cat' + L);
  }
  if (param.atap !== 'datar') {
    const at = grupRef('atap'), geo = new THREE.BufferGeometry(), yA = n * h + 0.25, t = Math.min(p, l) * 0.35, X = p / 2 + 0.5, Z = l / 2 + 0.5;
    const v = [-X, yA, -Z, X, yA, -Z, X, yA, Z, -X, yA, Z, -X + 0.01, yA + t, 0, X - 0.01, yA + t, 0];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex([0, 4, 5, 0, 5, 1, 3, 2, 5, 3, 5, 4, 0, 3, 4, 1, 5, 2]); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: WARNA.Netral, side: THREE.DoubleSide })); at.add(m); tambah(at, 'Rangka & penutup atap');
  }
  return { grup: g, elemen: el };
}

/** Dinding unik (tepi ruang digabung) dari denah. */
export function dindingDenah(ds) {
  const tepi = {}, kunci = (a, b) => a.map(v => v.toFixed(2)).join(',') + '|' + b.map(v => v.toFixed(2)).join(',');
  (ds.ruang || []).forEach(r => {
    const L = r.lantai || 1, x1 = r.x, y1 = r.y, x2 = r.x + r.p, y2 = r.y + r.l;
    [[[x1, y1], [x2, y1]], [[x2, y1], [x2, y2]], [[x1, y2], [x2, y2]], [[x1, y1], [x1, y2]]].forEach(e => {
      const a = e[0], b = e[1], k = L + '#' + (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? kunci(a, b) : kunci(b, a));
      tepi[k] = tepi[k] || { a, b, lantai: L, n: 0 }; tepi[k].n++;
    });
  });
  // pecah tepi yang tumpang tindih sebagian tidak dihitung — cukup untuk rancangan awal
  return Object.values(tepi).map(t => ({ ...t, luar: t.n === 1, panjang: Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) }));
}
export function hitungVolume(ds) {
  const h = ds.tinggi_lantai || 3.2, t = ds.tebal_dinding || 0.15, d = dindingDenah(ds), lantai1 = d.filter(x => x.lantai === 1);
  const Lw = d.reduce((s, x) => s + x.panjang, 0), Lw1 = lantai1.reduce((s, x) => s + x.panjang, 0);
  const A = (ds.ruang || []).reduce((s, r) => s + r.p * r.l, 0), A1 = (ds.ruang || []).filter(r => (r.lantai || 1) === 1).reduce((s, r) => s + r.p * r.l, 0);
  const titik = new Set(); d.forEach(x => { titik.add(x.lantai + ':' + x.a.join(',')); titik.add(x.lantai + ':' + x.b.join(',')); });
  const nl = Math.max(...(ds.ruang || [{ lantai: 1 }]).map(r => r.lantai || 1));
  const luasDinding = Lw * (h - 0.4) * 0.85, beton = Lw1 * 0.15 * 0.2 + titik.size * h * 0.15 * 0.15 + Lw * 0.15 * 0.25 + (nl > 1 ? (A - A1) * 0.12 : 0);
  const r2 = v => Math.round(v * 100) / 100;
  return { luas_lantai: r2(A), luas_dasar: r2(A1), panjang_dinding: r2(Lw), luas_dinding: r2(luasDinding), lantai: nl,
    item: [
      ['Persiapan & Tanah', /galian tanah/i, 'Galian tanah pondasi', 'm3', r2(Lw1 * 0.6 * 0.8)],
      ['Persiapan & Tanah', /urugan pasir/i, 'Urugan pasir bawah pondasi & lantai', 'm3', r2(Lw1 * 0.6 * 0.05 + A1 * 0.05)],
      ['Pondasi', /pondasi batu/i, 'Pasangan pondasi batu kali', 'm3', r2(Lw1 * 0.45 * 0.7)],
      ['Struktur Beton', /beton/i, 'Beton sloof, kolom, balok' + (nl > 1 ? ', pelat' : ''), 'm3', r2(beton)],
      ['Struktur Beton', /pembesian|besi/i, 'Pembesian (asumsi 110 kg/m3 beton)', 'kg', r2(beton * 110)],
      ['Struktur Beton', /bekisting/i, 'Bekisting kolom/balok (asumsi 8 m2/m3)', 'm2', r2(beton * 8)],
      ['Dinding', /pasangan dinding|dinding bata/i, 'Pasangan dinding bata', 'm2', r2(luasDinding)],
      ['Dinding', /plester/i, 'Plesteran dinding 2 sisi', 'm2', r2(luasDinding * 2)],
      ['Dinding', /acian/i, 'Acian dinding 2 sisi', 'm2', r2(luasDinding * 2)],
      ['Lantai', /keramik/i, 'Lantai keramik', 'm2', r2(A)],
      ['Finishing', /cat/i, 'Pengecatan dinding 2 sisi', 'm2', r2(luasDinding * 2)],
      ['Atap', /atap/i, 'Rangka & penutup atap', 'm2', r2(A1 * (ds.atap === 'datar' ? 1 : 1.2))]
    ] };
}
/** Model 3D dari denah: lantai, dinding, atap. */
export function buatDariDenah(ds) {
  const g = new THREE.Group(), h = ds.tinggi_lantai || 3.2, t = ds.tebal_dinding || 0.15, warna = { kamar: 0xDCE8FA, km: 0xD7F0F5, dapur: 0xFBF0E4, teras: 0xE7F4EC, garasi: 0xECEFF3 };
  (ds.ruang || []).forEach(r => {
    const y0 = ((r.lantai || 1) - 1) * h, m = new THREE.Mesh(new THREE.BoxGeometry(r.p, 0.12, r.l), new THREE.MeshStandardMaterial({ color: warna[r.jenis] || 0xF1F4F8 }));
    m.position.set(r.x + r.p / 2, y0 + 0.06, r.y + r.l / 2); m.userData.ref = 'lantai'; g.add(m);
  });
  dindingDenah(ds).forEach(e => {
    const y0 = (e.lantai - 1) * h, len = e.panjang, m = new THREE.Mesh(new THREE.BoxGeometry(len + t, h, t), new THREE.MeshStandardMaterial({ color: e.luar ? 0xE9EEF5 : 0xF7F9FC }));
    m.position.set((e.a[0] + e.b[0]) / 2, y0 + h / 2 + 0.12, (e.a[1] + e.b[1]) / 2); m.rotation.y = -Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]); m.userData.ref = 'dinding'; g.add(m);
  });
  const box = new THREE.Box3().setFromObject(g);
  if (ds.atap !== 'datar' && !box.isEmpty()) {
    const nl = Math.max(...ds.ruang.map(r => r.lantai || 1)), yA = nl * h + 0.12, X1 = box.min.x - 0.4, X2 = box.max.x + 0.4, Z1 = box.min.z - 0.4, Z2 = box.max.z + 0.4, tA = Math.min(X2 - X1, Z2 - Z1) * 0.3, zm = (Z1 + Z2) / 2;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([X1, yA, Z1, X2, yA, Z1, X2, yA, Z2, X1, yA, Z2, X1, yA + tA, zm, X2, yA + tA, zm], 3));
    geo.setIndex([0, 4, 5, 0, 5, 1, 3, 2, 5, 3, 5, 4, 0, 3, 4, 1, 5, 2]); geo.computeVertexNormals();
    const at = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xB9493A, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })); at.userData.ref = 'atap'; g.add(at);
  }
  return g;
}

/* ------------------------------ Pemuat berkas ------------------------------ */
export function muatBerkas(buffer, format) {
  return new Promise((ok, gagal) => {
    if (format === 'obj') { const g = new OBJLoader().parse(new TextDecoder().decode(buffer)); indeksMesh(g); return ok(g); }
    new GLTFLoader().parse(buffer, '', gl => { indeksMesh(gl.scene); ok(gl.scene); }, e => gagal(new Error('Berkas 3D tidak bisa dibaca: ' + (e && e.message || e))));
  });
}
function indeksMesh(g) { let i = 0; g.traverse(o => { if (o.isMesh) { i++; o.userData.ref = o.name || (o.parent && o.parent.name) || 'elemen_' + i; o.userData.label = o.userData.ref; } }); }
export function daftarElemen(g) { const s = new Map(); g.traverse(o => { if (o.isMesh) { const r = refDari(o); if (!s.has(r)) s.set(r, o.userData.label || r); } }); return [...s].map(([ref, label]) => ({ ref, label })); }

/* --------------------------------- Ekspor --------------------------------- */
export function eksporOBJ(grup) {
  let out = '# RAB Konstruksi — rancangan awal (OBJ)\n', off = 1; grup.updateMatrixWorld(true);
  grup.traverse(o => {
    if (!o.isMesh) return; const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, pos = geo.attributes.position, v = new THREE.Vector3();
    out += 'o ' + String(o.userData.ref || 'elemen').replace(/\s+/g, '_') + '\n';
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); out += 'v ' + v.x.toFixed(4) + ' ' + v.y.toFixed(4) + ' ' + v.z.toFixed(4) + '\n'; }
    for (let i = 0; i < pos.count; i += 3) out += 'f ' + (off + i) + ' ' + (off + i + 1) + ' ' + (off + i + 2) + '\n';
    off += pos.count;
  });
  return out;
}
export function eksporDXF(ds) {
  const L = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'], h = ds.tinggi_lantai || 3.2;
  const dx = (ds.ruang || []).reduce((m, r) => Math.max(m, r.x + r.p), 0) + 4;
  dindingDenah(ds).forEach(e => { const o = (e.lantai - 1) * dx; L.push('0', 'LINE', '8', 'DINDING_L' + e.lantai, '10', (e.a[0] + o).toFixed(3), '20', (-e.a[1]).toFixed(3), '30', '0', '11', (e.b[0] + o).toFixed(3), '21', (-e.b[1]).toFixed(3), '31', '0'); });
  (ds.ruang || []).forEach(r => { const o = ((r.lantai || 1) - 1) * dx, nama = ascii(r.nama) + ' ' + (r.p * r.l).toFixed(1) + 'm2';
    L.push('0', 'TEXT', '8', 'TEKS_RUANG', '10', (r.x + o + 0.3).toFixed(3), '20', (-(r.y + r.l / 2)).toFixed(3), '30', '0', '40', '0.25', '1', nama); });
  L.push('0', 'TEXT', '8', 'CATATAN', '10', '0', '20', '2', '30', '0', '40', '0.35', '1', 'RANCANGAN AWAL - PERLU DIPERIKSA AHLI (tinggi lantai ' + h + ' m)');
  L.push('0', 'ENDSEC', '0', 'EOF'); return L.join('\r\n');
}
function ascii(s) { return String(s || '').normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/'/g, ''); }
function gid() { const c = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$', r = crypto.getRandomValues(new Uint8Array(22)); let s = c[r[0] % 4]; for (let i = 1; i < 22; i++) s += c[r[i] % 64]; return s; }
const F = n => { const s = (+n).toFixed(4); return s.indexOf('.') < 0 ? s + '.' : s; };
/** IFC4 (ReferenceView) — dinding (IfcWall) & pelat lantai (IfcSlab) sebagai ekstrusi persegi. Bisa dibuka Revit/SketchUp Pro/BIM viewer. */
export function eksporIFC(ds, judul) {
  const e = []; let n = 0; const add = s => { n++; e.push('#' + n + '=' + s + ';'); return '#' + n; };
  const t = ds.tebal_dinding || 0.15, h = ds.tinggi_lantai || 3.2;
  const P0 = add('IFCCARTESIANPOINT((0.,0.,0.))'), Z = add('IFCDIRECTION((0.,0.,1.))'), AX0 = add('IFCAXIS2PLACEMENT3D(' + P0 + ',$,$)');
  const ctx = add("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05," + AX0 + ',$)');
  const u1 = add('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)'), u2 = add('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'), u3 = add('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'), un = add('IFCUNITASSIGNMENT((' + [u1, u2, u3].join(',') + '))');
  const proj = add("IFCPROJECT('" + gid() + "',$,'" + ascii(judul || ds.judul || 'Rancangan') + "',$,$,$,$,(" + ctx + '),' + un + ')');
  const lpSite = add('IFCLOCALPLACEMENT($,' + AX0 + ')'), site = add("IFCSITE('" + gid() + "',$,'Lokasi',$,$," + lpSite + ',$,$,.ELEMENT.,$,$,$,$,$)');
  const lpBld = add('IFCLOCALPLACEMENT(' + lpSite + ',' + AX0 + ')'), bld = add("IFCBUILDING('" + gid() + "',$,'Bangunan',$,$," + lpBld + ',$,$,.ELEMENT.,$,$,$)');
  const nl = Math.max(1, ...(ds.ruang || []).map(r => r.lantai || 1)), lantai = [], isi = {};
  for (let i = 1; i <= nl; i++) { const lp = add('IFCLOCALPLACEMENT(' + lpBld + ',' + add('IFCAXIS2PLACEMENT3D(' + add('IFCCARTESIANPOINT((0.,0.,' + F((i - 1) * h) + '))') + ',$,$)') + ')'); lantai[i] = { lp, id: add("IFCBUILDINGSTOREY('" + gid() + "',$,'Lantai " + i + "',$,$," + lp + ',$,$,.ELEMENT.,' + F((i - 1) * h) + ')') }; isi[i] = []; }
  const ekstrusi = (panjang, lebar, tinggi, ofsX, ofsY) => {
    const prof = add('IFCRECTANGLEPROFILEDEF(.AREA.,$,' + add('IFCAXIS2PLACEMENT2D(' + add('IFCCARTESIANPOINT((' + F(ofsX) + ',' + F(ofsY) + '))') + ',$)') + ',' + F(panjang) + ',' + F(lebar) + ')');
    const sol = add('IFCEXTRUDEDAREASOLID(' + prof + ',' + AX0 + ',' + Z + ',' + F(tinggi) + ')');
    return add('IFCPRODUCTDEFINITIONSHAPE($,$,(' + add("IFCSHAPEREPRESENTATION(" + ctx + ",'Body','SweptSolid',(" + sol + '))') + '))');
  };
  dindingDenah(ds).forEach((w, i) => {
    const dx = w.b[0] - w.a[0], dy = -(w.b[1] - w.a[1]), len = w.panjang || 0.01;
    const lp = add('IFCLOCALPLACEMENT(' + lantai[w.lantai].lp + ',' + add('IFCAXIS2PLACEMENT3D(' + add('IFCCARTESIANPOINT((' + F(w.a[0]) + ',' + F(-w.a[1]) + ',0.))') + ',' + Z + ',' + add('IFCDIRECTION((' + F(dx / len) + ',' + F(dy / len) + ',0.))') + ')') + ')');
    isi[w.lantai].push(add("IFCWALL('" + gid() + "',$,'Dinding " + (i + 1) + (w.luar ? ' (luar)' : '') + "',$,$," + lp + ',' + ekstrusi(len + t, t, h, len / 2, 0) + ',$,.STANDARD.)'));
  });
  (ds.ruang || []).forEach(r => {
    const L = r.lantai || 1, lp = add('IFCLOCALPLACEMENT(' + lantai[L].lp + ',' + add('IFCAXIS2PLACEMENT3D(' + add('IFCCARTESIANPOINT((' + F(r.x) + ',' + F(-r.y) + ',-0.12))') + ',$,$)') + ')');
    isi[L].push(add("IFCSLAB('" + gid() + "',$,'Lantai " + ascii(r.nama) + "',$,$," + lp + ',' + ekstrusi(r.p, r.l, 0.12, r.p / 2, -r.l / 2) + ',$,.FLOOR.)'));
  });
  add("IFCRELAGGREGATES('" + gid() + "',$,$,$," + proj + ',(' + site + '))'); add("IFCRELAGGREGATES('" + gid() + "',$,$,$," + site + ',(' + bld + '))');
  add("IFCRELAGGREGATES('" + gid() + "',$,$,$," + bld + ',(' + lantai.filter(Boolean).map(x => x.id).join(',') + '))');
  for (let i = 1; i <= nl; i++) if (isi[i].length) add("IFCRELCONTAINEDINSPATIALSTRUCTURE('" + gid() + "',$,$,$,(" + isi[i].join(',') + '),' + lantai[i].id + ')');
  const waktu = new Date().toISOString().slice(0, 19);
  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');\nFILE_NAME('rancangan.ifc','" + waktu + "',(''),(''),'RAB Konstruksi','RAB Konstruksi','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n" + e.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
}
export { THREE };
