/* Definisi kolom tabel Data: satu tempat untuk judul pendek, jenis nilai, dan susunan ringkas.
   Menambah atau mengurangi kolom tampilan cukup dari file ini. */
import { barisSheet, fmt, SHEET, type Rec } from './domain';

export type Jenis = 'teks' | 'angka' | 'tanggal';
export type Kolom = { id: string; judul: string; jenis: Jenis; i: number };

const PENDEK: Record<string, string> = { 'Nama Item': 'Item', 'Tanggal temuan': 'Tanggal', 'Jumlah Pipa Reject': 'Qty', 'Jenis defect': 'Defect', 'Lokasi temuan': 'Plant', 'Total Harga': 'Total (Rp)', 'Harga': 'Harga (Rp)', 'Nama yang menemukan': 'PIC', 'Berat': 'Berat (kg)', 'Total Berat': 'Total berat (kg)' };
const ANGKA = ['Berat', 'Total Berat', 'Jumlah Pipa Reject', 'Harga', 'Total Harga'];
const TANGGAL = ['Timestamp', 'Tanggal temuan', 'Tgl Pengiriman', 'Tgl Sampai'];
export const KOLOM: Kolom[] = [...SHEET, 'Status'].map((id, i) => ({ id, i, judul: PENDEK[id] || id, jenis: ANGKA.includes(id) ? 'angka' : TANGGAL.includes(id) ? 'tanggal' : 'teks' }));
export const RINGKAS = ['Nama Item', 'Jumlah Pipa Reject', 'Uom', 'Tanggal temuan', 'Jenis defect', 'Lokasi temuan', 'Status', 'Total Harga', 'Nama yang menemukan'];
export const kolom = (id: string) => KOLOM.find(k => k.id === id)!;

const ingat = new WeakMap<Rec, string[]>();
/** Nilai satu baris sesuai susunan sheet + status, dihitung sekali per record. */
export function nilaiBaris(r: Rec) {
  let v = ingat.get(r);
  if (!v) ingat.set(r, (v = [...barisSheet(r), r.status]));
  return v;
}
const desimal = (v: string) => +v.replace(',', '.') || 0;
/** Tulisan di layar: tanggal dd/mm/yyyy, angka dengan pemisah ribuan Indonesia. */
export function tampil(k: Kolom, v: string) {
  if (!v) return '';
  if (k.jenis === 'angka') return fmt(desimal(v));
  if (k.jenis === 'tanggal') return `${v.slice(3, 5)}/${v.slice(0, 2)}/${v.slice(6)}`;
  return v;
}
export function banding(k: Kolom, a: string, b: string) {
  if (k.jenis === 'angka') return desimal(a) - desimal(b);
  if (k.jenis === 'tanggal') { const x = (v: string) => v.slice(6) + v.slice(0, 2) + v.slice(3, 5); return x(a).localeCompare(x(b)); }
  return a.localeCompare(b, 'id', { numeric: true });
}

/** Filter ala Excel: kolom -> daftar nilai (tulisan di layar) yang boleh tampil. */
export type Saring = Record<string, string[]>;
export function lolos(rows: Rec[], saring: Saring, kecuali = '') {
  const syarat = Object.entries(saring).filter(([id]) => id !== kecuali).map(([id, v]) => [kolom(id), new Set(v)] as const);
  return syarat.length ? rows.filter(r => { const v = nilaiBaris(r); return syarat.every(([k, s]) => s.has(tampil(k, v[k.i]))); }) : rows;
}
export function ringkasan(rows: Rec[]) {
  let qty = 0, kg = 0, rp = 0;
  for (const r of rows) { const v = nilaiBaris(r); qty += desimal(v[kolom('Jumlah Pipa Reject').i]); kg += desimal(v[kolom('Total Berat').i]); rp += desimal(v[kolom('Total Harga').i]); }
  return { qty, kg, rp };
}
/** Teks berpisah tab supaya bisa langsung ditempel ke Excel atau Google Sheet. */
export function keTsv(rows: Rec[], tampak: Kolom[]) {
  const sel = (v: string) => v.replace(/[\t\r\n]+/g, ' ').replace(/^[=+\-@]/, "'$&");
  return [tampak.map(k => k.id), ...rows.map(r => { const v = nilaiBaris(r); return tampak.map(k => sel(k.jenis === 'tanggal' ? tampil(k, v[k.i]) : v[k.i])); })].map(b => b.join('\t')).join('\n');
}
