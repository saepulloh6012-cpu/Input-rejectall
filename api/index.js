// Fungsi Vercel: semua /api/* diarahkan ke sini (lihat vercel.json), memakai API yang sama dengan server/.
import { createApp } from '../server/src/app.js';

let app;
const siap = () => (app ??= createApp({
  databaseUrl: process.env.DATABASE_URL || process.env.POSTGRES_URL,
  redisUrl: process.env.REDIS_URL, // opsional
  adminUser: process.env.ADMIN_USER || undefined,
  adminPassword: process.env.ADMIN_PASSWORD,
  driveUrl: process.env.DRIVE_SCRIPT_URL,
  driveKey: process.env.DRIVE_SECRET,
  migrate: 'sekali',
  poolSize: 3,
}).catch(e => { app = null; throw e; }));

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const path = url.searchParams.get('__path');
  if (path !== null) {
    url.searchParams.delete('__path');
    req.url = '/api/' + encodeURI(path) + url.search;
  }
  try {
    (await siap()).server.emit('request', req, res);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Server belum siap. Periksa DATABASE_URL dan ADMIN_PASSWORD di Vercel, lalu lihat Logs.' }));
  }
}
