import { describe, expect, it } from 'vitest'
import { EMPTY, PHRASES, addItem, applySpeech, totalOf } from './landingDemo.js'

const say = (text, order = EMPTY) => applySpeech(order, [text])

describe('warung contoh di halaman depan', () => {
  it('semua kalimat contoh terbaca tanpa catatan', () => {
    const [indonesia, jawa, sunda, batal] = PHRASES.map((p) => p.text)
    const first = say(indonesia)
    expect(first.note).toBe('')
    expect(totalOf(first.order.lines)).toBe(14000)
    expect(say(jawa)).toEqual({ order: { lines: [{ id: 'esteh', qty: 2 }, { id: 'gorengan', qty: 3 }], paid: 25000 }, note: '' })
    expect(say(sunda)).toEqual({ order: { lines: [{ id: 'kopi', qty: 1 }, { id: 'telur', qty: 2 }], paid: 20000 }, note: '' })
    expect(totalOf(say(batal, first.order).order.lines)).toBe(11000)
  })

  it('barang setelah pembayaran masuk struk pembeli baru', () => {
    const paid = say('kopi satu, bayar lima ribu').order
    expect(paid.paid).toBe(5000)
    expect(addItem(paid, 'air')).toEqual({ lines: [{ id: 'air', qty: 1 }], paid: null })
  })

  it('memberi arahan saat barang asing, uang kurang, atau struk kosong', () => {
    expect(say('sate dua').note).toMatch(/tidak ada/)
    expect(say('kopi dua sama sate').note).toMatch(/"sate"/)
    const short = say('nasi uduk dua, bayar sepuluh ribu')
    expect(short.note).toBe('Uangnya kurang Rp4.000.')
    expect(short.order.paid).toBeNull()
    expect(say('bayar').note).toMatch(/Belum ada barang/)
  })
})
