import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { LocalRec } from '../db';
import { fmt } from '../domain';
import { banding, KOLOM, kolom, lolos, nilaiBaris, ringkasan, RINGKAS, tampil, type Kolom, type Saring } from '../kolom';

export type Urut = { k: string; arah: 1 | -1 };
type Props = {
  rows: LocalRec[]; // halaman yang tampil
  semua: LocalRec[]; // semua baris setelah difilter
  dasar: LocalRec[]; // sebelum filter kolom, untuk daftar pilihan filter
  awal: number; urut: Urut; onUrut: (u: Urut) => void; saring: Saring; onSaring: (s: Saring) => void;
  pilih: Set<string>; onPilih: (s: Set<string>) => void; onBuka: (uid: string) => void;
  tampak: Kolom[]; onTampak: (id: string[]) => void;
};

const lencana = (s: string) => <span className={'badge s' + s.replace(/ /g, '')}>{s}</span>;
const kelas = (k: Kolom) => (k.id === 'Nama Item' ? 'nama' : k.jenis === 'angka' ? 'n' : undefined);
const tutupDiLuar = (e: React.MouseEvent<HTMLDialogElement>) => { if (e.target === e.currentTarget) e.currentTarget.close(); };
const buka = (d: HTMLDialogElement | null) => { if (d && !d.open) d.showModal(); };

export default function Tabel({ rows, semua, dasar, awal, urut, onUrut, saring, onSaring, pilih, onPilih, onBuka, tampak, onTampak }: Props) {
  const [penuh, setPenuh] = useState(false);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number }>();
  const [aturKolom, setAturKolom] = useState(false);
  useEffect(() => {
    if (!penuh) return;
    const tutup = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setPenuh(false); };
    addEventListener('keydown', tutup);
    return () => removeEventListener('keydown', tutup);
  }, [penuh]);
  const total = useMemo(() => ringkasan(semua), [semua]);
  const jumlah: Record<string, number> = { 'Jumlah Pipa Reject': total.qty, 'Total Berat': total.kg, 'Total Harga': total.rp };
  const semuaDipilih = !!semua.length && semua.every(r => pilih.has(r.uid));
  const ganti = (uid: string) => { const s = new Set(pilih); if (!s.delete(uid)) s.add(uid); onPilih(s); };
  const aktif = Object.keys(saring);
  return (
    <div className={'lembar' + (penuh ? ' penuh' : '')}>
      <div className="alat">
        <span>{fmt(semua.length)} baris</span>
        <button type="button" onClick={() => setAturKolom(true)}>Atur kolom</button>
        <button type="button" aria-pressed={penuh} onClick={() => setPenuh(!penuh)}>{penuh ? 'Tutup layar penuh' : 'Layar penuh'}</button>
      </div>
      {!!aktif.length && (
        <div className="saringaktif" aria-label="Filter aktif">
          {aktif.map(id => (
            <button type="button" key={id} aria-label={'Hapus filter ' + kolom(id).judul} onClick={() => { const { [id]: _, ...sisa } = saring; onSaring(sisa); }}>
              <b>{kolom(id).judul}:</b> {saring[id].length > 2 ? `${saring[id].length} nilai` : saring[id].map(v => v || '(kosong)').join(', ') || 'tidak ada'} <span aria-hidden="true">✕</span>
            </button>
          ))}
          <button type="button" className="semua" onClick={() => onSaring({})}>Hapus semua filter</button>
        </div>
      )}
      <div className="tbl" tabIndex={0} role="region" aria-label="Tabel temuan">
        <table>
          <thead>
            <tr>
              <th><input type="checkbox" aria-label="Pilih semua baris" checked={semuaDipilih} onChange={() => onPilih(new Set(semuaDipilih ? [] : semua.map(r => r.uid)))} /></th>
              {tampak.map(k => (
                <th key={k.id} className={kelas(k)} aria-sort={urut.k === k.id ? (urut.arah === 1 ? 'ascending' : 'descending') : undefined}>
                  <button type="button" aria-haspopup="dialog" aria-label={`Urutkan dan filter ${k.judul}`} className={saring[k.id] ? 'tersaring' : undefined}
                    onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ id: k.id, x: Math.max(8, Math.min(r.left, innerWidth - 296)), y: Math.min(r.bottom + 4, innerHeight - 420) }); }}>
                    <span>{k.judul}</span><i aria-hidden="true">{urut.k === k.id ? (urut.arah === 1 ? '↑' : '↓') : '▾'}</i>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, n) => {
              const isi = nilaiBaris(r);
              return (
                <tr key={r.uid} data-s={r.status} className={pilih.has(r.uid) ? 'dipilih' : undefined} onClick={() => onBuka(r.uid)}>
                  <th scope="row" onClick={e => e.stopPropagation()}>
                    <label><input type="checkbox" aria-label={`Pilih baris ${awal + n + 1}`} checked={pilih.has(r.uid)} onChange={() => ganti(r.uid)} /><span>{awal + n + 1}</span></label>
                  </th>
                  {tampak.map((k, i) => {
                    const t = k.id === 'Status' ? lencana(r.status) : tampil(k, isi[k.i]);
                    // sel pertama berupa tombol supaya rincian bisa dibuka lewat keyboard
                    return <td key={k.id} className={kelas(k)}>{i ? t : <button type="button" className="rinci" aria-label={`Rincian baris ${awal + n + 1}`}>{t}</button>}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><th>Σ</th>{tampak.map(k => <td key={k.id} className={kelas(k)}>{k.id in jumlah ? fmt(jumlah[k.id]) : ''}</td>)}</tr></tfoot>
        </table>
      </div>
      {menu && <MenuKolom key={menu.id} k={kolom(menu.id)} posisi={menu} dasar={dasar} saring={saring} onSaring={onSaring} urut={urut} onUrut={onUrut} tutup={() => setMenu(undefined)} />}
      {aturKolom && <AturKolom tampak={tampak.map(k => k.id)} onTampak={onTampak} tutup={() => setAturKolom(false)} />}
    </div>
  );
}

type PropMenu = { k: Kolom; posisi: { x: number; y: number }; dasar: LocalRec[]; saring: Saring; onSaring: (s: Saring) => void; urut: Urut; onUrut: (u: Urut) => void; tutup: () => void };
/** Menu kepala kolom seperti AutoFilter Excel: urutkan, cari, dan centang nilai. */
function MenuKolom({ k, posisi, dasar, saring, onSaring, urut, onUrut, tutup }: PropMenu) {
  // pilihan mengikuti filter kolom lain, seperti Excel
  const nilai = useMemo(() => {
    const hitung = new Map<string, { asli: string; n: number }>();
    for (const r of lolos(dasar, saring, k.id)) {
      const asli = nilaiBaris(r as LocalRec)[k.i];
      const t = tampil(k, asli);
      const x = hitung.get(t);
      if (x) x.n++; else hitung.set(t, { asli, n: 1 });
    }
    return [...hitung].sort((a, b) => banding(k, a[1].asli, b[1].asli));
  }, [k, dasar, saring]);
  const [cari, setCari] = useState('');
  const [centang, setCentang] = useState(() => new Set(saring[k.id] ?? nilai.map(v => v[0])));
  const cocok = nilai.filter(v => (v[0] || '(kosong)').toLowerCase().includes(cari.trim().toLowerCase()));
  const terpilih = cocok.filter(v => centang.has(v[0]));
  const semuaCentang = terpilih.length === cocok.length;
  const terapkan = () => {
    const { [k.id]: _, ...sisa } = saring;
    onSaring(terpilih.length === nilai.length ? sisa : { ...sisa, [k.id]: terpilih.map(v => v[0]) });
    tutup();
  };
  const urutkan = (arah: 1 | -1) => { onUrut({ k: k.id, arah }); tutup(); };
  const naik = k.jenis === 'angka' ? 'Terkecil dulu' : k.jenis === 'tanggal' ? 'Terlama dulu' : 'A ke Z';
  const turun = k.jenis === 'angka' ? 'Terbesar dulu' : k.jenis === 'tanggal' ? 'Terbaru dulu' : 'Z ke A';
  return (
    <dialog className="menukolom" aria-label={'Filter ' + k.judul} style={{ '--x': posisi.x + 'px', '--y': Math.max(8, posisi.y) + 'px' } as CSSProperties} ref={buka} onClose={tutup} onClick={tutupDiLuar}>
      <form onSubmit={e => { e.preventDefault(); terapkan(); }}>
        <h3>{k.judul}</h3>
        <div className="urut">
          <button type="button" aria-pressed={urut.k === k.id && urut.arah === 1} onClick={() => urutkan(1)}>↑ {naik}</button>
          <button type="button" aria-pressed={urut.k === k.id && urut.arah === -1} onClick={() => urutkan(-1)}>↓ {turun}</button>
        </div>
        <input type="search" aria-label="Cari nilai" placeholder="Cari nilai" value={cari} onChange={e => { setCari(e.target.value); if (e.target.value) setCentang(new Set(nilai.map(v => v[0]))); }} />
        <label className="opsi semua"><input type="checkbox" checked={semuaCentang} onChange={() => { const s = new Set(centang); cocok.forEach(v => (semuaCentang ? s.delete(v[0]) : s.add(v[0]))); setCentang(s); }} /><span>Pilih semua</span></label>
        <div className="daftar">
          {cocok.slice(0, 200).map(([t, { n }]) => (
            <label className="opsi" key={t}><input type="checkbox" checked={centang.has(t)} onChange={() => { const s = new Set(centang); if (!s.delete(t)) s.add(t); setCentang(s); }} /><span>{t || '(kosong)'}</span><small>{fmt(n)}</small></label>
          ))}
          {cocok.length > 200 && <p>{fmt(cocok.length - 200)} nilai lain. Ketik untuk mempersempit.</p>}
          {!cocok.length && <p>Tidak ada nilai yang cocok.</p>}
        </div>
        <div className="act"><button type="button" onClick={tutup}>Batal</button><button type="submit" className="ok" disabled={!terpilih.length}>Terapkan</button></div>
      </form>
    </dialog>
  );
}

function AturKolom({ tampak, onTampak, tutup }: { tampak: string[]; onTampak: (id: string[]) => void; tutup: () => void }) {
  const ubah = (id: string) => {
    const s = tampak.includes(id) ? tampak.filter(x => x !== id) : [...tampak, id];
    if (s.length) onTampak(s);
  };
  return (
    <dialog className="menukolom atur" aria-label="Atur kolom" ref={buka} onClose={tutup} onClick={tutupDiLuar}>
      <form method="dialog">
        <h3>Atur kolom</h3>
        <div className="urut">
          <button type="button" onClick={() => onTampak(RINGKAS)}>Ringkas</button>
          <button type="button" onClick={() => onTampak(KOLOM.map(k => k.id))}>Semua kolom</button>
        </div>
        <div className="daftar">
          {KOLOM.map(k => <label className="opsi" key={k.id}><input type="checkbox" checked={tampak.includes(k.id)} onChange={() => ubah(k.id)} /><span>{k.id}</span></label>)}
        </div>
        <div className="act"><button className="ok">Selesai</button></div>
      </form>
    </dialog>
  );
}
