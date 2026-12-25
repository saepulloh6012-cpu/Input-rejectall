/* Import Excel untuk daftar di Setting. Murni: tidak menyentuh penyimpanan. */
export type ColImpor = { t: string; alias?: string; o?: readonly string[]; pilih?: readonly string[]; num?: boolean; kunci?: boolean };
export type Aturan = {
  dasar?: string[][]; // data bawaan yang sudah tersedia: hanya disimpan bila diubah
  lengkapi?: (isi: string[], lama?: string[]) => string[] | string;
};
export type Hasil = { rows: string[][]; baru: number; diperbarui: number; sama: number; salah: string[] };

const rapi = (v: unknown) => String(v ?? '').replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const kecil = (v: unknown) => rapi(v).toLowerCase();
const cocok = (v: string, o: readonly string[]) => o.find(x => kecil(x) === kecil(v));
const angka = /^(\d{1,3}(\.\d{3})+(,\d+)?|\d+([.,]\d+)?)$/;

/**
 * Gabungkan isi file (baris pertama = judul kolom) ke daftar yang ada.
 * Data dengan kunci yang sama tidak pernah digandakan: isinya diperbarui, sel kosong tidak menimpa.
 */
export function gabung(cols: ColImpor[], ada: string[][], file: unknown[][], { dasar = [], lengkapi }: Aturan = {}): Hasil {
  const judul = (file[0] || []).map(kecil);
  const letak = cols.map(c => { const i = judul.indexOf(kecil(c.t)); return i < 0 && c.alias ? judul.indexOf(kecil(c.alias)) : i; });
  const kunci = cols.map((c, i) => (c.kunci ? i : -1)).filter(i => i >= 0);
  const hilang = kunci.filter(i => letak[i] < 0).map(i => cols[i].t);
  if (hilang.length) throw new Error(`Kolom ${hilang.join(', ')} tidak ada di baris pertama. Pakai Template Excel.`);

  const rows = ada.map(r => cols.map((_, i) => rapi(r[i])));
  const id = (r: string[]) => kunci.map(i => kecil(r[i])).join('|');
  const peta = new Map(rows.map((r, n) => [id(r), n]));
  const asli = rows.length;
  const bawaan = new Map(dasar.map(r => [id(r), r]));
  const setara = (i: number, a: string, b: string) => a === b || (!!cols[i].num && a.replace(',', '.') === b.replace(',', '.'));
  let ubahBawaan = 0;
  const utuh = new Set<string>(); // baris bawaan yang disebut tanpa perubahan
  const berubah = new Set<number>(), disebut = new Set<number>();
  const salah: string[] = [];
  file.slice(1).forEach((mentah, urut) => {
    if (mentah.every(v => !rapi(v))) return;
    const gagal = (alasan: string) => { salah.push(`Baris ${urut + 2}: ${alasan}`); };
    const isi: string[] = [];
    for (const [i, c] of cols.entries()) {
      let v = letak[i] < 0 ? '' : rapi(mentah[letak[i]]);
      if (v && c.o) {
        const x = cocok(v === 'Pipa Retail' ? 'Pipa Standart' : v, c.o);
        if (!x) return gagal(`${c.t} "${v}" tidak dikenal`);
        v = x;
      }
      if (v && c.pilih) {
        const semua = v.split(/[,+;]/).map(rapi).filter(Boolean);
        const x = semua.map(s => cocok(s, c.pilih!));
        if (x.some(s => !s)) return gagal(`${c.t} "${v}" tidak dikenal`);
        v = x.join(', ');
      }
      if (v && c.num) {
        v = v.replace(/^rp\.?\s*/i, '');
        if (!angka.test(v)) return gagal(`${c.t} "${v}" bukan angka`);
      }
      if (!v && c.kunci) return gagal(`${c.t} kosong`);
      isi.push(v);
    }
    let lengkap = isi;
    const n = peta.get(id(isi));
    const lama = n === undefined ? bawaan.get(id(isi)) : rows[n];
    if (lengkapi) {
      const x = lengkapi(isi, lama);
      if (typeof x === 'string') return gagal(x);
      lengkap = x;
    }
    // sel kosong tidak menimpa, kunci tetap seperti tulisan yang sudah ada
    const hasil = lama ? lama.map((v, i) => (lengkap[i] && !cols[i].kunci && !setara(i, v, lengkap[i]) ? lengkap[i] : v)) : lengkap.map((v, i) => v || cols[i].o?.[0] || '');
    const beda = !!lama && hasil.some((v, i) => v !== lama[i]);
    if (n !== undefined) {
      if (n < asli) { disebut.add(n); if (beda) berubah.add(n); }
      rows[n] = hasil;
      return;
    }
    if (lama && !beda) { utuh.add(id(isi)); return; }
    if (lama) ubahBawaan++;
    peta.set(id(isi), rows.length);
    rows.push(hasil);
  });
  return { rows, baru: rows.length - asli - ubahBawaan, diperbarui: berubah.size + ubahBawaan, sama: disebut.size - berubah.size + utuh.size, salah };
}
