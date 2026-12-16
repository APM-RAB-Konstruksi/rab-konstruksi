"""Uji browser (Playwright) terhadap server-uji.js — latensi buatan, jumlah POST per langkah, galat JS, tata letak HP 390 px."""
import json, time, urllib.request, sys
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8098/'
PIN = json.load(open(__file__.replace('uji-browser.py', '.pin-uji.json')))
hasil, galat, gagal = [], [], []

def log_reset(): urllib.request.urlopen('http://localhost:8099/log/reset').read()
def log_ambil(): return json.loads(urllib.request.urlopen('http://localhost:8099/log').read())
def cek(nama, ok, info=''):
    if not ok: gagal.append(nama + (' → ' + str(info) if info else ''))

def tunggu_hal(page, hash_, timeout=15000):
    """Pindah halaman lewat hash, ukur ms sampai .isi-hal baru tampil."""
    page.evaluate("window.__lama = document.querySelector('#isi > .isi-hal')")
    log_reset(); t0 = time.time()
    page.evaluate(f"location.hash === '{hash_}' ? Router.muatUlang() : (location.hash = '{hash_}')")
    page.wait_for_function("() => { const e = document.querySelector('#isi > .isi-hal'); return e && e !== window.__lama; }", timeout=timeout)
    ms = int((time.time() - t0) * 1000)
    page.wait_for_timeout(150)
    return ms, [x['aksi'] for x in log_ambil()]

def masuk(page, user, pin):
    page.goto(BASE); page.wait_for_selector('#form-masuk')
    page.fill('#f-username', user); page.fill('#f-pin', pin)
    log_reset(); t0 = time.time(); page.click('#form-masuk [type=submit]')
    page.wait_for_selector('#isi > .isi-hal', timeout=20000)
    return int((time.time() - t0) * 1000), [x['aksi'] for x in log_ambil()]

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    # ---------------- Desktop (Admin) ----------------
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block')
    page = ctx.new_page()
    page.on('pageerror', lambda e: galat.append('desktop: ' + str(e)))
    page.on('console', lambda m: m.type == 'error' and galat.append('console: ' + m.text))
    ms, aksi = masuk(page, 'admin', PIN['admin'])
    hasil.append(('Login → dashboard', ms, aksi)); cek('login → dashboard dalam 1 perjalanan', ms < 2000 and aksi[0] == 'auth.login', (ms, aksi))
    page.wait_for_timeout(3500)   # prefetch idle selesai
    # ---- LIVE: pengawas melapor dari perangkat lain → dashboard admin ikut berubah tanpa muat ulang ----
    cek('indikator LIVE tampil', page.locator('#pil-live').count() == 1)
    page.evaluate("window.__tanda = 1")
    def post(aksi, payload, token=''):
        rq = urllib.request.Request('http://localhost:8099/exec', data=json.dumps({'action': aksi, 'token': token, 'payload': payload}).encode(), headers={'Content-Type': 'text/plain'})
        return json.loads(urllib.request.urlopen(rq).read())
    tb = post('auth.login', {'username': 'budi', 'pin': PIN['pengawas']})['data']['token']
    pid = post('auth.boot', {}, tb)['data']['proyek'][0]['id']
    item = [i for i in post('progres.form', {'proyek_id': pid}, tb)['data']['item'] if i.get('persen', 0) < 100][0]
    r = post('progres.lapor', {'proyek_id': pid, 'kunci': item['kunci'], 'mode': 'persen', 'nilai': 1, 'catatan': 'uji live', 'tanggal': time.strftime('%Y-%m-%d'), 'offline_id': 'OFF-LIVE' + str(int(time.time())), 'foto': []}, tb)
    cek('lapor progres dari HP pengawas', r.get('ok'), r.get('error'))
    t0 = time.time()
    try:
        page.wait_for_function("() => /Budi Pengawas/.test(document.querySelector('.feed') ? document.querySelector('.feed').innerText : '')", timeout=40000)
        hasil.append(('LIVE: laporan pengawas muncul di dashboard admin', int((time.time() - t0) * 1000), ['tanpa muat ulang']))
    except Exception as e: cek('LIVE: dashboard admin ikut berubah', False, str(e)[:80])
    cek('LIVE tanpa muat ulang halaman', page.evaluate("window.__tanda === 1"))
    page.screenshot(path='/tmp/uji-live.png')
    halaman = ['#/proyek', '#/harga', '#/tender', '#/ruang3d', '#/desain', '#/laporan', '#/progres', '#/riwayat',
               '#/pengaturan?tab=pengguna', '#/pengaturan?tab=perusahaan', '#/pengaturan?tab=notif', '#/pengaturan?tab=ai', '#/pengaturan?tab=log', '#/akun']
    for h in halaman:
        ms, aksi = tunggu_hal(page, h); hasil.append(('Buka ' + h, ms, aksi))
        cek('buka ' + h + ' ≤ 1 POST', len([a for a in aksi if a != 'ai.model']) <= 1, aksi)
    # RAB editor
    ms, aksi = tunggu_hal(page, '#/rab'); hasil.append(('Buka #/rab', ms, aksi))
    # kembali ke menu yang pernah dibuka
    for h in ['#/dashboard', '#/proyek', '#/laporan']:
        ms, aksi = tunggu_hal(page, h); hasil.append(('Kembali ' + h, ms, aksi))
        cek('kembali ' + h + ' 0 POST menunggu & cepat', ms < 300, (ms, aksi))
    # 3D: kanvas WebGL tampil
    tunggu_hal(page, '#/ruang3d'); page.wait_for_selector('.viewport canvas', timeout=15000)
    cek('kanvas 3D tampil', page.locator('.viewport canvas').count() == 1)
    # buat model dari ukuran → elemen tertaut otomatis ke item RAB
    page.click('[data-aksi="param"]'); page.click('#f-param ~ * [type=submit], .modal [type=submit]')
    page.wait_for_function("() => /tertaut ke RAB/.test(document.body.innerText) && !/· 0 tertaut/.test(document.body.innerText)", timeout=20000)
    page.wait_for_timeout(800)
    page.screenshot(path='/tmp/uji-3d.png')
    # garis waktu ke minggu 0 lalu kembali (tanpa membangun ulang kanvas)
    kanvas = page.evaluate("document.querySelector('.viewport canvas') !== null")
    page.evaluate("const r=document.getElementById('geser-w'); r.value=0; r.dispatchEvent(new Event('change',{bubbles:true}))"); page.wait_for_timeout(500)
    cek('kanvas dipakai ulang saat ganti minggu', page.locator('.viewport canvas').count() == 1)
    # Studio desain: contoh denah + tab 3D + volume + AI tiruan
    tunggu_hal(page, '#/desain')
    page.fill('#f-tanya textarea', 'Rumah 1 lantai 8x9, 1 kamar'); log_reset(); t0 = time.time(); page.click('#f-tanya [type=submit]')
    page.wait_for_selector('svg.denah g[data-ruang]', timeout=15000); hasil.append(('Desain AI → denah', int((time.time() - t0) * 1000), [x['aksi'] for x in log_ambil()]))
    page.click('[data-tab="volume"]'); page.wait_for_selector('#tampil-dsn table', timeout=10000)
    page.click('[data-tab="3d"]'); page.wait_for_selector('#tampil-dsn canvas', timeout=15000)
    page.screenshot(path='/tmp/uji-desain.png')
    with page.expect_download() as dl: page.click('[data-aksi="ekspor"]'); page.click('[data-f="ifc"]')
    ifc = open(dl.value.path()).read(); cek('ekspor IFC valid', ifc.startswith('ISO-10303-21') and 'IFCWALL' in ifc)
    # Tender: paket dokumen (simpan = 1 POST)
    tunggu_hal(page, '#/tender'); page.screenshot(path='/tmp/uji-tender.png', full_page=True)
    # Simpan pengaturan: 1 panggilan
    tunggu_hal(page, '#/pengaturan?tab=perusahaan'); log_reset(); t0 = time.time()
    page.click('#f-set [type=submit]'); page.wait_for_selector('.toast.ok', timeout=10000)
    hasil.append(('Simpan pengaturan', int((time.time() - t0) * 1000), [x['aksi'] for x in log_ambil()]))
    # AI setup: dropdown model tampil, kunci tidak ada di DOM
    tunggu_hal(page, '#/pengaturan?tab=ai'); page.wait_for_selector('.ais-card', timeout=15000)
    cek('kunci AI tidak bocor ke DOM', 'AIzaUJI1234567890' not in page.content())
    cek('kartu penyedia AI = 4', page.locator('.ais-card').count() == 4)
    page.screenshot(path='/tmp/uji-ai.png', full_page=True)
    # F5 dengan sesi aktif: konten tampil tanpa menunggu server
    tunggu_hal(page, '#/dashboard'); log_reset(); t0 = time.time()
    page.reload(); page.wait_for_selector('#isi > .isi-hal'); ms = int((time.time() - t0) * 1000)
    hasil.append(('F5 dashboard', ms, [x['aksi'] for x in log_ambil()])); cek('F5 tanpa menunggu server (<1000 ms)', ms < 1000, ms)
    page.screenshot(path='/tmp/uji-dashboard.png')
    ctx.close()

    # ---------------- HP 390 px (Pengawas & Klien) ----------------
    for user, pin, hal in [('budi', PIN['pengawas'], ['#/progres', '#/foto', '#/riwayat', '#/ruang3d', '#/akun', '#/dashboard']),
                           ('klien', PIN['klien'], ['#/dashboard', '#/proyek', '#/ruang3d', '#/laporan', '#/akun'])]:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, service_workers='block')
        page = ctx.new_page(); page.on('pageerror', lambda e, u=user: galat.append(u + ': ' + str(e)))
        ms, aksi = masuk(page, user, pin); hasil.append(('HP login ' + user, ms, aksi))
        for h in hal:
            ms, aksi = tunggu_hal(page, h)
            lebar = page.evaluate('document.documentElement.scrollWidth')
            cek(f'{user} {h} tanpa geser horizontal', lebar <= 392, lebar)
        page.screenshot(path=f'/tmp/uji-hp-{user}.png', full_page=False)
        if user == 'klien':
            cek('klien tidak melihat menu tender/pengaturan', page.locator('[data-menu=tender],[data-menu=pengaturan]').count() == 0)
        ctx.close()
    b.close()

opsi = [x for x in log_ambil() if x['aksi'] == 'OPTIONS']
cek('tidak ada preflight OPTIONS', not opsi)
print('%-42s %8s  %s' % ('Langkah', 'ms', 'POST'))
for n, ms, a in hasil: print('%-42s %8d  %s' % (n, ms, ', '.join(a) or '0'))
print('\nGalat JS:', galat or 'tidak ada')
print('Gagal:', len(gagal)); [print('  ✗', g) for g in gagal]
sys.exit(1 if gagal or galat else 0)
