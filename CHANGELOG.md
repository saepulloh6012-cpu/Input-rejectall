# Changelog

## 2026-12-23

Dashboard:

- Mengetik huruf "t" di kotak cari (atau Ctrl+T) tidak lagi mengaktifkan Mode TV.
- Tanggal dari spreadsheet di-escape di tabel detail.
- Export CSV: teks yang diawali `= + - @` tidak dijalankan sebagai rumus; nama file memakai tanggal lokal.
- Satuan di tabel detail dan CSV mengikuti produk (btg atau box).

Form:

- Baris kosong di Setting tidak lagi menjadi item, defect, kategori, atau user kosong.
- Qty reject wajib bilangan bulat (sebelumnya `1.5` terhitung 15 di dashboard).
- Simpan ditahan selama foto masih diproses, agar foto tidak hilang atau menempel ke temuan berikutnya.
- Menambah `tests/smoke.py` dan dokumentasi.
