// Bangun sprite ikon SVG (Lucide, ISC) → frontend/js/ikon.js. Jalankan ulang bila menambah ikon.
const fs = require('fs'), path = require('path');
const DIR = '/home/claude/vendor-src/node_modules/lucide-static/icons';
const NAMA = `cloud-off contact gauge pencil-ruler wallet activity arrow-down arrow-left arrow-right arrow-up badge-check bell book-open bot box boxes building-2 calculator calendar camera chart-column chart-line check chevron-down chevron-left chevron-right circle circle-alert circle-check circle-dot circle-ellipsis circle-plus circle-x clipboard-list clipboard-pen clock cloud-upload copy cuboid database download ellipsis ellipsis-vertical external-link eye eye-off file-box file-check file-code file-json file-spreadsheet file-text filter folder-open gavel git-compare grip-vertical hammer hard-hat history house image image-plus info key-round layers layout-dashboard layout-template library link list-checks loader-circle lock lock-open log-out mail map-pin maximize menu message-circle minus mouse-pointer-click panel-left pause pencil percent phone play plus printer qr-code receipt-text refresh-cw rotate-3d rotate-ccw ruler save scan-line search send settings shield-check smartphone sparkles table trash-2 trending-up triangle-alert upload user user-plus users wand-sparkles wifi-off x zap zoom-in zoom-out`.split(/\s+/);
let sym = '';
NAMA.forEach(n => {
  const s = fs.readFileSync(path.join(DIR, n + '.svg'), 'utf8');
  const isi = s.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim();
  sym += `<symbol id="i-${n}" viewBox="0 0 24 24">${isi}</symbol>`;
});
const js = `/* ikon.js — sprite ikon Lucide (lisensi ISC) dibangun oleh tests/build-ikon.js. Tanpa CDN. */
(function () {
  var s = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${sym.replace(/'/g, "\\'")}</svg>';
  function pasang() { if (document.getElementById('sprite-ikon')) return; var d = document.createElement('div'); d.id = 'sprite-ikon'; d.innerHTML = s; document.body.insertBefore(d, document.body.firstChild); }
  if (document.body) pasang(); else document.addEventListener('DOMContentLoaded', pasang);
  /** ik('save') → <svg class="ik"><use href="#i-save"/></svg> */
  window.ik = function (n, kelas) { return '<svg class="ik ' + (kelas || '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };
})();
`;
fs.writeFileSync('frontend/js/ikon.js', js);
console.log('ikon.js', (js.length / 1024).toFixed(1) + ' KB,', NAMA.length, 'ikon');
