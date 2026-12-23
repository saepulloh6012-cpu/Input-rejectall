"""Tes dashboard (mode pratinjau). Jalankan dari root repo: python3 tests/dashboard.py"""
import pathlib
from playwright.sync_api import sync_playwright

URL = (pathlib.Path(__file__).resolve().parent.parent / 'Dashboard (1).html').as_uri()

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(timezone_id='Asia/Jakarta', accept_downloads=True)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.set_fixed_time('2026-12-23T06:00:00+07:00')
    pg.goto(URL)
    ev = pg.evaluate

    def csv():
        with pg.expect_download() as d:
            ev('exportCSV()')
        return d.value.suggested_filename, pathlib.Path(d.value.path()).read_text(encoding='utf-8-sig')

    # Mengetik "t" di kotak cari tidak mengaktifkan Mode TV
    ev('bukaDetail()')
    pg.fill('#q', '')
    pg.press('#q', 't')
    pg.keyboard.press('Control+t')
    assert not ev('SATU_LAYAR'), 'Mode TV aktif saat mengetik'
    pg.fill('#q', '')

    # Isi spreadsheet tidak boleh jadi HTML atau rumus Excel
    ev("()=>{const r=RAW.rows[0];r.tgl='<img src=x onerror=window.pwn=1>';r.item='=1+1';r.kel=PRODUK;urutkan('tgl')}")
    pg.wait_for_timeout(300)
    assert not ev('window.pwn'), 'tanggal tidak di-escape'
    nama, isi = csv()
    assert nama == 'reject_pipa_LA_2026-12-23.csv', nama
    assert '"\'=1+1"' in isi, 'rumus tidak dinetralkan'

    # Satuan mengikuti produk
    for produk in ev('daftarProduk()'):
        ev('n=>setProduk(n)', produk)
        satuan = ev('sat()')
        assert f'"Jumlah ({satuan})"' in csv()[1] or f'Jumlah ({satuan})' in csv()[1]
        assert satuan in pg.inner_text('#tbl thead').lower()

    # Semua kontrol utama tidak memunculkan error
    for m in ('qty', 'kg', 'rp'):
        ev('m=>setMetric(m)', m)
    for plant in ['semua'] + ev('daftarPlant()'):
        ev('n=>setPlant(n)', plant)
    pg.locator('body').click(position={'x': 1, 'y': 1})
    pg.keyboard.press('t')
    assert ev('SATU_LAYAR'), 'tombol T tidak bekerja'
    pg.keyboard.press('Escape')
    assert not ev('SATU_LAYAR')

    assert not errs, errs
    b.close()
    print('LULUS')
