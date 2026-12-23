CREATE TABLE IF NOT EXISTS counter (id int PRIMARY KEY, rev bigint NOT NULL);
INSERT INTO counter VALUES (1, 0) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS records (
  uid text PRIMARY KEY,
  plant text NOT NULL,
  oleh text NOT NULL,
  status text NOT NULL CHECK (status IN ('Menunggu SPV','Menunggu Admin','Tervalidasi','Ditolak')),
  rev bigint NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS records_rev ON records (rev);
CREATE INDEX IF NOT EXISTS records_plant_rev ON records (plant, rev);
CREATE INDEX IF NOT EXISTS records_oleh_rev ON records (oleh, rev);
CREATE TABLE IF NOT EXISTS photos (uid text PRIMARY KEY REFERENCES records ON DELETE CASCADE, mime text NOT NULL, bytes bytea NOT NULL);
CREATE TABLE IF NOT EXISTS master (id int PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS passwords (nama text PRIMARY KEY, hash text NOT NULL);
