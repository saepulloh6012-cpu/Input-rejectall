import { useEffect, useRef, useState } from 'react';
import { putKv } from '../db';
import { J, lines, P, plantList, ROLES, users, type Master, type User } from '../domain';
import { enqueue } from '../sync';

const TAB = ['Jenis item', 'PIC', 'Coretan', 'Item', 'Defect', 'User', 'Rak'];
type Col = { t: string; o?: readonly string[]; num?: boolean };

/** Tabel berbasis teks "a|b|c" per baris. Baris kosong tidak ikut tersimpan. */
function Tabel({ judul, info, cols, value, onChange }: { judul: string; info: string; cols: Col[]; value: string; onChange: (v: string) => void }) {
  const id = useRef(0);
  const row = (v: string[]) => ({ id: ++id.current, v: cols.map((c, i) => v[i] || c.o?.[0] || '') });
  const [rows, setRows] = useState(() => lines(value).map(l => row(l.split('|'))));
  const commit = (next: typeof rows) => {
    setRows(next);
    onChange(next.filter(r => r.v.some((x, i) => !cols[i].o && x.trim())).map(r => r.v.map(x => x.replace(/[|\n]/g, ' ').trim()).join('|')).join('\n'));
  };
  return (
    <div className="card">
      <div className="ch"><b>{judul}</b><small>{info}</small></div>
      {rows.map(r => (
        <div className={'tr' + (cols.length > 2 ? ' multi' : '')} key={r.id}>
          {cols.map((c, i) => {
            const set = (x: string) => commit(rows.map(y => (y.id === r.id ? { ...y, v: y.v.map((z, j) => (j === i ? x : z)) } : y)));
            return (
              <label key={c.t}>{c.t}
                {c.o ? <select value={r.v[i]} onChange={e => set(e.target.value)}>{c.o.map(o => <option key={o}>{o}</option>)}</select>
                  : <input inputMode={c.num ? 'decimal' : undefined} value={r.v[i]} onChange={e => set(e.target.value)} />}
              </label>
            );
          })}
          <button type="button" className="del" onClick={() => commit(rows.filter(y => y.id !== r.id))}>Hapus</button>
        </div>
      ))}
      <button type="button" className="add" onClick={() => setRows([...rows, row([])])}>+ Tambah baris</button>
    </div>
  );
}

type Props = {
  master: Master; user: User; onSaved: () => void;
  setPassword?: (nama: string, password: string) => Promise<unknown>;
  akunAda?: () => Promise<string[]>; // nama yang sudah punya kata sandi di server
};
export default function Setting({ master, user, onSaved, setPassword, akunAda }: Props) {
  const [m, setM] = useState(master);
  const [dirty, setDirty] = useState(false);
  const [plant, setPlant] = useState(P[0]);
  const [baru, setBaru] = useState('');
  const [tab, setTab] = useState(0);
  const [massal, setMassal] = useState('');
  const [rakKe, setRakKe] = useState(0);
  const [sm, setSm] = useState('');
  const [akun, setAkun] = useState({ nama: '', password: '' });
  const [versi, setVersi] = useState(0); // tabel dipasang ulang saat master baru masuk dari server
  const [bentrok, setBentrok] = useState(false);
  const diterima = useRef(master);
  const muat = (x: Master) => { setM(x); setVersi(v => v + 1); setDirty(false); setBentrok(false); };
  useEffect(() => {
    if (master === diterima.current) return;
    diterima.current = master;
    if (dirty) setBentrok(true); else if (master !== m) muat(master);
  }, [master]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ada, setAda] = useState<string[]>();
  const cekAkun = () => { akunAda?.().then(setAda, () => setAda(undefined)); };
  useEffect(() => { if (tab === 5) cekAkun(); }, [tab, master]); // eslint-disable-line react-hooks/exhaustive-deps
  const tanpaSandi = ada ? users(master).filter(u => !ada.includes(u.nama)).map(u => u.nama) : [];
  const d = m.plant[plant];
  const touch = (next: Master) => { setM(next); setDirty(true); setSm('Ada perubahan yang belum disimpan.'); };
  const cfg = (p: Partial<typeof d>) => touch({ ...m, plant: { ...m.plant, [plant]: { ...d, ...p } } });
  const key = `${plant}-${tab}-${versi}`;

  async function simpan() {
    const next = users(m).some(u => u.peran === 'Admin') ? m : { ...m, users: `${m.users}\nAdmin|Admin|${P[0]}` };
    try {
      await putKv('master', next);
      await enqueue({ t: 'master', by: user.nama });
      setM(next); setDirty(false); setBentrok(false); setSm('Perubahan tersimpan.'); onSaved();
    } catch { setSm('Gagal menyimpan. Penyimpanan HP mungkin penuh.'); }
  }

  return (
    <section id="p2">
      <div id="mf">
        <div className="ch"><h2>Konfigurasi plant</h2><small>Atur master data untuk tiap plant.</small></div>
        <select className="pl" aria-label="Plant" value={plant} onChange={e => setPlant(e.target.value)}>{plantList(m).map(n => <option key={n}>{n}</option>)}</select>
        <div className="tambahplant">
          <input aria-label="Nama plant baru" placeholder="Nama plant baru" value={baru} onChange={e => setBaru(e.target.value)} />
          <button type="button" disabled={!baru.trim() || plantList(m).some(p => p.toLowerCase() === baru.replace(/\|/g, '').trim().toLowerCase())} onClick={() => {
            const nama = baru.replace(/\|/g, '').trim();
            if (!nama) return;
            touch({ ...m, plant: { ...m.plant, [nama]: { pic: '', warna: '', item: '', rak: '', jenis: [...J] } } });
            setPlant(nama);
            setBaru('');
          }}>Tambah plant</button>
        </div>
        <div className="stat">
          {[['Jenis', d.jenis!.length], ['PIC', lines(d.pic).length], ['Coretan', lines(d.warna).length], ['Item', lines(d.item).length]].map(([t, n]) => <div key={t}><b>{n}</b><small>{t}</small></div>)}
        </div>
        <div className="tabs">{TAB.map((t, i) => <button type="button" key={t} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{t}</button>)}</div>
        {tab === 0 && (
          <div className="card">
            <div className="ch"><b>Jenis item aktif</b><small>Hanya yang aktif muncul di form {plant}.</small></div>
            {J.map(j => <label className="sw" key={j}>{j}<input type="checkbox" checked={d.jenis!.includes(j)} onChange={e => cfg({ jenis: J.filter(y => (y === j ? e.target.checked : d.jenis!.includes(y))) })} /></label>)}
          </div>
        )}
        {tab === 1 && <Tabel key={key} judul="Daftar PIC" info={`Nama yang bisa dipilih di ${plant}.`} cols={[{ t: 'Nama PIC' }]} value={d.pic} onChange={v => cfg({ pic: v })} />}
        {tab === 2 && <Tabel key={key} judul="Warna coretan" info={`Standar coretan ${plant}.`} cols={[{ t: 'Warna' }]} value={d.warna} onChange={v => cfg({ warna: v })} />}
        {tab === 3 && <Tabel key={key} judul="Master item" info={`Item, article number, harga, dan berat di ${plant}.`} cols={[{ t: 'Jenis', o: J }, { t: 'Nama item' }, { t: 'Article number' }, { t: 'Harga (Rp)', num: true }, { t: 'Berat (kg)', num: true }]} value={d.item} onChange={v => cfg({ item: v })} />}
        {tab === 4 && <>
          <Tabel key={`defect-${versi}`} judul="Jenis defect" info="Berlaku untuk semua plant, sesuai asal reject." cols={[{ t: 'Asal reject' }, { t: 'Jenis defect' }, { t: 'Jenis fisik', o: ['Semua', 'Pipa', 'Fitting'] }]} value={m.defect} onChange={v => touch({ ...m, defect: v })} />
          <Tabel key={`kategori-${versi}`} judul="Category defect" info="Pilih jenis item untuk tiap category. Semua = muncul di semua jenis." cols={[{ t: 'Category' }, { t: 'Berlaku untuk', o: ['Semua', ...J] }]} value={m.kategori || ''} onChange={v => touch({ ...m, kategori: v })} />
        </>}
        {tab === 5 && <>
          <Tabel key={`users-${versi}`} judul="Manajemen user" info="Nama, peran, dan plant tiap pengguna." cols={[{ t: 'Nama' }, { t: 'Peran', o: ROLES }, { t: 'Plant', o: plantList(m) }]} value={m.users || ''} onChange={v => touch({ ...m, users: v })} />
          {setPassword && (
            <div className="card">
              <div className="ch"><b>Kata sandi user</b><small>Simpan perubahan user dulu, lalu atur sandinya (min. 8 karakter).</small></div>
              {tanpaSandi.length > 0 && <p className="err">Belum bisa masuk (belum ada sandi): {tanpaSandi.join(', ')}</p>}
              <select aria-label="User" value={akun.nama} onChange={e => setAkun({ ...akun, nama: e.target.value })}><option value="">Pilih user</option>{users(master).map(u => <option key={u.nama} value={u.nama}>{u.nama}{tanpaSandi.includes(u.nama) ? ' (belum ada sandi)' : ''}</option>)}</select>
              <input type="password" aria-label="Kata sandi baru" autoComplete="new-password" value={akun.password} onChange={e => setAkun({ ...akun, password: e.target.value })} />
              <button type="button" className="add" onClick={() => setPassword(akun.nama, akun.password).then(() => { setSm('Kata sandi disimpan.'); setAkun({ nama: '', password: '' }); cekAkun(); }, e => setSm((e as Error).message))}>Simpan sandi</button>
            </div>
          )}
        </>}
        {tab === 6 && <>
          <Tabel key={key + rakKe} judul="Master rak" info={`Rak yang bisa dipilih di ${plant}.`} cols={[{ t: 'Kode rak' }]} value={d.rak || ''} onChange={v => cfg({ rak: v })} />
          <div className="card">
            <label htmlFor="massal">Tambah banyak sekaligus (satu rak per baris)</label>
            <textarea id="massal" rows={3} value={massal} onChange={e => setMassal(e.target.value)} />
            <button type="button" className="add" onClick={() => {
              const baru = lines(massal).map(x => x.replace(/\|/g, ' '));
              if (!baru.length) return;
              cfg({ rak: [...new Set([...lines(d.rak), ...baru])].join('\n') });
              setMassal(''); setRakKe(rakKe + 1);
            }}>Masukkan ke daftar</button>
          </div>
        </>}
      </div>
      {bentrok && (
        <p className="err" role="alert">Konfigurasi baru saja diubah dari perangkat lain. Menyimpan akan menimpanya.{' '}
          <button type="button" className="add" onClick={() => { muat(master); setSm(''); }}>Muat yang terbaru</button></p>
      )}
      <button type="button" className={'go' + (dirty ? ' dirty' : '')} id="save" onClick={simpan}>Simpan perubahan</button>
      <p id="sm" role="status">{sm}</p>
    </section>
  );
}
