import { useState } from 'react';
import type { LocalRec } from '../db';
import { usePhoto } from './Data';

const PER_HALAMAN = 25;
/* Urutan kolom = urutan pemeriksaan QA: lokasi, jenis defect, nomor tumpak, coretan. */
const KOLOM = ['Lokasi temuan', 'Jenis defect', 'No. Tumpak', 'Coretan', 'Nama item', 'Qty', 'Tanggal', 'Status', 'Foto'];

function Foto({ r }: { r: LocalRec }) {
  const [ref, url] = usePhoto(r);
  return (
    <div ref={ref} className="qafoto">
      {url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={'Bukti ' + r.item} /></a> : <span>{r.hasFoto ? 'Memuat…' : 'Tidak ada'}</span>}
    </div>
  );
}

export default function QA({ records }: { records: LocalRec[] }) {
  const [cari, setCari] = useState('');
  const [plant, setPlant] = useState('');
  const [hal, setHal] = useState(0);
  const semuaPlant = [...new Set(records.map(r => r.plant))].sort();
  const kata = cari.trim().toLowerCase();
  const list = records
    .filter(r => (!plant || r.plant === plant) && [r.plant, r.rak, r.defect, r.tumpak, r.warna, r.item].join(' ').toLowerCase().includes(kata))
    .sort((a, b) => b.tgl.localeCompare(a.tgl) || b.id - a.id);
  const halaman = Math.max(1, Math.ceil(list.length / PER_HALAMAN));
  const p = Math.min(hal, halaman - 1);
  return (
    <section id="qa">
      <p id="sum" hidden={!records.length}>{list.length} reject asal Produksi</p>
      <div className="saring" hidden={!records.length}>
        <input type="search" aria-label="Cari" placeholder="Cari defect, tumpak, coretan, item" value={cari} onChange={e => { setCari(e.target.value); setHal(0); }} />
        <select aria-label="Saring plant" value={plant} onChange={e => { setPlant(e.target.value); setHal(0); }}>
          <option value="">Semua plant</option>{semuaPlant.map(n => <option key={n}>{n}</option>)}
        </select>
      </div>
      {!list.length ? <div className="empty">{records.length ? 'Tidak ada yang cocok.' : 'Belum ada reject asal Produksi.'}</div> : (
        <div className="lembar"><div className="tbl"><table className="qatabel">
          <thead><tr>{KOLOM.map(k => <th key={k}>{k}</th>)}</tr></thead>
          <tbody>
            {list.slice(p * PER_HALAMAN, (p + 1) * PER_HALAMAN).map(r => {
              const isi = [<>{r.plant}{r.rak && <small>{r.rak}</small>}</>, r.defect, r.tumpak || '-', r.warna || '-', r.item, r.qty, r.tgl.split('-').reverse().join('/'), r.status, <Foto r={r} />];
              return <tr key={r.uid}>{isi.map((v, i) => <td key={i}>{v}</td>)}</tr>;
            })}
          </tbody>
        </table></div></div>
      )}
      {halaman > 1 && (
        <div className="hal" role="navigation" aria-label="Halaman">
          <button disabled={!p} onClick={() => setHal(p - 1)}>Sebelumnya</button>
          <span role="status">{p + 1} dari {halaman}</span>
          <button disabled={p >= halaman - 1} onClick={() => setHal(p + 1)}>Berikutnya</button>
        </div>
      )}
    </section>
  );
}
