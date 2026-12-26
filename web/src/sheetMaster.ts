/* Sheet "Master" dan "Jenis_defect" -> master aplikasi. Murni: tidak menyentuh penyimpanan. */
import { J, lines, namaJenis, type Master } from './domain';
import { dariTabel, keTabel, sheetTabel } from './masterItem';

type Baris = unknown[][];
const rapi = (v: unknown) => String(v ?? '').replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const kecil = (v: unknown) => rapi(v).toLowerCase();
/** Ambil kolom menurut judul di baris pertama, dalam urutan yang diminta. */
function kolom(sheet: Baris, judul: string[]) {
  const ada = (sheet[0] || []).map(kecil);
  const letak = judul.map(j => ada.indexOf(j.toLowerCase()));
  return sheet.slice(1).map(r => letak.map(i => (i < 0 ? '' : rapi(r[i]))));
}

/**
 * Item sheet yang baru atau berbeda dari master bawaan ditambahkan ke semua plant;
 * daftar defect diganti seluruhnya. Sheet kosong tidak menghapus apa pun.
 */
export function dariSheet(master: Master, item: Baris, defect: Baris) {
  const angka = (v: string) => v.replace(',', '.');
  const bawaan = new Map(sheetTabel().map(r => [r[2].toLowerCase(), r]));
  const beda = new Map<string, string>();
  let dilewati = 0;
  for (const [j, cat, art, nama, berat, harga] of kolom(item, ['Jenis item', 'Category', 'Article', 'Nama Item', 'BERAT', 'HARGA'])) {
    if (!nama) continue;
    const jenis = J.find(x => x.toLowerCase() === namaJenis(j).toLowerCase());
    if (!jenis) { dilewati++; continue; }
    const t = keTabel([jenis, nama, art, harga, berat, cat].join('|'));
    const lama = bawaan.get(nama.toLowerCase());
    // sel kosong di sheet tidak dianggap perubahan
    if (lama && [0, 1, 3, 4, 5].every(i => !t[i] || angka(t[i]) === angka(lama[i] || ''))) continue;
    beda.set(nama.toLowerCase(), dariTabel(t.map((v, i) => v || lama?.[i] || '')));
  }
  const plant = Object.fromEntries(Object.entries(master.plant).map(([n, d]) => [n, {
    ...d, item: [...lines(d.item).filter(x => !beda.has((x.split('|')[1] || '').trim().toLowerCase())), ...beda.values()].join('\n'),
  }]));
  const daftar = kolom(defect, ['Asal Reject', 'Jenis_cacat', 'jenis_Fisik']).filter(([a, d]) => a && d).map(([a, d, f]) => [a, d, f || 'Semua'].join('|'));
  return {
    master: { ...master, plant, defect: daftar.length ? [...new Set(daftar)].join('\n') : master.defect },
    item: beda.size, defect: daftar.length, dilewati,
  };
}
