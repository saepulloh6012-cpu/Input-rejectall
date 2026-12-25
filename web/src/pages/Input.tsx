import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { db, type LocalRec } from '../db';
import { defectUntuk, asalList, isBox, itemList, J, KELOMPOK, subKelompok, type Sub, kategoriList, lines, newUid, nilai, plantList, pecahScan, cariArtikel, qtyOk, tanpaLok, today, uom, type Form, type Master, type User } from '../domain';
import { compress } from '../image';
import { enqueue } from '../sync';
import { dariTombol } from '../motion';

const kosong = (): Form => ({ tgl: today(), asal: '', plant: '', pic: '', jenis: '', scan: '', boxid: '', artikel: '', item: '', defect: [], kategori: '', qty: '1', harga: '', total: '', tonase: '', rak: '', tumpak: '', warna: '', asalplant: '', nosj: '', tglkirim: '', tglsampai: '' });
const only = (a: string[]) => (a.length === 1 ? a[0] : '');
const keep = (v: string, a: string[]) => (a.includes(v) ? v : '');

/** Selaraskan isian turunan dengan master dan peran. Murni, tanpa efek samping. */
function derive(m: Master, user: User, f: Form): Form {
  const n = { ...f };
  if (user.peran === 'PIC') { n.plant = user.plant; n.pic = user.nama; }
  const cfg = m.plant[n.plant];
  const jenis = cfg ? cfg.jenis || J : [];
  const pics = user.peran === 'PIC' ? [user.nama] : lines(cfg?.pic);
  n.asal = keep(n.asal, asalList(m));
  n.jenis = keep(n.jenis, jenis) || only(jenis);
  n.pic = keep(n.pic, pics) || only(pics);
  n.item = keep(n.item, itemList(m, n.plant, n.jenis, n.artikel).map(x => x[1]));
  const kat = kategoriList(m, n.asal, n.jenis);
  n.kategori = n.asal === 'Antar Site' ? kat[0] : keep(n.kategori, kat);
  const boleh = defectUntuk(m, n.asal, n.jenis, n.item);
  n.defect = n.defect.filter(d => boleh.includes(d));
  n.warna = keep(n.warna, lines(cfg?.warna));
  n.rak = keep(n.rak, lines(cfg?.rak));
  if (tanpaLok(n)) n.rak = n.tumpak = n.warna = '';
  if (n.asal !== 'Antar Site') n.asalplant = n.nosj = n.tglkirim = n.tglsampai = '';
  else n.asalplant = keep(n.asalplant, plantList(m).filter(x => x !== n.plant));
  // relasi item → article: item yang dipilih selalu membawa article dari master
  const art = n.item ? itemList(m, n.plant, n.jenis, n.artikel).find(x => x[1] === n.item)?.[2] || '' : '';
  if (n.item) {
    if (art !== n.artikel) n.scan = n.boxid = ''; // barcode lama milik item lain
    n.artikel = art;
  } else if (n.jenis && !isBox(n.jenis)) n.artikel = '';
  if (n.jenis && !isBox(n.jenis)) n.scan = n.boxid = ''; // sebelum sub kategori dipilih, hasil scan dibiarkan
  return { ...n, ...nilai(m, n) };
}

export default function Input({ master, user, hidden, onSaved }: { master: Master; user: User; hidden: boolean; onSaved: (msg: string) => void }) {
  const [raw, setRaw] = useState(kosong);
  const f = derive(master, user, raw);
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [proses, setProses] = useState(false);
  const fotoKe = useRef(0);
  const saving = useRef(false);
  const [bad, setBad] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [yakin, setYakin] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [subPilih, setSub] = useState('');
  const [grupPilih, setGrup] = useState('');
  const [cariDefect, setCariDefect] = useState('');
  const [buka, setBuka] = useState<string | null>('Informasi temuan'); // satu bagian terbuka

  const set = (p: Partial<Form>) => setRaw(r => ({ ...derive(master, user, r), ...p }));
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);
  useEffect(() => { if (!yakin) return; const t = setTimeout(() => setYakin(false), 3000); return () => clearTimeout(t); }, [yakin]);

  const ant = f.asal === 'Antar Site';
  const cfg = master.plant[f.plant];
  const daftarGrup = Object.keys(KELOMPOK).filter(g => subKelompok(master, f.plant, g).length);
  const punya = (g: string) => subKelompok(master, f.plant, g).some(s => s.jenis === f.jenis);
  const grup = f.jenis ? (punya(grupPilih) ? grupPilih : daftarGrup.find(punya) || '') : only(daftarGrup) || (daftarGrup.includes(grupPilih) ? grupPilih : '');
  const subs = subKelompok(master, f.plant, grup);
  const isiSub = (s: Sub) => itemList(master, f.plant, s.jenis, f.artikel).filter(x => s.cocok?.(x) ?? true);
  const sejenis = subs.filter(s => s.jenis === f.jenis);
  const sub = (f.item ? sejenis.find(s => isiSub(s).some(x => x[1] === f.item)) : undefined) // relasi item → sub kategori
    || sejenis.find(s => s.label === subPilih) || (sejenis.length === 1 ? sejenis[0] : undefined);
  const subAktif = sub?.label || '';
  const box = f.jenis ? isBox(f.jenis) : grup === 'Fitting';
  const barang = [...new Set((sub ? [sub] : subs).flatMap(s => isiSub(s).map(x => x[1])))];
  const semuaDefect = f.asal ? defectUntuk(master, f.asal, f.jenis, f.item) : [];
  const opsi: Record<string, { label: string; list: string[] }> = {
    asalplant: { label: 'Asal plant', list: plantList(master).filter(x => x !== f.plant) },
    plant: { label: ant ? 'Plant penerima' : 'Asal plant', list: plantList(master) },
    jenis: { label: 'Jenis item', list: daftarGrup },
    sub: { label: 'Sub kategori', list: subs.map(s => s.label) },
    item: { label: 'Nama item', list: barang },
    kategori: { label: 'Kategori defect', list: kategoriList(master, f.asal, f.jenis) },
    rak: { label: 'Asal rak', list: lines(cfg?.rak) },
    warna: { label: 'Warna coretan', list: lines(cfg?.warna) },
  };
  const lepas = { item: '', scan: '', boxid: '', artikel: '' };
  const change = (k: string, v: string) => {
    if (k === 'jenis') {
      const s = subKelompok(master, f.plant, v);
      setGrup(v); setSub('');
      set({ ...lepas, jenis: s.length === 1 ? s[0].jenis : '' });
    } else if (k === 'sub') {
      setSub(v);
      set({ ...lepas, jenis: subs.find(s => s.label === v)?.jenis || '' });
    } else if (k === 'item' && v) {
      const s = sub || subs.find(x => isiSub(x).some(y => y[1] === v));
      if (s) { setSub(s.label); set({ jenis: s.jenis, item: v }); }
    } else if (k === 'plant') { setGrup(''); set({ plant: v, ...lepas }); }
    else set(k === 'item' ? lepas : { [k]: v });
  };

  const wajib: [string, string, boolean][] = [
    ['tgl', 'Tanggal', !!f.tgl], ['asal', 'Asal reject', !!f.asal], ...(ant ? [['asalplant', 'Asal plant', !!f.asalplant] as [string, string, boolean]] : []),
    ['plant', 'Plant', !!f.plant], ['pic', 'Nama penemu', !!f.pic], grup && !f.jenis ? ['sub', 'Sub kategori', false] : ['jenis', 'Jenis item', !!f.jenis], ['item', 'Nama item', !!f.item],
    ['defect', 'Jenis defect', !!f.defect.length], ['kategori', 'Kategori', !!f.kategori], ['qty', 'Qty', qtyOk(f.qty)],
    ...(tanpaLok(f) ? [] : [['warna', 'Warna coretan', !!f.warna] as [string, string, boolean]]),
  ];
  const sisa = wajib.filter(w => !w[2]);
  const lengkap = (...k: string[]) => wajib.filter(w => k.includes(w[0])).every(w => w[2]);
  const jumpTo = (k: string) => {
    const t = document.getElementById('v-' + k);
    const bagian = t?.closest('section')?.dataset.s;
    if (bagian) setBuka(bagian);
    setTimeout(() => { t?.scrollIntoView({ block: 'center' }); t?.querySelector<HTMLElement>('input,button')?.focus({ preventScroll: true }); }, 280);
  };
  const tampilkan = (judul: string | null) => {
    setBuka(judul);
    if (judul) setTimeout(() => document.querySelector(`#p0 [data-s="${judul}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 280);
  };
  const err = (k: string) => bad.includes(k) && sisa.some(w => w[0] === k) && <div className="err">ⓘ Wajib diisi</div>;

  function scan(value: string) {
    const kode = pecahScan(value);
    // cari di jenis yang dipilih dulu, lalu di semua sub Fitting
    const calon = [...new Set([f.jenis, ...subs.map(s => s.jenis)])].filter(isBox);
    const hit = kode ? calon.map(j => cariArtikel(master, f.plant, j, kode.artikel)).find(Boolean) : undefined;
    set({ scan: value, boxid: kode?.boxid || '', artikel: kode?.artikel || '', ...(value.trim() && { item: hit?.[1] || '' }), ...(hit && { jenis: hit[0] }) });
    if (hit) setSub(subKelompok(master, f.plant, 'Fitting').find(s => s.jenis === hit[0] && (s.cocok?.(hit) ?? true))?.label || '');
    setMsg(!value.trim() || hit ? '' : !kode ? 'Format barcode salah. Harus BoxID|Article number.' : `Article number ${kode.artikel} belum ada di Master item jenis ${f.jenis || 'Fitting'}.`);
  }
  async function scanFoto(file?: File) {
    if (!file) return;
    try {
      const det = new (window as unknown as { BarcodeDetector: new () => { detect(b: ImageBitmap): Promise<{ rawValue: string }[]> } }).BarcodeDetector();
      const r = await det.detect(await createImageBitmap(file));
      if (!r.length) throw 0;
      scan(r[0].rawValue);
    } catch { setMsg('Barcode tidak terbaca. Ketik kodenya di kolom barcode.'); }
  }
  async function ambilFoto(file?: File) {
    const ke = ++fotoKe.current;
    setFoto(null); setProses(!!file);
    if (!file) return;
    try { const blob = await compress(file); if (ke === fotoKe.current) setFoto({ blob, url: URL.createObjectURL(blob) }); }
    catch { setMsg('Foto tidak bisa diproses. Coba ambil ulang.'); }
    finally { if (ke === fotoKe.current) setProses(false); }
  }
  function reset(all: boolean) {
    fotoKe.current++; setFoto(null); setProses(false); setBad([]); setMsg(''); setBuka('Informasi temuan');
    if (all) { setGrup(''); setSub(''); }
    setRaw(all ? r => ({ ...kosong(), tgl: r.tgl }) : r => ({ ...derive(master, user, r), scan: '', boxid: '', artikel: '', item: '', defect: [], kategori: '', rak: '', tumpak: '', qty: '1', nosj: '', tglkirim: '', tglsampai: '' }));
  }
  async function simpan(e: FormEvent) {
    e.preventDefault();
    if (proses) return setMsg('Foto masih diproses. Tekan Simpan lagi sebentar.');
    if (sisa.length) { setBad(sisa.map(w => w[0])); setMsg('Lengkapi: ' + sisa.map(w => w[1]).join(', ')); return jumpTo(sisa[0][0]); }
    if (saving.current) return; // ketuk ganda tidak membuat data dobel
    saving.current = true;
    const rec: LocalRec = { ...f, defect: f.defect.join(', '), uid: newUid(), id: Date.now(), oleh: user.nama, status: 'Menunggu Admin', hasFoto: !!foto };
    try {
      const tx = (await db).transaction(['records', 'photos'], 'readwrite');
      tx.objectStore('records').put(rec);
      if (foto) tx.objectStore('photos').put(foto.blob, rec.uid);
      await tx.done;
      await enqueue({ t: 'create', by: user.nama, uid: rec.uid });
      if (foto) await enqueue({ t: 'photo', by: user.nama, uid: rec.uid });
      reset(false); scrollTo(0, 0); onSaved('Temuan tersimpan.');
    } catch { setMsg('Gagal menyimpan. Penyimpanan HP mungkin penuh; isian tidak dihapus.'); }
    finally { saving.current = false; }
  }

  const fld = (k: string, req = true) => {
    const v = k === 'sub' ? subAktif : k === 'jenis' ? grup : f[k as 'plant'];
    const locked = k === 'plant' && user.peran === 'PIC';
    return (
      <>
        <span className={'lb' + (req ? ' req' : '')}>{opsi[k].label}</span>
        <div id={'v-' + k}>
          <button type="button" className="fld" disabled={locked} aria-label={`${opsi[k].label}: ${v || 'belum dipilih'}`} onClick={() => setPick(k)}>
            <span className={v ? '' : 'ph'}>{v || 'Pilih'}</span><span>▾</span>
          </button>
          {err(k)}
        </div>
      </>
    );
  };
  const seg = (k: string, list: string[], cls: string, on: (v: string) => boolean, tap: (v: string) => void, empty: string): ReactNode => (
    <div id={'v-' + k}>
      <div className={cls}>
        {list.map(o => <button type="button" key={o} aria-pressed={on(o)} className={on(o) ? 'on' : ''} onClick={() => tap(o)}>{o}</button>)}
        {!list.length && <span>{empty}</span>}
      </div>
      {err(k)}
    </div>
  );
  const input = (k: 'tumpak' | 'nosj' | 'tglkirim' | 'tglsampai', label: string, type = 'text') => (
    <><label htmlFor={k}>{label}</label><input id={k} type={type} autoComplete="off" value={f[k]} onChange={e => set({ [k]: e.target.value })} /></>
  );
  const ringkas: Record<string, string[]> = {
    'Informasi temuan': [f.asal, f.plant, f.pic],
    Item: [grup, subAktif !== grup ? subAktif : '', f.item],
    Defect: [f.defect.join(', '), f.kategori, f.defect.length ? f.qty + ' ' + uom(f.jenis) : ''],
    'Nilai dan tonase': [f.total && 'Rp ' + f.total, f.tonase && f.tonase + ' ton'],
    'Lokasi dan penanda': [f.warna, f.rak, f.tumpak],
  };
  const sec = (judul: string, done: boolean, children: ReactNode) => {
    const on = buka === judul;
    return (
      <section className={'blk lipat' + (done ? ' done' : '') + (on ? ' buka' : '')} data-s={judul}>
        <h2 className="sec">
          <button type="button" aria-expanded={on} onClick={() => tampilkan(on ? null : judul)}>
            <span>{judul}<small>{ringkas[judul].filter(Boolean).join(', ') || 'Ketuk untuk mengisi'}</small></span>
            {done && <em>Lengkap</em>}
          </button>
        </h2>
        <div className="isi" inert={!on}>
          <div>
            {children}
            <button type="button" className="lanjut" onClick={e => tampilkan(e.currentTarget.closest('section')?.nextElementSibling?.getAttribute('data-s') ?? null)}>Lanjut</button>
          </div>
        </div>
      </section>
    );
  };

  return (
    <form id="p0" noValidate hidden={hidden} onSubmit={simpan}>
      {sec('Informasi temuan', lengkap('tgl', 'asal', 'asalplant', 'plant', 'pic'), <>
        <label htmlFor="tgl" className="req">Tanggal temuan</label>
        <div id="v-tgl"><input type="date" id="tgl" value={f.tgl} onChange={e => set({ tgl: e.target.value })} />{err('tgl')}</div>
        <span className="lb">Foto bukti temuan</span>
        {foto && <img id="prev" src={foto.url} alt="Bukti temuan" />}
        <label className="cam">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h4l2-2h4l2 2h4v12H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          <small>{proses ? 'Memproses foto…' : foto ? 'Ganti foto' : 'Ambil foto bukti'}</small>
          <input type="file" id="foto" accept="image/*" capture="environment" aria-label="Foto bukti" onChange={e => { ambilFoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <span className="lb req">Asal reject</span>
        {seg('asal', asalList(master), 'seg', o => o === f.asal, o => o !== f.asal && set({ asal: o, defect: [], kategori: '' }), 'Belum ada asal reject.')}
        {ant && fld('asalplant')}
        {fld('plant')}
        <span className="lb req">Nama yang menemukan</span>
        {seg('pic', user.peran === 'PIC' ? [user.nama] : lines(cfg?.pic), 'seg', o => o === f.pic, o => set({ pic: o }), 'Pilih plant dulu.')}
      </>)}
      {sec('Item', lengkap('jenis', 'item'), <>
        {fld('jenis')}
        {subs.length > 1 && fld('sub')}
        {box && <div id="scanbox">
          <label htmlFor="scan">Scan barcode</label>
          <div className="row">
            <input id="scan" placeholder="BoxID|Article number" autoComplete="off" enterKeyHint="done" value={f.scan}
              onChange={e => set({ scan: e.target.value })} onBlur={e => scan(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); scan(e.currentTarget.value); } }} />
            <label className="cam">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zM13 3h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zM13 13h3v3h-3zm5 0h3v3h-3zm-5 5h3v3h-3zm5 0h3v3h-3z" /></svg>
              <input type="file" accept="image/*" capture="environment" aria-label="Foto barcode" onChange={e => { scanFoto(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
          <div className="duo">
            <div><label htmlFor="boxid">Box ID</label><input id="boxid" placeholder="–" readOnly value={f.boxid} /></div>
            <div><label htmlFor="artikel">Article number</label><input id="artikel" placeholder="–" readOnly value={f.artikel} /></div>
          </div>
        </div>}
        {fld('item')}
      </>)}
      {sec('Defect', lengkap('defect', 'kategori', 'qty'), <>
        <span className="lb req">Jenis defect</span>
        {semuaDefect.length > 12 && <input className="caridefect" aria-label="Cari jenis defect" placeholder={`Cari dari ${semuaDefect.length} jenis defect`} value={cariDefect} onChange={e => setCariDefect(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} />}
        {seg('defect', semuaDefect.filter(x => f.defect.includes(x) || x.toLowerCase().includes(cariDefect.toLowerCase())), 'pick', o => f.defect.includes(o),
          o => set({ defect: f.defect.includes(o) ? f.defect.filter(x => x !== o) : [...f.defect, o] }), 'Pilih asal reject dulu.')}
        {fld('kategori')}
        <label htmlFor="qty" className="req">Qty reject</label>
        <div id="v-qty">
          <div className="qty">
            <input type="number" id="qty" min="1" inputMode="numeric" value={f.qty} onChange={e => set({ qty: e.target.value })} />
            <button type="button" data-d="-1" aria-label="Kurangi" onClick={() => set({ qty: String(Math.max(1, +f.qty - 1)) })}>−</button>
            <button type="button" data-d="1" aria-label="Tambah" onClick={() => set({ qty: String(Math.max(1, +f.qty + 1)) })}>+</button>
          </div>
          {err('qty')}
        </div>
        {ant && <div>{input('nosj', 'No. SJ')}{input('tglkirim', 'Tgl pengiriman', 'date')}{input('tglsampai', 'Tgl sampai', 'date')}</div>}
      </>)}
      {sec('Nilai dan tonase', lengkap('item', 'qty'), <>
        <div className="auto">
          {([['harga', 'Harga satuan (Rp)'], ['total', 'Total harga (Rp)'], ['tonase', 'Tonase (ton)']] as const).map(([k, l]) =>
            <div key={k}><label htmlFor={k}>{l}</label><input id={k} placeholder="–" readOnly value={f[k]} /></div>)}
        </div>
        <p className="note">Otomatis dari Master plant. Angka awal hanya contoh.</p>
      </>)}
      {!tanpaLok(f) && sec('Lokasi dan penanda', lengkap('warna'), <>
        <div className="duo"><div>{fld('rak', false)}</div><div>{input('tumpak', 'Nomor tumpak')}</div></div>
        {fld('warna')}
      </>)}
      <p id="msg" role="status">{msg}</p>
      <div className="bar">
        <div className="prog">
          <progress id="pg" max={wajib.length} value={wajib.length - sisa.length} aria-label="Kelengkapan" />
          <button type="button" id="jump" onClick={() => sisa.length && jumpTo(sisa[0][0])}>
            <span>{sisa.length ? 'Berikutnya: ' + sisa[0][1] : 'Semua isian wajib lengkap'}</span>
            <b>{f.total ? 'Rp ' + f.total : sisa.length ? 'Kurang ' + sisa.length : 'Siap disimpan'}</b>
          </button>
        </div>
        <button type="button" id="cancel" onClick={() => { if (yakin) { setYakin(false); reset(true); } else setYakin(true); }}>{yakin ? 'Ketuk lagi' : 'Batal'}</button>
        <button className="save">Simpan temuan</button>
      </div>
      {pick && <Picker title={opsi[pick].label} list={opsi[pick].list} value={pick === 'sub' ? subAktif : pick === 'jenis' ? grup : f[pick as 'plant']} clearable={pick !== 'kategori'}
        empty={pick === 'rak' ? 'Belum ada rak untuk plant ini. Admin bisa menambahkan di Setting, tab Rak.' : 'Belum ada pilihan. Isi field sebelumnya dulu.'}
        onPick={v => { change(pick, v); setPick(null); }} onClose={() => setPick(null)} />}
    </form>
  );
}

function Picker({ title, list, value, empty, clearable, onPick, onClose }: { title: string; list: string[]; value: string; empty: string; clearable: boolean; onPick: (v: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => { if (ref.current && !ref.current.open) { ref.current.showModal(); dariTombol(ref.current); } }, []);
  return (
    <dialog ref={ref} id="dlg" onClose={onClose}>
      <h3>{title}</h3>
      {list.length > 7 && <div className="s"><input placeholder="Cari" aria-label="Cari" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} /></div>}
      <div id="opts">
        {list.filter(v => v.toLowerCase().includes(q.toLowerCase())).slice(0, 100).map(v =>
          <label key={v}><input type="radio" name="o" checked={v === value} onChange={() => onPick(v)} onClick={() => v === value && onPick(v)} />{v}</label>)}
        {!list.length && empty}
        {list.filter(v => v.toLowerCase().includes(q.toLowerCase())).length > 100 && <p>Menampilkan 100 pertama. Ketik di Cari untuk mempersempit.</p>}
      </div>
      <div className="f">
        <button type="button" style={{ visibility: clearable ? undefined : 'hidden' }} onClick={() => onPick('')}>Kosongkan</button>
        <button type="button" id="done" onClick={onClose}>Selesai</button>
      </div>
    </dialog>
  );
}
