import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { db, getPhoto, restore, type LocalRec } from '../db';
import { isBox, STATUS, toCsv, type Status, type User } from '../domain';
import { api, enqueue, ONLINE_MODE } from '../sync';
import { hapusDummy, isDummy, isiDummy } from '../dummy';

const PAGE = 30;
type Props = { records: LocalRec[]; user: User; onChanged: () => void; onInput: () => void };

export default function Data({ records, user, onChanged, onInput }: Props) {
  const [text, setText] = useState('');
  const [kc, setKc] = useState('');
  const [filter, setFilter] = useState('Semua');
  const [limit, setLimit] = useState(PAGE);
  const [csv, setCsv] = useState(false);
  const [cm, setCm] = useState('');
  const [rm, setRm] = useState('');
  useEffect(() => { const t = setTimeout(() => { setKc(text.trim().toLowerCase()); setLimit(PAGE); }, 200); return () => clearTimeout(t); }, [text]);
  const deferred = useDeferredValue(kc);
  const list = useMemo(() => records.filter(r => (filter === 'Semua' || r.status === filter) && [r.item, r.boxid, r.artikel, r.plant].join(' ').toLowerCase().includes(deferred)), [records, filter, deferred]);
  const jumlah = useMemo(() => records.reduce((n, r) => ({ ...n, [r.status]: (n[r.status] || 0) + 1 }), {} as Record<string, number>), [records]);
  const csvText = useMemo(() => (csv ? toCsv(list) : ''), [csv, list]);
  const disaring = filter !== 'Semua' || !!kc;
  const bisaTabel = user.peran === 'Admin' || user.peran === 'SPV';
  const [tabel, setTabel] = useState(() => { try { return localStorage.getItem('tampilan') === 'tabel'; } catch { return false; } });
  const pilih = (t: boolean) => { setTabel(t); try { localStorage.setItem('tampilan', t ? 'tabel' : 'kartu'); } catch { /* pilihan tidak diingat */ } };

  return (
    <section id="p1">
      <p id="sum">{list.length} temuan{user.peran === 'SPV' ? ' di ' + user.plant : ''}</p>
      <input id="q" type="search" placeholder="Cari item, Box ID, article number" aria-label="Cari temuan" value={text} onChange={e => setText(e.target.value)} />
      <div id="list">
        <div className="chips">
          {['Semua', ...STATUS].map(n => <button key={n} className={n === filter ? 'on' : ''} onClick={() => { setFilter(n); setLimit(PAGE); }}>{n} ({n === 'Semua' ? records.length : jumlah[n] || 0})</button>)}
        </div>
        {bisaTabel && (
          <div className="mode" role="group" aria-label="Tampilan">
            {[false, true].map(x => <button key={String(x)} aria-pressed={tabel === x} className={tabel === x ? 'on' : ''} onClick={() => pilih(x)}>{x ? 'Tabel' : 'Kartu'}</button>)}
          </div>
        )}
        {bisaTabel && tabel
          ? list.length > 0 && <Tabel rows={list.slice(0, limit)} />
          : list.slice(0, limit).map(r => <Card key={r.uid} r={r} user={user} onChanged={onChanged} />)}
        {list.length > limit && <button className="go" onClick={() => setLimit(limit + PAGE)}>Muat lagi ({list.length - limit})</button>}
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
        <button className="go" onClick={async () => {
          try { await navigator.clipboard.writeText(csvText); setCm('CSV disalin.'); }
          catch { (document.getElementById('csv') as HTMLTextAreaElement).select(); setCm('Tekan lama pada teks, lalu pilih Salin.'); }
        }}>Salin CSV</button>
        <p role="status">{cm}</p>
      </details>
      {!ONLINE_MODE && (
        <details>
          <summary>Data contoh (dummy)</summary>
          <p>150 temuan karangan untuk mencoba tampilan. Bisa dihapus tanpa menyentuh data asli.</p>
          {records.some(isDummy)
            ? <button className="go" onClick={async () => { await hapusDummy(); onChanged(); }}>Hapus data contoh</button>
            : <button className="go" onClick={async () => { await isiDummy(); onChanged(); }}>Isi data contoh</button>}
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

const KOLOM = ['Item', 'Tanggal', 'Plant', 'Asal reject', 'Defect', 'Kategori', 'Qty', 'Nilai (Rp)', 'Tonase', 'PIC', 'Status'];
function Tabel({ rows }: { rows: LocalRec[] }) {
  return (
    <div className="tbl" tabIndex={0} role="region" aria-label="Tabel temuan">
      <table>
        <thead><tr>{KOLOM.map(k => <th key={k}>{k}</th>)}</tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.uid}>
              <th scope="row">{r.item}</th><td>{r.tgl}</td><td>{r.plant}</td><td>{r.asal}</td><td>{r.defect}</td><td>{r.kategori}</td>
              <td className="n">{r.qty}</td><td className="n">{r.total || '0'}</td><td className="n">{r.tonase || '0'}</td><td>{r.oleh || r.pic}</td>
              <td><span className={'badge s' + r.status.replace(/ /g, '')}>{r.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Foto baru dimuat saat kartunya mendekati layar (hemat memori dan kuota). */
function usePhoto(r: LocalRec) {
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
  const bisa = (user.peran === 'SPV' && r.status === 'Menunggu SPV') || (user.peran === 'Admin' && r.status === 'Menunggu Admin');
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
        {[['Qty', r.qty + ' pcs'], ['Tonase', (r.tonase || '0') + ' ton'], ['Nilai', 'Rp ' + (r.total || '0')]].map(([t, v]) => <div key={t}><small>{t}</small><b>{v}</b></div>)}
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
          <button className="ok" onClick={() => ubah(user.peran === 'SPV' ? 'Menunggu Admin' : 'Tervalidasi')}>Validasi</button>
        </div>
      </>}
    </div>
  );
});
