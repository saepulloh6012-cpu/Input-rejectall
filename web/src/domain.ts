// Aturan bisnis, disalin dari form-reject_versi_4.html. Format data sengaja sama.
export const P = ['Plant Cibitung', 'Plant Lemah Abang'];
export const PA = [...P, 'Plant Ngoro'];
export const J = ['Pipa Standart', 'Pipa Project', 'Fitting', 'HDPE', 'Pipa PPR', 'Fitting PPR', 'Lite', 'Lok', 'Safe', 'Explas', 'Jacking'];
export const ROLES = ['PIC', 'SPV', 'Admin', 'Manager'] as const;
export const STATUS = ['Menunggu SPV', 'Menunggu Admin', 'Tervalidasi', 'Ditolak'] as const;
export const K = ['tgl', 'asal', 'plant', 'pic', 'jenis', 'scan', 'boxid', 'artikel', 'item', 'defect', 'kategori', 'qty', 'harga', 'total', 'tonase', 'rak', 'tumpak', 'warna', 'asalplant', 'nosj', 'tglkirim', 'tglsampai'] as const;

export type Role = (typeof ROLES)[number];
export type Status = (typeof STATUS)[number];
export type Field = (typeof K)[number];
export type Form = Record<Exclude<Field, 'defect'>, string> & { defect: string[] };
export type Rec = Record<Field, string> & { uid: string; id: number; oleh: string; status: Status; alasan?: string; log?: string[]; hasFoto?: boolean };
export type PlantCfg = { pic: string; warna: string; item: string; rak?: string; jenis?: string[] };
export type Master = { plant: Record<string, PlantCfg>; defect: string; kategori?: string; users?: string; antar?: number };
export type User = { nama: string; peran: Role; plant: string };

export const lines = (s?: string) => (s || '').split('\n').map(x => x.trim()).filter(Boolean);
const cols = (s: string) => s.split('|').map(x => x.trim());
export const isBox = (j: string) => j.startsWith('Fitting');
export const tanpaLok = (f: Form) => isBox(f.jenis) || f.asal === 'Antar Site';
export const qtyOk = (v: string) => Number.isInteger(+v) && +v > 0;

export const items = (m: Master, plant: string, jenis: string) => lines(m.plant[plant]?.item).map(cols).filter(x => x[0] === jenis && x[1]);
export const defs = (m: Master) => lines(m.defect).map(cols).filter(x => x[0] && x[1]);
export const asalList = (m: Master) => [...new Set(defs(m).map(x => x[0]))];
export const kategoriList = (m: Master, asal: string, jenis: string) =>
  asal === 'Antar Site' ? ['Handling Antar Site']
    : [...new Set(lines(m.kategori).map(cols).filter(a => a[0] && (!a[1] || a[1] === 'Semua' || a[1] === jenis)).map(a => a[0]))];
export const users = (m: Master): User[] => lines(m.users).map(l => { const [nama, peran, plant] = l.split('|'); return { nama, peran: peran as Role, plant }; }).filter(u => u.nama);

export function nilai(m: Master, f: Pick<Form, 'plant' | 'jenis' | 'item' | 'qty'>) {
  const x = items(m, f.plant, f.jenis).find(a => a[1] === f.item) || [];
  const q = Math.max(0, +f.qty);
  const fmtN = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 });
  const h = x[3] ? +(/^\d{1,3}(\.\d{3})+$/.test(x[3]) ? x[3].replace(/\./g, '') : x[3]) : NaN;
  const b = x[4] ? +x[4].replace(',', '.') : NaN;
  return { harga: h >= 0 ? fmtN(h) : '', total: h >= 0 ? fmtN(h * q) : '', tonase: b >= 0 ? fmtN(b * q / 1000) : '' };
}
export const num = (v: unknown) => +String(v || 0).replace(/\./g, '').replace(',', '.') || 0;
export const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 });

export const csvCell = (v: unknown) => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
export const toCsv = (list: Rec[]) => [[...K, 'status', 'oleh', 'alasan'].join(','),
  ...list.map(r => [...K.map(k => r[k]), r.status, r.oleh, r.alasan || ''].map(csvCell).join(','))].join('\n');

export const today = () => { const n = new Date(); return new Date(+n - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const newUid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('')}`;

export function defaultMaster(): Master {
  const mk = (pic: string, s: string, warna: string, lokasi: string): PlantCfg => ({
    pic, warna,
    item: `Pipa Standart|PIPA RUCIKA JIS AW 2 1/2" SC 4M||100000|5\nPipa Project|CONTOH Pipa Project||200000|10\nFitting|CONTOH Fitting ${s}|CONTOH-${s}|10000|0.5`,
    rak: ['A-01', 'A-02', 'B-01'].map(x => `CONTOH Rak ${lokasi} ${x}`).join('\n'),
  });
  return {
    plant: { [P[0]]: mk('Nama PIC Cbt', 'CBT', 'CONTOH Merah', 'CBT'), [P[1]]: { ...mk('Nama PIC LA', 'LA', 'CONTOH Biru', 'LA'), jenis: ['Pipa Standart'] } },
    defect: 'Produksi|Basah\nProduksi|CONTOH Retak\nWarehouse|CONTOH Pecah\nWarehouse|CONTOH Penyok',
  };
}
/** Melengkapi master lama dengan nilai yang ditambahkan versi-versi sebelumnya. */
export function normalizeMaster(input: Master): Master {
  const m: Master = structuredClone(input);
  P.forEach((p, i) => {
    const d = (m.plant[p] ??= { pic: '', warna: '', item: '' });
    d.rak ??= ['A-01', 'A-02', 'B-01'].map(x => `CONTOH Rak ${i ? 'LA' : 'CBT'} ${x}`).join('\n');
    d.jenis ??= [...J];
  });
  m.defect = m.defect.replace(/CONTOH Gudang/g, 'Warehouse');
  if (!m.antar) {
    m.antar = 1;
    if (!/^\s*Antar Site\s*\|/m.test(m.defect)) m.defect += '\n' + ['Basah', 'CONTOH Retak', 'CONTOH Pecah', 'CONTOH Penyok'].map(x => 'Antar Site|' + x).join('\n');
  }
  m.kategori ??= 'Handling Muat\nHandling Antar Site\nHandling Produksi\nHandling Susun\nHandling Storage\nReturn Agen';
  m.users ??= [`Nama PIC Cbt|PIC|${P[0]}`, `Nama PIC LA|PIC|${P[1]}`, `SPV Cibitung|SPV|${P[0]}`, `SPV Lemah Abang|SPV|${P[1]}`, `Admin|Admin|${P[0]}`, `Manager|Manager|${P[0]}`].join('\n');
  return m;
}
