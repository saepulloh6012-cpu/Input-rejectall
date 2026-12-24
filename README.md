# Input-rejectall

PWA input temuan reject pipa dan fitting per plant (React, TypeScript, Vite, TanStack Query, IndexedDB).

```bash
npm install
npm run dev       # pengembangan
npm test          # unit
npm run test:db   # RLS PostgreSQL (PGlite)
npm run build && npm run test:e2e   # butuh Python Playwright + Chromium
```

Peran: PIC (input), SPV (validasi 1), Admin (validasi 2, master), Manager (dashboard).
Data hanya di perangkat; belum ada login atau sinkronisasi.

`form-reject_versi_4.html` adalah versi lama, disimpan sebagai cadangan (tes: `python3 tests/smoke.py`).

Lanjutkan dari [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) dan [ARCHITECTURE.md](ARCHITECTURE.md).
