# Deploy

Vercel + Supabase (mode online, tanpa server sendiri): ikuti [MIGRASI.md](MIGRASI.md).

## GitHub Pages (mode lokal)

Situs: https://saepulloh6012-cpu.github.io/Input-rejectall/ (form lama: `lama.html`). Isinya berasal dari branch `gh-pages`.

Memperbarui: `cd web && BASE_PATH=/Input-rejectall/ npm run build`, lalu push isi `dist/`, salinan form lama sebagai `lama.html`, dan file kosong `.nojekyll` ke `gh-pages`. Bila situs belum muncul: Settings → Pages → Deploy from a branch → `gh-pages`, `/ (root)`.

## 1. Frontend di Cloudflare Pages

| Setelan | Nilai |
|---|---|
| Root directory | `web` |
| Build command | `npm run build` |
| Output | `dist` |
| `VITE_API_URL` | kosong = mode lokal (tanpa server); `https://api.domain-anda` atau `/api` = mode online |

`web/public/_headers` sudah mengatur cache: aset ber-hash 1 tahun, `index.html` dan `sw.js` selalu dicek ulang. CDN, Brotli, dan HTTP/3 ditangani Cloudflare.

## 2. Backend (mode online)

Di server dengan Docker, buat `.env`:

```
POSTGRES_PASSWORD=ganti-huruf-dan-angka-acak
ADMIN_PASSWORD=minimal-8-karakter
ALLOW_ORIGIN=https://domain-frontend
```

Lalu `docker compose up -d --build`. API mendengarkan di `127.0.0.1:8787`; pasang HTTPS di depannya (Cloudflare Tunnel atau reverse proxy). `ALLOW_ORIGIN` hanya perlu bila domain API berbeda. Cadangkan database (`pg_dump`) secara berkala.

Jangan aktifkan aturan "Cache Everything" di Cloudflare untuk API.

## 3. Pindah dari form lama

Data lama ada di browser masing-masing HP.

- **Form lama dan aplikasi baru di domain yang sama:** data pindah otomatis saat pertama dibuka. Data asli di localStorage tidak dihapus.
- **Form lama dibuka sebagai file atau di domain lain:** di form lama buka Data → Ekspor CSV → **Unduh cadangan (JSON)**, lalu di aplikasi baru buka Data → **Pulihkan dari file cadangan**. Cadangan menimpa master di HP itu.

Mode online:

1. Masuk sebagai `Admin` dengan `ADMIN_PASSWORD` di HP yang master datanya paling lengkap.
2. Tekan **Unggah data lama di HP ini** (juga mengunggah master bila server masih kosong), atau Setting → Simpan.
3. Setting → User: atur kata sandi tiap user.
4. Di HP lain: pulihkan atau biarkan data lama pindah, lalu masuk sebagai Admin dan unggah.
