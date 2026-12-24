import { useState } from 'react'
import { demoRecords } from '../domain/demo'
import { PLANTS } from '../domain/master'
import { fmt, num, statusOf } from '../domain/records'
import type { Temuan } from '../domain/types'

function Kpi({ rows }: { rows: Temuan[] }) {
  const sum = (k: 'qty' | 'tonase' | 'total') => fmt(rows.reduce((t, r) => t + num(r[k]), 0))
  return (
    <div className="kpi">
      {[['Temuan', rows.length], ['Qty reject', sum('qty')], ['Tonase', sum('tonase')], ['Nilai (Rp)', sum('total')]].map(([t, v]) => <div key={t}><small>{t}</small><b>{v}</b></div>)}
    </div>
  )
}

export default function DashboardPage({ records }: { records: Temuan[] }) {
  const [choice, setChoice] = useState<boolean>()
  const demo = choice ?? !records.length // otomatis tampil selama belum ada data asli
  const ok = (demo ? demoRecords() : records).filter(r => statusOf(r) !== 'Ditolak')
  const count: Record<string, number> = {}
  ok.forEach(r => (r.defect || '-').split(', ').forEach(x => (count[x] = (count[x] || 0) + 1)))
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 5)
  return (
    <section id="p3">
      <h2>Monitoring semua plant</h2><small>Temuan yang ditolak tidak dihitung.</small>
      {demo && <p className="demo" role="note"><b>DATA CONTOH</b> Angka di bawah bukan data asli.</p>}
      <button type="button" className="add" aria-pressed={demo} onClick={() => setChoice(!demo)}>{demo ? 'Tampilkan data asli' : 'Tampilkan data contoh'}</button>
      <Kpi rows={ok} />
      {PLANTS.map(p => {
        const a = ok.filter(r => r.plant === p), valid = a.filter(r => statusOf(r) === 'Tervalidasi').length
        return <div className="card" key={p}><b>{p}</b><Kpi rows={a} /><p>Menunggu validasi: {a.length - valid}. Tervalidasi: {valid}</p></div>
      })}
      <div className="card">
        <b>Defect terbanyak</b>
        {top.map(([x, v]) => <div className="bar2" key={x}><span>{x} ({v})</span><i style={{ width: `${(v / top[0][1]) * 100}%` }} /></div>)}
        {!top.length && <p>Belum ada temuan.</p>}
      </div>
    </section>
  )
}
