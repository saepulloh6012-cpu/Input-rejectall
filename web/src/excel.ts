// Unduh .xlsx dari baris yang sedang tampil; pustaka baru dimuat saat dipakai.
import { barisSheet, SHEET, type Rec } from './domain';

const ANGKA = ['Berat', 'Total Berat', 'Jumlah Pipa Reject', 'Harga', 'Total Harga'];

export async function unduhExcel(list: Rec[], nama: string) {
  const { default: tulis } = await import('write-excel-file/browser');
  const judul = [...SHEET, 'Status'].map(value => ({ value, type: String, fontWeight: 'bold' as const }));
  const isi = list.map(r => [...barisSheet(r), r.status].map((v, i) => {
    if (v === '') return null;
    return ANGKA.includes(SHEET[i]) ? { value: Number(v.replace(',', '.')), type: Number } : { value: v, type: String };
  }));
  await tulis([judul, ...isi], { columns: judul.map(k => ({ width: k.value === 'Nama Item' ? 44 : 18 })), stickyRowsCount: 1 }).toFile(nama);
}
