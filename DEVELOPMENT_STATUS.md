# Status pengembangan

## Sambungan Google Sheet (2026-12-26)

Selesai dan diuji dengan PostgreSQL lokal serta Apps Script tiruan. **Belum diuji dengan Google Sheet dan Supabase sungguhan**, karena mode online belum di-deploy. Yang harus dilakukan pemilik:

1. Ubah file rekap `.xlsx` menjadi Google Sheets (File → Save as Google Sheets).
2. Deploy sekali ke Vercel dengan project Supabase baru ([MIGRASI.md](MIGRASI.md)).
3. Admin mengatur sandi akun Teknisi di Setting → User.
4. Teknisi membuka Setting, menyalin script ke Sheet, lalu menempel link Web app.

## Keterbatasan versi lama (`form-reject_versi_4.html`)

- Peran hanya dipilih dari dropdown. Ini bukan kontrol akses: siapa pun bisa memilih Admin.
- Data hanya ada di satu perangkat; validasi SPV/Admin tidak bisa dilakukan dari HP lain.
- Kuota localStorage terbatas (umumnya sekitar 5 MB), sehingga foto akan memenuhinya.
- Scan barcode dari foto bergantung pada `BarcodeDetector` (tidak tersedia di semua browser).
- Master bawaan masih data contoh.

## Langkah berikutnya yang disarankan

Deploy versi `web/` beserta `server/` (lihat [DEPLOY.md](DEPLOY.md)).

## Status aplikasi web

Belum di-deploy. Dockerfile dan docker-compose belum dicoba dijalankan. Harga dan tonase dihitung di HP, belum dihitung ulang di server. Login pertama perlu koneksi.
