import { useMemo } from 'react';
import type { LocalRec } from '../db';
import { fmt, num, P } from '../domain';

function Kpi({ a }: { a: LocalRec[] }) {
  const sum = (k: 'qty' | 'tonase' | 'total') => fmt(a.reduce((t, r) => t + num(r[k]), 0));
  return <div className="kpi">{[['Temuan', a.length], ['Qty reject', sum('qty')], ['Tonase', sum('tonase')], ['Nilai (Rp)', sum('total')]].map(([t, v]) => <div key={t}><small>{t}</small><b>{v}</b></div>)}</div>;
}

export default function Dashboard({ records }: { records: LocalRec[] }) {
  const { ok, top } = useMemo(() => {
    const ok = records.filter(r => r.status !== 'Ditolak');
    const n: Record<string, number> = {};
    ok.forEach(r => r.defect.split(', ').forEach(x => (n[x] = (n[x] || 0) + 1)));
    return { ok, top: Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 5) };
  }, [records]);
  return (
    <section id="p3">
      <h2>Monitoring semua plant</h2>
      <small>Temuan yang ditolak tidak dihitung.</small>
      <Kpi a={ok} />
      {P.map(p => {
        const a = ok.filter(r => r.plant === p), valid = a.filter(r => r.status === 'Tervalidasi').length;
        return <div className="card" key={p}><b>{p}</b><Kpi a={a} /><p>Menunggu validasi: {a.length - valid}. Tervalidasi: {valid}</p></div>;
      })}
      <div className="card">
        <b>Defect terbanyak</b>
        {top.map(([x, v]) => <div className="bar2" key={x}><span>{x} ({v})</span><i style={{ width: `${(v / top[0][1]) * 100}%` }} /></div>)}
        {!top.length && <p>Belum ada temuan.</p>}
      </div>
    </section>
  );
}
