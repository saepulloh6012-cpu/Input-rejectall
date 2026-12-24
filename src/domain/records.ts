import { FIELDS, type Status, type Temuan, type User } from './types'

export const STATUS: Status[] = ['Menunggu SPV', 'Menunggu Admin', 'Tervalidasi', 'Ditolak']
export const statusOf = (r: Temuan): Status => r.status || 'Menunggu SPV'
export const num = (v?: string) => +String(v || 0).replace(/\./g, '').replace(',', '.') || 0
export const fmt = (n: number, digits = 3) => n.toLocaleString('id-ID', { maximumFractionDigits: digits })

export const visibleTo = (all: Temuan[], u: User) =>
  all.filter(r => (u.peran === 'PIC' ? r.oleh === u.nama : u.peran === 'SPV' ? r.plant === u.plant : true))
export const search = (all: Temuan[], q: string) => {
  const k = q.trim().toLowerCase()
  return all.filter(r => [r.item, r.boxid, r.artikel, r.plant].join(' ').toLowerCase().includes(k))
}
export const canValidate = (u: User, r: Temuan) =>
  (u.peran === 'SPV' && r.plant === u.plant && statusOf(r) === 'Menunggu SPV') || (u.peran === 'Admin' && statusOf(r) === 'Menunggu Admin')

export function transition(r: Temuan, u: User, approve: boolean, alasan = '', now = new Date()): Temuan {
  if (!canValidate(u, r) || (!approve && !alasan.trim())) return r
  const status: Status = !approve ? 'Ditolak' : u.peran === 'SPV' ? 'Menunggu Admin' : 'Tervalidasi'
  return { ...r, status, alasan: approve ? '' : alasan.trim(), log: [...(r.log || []), `${u.nama}: ${status} (${now.toLocaleString('id-ID')})`] }
}

// awalan =+-@ diberi kutip agar tidak dijalankan sebagai rumus di spreadsheet
const cell = (v: unknown) => '"' + String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"'
export const toCsv = (rows: Temuan[]) =>
  [[...FIELDS, 'status', 'oleh', 'alasan'].join(','),
    ...rows.map(r => [...FIELDS.map(k => r[k]), statusOf(r), r.oleh || '', r.alasan || ''].map(cell).join(','))].join('\n')
