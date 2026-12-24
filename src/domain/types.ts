export type Plant = { pic: string; warna: string; item: string; rak: string; jenis?: string[] }
/** Master disimpan sebagai teks: satu baris per entri, kolom dipisah "|". */
export type Master = { plant: Record<string, Plant>; defect: string; kategori: string; users: string; antar?: number }
export type Peran = 'PIC' | 'SPV' | 'Admin' | 'Manager'
export type User = { nama: string; peran: Peran; plant: string }
export type Status = 'Menunggu SPV' | 'Menunggu Admin' | 'Tervalidasi' | 'Ditolak'
export const FIELDS = ['tgl','asal','plant','pic','jenis','scan','boxid','artikel','item','defect','kategori','qty','harga','total','tonase','rak','tumpak','warna','asalplant','nosj','tglkirim','tglsampai'] as const
export type Field = (typeof FIELDS)[number]
export type Draft = Record<Exclude<Field, 'defect'>, string> & { defect: string[] }
export type Temuan = Record<Field, string> & { id: number; oleh?: string; status?: Status; alasan?: string; log?: string[]; foto64?: string }
