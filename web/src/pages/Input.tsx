import { useEffect, useRef, useState, type FormEvent } from 'react';
import { db, type LocalRec } from '../db';
import { defectUntuk, asalList, isBox, itemList, J, KELOMPOK, subKelompok, type Sub, kategoriList, lines, newUid, nilai, plantList, pecahScan, cariArtikel, qtyOk, tanpaLok, today, uom, type Form, type Master, type User } from '../domain';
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
  const [ubah, setUbah] = useState<string | null>(null); // isian yang sedang diubah
  const [cari, setCari] = useState('');
  const [subPilih, setSub] = useState('');
  const [grupPilih, setGrup] = useState('');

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
  const jumpTo = (k: string) => setUbah(k === 'qty' ? null : k);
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
    fotoKe.current++; setFoto(null); setProses(false); setBad([]); setMsg(''); setUbah(null); setCari('');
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

  /* Satu pertanyaan per layar: langkah = isian wajib pertama yang masih kosong (atau yang diketuk untuk diubah). */
  const langkah = ubah ?? sisa.find(w => w[0] !== 'qty')?.[0] ?? 'akhir';
  const pilih = (k: string, v: string) => { change(k, v); setUbah(null); setCari(''); };
  const jawaban: [string, string][] = ([
    ['tgl', f.tgl.split('-').reverse().join('/')], ['asal', f.asal], ['asalplant', f.asalplant], ['plant', f.plant], ['pic', f.pic],
    ['jenis', grup], ['sub', subAktif !== grup ? subAktif : ''], ['item', f.item], ['defect', f.defect.join(', ')],
    ['kategori', f.kategori], ['warna', tanpaLok(f) ? '' : f.warna],
  ] as [string, string][]).filter(x => x[1] && x[0] !== langkah);
  // Kembali: ke jawaban tepat sebelum langkah yang sedang tampil (lewati yang terkunci)
  const urutan = ['tgl', 'asal', 'asalplant', 'plant', 'pic', 'jenis', 'sub', 'item', 'defect', 'kategori', 'warna', 'akhir'];
  const sebelumnya = [...jawaban].reverse().find(([k]) => k !== 'tgl' && urutan.indexOf(k) < urutan.indexOf(langkah) && !(user.peran === 'PIC' && (k === 'plant' || k === 'pic')))?.[0];
  const judul: Record<string, string> = {
    tgl: 'Tanggal temuan', asal: 'Asal reject', asalplant: 'Dari plant mana?', plant: ant ? 'Plant penerima' : 'Plant', pic: 'Siapa yang menemukan?',
    jenis: 'Jenis item', sub: 'Sub kategori', item: 'Item yang mana?', defect: 'Apa defectnya?', kategori: 'Kategori defect', warna: 'Warna coretan', akhir: 'Jumlah dan bukti',
  };
  const pilihan: Record<string, string[]> = {
    asal: asalList(master), asalplant: plantList(master).filter(x => x !== f.plant), plant: plantList(master), pic: lines(cfg?.pic),
    jenis: daftarGrup, sub: subs.map(s => s.label), kategori: kategoriList(master, f.asal, f.jenis), warna: lines(cfg?.warna),
  };
  const cocok = (list: string[]) => list.filter(v => v.toLowerCase().includes(cari.toLowerCase()));
  const kotakCari = (label: string, list: string[]) => list.length > 8 && (
    <input type="search" className="cari" aria-label={label} placeholder={`${label} (${list.length})`} value={cari} onChange={e => setCari(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} />
  );
  const tombol = (list: string[], aktif: (v: string) => boolean, tap: (v: string) => void, kelas = 'opsi') => (
    <div className={kelas}>
      {list.map(o => <button type="button" key={o} aria-pressed={aktif(o)} className={aktif(o) ? 'on' : ''} onClick={() => tap(o)}>{o}</button>)}
      {!list.length && <p>Belum ada pilihan. Admin bisa menambahkan di Setting.</p>}
    </div>
  );
  const input = (k: 'tumpak' | 'nosj' | 'tglkirim' | 'tglsampai', label: string, type = 'text') => (
    <label>{label}<input id={k} type={type} autoComplete="off" value={f[k]} onChange={e => set({ [k]: e.target.value })} /></label>
  );

  return (
    <form id="p0" noValidate hidden={hidden} onSubmit={simpan}>
      {jawaban.length > 0 && (
        <div className="jawaban" aria-label="Sudah diisi, ketuk untuk mengubah" ref={d => { if (d) d.scrollLeft = d.scrollWidth; }}>
          {jawaban.map(([k, v]) => <button type="button" key={k} data-k={k} disabled={user.peran === 'PIC' && (k === 'plant' || k === 'pic')} aria-label={`Ubah ${judul[k]}: ${v}`} onClick={() => { setCari(''); setUbah(k); }}>{v}</button>)}
        </div>
      )}
      <section className="langkah" key={langkah} data-s={langkah}>
        <h2>{judul[langkah]}</h2>
        {langkah === 'tgl' && <div id="v-tgl"><input type="date" id="tgl" aria-label="Tanggal temuan" value={f.tgl} onChange={e => set({ tgl: e.target.value })} />
          <button type="button" className="lanjut" onClick={() => setUbah(null)}>Lanjut</button></div>}
        {box && (langkah === 'sub' || langkah === 'item') && <div id="scanbox">
          <div className="row">
            <input id="scan" aria-label="Scan barcode" placeholder="Scan: BoxID|Article number" autoComplete="off" enterKeyHint="done" value={f.scan}
              onChange={e => set({ scan: e.target.value })} onBlur={e => scan(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); scan(e.currentTarget.value); } }} />
            <label className="cam">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zM13 3h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zM13 13h3v3h-3zm5 0h3v3h-3zm-5 5h3v3h-3zm5 0h3v3h-3z" /></svg>
              <input type="file" accept="image/*" capture="environment" aria-label="Foto barcode" onChange={e => { scanFoto(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
          {f.item && <div className="auto">
            {([['boxid', 'Box ID'], ['artikel', 'Article'], ['harga', 'Harga (Rp)']] as const).map(([k, l]) => <label key={k}>{l}<input id={k} placeholder="-" readOnly value={f[k]} /></label>)}
          </div>}
        </div>}
        {pilihan[langkah] && <div id={'v-' + langkah}>
          {kotakCari('Cari', pilihan[langkah])}
          {tombol(cocok(pilihan[langkah]), o => o === (langkah === 'jenis' ? grup : langkah === 'sub' ? subAktif : f[langkah as 'plant']), o => pilih(langkah, o))}
        </div>}
        {langkah === 'item' && <div id="v-item">
          <input type="search" className="cari" aria-label="Cari nama item" placeholder={`Ketik untuk mencari dari ${barang.length} item`} value={cari} onChange={e => setCari(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} />
          {tombol(cocok(barang).slice(0, 40), o => o === f.item, o => pilih('item', o), 'daftar')}
          {cocok(barang).length > 40 && <p className="note">40 pertama ditampilkan. Ketik ukuran atau nama untuk mempersempit.</p>}
        </div>}
        {langkah === 'defect' && <div id="v-defect">
          {kotakCari('Cari jenis defect', semuaDefect)}
          {ubah === 'defect'
            ? <button type="button" className="lanjut" disabled={!f.defect.length} onClick={() => { setUbah(null); setCari(''); }}>Lanjut ({f.defect.length} dipilih)</button>
            : <button type="button" className="lanjut tipis" onClick={() => setUbah('defect')}>Pilih lebih dari satu</button>}
          {tombol(cocok(semuaDefect), o => f.defect.includes(o), o => set({ defect: f.defect.includes(o) ? f.defect.filter(x => x !== o) : [...f.defect, o] }), 'daftar')}
        </div>}
        {langkah === 'akhir' && <>
          <div id="v-qty">
            <div className="qty">
              <button type="button" data-d="-1" aria-label="Kurangi" onClick={() => set({ qty: String(Math.max(1, +f.qty - 1)) })}>−</button>
              <input type="number" id="qty" aria-label="Qty reject" min="1" inputMode="numeric" value={f.qty} onChange={e => set({ qty: e.target.value })} />
              <button type="button" data-d="1" aria-label="Tambah" onClick={() => set({ qty: String(Math.max(1, +f.qty + 1)) })}>+</button>
              <span>{uom(f.jenis)}</span>
            </div>
            {err('qty')}
          </div>
          {foto && <img id="prev" src={foto.url} alt="Bukti temuan" />}
          <label className="cam">
            <span>{proses ? 'Memproses foto…' : foto ? 'Ganti foto' : '📷 Ambil foto bukti'}</span>
            <input type="file" id="foto" accept="image/*" capture="environment" aria-label="Foto bukti" onChange={e => { ambilFoto(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {!tanpaLok(f) && <div className="duo">
            <label>Asal rak<select id="rak" value={f.rak} onChange={e => set({ rak: e.target.value })}><option value="">-</option>{lines(cfg?.rak).map(x => <option key={x}>{x}</option>)}</select></label>
            {input('tumpak', 'Nomor tumpak')}
          </div>}
          {ant && <div>{input('nosj', 'No. SJ')}<div className="duo">{input('tglkirim', 'Tgl pengiriman', 'date')}{input('tglsampai', 'Tgl sampai', 'date')}</div></div>}
          {box && <div className="duo">
            <label>Box ID<input id="boxid" placeholder="-" readOnly value={f.boxid} /></label>
            <label>Article<input id="artikel" placeholder="-" readOnly value={f.artikel} /></label>
          </div>}
          <div className="auto">
            {([['harga', 'Harga (Rp)'], ['total', 'Total (Rp)'], ['tonase', 'Tonase (ton)']] as const).map(([k, l]) =>
              <label key={k}>{l}<input id={k} placeholder="–" readOnly value={f[k]} /></label>)}
          </div>
        </>}
        {bad.includes(langkah) && sisa.some(w => w[0] === langkah) && <div className="err">ⓘ Wajib diisi</div>}
      </section>
      <p id="msg" role="status">{msg}</p>
      <div className="bar">
        <progress id="pg" max={wajib.length} value={wajib.length - sisa.length} aria-label="Kelengkapan" />
        <button type="button" id="back" disabled={!sebelumnya} onClick={() => { setCari(''); setUbah(sebelumnya!); }}>‹ Kembali</button>
        <button type="button" id="cancel" onClick={() => { if (yakin) { setYakin(false); reset(true); } else setYakin(true); }}>{yakin ? 'Ketuk lagi' : 'Batal'}</button>
        <button className="save">Simpan temuan</button>
      </div>
    </form>
  );
}
