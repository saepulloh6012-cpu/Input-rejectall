# Arsitektur

Satu file: CSS, markup, dan JavaScript murni di `form-reject_versi_4.html`. Satu-satunya dependensi luar: Google Fonts.

## Penyimpanan (localStorage)

| Kunci | Isi |
|---|---|
| `rj_master2` | Master: PIC, item, warna, rak per plant; defect, kategori, user |
| `rj_data` | Daftar temuan, termasuk foto (JPEG base64, maks. 640 px) |
| `rj_user` | User yang terakhir dipilih |

Master berupa teks: satu baris per entri, kolom dipisah `|`.

## Status temuan

Menunggu SPV → Menunggu Admin → Tervalidasi. SPV atau Admin dapat menolak (status Ditolak, wajib beralasan).

## API dan database

Belum ada.

## Deployment

File statis; bisa ditaruh di hosting statis apa pun.

## Aplikasi web (`web/`, `server/`)

- Data lokal di IndexedDB (`records`, `photos`, `outbox`, `kv`); TanStack Query sebagai cache di memori.
- Tab Dashboard memakai `Dashboard (1).html` (disalin saat build, ditampilkan dalam iframe, membaca IndexedDB). File yang sama tetap bisa dipakai di Apps Script.
- Halaman Data, Setting, Dashboard dimuat terpisah; daftar tampil 30 per muat; foto dibaca saat mendekati layar; pencarian di-debounce 200 ms.
- Foto maks. 640 px, WebP (JPEG bila browser tidak bisa membuat WebP). Server juga menerima AVIF, tetapi aplikasi tidak membuatnya.
- Mode online: perubahan masuk antrian (`outbox`), dikirim saat ada sinyal; yang diambil hanya perubahan sejak `rev` terakhir, tiap 30 detik.
- Server: Node, PostgreSQL, Redis (sesi, batas percobaan sandi, cache). Peran dan plant diperiksa di server.
- Bentrok (status sudah diubah orang lain, master diubah perangkat lain): server menang, pengguna diberi tahu.
