import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useMaster, useTemuan, useUserName } from './data/queries'
import { repo } from './data/repo'
import { users } from './domain/master'
import type { Peran } from './domain/types'
import InputPage from './features/InputPage'

const DataPage = lazy(() => import('./features/DataPage'))
const SettingsPage = lazy(() => import('./features/SettingsPage'))
const DashboardPage = lazy(() => import('./features/DashboardPage'))

type Tab = 'input' | 'data' | 'setting' | 'dash'
const TABS: Record<Tab, { title: string; nav: string; icon: string }> = {
  input: { title: 'Input temuan', nav: 'Input', icon: 'M12 5v14M5 12h14' },
  data: { title: 'Data temuan', nav: 'Data', icon: 'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5' },
  setting: { title: 'Setting plant', nav: 'Setting', icon: 'M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6M6 14v6' },
  dash: { title: 'Dashboard', nav: 'Dashboard', icon: 'M4 20V11M12 20V4M20 20v-7' },
}
const ACCESS: Record<Peran, Tab[]> = { PIC: ['input', 'data'], SPV: ['data'], Admin: ['data', 'setting', 'dash'], Manager: ['dash', 'data'] }
const ORDER: Tab[] = ['input', 'data', 'setting', 'dash']

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <div className="empty"><b>Halaman gagal dimuat</b><button type="button" onClick={() => location.reload()}>Muat ulang</button></div>
      : this.props.children
  }
}

export default function App() {
  const master = useMaster().data, records = useTemuan().data, saved = useUserName().data
  const query = useQueryClient()
  const [picked, setTab] = useState<Tab>()
  if (!master || !records || saved === undefined) return <main><p className="empty">Memuat…</p></main>

  const list = users(master)
  const user = list.find(u => u.nama === saved) ?? list[0]
  const allowed = ACCESS[user.peran] ?? ['data']
  const tab = picked && allowed.includes(picked) ? picked : allowed[0]
  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0) }
  const login = (nama: string) => { query.setQueryData(['user'], nama); void repo.saveUser(nama); setTab(undefined); window.scrollTo(0, 0) }

  return (
    <>
      <header>
        <div className="ttl">
          <h1 id="judul">{TABS[tab].title}</h1>
          <small id="ctx">{user.peran === 'PIC' || user.peran === 'SPV' ? `${user.peran}, ${user.plant}` : `${user.peran}, semua plant`}</small>
        </div>
        <div className="who">
          <label htmlFor="akun">Masuk sebagai</label>
          <select id="akun" value={user.nama} onChange={e => login(e.target.value)}>
            {list.map((u, i) => <option key={i} value={u.nama}>{u.nama} ({u.peran})</option>)}
          </select>
        </div>
      </header>
      <main>
        {/* form tetap terpasang agar isian tidak hilang saat pindah tab */}
        {allowed.includes('input') && <div hidden={tab !== 'input'}><InputPage key={user.nama} master={master} user={user} /></div>}
        <Guard key={tab}>
          <Suspense fallback={<p className="empty">Memuat…</p>}>
            {tab === 'data' && <DataPage key={user.nama} records={records} user={user} onInput={user.peran === 'PIC' ? () => go('input') : undefined} />}
            {tab === 'setting' && <SettingsPage master={master} />}
            {tab === 'dash' && <DashboardPage records={records} />}
          </Suspense>
        </Guard>
      </main>
      {allowed.length > 1 && <nav aria-label="Menu utama">
        {ORDER.filter(t => allowed.includes(t)).map(t => (
          <button type="button" key={t} id={`t${ORDER.indexOf(t)}`} className={t === tab ? 'on' : ''} onClick={() => go(t)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={TABS[t].icon} /></svg><span>{TABS[t].nav}</span>
          </button>
        ))}
      </nav>}
    </>
  )
}
