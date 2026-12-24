import { useRef, useState } from 'react'
import { lines } from '../domain/master'

type Column = { t: string; o?: readonly string[]; num?: boolean }
type Row = { key: number; v: string[] }

/** Editor tabel untuk teks "kolom|kolom" per baris. Baris tanpa isian teks tidak disimpan. */
export default function TextTable({ title, info, columns, value, onChange }: { title: string; info: string; columns: Column[]; value: string; onChange: (v: string) => void }) {
  const seq = useRef(0)
  const make = (v: string[]): Row => ({ key: seq.current++, v: columns.map((c, i) => v[i] || c.o?.[0] || '') })
  const [rows, setRows] = useState(() => lines(value).map(l => make(l.split('|'))))

  const update = (next: Row[]) => {
    setRows(next)
    onChange(next.filter(r => r.v.some((x, i) => !columns[i].o && x.trim()))
      .map(r => r.v.map(x => x.replace(/[|\n]/g, ' ').trim()).join('|')).join('\n'))
  }

  return (
    <div className="card">
      <div className="ch"><b>{title}</b><small>{info}</small></div>
      <div>
        {rows.map(r => (
          <div className={columns.length > 2 ? 'tr multi' : 'tr'} key={r.key}>
            {columns.map((c, i) => {
              const set = (x: string) => update(rows.map(o => (o === r ? { ...o, v: o.v.map((y, j) => (j === i ? x : y)) } : o)))
              return <label key={c.t}>{c.t}
                {c.o ? <select value={r.v[i]} onChange={e => set(e.target.value)}>{c.o.map(o => <option key={o}>{o}</option>)}</select>
                  : <input inputMode={c.num ? 'decimal' : undefined} value={r.v[i]} onChange={e => set(e.target.value)} />}
              </label>
            })}
            <button type="button" className="del" onClick={() => update(rows.filter(o => o !== r))}>Hapus</button>
          </div>
        ))}
      </div>
      <button type="button" className="add" onClick={() => setRows([...rows, make([])])}>+ Tambah baris</button>
    </div>
  )
}
