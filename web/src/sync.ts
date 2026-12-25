// Sinkronisasi opsional. Aktif hanya bila build diberi VITE_API_URL; tanpa itu aplikasi 100% lokal.
import { db, getKv, getMaster, putKv, type LocalRec, type Op } from './db';
import { normalizeMaster, users, type Master, type Rec, type User } from './domain';

export const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';
export const ONLINE_MODE = !!API;
export type Session = User & { token: string };
export class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export async function api(path: string, init: RequestInit = {}) {
  const s = await getKv<Session>('session');
  const res = await fetch(API + path, {
    ...init,
    signal: AbortSignal.timeout(20000),
    headers: { ...(s && { Authorization: `Bearer ${s.token}` }), ...(typeof init.body === 'string' && { 'Content-Type': 'application/json' }), ...init.headers },
  });
  if (!res.ok) throw new HttpError(res.status, (await res.json().catch(() => null))?.error || res.statusText);
  return res;
}

/** Buang salinan server di HP ini lalu tarik ulang dari awal. */
async function buangSalinan() {
  const tx = (await db).transaction(['records', 'photos'], 'readwrite');
  for (const r of await tx.objectStore('records').getAll()) if (r.remote) { tx.objectStore('records').delete(r.uid); tx.objectStore('photos').delete(r.uid); }
  await tx.done;
  await putKv('rev', 0);
}

export async function login(nama: string, password: string) {
  const s: Session = await (await api('/login', { method: 'POST', body: JSON.stringify({ nama, password }) })).json();
  const d = await db;
  if ((await getKv<string>('cacheOwner')) !== s.nama) {
    // HP dipakai bergantian: buang salinan server milik user lain (antrian dan data lama tetap)
    await buangSalinan();
    await d.delete('kv', 'scope');
    await putKv('cacheOwner', s.nama);
  }
  await putKv('session', s);
  await pullMaster().catch(() => {}); // HP baru langsung memakai konfigurasi server
  return s;
}
export async function logout() {
  await api('/logout', { method: 'POST' }).catch(() => {});
  await (await db).delete('kv', 'session');
}

async function send(op: Op) {
  const d = await db;
  if (op.t === 'master') {
    const res = await api('/master', { method: 'PUT', body: JSON.stringify({ master: await getMaster(), version: (await getKv<number>('masterVersion')) || 0 }) });
    await putKv('masterVersion', (await res.json()).version);
    return;
  }
  const rec = await d.get('records', op.uid);
  if (op.t === 'create' && rec) {
    await api('/records', { method: 'POST', body: JSON.stringify(rec) });
    await d.put('records', { ...rec, remote: true });
  } else if (op.t === 'photo') {
    const foto = await d.get('photos', op.uid);
    if (foto) await api(`/records/${op.uid}/photo`, { method: 'PUT', body: foto, headers: { 'Content-Type': foto.type } });
  } else if (op.t === 'edit' && rec) {
    await api(`/records/${op.uid}`, { method: 'PUT', body: JSON.stringify(rec) });
  } else if (op.t === 'status') {
    await api(`/records/${op.uid}/status`, { method: 'POST', body: JSON.stringify({ status: op.status, alasan: op.alasan }) });
  }
}

async function push(me: string) {
  const d = await db;
  const blocked = new Set<string>();
  for (const key of await d.getAllKeys('outbox')) {
    const op = await d.get('outbox', key);
    if (!op || op.by !== me) continue;
    const id = 'uid' in op ? op.uid : 'master';
    if (blocked.has(id)) continue;
    try {
      await send(op);
      await d.delete('outbox', key);
    } catch (e) {
      if (!(e instanceof HttpError) || e.status >= 500 || e.status === 401 || e.status === 429) throw e;
      if ((op.t === 'status' || op.t === 'edit' || op.t === 'master') && (e.status === 409 || e.status === 403)) {
        // bentrok dengan perangkat lain: ikuti server, dan beri tahu pengguna
        await d.delete('outbox', key);
        await putKv(op.t === 'master' ? 'masterVersion' : 'rev', 0);
        await putKv('notice', `Perubahan tidak diterapkan: ${e.message}`);
        continue;
      }
      blocked.add(id); // tetap di antrian (dicoba lagi), tidak dibuang diam-diam
      await d.put('outbox', { ...op, error: e.message }, key);
    }
  }
}

async function pullMaster() {
  if ((await (await db).getAll('outbox')).some(o => o.t === 'master')) return; // perubahan lokal belum terkirim
  const have = (await getKv<number>('masterVersion')) || 0;
  const body: { version: number; master: Master | null } = await (await api(`/master?have=${have}`)).json();
  if (body.master) { await putKv('master', normalizeMaster(body.master)); await putKv('masterVersion', body.version); }
}

async function pull() {
  const d = await db;
  const pending = await d.getAll('outbox');
  await pullMaster();
  // peran, plant, atau bagian diubah Admin: data yang boleh dilihat berubah, jadi ambil ulang
  const s = await getKv<Session>('session');
  const u = users(await getMaster()).find(x => x.nama === s?.nama);
  if (u) {
    const scope = [u.peran, u.plant, ...(u.bagian || [])].join('|');
    const lama = await getKv<string>('scope');
    if (lama !== undefined && lama !== scope) await buangSalinan();
    await putKv('scope', scope);
  }
  const busy = new Set(pending.map(o => ('uid' in o ? o.uid : '')));
  for (let more = true; more;) {
    const since = (await getKv<number>('rev')) || 0;
    const body: { rows: Rec[]; rev: number; more: boolean } = await (await api(`/records?since=${since}`)).json();
    const tx = d.transaction('records', 'readwrite');
    for (const r of body.rows) if (!busy.has(r.uid)) tx.store.put({ ...r, remote: true } as LocalRec);
    await tx.done;
    await putKv('rev', body.rev);
    more = body.more;
  }
}

let running: Promise<void> | null = null;
export function sync() {
  return (running ??= (async () => {
    const s = await getKv<Session>('session');
    if (!ONLINE_MODE || !s || !navigator.onLine) return;
    try { await push(s.nama); await pull(); }
    catch (e) { if (e instanceof HttpError && e.status === 401) await (await db).delete('kv', 'session'); else throw e; }
  })().finally(() => { running = null; }));
}

export async function enqueue(op: Op) {
  if (!ONLINE_MODE) return;
  const d = await db;
  const tx = d.transaction('outbox', 'readwrite');
  // Antrian master lama diganti, bukan dilewati: bisa saja sedang dikirim dengan isi sebelum perubahan ini.
  if (op.t === 'master') for (let c = await tx.store.openCursor(); c; c = await c.continue()) if (c.value.t === 'master' && c.value.by === op.by) await c.delete();
  await tx.store.add(op);
  await tx.done;
}

/** Unggah data lama di HP ini ke server (khusus Admin). */
export async function importLocal() {
  const d = await db;
  const local = (await d.getAll('records')).filter(r => !r.remote && !r.uid.startsWith('dummy-'));
  const { version } = await (await api('/master?have=0')).json();
  if (!version) {
    const res = await api('/master', { method: 'PUT', body: JSON.stringify({ master: await getMaster(), version: 0 }) });
    await putKv('masterVersion', (await res.json()).version);
  }
  for (const r of local) {
    await api('/import', { method: 'POST', body: JSON.stringify(r) });
    const foto = await d.get('photos', r.uid);
    if (foto) await api(`/records/${r.uid}/photo`, { method: 'PUT', body: foto, headers: { 'Content-Type': foto.type } });
    await d.put('records', { ...r, remote: true });
  }
  return local.length;
}
