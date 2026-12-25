/* Tabel Master item di Setting: kolom Jenis item + Sub kategori <-> baris master "Jenis|Nama|Article|Harga|Berat[|Category]". */
import katalog from './katalog.json';
import { KELOMPOK, kelompokDari } from './domain';

export const KOLOM_ITEM = ['Jenis item', 'Sub kategori', 'Nama item', 'Article number', 'Harga (Rp)', 'Berat (kg)'];
export const KELOMPOK_ITEM = Object.keys(KELOMPOK);
export const SUB_ITEM = [...new Set(Object.values(KELOMPOK).flat().map(s => s.label))];
export const subDari = (kelompok: string) => (KELOMPOK[kelompok] || []).map(s => s.label);
/** Fitting Lokal/Import tidak terbaca dari nama jenis, jadi category sheet ikut disimpan. */
const CATEGORY: Record<string, string> = { 'Fitting Lokal': 'Fittng Lokal', 'Fitting Import': 'Fitting Import' };
const catSheet = new Map(katalog.item.map(r => [r[2], r[1]]));
const sama = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function keTabel(baris: string): string[] {
  const [jenis = '', nama = '', art = '', harga = '', berat = '', cat = ''] = baris.split('|').map(x => x.trim());
  const k = kelompokDari(jenis, nama);
  const x = [jenis, nama, art, harga, berat, cat || (jenis === 'Fitting' ? catSheet.get(nama) : undefined)] as string[];
  const sub = (KELOMPOK[k] || []).find(s => s.jenis === jenis && (s.cocok?.(x) ?? true));
  return [k, sub?.label || jenis, nama, art, harga, berat];
}
export function dariTabel([k, sub, nama, art, harga, berat]: string[]) {
  const jenis = KELOMPOK[k]?.find(s => s.label === sub)?.jenis || sub;
  return [jenis, nama, art, harga, berat, ...(CATEGORY[sub] ? [CATEGORY[sub]] : [])].join('|');
}
/** Seluruh item sheet dalam bentuk tabel. */
export const sheetTabel = () => katalog.item.map(r => keTabel([r[0], r[2], r[3], '', r[4], r[1]].join('|')));

/** Lengkapi dan periksa satu baris import. Hasil teks = alasan baris ditolak. */
export function lengkapiItem(isi: string[], lama?: string[]): string[] | string {
  let [k, sub] = isi;
  const nama = isi[2];
  if (!k && !sub) {
    if (!lama) return 'item baru perlu Jenis item dan Sub kategori';
    [k, sub] = lama;
  }
  // "Jenis item" boleh diisi nilai sheet (HDPE, Fitting PPR, ...)
  if (k && !KELOMPOK_ITEM.some(g => sama(g, k))) { sub ||= k; k = ''; }
  k = KELOMPOK_ITEM.find(g => sama(g, k)) || '';
  if (!k) {
    const calon = KELOMPOK_ITEM.filter(g => subDari(g).some(s => sama(s, sub)));
    if (!calon.length) return sama(sub, 'Fitting') ? lengkapiItem(['Fitting', 'Fitting lain', ...isi.slice(2)], lama) : `Sub kategori "${sub}" tidak dikenal`;
    k = calon.length > 1 ? (calon.includes(kelompokDari(sub, nama)) ? kelompokDari(sub, nama) : calon[0]) : calon[0];
  }
  const pilihan = subDari(k);
  if (!sub) sub = lama && lama[0] === k ? lama[1] : pilihan.length === 1 ? pilihan[0] : '';
  if (!sub) return `Sub kategori untuk ${k} kosong`;
  const s = pilihan.find(x => sama(x, sub));
  if (!s) return `Sub kategori "${sub}" bukan bagian dari ${k}`;
  if (s === 'Kelox' && kelompokDari('Kelox', nama) !== k) return `"${nama}": pipa Kelox harus mengandung kata PIPA/PIPE, fitting Kelox tidak boleh`;
  return [k, s, ...isi.slice(2)];
}
