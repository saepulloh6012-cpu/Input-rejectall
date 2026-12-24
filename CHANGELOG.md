# Changelog

## 2.0.0 (2026-12-24)

- Migrasi ke React + TypeScript + Vite + TanStack Query; data di IndexedDB; PWA offline.
- Code splitting per halaman, daftar temuan dibuka bertahap.
- Data contoh di Dashboard (tidak disimpan).
- Skema PostgreSQL dengan RLS (belum diterapkan).
- Google Fonts dihapus; memakai font perangkat.

## 2026-12-23

- Baris kosong di Setting tidak lagi menjadi item, defect, kategori, atau user kosong.
- Qty reject wajib bilangan bulat (sebelumnya `1.5` terhitung 15 di dashboard).
- Simpan ditahan selama foto masih diproses, agar foto tidak hilang atau menempel ke temuan berikutnya.
- Menambah `tests/smoke.py` dan dokumentasi.
