/** Pembungkus IndexedDB minimal. Jika tidak tersedia, data hanya ada di memori. */
const NAME = 'reject', memory = { kv: new Map<IDBValidKey, unknown>(), temuan: new Map<IDBValidKey, unknown>() }
export type Store = keyof typeof memory
let opening: Promise<IDBDatabase> | undefined

const open = () => (opening ??= new Promise<IDBDatabase>((ok, fail) => {
  const q = indexedDB.open(NAME, 1)
  q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('temuan', { keyPath: 'id' }) }
  q.onsuccess = () => ok(q.result)
  q.onerror = () => fail(q.error)
}))

async function run<T>(store: Store, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((ok, fail) => {
    const tx = db.transaction(store, mode), q = op(tx.objectStore(store))
    tx.oncomplete = () => ok(q.result)
    tx.onerror = tx.onabort = () => fail(tx.error)
  })
}

export async function get<T>(store: Store, key: IDBValidKey): Promise<T | undefined> {
  if (memory[store].has(key)) return memory[store].get(key) as T
  try { return (await run(store, 'readonly', s => s.get(key))) as T | undefined } catch { return undefined }
}

export async function all<T extends { id: number }>(store: Store): Promise<T[]> {
  let saved: T[] = []
  try { saved = (await run(store, 'readonly', s => s.getAll())) as T[] } catch { /* memori saja */ }
  const map = new Map(saved.map(x => [x.id, x]))
  memory[store].forEach(v => map.set((v as T).id, v as T))
  return [...map.values()].sort((a, b) => a.id - b.id)
}

/** true jika tersimpan permanen. */
export async function put(store: Store, value: unknown, key?: IDBValidKey): Promise<boolean> {
  const id = key ?? (value as { id: number }).id
  try { await run(store, 'readwrite', s => s.put(value, key)); memory[store].delete(id); return true }
  catch { memory[store].set(id, value); return false }
}
