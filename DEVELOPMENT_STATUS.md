# Status pengembangan

## Keterbatasan yang diketahui

- Peran hanya dipilih dari dropdown. Ini bukan kontrol akses: siapa pun bisa memilih Admin.
- Data hanya ada di satu perangkat; validasi SPV/Admin tidak bisa dilakukan dari HP lain.
- Kuota localStorage terbatas (umumnya sekitar 5 MB), sehingga foto akan memenuhinya.
- Scan barcode dari foto bergantung pada `BarcodeDetector` (tidak tersedia di semua browser).
- Master bawaan masih data contoh.

## Langkah berikutnya yang disarankan

Backend Supabase (Auth, PostgreSQL dengan RLS, Storage untuk foto).

## Status aplikasi web

Belum di-deploy. Dockerfile dan docker-compose belum dicoba dijalankan. Dashboard Apps Script belum dipindahkan. Harga dan tonase dihitung di HP, belum dihitung ulang di server. Login pertama perlu koneksi.
