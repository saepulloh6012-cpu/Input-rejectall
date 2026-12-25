import { useEffect, useState } from 'react';
import { db, getMaster, type LocalRec } from '../db';
import { defectUntuk, isBox, items, lines, nilai, num, qtyOk, type Master, type User } from '../domain';
import { enqueue } from '../sync';

/** Edit dan hapus temuan untuk SPV (plant-nya) dan Admin. Hapus hanya menandai, datanya tetap tersimpan. */
export default function Aksi({ r, user, onChanged }: { r: LocalRec; user: User; onChanged: () => void }) {
  const [mode, setMode] = useState<'' | 'edit' | 'hapus'>('');
  const simpan = async (rec: LocalRec, apa: string) => {
    const log = [...(r.log || []), `${user.nama}: ${apa} (${new Date().toLocaleString('id-ID')})`];
    await (await db).put('records', { ...rec, log });
    await enqueue(apa === 'Dihapus'
      ? { t: 'status', by: user.nama, uid: r.uid, status: 'Dihapus', alasan: '' }
      : { t: 'edit', by: user.nama, uid: r.uid });
    setMode('');
    onChanged();
  };
  return (
    <div className="aksi" onClick={e => e.stopPropagation()}>
      {mode === 'hapus' ? <>
        <span>Hapus temuan ini?</span>
        <button type="button" className="hapus ya" onClick={() => simpan({ ...r, status: 'Dihapus' }, 'Dihapus')}>Ya, hapus</button>
        <button type="button" onClick={() => setMode('')}>Batal</button>
      </> : <>
        <button type="button" onClick={() => setMode('edit')}>Edit</button>
        <button type="button" className="hapus" onClick={() => setMode('hapus')}>Hapus</button>
      </>}
      {mode === 'edit' && <Edit r={r} tutup={() => setMode('')} simpan={x => simpan(user.peran === 'SPV' ? { ...x, status: 'Menunggu Admin', alasan: '' } : x, 'Diedit')} />}
    </div>
  );
}

function Edit({ r, tutup, simpan }: { r: LocalRec; tutup: () => void; simpan: (r: LocalRec) => void }) {
  const [m, setM] = useState<Master>();
  const [f, setF] = useState(r);
  const [defect, setDefect] = useState(() => r.defect.split(', ').filter(Boolean));
  const [salah, setSalah] = useState('');
  useEffect(() => { getMaster().then(setM); }, []);
  if (!m) return null;
  const daftarItem = items(m, r.plant, r.jenis).map(x => x[1]);
  const pilihanDefect = [...new Set([...defect, ...defectUntuk(m, r.asal, r.jenis, f.item)])];
  const set = (k: keyof LocalRec) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const pilih = (label: string, k: 'kategori' | 'warna' | 'rak', daftar: string[]) => (
    <label>{label}<select value={f[k]} onChange={set(k)}>{[...new Set([f[k], ...daftar])].map(v => <option key={v} value={v}>{v || '-'}</option>)}</select></label>
  );
  const kirim = () => {
    if (f.item !== r.item && !daftarItem.includes(f.item)) return setSalah('Nama item tidak ada di daftar.');
    if (!qtyOk(f.qty)) return setSalah('Qty belum benar.');
    if (!f.tgl || !defect.length) return setSalah('Tanggal dan jenis defect wajib diisi.');
    const faktor = +f.qty / (+r.qty || 1);
    const angka = f.item !== r.item ? nilai(m, f) : {
      harga: r.harga,
      total: r.harga ? (num(r.harga) * +f.qty).toLocaleString('id-ID') : r.total,
      tonase: r.tonase ? (num(r.tonase) * faktor).toLocaleString('id-ID', { maximumFractionDigits: 6 }) : '',
    };
    simpan({ ...f, ...angka, defect: defect.join(', ') });
  };
  const rak = !isBox(r.jenis) && r.asal !== 'Antar Site';
  return (
    <dialog className="edit" ref={d => { if (d && !d.open) d.showModal(); }} onClose={tutup}>
      <h3>Edit temuan</h3>
      <label>Tanggal temuan<input type="date" value={f.tgl} onChange={set('tgl')} /></label>
      <label>Nama item<input list={'item-' + r.uid} value={f.item} onChange={set('item')} /></label>
      <datalist id={'item-' + r.uid}>{daftarItem.map(n => <option key={n} value={n} />)}</datalist>
      <label>Qty<input inputMode="numeric" value={f.qty} onChange={set('qty')} /></label>
      <fieldset><legend>Jenis defect</legend>
        {pilihanDefect.map(d => <label key={d}><input type="checkbox" checked={defect.includes(d)} onChange={e => setDefect(e.target.checked ? [...defect, d] : defect.filter(x => x !== d))} />{d}</label>)}
      </fieldset>
      {pilih('Kategori', 'kategori', lines(m.kategori).map(l => l.split('|')[0].trim()))}
      {rak && <>
        <label>No. Tumpak<input value={f.tumpak} onChange={set('tumpak')} /></label>
        {pilih('Coretan', 'warna', lines(m.plant[r.plant]?.warna))}
        {pilih('Rak', 'rak', ['', ...lines(m.plant[r.plant]?.rak)])}
      </>}
      {salah && <p className="err" role="alert">{salah}</p>}
      <div className="act">
        <button type="button" onClick={tutup}>Batal</button>
        <button type="button" className="ok" onClick={kirim}>Simpan perubahan</button>
      </div>
    </dialog>
  );
}
