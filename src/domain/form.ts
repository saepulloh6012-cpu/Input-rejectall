import { ANTAR, KATEGORI_ANTAR, JENIS, PLANTS, SEMUA_PLANT, defectList, isBox, items, kategoriList, lines } from './master'
import { fmt } from './records'
import { FIELDS, type Draft, type Master, type User } from './types'

export const today = (n = new Date()) => new Date(n.getTime() - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const qtyOk = (v: string) => Number.isInteger(+v) && +v > 0
export const emptyDraft = (): Draft =>
  ({ ...Object.fromEntries(FIELDS.map(k => [k, ''])), tgl: today(), qty: '1', defect: [] }) as unknown as Draft

export const isAntar = (d: Draft) => d.asal === ANTAR
export const noLocation = (d: Draft) => isBox(d.jenis) || isAntar(d)

export function options(m: Master, d: Draft, u: User) {
  const p = m.plant[d.plant]
  return {
    asalplant: SEMUA_PLANT.filter(x => x !== d.plant),
    plant: PLANTS,
    pic: u.peran === 'PIC' ? [u.nama] : lines(p?.pic),
    jenis: p ? p.jenis || JENIS : [],
    item: items(m, d.plant, d.jenis).map(x => x[1]),
    kategori: kategoriList(m, d.asal, d.jenis),
    rak: lines(p?.rak),
    warna: lines(p?.warna),
    defect: defectList(m, d.asal),
  }
}

const rupiah = (s?: string) => (s ? +(/^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s) : NaN)

export function amounts(m: Master, d: Draft) {
  const x = items(m, d.plant, d.jenis).find(a => a[1] === d.item) || []
  const q = Math.max(0, +d.qty), h = rupiah(x[3]), b = x[4] ? +x[4].replace(',', '.') : NaN
  return {
    harga: h >= 0 ? fmt(h, 4) : '',
    total: h >= 0 ? fmt(h * q, 4) : '',
    tonase: b >= 0 ? fmt((b * q) / 1000, 4) : '',
  }
}

/** Menegakkan aturan antar field setelah perubahan. Idempoten. */
export function reconcile(m: Master, d: Draft, u: User): Draft {
  const n = { ...d }
  if (u.peran === 'PIC') n.plant = u.plant
  const o = () => options(m, n, u)
  const keep = (k: 'pic' | 'jenis' | 'item' | 'kategori' | 'rak' | 'warna' | 'asalplant', list: string[]) => { if (!list.includes(n[k])) n[k] = '' }
  if (u.peran === 'PIC') n.pic = u.nama
  keep('jenis', o().jenis)
  if (!n.jenis && o().jenis.length === 1) n.jenis = o().jenis[0]
  keep('pic', o().pic)
  if (!n.pic && o().pic.length === 1) n.pic = o().pic[0]
  keep('item', o().item)
  keep('rak', o().rak)
  keep('warna', o().warna)
  n.defect = n.defect.filter(x => o().defect.includes(x))
  if (isAntar(n)) { n.kategori = KATEGORI_ANTAR; keep('asalplant', o().asalplant) }
  else { keep('kategori', o().kategori); n.asalplant = n.nosj = n.tglkirim = n.tglsampai = '' }
  if (noLocation(n)) n.rak = n.tumpak = n.warna = ''
  if (!isBox(n.jenis)) n.scan = n.boxid = n.artikel = ''
  return n
}

/** Perubahan satu field, termasuk field turunan yang harus dikosongkan. */
export function change(m: Master, d: Draft, u: User, k: keyof Draft, v: string): Draft {
  const n = { ...d, [k]: v } as Draft
  if (k === 'plant' || k === 'jenis') n.scan = n.boxid = n.artikel = n.item = ''
  if (k === 'asal' && v !== d.asal) { n.defect = []; if (d.asal === ANTAR) n.kategori = '' }
  return reconcile(m, n, u)
}

export function scan(m: Master, d: Draft, text: string): { draft: Draft; msg: string } {
  const k = text.trim(), a = k.split('|').map(x => x.trim()), ok = a.length === 2 && !!a[0] && !!a[1]
  const draft = { ...d, scan: text, boxid: ok ? a[0] : '', artikel: ok ? a[1] : '' }
  if (!k) return { draft, msg: '' }
  if (!ok) return { draft: { ...draft, item: '' }, msg: 'Format barcode salah. Harus BoxID|Article number.' }
  const hit = items(m, d.plant, d.jenis).find(x => x[2] === a[1])
  return { draft: { ...draft, item: hit ? hit[1] : '' }, msg: hit ? '' : `Article number ${a[1]} belum ada di Master item ${d.jenis} ${d.plant}.` }
}

export const LABEL = {
  tgl: 'Tanggal temuan', asal: 'Asal reject', asalplant: 'Asal plant', plant: 'Asal plant', pic: 'Nama yang menemukan',
  jenis: 'Jenis item', item: 'Nama item', defect: 'Jenis defect', kategori: 'Kategori defect', qty: 'Qty reject',
  warna: 'Warna coretan', rak: 'Asal rak',
} as const
export const label = (k: keyof typeof LABEL, d: Draft) => (k === 'plant' && isAntar(d) ? 'Plant penerima' : LABEL[k])

const REQUIRED = ['tgl','asal','asalplant','plant','pic','jenis','item','defect','kategori','qty','warna'] as const
export type Required = (typeof REQUIRED)[number]
export const required = (d: Draft): Required[] =>
  REQUIRED.filter(k => !(k === 'asalplant' && !isAntar(d)) && !(k === 'warna' && noLocation(d)))
export const filled = (d: Draft, k: keyof Draft) => (k === 'defect' ? d.defect.length > 0 : k === 'qty' ? qtyOk(d.qty) : !!d[k])
export const missing = (d: Draft) => required(d).filter(k => !filled(d, k))
