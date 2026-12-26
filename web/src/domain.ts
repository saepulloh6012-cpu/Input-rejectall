import katalog from './katalog.json';
// Aturan bisnis, disalin dari form-reject_versi_4.html. Format data sengaja sama.
export const P = ['Plant Cibitung', 'Plant Lemah Abang', 'Plant Ngoro']; // bawaan; Admin bisa menambah di Setting
export const plantList = (m: { plant: object }) => Object.keys(m.plant);
export const J = ['Pipa Standart', 'Pipa Project', 'Fitting', 'Fitting PPR', 'HDPE', 'Pipa PPR', 'SAFE', 'Kelox', 'PPSU', 'JACKING', 'Lite', 'Lok', 'Explas'];
export const ROLES = ['PIC', 'SPV', 'SPV QA', 'Admin', 'Manager'] as const;
export const STATUS = ['Menunggu SPV', 'Menunggu Admin', 'Tervalidasi', 'Ditolak', 'Dihapus'] as const;
export const K = ['tgl', 'asal', 'plant', 'pic', 'jenis', 'scan', 'boxid', 'artikel', 'item', 'defect', 'kategori', 'qty', 'harga', 'total', 'tonase', 'rak', 'tumpak', 'warna', 'asalplant', 'nosj', 'tglkirim', 'tglsampai'] as const;

export type Role = (typeof ROLES)[number] | 'Teknisi';
export type Status = (typeof STATUS)[number];
export type Field = (typeof K)[number];
export type Form = Record<Exclude<Field, 'defect'>, string> & { defect: string[] };
export type Rec = Record<Field, string> & { uid: string; id: number; oleh: string; status: Status; alasan?: string; log?: string[]; hasFoto?: boolean };
export type PlantCfg = { pic: string; warna: string; item: string; rak?: string; jenis?: string[] };
export type Master = { plant: Record<string, PlantCfg>; defect: string; kategori?: string; users?: string; antar?: number; katalog?: number; qa?: number };
export type User = { nama: string; peran: Role; plant: string; bagian?: string[] };

export const lines = (s?: string) => (s || '').split('\n').map(x => x.trim()).filter(Boolean);
const cols = (s: string) => s.split('|').map(x => x.trim());
export const isBox = (j: string) => j.startsWith('Fitting');
/** Satuan: fitting dihitung per boks (BX), lainnya batang. */
export const uom = (j: string) => (isBox(j || '') ? 'BX' : 'BTG');
export const tanpaLok = (f: Form) => isBox(f.jenis) || f.asal === 'Antar Site';
export const qtyOk = (v: string) => Number.isInteger(+v) && +v > 0;

/* Katalog dari sheet Master: [jenis, sub kategori, nama, article, berat kg, jenis fisik]. Tanpa harga. */
const perJenis = new Map<string, string[][]>();
for (const r of katalog.item) (perJenis.get(r[0]) ?? perJenis.set(r[0], []).get(r[0])!).push(r);
/* Di form: Jenis item = kelompok, Sub kategori = pilihan di dalamnya.
   Yang disimpan (dan masuk rekap) tetap nilai "Jenis item" dari sheet Master: HDPE, Kelox, Fitting PPR, dst. */
export type Sub = { label: string; jenis: string; cocok?: (x: string[]) => boolean };
const pipa = (x: string[]) => /PIP[AE]/i.test(x[1]); // Kelox berisi pipa dan fitting sekaligus
const sheet = (kategori?: string) => (x: string[]) => x[5] === kategori;
const satu = (jenis: string, label = jenis, cocok?: Sub['cocok']): Sub => ({ label, jenis, cocok });
export const KELOMPOK: Record<string, Sub[]> = {
  'Pipa Standart': [satu('Pipa Standart')],
  'Pipa Project': [satu('HDPE'), satu('Kelox', 'Kelox', pipa), satu('Pipa PPR'), satu('SAFE'), satu('JACKING'), satu('Pipa Project', 'Pipa Project lain')],
  Fitting: [
    satu('Fitting', 'Fitting Lokal', sheet('Fittng Lokal')), satu('Fitting', 'Fitting Import', sheet('Fitting Import')),
    satu('Fitting PPR'), satu('PPSU'), satu('Kelox', 'Kelox', x => !pipa(x)),
    satu('Fitting', 'Fitting lain', sheet(undefined)), // item buatan Admin di Setting
  ],
};
/** Pembagian tugas PIC dan SPV. Kosong pada user = semua bagian. */
export const BAGIAN = ['Pipa Standart', 'Pipa Project', 'Fitting'];
/** Kelompok sebuah temuan (sama dengan kelompokSql di server/src/app.js). */
export const kelompokDari = (jenis: string, item: string) =>
  jenis === 'Pipa Retail' ? 'Pipa Standart'
    : Object.keys(KELOMPOK).find(g => KELOMPOK[g].some(s => s.jenis === jenis && (jenis !== 'Kelox' || s.cocok!([jenis, item])))) || jenis;
export const dalamBagian = (u: User, r: { jenis: string; item: string }) => !u.bagian?.length || u.bagian.includes(kelompokDari(r.jenis, r.item));
/** Jenis yang belum punya kelompok (Lite, Lok, Explas) berdiri sendiri. */
for (const j of J) if (!Object.values(KELOMPOK).some(s => s.some(x => x.jenis === j))) KELOMPOK[j] = [satu(j)];

const tuple = (r: string[]) => [r[0], r[2], r[3], '', r[4], r[1]];
const semuaSub = Object.values(KELOMPOK).flat();
const subRow = (r: string[]) => semuaSub.find(s => s.jenis === r[0] && (s.cocok?.(tuple(r)) ?? true));
const subByItem = new Map(katalog.item.map(r => [r[2], subRow(r)?.label || '']));
/** Relasi item → sub kategori (dipakai filter Dashboard). */
export const subItem = (item: string) => subByItem.get(item) || '';
// sheet menandai pipa Kelox sebagai fitting; defect-nya harus defect pipa
const fisikItem = new Map(katalog.item.map(r => [r[2], r[0] === 'Kelox' && pipa(tuple(r)) ? 'Pipa' : r[5]]));
// master item bisa ribuan baris dan dibaca berkali-kali tiap render: urai sekali saja
const uraian = new Map<string, string[][]>();
function barisItem(teks = '') {
  let x = uraian.get(teks);
  if (!x) {
    if (uraian.size > 8) uraian.clear();
    uraian.set(teks, (x = lines(teks).map(cols)));
  }
  return x;
}
/** Item satu jenis: [jenis, nama, article, harga, berat, sub]. Item buatan Admin di Setting didahulukan. */
export function items(m: Master, plant: string, jenis: string) {
  const sendiri = barisItem(m.plant[plant]?.item).filter(x => x[0] === jenis && x[1]);
  const ada = new Set(sendiri.map(x => x[1]));
  const sheet = new Map((perJenis.get(jenis) || []).map(r => [r[2], tuple(r)]));
  // item sheet yang diisi ulang Admin (mis. harga lewat import): sel kosong tetap memakai data sheet
  const gabungan = sendiri.map(x => {
    const k = sheet.get(x[1]);
    return k ? [x[0], x[1], x[2] || k[2], x[3] || '', x[4] || k[4], x[5] || k[5]] : x;
  });
  return [...gabungan, ...[...sheet.values()].filter(r => !ada.has(r[1]))];
}
/** Sub kategori sebuah kelompok yang punya item dan jenisnya aktif di plant itu. */
export function subKelompok(m: Master, plant: string, kelompok: string): Sub[] {
  const aktif = m.plant[plant]?.jenis || (m.plant[plant] ? J : []);
  return (KELOMPOK[kelompok] || []).filter(s => aktif.includes(s.jenis) && items(m, plant, s.jenis).some(x => s.cocok?.(x) ?? true));
}
/** Jenis defect untuk asal dan item; bila asal itu tidak punya daftar (mis. Antar Site), pakai semua yang fisiknya cocok. */
export function defectUntuk(m: Master, asal: string, jenis: string, item: string) {
  const fisik = fisikItem.get(item) || (isBox(jenis) ? 'Fitting' : 'Pipa');
  const cocok = defs(m).filter(x => !item && !jenis ? true : !x[2] || x[2] === 'Semua' || x[2] === fisik);
  const seAsal = cocok.filter(x => x[0] === asal);
  return [...new Set((seAsal.length || !asal ? seAsal : cocok).map(x => x[1]))];
}
/** Baris master dengan article dan jenis yang sama (rumus AppSheet). Plant terpilih didahulukan. */
export function cariArtikel(m: Master, plant: string, jenis: string, artikel: string) {
  if (!artikel) return undefined;
  for (const p of [plant, ...Object.keys(m.plant)]) {
    const hit = items(m, p, jenis).find(x => x[2] === artikel);
    if (hit) return hit;
  }
}
/** Item yang bisa dipilih: milik plant, ditambah hasil scan bila master-nya ada di plant lain. */
export function itemList(m: Master, plant: string, jenis: string, artikel = '') {
  const milik = items(m, plant, jenis);
  const hit = cariArtikel(m, plant, jenis, artikel);
  return hit && !milik.some(x => x[1] === hit[1]) ? [...milik, hit] : milik;
}
/** INDEX(SPLIT([Scan],"|"),1) = Box ID, INDEX(..., 2) = Article number. */
export function pecahScan(scan: string) {
  const [boxid = '', artikel = ''] = scan.split('|').map(x => x.trim());
  return boxid && artikel ? { boxid, artikel } : null;
}

export const defs = (m: Master) => lines(m.defect).map(cols).filter(x => x[0] && x[1]);
export const asalList = (m: Master) => [...new Set([...defs(m).map(x => x[0]), 'Antar Site'])];
export const kategoriList = (m: Master, asal: string, jenis: string) =>
  asal === 'Antar Site' ? ['Antar Site']
    : asal === 'Produksi' ? [lines(m.kategori).map(l => cols(l)[0]).find(k => /produksi/i.test(k)) || 'Produksi'] // otomatis
    : [...new Set(lines(m.kategori).map(cols).filter(a => a[0] && (!a[1] || a[1] === 'Semua' || a[1] === jenis)).map(a => a[0]))];
/** Akun tetap di luar daftar user: perbaikan, pemeliharaan, dan pengaturan teknis. */
export const TEKNISI: User = { nama: 'Teknisi', peran: 'Teknisi', plant: P[0], bagian: [] };
/** Hak setingkat Admin (sama dengan server). */
export const kelola = (u: { peran: Role }) => u.peran === 'Admin' || u.peran === 'Teknisi';
export const users = (m: Master): User[] => lines(m.users).map(l => {
  const [nama, peran, plant, bagian = ''] = cols(l);
  return { nama, peran: peran as Role, plant, bagian: peran === 'PIC' || peran === 'SPV' ? bagian.split(',').map(x => x.trim()).filter(Boolean) : [] };
}).filter(u => u.nama);

export function nilai(m: Master, f: Pick<Form, 'plant' | 'jenis' | 'item' | 'qty' | 'artikel'>) {
  const x = itemList(m, f.plant, f.jenis, f.artikel).find(a => a[1] === f.item) || [];
  const q = Math.max(0, +f.qty);
  const fmtN = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 6 });
  const h = x[3] ? +(/^\d{1,3}(\.\d{3})+$/.test(x[3]) ? x[3].replace(/\./g, '') : x[3]) : NaN;
  const b = x[4] ? +x[4].replace(',', '.') : NaN;
  return { harga: h >= 0 ? fmtN(h) : '', total: h >= 0 ? fmtN(h * q) : '', tonase: b >= 0 ? fmtN(b * q / 1000) : '' };
}
export const num = (v: unknown) => +String(v || 0).replace(/\./g, '').replace(',', '.') || 0;
export const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 });

export const csvCell = (v: unknown) => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
/* Susunan kolom mengikuti sheet rekap: nama dan urutannya jangan diubah. */
export const SHEET = ['Timestamp', 'Week', 'Lokasi temuan', 'Asal Plant', 'Tanggal temuan', 'Nama yang menemukan', 'Jenis item', 'Uom', 'Scan', 'Box Id', 'Article', 'Nama Item', 'Berat', 'Total Berat', 'Asal reject', 'Jenis defect', 'category defect', 'Jumlah Pipa Reject', 'Asal Rak', 'Nomor Tumpak', 'Gambar Pipa Reject', 'Warna Coretan', 'Harga', 'Total Harga', 'No. SJ', 'Tgl Pengiriman', 'Tgl Sampai', 'ID_Temuan'];
const tglSheet = (t: string) => (t ? `${t.slice(5, 7)}/${t.slice(8, 10)}/${t.slice(0, 4)}` : '');
const angkaSheet = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
/** Minggu dalam bulan, Senin sampai Sabtu. Hari Minggu ikut week sebelumnya. */
function minggu(t: string) {
  if (!t) return '';
  const awal = new Date(t.slice(0, 8) + '01T00:00').getDay() - 1; // -1 bila tanggal 1 hari Minggu
  const n = Math.max(1, Math.ceil((+t.slice(8, 10) + awal) / 7));
  return `Minggu ${['Pertama', 'Kedua', 'Ketiga', 'Keempat', 'Kelima', 'Keenam'][n - 1]} (Week ${n})`;
}
export function barisSheet(r: Rec & { hasFoto?: boolean }): string[] {
  const dibuat = new Date(r.id);
  const kg = num(r.tonase) * 1000;
  return [
    r.id > 1e11 ? tglSheet(new Date(+dibuat - dibuat.getTimezoneOffset() * 6e4).toISOString()) : '', minggu(r.tgl), r.plant, r.asalplant, tglSheet(r.tgl), r.pic,
    r.jenis, uom(r.jenis), r.scan, r.boxid || '0', r.artikel, r.item,
    kg && +r.qty ? angkaSheet(kg / +r.qty) : '', kg ? angkaSheet(kg) : '', r.asal, r.defect, r.kategori, r.qty, r.rak, r.tumpak,
    r.hasFoto ? 'Ada foto' : '', r.warna, r.harga ? String(num(r.harga)) : '', String(num(r.total)), r.nosj, tglSheet(r.tglkirim), tglSheet(r.tglsampai),
    `${r.jenis}-${r.uid.replace(/-/g, '').slice(0, 8)}`,
  ].map(v => v ?? '');
}
/** Kelompok produk mengikuti form: Fitting, PPSU, dan Kelox non-pipa masuk Fitting. */
export const produk = (r: { jenis: string; item: string }) =>
  isBox(r.jenis) || r.jenis === 'PPSU' || (r.jenis === 'Kelox' && !pipa(['', r.item])) ? 'Fitting' : 'Pipa';
export const toCsv = (list: Rec[]) => [SHEET, ...list.map(barisSheet)].map(b => b.map(csvCell).join(',')).join('\n');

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
/** Pipa Retail tidak ada: itu Pipa Standart. */
export const namaJenis = (j: string) => (j === 'Pipa Retail' ? 'Pipa Standart' : j);
/** Melengkapi master lama dengan nilai yang ditambahkan versi-versi sebelumnya. */
export function normalizeMaster(input: Master): Master {
  const m: Master = structuredClone(input);
  if (!m.katalog) { // sekali saja: daftar defect dan kategori mengikuti sheet
    m.katalog = 1;
    m.antar = 1;
    const asal = ['Produksi', 'Warehouse'];
    m.defect = [...katalog.defect].sort((a, b) => asal.indexOf(a[0]) - asal.indexOf(b[0])).map(x => x.join('|')).join('\n');
    m.kategori = katalog.kategori.join('\n');
    for (const d of Object.values(m.plant)) d.jenis = [...J];
  }
  for (const p of P) m.plant[p] ??= { pic: '', warna: '', item: '' };
  plantList(m).forEach(p => {
    const d = m.plant[p];
    const i = P.indexOf(p);
    d.rak ??= i === 0 || i === 1 ? ['A-01', 'A-02', 'B-01'].map(x => `CONTOH Rak ${i ? 'LA' : 'CBT'} ${x}`).join('\n') : '';
    d.jenis = [...new Set((d.jenis ?? J).map(namaJenis))];
    d.item = d.item.replace(/^\s*Pipa Retail\s*\|/gm, 'Pipa Standart|');
  });
  m.defect = m.defect.replace(/CONTOH Gudang/g, 'Warehouse');
  if (!m.antar) {
    m.antar = 1;
    if (!/^\s*Antar Site\s*\|/m.test(m.defect)) m.defect += '\n' + ['Basah', 'CONTOH Retak', 'CONTOH Pecah', 'CONTOH Penyok'].map(x => 'Antar Site|' + x).join('\n');
  }
  m.kategori ??= 'Handling Muat\nHandling Antar Site\nHandling Produksi\nHandling Susun\nHandling Storage\nReturn Agen';
  m.users ??= [`Nama PIC Cbt|PIC|${P[0]}`, `Nama PIC LA|PIC|${P[1]}`, `SPV Cibitung|SPV|${P[0]}`, `SPV Lemah Abang|SPV|${P[1]}`, `Admin|Admin|${P[0]}`, `Manager|Manager|${P[0]}`].join('\n');
  m.kategori = [...new Set(m.kategori.replace(/\|\s*Pipa Retail\s*$/gm, '|Pipa Standart').split('\n'))].join('\n');
  if (!m.qa) { // sekali saja: akun SPV QA untuk master lama
    m.qa = 1;
    if (!users(m).some(u => u.peran === 'SPV QA')) m.users += `\nSPV QA|SPV QA|${P[0]}`;
  }
  return m;
}
