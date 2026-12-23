# Input-rejectall

Form temuan reject pipa dan fitting per plant. Satu file HTML, tanpa build: buka `form-reject_versi_4.html` di browser.

Peran: PIC (input), SPV (validasi tahap 1), Admin (validasi tahap 2 dan master data), Manager (dashboard).

Data disimpan di `localStorage` perangkat. Belum ada server, login, atau sinkronisasi antar HP.

`Dashboard (1).html` adalah halaman dashboard untuk Google Apps Script; `Code.gs`-nya tidak ada di repo ini. Dibuka langsung di browser, ia menampilkan data contoh.

Tes: `python3 tests/smoke.py` dan `python3 tests/dashboard.py` (butuh Playwright dan Chromium).

Dokumen lain: [ARCHITECTURE.md](ARCHITECTURE.md), [CHANGELOG.md](CHANGELOG.md), [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).
