import { useState } from 'react'
import { useSaveMaster } from '../data/queries'
import { JENIS, PERAN, PLANTS, ensureAdmin, lines } from '../domain/master'
import type { Master, Plant } from '../domain/types'
import TextTable from '../ui/TextTable'

const TABS = ['Jenis item', 'PIC', 'Coretan', 'Item', 'Defect', 'User', 'Rak']

/** Perubahan ditahan sebagai draf sampai tombol simpan ditekan. */
export default function SettingsPage({ master }: { master: Master }) {
  const [draft, setDraft] = useState(master)
  const [plant, setPlant] = useState(PLANTS[0])
  const [tab, setTab] = useState(0)
  const [bulk, setBulk] = useState('')
  const [note, setNote] = useState('')
  const [dirty, setDirty] = useState(false)
  const [version, setVersion] = useState(0)
  const save = useSaveMaster()

  const d = draft.plant[plant], active = d.jenis || JENIS
  const edit = (next: Master) => { setDraft(next); setDirty(true); setNote('Ada perubahan yang belum disimpan.') }
  const editPlant = (p: Partial<Plant>) => edit({ ...draft, plant: { ...draft.plant, [plant]: { ...d, ...p } } })
  const table = (title: string, info: string, columns: Parameters<typeof TextTable>[0]['columns'], value: string, onChange: (v: string) => void) =>
    <TextTable key={`${title}-${plant}-${version}`} title={title} info={info} columns={columns} value={value} onChange={onChange} />

  async function commit() {
    const next = ensureAdmin(draft)
    setDraft(next); setDirty(false); setVersion(version + 1)
    setNote((await save.mutateAsync(next)) ? 'Perubahan tersimpan.' : 'Master hanya berlaku sampai halaman ditutup.')
  }

  return (
    <section id="p2">
      <div id="mf">
        <div className="ch"><h2>Konfigurasi plant</h2><small>Atur master data untuk tiap plant.</small></div>
        <select className="pl" aria-label="Plant" value={plant} onChange={e => setPlant(e.target.value)}>{PLANTS.map(p => <option key={p}>{p}</option>)}</select>
        <div className="stat">
          {[['Jenis', active.length], ['PIC', lines(d.pic).length], ['Coretan', lines(d.warna).length], ['Item', lines(d.item).length]].map(([t, n]) => <div key={t}><b>{n}</b><small>{t}</small></div>)}
        </div>
        <div className="tabs">{TABS.map((t, i) => <button type="button" key={t} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{t}</button>)}</div>
        {tab === 0 && <div className="card">
          <div className="ch"><b>Jenis item aktif</b><small>Hanya yang aktif muncul di form {plant}.</small></div>
          {JENIS.map(j => <label className="sw" key={j}>{j}<input type="checkbox" checked={active.includes(j)}
            onChange={e => editPlant({ jenis: JENIS.filter(y => (y === j ? e.target.checked : active.includes(y))) })} /></label>)}
        </div>}
        {tab === 1 && table('Daftar PIC', `Nama yang bisa dipilih di ${plant}.`, [{ t: 'Nama PIC' }], d.pic, pic => editPlant({ pic }))}
        {tab === 2 && table('Warna coretan', `Standar coretan ${plant}.`, [{ t: 'Warna' }], d.warna, warna => editPlant({ warna }))}
        {tab === 3 && table('Master item', `Item, article number, harga, dan berat di ${plant}.`,
          [{ t: 'Jenis', o: JENIS }, { t: 'Nama item' }, { t: 'Article number' }, { t: 'Harga (Rp)', num: true }, { t: 'Berat (kg)', num: true }], d.item, item => editPlant({ item }))}
        {tab === 4 && <>
          {table('Jenis defect', 'Berlaku untuk semua plant, sesuai asal reject.', [{ t: 'Asal reject' }, { t: 'Jenis defect' }], draft.defect, defect => edit({ ...draft, defect }))}
          {table('Category defect', 'Pilih jenis item untuk tiap category. Semua = muncul di semua jenis.',
            [{ t: 'Category' }, { t: 'Berlaku untuk', o: ['Semua', ...JENIS] }], draft.kategori, kategori => edit({ ...draft, kategori }))}
        </>}
        {tab === 5 && table('Manajemen user', 'Nama, peran, dan plant tiap pengguna.',
          [{ t: 'Nama' }, { t: 'Peran', o: PERAN }, { t: 'Plant', o: PLANTS }], draft.users, users => edit({ ...draft, users }))}
        {tab === 6 && <>
          {table('Master rak', `Rak yang bisa dipilih di ${plant}.`, [{ t: 'Kode rak' }], d.rak, rak => editPlant({ rak }))}
          <div className="card">
            <label htmlFor="massal">Tambah banyak sekaligus (satu rak per baris)</label>
            <textarea id="massal" rows={3} value={bulk} onChange={e => setBulk(e.target.value)} />
            <button type="button" className="add" onClick={() => {
              const baru = lines(bulk).map(x => x.replace(/\|/g, ' '))
              if (!baru.length) return
              editPlant({ rak: [...new Set([...lines(d.rak), ...baru])].join('\n') }); setBulk(''); setVersion(version + 1)
            }}>Masukkan ke daftar</button>
          </div>
        </>}
      </div>
      <button type="button" className={dirty ? 'go dirty' : 'go'} id="save" onClick={commit}>Simpan perubahan</button>
      <p id="sm" role="status">{note}</p>
    </section>
  )
}
