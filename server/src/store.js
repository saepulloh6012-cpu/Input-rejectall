// Pengganti Redis di atas PostgreSQL (untuk Vercel + Supabase): sesi dan hitungan gagal login.
// Kunci cache (master, records:) sengaja tidak disimpan: membacanya lagi dari tabel sama murahnya.
const cache = k => k === 'master' || k.startsWith('records:');
const hidup = '(expires_at IS NULL OR expires_at > now())';

export function pgStore(pool) {
  const q = (sql, args) => pool.query(sql, args);
  const store = {
    get: async k => (cache(k) ? null : (await q(`SELECT v FROM kv WHERE k=$1 AND m='' AND ${hidup}`, [k])).rows[0]?.v ?? null),
    async set(k, v, { EX } = {}) {
      if (cache(k)) return;
      await q("INSERT INTO kv VALUES ($1,'',$2, now() + make_interval(secs => $3)) ON CONFLICT (k,m) DO UPDATE SET v=$2, expires_at=excluded.expires_at", [k, v, EX ?? null]);
    },
    del: async k => { await q('DELETE FROM kv WHERE k = ANY($1)', [[k].flat()]); },
    incr: async k => { await q(`INSERT INTO kv VALUES ($1,'','1',NULL) ON CONFLICT (k,m) DO UPDATE SET v = CASE WHEN kv.expires_at IS NULL OR kv.expires_at > now() THEN (kv.v::int + 1)::text ELSE '1' END`, [k]); },
    async expire(k, detik) {
      await q('UPDATE kv SET expires_at = now() + make_interval(secs => $2) WHERE k=$1', [k, detik]);
      await q('DELETE FROM kv WHERE expires_at < now()'); // dipanggil saat login saja, jadi tabel tetap kecil
    },
    sAdd: async (k, m) => { await q("INSERT INTO kv VALUES ($1,$2,'',NULL) ON CONFLICT DO NOTHING", [k, m]); },
    sMembers: async k => (await q(`SELECT m FROM kv WHERE k=$1 AND m<>'' AND ${hidup}`, [k])).rows.map(r => r.m),
    sRem: async (k, m) => { await q('DELETE FROM kv WHERE k=$1 AND m = ANY($2)', [k, [m].flat()]); },
    multi() {
      const antri = [];
      const chain = new Proxy({}, { get: (_, nama) => nama === 'exec'
        ? async () => { for (const [f, args] of antri) await store[f](...args); }
        : (...args) => (antri.push([nama, args]), chain) });
      return chain;
    },
    ping: async () => {},
    quit: async () => {},
  };
  return store;
}
