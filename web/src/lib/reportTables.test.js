import { describe, expect, it } from 'vitest'
import { buildReport, periodRange } from './reportTables.js'

const day = (d, h = 10) => new Date(2026, 11, d, h).getTime()
const trx = (d, total, cost, items, extra = {}) => ({ id: d * 10, createdAt: day(d), total, cost, method: 'tunai', status: 'lunas', items, ...extra })
const kopi = (qty) => ({ productId: 1, name: 'Kopi', qty, price: 4000, cost: 2000, unit: 'gelas' })
const range = { from: day(1, 0), to: day(31, 23) }

describe('laporan tabel', () => {
  const transactions = [
    trx(18, 8000, 4000, [kopi(2)]),
    trx(19, 12000, 6000, [kopi(3)], { method: 'utang', status: 'utang', customer: 'Bu Sri' }),
    trx(19, 4000, 2000, [kopi(1)], { status: 'batal' }),
  ]

  it('penjualan: satu baris per struk, struk batal tidak dijumlah', () => {
    const r = buildReport('penjualan', { transactions, range })
    expect(r.rows).toHaveLength(3)
    expect(r.total.at(-1)).toBe(20000)
  })

  it('barang: omzet, modal, dan laba per barang', () => {
    const r = buildReport('barang', { transactions, range })
    expect(r.rows).toEqual([['Kopi', '5 gelas', 20000, 10000, 10000]])
  })

  it('laba: belanja stok tidak mengurangi laba bersih', () => {
    const expenses = [
      { createdAt: day(19), amount: 3000, category: 'energi', note: 'Gas' },
      { createdAt: day(19), amount: 50000, category: 'stok', note: 'Kulakan' },
    ]
    const r = buildReport('laba', { transactions, expenses, range })
    expect(r.total).toEqual(['Total', 20000, 10000, 10000, 3000, 7000])
  })

  it('utang: dijumlah per pelanggan', () => {
    const r = buildReport('utang', { openDebts: transactions, range })
    expect(r.rows[0][0]).toBe('Bu Sri')
    expect(r.total.at(-1)).toBe(12000)
  })

  it('periode minggu dimulai Senin', () => {
    const { from } = periodRange('minggu', {}, new Date(2026, 11, 19, 15))
    expect(new Date(from).getDay()).toBe(1)
    expect(new Date(from).getDate()).toBe(14)
  })

  it('rentang pilihan yang terbalik tetap benar', () => {
    const r = periodRange('pilih', { from: '2026-12-10', to: '2026-12-05' })
    expect(r.from).toBeLessThan(r.to)
  })
})
