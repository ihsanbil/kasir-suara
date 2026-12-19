import { describe, it, expect } from 'vitest'
import { countDenominations, expectedCash, closingVerdict, targetProgress, suggestTarget } from './cashbook.js'

describe('buku kas', () => {
  it('menghitung uang per pecahan', () => {
    expect(countDenominations({ 50000: 3, 2000: 4, 500: 1 })).toBe(158500)
    expect(countDenominations({})).toBe(0)
  })

  it('menghitung uang yang seharusnya ada di laci', () => {
    const result = expectedCash({
      opening: 100000,
      sales: [
        { method: 'tunai', status: 'lunas', total: 20000 },
        { method: 'tunai', status: 'batal', total: 9000 },
        { method: 'qris', status: 'lunas', total: 15000 },
        { method: 'utang', status: 'utang', total: 7000 },
      ],
      settled: [{ method: 'utang', status: 'lunas', total: 12000 }],
      expenses: [{ amount: 22000 }, { amount: 50000, fromDrawer: false }],
    })
    expect(result).toEqual({ opening: 100000, cashSales: 20000, qrisSales: 15000, debtPaid: 12000, expensesOut: 22000, expected: 110000 })
  })

  it('tidak menghitung pelunasan utang lewat QRIS sebagai uang laci', () => {
    const result = expectedCash({
      opening: 0,
      settled: [
        { method: 'utang', status: 'lunas', total: 12000, settledVia: 'tunai' },
        { method: 'utang', status: 'lunas', total: 30000, settledVia: 'qris' },
        { method: 'utang', status: 'lunas', total: 5000 },
      ],
    })
    expect(result.debtPaid).toBe(17000)
    expect(result.expected).toBe(17000)
  })

  it('menilai selisih', () => {
    expect(closingVerdict(0).label).toBe('Pas')
    expect(closingVerdict(-300).tone).toBe('pas')
    expect(closingVerdict(-5000).tone).toBe('kurang')
    expect(closingVerdict(2000).tone).toBe('lebih')
  })

  it('menghitung kemajuan target', () => {
    expect(targetProgress(300000, 500000, 20000)).toEqual({ ratio: 0.6, remaining: 200000, reached: false, salesNeeded: 10 })
    expect(targetProgress(600000, 500000).reached).toBe(true)
    expect(targetProgress(100, 0)).toBeNull()
  })

  it('menyarankan target dari rata-rata', () => {
    expect(suggestTarget([200000, 0, 300000])).toBe(280000)
    expect(suggestTarget([])).toBe(0)
  })
})

import { dailyRecap } from './cashbook.js'
describe('rekap harian', () => {
  it('menyusun teks rekap', () => {
    const text = dailyRecap({
      storeName: 'Warung Bu Sri',
      date: new Date(2026, 11, 19),
      revenue: 450000,
      count: 31,
      grossProfit: 180000,
      operational: 22000,
      netProfit: 158000,
      cash: { cashSales: 300000, qrisSales: 150000, debtPaid: 0 },
      best: [{ name: 'Es Teh', qty: 20 }],
      target: 500000,
      closing: { counted: 398000, expected: 400000 },
    })
    expect(text).toContain('*Rekap Warung Bu Sri*')
    expect(text).toContain('90% tercapai')
    expect(text).toContain('*Laba bersih: Rp158.000*')
    expect(text).toContain('kurang Rp2.000')
    expect(text).toContain('Terlaris: Es Teh 20')
  })
})
