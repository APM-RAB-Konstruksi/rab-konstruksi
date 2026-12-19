/* ekspor.js — Ekspor tanpa pustaka luar: Excel .xlsx (zip tanpa kompresi), PDF lewat dialog cetak peramban, QR (qrcode.js lokal). */
'use strict';
var Ekspor = (function () {
  var CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  var enc = new TextEncoder();
  /** ZIP tanpa kompresi (STORE) — cukup untuk XLSX/berkas teks. */
  function zip(berkas) {
    var bagian = [], pusat = [], ofs = 0;
    berkas.forEach(function (f) {
      var nama = enc.encode(f.nama), data = typeof f.isi === 'string' ? enc.encode(f.isi) : f.isi, crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nama.length, true);
      bagian.push(new Uint8Array(h.buffer), nama, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nama.length, true); c.setUint32(42, ofs, true);
      pusat.push(new Uint8Array(c.buffer), nama);
      ofs += 30 + nama.length + data.length;
    });
    var ukPusat = pusat.reduce(function (s, x) { return s + x.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, berkas.length, true); e.setUint16(10, berkas.length, true); e.setUint32(12, ukPusat, true); e.setUint32(16, ofs, true);
    return new Blob(bagian.concat(pusat, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }
  function x(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function kol(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  /**
   * xlsx([{ nama, baris:[[nilai|{v,b,f}]], lebar:[n] }]) → Blob .xlsx
   * Sel: angka → number; {v, b:true} → tebal; {v, f:'rp'} → format #.##0
   */
  function xlsx(lembar) {
    var sheets = lembar.map(function (sh, si) {
      var rows = sh.baris.map(function (r, ri) {
        return '<row r="' + (ri + 1) + '">' + r.map(function (c, ci) {
          var o = c !== null && typeof c === 'object' ? c : { v: c }, ref = kol(ci) + (ri + 1), s = (o.b ? 1 : 0) + (o.f === 'rp' || (typeof o.v === 'number' && o.f !== 'des') ? 2 : 0) + (o.f === 'des' ? 4 : 0);
          if (o.v === null || o.v === undefined || o.v === '') return '';
          if (typeof o.v === 'number' && isFinite(o.v)) return '<c r="' + ref + '" s="' + s + '"><v>' + o.v + '</v></c>';
          return '<c r="' + ref + '" t="inlineStr" s="' + (o.b ? 1 : 0) + '"><is><t xml:space="preserve">' + x(o.v) + '</t></is></c>';
        }).join('') + '</row>';
      }).join('');
      var cols = (sh.lebar || []).map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('');
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + rows + '</sheetData></worksheet>';
    });
    var nama = lembar.map(function (s, i) { return x(String(s.nama || 'Lembar' + (i + 1)).replace(/[\[\]\*\/\\\?:]/g, ' ').slice(0, 31)); });
    var f = [
      { nama: '[Content_Types].xml', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
      { nama: '_rels/.rels', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { nama: 'xl/workbook.xml', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + nama.map(function (n, i) { return '<sheet name="' + n + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' },
      { nama: 'xl/_rels/workbook.xml.rels', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nama: 'xl/styles.xml', isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="3" applyNumberFormat="1"/><xf numFmtId="3" fontId="1" applyNumberFormat="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>' }
    ].concat(sheets.map(function (s, i) { return { nama: 'xl/worksheets/sheet' + (i + 1) + '.xml', isi: s }; }));
    var b = zip(f); return new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function unduh(blob, nama) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function unduhTeks(teks, nama, mime) { unduh(new Blob([teks], { type: mime || 'text/plain' }), nama); }
  /** Cetak/Simpan PDF lewat dialog cetak peramban (A4). */
  function cetak(judul, isi, o) {
    o = o || {};
    var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
    var d = f.contentDocument;
    d.open(); d.write('<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>' + esc(judul) + '</title><style>' +
      '@page{size:A4 ' + (o.lanskap ? 'landscape' : 'portrait') + ';margin:14mm 12mm}body{font:11pt/1.45 Arial,Helvetica,sans-serif;color:#0F1E3D;margin:0}' +
      'h1{font-size:15pt;margin:0 0 2pt}h2{font-size:12.5pt;margin:14pt 0 6pt;color:#0D4EA6;page-break-after:avoid}.kop{display:flex;gap:12pt;align-items:center;border-bottom:2.5pt solid #0D4EA6;padding-bottom:6pt;margin-bottom:10pt}' +
      '.kop .u{flex:1}.kop small{color:#5B6B82}table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:4pt 0 8pt}th{background:#0D4EA6;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;padding:4pt 5pt;text-align:left;border:0.5pt solid #0D4EA6}' +
      'td{border:0.5pt solid #C5CEDC;padding:3.5pt 5pt;vertical-align:top}td.n,th.n{text-align:right;white-space:nowrap}tr.g td{background:#EAF1FB;font-weight:bold;-webkit-print-color-adjust:exact;print-color-adjust:exact}tfoot td,tr.t td{font-weight:bold;background:#F3F6FB}' +
      '.ttd{margin-top:18pt;display:flex;justify-content:space-between;align-items:flex-end}.ttd .kanan{text-align:center;min-width:180pt}.qr{text-align:center;font-size:8pt;color:#5B6B82}.pecah{page-break-before:always}.kecil{font-size:8.5pt;color:#5B6B82}' +
      '</style></head><body>' + isi + '</body></html>');
    d.close();
    setTimeout(function () { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(function () { f.remove(); }, 60000); }, 400);
  }
  var qrSiap = null;
  function muatQr() { if (window.qrcode) return Promise.resolve(); if (qrSiap) return qrSiap; qrSiap = new Promise(function (ok, gagal) { var s = document.createElement('script'); s.src = './vendor/qrcode.js'; s.onload = ok; s.onerror = gagal; document.head.appendChild(s); }); return qrSiap; }
  function qrSvg(teks, ukuran) { return muatQr().then(function () { var q = qrcode(0, 'M'); q.addData(teks); q.make(); var n = q.getModuleCount(), c = (ukuran || 110) / n; return q.createSvgTag(c, 0); }); }
  function kop(u, judul, sub) {
    return '<div class="kop"><div class="u"><b style="font-size:13pt">' + esc(u.nama || NAMA_APP) + '</b><br><small>' + esc(u.alamat || '') + '</small></div><div style="text-align:right"><h1>' + esc(judul) + '</h1><small>' + esc(sub || '') + '</small></div></div>';
  }
  return { xlsx: xlsx, zip: zip, unduh: unduh, unduhTeks: unduhTeks, cetak: cetak, qrSvg: qrSvg, kop: kop };
})();
