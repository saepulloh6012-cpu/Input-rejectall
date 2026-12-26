import http from 'node:http';
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { promisify } from 'node:util';
import pg from 'pg';
import { createClient } from 'redis';
import { pgStore } from './store.js';
import { kirimSheet } from './sheet.js';

const scrypt = promisify(scryptCb);
const PAGE = 500;
/** Satu akun tetap untuk perbaikan, pemeliharaan, dan pengaturan teknis. Sandinya diatur Admin. */
const TEKNISI = 'Teknisi';
const kelola = u => u.peran === 'Admin' || u.peran === TEKNISI;
const SCRIPT_URL = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;
const TTL = 60 * 60 * 24 * 7;
const FIELDS = ['tgl', 'asal', 'plant', 'pic', 'jenis', 'scan', 'boxid', 'artikel', 'item', 'defect', 'kategori', 'qty', 'harga', 'total', 'tonase', 'rak', 'tumpak', 'warna', 'asalplant', 'nosj', 'tglkirim', 'tglsampai'];
const STATUS = ['Menunggu SPV', 'Menunggu Admin', 'Tervalidasi', 'Ditolak', 'Dihapus'];

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const need = (ok, status, msg) => { if (!ok) throw new Fail(status, msg); };
const text = (v, max = 300) => String(v ?? '').slice(0, max);

async function hash(password, salt = randomBytes(16)) {
  return salt.toString('hex') + ':' + (await scrypt(password, salt, 32)).toString('hex');
}
async function verify(password, stored) {
  const [salt, key] = stored.split(':');
  return timingSafeEqual(Buffer.from(key, 'hex'), await scrypt(password, Buffer.from(salt, 'hex'), 32));
}
async function body(req, max) {
  const chunks = [];
  let n = 0;
  for await (const c of req) { n += c.length; need(n <= max, 413, 'Data terlalu besar'); chunks.push(c); }
  return Buffer.concat(chunks);
}
const json = async (req, max = 200_000) => {
  try { return JSON.parse((await body(req, max)).toString() || '{}'); }
  catch (e) { throw e instanceof Fail ? e : new Fail(400, 'JSON tidak valid'); }
};
const imageType = b =>
  b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
    : b.toString('latin1', 0, 4) === '\x89PNG' ? 'image/png'
    : b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp'
      : b.toString('ascii', 4, 12) === 'ftypavif' ? 'image/avif' : null;

/** Supabase hanya menerima koneksi TLS. Isi DATABASE_CA (sertifikat dari dashboard Supabase) agar sertifikatnya juga diperiksa. */
export function pgConfig(databaseUrl, ca = process.env.DATABASE_CA) {
  const url = new URL(databaseUrl);
  if (!/\.supabase\.(co|com)$/.test(url.hostname)) return { connectionString: databaseUrl };
  url.searchParams.delete('sslmode'); // parameter di URL akan menimpa setelan ssl di bawah
  return { connectionString: url.href, ssl: ca ? { ca } : { rejectUnauthorized: false } };
}

/* Kelompok temuan untuk membatasi SPV (sama dengan kelompokDari di web/src/domain.ts). */
const PROJECT = ['Pipa Project', 'HDPE', 'Pipa PPR', 'SAFE', 'JACKING', 'Kelox'];
export function kelompok(jenis, item) {
  if (jenis === 'Pipa Standart' || jenis === 'Pipa Retail') return 'Pipa Standart';
  if (jenis === 'Fitting' || jenis === 'Fitting PPR' || jenis === 'PPSU' || (jenis === 'Kelox' && !/PIP[AE]/i.test(item))) return 'Fitting';
  return PROJECT.includes(jenis) ? 'Pipa Project' : jenis;
}
export const kelompokSql = (j, i) => `CASE WHEN ${j} IN ('Pipa Standart','Pipa Retail') THEN 'Pipa Standart'
  WHEN ${j} IN ('Fitting','Fitting PPR','PPSU') OR (${j} = 'Kelox' AND ${i} !~* 'PIP[AE]') THEN 'Fitting'
  WHEN ${j} IN (${PROJECT.map(x => `'${x}'`).join(',')}) THEN 'Pipa Project' ELSE ${j} END`;

/** Foto di Google Drive lewat web app Apps Script (apps-script/Code.gs). */
export function driveClient(url, kunci) {
  if (!url && !kunci) return null;
  need(url && kunci, 500, 'DRIVE_SCRIPT_URL dan DRIVE_SECRET harus diisi berdua');
  return async (body, ms = 15000) => {
    let out;
    try { out = await (await fetch(url, { method: 'POST', body: JSON.stringify({ kunci, ...body }), signal: AbortSignal.timeout(ms) })).json(); }
    catch { out = { error: 'tidak menjawab. Periksa link Apps Script dan akses "Anyone" pada deployment.' }; }
    // 424: foto tetap di antrian HP untuk dicoba lagi, tanpa menahan kiriman data lain
    need(!out.error, 424, 'Google Drive: ' + out.error);
    return out;
  };
}

/** migrate: true = jalankan schema.sql tiap start; 'sekali' = hanya bila database masih kosong (serverless). */
export async function createApp({ databaseUrl, redisUrl, adminUser = 'Admin', adminPassword, allowOrigin, migrate = true, poolSize = 10, driveUrl, driveKey, polaScript = SCRIPT_URL }) {
  const driveEnv = driveClient(driveUrl, driveKey);
  // query_timeout (sisi klien) dipakai karena pooler Supabase tidak meneruskan statement_timeout
  const pool = new pg.Pool({ ...pgConfig(databaseUrl), max: poolSize, query_timeout: 10000 });
  pool.on('error', e => console.error('pg', e.message));
  let redis;
  if (redisUrl) {
    redis = createClient({ url: redisUrl });
    redis.on('error', e => console.error('redis', e.message));
    await redis.connect();
  } else redis = pgStore(pool);
  if (migrate === true || !(await pool.query("SELECT to_regclass('public.config') AS t")).rows[0].t) {
    const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
    // satu transaksi + kunci: dua instance yang start bersamaan tidak saling tabrak
    await pool.query(`BEGIN; SELECT pg_advisory_xact_lock(727274); ${schema}; COMMIT;`);
  }
  if (adminPassword) {
    need(adminPassword.length >= 8, 500, 'ADMIN_PASSWORD minimal 8 karakter');
    if (!(await pool.query('SELECT 1 FROM passwords WHERE nama=$1', [adminUser])).rowCount)
      await pool.query('INSERT INTO passwords VALUES ($1,$2) ON CONFLICT DO NOTHING', [adminUser, await hash(adminPassword)]);
  }

  const config = async k => (await pool.query('SELECT v FROM config WHERE k=$1', [k])).rows[0]?.v;
  const simpanConfig = (k, v) => pool.query('INSERT INTO config VALUES ($1,$2) ON CONFLICT (k) DO UPDATE SET v=$2', [k, JSON.stringify(v)]);
  /** Kunci bersama server dan Code.gs, dibuat sekali oleh server. */
  async function kunciScript() {
    await pool.query("INSERT INTO config VALUES ('kunci',$1) ON CONFLICT DO NOTHING", [JSON.stringify(randomBytes(24).toString('hex'))]);
    return config('kunci');
  }
  /** Link yang disimpan Teknisi lebih diutamakan daripada env. */
  async function script() {
    const url = await config('url');
    return url ? driveClient(url, await kunciScript()) : driveEnv;
  }
  /** Kirim setelah menulis. Gagal tidak membatalkan simpan: baris tetap menunggu dan ikut kiriman berikutnya. */
  async function susul(ms) {
    try { const s = await script(); if (s) await kirimSheet(pool, s, ms); }
    catch (e) { console.error('sheet', e.message); }
  }
  async function master() {
    const cached = await redis.get('master');
    if (cached) return JSON.parse(cached);
    const row = (await pool.query('SELECT version, data FROM master WHERE id=1')).rows[0] || { version: 0, data: null };
    await redis.set('master', JSON.stringify(row), { EX: 30 });
    return row;
  }
  /** Peran selalu diambil dari master terbaru, jadi user yang dihapus langsung kehilangan akses. */
  async function findUser(nama) {
    if (nama === adminUser) return { nama, peran: 'Admin', plant: 'Plant Cibitung' };
    if (nama === TEKNISI) return { nama, peran: TEKNISI, plant: 'Plant Cibitung' };
    const line = String((await master()).data?.users || '').split('\n').map(l => l.split('|').map(x => x.trim())).find(u => u[0] === nama);
    return line && ['PIC', 'SPV', 'SPV QA', 'Admin', 'Manager'].includes(line[1])
      ? { nama, peran: line[1], plant: line[2], bagian: ['PIC', 'SPV'].includes(line[1]) ? (line[3] || '').split(',').map(x => x.trim()).filter(Boolean) : [] } : null;
  }
  async function auth(req) {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const nama = token && (await redis.get('session:' + token));
    const user = nama && (await findUser(nama));
    need(user, 401, 'Silakan masuk lagi');
    return { ...user, token };
  }
  /** Cabut semua sesi satu user, kecuali sesi yang sedang dipakai. */
  async function cabut(nama, kecuali) {
    const lama = (await redis.sMembers('sessions:' + nama)).filter(t => t !== kecuali);
    if (lama.length) await redis.multi().del(lama.map(t => 'session:' + t)).sRem('sessions:' + nama, lama).exec();
  }
  async function simpanSandi(nama, password) {
    need(String(password || '').length >= 8, 400, 'Kata sandi minimal 8 karakter');
    await pool.query('INSERT INTO passwords VALUES ($1,$2) ON CONFLICT (nama) DO UPDATE SET hash=$2', [nama, await hash(String(password))]);
  }
  const scope = u => (u.peran === 'PIC' ? ['oleh', u.nama] : u.peran === 'SPV' ? ['plant', u.plant] : u.peran === 'SPV QA' ? ['asal', 'Produksi'] : null);
  // asal ada di dalam data (JSON), oleh dan plant adalah kolom tabel
  const bagianSpv = u => (u.peran === 'SPV' && u.bagian?.length ? u.bagian : null);
  const visible = (u, r) => (!scope(u) || (scope(u)[0] === 'asal' ? r.data.asal : r[scope(u)[0]]) === scope(u)[1])
    && (!bagianSpv(u) || bagianSpv(u).includes(kelompok(r.data.jenis, r.data.item)));

  /** Semua penulisan lewat sini: baris counter terkunci sampai commit, jadi urutan rev tidak bisa terlewat. */
  async function write(fn) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const rev = (await c.query('UPDATE counter SET rev = rev + 1 WHERE id=1 RETURNING rev')).rows[0].rev;
      const out = await fn(c, rev);
      await c.query('COMMIT');
      return out;
    } catch (e) { await c.query('ROLLBACK'); throw e; }
    finally { c.release(); }
  }
  async function insert(rec, { plant, oleh, status, log, alasan }) {
    need(/^[\w.:\- ]{8,200}$/.test(rec.uid || ''), 400, 'uid tidak valid');
    need(Number.isInteger(+rec.qty) && +rec.qty > 0, 400, 'Qty harus bilangan bulat');
    const data = Object.fromEntries(FIELDS.map(k => [k, text(rec[k])]));
    Object.assign(data, { id: +rec.id || Date.now(), plant, log, alasan });
    for (const k of ['tgl', 'asal', 'plant', 'pic', 'jenis', 'item', 'defect', 'kategori']) need(data[k], 400, `Isian ${k} kosong`);
    await write((c, rev) => c.query('INSERT INTO records (uid, plant, oleh, status, rev, data) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (uid) DO NOTHING', [rec.uid, plant, oleh, status, rev, data]));
  }

  const routes = [
    ['GET', /^\/health$/, async (req, _, url) => {
      await pool.query('SELECT 1');
      await redis.ping();
      const drive = await script();
      // ?cek=drive ikut menguji sambungan ke Apps Script
      if (drive && url.searchParams.get('cek') === 'drive') await drive({ aksi: 'cek' });
      return { ok: true, foto: drive ? 'google-drive' : 'database' };
    }],
    ['POST', /^\/login$/, async req => {
      const { nama, password } = await json(req, 2000);
      const key = `fail:${text(nama, 100)}`;
      need(+(await redis.get(key)) < 10, 429, 'Terlalu banyak percobaan. Coba lagi 15 menit.');
      const row = (await pool.query('SELECT hash FROM passwords WHERE nama=$1', [text(nama, 100)])).rows[0];
      const user = row && (await verify(String(password), row.hash)) && (await findUser(nama));
      if (!user) { await redis.multi().incr(key).expire(key, 900).exec(); throw new Fail(401, 'Nama atau kata sandi salah'); }
      await redis.del(key);
      const token = randomBytes(32).toString('hex');
      await redis.multi().set('session:' + token, user.nama, { EX: TTL }).sAdd('sessions:' + user.nama, token).expire('sessions:' + user.nama, TTL).exec();
      return { ...user, token };
    }],
    ['POST', /^\/logout$/, async req => { await redis.del('session:' + (await auth(req)).token); return {}; }],
    ['POST', /^\/password$/, async req => {
      const admin = await auth(req);
      need(kelola(admin), 403, 'Khusus Admin');
      const { nama, password } = await json(req, 2000);
      need(await findUser(nama), 400, 'User belum ada di server. Simpan daftar user dulu.');
      await simpanSandi(nama, password);
      // sandi diganti: semua sesi lama user itu dicabut
      await cabut(nama, admin.token);
      return {};
    }],
    ['POST', /^\/password\/saya$/, async req => {
      const u = await auth(req);
      const { lama, baru } = await json(req, 2000);
      const key = `fail:${u.nama}`;
      need(+(await redis.get(key)) < 10, 429, 'Terlalu banyak percobaan. Coba lagi 15 menit.');
      const row = (await pool.query('SELECT hash FROM passwords WHERE nama=$1', [u.nama])).rows[0];
      if (!row || !(await verify(String(lama), row.hash))) {
        await redis.multi().incr(key).expire(key, 900).exec();
        throw new Fail(400, 'Kata sandi lama salah'); // bukan 401: sesi tidak ikut diputus
      }
      await simpanSandi(u.nama, baru);
      await cabut(u.nama, u.token);
      return {};
    }],
    ['GET', /^\/akun$/, async req => {
      need(kelola(await auth(req)), 403, 'Khusus Admin');
      return { nama: (await pool.query('SELECT nama FROM passwords')).rows.map(r => r.nama) };
    }],
    ['GET', /^\/master$/, async (req, _, url) => {
      await auth(req);
      const m = await master();
      return { version: m.version, master: +url.searchParams.get('have') === m.version ? null : m.data };
    }],
    ['PUT', /^\/master$/, async req => {
      need(kelola(await auth(req)), 403, 'Khusus Admin');
      const { master: m, version } = await json(req, 2_000_000);
      need(m && typeof m.plant === 'object' && typeof m.defect === 'string', 400, 'Master tidak valid');
      const res = version
        ? await pool.query('UPDATE master SET version=version+1, data=$1 WHERE id=1 AND version=$2 RETURNING version', [m, version])
        : await pool.query('INSERT INTO master VALUES (1,1,$1) ON CONFLICT DO NOTHING RETURNING version', [m]);
      need(res.rowCount, 409, 'Master sudah diubah dari perangkat lain. Ulangi perubahan Anda.');
      await redis.del('master');
      // user yang dihapus: sandinya ikut dibuang, jadi nama yang sama tidak mewarisi sandi lama
      if (typeof m.users === 'string') {
        const nama = m.users.split('\n').map(l => l.split('|')[0].trim()).filter(Boolean);
        const buang = await pool.query('DELETE FROM passwords WHERE nama <> $1 AND nama <> $3 AND NOT (nama = ANY($2)) RETURNING nama', [adminUser, nama, TEKNISI]);
        for (const r of buang.rows) await cabut(r.nama);
      }
      return { version: res.rows[0].version };
    }],
    ['GET', /^\/records$/, async (req, _, url) => {
      const u = await auth(req);
      const since = Math.max(0, +url.searchParams.get('since') || 0);
      const rev = +(await pool.query('SELECT rev FROM counter WHERE id=1')).rows[0].rev;
      if (since >= rev) return { rows: [], rev, more: false };
      const s = scope(u);
      const b = bagianSpv(u);
      const key = `records:${s ? s.join('=') : 'all'}:${b ? b.join(',') : ''}:${since}:${rev}`; // rev di kunci: cache tidak pernah basi
      const cached = await redis.get(key);
      if (cached) return JSON.parse(cached);
      const q = await pool.query(
        `SELECT r.uid, r.oleh, r.status, r.rev, r.data, (p.uid IS NOT NULL) AS foto FROM records r LEFT JOIN photos p USING (uid)
         WHERE r.rev > $1 AND r.rev <= $2 ${s ? `AND ${s[0] === 'asal' ? "r.data->>'asal'" : 'r.' + s[0]} = $3` : ''} ${b ? `AND (${kelompokSql("r.data->>'jenis'", "r.data->>'item'")}) = ANY($4)` : ''} ORDER BY r.rev LIMIT ${PAGE}`,
        [since, rev, ...(s ? [s[1]] : []), ...(b ? [b] : [])]);
      const more = q.rows.length === PAGE;
      const out = { rows: q.rows.map(r => ({ ...r.data, uid: r.uid, oleh: r.oleh, status: r.status, hasFoto: r.foto })), rev: more ? +q.rows.at(-1).rev : rev, more };
      await redis.set(key, JSON.stringify(out), { EX: 60 });
      return out;
    }],
    ['POST', /^\/records$/, async req => {
      const u = await auth(req);
      need(u.peran === 'PIC', 403, 'Hanya PIC yang menginput temuan');
      const rec = await json(req);
      await insert({ ...rec, pic: u.nama }, { plant: u.plant, oleh: u.nama, status: 'Menunggu Admin', log: [], alasan: '' });
      await susul();
      return {};
    }],
    ['POST', /^\/import$/, async req => {
      need(kelola(await auth(req)), 403, 'Khusus Admin');
      const rec = await json(req);
      need(STATUS.includes(rec.status), 400, 'Status tidak valid');
      await insert(rec, { plant: text(rec.plant), oleh: text(rec.oleh || rec.pic), status: rec.status, log: Array.isArray(rec.log) ? rec.log.slice(0, 50).map(x => text(x)) : [], alasan: text(rec.alasan, 500) });
      await susul();
      return {};
    }],
    ['POST', /^\/records\/([^/]+)\/status$/, async (req, [, uid]) => {
      const u = await auth(req);
      const { status, alasan } = await json(req, 2000);
      const hapus = status === 'Dihapus';
      need(kelola(u) || (u.peran === 'SPV' && hapus), 403, 'Peran ini tidak bisa memvalidasi');
      need(hapus || status === 'Ditolak' || status === 'Tervalidasi', 400, 'Status tidak valid');
      need(status !== 'Ditolak' || String(alasan || '').trim(), 400, 'Alasan wajib diisi');
      await write(async (c, rev) => {
        const r = (await c.query('SELECT plant, oleh, status, data FROM records WHERE uid=$1 FOR UPDATE', [uid])).rows[0];
        need(r && visible(u, r), 403, 'Temuan tidak ditemukan');
        if (r.status === status) return; // kiriman ulang setelah koneksi putus
        need(hapus || r.status === 'Menunggu Admin' || r.status === 'Menunggu SPV', 409, `Temuan sudah berstatus ${r.status}`);
        const log = [...(r.data.log || []), `${u.nama}: ${status} (${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })})`];
        await c.query('UPDATE records SET status=$2, rev=$3, data=$4 WHERE uid=$1', [uid, status, rev, { ...r.data, log, alasan: text(alasan, 500) }]);
      });
      await susul();
      return {};
    }],
    ['PUT', /^\/records\/([^/]+)$/, async (req, [, uid]) => {
      const u = await auth(req);
      need(u.peran === 'SPV' || kelola(u), 403, 'Peran ini tidak bisa mengedit');
      const rec = await json(req);
      await write(async (c, rev) => {
        const r = (await c.query('SELECT plant, oleh, status, data FROM records WHERE uid=$1 FOR UPDATE', [uid])).rows[0];
        need(r && visible(u, r), 403, 'Temuan tidak ditemukan');
        need(r.status !== 'Dihapus', 409, 'Temuan sudah dihapus');
        const data = { ...r.data };
        // plant, asal, jenis, dan pembuat tidak bisa diubah
        for (const k of ['tgl', 'item', 'defect', 'kategori', 'qty', 'harga', 'total', 'tonase', 'rak', 'tumpak', 'warna']) if (k in rec) data[k] = text(rec[k]);
        for (const k of ['tgl', 'item', 'defect', 'kategori', 'qty']) need(data[k], 400, `Isian ${k} kosong`);
        data.log = [...(r.data.log || []), `${u.nama}: Diedit (${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })})`];
        const status = u.peran === 'SPV' ? 'Menunggu Admin' : r.status;
        if (u.peran === 'SPV') data.alasan = '';
        await c.query('UPDATE records SET status=$2, rev=$3, data=$4 WHERE uid=$1', [uid, status, rev, data]);
      });
      await susul();
      return {};
    }],
    ['PUT', /^\/records\/([^/]+)\/photo$/, async (req, [, uid]) => {
      const u = await auth(req);
      const bytes = await body(req, 500_000);
      const mime = imageType(bytes);
      need(mime, 415, 'Foto harus JPEG, PNG, WebP, atau AVIF');
      const boleh = r => need(r && (kelola(u) || r.oleh === u.nama), 403, 'Tidak boleh mengubah foto ini');
      let driveId = null;
      const drive = await script();
      if (drive) {
        // unggah di luar transaksi: Drive butuh beberapa detik dan tidak boleh menahan kunci counter
        const r = (await pool.query('SELECT r.oleh, p.uid AS foto FROM records r LEFT JOIN photos p USING (uid) WHERE uid=$1', [uid])).rows[0];
        boleh(r);
        if (!r.foto) driveId = (await drive({ aksi: 'simpan', nama: `${uid}.${mime.split('/')[1]}`, mime, isi: bytes.toString('base64') })).id;
      }
      await write(async (c, rev) => {
        boleh((await c.query('SELECT oleh FROM records WHERE uid=$1', [uid])).rows[0]);
        // foto bukti tidak bisa diganti setelah tersimpan
        await c.query('INSERT INTO photos (uid, mime, bytes, drive_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [uid, mime, driveId ? null : bytes, driveId]);
        await c.query('UPDATE records SET rev=$2 WHERE uid=$1', [uid, rev]);
      });
      await susul(3000); // unggah foto sudah memakan waktu; sisanya menyusul
      return {};
    }],
    ['GET', /^\/records\/([^/]+)\/photo$/, async (req, [, uid]) => {
      const u = await auth(req);
      const r = (await pool.query('SELECT r.plant, r.oleh, r.data, p.mime, p.bytes, p.drive_id FROM records r JOIN photos p USING (uid) WHERE uid=$1', [uid])).rows[0];
      need(r && visible(u, r), 404, 'Foto tidak ada');
      if (r.drive_id) {
        const drive = await script();
        need(drive, 424, 'Foto ada di Google Drive, tetapi link Apps Script belum diisi');
        r.bytes = Buffer.from((await drive({ aksi: 'ambil', id: r.drive_id })).isi, 'base64');
      }
      return r;
    }],
    ['GET', /^\/teknis$/, async req => {
      need((await auth(req)).peran === TEKNISI, 403, 'Khusus Teknisi');
      const url = await config('url');
      return {
        url: url || '', kunci: await kunciScript(), sumber: url ? 'aplikasi' : driveEnv ? 'env' : '',
        menunggu: +(await pool.query('SELECT count(*) FROM records WHERE rev > sheet_rev')).rows[0].count,
      };
    }],
    ['PUT', /^\/teknis$/, async req => {
      need((await auth(req)).peran === TEKNISI, 403, 'Khusus Teknisi');
      const url = String((await json(req, 2000)).url || '').trim();
      // hanya alamat Apps Script: server tidak boleh disuruh memanggil alamat lain
      need(polaScript.test(url), 400, 'Link harus https://script.google.com/…/exec');
      const cek = await driveClient(url, await kunciScript())({ aksi: 'cek' });
      need(cek.sheet, 400, 'Script tidak tersambung ke Google Sheet. Buka lewat Sheet: Ekstensi → Apps Script, tempel script terbaru, lalu Deploy.');
      const lama = await config('url');
      await simpanConfig('url', url);
      if (lama !== url) await pool.query('UPDATE records SET sheet_rev=0'); // sheet baru diisi dari awal
      return { sheet: cek.sheet };
    }],
    ['POST', /^\/teknis\/kirim$/, async req => {
      need((await auth(req)).peran === TEKNISI, 403, 'Khusus Teknisi');
      const s = await script();
      need(s, 400, 'Link Apps Script belum disimpan');
      return kirimSheet(pool, s, 15000);
    }],
    ['GET', /^\/teknis\/master$/, async req => {
      need((await auth(req)).peran === TEKNISI, 403, 'Khusus Teknisi');
      const s = await script();
      need(s, 400, 'Link Apps Script belum disimpan');
      const { master: item, defect } = await s({ aksi: 'master' });
      return { item, defect };
    }],
  ];

  const server = http.createServer(async (req, res) => {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (allowOrigin) Object.assign(headers, { 'Access-Control-Allow-Origin': allowOrigin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT', Vary: 'Origin' });
    const send = (status, data) => {
      let out = Buffer.from(JSON.stringify(data));
      if (out.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { out = gzipSync(out); headers['Content-Encoding'] = 'gzip'; }
      res.writeHead(status, { ...headers, 'Content-Type': 'application/json' }).end(out);
    };
    try {
      if (req.method === 'OPTIONS') return res.writeHead(204, headers).end();
      const url = new URL(req.url, 'http://x');
      const path = url.pathname.replace(/^\/api(?=\/)/, '');
      for (const [method, re, fn] of routes) {
        const m = req.method === method && path.match(re);
        if (!m) continue;
        const out = await fn(req, m.map((x, i) => (i ? decodeURIComponent(x) : x)), url);
        if (out.bytes) return res.writeHead(200, { ...headers, 'Content-Type': out.mime, 'Cache-Control': 'private, max-age=31536000, immutable' }).end(out.bytes);
        return send(200, out);
      }
      send(404, { error: 'Tidak ditemukan' });
    } catch (e) {
      if (!e.status) console.error(e);
      send(e.status || 500, { error: e.status ? e.message : 'Kesalahan server' });
    }
  });
  return { server, pool, redis, close: async () => { server.closeAllConnections(); server.close(); await pool.end(); await redis.quit(); } };
}
