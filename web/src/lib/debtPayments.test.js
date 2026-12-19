import { describe, expect, it } from 'vitest'
import { allocatePayment, customerLedger, mergePayments, paymentsBetween, paymentsOf, remainingOf, withPayments } from './debtPayments.js'
import { mergeStores } from './syncMerge.js'
import { billSnapshot, quickAmounts } from './billing.js'

const debt = (createdAt, total, extra = {}) => ({ id: createdAt, createdAt, total, method: 'utang', status: 'utang', customer: 'Bu Sri', items: [{ name: 'Beras', qty: 1 }], ...extra })

describe('cicilan utang', () => {
  it('membagi pembayaran ke utang yang paling lama dulu', () => {
    const open = [debt(2000, 30000), debt(1000, 15000)]
    const { updates, applied, leftover } = allocatePayment(open, { id: 'b1', amount: 20000, via: 'tunai', at: 5000 })
    expect(applied).toBe(20000)
    expect(leftover).toBe(0)
    const oldest = updates.find((t) => t.createdAt === 1000)
    const newer = updates.find((t) => t.createdAt === 2000)
    expect(oldest.status).toBe('lunas')
    expect(oldest.settledVia).toBe('tunai')
    expect(remainingOf(newer)).toBe(25000)
    expect(newer.status).toBe('utang')
  })

  it('kelebihan bayar tidak dicatat', () => {
    const { applied, leftover } = allocatePayment([debt(1000, 10000)], { id: 'b1', amount: 15000, via: 'qris' })
    expect(applied).toBe(10000)
    expect(leftover).toBe(5000)
  })

  it('memahami utang lama yang dilunasi sebelum ada cicilan', () => {
    const old = debt(1000, 8000, { status: 'lunas', settledAt: 9000, settledVia: 'qris' })
    expect(paymentsOf(old)).toEqual([{ id: 'lunas-1000', at: 9000, amount: 8000, via: 'qris' }])
    expect(remainingOf(old)).toBe(0)
  })

  it('pembayaran hari ini untuk buku kas', () => {
    const t = withPayments(debt(1000, 30000), [
      { id: 'a', at: 100, amount: 5000, via: 'tunai' },
      { id: 'b', at: 500, amount: 7000, via: 'qris' },
    ])
    expect(paymentsBetween([t], 200, 1000).map((p) => p.id)).toEqual(['b'])
  })

  it('riwayat menggabungkan bagian dari satu pembayaran', () => {
    const { updates } = allocatePayment([debt(1000, 10000), debt(2000, 10000)], { id: 'b1', amount: 15000, via: 'qris', at: 3000 })
    const ledger = customerLedger(updates)
    expect(ledger.filter((e) => e.kind === 'bayar')).toEqual([{ kind: 'bayar', id: 'b1', at: 3000, amount: 15000, via: 'qris' }])
  })

  it('pembayaran yang sama dari dua HP dihitung sekali', () => {
    const merged = mergePayments([{ id: 'a', at: 1, amount: 5 }], [{ id: 'a', at: 1, amount: 5 }, { id: 'b', at: 2, amount: 3 }])
    expect(merged.map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('sinkron menggabungkan cicilan yang dicatat di dua HP', () => {
    const base = debt(1000, 30000)
    const local = { products: [], transactions: [withPayments(base, [{ id: 'hpA', at: 10, amount: 10000, via: 'tunai' }])], stockMoves: [], settings: [], expenses: [], closings: [] }
    const remote = { products: [], transactions: [withPayments(base, [{ id: 'hpB', at: 20, amount: 20000, via: 'qris' }])], stockMoves: [], settings: [], expenses: [], closings: [] }
    const { data, changedLocal, changedRemote } = mergeStores(local, remote)
    const trx = data.transactions[0]
    expect(trx.payments.map((p) => p.id)).toEqual(['hpA', 'hpB'])
    expect(trx.status).toBe('lunas')
    expect(changedLocal).toBe(true)
    expect(changedRemote).toBe(true)
  })
})

describe('tagihan online', () => {
  it('memuat sisa, riwayat, dan tanpa nomor HP', () => {
    const t = withPayments(debt(1000, 30000, { phone: '0812' }), [{ id: 'a', at: 2000, amount: 10000, via: 'qris' }])
    const { data, remaining } = billSnapshot({ storeName: 'Warung Bu Tini', customer: 'Bu Sri', transactions: [t], qris: '' })
    expect(remaining).toBe(20000)
    expect(data.entries.map((e) => e.k)).toEqual(['utang', 'bayar'])
    expect(JSON.stringify(data)).not.toContain('0812')
  })

  it('nominal cepat selalu di bawah sisa', () => {
    expect(quickAmounts(73000)).toEqual([10000, 20000, 50000])
    expect(quickAmounts(8000).every((v) => v < 8000)).toBe(true)
    expect(quickAmounts(0)).toEqual([])
  })
})

describe('cicilan yang melunasi utang lama', () => {
  it('riwayat tagihan tetap utuh dan jumlah cicilan dihitung penuh', async () => {
    const { installmentsPaid } = await import('./debtPayments.js')
    const { updates } = allocatePayment([debt(1000, 16000), debt(2000, 16000)], { id: 'b1', amount: 20000, via: 'tunai', at: 3000 })
    const open = updates.filter((t) => t.status === 'utang')
    expect(installmentsPaid(open)).toBe(20000)
    const { data, remaining } = billSnapshot({ storeName: 'W', customer: 'Bu Sri', transactions: updates })
    expect(remaining).toBe(12000)
    const total = data.entries.reduce((s, e) => s + (e.k === 'bayar' ? -e.amount : e.amount), 0)
    expect(total).toBe(12000)
  })
})
