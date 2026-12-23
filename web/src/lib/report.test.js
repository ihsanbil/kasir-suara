import { describe, it, expect } from 'vitest'
import { summarize, revenueByDay, bestSellers, transactionsByHour, percentChange } from './report.js'

const at = (day, hour) => new Date(2026, 11, day, hour, 0).getTime()
const trx = (overrides) => ({
  createdAt: at(19, 9),
  items: [{ productId: 1, name: 'Es Teh', price: 3000, cost: 1000, qty: 2 }],
  total: 6000,
  cost: 2000,
  status: 'lunas',
  source: 'suara',
  ...overrides,
})

describe('laporan', () => {
  const data = [
    trx({}),
    trx({ createdAt: at(18, 12), status: 'utang', source: 'manual' }),
    trx({ createdAt: at(18, 12), status: 'batal' }),
    trx({
      createdAt: at(17, 18),
      items: [{ productId: 2, name: 'Indomie Goreng', price: 7000, cost: 3500, qty: 3 }],
      total: 21000,
      cost: 10500,
    }),
  ]

  it('meringkas omzet, laba, dan utang tanpa transaksi batal', () => {
    const s = summarize(data)
    expect(s.revenue).toBe(33000)
    expect(s.grossProfit).toBe(33000 - 14500)
    expect(s.count).toBe(3)
    expect(s.unpaid).toBe(6000)
    expect(s.average).toBe(11000)
    expect(s.voiceShare).toBeCloseTo(2 / 3)
  })

  it('mengisi hari tanpa penjualan dengan nol', () => {
    const days = revenueByDay(data, 4, new Date(2026, 11, 19))
    expect(days.map((d) => d.revenue)).toEqual([0, 21000, 6000, 6000])
  })

  it('mengurutkan barang terlaris', () => {
    expect(bestSellers(data).map((b) => [b.name, b.qty])).toEqual([
      ['Es Teh', 4],
      ['Indomie Goreng', 3],
    ])
  })

  it('menghitung jam ramai', () => {
    const hours = transactionsByHour(data)
    expect(hours[12]).toBe(1)
    expect(hours[9]).toBe(1)
  })

  it('menghitung perubahan persen', () => {
    expect(percentChange(150, 100)).toBe(0.5)
    expect(percentChange(10, 0)).toBeNull()
  })
})
