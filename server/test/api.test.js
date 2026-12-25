import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, pgConfig } from '../src/app.js';

test('API: hak akses, alur validasi, sinkron, foto', async t => {
  const app = await createApp({ databaseUrl: process.env.DATABASE_URL, redisUrl: process.env.REDIS_URL, adminPassword: 'rahasia-admin' });
  await app.pool.query('TRUNCATE photos, records, master, kv; DELETE FROM passwords WHERE nama<>\'Admin\'; UPDATE counter SET rev=0');
  await app.redis.flushDb?.();
  await new Promise(r => app.server.listen(0, r));
  t.after(() => app.close());
  const base = `http://localhost:${app.server.address().port}`;
  const call = async (token, method, path, body) => {
    const raw = Buffer.isBuffer(body);
    const res = await fetch(base + path, { method, body: raw ? body : body && JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const type = res.headers.get('content-type') || '';
    return { status: res.status, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  };
  const login = async (nama, password) => (await call(null, 'POST', '/login', { nama, password })).body.token;

  assert.equal((await call(null, 'GET', '/records')).status, 401);
  const admin = await login('Admin', 'rahasia-admin');
  const users = 'Budi|PIC|Plant Cibitung\nSari|PIC|Plant Lemah Abang\nSpvC|SPV|Plant Cibitung\nSpvL|SPV|Plant Lemah Abang';
  const m = { plant: {}, defect: 'Produksi|Basah', users };
  assert.equal((await call(admin, 'PUT', '/master', { master: m, version: 0 })).body.version, 1);
  assert.equal((await call(admin, 'PUT', '/master', { master: m, version: 0 })).status, 409);
  for (const nama of ['Budi', 'Sari', 'SpvC', 'SpvL']) assert.equal((await call(admin, 'POST', '/password', { nama, password: 'sandi-' + nama + '-1' })).status, 200);
  const [budi, sari, spvC, spvL] = await Promise.all(['Budi', 'Sari', 'SpvC', 'SpvL'].map(n => login(n, `sandi-${n}-1`)));
  assert.equal((await call(budi, 'PUT', '/master', { master: m, version: 1 })).status, 403);

  const rec = { uid: 'uid-test-0001', id: 1, tgl: '2026-12-23', asal: 'Produksi', plant: 'Plant Lemah Abang', pic: 'x', jenis: 'Pipa Standart', item: 'A', defect: 'Basah', kategori: 'K', qty: '2', status: 'Tervalidasi' };
  assert.equal((await call(budi, 'POST', '/records', { ...rec, qty: '1.5' })).status, 400);
  assert.equal((await call(budi, 'POST', '/records', rec)).status, 200);
  assert.equal((await call(budi, 'POST', '/records', rec)).status, 200); // kirim ulang tidak menggandakan
  let got = (await call(budi, 'GET', '/records?since=0')).body;
  assert.equal(got.rows.length, 1);
  // server tidak percaya plant, pic, status dari klien
  assert.deepEqual([got.rows[0].plant, got.rows[0].pic, got.rows[0].status], ['Plant Cibitung', 'Budi', 'Menunggu Admin']);
  assert.equal((await call(sari, 'GET', '/records?since=0')).body.rows.length, 0);
  assert.equal((await call(budi, 'GET', `/records?since=${got.rev}`)).body.rows.length, 0);

  const webp = Buffer.from('RIFF\x04\x00\x00\x00WEBPxxxx', 'latin1');
  assert.equal((await call(sari, 'PUT', `/records/${rec.uid}/photo`, webp)).status, 403);
  assert.equal((await call(budi, 'PUT', `/records/${rec.uid}/photo`, Buffer.from('<svg>'))).status, 415);
  assert.equal((await call(budi, 'PUT', `/records/${rec.uid}/photo`, webp)).status, 200);
  assert.deepEqual((await call(spvC, 'GET', `/records/${rec.uid}/photo`)).body, webp);
  assert.equal((await call(spvL, 'GET', `/records/${rec.uid}/photo`)).status, 404);
  got = (await call(spvC, 'GET', `/records?since=${got.rev}`)).body;
  assert.equal(got.rows[0].hasFoto, true);

  const st = `/records/${rec.uid}/status`;
  const ubah = `/records/${rec.uid}`;
  assert.equal((await call(spvL, 'PUT', ubah, { qty: '9' })).status, 403);
  assert.equal((await call(budi, 'PUT', ubah, { qty: '9' })).status, 403);
  assert.equal((await call(spvC, 'PUT', ubah, { qty: '5', plant: 'Plant Lemah Abang' })).status, 200);
  const sesudah = (await call(spvC, 'GET', '/records')).body.rows[0];
  assert.deepEqual([sesudah.qty, sesudah.plant, sesudah.status], ['5', 'Plant Cibitung', 'Menunggu Admin']);
  assert.equal((await call(spvC, 'POST', st, { status: 'Tervalidasi' })).status, 403);
  assert.equal((await call(spvL, 'POST', st, { status: 'Dihapus' })).status, 403);
  assert.equal((await call(budi, 'POST', st, { status: 'Dihapus' })).status, 403);
  assert.equal((await call(admin, 'POST', st, { status: 'Ditolak', alasan: ' ' })).status, 400);
  assert.equal((await call(admin, 'POST', st, { status: 'Tervalidasi' })).status, 200);
  assert.equal((await call(budi, 'GET', `/records?since=${got.rev}`)).body.rows[0].status, 'Tervalidasi');

  assert.equal((await call(spvC, 'POST', st, { status: 'Dihapus' })).status, 200);
  assert.equal((await call(admin, 'PUT', ubah, { qty: '1' })).status, 409);
  assert.equal((await call(budi, 'GET', `/records?since=${got.rev}`)).body.rows[0].status, 'Dihapus');

  // SPV QA hanya melihat asal Produksi dan tidak bisa memvalidasi
  const m2 = (await call(admin, 'GET', '/master')).body;
  const putRes = await call(admin, 'PUT', '/master', { version: m2.version, master: { ...m2.master, users: m2.master.users + '\nQa|SPV QA|Plant Cibitung' } });
  assert.equal(putRes.status, 200);
  assert.equal((await call(admin, 'POST', '/password', { nama: 'Qa', password: 'sandi-Qa-123' })).status, 200);
  const qa = await login('Qa', 'sandi-Qa-123');
  const semua = (await call(admin, 'GET', '/records')).body.rows;
  const lihat = (await call(qa, 'GET', '/records')).body.rows;
  assert.equal(lihat.length, semua.filter(r => r.asal === 'Produksi').length);
  assert.ok(lihat.every(r => r.asal === 'Produksi'));
  if (semua.length) assert.equal((await call(qa, 'POST', `/records/${semua[0].uid}/status`, { status: 'Tervalidasi' })).status, 403);

  // ganti sandi mencabut sesi lama user itu saja
  const budi2 = await login('Budi', 'sandi-Budi-1');
  assert.equal((await call(admin, 'POST', '/password', { nama: 'Budi', password: 'sandi-Budi-1' })).status, 200);
  for (const t of [budi, budi2]) assert.equal((await call(t, 'GET', '/records')).status, 401);
  assert.equal((await call(spvC, 'GET', '/records')).status, 200);
  const own = 'rahasia-admin';
  assert.equal((await call(admin, 'POST', '/password', { nama: 'Admin', password: own })).status, 200);
  assert.equal((await call(admin, 'GET', '/records')).status, 200);

  // ganti sandi sendiri: perlu sandi lama, sesi lain dicabut, sesi ini tetap
  const [s1, s2] = [await login('SpvL', 'sandi-SpvL-1'), await login('SpvL', 'sandi-SpvL-1')];
  assert.equal((await call(s1, 'POST', '/password/saya', { lama: 'salah', baru: 'sandi-baru-99' })).status, 400);
  assert.equal((await call(s1, 'POST', '/password/saya', { lama: 'sandi-SpvL-1', baru: 'pendek' })).status, 400);
  assert.equal((await call(s1, 'POST', '/password/saya', { lama: 'sandi-SpvL-1', baru: 'sandi-baru-99' })).status, 200);
  assert.equal((await call(s1, 'GET', '/records')).status, 200);
  assert.equal((await call(s2, 'GET', '/records')).status, 401);
  assert.ok(await login('SpvL', 'sandi-baru-99'));
  assert.equal((await call(spvC, 'GET', '/akun')).status, 403);
  assert.ok((await call(admin, 'GET', '/akun')).body.nama.includes('Sari'));

  // user yang dihapus kehilangan akses; percobaan sandi dibatasi
  await call(admin, 'PUT', '/master', { master: { ...m, users: users.replace('Sari|PIC|Plant Lemah Abang\n', '') }, version: (await call(admin, 'GET', '/master')).body.version });
  assert.equal((await call(sari, 'GET', '/records')).status, 401);
  assert.ok(!(await call(admin, 'GET', '/akun')).body.nama.includes('Sari'));
  for (let i = 0; i < 10; i++) await login('Budi', 'salah');
  assert.equal((await call(null, 'POST', '/login', { nama: 'Budi', password: 'sandi-Budi-1' })).status, 429);
});

test('Supabase: TLS aktif dan tabel tertutup untuk peran lain', async () => {
  const c = pgConfig('postgres://u:p@aws-0-x.pooler.supabase.com:6543/postgres?sslmode=require', '');
  assert.deepEqual(c.ssl, { rejectUnauthorized: false });
  assert.ok(!c.connectionString.includes('sslmode'));
  assert.equal(pgConfig('postgres://u:p@localhost/db').ssl, undefined);
  const pg = (await import('pg')).default;
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const q = await db.query("SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND NOT relrowsecurity");
  await db.end();
  assert.deepEqual(q.rows, []);
});

test('view rekap_temuan sama dengan kolom sheet', async () => {
  const pg = (await import('pg')).default;
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../../web/src/domain.ts', import.meta.url), 'utf8');
  const sheet = [...src.match(/export const SHEET = \[(.*)\];/)[1].matchAll(/'([^']*)'/g)].map(x => x[1]);
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    await c.query('BEGIN');
    await c.query(`INSERT INTO records VALUES ('abcd1234-ef', 'Plant Cibitung', 'x', 'Menunggu SPV', 0, $1)`,
      [{ tgl: '2026-12-23', jenis: 'Pipa Retail', qty: '2', tonase: '0,00632', harga: '10.000', total: '20.000' }]);
    const q = await c.query(`SELECT * FROM rekap_temuan WHERE "ID_Temuan" = 'Pipa Retail-abcd1234'`);
    assert.deepEqual(q.fields.map(f => f.name), sheet);
    const r = q.rows[0];
    assert.deepEqual([r.Week, r['Tanggal temuan'], r.Uom, +r.Berat, +r['Total Berat'], +r['Total Harga']], ['Minggu Keempat (Week 4)', '12/23/2026', 'BTG', 3.16, 6.32, 20000]);
    // week Senin-Sabtu: 1 November 2026 hari Minggu, Senin 2 November tetap Week 1
    for (const [tgl, n] of [['2026-11-01', 1], ['2026-11-02', 1], ['2026-11-07', 1], ['2026-11-09', 2]]) {
      await c.query(`UPDATE records SET data = jsonb_set(data, '{tgl}', to_jsonb($1::text)) WHERE uid = 'abcd1234-ef'`, [tgl]);
      assert.match((await c.query(`SELECT "Week" FROM rekap_temuan WHERE "ID_Temuan" = 'Pipa Retail-abcd1234'`)).rows[0].Week, new RegExp(`Week ${n}`), tgl);
    }
  } finally {
    await c.query('ROLLBACK');
    await c.end();
  }
});
