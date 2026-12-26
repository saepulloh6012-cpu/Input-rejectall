# Pindah ke Vercel + Supabase

**Google Sheet:** setelah aplikasi online, sambungkan lewat akun **Teknisi** (Setting → Salin script → tempel link). `DRIVE_SCRIPT_URL` dan `DRIVE_SECRET` di bawah tidak wajib.

**Cara termudah:** buka [halaman Siapkan migrasi](https://saepulloh6012-cpu.github.io/Input-rejectall/siapkan.html). Kunci, `Code.gs`, dan semua variabel Vercel dibuat otomatis. Langkah manualnya ada di bawah.

Vercel menjalankan web dan API (`api/index.js`), Supabase menyimpan data, dan Google Drive menyimpan foto. Redis tidak diperlukan. Tabel dibuat otomatis, jadi tidak ada SQL yang perlu dijalankan. Semua langkah bisa dari browser HP.

## 0. Sebelum mulai: cadangkan data

Data sekarang tersimpan di HP masing-masing, pada alamat `github.io`. Alamat Vercel berbeda, jadi data **tidak pindah sendiri**.

Di setiap HP yang punya data: buka aplikasi lama → **Data** → **Cadangkan dan pulihkan data** → **Unduh cadangan**. Simpan file `cadangan-reject.json`. Jangan hapus data browser sebelum langkah 4 selesai dan sudah dicek.

## 1. Supabase

1. Buat project di https://supabase.com, region **Southeast Asia (Singapore)**.
2. Buat kata sandi database yang panjang, **hanya huruf dan angka** (simbol akan merusak URL koneksi).
3. Buka **Connect** → **Transaction pooler** (port `6543`), salin URL-nya, ganti `[YOUR-PASSWORD]` dengan kata sandi tadi.

## Google Drive (foto)

1. Buka https://script.google.com → **New project** (di HP, pakai mode "Situs desktop").
2. Hapus isi `Code.gs`, tempel seluruh isi [`apps-script/Code.gs`](apps-script/Code.gs).
3. Ganti `GANTI-DENGAN-KUNCI-ACAK` dengan kunci acak sendiri (minimal 16 huruf/angka), lalu **Save**.
4. Pilih fungsi `siapkan` → **Run** → izinkan akses Drive. Google memberi peringatan "unverified app" karena skrip buatan sendiri: **Advanced** → **Go to (nama project)**.
5. **Deploy** → **New deployment** → jenis **Web app**; Execute as **Me**; Who has access **Anyone** → **Deploy**.
6. Salin **Web app URL** (berakhir `/exec`).

"Anyone" diperlukan agar server Vercel bisa mengirim; tanpa kunci yang benar permintaan ditolak. File foto tetap privat di folder **Foto Reject**. Jika `Code.gs` diubah, buat versi baru lewat **Manage deployments** → Edit → **New version** supaya URL tidak berganti.

## 2. Vercel

1. Di https://vercel.com/new, impor repo `Input-rejectall`. Biarkan Root Directory dan setelan build apa adanya (diatur `vercel.json`).
2. Isi **Environment Variables**:

| Nama | Isi |
|---|---|
| `DATABASE_URL` | URL dari Supabase (langkah 1.3) |
| `ADMIN_PASSWORD` | kata sandi Admin, minimal 8 karakter |
| `DRIVE_SCRIPT_URL` | Web app URL dari Apps Script |
| `DRIVE_SECRET` | kunci yang sama dengan `KUNCI` di `Code.gs` |

Tanpa dua variabel `DRIVE_…`, foto disimpan di database Supabase.

3. **Deploy**.
4. Cek `https://<nama-project>.vercel.app/api/health` — harus tampil `{"ok":true,"foto":"google-drive"}`. Uji sambungan Drive: tambahkan `?cek=drive` di akhir alamat itu.

Tanpa `DATABASE_URL`, build menghasilkan mode lokal (seperti github.io). Setelah menambah atau mengubah variabel, lakukan **Redeploy**.

Opsional: `ADMIN_USER` (bawaan `Admin`), `DATABASE_CA` (isi sertifikat CA dari Supabase → Database Settings → SSL, agar sertifikat server diperiksa), `REDIS_URL`.

## 3. Masuk pertama kali

Buka alamat Vercel di HP yang datanya paling lengkap, masuk sebagai `Admin`.

Cara lain untuk `DATABASE_URL`: pasang integrasi Supabase di Vercel; variabel `POSTGRES_URL` yang dibuatnya juga dibaca.

Layar Masuk menampilkan **Server tersambung** bila Vercel dan Supabase sudah terhubung.

Lupa sandi Admin: di Supabase SQL Editor jalankan `DELETE FROM passwords WHERE nama='Admin';`, lalu Redeploy di Vercel (sandi kembali ke `ADMIN_PASSWORD`).

## 4. Pindahkan data

1. **Data** → **Cadangkan dan pulihkan data** → pilih `cadangan-reject.json`.
2. Tekan **Unggah data lama di HP ini**. Master ikut terunggah bila server masih kosong.
3. **Setting** → User: atur kata sandi tiap user.
4. Ulangi 4.1–4.2 untuk cadangan dari HP lain (masuk sebagai Admin). Temuan yang sama tidak menjadi ganda.

Mulai dari cadangan dengan master paling lengkap: pada server yang masih kosong, master dari HP pertama yang dipakai.

## Melihat data di Supabase

SQL Editor: `SELECT * FROM rekap_temuan;` (susunan kolom sama dengan sheet). Semua tabel memakai Row Level Security tanpa policy, jadi tidak bisa dibaca lewat API publik Supabase. Jangan menambahkan policy untuk `anon`.

## Batas paket gratis

- Vercel Hobby hanya untuk penggunaan **pribadi atau non-komersial** ([Terms](https://vercel.com/terms), bagian Hobby Plan). Untuk dipakai pabrik/perusahaan, pakai paket Pro.
- Project Supabase gratis [dijeda setelah 7 hari sepi aktivitas](https://supabase.com/docs/guides/platform/free-project-pausing); buka dashboard lalu **Resume project**.
- Foto di Google Drive memakai kuota Drive akun Anda, bukan kuota database. Jangan hapus atau pindahkan file di folder **Foto Reject**.
