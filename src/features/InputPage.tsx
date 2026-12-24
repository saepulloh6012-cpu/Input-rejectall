import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSaveTemuan } from '../data/queries'
import { amounts, change, emptyDraft, filled, isAntar, label, missing, noLocation, options, reconcile, required, scan, LABEL, type Required } from '../domain/form'
import { isBox, asalList } from '../domain/master'
import { FIELDS, type Draft, type Master, type Temuan, type User } from '../domain/types'
import { Err, Picker } from '../ui/Picker'
import { compress, readBarcode } from '../ui/image'

const BLOCKS: (keyof Draft)[][] = [['tgl','asal','asalplant','plant','pic'], ['jenis','item'], ['defect','kategori','qty'], ['item','qty'], ['warna']]
const SHORT: Record<Required, string> = { tgl: 'Tanggal', asal: 'Asal reject', asalplant: 'Asal plant', plant: 'Plant', pic: 'Nama penemu', jenis: 'Jenis item', item: 'Nama item', defect: 'Jenis defect', kategori: 'Kategori', qty: 'Qty', warna: 'Warna coretan' }

export default function InputPage({ master, user }: { master: Master; user: User }) {
  const [raw, setDraft] = useState(emptyDraft)
  const [msg, setMsg] = useState('')
  const [bad, setBad] = useState<Required[]>([])
  const [toast, setToast] = useState('')
  const [photo, setPhoto] = useState({ url: '', data: '', busy: false })
  const [confirm, setConfirm] = useState(false)
  const photoSeq = useRef(0)
  const form = useRef<HTMLFormElement>(null)
  const save = useSaveTemuan()

  const d = reconcile(master, raw, user)
  const opt = options(master, d, user), money = amounts(master, d), antar = isAntar(d), box = isBox(d.jenis)
  const need = required(d), todo = missing(d)
  const set = (k: keyof Draft, v: string) => setDraft(change(master, d, user, k, v))
  const err = (k: Required) => bad.includes(k) && !filled(d, k)
  const done = (i: number) => (BLOCKS[i].every(k => (need.includes(k as Required) ? filled(d, k) : true)) ? 'blk done' : 'blk')

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t) }, [toast])
  useEffect(() => { if (!confirm) return; const t = setTimeout(() => setConfirm(false), 3000); return () => clearTimeout(t) }, [confirm])
  useEffect(() => () => { if (photo.url) URL.revokeObjectURL(photo.url) }, [photo.url])

  const clearPhoto = () => { photoSeq.current++; setPhoto({ url: '', data: '', busy: false }) }

  async function takePhoto(file?: File) {
    const seq = ++photoSeq.current
    if (!file) return setPhoto({ url: '', data: '', busy: false })
    const url = URL.createObjectURL(file)
    setPhoto({ url, data: '', busy: true })
    let data = ''
    try { data = await compress(file) } catch { setMsg('Foto tidak bisa diproses. Coba ambil ulang.') }
    if (seq === photoSeq.current) setPhoto({ url, data, busy: false })
  }

  function applyScan(text: string) {
    const r = scan(master, d, text)
    setDraft(r.draft); setMsg(r.msg)
  }

  const reveal = (k: string, focus = false) => {
    const t = form.current?.querySelector<HTMLElement>(`#v-${k}`) ?? form.current?.querySelector<HTMLElement>(`#${k}`)
    t?.scrollIntoView({ block: 'center' })
    if (focus) (t?.matches('input') ? t : t?.querySelector('button'))?.focus({ preventScroll: true })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (photo.busy) return setMsg('Foto masih diproses. Tekan Simpan lagi sebentar.')
    setBad(todo)
    if (todo.length) {
      setMsg('Lengkapi: ' + todo.map(k => (k === 'defect' ? 'Jenis defect' : label(k, d))).join(', '))
      setTimeout(() => reveal(todo[0]), 50)
      return
    }
    const values = Object.fromEntries(FIELDS.map(k => [k, k === 'defect' ? d.defect.join(', ') : k in money ? money[k as keyof typeof money] : d[k as Exclude<keyof Draft, 'defect'>]]))
    const record = { ...values, id: Date.now(), oleh: user.nama, status: 'Menunggu SPV', foto64: photo.data } as unknown as Temuan
    setDraft({ ...d, scan: '', boxid: '', artikel: '', item: '', kategori: '', rak: '', tumpak: '', nosj: '', tglkirim: '', tglsampai: '', qty: '1', defect: [] })
    clearPhoto(); setMsg(''); setBad([]); window.scrollTo(0, 0)
    const ok = await save.mutateAsync(record)
    setToast(ok ? 'Temuan tersimpan.' : 'Tersimpan sementara. Salin CSV dulu.')
    if (!ok) setMsg('Tersimpan sementara saja. Salin CSV sebelum menutup halaman.')
  }

  function cancel() {
    if (!confirm) return setConfirm(true)
    setConfirm(false); setDraft({ ...emptyDraft(), tgl: d.tgl }); setBad([]); setMsg(''); clearPhoto()
  }

  const text = (k: 'tumpak' | 'nosj' | 'tgl' | 'tglkirim' | 'tglsampai', type = 'text') =>
    <input id={k} type={type} autoComplete="off" value={d[k]} onChange={e => set(k, e.target.value)} />
  const picker = (k: 'asalplant' | 'plant' | 'jenis' | 'item' | 'kategori' | 'rak' | 'warna', extra: Partial<Parameters<typeof Picker>[0]> = {}) =>
    <Picker id={k} title={label(k, d)} value={d[k]} list={opt[k]} onChange={v => set(k, v)} error={bad.includes(k as Required) && !d[k]} {...extra} />
  const lab = (k: keyof typeof LABEL, req = true) => <label htmlFor={k} className={req ? 'req' : undefined}>{label(k, d)}</label>

  return (
    <form id="p0" noValidate ref={form} onSubmit={submit}>
      <section className={done(0)}><h2 className="sec">Informasi temuan</h2>
        {lab('tgl')}{text('tgl', 'date')}
        <span className="lb">Foto bukti temuan</span>
        <label className="cam">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h4l2-2h4l2 2h4v12H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          <small id="fototxt">{photo.url ? 'Ganti foto' : 'Ambil foto bukti'}</small>
          <input type="file" id="foto" accept="image/*" capture="environment" aria-label="Foto bukti" onChange={e => { void takePhoto(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {photo.url && <img id="prev" src={photo.url} alt="Bukti temuan" />}
        {lab('asal')}
        <div id="v-asal"><div className="seg">
          {asalList(master).map(v => <button type="button" key={v} className={v === d.asal ? 'on' : ''} aria-pressed={v === d.asal} onClick={() => set('asal', v)}>{v}</button>)}
        </div><Err show={err('asal')} /></div>
        {antar && <div id="boxasal">{lab('asalplant')}{picker('asalplant')}</div>}
        {lab('plant')}{picker('plant', { disabled: user.peran === 'PIC' })}
        {lab('pic')}
        <div id="v-pic"><div className="seg">
          {opt.pic.length
            ? opt.pic.map(v => <button type="button" key={v} className={v === d.pic ? 'on' : ''} onClick={() => set('pic', v)}>{v}</button>)
            : <span>Pilih plant dulu.</span>}
        </div><Err show={err('pic')} /></div>
      </section>

      <section className={done(1)}><h2 className="sec">Item</h2>
        {lab('jenis')}{picker('jenis')}
        {box && <div id="scanbox">
          <label htmlFor="scan">Scan barcode</label>
          <div className="row">
            <input id="scan" placeholder="BoxID|Article number" autoComplete="off" enterKeyHint="done" value={d.scan} onChange={e => applyScan(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
            <label className="cam" style={{ fontSize: 18 }}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zM13 3h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zM13 13h3v3h-3zm5 0h3v3h-3zm-5 5h3v3h-3zm5 0h3v3h-3z" /></svg>
              <input type="file" id="scanfoto" accept="image/*" capture="environment" aria-label="Foto barcode" onChange={async e => {
                const f = e.target.files?.[0]; e.target.value = ''
                if (!f) return
                try { applyScan(await readBarcode(f)) } catch { setMsg('Barcode tidak terbaca. Ketik kodenya di kolom barcode.') }
              }} />
            </label>
          </div>
          <div className="duo">
            <div><label htmlFor="boxid">Box ID</label><input id="boxid" placeholder="–" readOnly value={d.boxid} /></div>
            <div><label htmlFor="artikel">Article number</label><input id="artikel" placeholder="–" readOnly value={d.artikel} /></div>
          </div>
        </div>}
        {lab('item')}{picker('item')}
      </section>

      <section className={done(2)}><h2 className="sec">Defect</h2>
        <label className="req">Jenis defect</label>
        <div id="v-defect"><div className="pick">
          {opt.defect.length
            ? opt.defect.map(v => {
              const on = d.defect.includes(v)
              return <button type="button" key={v} className={on ? 'on' : ''} aria-pressed={on}
                onClick={() => setDraft({ ...d, defect: on ? d.defect.filter(x => x !== v) : opt.defect.filter(x => x === v || d.defect.includes(x)) })}>{v}</button>
            })
            : <span>Pilih asal reject dulu.</span>}
        </div><Err show={err('defect')} /></div>
        {lab('kategori')}{picker('kategori', { clearable: false })}
        {lab('qty')}
        <div className="qty">
          <input type="number" id="qty" min="1" step="1" value={d.qty} onChange={e => set('qty', e.target.value)} />
          {[-1, 1].map(n => <button type="button" key={n} data-d={n} aria-label={n < 0 ? 'Kurangi' : 'Tambah'} onClick={() => set('qty', String(Math.max(1, Math.trunc(+d.qty) + n)))}>{n < 0 ? '−' : '+'}</button>)}
        </div>
        {antar && <div id="boxsj">
          <label htmlFor="nosj">No. SJ</label>{text('nosj')}
          <label htmlFor="tglkirim">Tgl pengiriman</label>{text('tglkirim', 'date')}
          <label htmlFor="tglsampai">Tgl sampai</label>{text('tglsampai', 'date')}
        </div>}
      </section>

      <section className={done(3)}><h2 className="sec">Nilai dan tonase</h2>
        <div className="auto">
          {([['harga', 'Harga satuan (Rp)'], ['total', 'Total harga (Rp)'], ['tonase', 'Tonase (ton)']] as const).map(([k, t]) =>
            <div key={k}><label htmlFor={k}>{t}</label><input id={k} placeholder="–" readOnly value={money[k]} /></div>)}
        </div>
        <p className="note">Otomatis dari Master plant. Angka awal hanya contoh.</p>
      </section>

      {!noLocation(d) && <section className={done(4)}><h2 className="sec">Lokasi dan penanda</h2>
        <div className="duo">
          <div><label htmlFor="rak">Asal rak</label>{picker('rak', { empty: 'Belum ada rak untuk plant ini. Admin bisa menambahkan di Setting, tab Rak.' })}</div>
          <div><label htmlFor="tumpak">Nomor tumpak</label>{text('tumpak')}</div>
        </div>
        {lab('warna')}{picker('warna')}
      </section>}

      <p id="msg" role="status">{msg}</p>
      <div className="bar">
        <div className="prog">
          <progress id="pg" max={need.length} value={need.length - todo.length} aria-label="Kelengkapan" />
          <button type="button" id="jump" onClick={() => todo.length && reveal(todo[0], true)}>
            <span>{todo.length ? `Berikutnya: ${SHORT[todo[0]]}` : 'Semua isian wajib lengkap'}</span>
            <b>{money.total ? `Rp ${money.total}` : todo.length ? `Kurang ${todo.length}` : 'Siap disimpan'}</b>
          </button>
        </div>
        <button type="button" id="cancel" onClick={cancel}>{confirm ? 'Ketuk lagi' : 'Batal'}</button>
        <button className="save">Simpan temuan</button>
      </div>
      {toast && <div id="toast" role="status">{toast}</div>}
    </form>
  )
}
