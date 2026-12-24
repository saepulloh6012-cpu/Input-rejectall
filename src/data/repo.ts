/** Satu-satunya pintu ke penyimpanan. Ganti implementasi ini untuk pindah ke server. */
import { normalize } from '../domain/master'
import type { Master, Temuan } from '../domain/types'
import * as db from './db'

const legacy = <T>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null }
}

let ready: Promise<void> | undefined
/** Menyalin data versi HTML lama sekali saja. localStorage tidak dihapus. */
const migrate = () => (ready ??= (async () => {
  if (await db.get('kv', 'migrated')) return
  let ok = true
  for (const r of legacy<Temuan[]>('rj_data') || []) ok = (await db.put('temuan', r)) && ok
  const master = legacy<Master>('rj_master2'), user = legacy<string>('rj_user')
  if (master) ok = (await db.put('kv', master, 'master')) && ok
  if (user) ok = (await db.put('kv', user, 'user')) && ok
  if (ok) await db.put('kv', true, 'migrated')
})())

export const repo = {
  async master() { await migrate(); return normalize(await db.get<Master>('kv', 'master')) },
  saveMaster: (m: Master) => db.put('kv', m, 'master'),
  async temuan() { await migrate(); return db.all<Temuan>('temuan') },
  saveTemuan: (r: Temuan) => db.put('temuan', r),
  async user() { await migrate(); return (await db.get<string>('kv', 'user')) ?? '' },
  saveUser: (nama: string) => db.put('kv', nama, 'user'),
}
