# Pemetaan data: sheet rekap ↔ aplikasi ↔ database

Acuan: 28 kolom tab pertama sheet rekap. Database: view `rekap_temuan` (`server/schema.sql`).
Isian disimpan di `records.data` (JSON); kode kolom ada di `web/src/domain.ts` (`SHEET`, `barisSheet`).

Status: ✅ ada · ⚙️ dihitung otomatis · ⚠️ belum penuh

| # | Kolom sheet | Sumber di database | Kapan terisi | Status |
|---|---|---|---|---|
| 1 | Timestamp | data.id | saat disimpan | ⚙️ |
| 2 | Week | data.tgl | week dalam bulan, Senin–Sabtu; hari Minggu ikut week sebelumnya | ⚙️ |
| 3 | Lokasi temuan | records.plant | selalu | ✅ |
| 4 | Asal Plant | data.asalplant | wajib bila Antar Site | ✅ |
| 5 | Tanggal temuan | data.tgl | wajib, MM/DD/YYYY | ✅ |
| 6 | Nama yang menemukan | data.pic | wajib | ✅ |
| 7 | Jenis item | data.jenis | wajib | ✅ |
| 8 | Uom | data.jenis | Fitting = BX, lainnya BTG | ⚙️ |
| 9 | Scan | data.scan | hanya Fitting | ✅ |
| 10 | Box Id | data.boxid | hanya Fitting, kosong = 0 | ✅ |
| 11 | Article | data.artikel | dari scan, atau dari master saat item dipilih | ✅ |
| 12 | Nama Item | data.item | wajib | ✅ |
| 13 | Berat | data.tonase ÷ qty | bila master punya berat | ⚙️ |
| 14 | Total Berat | data.tonase | kg | ⚙️ |
| 15 | Asal reject | data.asal | wajib | ✅ |
| 16 | Jenis defect | data.defect | wajib, bisa lebih dari satu | ✅ |
| 17 | category defect | data.kategori | wajib | ✅ |
| 18 | Jumlah Pipa Reject | data.qty | wajib | ✅ |
| 19 | Asal Rak | data.rak | opsional, bukan Fitting / Antar Site | ✅ |
| 20 | Nomor Tumpak | data.tumpak | opsional, bukan Fitting / Antar Site | ✅ |
| 21 | Gambar Pipa Reject | tabel photos | hanya "Ada foto", belum ada tautan | ⚠️ |
| 22 | Warna Coretan | data.warna | wajib, bukan Fitting / Antar Site | ✅ |
| 23 | Harga | data.harga | bila master punya harga; dihitung di HP | ⚠️ |
| 24 | Total Harga | data.total | harga × qty; dihitung di HP | ⚠️ |
| 25 | No. SJ | data.nosj | opsional, Antar Site | ✅ |
| 26 | Tgl Pengiriman | data.tglkirim | opsional, Antar Site | ✅ |
| 27 | Tgl Sampai | data.tglsampai | opsional, Antar Site | ✅ |
| 28 | ID_Temuan | data.jenis + uid | 8 karakter pertama uid | ⚙️ |

Di database tetapi tidak ada di sheet: status validasi, pembuat (`oleh`), riwayat (`log`), alasan ditolak.

## Belum dipetakan / belum dibuat

1. Tautan foto untuk kolom 21.
2. Harga dan berat dihitung ulang di server.
3. Harga dan biaya dari tab `Master` (sengaja tidak dimasukkan karena repo publik).
4. Impor data lama dari sheet ke database.
5. Pemasangan server; situs GitHub Pages masih menyimpan data di perangkat.

## Master sheet → aplikasi (`web/src/katalog.json`, salinan 24-12-2026)

| Sheet | Aplikasi |
|---|---|
| Master: Jenis item | Sub kategori di form (nilai inilah yang disimpan) |
| Master: Category | memisah Fitting Lokal / Import; kelompok di form ada di `KELOMPOK` (`domain.ts`) |
| Master: Nama Item, Article, BERAT, jenis_Fisik | Nama item, Article, tonase, saringan defect |
| Master: HARGA, Biyaya, Total Biyaya, KELAS, Ukuran Box | belum dipakai |
| Jenis_defect: Jenis_cacat, Asal Reject, jenis_Fisik | Jenis defect |
| Kategori defect | Category defect |
