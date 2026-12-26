// Fungsi Vercel: semua /api/* diarahkan ke sini (lihat vercel.json), memakai API yang sama dengan server/.
import { createApp } from '../server/src/app.js';

let app;
const siap = () => (app ??= createApp({
  databaseUrl: process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.REJECT_POSTGRES_URL,
  redisUrl: process.env.REDIS_URL, // opsional
  adminUser: process.env.ADMIN_USER || undefined,
  adminPassword: process.env.ADMIN_PASSWORD,
  driveUrl: process.env.DRIVE_SCRIPT_URL,
  driveKey: process.env.DRIVE_SECRET,
  migrate: 'sekali',
  poolSize: 3,
}).catch(e => { app = null; throw e; }));

/** Pesan yang menunjuk ke setelan yang salah, tanpa membocorkan isinya. */
export function petunjuk(e, env = process.env) {
  const url = env.DATABASE_URL || env.POSTGRES_URL || env.REJECT_POSTGRES_URL;
  if (!url) return 'DATABASE_URL belum diisi di Vercel. Isi lalu Redeploy.';
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 8) return 'ADMIN_PASSWORD belum diisi atau kurang dari 8 karakter. Isi lalu Redeploy.';
  const s = `${e?.code} ${e?.message}`;
  if (/28P01|password authentication/i.test(s)) return 'Kata sandi database di DATABASE_URL salah.';
  if (/Tenant or user not found|ENOTFOUND|Invalid URL/i.test(s)) return 'DATABASE_URL tidak dikenali. Salin ulang URL "Transaction pooler" dari Supabase.';
  if (/ETIMEDOUT|ECONNREFUSED|ENETUNREACH|timeout/i.test(s)) return 'Database tidak menjawab. Pakai URL "Transaction pooler" (port 6543) dan pastikan project Supabase tidak sedang dijeda.';
  return 'Server belum siap. Lihat Logs di Vercel.';
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const path = url.searchParams.get('__path');
  if (path !== null) {
    url.searchParams.delete('__path');
    req.url = '/api/' + encodeURI(path) + url.search;
  }
  try {
    if (!process.env.ADMIN_PASSWORD) throw new Error('ADMIN_PASSWORD kosong');
    (await siap()).server.emit('request', req, res);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: petunjuk(e) }));
  }
}
