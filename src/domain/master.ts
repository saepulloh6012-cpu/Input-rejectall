import type { Master, Peran, User } from './types'

export const PLANTS = ['Plant Cibitung', 'Plant Lemah Abang']
export const SEMUA_PLANT = [...PLANTS, 'Plant Ngoro']
export const JENIS = ['Pipa Standart','Pipa Project','Fitting','HDPE','Pipa PPR','Fitting PPR','Lite','Lok','Safe','Explas','Jacking']
export const PERAN: Peran[] = ['PIC', 'SPV', 'Admin', 'Manager']
export const ANTAR = 'Antar Site'
export const KATEGORI_ANTAR = 'Handling Antar Site'

export const lines = (s?: string) => (s || '').split('\n').map(x => x.trim()).filter(Boolean)
const cols = (s?: string) => lines(s).map(l => l.split('|').map(x => x.trim()))
export const isBox = (jenis?: string) => !!jenis?.startsWith('Fitting')

export const items = (m: Master, plant: string, jenis: string) => cols(m.plant[plant]?.item).filter(x => x[0] === jenis && x[1])
export const defects = (m: Master) => cols(m.defect).filter(x => x[0] && x[1])
export const asalList = (m: Master) => [...new Set(defects(m).map(x => x[0]))]
export const defectList = (m: Master, asal: string) => defects(m).filter(x => x[0] === asal).map(x => x[1])
export const kategoriList = (m: Master, asal: string, jenis: string) =>
  asal === ANTAR ? [KATEGORI_ANTAR]
    : [...new Set(cols(m.kategori).filter(a => a[0] && (!a[1] || a[1] === 'Semua' || a[1] === jenis)).map(a => a[0]))]
export const users = (m: Master): User[] =>
  cols(m.users).map(([nama, peran, plant]) => ({ nama, peran: peran as Peran, plant })).filter(u => u.nama)

const contoh = (pic: string, s: string, warna: string) => ({
  pic, warna, rak: ['A-01', 'A-02', 'B-01'].map(x => `CONTOH Rak ${s === 'CBT' ? 'CBT' : 'LA'} ${x}`).join('\n'),
  item: `Pipa Standart|PIPA RUCIKA JIS AW 2 1/2" SC 4M||100000|5\nPipa Project|CONTOH Pipa Project||200000|10\nFitting|CONTOH Fitting ${s}|CONTOH-${s}|10000|0.5`,
})

const seed = (): Master => ({
  plant: {
    [PLANTS[0]]: contoh('Nama PIC Cbt', 'CBT', 'CONTOH Merah'),
    [PLANTS[1]]: { ...contoh('Nama PIC LA', 'LA', 'CONTOH Biru'), jenis: ['Pipa Standart'] },
  },
  defect: 'Produksi|Basah\nProduksi|CONTOH Retak\nWarehouse|CONTOH Pecah\nWarehouse|CONTOH Penyok',
  kategori: '', users: '',
})

/** Melengkapi master lama (versi HTML) atau membuat master awal. Tidak menimpa isian user. */
export function normalize(saved?: Partial<Master> | null): Master {
  const base = seed()
  const m = structuredClone(saved?.plant ? saved : base) as Master
  PLANTS.forEach(p => {
    m.plant[p] ??= base.plant[p]
    m.plant[p].rak ??= base.plant[p].rak
  })
  m.defect = (m.defect ?? base.defect).replace(/CONTOH Gudang/g, 'Warehouse')
  if (!m.antar) {
    m.antar = 1
    if (!/^\s*Antar Site\s*\|/m.test(m.defect))
      m.defect += '\n' + ['Basah', 'CONTOH Retak', 'CONTOH Pecah', 'CONTOH Penyok'].map(x => `${ANTAR}|${x}`).join('\n')
  }
  if (saved?.kategori == null) m.kategori = ['Handling Muat', KATEGORI_ANTAR, 'Handling Produksi', 'Handling Susun', 'Handling Storage', 'Return Agen'].join('\n')
  if (saved?.users == null) m.users = [
    `Nama PIC Cbt|PIC|${PLANTS[0]}`, `Nama PIC LA|PIC|${PLANTS[1]}`, `SPV Cibitung|SPV|${PLANTS[0]}`,
    `SPV Lemah Abang|SPV|${PLANTS[1]}`, `Admin|Admin|${PLANTS[0]}`, `Manager|Manager|${PLANTS[0]}`,
  ].join('\n')
  return ensureAdmin(m)
}

export function ensureAdmin(m: Master): Master {
  return users(m).some(u => u.peran === 'Admin') ? m : { ...m, users: `${m.users}\nAdmin|Admin|${PLANTS[0]}` }
}
