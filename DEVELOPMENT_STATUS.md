# Status pengembangan

Versi 2.0.0 di branch `v2`; `main` masih versi HTML.

## Belum selesai
- [ ] Deploy ke hosting dan gabungkan `v2` ke `main`
- [ ] Project Supabase: terapkan migrasi, Auth, Storage foto, ganti `repo.ts` (dengan antrean sinkronisasi offline)
- [ ] Paginasi server dan agregasi dashboard di database
- [ ] CI GitHub Actions
- [ ] Isi master asli (bawaan masih contoh)

## Keterbatasan
- Peran dipilih dari dropdown; bukan kontrol akses.
- Data per perangkat.
- Scan barcode dari foto butuh `BarcodeDetector`.
- Redis belum diperlukan.
