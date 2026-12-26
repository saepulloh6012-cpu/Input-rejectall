# Input-rejectall

Dua versi form tersedia. `web/` (React + TypeScript + Vite, offline, opsional server di `server/`) adalah versi baru; lihat [DEPLOY.md](DEPLOY.md). `form-reject_versi_4.html` adalah versi lama yang tetap berfungsi.

Tes versi baru: `npm ci` di `web/` dan `server/`, `npm test` di `server/` (PostgreSQL dan Redis untuk tes; isinya dihapus), dan `tests/web.py` (petunjuk di dalam file).

Form temuan reject pipa dan fitting per plant. Satu file HTML, tanpa build: buka `form-reject_versi_4.html` di browser.

Peran: PIC (input), SPV (validasi tahap 1), Admin (validasi tahap 2 dan master data), Manager (dashboard).

Pada versi lama, data disimpan di `localStorage` perangkat, tanpa server, login, atau sinkronisasi antar HP. Versi `web/` bisa memakai server di `server/` untuk login dan sinkronisasi.

`Dashboard (1).html` adalah halaman dashboard untuk Google Apps Script; `Code.gs`-nya tidak ada di repo ini. Dibuka langsung di browser, ia menampilkan data contoh.

Tes: `python3 tests/smoke.py` dan `python3 tests/dashboard.py` (butuh Playwright dan Chromium).

Dokumen lain: [ARCHITECTURE.md](ARCHITECTURE.md), [CHANGELOG.md](CHANGELOG.md), [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Sambungan Google Sheet (mode online)

Masuk sebagai **Teknisi** → Setting → salin script ke Google Sheet (Ekstensi → Apps Script) → Deploy → tempel link → Tes dan simpan. Inputan masuk ke sheet `Data`; master dibaca dari `Master` dan `Jenis_defect`.
