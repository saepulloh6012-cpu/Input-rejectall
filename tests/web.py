"""Tes aplikasi React. Jalankan `npm run build && npm run preview -- --port 4173` di web/, lalu: python3 tests/web.py
Set ONLINE=1 bila build memakai VITE_API_URL=/api dan server API jalan di :8787 dengan database kosong."""
import base64, json, os, pathlib, tempfile
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BASE', 'http://localhost:4173/')
ONLINE = os.environ.get('ONLINE') == '1'
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
LAMA = {'id': 1, 'tgl': '2026-12-01', 'asal': 'Produksi', 'plant': 'Plant Cibitung', 'pic': 'Nama PIC Cbt', 'jenis': 'Pipa Standart', 'item': 'ITEM LAMA',
        'defect': 'Basah', 'kategori': 'Handling Muat', 'qty': '3', 'total': '300.000', 'tonase': '0,015', 'oleh': 'Nama PIC Cbt', 'status': 'Menunggu SPV',
        'foto64': 'data:image/png;base64,' + base64.b64encode(PNG).decode()}


def ke(pg, k):
    """Buka langkah k: sudah tampil, atau ketuk jawabannya di atas."""
    langkah = pg.locator(f'#p0 [data-s="{k}"]')
    chip = pg.locator(f'.jawaban button[data-k="{k}"]')
    expect(langkah.or_(chip).first).to_be_visible()
    if not langkah.count():
        chip.click()


def jawab(pg, k, teks=None):
    ke(pg, k)
    buka = pg.locator(f'#v-{k} button.fld')
    if buka.count():
        buka.click()
    pilihan = pg.locator('.pilih .isi button' if buka.count() else f'#v-{k} .seg button')
    (pilihan.filter(has_text=teks) if teks else pilihan).first.click()
    if pg.locator('.pilih').count():
        pg.locator('.pilih .tutup').click()


def isi(pg):
    jawab(pg, 'asal', 'Produksi')
    jawab(pg, 'jenis', 'Pipa Standart')
    if pg.locator('#p0 [data-s="sub"]').count():
        jawab(pg, 'sub')
    jawab(pg, 'item')
    jawab(pg, 'defect')
    expect(pg.locator('#v-kategori')).to_have_count(0)  # Produksi: kategori otomatis
    jawab(pg, 'warna')


def tab(pg, nama):
    pg.locator('nav button', has_text=nama).click()


with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []

    def buka(seed=None):
        ctx = b.new_context(viewport={'width': 390, 'height': 800})
        if seed:
            ctx.add_init_script('if(!localStorage.getItem("rj_data"))localStorage.setItem("rj_data",%s)' % json.dumps(json.dumps(seed)))
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        if os.environ.get('DEBUG'):
            pg.on('response', lambda r: '/api/' in r.url and print('NET', r.request.method, r.url, r.status))
            pg.on('console', lambda m: print('CONSOLE', m.text))
        pg.goto(BASE)
        return ctx, pg

    def masuk(pg, nama, sandi=None):
        if not ONLINE:
            pg.select_option('#akun', nama)
            return
        if pg.locator('button#akun').count():
            pg.click('button#akun')
        pg.fill('#nama', nama)
        pg.fill('#password', sandi or 'sandi-uji-123')
        pg.click('.login button')
        expect(pg.locator('button#akun')).to_be_visible()

    ctx, pg = buka(seed=[LAMA])
    if ONLINE:
        expect(pg.locator('.login')).to_contain_text('Server tersambung')
        masuk(pg, 'Admin', 'rahasia-admin')
        pg.get_by_role('button', name='Unggah data lama di HP ini').click()
        expect(pg.locator('#toast')).to_contain_text('1 data lama')
        tab(pg, 'Setting')
        pg.click('#save')
        expect(pg.locator('#sm')).to_contain_text('tersimpan')
        pg.locator('.tabs button', has_text='User').click()
        expect(pg.locator('#mf')).to_contain_text('belum ada sandi): Nama PIC Cbt')
        for nama in ('Nama PIC Cbt', 'SPV Cibitung'):
            pg.select_option('select[aria-label=User]', nama)
            pg.fill('input[aria-label="Kata sandi baru"]', 'sandi-uji-123')
            pg.get_by_role('button', name='Simpan sandi').click()
            expect(pg.locator('#sm')).to_contain_text('Kata sandi disimpan')

    # PIC: data lama ikut pindah, validasi isian, simpan dengan foto
    masuk(pg, 'Nama PIC Cbt')
    tab(pg, 'Data')
    expect(pg.locator('tr[data-s]')).to_have_count(1)
    expect(pg.locator('tr[data-s]')).to_contain_text('ITEM LAMA')
    pg.locator('tr[data-s] button.rinci').first.click()
    expect(pg.locator('.detail img')).to_have_count(1)
    pg.locator('.detail .hd button').click()
    tab(pg, 'Input')
    pg.click('.save')
    expect(pg.locator('#msg')).to_contain_text('Lengkapi')
    isi(pg)
    pg.fill('#qty', '1.5')
    pg.click('.save')
    expect(pg.locator('#msg')).to_contain_text('Qty')
    pg.fill('#qty', '2')
    pg.set_input_files('#foto', files=[{'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}])
    expect(pg.locator('#prev')).to_be_visible()
    pg.set_input_files('#galeri', files=[{'name': 'b.png', 'mimeType': 'image/png', 'buffer': PNG}])
    expect(pg.locator('#prev')).to_be_visible()
    expect(pg.locator('#total')).to_have_count(0)  # harga tidak ditampilkan di form
    pg.click('.save')
    expect(pg.locator('#toast')).to_contain_text('tersimpan')
    tab(pg, 'Data')
    expect(pg.locator('tr[data-s]')).to_have_count(2)

    # Offline setelah service worker aktif: aplikasi terbuka dan bisa menyimpan
    pg.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    pg.reload()
    ctx.set_offline(True)
    pg.reload()
    tab(pg, 'Input')
    isi(pg)
    pg.click('.save')
    expect(pg.locator('#toast')).to_contain_text('tersimpan')
    tab(pg, 'Data')
    expect(pg.locator('tr[data-s]')).to_have_count(3)
    if ONLINE:
        expect(pg.locator('.sync')).to_contain_text('menunggu')
    ctx.set_offline(False)
    if ONLINE:
        pg.evaluate('dispatchEvent(new Event("online"))')
        expect(pg.locator('.sync')).to_have_count(0, timeout=40000)

    # Scan fitting: BoxID|Article, nama item dari master (article + jenis sama)
    tab(pg, 'Input')
    jawab(pg, 'jenis', __import__('re').compile('^Fitting$'))
    for kode, box, art, item in (('BOX1|CONTOH-CBT', 'BOX1', 'CONTOH-CBT', 'CONTOH Fitting CBT'), ('BOX2 | CONTOH-LA', 'BOX2', 'CONTOH-LA', 'CONTOH Fitting LA')):
        pg.fill('#scan', kode)
        pg.press('#scan', 'Enter')
        ke(pg, 'item')
        expect(pg.locator('#boxid')).to_have_value(box)
        expect(pg.locator('#artikel')).to_have_value(art)
        expect(pg.locator('#v-item .fld')).to_contain_text(item)
        expect(pg.locator('#harga')).to_have_count(0)
    # relasi item → article: pilih item lain secara manual, barcode lama dilepas
    jawab(pg, 'item', 'CONTOH Fitting CBT')
    ke(pg, 'item')
    expect(pg.locator('#artikel')).to_have_value('CONTOH-CBT')
    expect(pg.locator('#scan')).to_have_value('')
    expect(pg.locator('#boxid')).to_have_value('')
    # hierarki: Jenis item = kelompok, Sub kategori = HDPE, Kelox, dst.
    def pilih(field, teks=None):
        ke(pg, field)
        if pg.locator(f'#v-{field} .fld').count():
            pg.locator(f'#v-{field} .fld').click()
            isi_opsi = pg.locator('.pilih .isi button').all_text_contents()
            pg.locator('.pilih .tutup').click()
        else:
            isi_opsi = pg.locator(f'#v-{field} .seg button').all_text_contents()
        isi_opsi = [x.strip() for x in isi_opsi]
        if teks:
            jawab(pg, field, teks)
        return isi_opsi

    def cari_item(kata):
        pg.locator('#v-item .fld').click()
        cari = pg.locator('.pilih input[aria-label="Cari"]')
        if cari.count():
            cari.fill(kata)
        expect(pg.locator('.pilih .isi button').filter(has_text=kata)).to_have_count(0)
        pg.locator('.pilih .tutup').click()

    jenis = pilih('jenis')
    assert 'Pipa Standart' in jenis and 'Pipa Retail' not in jenis, jenis
    pilih('jenis', 'Pipa Project')
    assert {'HDPE', 'Kelox', 'Pipa PPR', 'SAFE', 'JACKING'} <= set(pilih('sub'))
    pilih('sub', 'Kelox')
    cari_item('PROTEC')  # fitting Kelox tidak ada di Pipa Project
    pilih('jenis', __import__('re').compile('^Fitting$'))
    assert {'Fitting Lokal', 'Fitting Import', 'Fitting PPR', 'PPSU', 'Kelox'} <= set(pilih('sub'))
    pilih('sub', 'Kelox')
    cari_item('MULTILAYER')  # pipa Kelox tidak ada di Fitting
    pilih('sub', 'Fitting Lokal')
    pg.fill('#scan', 'BOX3|TIDAK-ADA')
    pg.press('#scan', 'Enter')
    expect(pg.locator('#msg')).to_contain_text('belum ada di Master item')

    # SPV: di mode online pakai HP lain
    if ONLINE:
        ctx, pg = buka()
    masuk(pg, 'SPV Cibitung')
    expect(pg.locator('tr[data-s]')).to_have_count(3)
    # SPV tidak memvalidasi; SPV mengedit dan menghapus
    pg.locator('tr[data-s="Menunggu SPV"]').click()
    expect(pg.locator('.detail .act')).to_have_count(0)
    pg.locator('.detail .aksi').get_by_role('button', name='Edit').click()
    pg.locator('dialog.edit').get_by_role('button', name='Simpan perubahan').click()
    expect(pg.locator('tr[data-s="Menunggu Admin"]')).to_have_count(3)
    pg.locator('.detail .aksi').get_by_role('button', name='Hapus').click()
    pg.locator('.detail .aksi').get_by_role('button', name='Batal').click()
    pg.locator('.detail .hd button').click()
    expect(pg.locator('tr[data-s]')).to_have_count(3)
    pg.fill('#q', 'item lama')
    expect(pg.locator('tr[data-s]')).to_have_count(1)
    pg.fill('#q', '')
    pg.locator('summary', has_text='Ekspor CSV').click()
    expect(pg.locator('#csv')).to_have_value(__import__('re').compile('ITEM LAMA'))

    # Admin: validasi, master, baris kosong tidak tersimpan, dashboard
    masuk(pg, 'Admin', 'rahasia-admin')
    expect(pg.locator('tr[data-s="Menunggu Admin"]')).to_have_count(3)
    pg.locator('tr[data-s="Menunggu Admin"]').first.click()
    pg.locator('.detail .act .ok').click()
    pg.locator('.detail .hd button').click()
    expect(pg.locator('tr[data-s="Tervalidasi"]')).to_have_count(1)
    tab(pg, 'Setting')
    for nama in ('PIC', 'Coretan', 'Item', 'Defect', 'User', 'Rak', 'Jenis item'):
        pg.locator('.tabs').get_by_role('button', name=nama, exact=True).click()
    pg.locator('.tabs button', has_text='PIC').click()
    n = pg.locator('.tr').count()
    pg.locator('.add').first.click()
    pg.click('#save')
    expect(pg.locator('#sm')).to_contain_text('tersimpan')
    pg.locator('.tabs button', has_text='Rak').click()
    pg.locator('.tabs button', has_text='PIC').click()
    expect(pg.locator('.tr')).to_have_count(n)
    tab(pg, 'Dashboard')
    dash = pg.frame_locator('#dash')
    expect(dash.locator('#rowinfo')).to_have_text('3 dari 3 baris')
    expect(dash.locator('#tigaQty')).to_have_text('6')  # batang: 3 (data lama) + 2 + 1
    expect(dash.locator('#quality')).to_contain_text('Dari temuan di aplikasi')
    assert pg.evaluate('document.documentElement.scrollWidth') <= 390
    assert dash.locator('body').evaluate('b => b.scrollWidth <= innerWidth + 1'), 'dashboard melebar di HP'

    # Pindah tab tidak memuat ulang: filter di Data dan dashboard tetap ada
    tab(pg, 'Data')
    pg.fill('#q', 'item lama')
    tab(pg, 'Dashboard')
    tab(pg, 'Data')
    expect(pg.locator('#q')).to_have_value('item lama')
    pg.fill('#q', '')
    expect(pg.locator('#dash')).to_have_count(1)
    tab(pg, 'Dashboard')

    # File cadangan dari form lama bisa dipulihkan, dua kali tidak menggandakan
    cadangan = pathlib.Path(tempfile.mkdtemp()) / 'c.json'
    cadangan.write_text(json.dumps({'rj_data': [dict(LAMA, id=99, item='DARI CADANGAN')]}))
    tab(pg, 'Data')
    pg.locator('summary', has_text='pulihkan').click()
    with pg.expect_download() as unduhan:
        pg.locator('button', has_text='Unduh cadangan').click()
    isi = json.loads(pathlib.Path(unduhan.value.path()).read_text())
    assert isi['rj_master2'] and isi['rj_data'] and not [r for r in isi['rj_data'] if r['uid'].startswith('dummy-')]
    for harap in ('1 temuan', '0 temuan'):
        pg.set_input_files('input[aria-label="File cadangan"]', str(cadangan))
        expect(pg.get_by_text(harap + ' dipulihkan')).to_be_visible()
        pg.set_input_files('input[aria-label="File cadangan"]', [])

    # Data contoh: bisa diisi, tampil di dashboard, dan dihapus tanpa menyentuh data lain
    if not ONLINE:
        asli = pg.locator('[aria-label="Status"] option').first.text_content()
        pg.locator('summary', has_text='Data contoh').click()
        pg.get_by_role('button', name='Isi data contoh').click()
        expect(pg.locator('[aria-label="Status"] option').first).not_to_have_text(asli)
        tab(pg, 'Dashboard')
        expect(pg.frame_locator('#dash').locator('#rowinfo')).not_to_have_text('4 dari 4 baris')
        tab(pg, 'Data')  # panel tetap terbuka karena tab tidak dipasang ulang
        pg.get_by_role('button', name='Hapus data contoh').click()
        expect(pg.locator('[aria-label="Status"] option').first).to_have_text(asli)

    if ONLINE:
        # ganti sandi sendiri, lalu masuk dengan sandi baru di HP yang belum pernah dipakai
        c2, p2 = buka()
        masuk(p2, 'SPV Cibitung')
        p2.click('#sandi')
        p2.fill('input[name=lama]', 'sandi-uji-123')
        p2.fill('input[name=baru]', 'sandi-baru-456')
        p2.get_by_role('button', name='Simpan sandi baru').click()
        expect(p2.locator('#toast')).to_contain_text('Kata sandi diganti')
        c3, p3 = buka()
        masuk(p3, 'SPV Cibitung', 'sandi-baru-456')

    if not ONLINE:
        # bagian per user: diatur di Setting, form PIC dan data SPV mengikuti
        c4, p4 = buka()
        masuk(p4, 'Admin')
        tab(p4, 'Setting')
        p4.locator('.tabs button', has_text='User').click()
        baris = p4.locator('#mf .tr').first
        baris.get_by_role('button', name='Fitting', exact=True).click()
        p4.click('#save')
        expect(p4.locator('#sm')).to_contain_text('tersimpan')
        masuk(p4, 'Nama PIC Cbt')
        expect(p4.locator('#ctx')).to_contain_text('Fitting')
        jawab(p4, 'asal', 'Produksi')
        expect(p4.locator('#v-jenis .seg button')).to_have_count(1)  # hanya bagiannya
        expect(p4.locator('#v-jenis .seg button.on')).to_contain_text('Fitting')

    if not ONLINE:
        # template Excel diunduh, lalu diimport: data yang sama tidak digandakan
        import zipfile
        c5, p5 = buka()
        masuk(p5, 'Admin')
        tab(p5, 'Setting')
        p5.locator('.tabs button', has_text='Rak').click()

        def unduh():
            with p5.expect_download() as d:
                p5.get_by_role('button', name='Template Excel').click()
            return d.value.path()

        def xlsx(baris):
            from xml.sax.saxutils import escape
            tujuan = pathlib.Path(tempfile.mkdtemp()) / 'i.xlsx'
            asal = zipfile.ZipFile(unduh())
            data = ''.join('<row r="%d">%s</row>' % (n + 1, ''.join('<c r="%s%d" t="inlineStr"><is><t>%s</t></is></c>' % ('ABCDE'[i], n + 1, escape(str(v))) for i, v in enumerate(r))) for n, r in enumerate(baris))
            with zipfile.ZipFile(tujuan, 'w') as z:
                for f in asal.namelist():
                    isi_file = asal.read(f)
                    if f.startswith('xl/worksheets/sheet'):
                        isi_file = __import__('re').sub(rb'<sheetData>.*</sheetData>', lambda _: ('<sheetData>%s</sheetData>' % data).encode(), isi_file, flags=__import__('re').S)
                    z.writestr(f, isi_file)
            return str(tujuan)

        def impor(judul, file, harap):
            p5.set_input_files(f'input[aria-label="Import Excel {judul}"]', file)
            expect(p5.locator('.laporan p')).to_contain_text(harap)

        awal = p5.locator('#mf .tr').count()
        impor('Master rak', unduh(), f'0 baru, 0 diperbarui, {awal} sudah ada')  # template apa adanya
        file = xlsx([['Kode rak'], ['BARU-01'], ['baru-01 '], ['CONTOH Rak CBT A-01'], ['BARU-02']])
        impor('Master rak', file, '2 baru, 0 diperbarui, 1 sudah ada')
        impor('Master rak', file, '0 baru, 0 diperbarui, 3 sudah ada')
        expect(p5.locator('#mf .tr')).to_have_count(awal + 2)
        impor('Master rak', xlsx([['Salah'], ['x']]), 'Kolom Kode rak tidak ada')

        p5.locator('.tabs button', has_text='Item').click()
        n = p5.locator('#mf .tr').count()
        # seluruh master diunduh lalu diimport apa adanya: tidak ada yang bertambah
        with p5.expect_download() as d:
            p5.get_by_role('button', name='Unduh semua master').click()
        semua = d.value.path()
        impor('Master item', semua, '0 baru, 0 diperbarui')
        expect(p5.locator('#mf .tr')).to_have_count(n)

        def xlsx6(baris):
            from xml.sax.saxutils import escape
            tujuan = pathlib.Path(tempfile.mkdtemp()) / 'j.xlsx'
            asal = zipfile.ZipFile(semua)
            data = ''.join('<row r="%d">%s</row>' % (m + 1, ''.join('<c r="%s%d" t="inlineStr"><is><t>%s</t></is></c>' % ('ABCDEF'[i], m + 1, escape(str(v))) for i, v in enumerate(r))) for m, r in enumerate(baris))
            with zipfile.ZipFile(tujuan, 'w') as z:
                for f in asal.namelist():
                    x = asal.read(f)
                    if f.startswith('xl/worksheets/sheet'):
                        x = __import__('re').sub(rb'<sheetData>.*</sheetData>', lambda _: ('<sheetData>%s</sheetData>' % data).encode(), x, flags=__import__('re').S)
                    z.writestr(f, x)
            return str(tujuan)

        judul = ['Jenis item', 'Sub kategori', 'Nama item', 'Article number', 'Harga (Rp)', 'Berat (kg)']
        impor('Master item', xlsx6([judul, ['', '', 'SOCKET AW 1/2"', '', '2500', ''], ['', '', 'socket aw 1/2"', '', '3000', '']]), '0 baru, 1 diperbarui')
        impor('Master item', xlsx6([judul, ['', '', 'SOCKET AW 1/2"', '', '4000', ''], ['Fitting', 'Fitting Import', 'ITEM BARU X', 'A1', '100', '1'],
              ['Pipa Project', 'PPSU', 'salah pasangan', '', '', ''], ['', '', 'tanpa jenis', '', '', '']]), '1 baru, 1 diperbarui, 0 sudah ada (tidak digandakan), 2 dilewati')
        expect(p5.locator('#mf .tr')).to_have_count(n + 2)
        baris = p5.locator('#mf .tr').last
        expect(baris.locator('select').nth(1)).to_have_value('Fitting Import')
        baris.locator('select').nth(0).select_option('Pipa Project')
        expect(baris.locator('select').nth(1)).to_have_value('HDPE')  # sub mengikuti jenis
        baris.locator('select').nth(0).select_option('Fitting')
        baris.locator('select').nth(1).select_option('Fitting Import')
        p5.click('#save')
        expect(p5.locator('#sm')).to_contain_text('tersimpan')
        # harga hasil import terpakai; article dan berat dari sheet tidak hilang
        masuk(p5, 'Nama PIC Cbt')
        jawab(p5, 'asal', 'Produksi')
        jawab(p5, 'jenis', __import__('re').compile('^Fitting$'))
        jawab(p5, 'sub', 'Fitting Lokal')
        jawab(p5, 'item', 'SOCKET AW 1/2"')
        expect(p5.locator('#artikel')).to_have_value('20014101022000')
        jawab(p5, 'sub', 'Fitting Import')  # item tambahan Admin masuk sub yang dipilih
        jawab(p5, 'item', 'ITEM BARU X')
        expect(p5.locator('#artikel')).to_have_value('A1')

    if not ONLINE:
        # tabel Data ala Excel: filter pilih nilai, urut, atur kolom, pilih baris, validasi massal
        for lebar in (390, 1280):
            ctx6, p6 = buka()
            p6.set_viewport_size({'width': lebar, 'height': 900})
            p6.select_option('#akun', 'Admin')
            p6.locator('summary', has_text='Data contoh').click()
            p6.get_by_role('button', name='Isi data contoh').click()
            alat = p6.locator('#p1 .lembar .alat span')
            expect(alat).to_have_text('150 baris')
            expect(p6.locator('#p1 tbody tr').first.locator('td').nth(3)).to_have_text(__import__('re').compile(r'^\d\d/\d\d/\d{4}$'))
            menu = p6.locator('dialog.menukolom')
            p6.get_by_role('button', name='Urutkan dan filter Plant').click()
            menu.locator('.opsi.semua input').uncheck()
            expect(menu.get_by_role('button', name='Terapkan')).to_be_disabled()
            menu.locator('.daftar label', has_text='Plant Cibitung').locator('input').check()
            menu.get_by_role('button', name='Terapkan').click()
            expect(menu).to_have_count(0)
            expect(alat).not_to_have_text('150 baris')
            expect(p6.locator('#p1 tbody')).not_to_contain_text('Plant Lemah Abang')
            p6.get_by_role('button', name='Urutkan dan filter Qty').click()
            menu.get_by_role('button', name='Terbesar dulu').click()
            qty = [int(x) for x in p6.locator('#p1 tbody tr td:nth-child(3)').all_inner_texts()]
            assert qty == sorted(qty, reverse=True), qty
            p6.get_by_role('button', name='Hapus filter Plant').click()
            expect(alat).to_have_text('150 baris')
            # cari di menu = hanya yang cocok yang dipakai
            p6.get_by_role('button', name='Urutkan dan filter Status').click()
            menu.get_by_label('Cari nilai').fill('menunggu admin')
            menu.get_by_label('Cari nilai').press('Enter')
            expect(p6.locator('#p1 tbody')).not_to_contain_text('Tervalidasi')
            p6.get_by_label('Pilih baris 1', exact=True).check()
            p6.get_by_label('Pilih baris 2', exact=True).check()
            bar = p6.locator('.terpilih')
            expect(bar).to_contain_text('2 dipilih')
            expect(p6.locator('dialog.detail')).to_have_count(0)  # centang tidak membuka rincian
            bar.get_by_role('button', name='Validasi 2').click()
            bar.get_by_role('button', name='Ya, validasi 2').click()
            expect(bar).to_have_count(0)
            p6.get_by_role('button', name='Atur kolom').click()
            menu.get_by_label('Uom', exact=True).uncheck()
            menu.get_by_label('Article', exact=True).check()
            menu.get_by_role('button', name='Selesai').click()
            expect(p6.get_by_role('button', name='Urutkan dan filter Uom')).to_have_count(0)
            expect(p6.get_by_role('button', name='Urutkan dan filter Article')).to_have_count(1)
            p6.get_by_role('button', name='Rincian baris 1', exact=True).click()
            expect(p6.locator('dialog.detail')).to_be_visible()
            assert p6.evaluate('document.documentElement.scrollWidth <= innerWidth')
            ctx6.close()

    assert not errs, errs
    b.close()
    print('LULUS', 'online' if ONLINE else 'lokal')
