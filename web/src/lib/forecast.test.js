import { describe, it, expect } from 'vitest'
import { dailySeries, smooth, forecastProduct, shoppingList, daysLeftLabel } from './forecast.js'

const today = new Date(2026, 11, 19, 12)
const sale = (daysAgo, productId, qty, status = 'lunas') => {
  const d = new Date(today)
  d.setDate(d.getDate() - daysAgo)
  return { createdAt: d.getTime(), status, items: [{ productId, qty }] }
}

describe('ramalan stok', () => {
  it('membuat deret harian dengan nol untuk hari tanpa penjualan', () => {
    const series = dailySeries([sale(0, 1, 2), sale(2, 1, 5), sale(1, 2, 9)], 1, 4, today)
    expect(series).toEqual([0, 5, 0, 2])
  })

  it('mengabaikan transaksi batal', () => {
    expect(dailySeries([sale(0, 1, 4, 'batal')], 1, 2, today)).toEqual([0, 0])
  })

  it('pemulusan mengikuti tren terbaru', () => {
    expect(smooth([10, 10, 10, 10])).toBeCloseTo(10)
    expect(smooth([2, 2, 2, 10, 10, 10])).toBeGreaterThan(5)
  })

  it('menghitung sisa hari dan saran beli', () => {
    const transactions = Array.from({ length: 14 }, (_, i) => sale(i, 1, 4))
    const result = forecastProduct({ id: 1, stock: 8, minStock: 5 }, transactions, today)
    expect(result.perDay).toBeCloseTo(4)
    expect(result.daysLeft).toBeCloseTo(2)
    expect(result.suggestQty).toBe(4 * 7 + 5 - 8)
  })

  it('produk yang belum laku tidak diramal', () => {
    expect(forecastProduct({ id: 9, stock: 3, minStock: 0 }, [], today).daysLeft).toBeNull()
  })

  it('daftar belanja berisi produk yang segera habis, terurut', () => {
    const transactions = [...Array.from({ length: 14 }, (_, i) => sale(i, 1, 4)), ...Array.from({ length: 14 }, (_, i) => sale(i, 2, 1))]
    const list = shoppingList(
      [
        { id: 1, name: 'Es Teh', stock: 4, minStock: 0 },
        { id: 2, name: 'Kopi', stock: 50, minStock: 0 },
        { id: 3, name: 'Kerupuk', stock: 2, minStock: 10 },
      ],
      transactions,
      today,
    )
    expect(list.map((r) => r.product.name)).toEqual(['Kerupuk', 'Es Teh'])
  })

  it('label sisa hari mudah dibaca', () => {
    expect(daysLeftLabel(0.4)).toBe('habis hari ini')
    expect(daysLeftLabel(1.5)).toBe('habis besok')
    expect(daysLeftLabel(5.8)).toBe('habis sekitar 5 hari lagi')
  })
})
