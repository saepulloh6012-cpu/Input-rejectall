import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { allRecords, db, getKv, getMaster, putKv } from './db';
import { dalamBagian, kelola, TEKNISI, users, type Role, type User } from './domain';
import { api, importLocal, login, logout, ONLINE_MODE, sync, type Session } from './sync';
import Input from './pages/Input';
import { useUpdate } from './update';

const Data = lazy(() => import('./pages/Data'));
const QA = lazy(() => import('./pages/QA'));
const Setting = lazy(() => import('./pages/Setting'));
const Dashboard = lazy(() => import('./pages/Dashboard'));

const BOLEH: Record<Role, number[]> = { PIC: [0, 1], SPV: [1, 3], 'SPV QA': [1, 3], Admin: [1, 2, 3], Manager: [3, 1], Teknisi: [2, 1, 3] };
const TABS = [
  ['Input', 'Input temuan', 'M12 5v14M5 12h14'],
  ['Data', 'Data temuan', 'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5'],
  ['Setting', 'Setting plant', 'M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6M6 14v6'],
  ['Dashboard', 'Dashboard', 'M4 20V11M12 20V4M20 20v-7'],
];

export default function App() {
  const qc = useQueryClient();
  const master = useQuery({ queryKey: ['master'], queryFn: getMaster }).data;
  const records = useQuery({ queryKey: ['records'], queryFn: allRecords }).data;
  const session = useQuery({ queryKey: ['session'], queryFn: async () => (await getKv<Session>('session')) || null }).data;
  const localName = useQuery({ queryKey: ['user'], queryFn: async () => (await getKv<string>('user')) || '' }).data;
  const status = useQuery({
    queryKey: ['sync', session?.nama], enabled: ONLINE_MODE && !!session, networkMode: 'always', staleTime: 0,
    refetchInterval: 30000, refetchOnReconnect: 'always', refetchOnWindowFocus: true,
    queryFn: async () => {
      try { await sync(); } finally { await qc.invalidateQueries({ predicate: q => q.queryKey[0] !== 'sync' }); }
      return (await (await db).getAll('outbox')).map(o => o.error || '');
    },
  });
  const notice = useQuery({ queryKey: ['notice'], queryFn: async () => (await getKv<string>('notice')) || '' }).data;
  const [tab, setTab] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const [gantiSandi, setGantiSandi] = useState(false);
  const update = useUpdate();
  const dibuka = useRef(new Set<string>()); // halaman yang pernah dibuka, per user
  const posisi = useRef<Record<number, number>>({});
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);

  if (!master || !records || session === undefined || localName === undefined) return null;
  if (ONLINE_MODE && !session) return <Login onDone={() => { setTab(null); qc.invalidateQueries(); }} />;

  const list = [...users(master).filter(u => u.nama !== TEKNISI.nama), TEKNISI];
  // peran, plant, dan bagian mengikuti master terbaru, bukan yang tersimpan saat login
  const user: User = session ? list.find(u => u.nama === session.nama) ?? session : list.find(u => u.nama === localName) ?? list[0];
  const boleh = BOLEH[user.peran] || [1];
  const aktif = tab !== null && boleh.includes(tab) ? tab : boleh[0];
  dibuka.current.add(`${user.nama}:${aktif}`);
  const pernah = (i: number) => dibuka.current.has(`${user.nama}:${i}`);
  const go = (i: number) => {
    posisi.current[aktif] = scrollY;
    setTab(i);
    requestAnimationFrame(() => scrollTo(0, i === aktif ? 0 : posisi.current[i] || 0));
  };
  const terlihat = records.filter(r => r.status !== 'Dihapus' && (user.peran === 'PIC' ? r.oleh === user.nama : user.peran === 'SPV' ? r.plant === user.plant && dalamBagian(user, r) : user.peran === 'SPV QA' ? r.asal === 'Produksi' : true));
  const changed = () => { qc.invalidateQueries({ predicate: q => q.queryKey[0] !== 'sync' }); if (ONLINE_MODE) status.refetch(); };
  const pending = status.data?.length ?? 0;
  const ditolak = status.data?.find(Boolean);

  return (
    <>
      <header>
        <div className="ttl">
          <h1>{TABS[aktif][1]}</h1>
          <small id="ctx">{user.peran === 'PIC' || user.peran === 'SPV' ? `${user.peran}, ${user.plant}${user.bagian?.length ? ', ' + user.bagian.join(' dan ') : ''}` : `${user.peran}, semua plant${user.peran === 'SPV QA' ? ', asal Produksi' : ''}`}</small>
        </div>
        <div className="who">
          {session ? (
            <>
              <button type="button" id="sandi" aria-pressed={gantiSandi} onClick={() => setGantiSandi(!gantiSandi)}>Sandi</button>
              <button id="akun" onClick={async () => { await logout(); setTab(null); setGantiSandi(false); qc.invalidateQueries(); }}>Keluar ({user.nama})</button>
            </>
          ) : (
            <select id="akun" aria-label="Masuk sebagai" value={user.nama} onChange={async e => { await putKv('user', e.target.value); setTab(null); qc.invalidateQueries({ queryKey: ['user'] }); }}>
              {[...new Set(list.map(u => u.plant))].map(p => (
                <optgroup key={p} label={p}>{list.filter(u => u.plant === p).map(u => <option key={u.nama} value={u.nama}>{u.nama} ({u.peran}{u.bagian?.length ? ', ' + u.bagian.join(' + ') : ''})</option>)}</optgroup>
              ))}
            </select>
          )}
        </div>
      </header>
      <main>
        {session && (pending > 0 || status.isError) && (
          <p className="sync" role="status">
            {ditolak ? `Server menolak: ${ditolak}` : pending ? `${pending} perubahan menunggu dikirim.` : 'Belum tersambung ke server. Data tetap bisa dipakai.'}
          </p>
        )}
        {notice && <button className="sync" onClick={async () => { await putKv('notice', ''); qc.invalidateQueries({ queryKey: ['notice'] }); }}>{notice} (tutup)</button>}
        {session && kelola(session) && records.some(r => !r.remote && !r.uid.startsWith('dummy-')) && !pending && (
          <button className="go" onClick={async () => {
            try { setToast(`${await importLocal()} data lama diunggah.`); changed(); } catch (e) { setToast(`Unggah gagal: ${(e as Error).message}`); }
          }}>Unggah data lama di HP ini</button>
        )}
        {session && gantiSandi && <GantiSandi onDone={() => { setGantiSandi(false); setToast('Kata sandi diganti.'); }} />}
        {/* Input tetap terpasang supaya isian tidak hilang saat pindah tab */}
        {boleh.includes(0) && <Input key={user.nama} hidden={aktif !== 0} master={master} user={user} onSaved={msg => { setToast(msg); changed(); }} />}
        {[1, 2, 3].filter(pernah).map(i => (
          <div key={`${user.nama}:${i}`} className="halaman" hidden={aktif !== i}>
            <Suspense fallback={<p className="empty">Memuat…</p>}>
              {i === 1 && user.peran === 'SPV QA' && <QA records={terlihat} />}
              {i === 1 && user.peran !== 'SPV QA' && <Data records={terlihat} user={user} onChanged={changed} onInput={() => go(0)} />}
              {i === 2 && <Setting master={master} user={user} onSaved={changed}
                setPassword={session ? (nama, password) => api('/password', { method: 'POST', body: JSON.stringify({ nama, password }) }) : undefined}
                akunAda={session ? async () => (await (await api('/akun')).json()).nama : undefined} />}
              {i === 3 && <Dashboard key={user.nama} records={user.peran === 'SPV' ? records.filter(r => dalamBagian(user, r)) : records} plant={user.peran === 'SPV' ? user.plant : user.peran === 'SPV QA' ? '@qa' : user.peran === 'Manager' ? '@manager' : ''} aktif={aktif === 3} />}
            </Suspense>
          </div>
        ))}
      </main>
      <nav aria-label="Menu utama" hidden={boleh.length < 2}>
        {TABS.map((t, i) => boleh.includes(i) && (
          <button key={t[0]} type="button" className={aktif === i ? 'on' : ''} onClick={() => go(i)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t[2]} /></svg><span>{t[0]}</span>
          </button>
        ))}
      </nav>
      {update && <button type="button" className="update" onClick={update}>Versi baru tersedia. <b>Perbarui</b></button>}
      {toast && <div id="toast" role="status">{toast}</div>}
    </>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const server = useQuery({ queryKey: ['health'], queryFn: async () => { await api('/health'); return true; }, networkMode: 'always', staleTime: 0, retry: 1 });
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr('');
    try { await login(String(f.get('nama')).trim(), String(f.get('password'))); onDone(); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <form className="login" onSubmit={submit}>
      <h2>Masuk</h2>
      <p role="status" className={server.isError ? 'err' : ''}>{server.isError ? `Server belum tersambung: ${server.error.message}` : server.data ? 'Server tersambung.' : 'Memeriksa server…'}</p>
      <label htmlFor="nama">Nama</label><input id="nama" name="nama" autoComplete="username" required />
      <label htmlFor="password">Kata sandi</label><input id="password" name="password" type="password" autoComplete="current-password" required />
      {err && <p className="err" role="alert">{err}</p>}
      <button className="go" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
    </form>
  );
}

function GantiSandi({ onDone }: { onDone: () => void }) {
  const [err, setErr] = useState('');
  return (
    <form className="card" onSubmit={async e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      try { await api('/password/saya', { method: 'POST', body: JSON.stringify({ lama: f.get('lama'), baru: f.get('baru') }) }); onDone(); }
      catch (x) { setErr((x as Error).message); }
    }}>
      <div className="ch"><b>Ganti kata sandi</b><small>Minimal 8 karakter. Perangkat lain akan diminta masuk lagi.</small></div>
      <label>Kata sandi lama<input name="lama" type="password" autoComplete="current-password" required /></label>
      <label>Kata sandi baru<input name="baru" type="password" autoComplete="new-password" minLength={8} required /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="go">Simpan sandi baru</button>
    </form>
  );
}
