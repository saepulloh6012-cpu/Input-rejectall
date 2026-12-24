import { useEffect, useRef, useState, type ReactNode } from 'react'

export const Err = ({ show }: { show: boolean }) => (show ? <div className="err">ⓘ Wajib diisi</div> : null)

type Props = {
  id: string; title: string; value: string; list: string[]; onChange: (v: string) => void
  empty?: string; clearable?: boolean; disabled?: boolean; error?: boolean
}

/** Field pilihan dengan bottom sheet dan pencarian. */
export function Picker({ id, title, value, list, onChange, empty = 'Belum ada pilihan. Isi field sebelumnya dulu.', clearable = true, disabled, error = false }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <div id={`v-${id}`}>
      <button type="button" className="fld" disabled={disabled} aria-label={`${title}: ${value || 'belum dipilih'}`} onClick={() => setOpen(true)}>
        <span className={value ? '' : 'ph'}>{value || 'Pilih'}</span><span>▾</span>
      </button>
      {open && (
        <Sheet title={title} count={list.length} onClose={() => setOpen(false)} onClear={clearable ? () => { onChange(''); setOpen(false) } : undefined}>
          {q => list.length
            ? list.filter(v => v.toLowerCase().includes(q)).map(v => (
              <label key={v}><input type="radio" name="o" checked={v === value} onChange={() => { onChange(v); setOpen(false) }} />{v}</label>
            ))
            : empty}
        </Sheet>
      )}
      <Err show={error} />
    </div>
  )
}

function Sheet({ title, count, onClose, onClear, children }: { title: string; count: number; onClose: () => void; onClear?: () => void; children: (q: string) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState('')
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog id="dlg" ref={ref} onClose={onClose}>
      <h3 id="dt">{title}</h3>
      <div className="s" hidden={count <= 7}><input id="cari" placeholder="Cari" aria-label="Cari" value={q} onChange={e => setQ(e.target.value)} /></div>
      <div id="opts">{children(q.toLowerCase())}</div>
      <div className="f">
        <button type="button" id="clr" style={{ visibility: onClear ? undefined : 'hidden' }} onClick={onClear}>Kosongkan</button>
        <button type="button" id="done" onClick={onClose}>Selesai</button>
      </div>
    </dialog>
  )
}
