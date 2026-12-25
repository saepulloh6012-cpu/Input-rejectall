import Aksi from './Aksi';
import { Fragment, memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { db, getPhoto, restore, type LocalRec } from '../db';
import { barisSheet, fmt, isBox, num, SHEET, STATUS, toCsv, uom, type Status, type User } from '../domain';
import { api, enqueue, ONLINE_MODE } from '../sync';
import { hapusDummy, isDummy, isiDummy } from '../dummy';

const PERIODE = ['Semua waktu', '7 hari terakhir', '30 hari terakhir', 'Bulan ini'];
const URUT = [['tgl', -1, 'Terbaru'], ['tgl', 1, 'Terlama'], ['total', -1, 'Nilai terbesar'], ['qty', -1, 'Qty terbanyak']] as const;
type Urut = { k: keyof LocalRec; arah: 1 | -1 };
const angka = ['qty', 'total', 'tonase'];
/** Tanggal lokal paling awal untuk periode yang dipilih. */
function sejak(p: number) {
  if (!p) return '';
  const n = new Date();
  const d = p === 3 ? new Date(n.getFullYear(), n.getMonth(), 1) : new Date(n.getFullYear(), n.getMonth(), n.getDate() - (p === 1 ? 6 : 29));
  return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
}
type Props = { records: LocalRec[]; user: User; onChanged: () => void; onInput: () => void };

export default function Data({ records, user, onChanged, onInput }: Props) {
  const [text, setText] = useState('');
  const [kc, setKc] = useState('');
  const [filter, setFilter] = useState('Semua');
  const [hal, setHal] = useState(0);
  const [ukuran, setUkuran] = useState(25);
  const [periode, setPeriode] = useState(0);
  const [plant, setPlant] = useState('');
  const [urut, setUrut] = useState<Urut>({ k: 'tgl', arah: -1 });
  const [contoh, setContoh] = useState(150);
  const [kolom, setKolom] = useState<Record<number, string>>({}); // filter per kolom di tabel, seperti Excel
  const kolomTunda = useDeferredValue(kolom);
  const [csv, setCsv] = useState(false);
  const [cm, setCm] = useState('');
  const [rm, setRm] = useState('');
  useEffect(() => { const t = setTimeout(() => { setKc(text.trim().toLowerCase()); setHal(0); }, 200); return () => clearTimeout(t); }, [text]);
  const deferred = useDeferredValue(kc);
  const dasar = useMemo(() => {
    const mulai = sejak(periode);
    return records.filter(r => r.tgl >= mulai && (!plant || r.plant === plant)
      && [r.item, r.boxid, r.artikel, r.plant, r.defect, r.oleh, r.pic].join(' ').toLowerCase().includes(deferred));
  }, [records, periode, plant, deferred]);
  const list = useMemo(() => {
    const { k, arah } = urut;
    const syarat = Object.entries(kolomTunda).filter(x => x[1].trim()).map(([i, v]) => [+i, v.trim().toLowerCase()] as const);
    const cocok = (r: LocalRec) => { if (!syarat.length) return true; const b = [...barisSheet(r), r.status]; return syarat.every(([i, v]) => b[i].toLowerCase().includes(v)); };
    return dasar.filter(r => (filter === 'Semua' || r.status === filter) && cocok(r)).sort((a, b) =>
      arah * (angka.includes(k) ? num(a[k]) - num(b[k]) : String(a[k] ?? '').localeCompare(String(b[k] ?? ''), 'id')) || b.id - a.id);
  }, [dasar, filter, urut, kolomTunda]);
  const jumlah = useMemo(() => dasar.reduce((n, r) => { n[r.status] = (n[r.status] || 0) + 1; return n; }, {} as Record<string, number>), [dasar]);
  const total = useMemo(() => list.reduce((n, r) => ({ qty: n.qty + num(r.qty), rp: n.rp + num(r.total), ton: n.ton + num(r.tonase) }), { qty: 0, rp: 0, ton: 0 }), [list]);
  const semuaPlant = useMemo(() => [...new Set(records.map(r => r.plant))].sort(), [records]);
  const halaman = Math.max(1, Math.ceil(list.length / ukuran));
  const p = Math.min(hal, halaman - 1);
  const tampil = list.slice(p * ukuran, (p + 1) * ukuran);
  const pindah = (ke: number) => { setHal(ke); document.getElementById('list')?.scrollIntoView({ block: 'start' }); };
  const urutkan = (k: keyof LocalRec) => { setUrut(u => ({ k, arah: u.k === k ? (u.arah === 1 ? -1 : 1) : angka.includes(k) || k === 'tgl' ? -1 : 1 })); setHal(0); };
  const csvText = useMemo(() => (csv ? toCsv(list) : ''), [csv, list]);
  const disaring = filter !== 'Semua' || !!kc || !!periode || !!plant || Object.values(kolom).some(Boolean);
  const bisaTabel = user.peran === 'Admin' || user.peran === 'SPV';
  const [tabel, setTabel] = useState(() => { try { const v = localStorage.getItem('tampilan'); return v ? v === 'tabel' : innerWidth >= 900; } catch { return false; } });
  const pilih = (t: boolean) => { setTabel(t); if (!t) setKolom({}); try { localStorage.setItem('tampilan', t ? 'tabel' : 'kartu'); } catch { /* pilihan tidak diingat */ } };

  return (
    <section id="p1">
      <p id="sum">{fmt(list.length)} temuan{user.peran === 'SPV' ? ' di ' + user.plant : ''}</p>
      <input id="q" type="search" placeholder="Cari item, Box ID, article number" aria-label="Cari temuan" value={text} onChange={e => setText(e.target.value)} />
      <div className="saring">
        <select aria-label="Periode" value={periode} onChange={e => { setPeriode(+e.target.value); setHal(0); }}>{PERIODE.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
        {semuaPlant.length > 1 && <select aria-label="Saring plant" value={plant} onChange={e => { setPlant(e.target.value); setHal(0); }}><option value="">Semua plant</option>{semuaPlant.map(n => <option key={n}>{n}</option>)}</select>}
        <select aria-label="Urutkan" value={URUT.findIndex(u => u[0] === urut.k && u[1] === urut.arah)} onChange={e => { const u = URUT[+e.target.value]; setUrut({ k: u[0], arah: u[1] }); setHal(0); }}>
          {URUT.map((u, i) => <option key={u[2]} value={i}>{u[2]}</option>)}<option value={-1} hidden>Urut kolom</option>
        </select>
      </div>
      {list.length > 0 && (
        <dl className="ringkas">
          {[['Total qty', fmt(total.qty)], ['Total nilai', 'Rp ' + fmt(total.rp)], ['Tonase', fmt(total.ton) + ' ton']].map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      <div id="list">
        <div className="chips">
          {['Semua', ...STATUS.filter(s => s !== 'Dihapus' && (s !== 'Menunggu SPV' || jumlah[s]))].map(n => <button key={n} className={n === filter ? 'on' : ''} onClick={() => { setFilter(n); setHal(0); }}>{n} ({fmt(n === 'Semua' ? dasar.length : jumlah[n] || 0)})</button>)}
        </div>
        {bisaTabel && (
          <div className="mode" role="group" aria-label="Tampilan">
            {[false, true].map(x => <button key={String(x)} aria-pressed={tabel === x} className={tabel === x ? 'on' : ''} onClick={() => pilih(x)}>{x ? 'Tabel' : 'Kartu'}</button>)}
          </div>
        )}
        {bisaTabel && tabel
          ? <Tabel user={user} onChanged={onChanged} rows={tampil} semua={list} awal={p * ukuran} urut={urut} onUrut={urutkan} kolom={kolom} onKolom={k => { setKolom(k); setHal(0); }} />
          : tampil.map((r, i) => (
            <Fragment key={r.uid}>
              {urut.k === 'tgl' && r.tgl !== tampil[i - 1]?.tgl && <h3 className="tgl">{tanggal(r.tgl)}</h3>}
              <Card r={r} user={user} onChanged={onChanged} />
            </Fragment>
          ))}
        {list.length > 25 && (
          <div className="hal" role="navigation" aria-label="Halaman">
            <button disabled={!p} onClick={() => pindah(p - 1)}>Sebelumnya</button>
            <span role="status">{fmt(p * ukuran + 1)}–{fmt(p * ukuran + tampil.length)} dari {fmt(list.length)}</span>
            <button disabled={p >= halaman - 1} onClick={() => pindah(p + 1)}>Berikutnya</button>
            <select aria-label="Baris per halaman" value={ukuran} onChange={e => { setUkuran(+e.target.value); setHal(0); }}>{(bisaTabel && tabel ? [25, 50, 100, 200, 500] : [25, 50, 100]).map(n => <option key={n} value={n}>{n} per halaman</option>)}</select>
          </div>
        )}
        {!list.length && (
          <div className="empty">
            <b>{disaring ? 'Tidak ada yang cocok' : 'Belum ada temuan'}</b>
            <span>{disaring ? 'Ubah kata cari atau pilih status lain.' : 'Temuan yang disimpan akan muncul di sini.'}</span>
            {!disaring && user.peran === 'PIC' && <><br /><button onClick={onInput}>Input temuan</button></>}
          </div>
        )}
      </div>
      <details id="ekspor" onToggle={e => setCsv(e.currentTarget.open)}>
        <summary>Ekspor CSV</summary>
        <textarea id="csv" rows={6} readOnly aria-label="Data CSV" value={csvText} />
        <button type="button" onClick={() => {
          const url = URL.createObjectURL(new Blob(['\ufeff' + csvText], { type: 'text/csv' }));
          Object.assign(document.createElement('a'), { href: url, download: 'temuan-reject.csv' }).click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}>Unduh CSV</button>
        <button className="go" onClick={async () => {
          try { await navigator.clipboard.writeText(csvText); setCm('CSV disalin.'); }
          catch { (document.getElementById('csv') as HTMLTextAreaElement).select(); setCm('Tekan lama pada teks, lalu pilih Salin.'); }
        }}>Salin CSV</button>
        <p role="status">{cm}</p>
      </details>
      {!ONLINE_MODE && (
        <details>
          <summary>Data contoh (dummy)</summary>
          <p>Temuan karangan untuk mencoba tampilan. Bisa dihapus tanpa menyentuh data asli.</p>
          {!records.some(isDummy) && <select aria-label="Jumlah data contoh" value={contoh} onChange={e => setContoh(+e.target.value)}>{[150, 1000, 5000].map(n => <option key={n} value={n}>{fmt(n)} temuan</option>)}</select>}
          {records.some(isDummy)
            ? <button className="go" onClick={async () => { await hapusDummy(); onChanged(); }}>Hapus data contoh</button>
            : <button className="go" onClick={async () => { await isiDummy(contoh); onChanged(); }}>Isi data contoh</button>}
        </details>
      )}
      {!ONLINE_MODE || user.peran === 'Admin' ? (
        <details>
          <summary>Pulihkan dari file cadangan</summary>
          <input type="file" accept="application/json,.json" aria-label="File cadangan" onChange={async e => {
            const file = e.target.files?.[0];
            if (!file) return;
            try { setRm(`${await restore(await file.text())} temuan dipulihkan.`); onChanged(); }
            catch (x) { setRm('Gagal: ' + (x as Error).message); }
          }} />
          <p role="status">{rm}</p>
        </details>
      ) : null}
    </section>
  );
}

const BISA_URUT: Record<string, keyof LocalRec> = { 'Lokasi temuan': 'plant', 'Asal Plant': 'asalplant', 'Tanggal temuan': 'tgl', 'Nama yang menemukan': 'pic', 'Jenis item': 'jenis', 'Nama Item': 'item', 'Total Berat': 'tonase', 'Asal reject': 'asal', 'Jenis defect': 'defect', 'category defect': 'kategori', 'Jumlah Pipa Reject': 'qty', 'Total Harga': 'total' };
const tanggal = (t: string) => (t ? new Date(t + 'T00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Tanpa tanggal');
type PropTabel = { user: User; onChanged: () => void; rows: LocalRec[]; semua: LocalRec[]; awal: number; urut: Urut; onUrut: (k: keyof LocalRec) => void; kolom: Record<number, string>; onKolom: (k: Record<number, string>) => void };
function Tabel({ user, onChanged, rows, semua, awal, urut, onUrut, kolom, onKolom }: PropTabel) {
  const [penuh, setPenuh] = useState(false);
  const [dipilih, setDipilih] = useState('');
  useEffect(() => {
    if (!penuh) return;
    const tutup = (e: KeyboardEvent) => { if (e.key === 'Escape') setPenuh(false); };
    addEventListener('keydown', tutup);
    return () => removeEventListener('keydown', tutup);
  }, [penuh]);
  const jumlah = useMemo(() => semua.reduce((n, r) => ({ 'Total Berat': n['Total Berat'] + num(r.tonase) * 1000, 'Jumlah Pipa Reject': n['Jumlah Pipa Reject'] + num(r.qty), 'Total Harga': n['Total Harga'] + num(r.total) }), { 'Total Berat': 0, 'Jumlah Pipa Reject': 0, 'Total Harga': 0 } as Record<string, number>), [semua]);
  const judul = [...SHEET, 'Status'];
  const kelas = (l: string) => (l === 'Nama Item' ? 'nama' : ['Berat', 'Total Berat', 'Jumlah Pipa Reject', 'Harga', 'Total Harga'].includes(l) ? 'n' : undefined);
  return (
    <div className={'lembar' + (penuh ? ' penuh' : '')}>
      <div className="alat">
        <span>{fmt(semua.length)} baris</span>
        {Object.values(kolom).some(Boolean) && <button type="button" onClick={() => onKolom({})}>Hapus filter kolom</button>}
        <button type="button" aria-pressed={penuh} onClick={() => setPenuh(!penuh)}>{penuh ? 'Tutup layar penuh (Esc)' : 'Layar penuh'}</button>
      </div>
      <div className="tbl" tabIndex={0} role="region" aria-label="Tabel temuan">
        <table>
          <thead>
            <tr><th>No</th><th>Aksi</th>{judul.map(l => {
              const k = l === 'Status' ? 'status' : BISA_URUT[l];
              const aktif = !!k && urut.k === k;
              return (
                <th key={l} className={kelas(l)} aria-sort={aktif ? (urut.arah === 1 ? 'ascending' : 'descending') : undefined}>
                  <button type="button" disabled={!k} onClick={() => onUrut(k)}>{l}{aktif ? (urut.arah === 1 ? ' ↑' : ' ↓') : ''}</button>
                </th>
              );
            })}</tr>
            <tr className="cari"><th /><th />{judul.map((l, i) => (
              <th key={l} className={kelas(l)}><input aria-label={'Filter ' + l} placeholder="Filter" value={kolom[i] || ''} onChange={e => onKolom({ ...kolom, [i]: e.target.value })} /></th>
            ))}</tr>
          </thead>
          <tbody>
            {rows.map((r, n) => (
              <tr key={r.uid} className={dipilih === r.uid ? 'dipilih' : undefined} onClick={() => setDipilih(r.uid)}>
                <th scope="row">{awal + n + 1}</th>
                <td><Aksi r={r} user={user} onChanged={onChanged} /></td>
                {barisSheet(r).map((v, i) => <td key={i} className={kelas(judul[i])}>{v}</td>)}
                <td><span className={'badge s' + r.status.replace(/ /g, '')}>{r.status}</span></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th>Σ</th><td />{judul.map(l => <td key={l} className={kelas(l)}>{l in jumlah ? fmt(jumlah[l]) : ''}</td>)}</tr></tfoot>
        </table>
      </div>
    </div>
  );
}

/** Foto baru dimuat saat kartunya mendekati layar (hemat memori dan kuota). */
export function usePhoto(r: LocalRec) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!r.hasFoto || !ref.current) return;
    let made = '', gone = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      let blob = await getPhoto(r.uid);
      if (!blob && ONLINE_MODE) {
        blob = await api(`/records/${r.uid}/photo`).then(x => x.blob()).catch(() => undefined);
        if (blob) await (await db).put('photos', blob, r.uid);
      }
      if (blob && !gone) setUrl((made = URL.createObjectURL(blob)));
    }, { rootMargin: '200px' });
    io.observe(ref.current);
    return () => { gone = true; io.disconnect(); if (made) URL.revokeObjectURL(made); };
  }, [r.uid, r.hasFoto]);
  return [ref, url] as const;
}

const Card = memo(function Card({ r, user, onChanged }: { r: LocalRec; user: User; onChanged: () => void }) {
  const [ref, foto] = usePhoto(r);
  const [alasan, setAlasan] = useState('');
  const [wajib, setWajib] = useState(false);
  const busy = useRef(false);
  const bisa = user.peran === 'Admin' && (r.status === 'Menunggu Admin' || r.status === 'Menunggu SPV');
  async function ubah(status: Status, why = '') {
    if (busy.current) return;
    busy.current = true;
    const log = [...(r.log || []), `${user.nama}: ${status} (${new Date().toLocaleString('id-ID')})`];
    await (await db).put('records', { ...r, status, alasan: why, log });
    await enqueue({ t: 'status', by: user.nama, uid: r.uid, status, alasan: why });
    onChanged();
    busy.current = false;
  }
  return (
    <div className="card" data-s={r.status} ref={ref}>
      <div className="hd">
        <div className="lead">{foto && <img className="thumb" src={foto} alt="" />}<b>{r.item}</b></div>
        <span className={'badge s' + r.status.replace(/ /g, '')}>{r.status}</span>
      </div>
      <p>{r.plant}, {r.tgl}, oleh {r.oleh || r.pic}</p>
      {r.asalplant && <p>Dari {r.asalplant}. No. SJ: {r.nosj || '-'}. Kirim: {r.tglkirim || '-'}. Sampai: {r.tglsampai || '-'}</p>}
      <p>{r.asal}: {r.defect} ({r.kategori || '-'})</p>
      <div className="nums">
        {[['Qty', r.qty + ' ' + uom(r.jenis)], ['Tonase', (r.tonase || '0') + ' ton'], ['Nilai', 'Rp ' + (r.total || '0')]].map(([t, v]) => <div key={t}><small>{t}</small><b>{v}</b></div>)}
      </div>
      <details>
        <summary>Detail dan bukti</summary>
        {r.boxid && <p>Box ID: {r.boxid}. Article number: {r.artikel}</p>}
        <p>Jenis: {r.jenis}{isBox(r.jenis) || r.asal === 'Antar Site' ? '' : `. Coretan: ${r.warna}. Rak: ${r.rak || '-'}. Tumpak: ${r.tumpak || '-'}`}</p>
        {foto ? <img src={foto} alt="Bukti temuan" loading="lazy" /> : <p>{r.hasFoto ? 'Foto belum termuat.' : 'Tidak ada foto.'}</p>}
        {(r.log || []).map((x, i) => <p key={i}>{x}</p>)}
      </details>
      {r.alasan && <p className="why">Alasan ditolak: {r.alasan}</p>}
      {bisa && <>
        <input className={wajib ? 'why-req' : ''} aria-label="Alasan ditolak" aria-invalid={wajib} placeholder={wajib ? 'Tulis alasan dulu untuk menolak' : 'Alasan jika ditolak'} value={alasan} onChange={e => setAlasan(e.target.value)} />
        <div className="act">
          <button className="del" onClick={() => (alasan.trim() ? ubah('Ditolak', alasan.trim()) : setWajib(true))}>Tolak</button>
          <button className="ok" onClick={() => ubah('Tervalidasi')}>Validasi</button>
        </div>
      </>}
      {(user.peran === 'SPV' || user.peran === 'Admin') && <Aksi r={r} user={user} onChanged={onChanged} />}
    </div>
  );
});
