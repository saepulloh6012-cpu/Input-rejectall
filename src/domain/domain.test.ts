import { describe, expect, it } from 'vitest'
import { amounts, change, emptyDraft, missing, qtyOk, scan } from './form'
import { PLANTS, normalize, users } from './master'
import { canValidate, num, toCsv, transition } from './records'
import type { Temuan } from './types'

const m = normalize(), [pic, , spv, , admin] = users(m)

describe('form', () => {
  const pick = () => change(m, change(m, emptyDraft(), pic, 'asal', 'Produksi'), pic, 'jenis', 'Fitting')
  it('PIC terkunci ke plant dan nama sendiri', () => {
    const d = change(m, emptyDraft(), pic, 'plant', PLANTS[1])
    expect([d.plant, d.pic]).toEqual([pic.plant, pic.nama])
  })
  it('scan barcode mengisi item dan nilai', () => {
    const { draft, msg } = scan(m, pick(), 'BX1|CONTOH-CBT')
    expect([msg, draft.boxid, draft.item]).toEqual(['', 'BX1', 'CONTOH Fitting CBT'])
    expect(amounts(m, { ...draft, qty: '3' }).total).toBe('30.000')
    expect(scan(m, pick(), 'salah').msg).toContain('Format barcode')
  })
  it('qty harus bulat dan fitting tidak wajib warna', () => {
    expect([qtyOk('1.5'), qtyOk('0'), qtyOk('2')]).toEqual([false, false, true])
    expect(missing(pick())).not.toContain('warna')
  })
  it('Antar Site mengunci kategori', () => {
    expect(change(m, emptyDraft(), pic, 'asal', 'Antar Site').kategori).toBe('Handling Antar Site')
  })
})

describe('records', () => {
  const r = { id: 1, plant: PLANTS[0], item: '=1+1' } as Temuan
  it('alur SPV lalu Admin', () => {
    const a = transition(r, spv, true), b = transition(a, admin, true)
    expect([a.status, b.status, canValidate(admin, r)]).toEqual(['Menunggu Admin', 'Tervalidasi', false])
    expect(transition(r, spv, false, ' ')).toBe(r)
  })
  it('CSV aman dari rumus dan angka id-ID terbaca', () => {
    expect(toCsv([r])).toContain("\"'=1+1\"")
    expect(num('1.000,5')).toBe(1000.5)
  })
})
