import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, kelompok, kelompokSql, pgConfig } from '../src/app.js';

test('API: hak akses, alur validasi, sinkron, foto', async t => {
  const app = await createApp({ databaseUrl: process.env.DATABASE_URL, redisUrl: process.env.REDIS_URL, adminPassword: 'rahasia-admin' });
  await app.pool.query('TRUNCATE photos, records, master, kv, config; DELETE FROM passwords WHERE nama<>\'Admin\'; UPDATE counter SET rev=0');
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

test('foto di Google Drive lewat Apps Script', async t => {
  const http = await import('node:http');
  const vm = await import('node:vm');
  const { readFile } = await import('node:fs/promises');
  // Code.gs asli dijalankan dengan DriveApp tiruan
  const files = new Map();
  const iter = a => ({ i: 0, hasNext() { return this.i < a.length; }, next() { return a[this.i++]; } });
  const folder = { getId: () => 'F', getName: () => 'Foto Reject', getFilesByName: n => iter([...files.values()].filter(f => f.name === n)),
    createFile: blob => { const id = 'd' + (files.size + 1); const f = { ...blob, getId: () => id, getParents: () => iter([folder]), getBlob: () => ({ getBytes: () => blob.bytes }) }; files.set(id, f); return f; } };
  const luar = { getParents: () => iter([]) };
  // SpreadsheetApp tiruan: tiap sheet adalah larik dua dimensi
  const sheets = new Map();
  const sheet = d => ({
    getLastRow: () => d.length, getLastColumn: () => d[0]?.length || 0, deleteRow: n => d.splice(n - 1, 1),
    getDataRange: () => ({ getValues: () => d }),
    getRange: (r, c, nr, nc) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => d[r - 1 + i]?.[c - 1 + j] ?? '')),
      getFormulas: () => Array.from({ length: nr }, () => Array(nc).fill('')),
      setValues: v => v.forEach((baris, i) => { d[r - 1 + i] ??= []; baris.forEach((x, j) => { d[r - 1 + i][c - 1 + j] = x; }); }),
    }),
  });
  const buku = { getName: () => 'Rekap', getSheetByName: n => sheets.has(n) ? sheet(sheets.get(n)) : null, insertSheet: n => { sheets.set(n, []); return sheet(sheets.get(n)); } };
  const gs = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => buku },
    DriveApp: { getFoldersByName: () => iter([folder]), createFolder: () => folder, getFileById: id => files.get(id) || luar },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { base64Decode: s => Buffer.from(s, 'base64'), base64Encode: b => Buffer.from(b).toString('base64'), newBlob: (bytes, mime, name) => ({ bytes, mime, name }) },
    ContentService: { MimeType: {}, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
  });
  const kunci = 'kunci-uji-1234567890';
  vm.runInContext((await readFile(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8')).replace('GANTI-DENGAN-KUNCI-ACAK', kunci), gs);
  let mati = false;
  const script = http.createServer(async (req, res) => {
    let isi = '';
    for await (const c of req) isi += c;
    if (mati) return res.writeHead(500).end('<html>error</html>');
    res.end(gs.doPost({ postData: { contents: isi } }).s);
  });
  await new Promise(r => script.listen(0, r));
  const app = await createApp({ databaseUrl: process.env.DATABASE_URL, redisUrl: process.env.REDIS_URL, adminPassword: 'rahasia-admin', driveUrl: `http://localhost:${script.address().port}`, driveKey: kunci });
  await app.pool.query('TRUNCATE photos, records, master, kv, config; DELETE FROM passwords WHERE nama<>\'Admin\'');
  await app.redis.flushDb?.();
  await new Promise(r => app.server.listen(0, r));
  t.after(async () => { script.close(); await app.close(); });
  const base = `http://localhost:${app.server.address().port}`;
  const token = (await (await fetch(base + '/login', { method: 'POST', body: JSON.stringify({ nama: 'Admin', password: 'rahasia-admin' }) })).json()).token;
  const call = (method, path, body) => fetch(base + path, { method, body, headers: { Authorization: `Bearer ${token}` } });
  await call('POST', '/import', JSON.stringify({ uid: 'uid-drive-001', tgl: '2026-12-25', asal: 'Produksi', plant: 'Plant Cibitung', pic: 'x', jenis: 'Pipa Standart', item: 'A', defect: 'Basah', kategori: 'K', qty: '1', status: 'Menunggu Admin' }));
  const webp = Buffer.from('RIFF\x04\x00\x00\x00WEBPxxxx', 'latin1');

  assert.deepEqual(await (await call('GET', '/health?cek=drive')).json(), { ok: true, foto: 'google-drive' });
  mati = true;
  assert.equal((await call('PUT', '/records/uid-drive-001/photo', webp)).status, 424);
  mati = false;
  assert.equal((await call('PUT', '/records/uid-drive-001/photo', webp)).status, 200);
  assert.equal((await call('PUT', '/records/uid-drive-001/photo', webp)).status, 200); // kirim ulang
  assert.equal(files.size, 1);
  const row = (await app.pool.query('SELECT bytes, drive_id FROM photos')).rows[0];
  assert.deepEqual([row.bytes, row.drive_id], [null, 'd1']);
  assert.deepEqual(Buffer.from(await (await call('GET', '/records/uid-drive-001/photo')).arrayBuffer()), webp);
  assert.equal((await app.pool.query('SELECT "Gambar Pipa Reject" AS g FROM rekap_temuan')).rows[0].g, 'https://drive.google.com/file/d/d1/view');
  // inputan tertulis satu baris di sheet Data, link foto ikut diperbarui
  const data = sheets.get('Data');
  const sel = k => data[1][data[0].indexOf(k)];
  assert.deepEqual([data.length, data[0].length, sel('Nama Item'), sel('Gambar Pipa Reject')], [2, 28, 'A', 'https://drive.google.com/file/d/d1/view']);
  assert.equal(sel('Tanggal temuan').getFullYear(), 2026);
  const tanya = o => JSON.parse(gs.doPost({ postData: { contents: JSON.stringify(o) } }).s);
  const tulis = (baris, hapus) => tanya({ kunci, aksi: 'tulis', kepala: ['ID_Temuan', 'Nama Item', 'Scan'], baris, hapus });
  // kolom tambahan milik pengguna tidak tersentuh, teks tidak menjadi rumus
  data[0].push('Catatan'); data[1][28] = 'punya saya';
  tulis([[sel('ID_Temuan'), '=1+1', '00012'], ['X-1', 'B', '']]);
  assert.deepEqual([data.length, sel('Nama Item'), sel('Scan'), data[1][28]], [3, "'=1+1", "'00012", 'punya saya']);
  tulis([], ['X-1']);
  assert.equal(data.length, 2);
  // file di luar folder foto dan kunci salah ditolak
  assert.ok(tanya({ kunci, aksi: 'ambil', id: 'lain' }).error);
  assert.equal(tanya({ kunci: 'salah', aksi: 'cek' }).error, 'Kunci salah');
});

test('pesan kesalahan menunjuk setelan yang salah', async () => {
  const { petunjuk } = await import('../../api/index.js');
  const env = { DATABASE_URL: 'x', ADMIN_PASSWORD: 'rahasia-admin' };
  assert.match(petunjuk({}, {}), /DATABASE_URL belum/);
  assert.match(petunjuk({}, { DATABASE_URL: 'x' }), /ADMIN_PASSWORD/);
  assert.match(petunjuk({ code: '28P01' }, env), /Kata sandi database/);
  assert.match(petunjuk({ code: 'ETIMEDOUT' }, env), /6543/);
  assert.doesNotMatch(petunjuk(new Error('bocor-rahasia'), env), /bocor/);
});

test('SPV per bagian hanya melihat dan mengubah bagiannya', async t => {
  const pg = (await import('pg')).default;
  const app = await createApp({ databaseUrl: process.env.DATABASE_URL, redisUrl: process.env.REDIS_URL, adminPassword: 'rahasia-admin' });
  await app.pool.query('TRUNCATE photos, records, master, kv, config; DELETE FROM passwords WHERE nama<>\'Admin\'');
  await app.redis.flushDb?.();
  await new Promise(r => app.server.listen(0, r));
  t.after(() => app.close());
  const base = `http://localhost:${app.server.address().port}`;
  const call = async (token, method, path, body) => {
    const res = await fetch(base + path, { method, body: body && JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {} });
    return { status: res.status, body: await res.json() };
  };
  const login = async (nama, password) => (await call(null, 'POST', '/login', { nama, password })).body;
  const admin = (await login('Admin', 'rahasia-admin')).token;
  const users = 'SpvPipa|SPV|Plant Cibitung|Pipa Standart, Pipa Project\nSpvFit|SPV|Plant Cibitung|Fitting\nSpvSemua|SPV|Plant Cibitung';
  await call(admin, 'PUT', '/master', { master: { plant: {}, defect: 'Produksi|Basah', users }, version: 0 });
  const contoh = [['Pipa Standart', 'A'], ['HDPE', 'B'], ['Kelox', 'PIPE MULTILAYER 16mm'], ['Kelox', 'KELOX PROTEC UNION'], ['Fitting PPR', 'C'], ['PPSU', 'SOCKET PPSU']];
  for (const [i, [jenis, item]] of contoh.entries())
    await call(admin, 'POST', '/import', { uid: 'uid-bagian-' + i, tgl: '2026-12-25', asal: 'Produksi', plant: 'Plant Cibitung', pic: 'x', jenis, item, defect: 'Basah', kategori: 'K', qty: '1', status: 'Menunggu Admin' });
  const masuk = {};
  for (const n of ['SpvPipa', 'SpvFit', 'SpvSemua']) { await call(admin, 'POST', '/password', { nama: n, password: 'sandi-uji-123' }); masuk[n] = await login(n, 'sandi-uji-123'); }
  assert.deepEqual(masuk.SpvFit.bagian, ['Fitting']);
  const lihat = async n => (await call(masuk[n].token, 'GET', '/records')).body.rows.map(r => r.uid.slice(-1)).sort().join('');
  assert.equal(await lihat('SpvPipa'), '012');
  assert.equal(await lihat('SpvFit'), '345');
  assert.equal(await lihat('SpvSemua'), '012345');
  assert.equal((await call(masuk.SpvPipa.token, 'PUT', '/records/uid-bagian-3', { qty: '2' })).status, 403);
  assert.equal((await call(masuk.SpvFit.token, 'PUT', '/records/uid-bagian-3', { qty: '2' })).status, 200);
  assert.equal((await call(masuk.SpvFit.token, 'POST', '/records/uid-bagian-0/status', { status: 'Dihapus' })).status, 403);
  // aturan di SQL sama dengan di JavaScript
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const katalog = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../../web/src/katalog.json', import.meta.url), 'utf8'));
  const semua = katalog.item.map(r => [r[0], r[2]]);
  const q = await db.query(`SELECT ${kelompokSql('j', 'i')} AS k FROM unnest($1::text[], $2::text[]) WITH ORDINALITY AS t(j, i, n) ORDER BY n`, [semua.map(x => x[0]), semua.map(x => x[1])]);
  await db.end();
  assert.deepEqual(q.rows.map(r => r.k), semua.map(x => kelompok(...x)));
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
      [{ tgl: '2026-12-23', jenis: 'Pipa Standart', qty: '2', tonase: '0,00632', harga: '10.000', total: '20.000' }]);
    const q = await c.query(`SELECT * FROM rekap_temuan WHERE "ID_Temuan" = 'Pipa Standart-abcd1234'`);
    assert.deepEqual(q.fields.map(f => f.name), sheet);
    const r = q.rows[0];
    assert.deepEqual([r.Week, r['Tanggal temuan'], r.Uom, +r.Berat, +r['Total Berat'], +r['Total Harga']], ['Minggu Keempat (Week 4)', '12/23/2026', 'BTG', 3.16, 6.32, 20000]);
    // week Senin-Sabtu: 1 November 2026 hari Minggu, Senin 2 November tetap Week 1
    for (const [tgl, n] of [['2026-11-01', 1], ['2026-11-02', 1], ['2026-11-07', 1], ['2026-11-09', 2]]) {
      await c.query(`UPDATE records SET data = jsonb_set(data, '{tgl}', to_jsonb($1::text)) WHERE uid = 'abcd1234-ef'`, [tgl]);
      assert.match((await c.query(`SELECT "Week" FROM rekap_temuan WHERE "ID_Temuan" = 'Pipa Standart-abcd1234'`)).rows[0].Week, new RegExp(`Week ${n}`), tgl);
    }
  } finally {
    await c.query('ROLLBACK');
    await c.end();
  }
});

test('Teknisi: link Apps Script disimpan di database, inputan tertulis ke sheet', async t => {
  const http = await import('node:http');
  const terima = [];
  let mati = false;
  const gs = http.createServer(async (req, res) => {
    let s = ''; for await (const c of req) s += c;
    const b = JSON.parse(s); terima.push(b);
    const out = mati ? { error: 'mati' }
      : b.aksi === 'cek' ? { ok: true, sheet: 'Rekap' }
        : b.aksi === 'master' ? { master: [['Jenis item'], ['Lok']], defect: [] }
          : b.aksi === 'simpan' ? { id: 'file-1' } : { ok: true };
    res.end(JSON.stringify(out));
  });
  await new Promise(r => gs.listen(0, r));
  const gsUrl = `http://localhost:${gs.address().port}/exec`;
  const app = await createApp({ databaseUrl: process.env.DATABASE_URL, adminPassword: 'rahasia-admin', polaScript: /^http:\/\/localhost:\d+\/exec$/ });
  await app.pool.query("TRUNCATE photos, records, master, kv, config; DELETE FROM passwords WHERE nama<>'Admin'");
  await new Promise(r => app.server.listen(0, r));
  t.after(async () => { await app.close(); gs.close(); });
  const base = `http://localhost:${app.server.address().port}`;
  const call = async (token, method, path, body) => {
    const res = await fetch(base + path, { method, body: body && JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {} });
    return { status: res.status, body: await res.json() };
  };
  const login = async (nama, password) => (await call(null, 'POST', '/login', { nama, password })).body.token;

  const admin = await login('Admin', 'rahasia-admin');
  const master = { plant: {}, defect: 'Produksi|Basah', users: 'Budi|PIC|Plant Cibitung' };
  await call(admin, 'PUT', '/master', { master, version: 0 });
  for (const nama of ['Budi', 'Teknisi']) assert.equal((await call(admin, 'POST', '/password', { nama, password: 'sandi-' + nama + '-1' })).status, 200);
  const [budi, tek] = await Promise.all(['Budi', 'Teknisi'].map(n => login(n, `sandi-${n}-1`)));
  // menyimpan master tidak membuang sandi Teknisi
  await call(admin, 'PUT', '/master', { master, version: 1 });
  assert.equal((await call(tek, 'GET', '/akun')).body.nama.includes('Teknisi'), true);
  assert.equal((await call(admin, 'GET', '/teknis')).status, 403);
  assert.equal((await call(budi, 'PUT', '/teknis', { url: gsUrl })).status, 403);

  const rec = { uid: 'abcd1234-0000-0001', id: Date.now(), tgl: '2026-12-26', asal: 'Produksi', jenis: 'Pipa Standart', item: '=1+1', defect: 'Basah', kategori: 'K', qty: '2', harga: '1.500', total: '3.000', tonase: '0,01' };
  assert.equal((await call(budi, 'POST', '/records', rec)).status, 200); // belum ada link: tetap tersimpan
  let info = (await call(tek, 'GET', '/teknis')).body;
  assert.deepEqual([info.url, info.menunggu, info.kunci.length >= 16], ['', 1, true]);
  assert.equal((await call(tek, 'PUT', '/teknis', { url: 'http://jahat.example/exec' })).status, 400);
  assert.equal((await call(tek, 'PUT', '/teknis', { url: gsUrl })).body.sheet, 'Rekap');
  assert.equal(terima.at(-1).kunci, info.kunci);
  assert.deepEqual((await call(tek, 'POST', '/teknis/kirim')).body, { terkirim: 1, sisa: 0 });
  const tulis = terima.at(-1);
  const sel = k => tulis.baris[0][tulis.kepala.indexOf(k)];
  assert.deepEqual([tulis.kepala.length, sel('Nama Item'), sel('Harga'), sel('Total Harga'), sel('ID_Temuan')], [28, '=1+1', 1500, 3000, 'Pipa Standart-abcd1234']);

  // script mati: input tetap diterima, menunggu, lalu terkirim saat hidup lagi
  mati = true;
  assert.equal((await call(budi, 'POST', '/records', { ...rec, uid: 'efgh5678-0000-0002' })).status, 200);
  assert.equal((await call(tek, 'GET', '/teknis')).body.menunggu, 1);
  mati = false;
  assert.equal((await call(tek, 'POST', '/records/abcd1234-0000-0001/status', { status: 'Dihapus' })).status, 200);
  assert.deepEqual(terima.at(-1).hapus, ['Pipa Standart-abcd1234']);
  assert.equal(terima.at(-1).baris.length, 1);
  assert.equal((await call(tek, 'GET', '/teknis')).body.menunggu, 0);
  assert.deepEqual((await call(tek, 'GET', '/teknis/master')).body.item, [['Jenis item'], ['Lok']]);
});
