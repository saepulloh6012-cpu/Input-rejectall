/** Data contoh untuk Dashboard. Hanya di memori: tidak disimpan dan tidak ikut CSV. */
import { PLANTS } from './master'
import { STATUS, fmt } from './records'
import type { Temuan } from './types'

const DEFECT = ['Basah', 'Retak', 'Pecah', 'Penyok', 'Gores']
const BOBOT = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4]

export const demoRecords = (n = 48): Temuan[] => Array.from({ length: n }, (_, i) => {
  const qty = 1 + ((i * 7) % 12), harga = [100000, 200000, 10000, 75000][i % 4], berat = [5, 10, 0.5, 3][i % 4]
  return {
    id: i + 1, plant: PLANTS[i % 5 < 3 ? 0 : 1], defect: DEFECT[BOBOT[(i * 5) % BOBOT.length]],
    status: STATUS[[2, 2, 2, 0, 1, 2, 0, 3][i % 8]],
    qty: String(qty), total: fmt(harga * qty), tonase: fmt((berat * qty) / 1000, 4),
  } as Temuan
})
