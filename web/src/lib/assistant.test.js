import { describe, it, expect } from 'vitest'
import { answerQuestion, routeQuestion } from './assistant.js'

const now = Date.now()
const products = [
  { id: 1, name: 'Es Teh', aliases: ['teh es'], stock: 40, minStock: 10, unit: 'gelas', price: 3000, cost: 1000 },
  { id: 2, name: 'Kerupuk', aliases: [], stock: 3, minStock: 10, unit: 'pcs', price: 1000, cost: 500 },
]
const transactions = [
  { createdAt: now - 60_000, status: 'lunas', total: 6000, cost: 2000, items: [{ productId: 1, name: 'Es Teh', qty: 2, price: 3000, unit: 'gelas' }] },
  { createdAt: now - 120_000, status: 'utang', customer: 'Pak Darto', total: 3000, cost: 1000, items: [{ productId: 1, name: 'Es Teh', qty: 1, price: 3000, unit: 'gelas' }] },
]
const data = { products, transactions }

describe('asisten toko', () => {
  it('menjawab omzet hari ini', () => {
    const a = answerQuestion('omzet hari ini berapa', data)
    expect(a.tool).toBe('omzet')
    expect(a.text).toContain('Rp9.000')
    expect(a.speech).toContain('sembilan ribu rupiah')
  })

  it('menjawab stok produk tertentu meski ejaannya meleset', () => {
    const a = answerQuestion('stok krupuk tinggal berapa', data)
    expect(a.tool).toBe('stok')
    expect(a.text).toContain('Kerupuk tinggal 3 pcs')
  })

  it('menjawab utang pelanggan tertentu', () => {
    const a = answerQuestion('utang pak darto berapa', data)
    expect(a.text).toContain('Pak Darto Rp3.000')
  })

  it('menjawab daftar belanja', () => {
    expect(answerQuestion('besok belanja apa saja?', data).tool).toBe('belanja')
  })

  it('tidak menganggap pesanan sebagai pertanyaan', () => {
    expect(routeQuestion('dua es teh sama satu kerupuk', products)).toBeNull()
    expect(routeQuestion('mau beli es teh', products)).toBeNull()
    expect(routeQuestion('stok masuk kerupuk dua puluh', products)).toBeNull()
  })
})
