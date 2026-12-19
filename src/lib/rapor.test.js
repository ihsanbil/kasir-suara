import { describe, it, expect } from 'vitest'
import { buildRapor, SCORE_WEIGHTS } from './rapor.js'

const now = new Date(2026, 11, 19, 20, 0)
const DAY = 86_400_000

function sale(daysAgo, total, extra = {}) {
  const t = new Date(now)
  t.setDate(t.getDate() - daysAgo)
  t.setHours(10, 0, 0, 0)
  return { createdAt: t.getTime(), total, cost: total * 0.6, method: 'tunai', status: 'lunas', items: [{ name: 'Es Teh', price: total, qty: 1 }], ...extra }
}

describe('rapor usaha', () => {
  it('mengembalikan null tanpa transaksi', () => {
    expect(buildRapor({ transactions: [], now })).toBeNull()
  })

  it('merangkum omzet, laba, dan hari buka', () => {
    const transactions = [sale(9, 100000), sale(5, 100000), sale(0, 100000), sale(0, 50000, { status: 'batal' })]
    const rapor = buildRapor({ transactions, expenses: [{ createdAt: now.getTime() - DAY, amount: 20000, category: 'energi' }, { createdAt: now.getTime(), amount: 90000, category: 'stok' }], now })
    expect(rapor.revenue).toBe(300000)
    expect(rapor.grossProfit).toBe(120000)
    expect(rapor.operational).toBe(20000)
    expect(rapor.netProfit).toBe(100000)
    expect(rapor.period.recordDays).toBe(10)
    expect(rapor.period.activeDays).toBe(3)
    expect(rapor.monthlyRevenue).toBe(900000)
    expect(rapor.growth).toBeNull()
  })

  it('menghitung pertumbuhan bila catatan cukup panjang', () => {
    const transactions = []
    for (let d = 59; d >= 30; d--) transactions.push(sale(d, 100000))
    for (let d = 29; d >= 0; d--) transactions.push(sale(d, 120000))
    const rapor = buildRapor({ transactions, now })
    expect(rapor.growth).toBeCloseTo(0.2, 5)
    expect(rapor.parts.konsistensi).toBe(100)
    expect(rapor.monthly.length).toBeGreaterThanOrEqual(2)
  })

  it('piutang besar menurunkan skor piutang', () => {
    const base = [sale(3, 100000), sale(2, 100000), sale(1, 100000)]
    const clean = buildRapor({ transactions: base, now })
    const owing = buildRapor({ transactions: [...base, sale(0, 400000, { method: 'utang', status: 'utang' })], now })
    expect(owing.parts.piutang).toBeLessThan(clean.parts.piutang)
    expect(owing.receivable).toBe(400000)
  })

  it('skor berada di 0 sampai 100 dan bobotnya genap 100', () => {
    expect(Object.values(SCORE_WEIGHTS).reduce((s, v) => s + v, 0)).toBe(100)
    const rapor = buildRapor({ transactions: [sale(1, 50000), sale(0, 70000)], now })
    expect(rapor.score).toBeGreaterThanOrEqual(0)
    expect(rapor.score).toBeLessThanOrEqual(100)
    expect(['Kuat', 'Cukup', 'Perlu dibangun']).toContain(rapor.grade)
  })

  it('memberi batas cicilan dari laba bersih', () => {
    const transactions = []
    for (let d = 29; d >= 0; d--) transactions.push(sale(d, 200000))
    const rapor = buildRapor({ transactions, now })
    // laba kotor 80 ribu sehari, 2,4 juta sebulan, 30% = 720 ribu
    expect(rapor.installmentCap).toBe(720000)
  })
})
