# Arsitektur

```
src/domain/    logika murni (tanpa React): types, master, form (aturan input), records (status, CSV), demo
src/data/      db.ts (IndexedDB), repo.ts (satu-satunya akses penyimpanan), queries.ts (TanStack Query)
src/features/  satu file per halaman; Data/Setting/Dashboard dimuat lazy
src/ui/        Picker (bottom sheet), TextTable (editor master), image (foto, barcode)
src/App.tsx    header, navigasi, hak tab per peran (ACCESS)
```

## Menambah fitur
- Field baru: `FIELDS` (types) → aturan di `domain/form.ts` → tampilan di `InputPage`.
- Halaman baru: file di `features/`, daftarkan di `TABS`, `ACCESS`, `ORDER` (App).
- Pindah ke server: ganti isi `data/repo.ts`; bagian lain tidak perlu berubah banyak.

## Penyimpanan
IndexedDB `reject`: store `kv` (`master`, `user`, `migrated`) dan `temuan` (keyPath `id`, termasuk foto JPEG maks. 640 px).
Data versi HTML (`localStorage` `rj_*`) disalin sekali bila dibuka di origin yang sama; sumber tidak dihapus.
Master berupa teks: satu baris per entri, kolom dipisah `|`.

## Status
Menunggu SPV → Menunggu Admin → Tervalidasi; keduanya bisa menolak dengan alasan.

## Database (belum terpasang)
`supabase/migrations/0001_init.sql`: `profiles`, `master`, `temuan`, semua dengan RLS. API belum ada.

## Deployment
`npm run build` → `dist/` (statis). Cloudflare Pages: build command `npm run build`, output `dist`; `public/_headers` mengatur cache. PWA butuh HTTPS.
