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
