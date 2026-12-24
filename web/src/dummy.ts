// Data contoh untuk mencoba tampilan. Semua uid diawali "dummy-" supaya bisa dihapus bersih.
import { db, type LocalRec } from './db';
import { P, type Status } from './domain';

export const isDummy = (r: { uid: string }) => r.uid.startsWith('dummy-');
const ITEMS = [ // nama, jenis, harga, berat kg
  ['CONTOH Pipa AW 1/2" 4M', 'Pipa Standart', 10000, 0.62], ['CONTOH Pipa AW 2" 4M', 'Pipa Standart', 63000, 3.7],
  ['CONTOH Pipa AW 3" 4M', 'Pipa Standart', 124000, 7.5], ['CONTOH Pipa D 4" 4M', 'Pipa Project', 69000, 4.4],
  ['CONTOH Pipa AW 1 1/2 inci 4M', 'Pipa Retail', 38000, 3.16],
  ['CONTOH Pipa HDPE 63mm', 'HDPE', 88000, 5.1], ['CONTOH Fitting Elbow 2"', 'Fitting', 45000, 2.4],
  ['CONTOH Fitting Tee 1"', 'Fitting', 30000, 1.8],
] as const;
const DEFECT = ['Basah', 'CONTOH Retak', 'CONTOH Pecah', 'CONTOH Penyok', 'CONTOH Baret'];
const KATEGORI = ['Handling Muat', 'Handling Produksi', 'Handling Susun', 'Handling Storage', 'Return Agen'];

export function buatDummy(jumlah = 150, kini = new Date()): LocalRec[] {
  let s = 7;
  const acak = (n: number) => (s = (s * 16807) % 2147483647) % n;
  const pilih = <T,>(a: readonly T[]) => a[acak(a.length)];
  const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 });
  return Array.from({ length: jumlah }, (_, i) => {
    const d = new Date(kini.getFullYear(), kini.getMonth(), kini.getDate() - (i < 14 ? acak(23) : acak(720)), 9);
    const tgl = new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const [item, jenis, harga, berat] = pilih(ITEMS);
    const fitting = jenis === 'Fitting';
    const asal = pilih(['Produksi', 'Produksi', 'Warehouse', 'Warehouse', 'Antar Site']);
    const p = acak(5) < 3 ? 0 : 1; // Cibitung sedikit lebih banyak
    const pic = ['Nama PIC Cbt', 'Nama PIC LA'][p];
    const qty = 1 + acak(12);
    const status: Status = pilih(['Tervalidasi', 'Tervalidasi', 'Tervalidasi', 'Tervalidasi', 'Menunggu Admin', 'Menunggu SPV', 'Ditolak'] as const);
    const antar = asal === 'Antar Site';
    return {
      uid: `dummy-${i}`, id: +d + i, oleh: pic, pic, status, alasan: status === 'Ditolak' ? 'Contoh: foto kurang jelas' : '',
      tgl, asal, plant: P[p], jenis, item, defect: pilih(DEFECT), kategori: antar ? 'Handling Antar Site' : pilih(KATEGORI),
      qty: String(qty), harga: fmt(harga), total: fmt(harga * qty), tonase: fmt((berat * qty) / 1000),
      warna: fitting || antar ? '' : pilih(['CONTOH Merah', 'CONTOH Biru']), rak: fitting || antar ? '' : `CONTOH Rak A-0${1 + acak(4)}`,
      asalplant: antar ? P[1 - p] : '', nosj: antar ? `SJ-${1000 + acak(9000)}` : '', tglkirim: antar ? tgl : '', tglsampai: antar ? tgl : '',
      tumpak: fitting || antar ? '' : String(1000 + acak(9000)),
      boxid: fitting ? `BOX-${10000 + i}` : '', artikel: fitting ? `ART-${item.includes('Tee') ? 'T100' : 'E200'}` : '',
      scan: fitting ? `BOX-${10000 + i}|ART-${item.includes('Tee') ? 'T100' : 'E200'}` : '',
    };
  });
}

export async function isiDummy(jumlah = 150) {
  const tx = (await db).transaction('records', 'readwrite');
  const rows = buatDummy(jumlah);
  rows.forEach(r => tx.store.put(r));
  await tx.done;
  return rows.length;
}
export async function hapusDummy() {
  const tx = (await db).transaction('records', 'readwrite');
  const keys = (await tx.store.getAllKeys()).filter(k => k.startsWith('dummy-'));
  keys.forEach(k => tx.store.delete(k));
  await tx.done;
  return keys.length;
}
