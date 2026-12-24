import { memo, useDeferredValue, useRef, useState } from 'react'
import { useSaveTemuan } from '../data/queries'
import { ANTAR, isBox } from '../domain/master'
import { STATUS, canValidate, search, statusOf, toCsv, transition, visibleTo } from '../domain/records'
import type { Temuan, User } from '../domain/types'

const PAGE = 30

export default function DataPage({ records, user, onInput }: { records: Temuan[]; user: User; onInput?: () => void }) {
  const [filter, setFilter] = useState('Semua')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [csv, setCsv] = useState(false)
  const [copied, setCopied] = useState('')
  const save = useSaveTemuan()
  const q = useDeferredValue(query)

  const all = visibleTo(records, user)
  const list = search(all.filter(r => filter === 'Semua' || statusOf(r) === filter), q).reverse()
  const filtered = filter !== 'Semua' || !!q.trim()
  const text = csv ? toCsv(list) : ''

  const decide = async (r: Temuan, approve: boolean, alasan: string) => {
    const next = transition(r, user, approve, alasan)
    if (next !== r) setCopied((await save.mutateAsync(next)) ? '' : 'Perubahan hanya tersimpan sementara.')
  }

  return (
    <section id="p1">
      <p id="sum">{list.length} temuan{user.peran === 'SPV' ? ` di ${user.plant}` : ''}</p>
      <input id="q" type="search" placeholder="Cari item, Box ID, article number" aria-label="Cari temuan" value={query} onChange={e => { setQuery(e.target.value); setLimit(PAGE) }} />
      <div id="list">
        <div className="chips">
          {['Semua', ...STATUS].map(n => <button type="button" key={n} className={n === filter ? 'on' : ''} onClick={() => { setFilter(n); setLimit(PAGE) }}>
            {n} ({all.filter(r => n === 'Semua' || statusOf(r) === n).length})
          </button>)}
        </div>
        {list.slice(0, limit).map(r => <Card key={r.id} r={r} actions={canValidate(user, r)} onDecide={decide} />)}
        {list.length > limit && <button type="button" className="add" style={{ marginTop: 12 }} onClick={() => setLimit(limit + PAGE)}>Muat lagi ({list.length - limit})</button>}
        {!list.length && <div className="empty">
          <b>{filtered ? 'Tidak ada yang cocok' : 'Belum ada temuan'}</b>
          <span>{filtered ? 'Ubah kata cari atau pilih status lain.' : 'Temuan yang disimpan akan muncul di sini.'}</span>
          {!filtered && onInput && <><br /><button type="button" onClick={onInput}>Input temuan</button></>}
        </div>}
      </div>
      <details id="ekspor" onToggle={e => setCsv(e.currentTarget.open)}>
        <summary>Ekspor CSV</summary>
        <textarea id="csv" rows={6} readOnly aria-label="Data CSV" value={text} />
        <button type="button" className="go" id="copy" onClick={async () => {
          try { await navigator.clipboard.writeText(text); setCopied('CSV disalin.') } catch { setCopied('Tekan lama pada teks, lalu pilih Salin.') }
        }}>Salin CSV</button>
      </details>
      <p id="cm" role="status">{copied}</p>
    </section>
  )
}

type CardProps = { r: Temuan; actions: boolean; onDecide: (r: Temuan, approve: boolean, alasan: string) => void }

const Card = memo(function Card({ r, actions, onDecide }: CardProps) {
  const [reason, setReason] = useState('')
  const [need, setNeed] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const status = statusOf(r)
  return (
    <div className="card" data-s={status}>
      <div className="hd">
        <div className="lead">{r.foto64 && <img className="thumb" src={r.foto64} alt="" loading="lazy" decoding="async" />}<b>{r.item}</b></div>
        <span className={`badge s${status.replaceAll(' ', '')}`}>{status}</span>
      </div>
      <p>{r.plant}, {r.tgl}, oleh {r.oleh || r.pic}</p>
      {r.asalplant && <p>Dari {r.asalplant}. No. SJ: {r.nosj || '-'}. Kirim: {r.tglkirim || '-'}. Sampai: {r.tglsampai || '-'}</p>}
      <p>{r.asal}: {r.defect} ({r.kategori || '-'})</p>
      <div className="nums">
        {[['Qty', `${r.qty} pcs`], ['Tonase', `${r.tonase || '0'} ton`], ['Nilai', `Rp ${r.total || '0'}`]].map(([t, v]) => <div key={t}><small>{t}</small><b>{v}</b></div>)}
      </div>
      <details>
        <summary>Detail dan bukti</summary>
        {r.boxid && <p>Box ID: {r.boxid}. Article number: {r.artikel}</p>}
        <p>Jenis: {r.jenis}{isBox(r.jenis) || r.asal === ANTAR ? '' : `. Coretan: ${r.warna}. Rak: ${r.rak || '-'}. Tumpak: ${r.tumpak || '-'}`}</p>
        {r.foto64 ? <img src={r.foto64} alt="Bukti temuan" loading="lazy" decoding="async" /> : <p>Tidak ada foto.</p>}
        {r.log?.map((x, i) => <p key={i}>{x}</p>)}
      </details>
      {r.alasan && <p className="why">Alasan ditolak: {r.alasan}</p>}
      {actions && <>
        <input ref={input} className={need ? 'why-req' : ''} aria-invalid={need} aria-label="Alasan ditolak" value={reason} onChange={e => setReason(e.target.value)}
          placeholder={need ? 'Tulis alasan dulu untuk menolak' : 'Alasan jika ditolak'} />
        <div className="act">
          <button type="button" className="del" onClick={() => {
            if (reason.trim()) return onDecide(r, false, reason)
            setNeed(true); input.current?.focus()
          }}>Tolak</button>
          <button type="button" className="ok" onClick={() => onDecide(r, true, '')}>Validasi</button>
        </div>
      </>}
    </div>
  )
}, (a, b) => a.r === b.r && a.actions === b.actions)
