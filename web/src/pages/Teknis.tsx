// Pengaturan teknis untuk akun Teknisi: sambungan Google Sheet cukup dengan menempel satu link.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, ONLINE_MODE } from '../sync';
import { dariSheet } from '../sheetMaster';
import type { Master } from '../domain';

type Info = { url: string; kunci: string; sumber: '' | 'aplikasi' | 'env'; menunggu: number };

export default function Teknis({ master, onMaster }: { master: Master; onMaster: (m: Master) => Promise<void> }) {
  const info = useQuery({ queryKey: ['teknis'], enabled: ONLINE_MODE, staleTime: 0, retry: 1, queryFn: async () => (await (await api('/teknis')).json()) as Info });
  const [url, setUrl] = useState<string>();
  const [pesan, setPesan] = useState({ teks: '', salah: false });
  const [sibuk, setSibuk] = useState(false);

  if (!ONLINE_MODE) return (
    <div className="card teknis">
      <div className="ch"><b>Sambungan Google Sheet</b><small>Aktif setelah aplikasi dijalankan online (Vercel dan Supabase). Di mode lokal, data hanya tersimpan di perangkat ini.</small></div>
      <a className="add" href={`${import.meta.env.BASE_URL}siapkan.html`}>Buka panduan pemasangan</a>
    </div>
  );

  const jalan = async (kerja: () => Promise<string>) => {
    setSibuk(true); setPesan({ teks: 'Memproses…', salah: false });
    try { setPesan({ teks: await kerja(), salah: false }); }
    catch (e) { setPesan({ teks: (e as Error).message, salah: true }); }
    finally { setSibuk(false); info.refetch(); }
  };
  const salin = () => jalan(async () => {
    const res = await fetch(`${import.meta.env.BASE_URL}Code.gs`);
    if (!res.ok) throw new Error('Script gagal dimuat. Coba lagi.');
    await navigator.clipboard.writeText((await res.text()).replace('GANTI-DENGAN-KUNCI-ACAK', info.data!.kunci));
    return 'Script tersalin. Tempel di Apps Script lalu Deploy.';
  });
  const simpan = () => jalan(async () => {
    const out = await (await api('/teknis', { method: 'PUT', body: JSON.stringify({ url: (url ?? info.data?.url ?? '').trim() }) })).json();
    return `Tersambung ke "${out.sheet}".`;
  });
  const kirim = () => jalan(async () => {
    let total = 0;
    for (;;) {
      const out = await (await api('/teknis/kirim', { method: 'POST' })).json();
      total += out.terkirim;
      if (!out.sisa || !out.terkirim) return `${total} data dikirim ke Sheet${out.sisa ? `, ${out.sisa} masih menunggu` : ''}.`;
      setPesan({ teks: `${total} terkirim, sisa ${out.sisa}…`, salah: false });
    }
  });
  const ambil = () => jalan(async () => {
    const { item, defect } = await (await api('/teknis/master')).json();
    const h = dariSheet(master, item, defect);
    if (!h.item && !h.defect) return 'Tidak ada perubahan. Periksa nama sheet Master dan Jenis_defect.';
    await onMaster(h.master);
    return `Master diperbarui: ${h.item} item berbeda dari bawaan, ${h.defect} jenis defect${h.dilewati ? `, ${h.dilewati} baris dengan jenis tidak dikenal dilewati` : ''}.`;
  });

  const d = info.data;
  return (
    <div className="card teknis">
      <div className="ch">
        <b>Sambungan Google Sheet</b>
        <small>{!d ? (info.isError ? `Gagal memuat: ${info.error.message}` : 'Memuat…') : d.sumber ? `Tersambung. ${d.menunggu ? `${d.menunggu} data menunggu dikirim.` : 'Semua data sudah terkirim.'}` : 'Belum tersambung. Ikuti dua langkah ini.'}</small>
      </div>
      <p>1. Salin script, lalu di Google Sheet buka Ekstensi → Apps Script, tempel, dan Deploy sebagai Web app (Execute as: Me, akses: Anyone).</p>
      <button type="button" className="add" disabled={!d || sibuk} onClick={salin}>Salin script</button>
      <label>2. Tempel link Web app
        <input type="url" inputMode="url" placeholder="https://script.google.com/macros/s/…/exec" value={url ?? d?.url ?? ''} onChange={e => setUrl(e.target.value)} />
      </label>
      <button type="button" className="go" disabled={!d || sibuk || !(url ?? d.url)} onClick={simpan}>Tes dan simpan</button>
      {d?.sumber && <>
        <button type="button" className="add" disabled={sibuk} onClick={ambil}>Ambil master dari Sheet</button>
        <button type="button" className="add" disabled={sibuk || !d.menunggu} onClick={kirim}>Kirim data ke Sheet</button>
      </>}
      {pesan.teks && <p role="status" className={pesan.salah ? 'err' : ''}>{pesan.teks}</p>}
    </div>
  );
}
