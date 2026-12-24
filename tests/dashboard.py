"""Tes dashboard (mode pratinjau). Jalankan dari root repo: python3 tests/dashboard.py"""
import pathlib
from playwright.sync_api import sync_playwright, expect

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
        assert satuan.lower() in pg.inner_text('#tbl thead').lower()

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

    # Batang, tonase, harga dalam satu area dan sama dengan jumlah barisnya
    def angka():
        return ev("(()=>{const r=terpilih();return [num(total(r,x=>x.qty)),num(total(r,x=>x.kg)/1000,3),rupiah(total(r,x=>x.rp))]})()")
    for plant in ['semua'] + ev('daftarPlant()'):
        ev('n=>setPlant(n)', plant)
        q, ton, rp = angka()
        expect(pg.locator('#tigaQty')).to_have_text(q)
        expect(pg.locator('#tigaTon')).to_have_text(ton + ' ton')
        expect(pg.locator('#tigaRp')).to_have_text(rp)
    ev("setPlant('semua')")
    for dim in ('Defect', 'Item', 'Plant'):
        pg.locator('.tiga__pilih button', has_text=dim).click()
        expect(pg.locator('#tiga th').first).to_have_text(dim)
    pg.locator('#tiga th button', has_text='Harga').click()
    nilai = [int(t.replace('Rp', '').replace('.', '').strip()) for t in pg.locator('#tiga tbody td:nth-child(4)').all_inner_texts()]
    assert nilai == sorted(nilai, reverse=True), 'urutan harga salah'

    # Tampilan HP: tidak melebar, angka utama di layar pertama, tabel bisa dibuka
    hp = b.new_page(viewport={'width': 360, 'height': 640}, has_touch=True, is_mobile=True)
    hp.on('pageerror', lambda e: errs.append(str(e)))
    hp.goto(URL)
    assert hp.evaluate('document.documentElement.scrollWidth') <= 360, 'melebar di HP'
    assert hp.locator('#tigaRp').bounding_box()['y'] < 560, 'angka utama tidak terlihat'
    expect(hp.locator('#metricSeg')).to_be_hidden()
    hp.click('.hp-filter')
    hp.locator('#metricSeg button', has_text='Berat').click()
    expect(hp.locator('.hp-filter')).to_contain_text('Berat')
    hp.locator('#fg_thn .dd__tombol').click()
    hp.locator('#fg_thn .dd__item').first.click()
    expect(hp.locator('.hp-filter')).to_contain_text('1 filter')
    kartu = hp.locator('.card.hp-lipat').first
    expect(kartu.locator('.tablewrap')).to_be_hidden()
    kartu.locator('.card__head').click()
    expect(kartu.locator('.tablewrap')).to_be_visible()
    hp.locator('.lompat a', has_text='Detail').click()
    hp.get_by_role('button', name='Tampilkan').click()
    expect(hp.locator('#tbl td[data-label="Plant"]').first).to_be_visible()
    assert hp.evaluate('location.hash') == ''

    assert not errs, errs
    b.close()
    print('LULUS')
