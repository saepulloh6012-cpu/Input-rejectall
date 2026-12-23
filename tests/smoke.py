"""Smoke test. Jalankan dari root repo: python3 tests/smoke.py (butuh playwright)."""
import pathlib, base64
from playwright.sync_api import sync_playwright

URL = (pathlib.Path(__file__).resolve().parent.parent / 'form-reject_versi_4.html').as_uri()
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')

ISI = """(qty)=>{$('asal').value='Produksi';asalCh();$('jenis').value='Pipa Standart';itemCh();
$('item').selectedIndex=1;$('kategori').selectedIndex=1;$('warna').selectedIndex=1;
document.querySelector('#defect input').checked=true;$('qty').value=qty;sync()}"""

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 800})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('http*://**', lambda r: r.abort())
    pg.goto(URL)
    ev = pg.evaluate

    # Baris kosong di Setting tidak boleh tersimpan
    ev("masuk('Admin')")
    users = ev("users().length")
    for tab in (1, 2, 3, 4, 5, 6):
        ev(f"ST={tab};setting(SP)")
        before = ev("JSON.stringify(M)")
        ev("document.querySelector('#mf .add').click();document.querySelector('#mf .tr input').dispatchEvent(new Event('input',{bubbles:true}))")
        assert ev("JSON.stringify(M)") == before, f'tab {tab} menyimpan baris kosong'
    ev("$('save').click()")
    assert ev("users().length") == users

    # Qty desimal ditolak, qty bulat tersimpan
    ev("masuk('Nama PIC Cbt')")
    ev(ISI, '1.5'); ev("$('p0').requestSubmit()")
    assert ev("D.length") == 0, 'qty desimal tersimpan'
    ev(ISI, '2'); ev("$('p0').requestSubmit()")
    assert ev("D.length") == 1 and ev("D[0].total") == '200.000'

    # Foto ikut tersimpan; Simpan ditahan selama foto diproses
    ev("()=>{const c=window.createImageBitmap.bind(window);window.createImageBitmap=f=>new Promise(r=>setTimeout(()=>r(c(f)),500))}")
    ev(ISI, '1')
    pg.set_input_files('#foto', files=[{'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}])
    ev("$('p0').requestSubmit()")
    assert ev("D.length") == 1, 'tersimpan sebelum foto selesai'
    pg.wait_for_timeout(900)
    ev("$('p0').requestSubmit()")
    assert ev("D.length") == 2 and ev("D[1].foto64.startsWith('data:image/jpeg')")

    # Alur validasi SPV -> Admin
    for user, hasil in (('SPV Cibitung', 'Menunggu Admin'), ('Admin', 'Tervalidasi')):
        ev(f"masuk('{user}')")
        ev("document.querySelector('#list .act .ok').click()")
        assert ev("D.filter(r=>r.status===" + repr(hasil) + ").length") == 1

    # Data bertahan setelah reload dan semua peran bisa dibuka
    pg.reload()
    assert ev("D.length") == 2
    for nama in ev("users().map(u=>u.nama)"):
        ev("n=>masuk(n)", nama)

    assert not errs, errs
    b.close()
    print('LULUS')
