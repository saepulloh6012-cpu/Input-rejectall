import { openDB, type DBSchema } from 'idb';
import { defaultMaster, namaJenis, newUid, normalizeMaster, type Master, type Rec, type Status } from './domain';

export type Op =
  | { t: 'create'; by: string; uid: string }
  | { t: 'photo'; by: string; uid: string }
  | { t: 'status'; by: string; uid: string; status: Status; alasan: string }
  | { t: 'edit'; by: string; uid: string }
  | { t: 'master'; by: string };
export type LocalRec = Rec & { remote?: boolean }; // remote = sudah ada di server
interface Schema extends DBSchema {
  kv: { key: string; value: unknown };
  records: { key: string; value: LocalRec };
  photos: { key: string; value: Blob };
  outbox: { key: number; value: Op & { error?: string } };
}

export const db = openDB<Schema>('reject', 1, {
  upgrade(d) {
    d.createObjectStore('kv');
    d.createObjectStore('records', { keyPath: 'uid' });
    d.createObjectStore('photos');
    d.createObjectStore('outbox', { autoIncrement: true });
  },
});

const read = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const dataUrlBlob = (u: string) => {
  const [head, body] = u.split(',');
  return new Blob([Uint8Array.from(atob(body), c => c.charCodeAt(0))], { type: head.slice(5, head.indexOf(';')) });
};

type OldRec = Rec & { foto64?: string };
export type Backup = { rj_master2?: Master | null; rj_data?: OldRec[] | null; rj_user?: string | null };

async function write(src: Backup) {
  const d = await db;
  const rows = (src.rj_data || []).map(({ foto64, ...r }) => {
    const uid = r.uid || `legacy-${r.id}-${r.oleh || r.pic}`; // stabil: impor ulang tidak menggandakan
    let foto: Blob | undefined;
    try { if (foto64) foto = dataUrlBlob(foto64); } catch { /* foto rusak: record tetap dipindah */ }
    return { rec: { ...r, uid, status: r.status || 'Menunggu SPV', oleh: r.oleh || r.pic, hasFoto: !!foto } as LocalRec, foto };
  });
  const tx = d.transaction(['kv', 'records', 'photos'], 'readwrite');
  let baru = 0;
  for (const { rec, foto } of rows) {
    if (await tx.objectStore('records').get(rec.uid)) continue; // data yang lebih baru tidak ditimpa
    baru++;
    tx.objectStore('records').put(rec);
    if (foto) tx.objectStore('photos').put(foto, rec.uid);
  }
  if (src.rj_master2 || !(await tx.objectStore('kv').get('master'))) tx.objectStore('kv').put(normalizeMaster(src.rj_master2 || defaultMaster()), 'master');
  if (src.rj_user) tx.objectStore('kv').put(src.rj_user, 'user');
  tx.objectStore('kv').put(true, 'migrated');
  await tx.done;
  return baru;
}

/** Pindahkan data lama (localStorage) sekali saja. Data asli tidak dihapus. */
export async function migrate() {
  if (await (await db).get('kv', 'migrated')) return;
  await write({ rj_master2: read<Master>('rj_master2'), rj_data: read<OldRec[]>('rj_data'), rj_user: read<string>('rj_user') });
}
const blobDataUrl = (b: Blob) => new Promise<string>((ok, gagal) => {
  const r = new FileReader();
  r.onload = () => ok(r.result as string);
  r.onerror = () => gagal(r.error);
  r.readAsDataURL(b);
});
/** Cadangan seluruh data HP ini (master, temuan, foto) dalam format yang dibaca restore(). Data contoh tidak ikut. */
export async function backup() {
  const rj_data: OldRec[] = [];
  for (const { remote: _, ...r } of await allRecords()) {
    if (r.uid.startsWith('dummy-')) continue;
    const foto = await getPhoto(r.uid);
    rj_data.push(foto ? { ...r, foto64: await blobDataUrl(foto) } : r);
  }
  return JSON.stringify({ rj_master2: await getMaster(), rj_data } satisfies Backup);
}

/** Impor file cadangan (dari form lama atau dari backup()). */
export async function restore(text: string) {
  const src = JSON.parse(text) as Backup;
  if (!Array.isArray(src.rj_data) && !src.rj_master2) throw new Error('bukan file cadangan form reject');
  return write(src);
}

export const getMaster = async () => normalizeMaster((await (await db).get('kv', 'master')) as Master);
export const putKv = async (k: string, v: unknown) => { await (await db).put('kv', v, k); };
export const getKv = async <T>(k: string) => (await (await db).get('kv', k)) as T | undefined;
export const allRecords = async () => (await (await db).getAll('records')).map(r => ({ ...r, jenis: namaJenis(r.jenis) })).sort((a, b) => b.id - a.id);
export const getPhoto = async (uid: string) => (await db).get('photos', uid);
