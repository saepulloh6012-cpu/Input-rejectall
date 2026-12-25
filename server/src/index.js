import { createApp } from './app.js';

const { DATABASE_URL, REDIS_URL, ADMIN_USER, ADMIN_PASSWORD, ALLOW_ORIGIN, PORT = 8787 } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL wajib diisi (REDIS_URL opsional)');
const app = await createApp({ databaseUrl: DATABASE_URL, redisUrl: REDIS_URL, adminUser: ADMIN_USER, adminPassword: ADMIN_PASSWORD, allowOrigin: ALLOW_ORIGIN, driveUrl: process.env.DRIVE_SCRIPT_URL, driveKey: process.env.DRIVE_SECRET });
app.server.listen(PORT, () => console.log('API di port', PORT));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await app.close(); process.exit(0); });
