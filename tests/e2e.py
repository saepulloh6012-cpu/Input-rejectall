"""E2E terhadap hasil build. Jalankan: npm run build && npm run test:e2e"""
import base64, pathlib, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = 'http://localhost:4173/'
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')

def isi(pg):
    pg.click('#v-asal button:has-text("Produksi")')
    for k in ('item', 'kategori', 'warna'):
        if k == 'item' and pg.locator('#v-jenis .fld span').first.inner_text() == 'Pilih':
            pg.click('#v-jenis .fld'); pg.locator('#opts label', has_text='Pipa Standart').click()
        pg.click(f'#v-{k} .fld'); pg.locator('#opts input').first.click()
    pg.click('#v-defect button >> nth=0')

srv = subprocess.Popen(['node', 'node_modules/vite/bin/vite.js', 'preview', '--port', '4173', '--strictPort'], cwd=ROOT, stdout=subprocess.DEVNULL)
try:
    for _ in range(50):
        try: urllib.request.urlopen(URL); break
        except OSError: time.sleep(0.2)
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 800})
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        # data versi HTML lama harus ikut pindah
        pg.add_init_script("""if(!localStorage.getItem('seeded')){localStorage.setItem('seeded','1');
          localStorage.setItem('rj_data',JSON.stringify([{id:1,item:'Item lama',plant:'Plant Cibitung',oleh:'Nama PIC Cbt',qty:'1',defect:'Basah',asal:'Produksi',status:'Menunggu SPV'}]))}""")
        pg.goto(URL)

        isi(pg); pg.fill('#qty', '1.5'); pg.click('.save')
        expect(pg.locator('#msg')).to_contain_text('Qty reject')
        pg.fill('#qty', '2'); pg.set_input_files('#foto', files=[{'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}])
        expect(pg.locator('#prev')).to_be_visible(); pg.wait_for_timeout(300); pg.click('.save')
        expect(pg.locator('#toast')).to_have_text('Temuan tersimpan.')

        pg.click('#t1'); expect(pg.locator('#list .card')).to_have_count(2)
        expect(pg.locator('#list .thumb')).to_have_count(1)
        pg.fill('#q', 'lama'); expect(pg.locator('#list .card')).to_have_count(1); pg.fill('#q', '')

        pg.select_option('#akun', 'SPV Cibitung')
        pg.locator('.act .del').first.click(); expect(pg.locator('.why-req')).to_be_focused()
        pg.locator('.act .ok').first.click(); expect(pg.locator('.card[data-s="Menunggu Admin"]')).to_have_count(1)

        pg.select_option('#akun', 'Admin')
        pg.locator('.act .ok').first.click(); expect(pg.locator('.card[data-s="Tervalidasi"]')).to_have_count(1)
        pg.click('#ekspor summary'); expect(pg.locator('#csv')).to_have_value(re.compile('Item lama'))

        pg.click('#t2'); pg.click('.tabs button:has-text("PIC")')
        pg.click('#mf .add'); pg.click('#save'); expect(pg.locator('.stat b').nth(1)).to_have_text('1')
        pg.click('#mf .add'); pg.locator('.tr input').last.fill('PIC Baru'); pg.click('#save')
        expect(pg.locator('#sm')).to_have_text('Perubahan tersimpan.')

        pg.click('#t3'); expect(pg.locator('.demo')).to_have_count(0)  # ada data asli
        expect(pg.locator('.kpi b').first).to_have_text('2')
        pg.click('button:has-text("Tampilkan data contoh")'); expect(pg.locator('.demo')).to_be_visible()

        pg.evaluate('navigator.serviceWorker.ready.then(() => 1)'); pg.reload()
        ctx.set_offline(True); pg.reload()
        expect(pg.locator('#judul')).to_have_text('Data temuan')
        expect(pg.locator('#list .card')).to_have_count(2)
        pg.click('#t2'); pg.click('.tabs button:has-text("PIC")'); expect(pg.locator('.tr input')).to_have_count(2)

        # perangkat baru: dashboard langsung berisi data contoh
        fresh = b.new_context(viewport={'width': 390, 'height': 900}).new_page()
        fresh.goto(URL); fresh.select_option('#akun', 'Manager')
        expect(fresh.locator('.demo')).to_be_visible(); expect(fresh.locator('.bar2')).to_have_count(5)
        fresh.screenshot(path='/tmp/dashboard.png', full_page=False)
        fresh.click('#t1'); expect(fresh.locator('#list .card')).to_have_count(0)
        assert not errs, errs
        b.close()
    print('E2E LULUS')
finally:
    srv.terminate()
