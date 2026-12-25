"""Halaman Siapkan migrasi. Jalankan: cd web && npm run build && npx vite preview --port 4173, lalu python3 tests/siapkan.py"""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 800})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/siapkan.html')
    pg.wait_for_function("document.getElementById('gs').value.includes('function doPost')")
    assert 'GANTI-DENGAN-KUNCI-ACAK' not in pg.input_value('#gs')
    expect(pg.locator('#salinenv')).to_be_disabled()
    pg.fill('#url', 'postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres')
    pg.fill('#dbpass', 'p@ss/w:rd$&')
    pg.fill('#exec', 'https://script.google.com/macros/s/AKfy/exec')
    env = dict(l.split('=', 1) for l in pg.input_value('#env').splitlines())
    assert env['DATABASE_URL'].split(':', 2)[2].startswith('p%40ss%2Fw%3Ard%24%26@'), env
    assert len(env['ADMIN_PASSWORD']) >= 8 and env['DRIVE_SECRET'] in pg.input_value('#gs')
    pg.fill('#app', 'proyek.vercel.app/')
    expect(pg.locator('#cek')).to_have_attribute('href', 'https://proyek.vercel.app/api/health?cek=drive')
    pg.reload()  # kunci dan isian tetap sama setelah tab dimuat ulang
    pg.wait_for_function("document.getElementById('gs').value.includes('function doPost')")
    assert env['DRIVE_SECRET'] in pg.input_value('#gs') and pg.input_value('#env').startswith('DATABASE_URL=')
    pg.fill('#url', 'postgresql://postgres:x@db.abc.supabase.co:5432/postgres')
    expect(pg.locator('#urlmsg')).to_contain_text('6543')
    expect(pg.locator('#salinenv')).to_be_disabled()
    assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errs, errs
    pg.fill('#url', '')
    pg.screenshot(path='/tmp/siapkan.png')
    b.close()
    print('LULUS')
