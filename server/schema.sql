CREATE TABLE IF NOT EXISTS counter (id int PRIMARY KEY, rev bigint NOT NULL);
INSERT INTO counter VALUES (1, 0) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS records (
  uid text PRIMARY KEY,
  plant text NOT NULL,
  oleh text NOT NULL,
  status text NOT NULL CHECK (status IN ('Menunggu SPV','Menunggu Admin','Tervalidasi','Ditolak','Dihapus')),
  rev bigint NOT NULL,
  data jsonb NOT NULL
);
-- database yang sudah ada: perbarui daftar status
ALTER TABLE records DROP CONSTRAINT IF EXISTS records_status_check;
ALTER TABLE records ADD CONSTRAINT records_status_check CHECK (status IN ('Menunggu SPV','Menunggu Admin','Tervalidasi','Ditolak','Dihapus'));
CREATE INDEX IF NOT EXISTS records_rev ON records (rev);
CREATE INDEX IF NOT EXISTS records_plant_rev ON records (plant, rev);
CREATE INDEX IF NOT EXISTS records_oleh_rev ON records (oleh, rev);
CREATE TABLE IF NOT EXISTS photos (uid text PRIMARY KEY REFERENCES records ON DELETE CASCADE, mime text NOT NULL, bytes bytea NOT NULL);
-- foto di Google Drive: bytes kosong, drive_id terisi
ALTER TABLE photos ADD COLUMN IF NOT EXISTS drive_id text;
ALTER TABLE photos ALTER COLUMN bytes DROP NOT NULL;
CREATE TABLE IF NOT EXISTS master (id int PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS passwords (nama text PRIMARY KEY, hash text NOT NULL);
-- sesi login bila tidak memakai Redis
CREATE TABLE IF NOT EXISTS kv (k text NOT NULL, m text NOT NULL DEFAULT '', v text NOT NULL, expires_at timestamptz, PRIMARY KEY (k, m));

-- pengaturan teknis (link dan kunci Apps Script): hanya dibaca server
CREATE TABLE IF NOT EXISTS config (k text PRIMARY KEY, v jsonb NOT NULL);
-- rev terakhir yang sudah tertulis di Google Sheet; rev > sheet_rev = masih menunggu
ALTER TABLE records ADD COLUMN IF NOT EXISTS sheet_rev bigint NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS records_belum_sheet ON records (rev) WHERE rev > sheet_rev;

-- Supabase membuka schema public lewat API publiknya. RLS tanpa policy menutup akses itu;
-- server ini tetap bisa karena tersambung sebagai pemilik tabel.
ALTER TABLE counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE records ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE master ENABLE ROW LEVEL SECURITY;
ALTER TABLE passwords ENABLE ROW LEVEL SECURITY;
ALTER TABLE kv ENABLE ROW LEVEL SECURITY;
ALTER TABLE config ENABLE ROW LEVEL SECURITY;

-- Susunan kolom sheet rekap (sama dengan SHEET di web/src/domain.ts). Hanya baca: SELECT * FROM rekap_temuan;
CREATE OR REPLACE VIEW rekap_temuan WITH (security_invoker = true) AS
WITH r AS (
  SELECT uid, plant, data,
    CASE WHEN data->>'tgl' ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' THEN data->>'tgl' END AS tgl,
    CASE WHEN data->>'qty' ~ '^\d{1,9}$' THEN NULLIF((data->>'qty')::numeric, 0) END AS qty,
    -- angka tersimpan dalam format Indonesia: 1.234,5
    CASE WHEN data->>'tonase' ~ '^[0-9.]{1,15}(,\d{1,9})?$' AND replace(data->>'tonase', '.', '') ~ '^\d+(,\d+)?$'
         THEN replace(replace(data->>'tonase', '.', ''), ',', '.')::numeric * 1000 END AS kg,
    CASE WHEN data->>'harga' ~ '^[0-9.]{1,15}$' THEN NULLIF(replace(data->>'harga', '.', ''), '')::numeric END AS harga,
    CASE WHEN data->>'total' ~ '^[0-9.]{1,18}$' THEN NULLIF(replace(data->>'total', '.', ''), '')::numeric END AS total,
    (SELECT COALESCE('https://drive.google.com/file/d/' || p.drive_id || '/view', 'Ada foto') FROM photos p WHERE p.uid = records.uid) AS foto
  FROM records
  WHERE status <> 'Dihapus'
)
SELECT
  CASE WHEN data->>'id' ~ '^\d{12,14}$' THEN to_char(to_timestamp((data->>'id')::bigint / 1000.0) AT TIME ZONE 'Asia/Jakarta', 'MM/DD/YYYY') END AS "Timestamp",
  'Minggu ' || (ARRAY['Pertama','Kedua','Ketiga','Keempat','Kelima','Keenam'])[w.n] || ' (Week ' || w.n || ')' AS "Week",
  plant AS "Lokasi temuan", data->>'asalplant' AS "Asal Plant",
  substr(tgl, 6, 2) || '/' || substr(tgl, 9, 2) || '/' || substr(tgl, 1, 4) AS "Tanggal temuan",
  data->>'pic' AS "Nama yang menemukan", data->>'jenis' AS "Jenis item",
  CASE WHEN data->>'jenis' LIKE 'Fitting%' THEN 'BX' ELSE 'BTG' END AS "Uom",
  data->>'scan' AS "Scan", COALESCE(NULLIF(data->>'boxid', ''), '0') AS "Box Id", data->>'artikel' AS "Article", data->>'item' AS "Nama Item",
  round(kg / qty, 3) AS "Berat", round(kg, 3) AS "Total Berat",
  data->>'asal' AS "Asal reject", data->>'defect' AS "Jenis defect", data->>'kategori' AS "category defect",
  qty AS "Jumlah Pipa Reject", data->>'rak' AS "Asal Rak", data->>'tumpak' AS "Nomor Tumpak",
  foto AS "Gambar Pipa Reject", data->>'warna' AS "Warna Coretan",
  harga AS "Harga", COALESCE(total, 0) AS "Total Harga", data->>'nosj' AS "No. SJ",
  regexp_replace(data->>'tglkirim', '^(\d{4})-(\d\d)-(\d\d)$', '\2/\3/\1') AS "Tgl Pengiriman",
  regexp_replace(data->>'tglsampai', '^(\d{4})-(\d\d)-(\d\d)$', '\2/\3/\1') AS "Tgl Sampai",
  (data->>'jenis') || '-' || left(replace(uid, '-', ''), 8) AS "ID_Temuan"
FROM r
LEFT JOIN LATERAL (SELECT greatest(1, ceil((substr(r.tgl, 9, 2)::int + extract(dow FROM (substr(r.tgl, 1, 8) || '01')::date) - 1) / 7.0))::int AS n) w ON true;
