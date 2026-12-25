import { useEffect, useRef, useState, type FormEvent } from 'react';
import { db, type LocalRec } from '../db';
import { defectUntuk, asalList, isBox, itemList, J, KELOMPOK, subKelompok, BAGIAN, type Sub, kategoriList, lines, newUid, nilai, plantList, pecahScan, cariArtikel, qtyOk, tanpaLok, today, uom, type Form, type Master, type User } from '../domain';
import { compress } from '../image';
import { enqueue } from '../sync';
import '../motion';

const kosong = (): Form => ({ tgl: today(), asal: '', plant: '', pic: '', jenis: '', scan: '', boxid: '', artikel: '', item: '', defect: [], kategori: '', qty: '1', harga: '', total: '', tonase: '', rak: '', tumpak: '', warna: '', asalplant: '', nosj: '', tglkirim: '', tglsampai: '' });
const only = (a: string[]) => (a.length === 1 ? a[0] : '');
const keep = (v: string, a: string[]) => (a.includes(v) ? v : '');

/** Selaraskan isian turunan dengan master dan peran. Murni, tanpa efek samping. */
function derive(m: Master, user: User, f: Form): Form {
  const n = { ...f };
  if (user.peran === 'PIC') { n.plant = user.plant; n.pic = user.nama; }
  const cfg = m.plant[n.plant];
  // PIC dengan bagian tertentu hanya memakai jenis di bagiannya
  const jenis = (cfg ? cfg.jenis || J : []).filter(j => !user.bagian?.length || user.bagian.some(b => BAGIAN.includes(b) && KELOMPOK[b].some(s => s.jenis === j)));
  const pics = user.peran === 'PIC' ? [user.nama] : lines(cfg?.pic);
  n.asal = keep(n.asal, asalList(m));
  n.jenis = keep(n.jenis, jenis) || only(jenis);
  n.pic = keep(n.pic, pics) || only(pics);
  n.item = keep(n.item, itemList(m, n.plant, n.jenis, n.artikel).map(x => x[1]));
  const kat = kategoriList(m, n.asal, n.jenis);
  n.kategori = n.asal === 'Antar Site' || n.asal === 'Produksi' ? kat[0] : keep(n.kategori, kat);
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
  const [pick, setPick] = useState<string | null>(null); // daftar panjang yang sedang dibuka
  const [subPilih, setSub] = useState('');
  const [grupPilih, setGrup] = useState('');

  const set = (p: Partial<Form>) => setRaw(r => ({ ...derive(master, user, r), ...p }));
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);
  useEffect(() => { if (!yakin) return; const t = setTimeout(() => setYakin(false), 3000); return () => clearTimeout(t); }, [yakin]);

  const ant = f.asal === 'Antar Site';
  const cfg = master.plant[f.plant];
  const daftarGrup = Object.keys(KELOMPOK).filter(g => (!user.bagian?.length || user.bagian.includes(g)) && subKelompok(master, f.plant, g).length);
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
  const jumpTo = (k: string) => { const t = document.getElementById('v-' + k); t?.scrollIntoView({ block: 'center' }); t?.querySelector<HTMLElement>('input,button')?.focus({ preventScroll: true }); };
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
    fotoKe.current++; setFoto(null); setProses(false); setBad([]); setMsg(''); setPick(null);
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

  /* Gaya AppSheet: semua isian tampil berurutan; pilihan pendek berupa tombol, daftar panjang dibuka sebagai layar pilih. */
  const judul: Record<string, string> = {
    asal: 'Asal reject', asalplant: 'Dari plant', plant: ant ? 'Plant penerima' : 'Plant', pic: 'Nama yang menemukan',
    jenis: 'Jenis item', sub: 'Sub kategori', item: 'Nama item', defect: 'Jenis defect', kategori: 'Kategori defect', warna: 'Warna coretan', rak: 'Asal rak',
  };
  const pilihan: Record<string, string[]> = {
    asal: asalList(master), asalplant: plantList(master).filter(x => x !== f.plant), plant: plantList(master), pic: user.peran === 'PIC' ? [user.nama] : lines(cfg?.pic),
    jenis: daftarGrup, sub: subs.map(x => x.label), item: barang, defect: semuaDefect, kategori: kategoriList(master, f.asal, f.jenis), warna: lines(cfg?.warna), rak: lines(cfg?.rak),
  };
  const nilaiKini = (k: string) => (k === 'jenis' ? grup : k === 'sub' ? subAktif : String(f[k as 'plant']));
  const dipilih = (k: string, v: string) => (k === 'defect' ? f.defect.includes(v) : nilaiKini(k) === v);
  const pilih = (k: string, v: string) => (k === 'defect' ? set({ defect: f.defect.includes(v) ? f.defect.filter(x => x !== v) : [...f.defect, v] }) : change(k, v));
  const isian = (k: string, req = true) => {
    const list = pilihan[k], kunci = user.peran === 'PIC' && (k === 'plant' || k === 'pic');
    const tombol = !['item', 'defect', 'rak'].includes(k) && list.length <= 6;
    const teks = k === 'defect' ? f.defect.join(', ') : nilaiKini(k);
    return (
      <div className="baris" data-s={k}>
        <span className={'lb' + (req ? ' req' : '')}>{judul[k]}</span>
        <div id={'v-' + k}>
          {kunci ? <input readOnly value={teks} aria-label={judul[k]} />
            : tombol ? <div className="seg">
              {list.map(o => <button type="button" key={o} aria-pressed={dipilih(k, o)} className={dipilih(k, o) ? 'on' : ''} onClick={() => pilih(k, o)}>{o}</button>)}
              {!list.length && <span>Isi pilihan di atasnya dulu.</span>}
            </div>
              : <button type="button" className="fld" aria-label={`${judul[k]}: ${teks || 'belum dipilih'}`} onClick={() => setPick(k)}><span className={teks ? '' : 'ph'}>{teks || 'Pilih'}</span><span>▾</span></button>}
          {err(k)}
        </div>
      </div>
    );
  };
  const input = (k: 'tumpak' | 'nosj' | 'tglkirim' | 'tglsampai', label: string, type = 'text') => (
    <label>{label}<input id={k} type={type} autoComplete="off" value={f[k]} onChange={e => set({ [k]: e.target.value })} /></label>
  );

  return (
    <form id="p0" className="appsheet" noValidate hidden={hidden} onSubmit={simpan}>
      <div className="kertas">
        <div className="baris" data-s="tgl">
          <label htmlFor="tgl" className="lb req">Tanggal temuan</label>
          <div id="v-tgl"><input type="date" id="tgl" value={f.tgl} onChange={e => set({ tgl: e.target.value })} />{err('tgl')}</div>
        </div>
        {isian('asal')}
        {!!f.asal && <>
        {ant && isian('asalplant')}
        {user.peran !== 'PIC' && <>{isian('plant')}{isian('pic')}</>}
        {isian('jenis')}
        {subs.length > 1 && isian('sub')}
        {box && <div id="scanbox" className="baris">
          <span className="lb">Scan barcode</span>
          <div className="row">
            <input id="scan" aria-label="Scan barcode" placeholder="BoxID|Article number" autoComplete="off" enterKeyHint="done" value={f.scan}
              onChange={e => set({ scan: e.target.value })} onBlur={e => scan(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); scan(e.currentTarget.value); } }} />
            <label className="cam">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zM13 3h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zM13 13h3v3h-3zm5 0h3v3h-3zm-5 5h3v3h-3zm5 0h3v3h-3z" /></svg>
              <input type="file" accept="image/*" capture="environment" aria-label="Foto barcode" onChange={e => { scanFoto(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
          <div className="duo">
            <label>Box ID<input id="boxid" placeholder="-" readOnly value={f.boxid} /></label>
            <label>Article<input id="artikel" placeholder="-" readOnly value={f.artikel} /></label>
          </div>
        </div>}
        {!!(f.jenis || grup) && isian('item')}
        </>}
        {!!f.item && <>
        {isian('defect')}
        {!ant && f.asal !== 'Produksi' && isian('kategori')}
        <div className="baris" data-s="qty">
          <label htmlFor="qty" className="lb req">Qty reject{f.jenis ? ` (${uom(f.jenis)})` : ''}</label>
          <div id="v-qty">
            <div className="qty">
              <button type="button" data-d="-1" aria-label="Kurangi" onClick={() => set({ qty: String(Math.max(1, +f.qty - 1)) })}>−</button>
              <input type="number" id="qty" min="1" inputMode="numeric" value={f.qty} onChange={e => set({ qty: e.target.value })} />
              <button type="button" data-d="1" aria-label="Tambah" onClick={() => set({ qty: String(Math.max(1, +f.qty + 1)) })}>+</button>
            </div>
            {err('qty')}
          </div>
        </div>
        <div className="baris">
          <span className="lb">Foto bukti</span>
          {foto && <img id="prev" src={foto.url} alt="Bukti temuan" />}
          {proses && <p className="note" role="status">Memproses foto…</p>}
          <div className="duo">
            {([['foto', '📷 Kamera', 'environment', 'Foto bukti'], ['galeri', '🖼️ Galeri', undefined, 'Foto dari galeri']] as const).map(([id, teks, capture, label]) =>
              <label key={id} className="cam">
                <span>{teks}</span>
                <input type="file" id={id} accept="image/*" capture={capture} aria-label={label} onChange={e => { ambilFoto(e.target.files?.[0]); e.target.value = ''; }} />
              </label>)}
          </div>
        </div>
        {!tanpaLok(f) && <>
          {isian('rak', false)}
          <div className="baris">{input('tumpak', 'Nomor tumpak')}</div>
          {isian('warna')}
        </>}
        {ant && <div className="baris">{input('nosj', 'No. SJ')}<div className="duo">{input('tglkirim', 'Tgl pengiriman', 'date')}{input('tglsampai', 'Tgl sampai', 'date')}</div></div>}
        </>}
      </div>
      <p id="msg" role="status">{msg}</p>
      <div className="bar">
        <progress id="pg" max={wajib.length} value={wajib.length - sisa.length} aria-label="Kelengkapan" />
        <button type="button" id="cancel" onClick={() => { if (yakin) { setYakin(false); reset(true); } else setYakin(true); }}>{yakin ? 'Ketuk lagi' : 'Batal'}</button>
        <button className="save">Simpan temuan</button>
      </div>
      {pick && <Pilih judul={judul[pick]} list={pilihan[pick]} aktif={v => dipilih(pick, v)} banyak={pick === 'defect'}
        onPilih={v => { pilih(pick, v); if (pick !== 'defect') setPick(null); }} onTutup={() => setPick(null)} />}
    </form>
  );
}

function Pilih({ judul, list, aktif, banyak, onPilih, onTutup }: { judul: string; list: string[]; aktif: (v: string) => boolean; banyak: boolean; onPilih: (v: string) => void; onTutup: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  const cocok = list.filter(v => v.toLowerCase().includes(q.toLowerCase()));
  return (
    <dialog ref={ref} className="pilih" aria-label={judul} onClose={onTutup}>
      <header><b>{judul}</b><button type="button" className="tutup" onClick={onTutup}>{banyak ? 'Selesai' : 'Tutup'}</button></header>
      {list.length > 8 && <input type="search" aria-label="Cari" placeholder={`Cari dari ${list.length}`} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} />}
      <div className="isi">
        {cocok.slice(0, 60).map(v => <button type="button" key={v} aria-pressed={aktif(v)} className={aktif(v) ? 'on' : ''} onClick={() => onPilih(v)}>{v}</button>)}
        {cocok.length > 60 && <p>60 pertama ditampilkan. Ketik untuk mempersempit.</p>}
        {!list.length && <p>Belum ada pilihan. Isi pilihan sebelumnya dulu.</p>}
      </div>
    </dialog>
  );
}
