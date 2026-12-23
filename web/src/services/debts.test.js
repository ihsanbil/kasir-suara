import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/database.js'
import { groupDebts, recordPayment, settleCustomer } from './debts.js'
import { expectedCash } from '../lib/cashbook.js'
import { paymentsBetween } from '../lib/debtPayments.js'

beforeEach(async () => {
  for (const table of db.tables) await table.clear()
})

const addDebt = (createdAt, total) =>
  db.transactions.add({ createdAt, total, method: 'utang', status: 'utang', customer: 'Pak Darto', items: [{ name: 'Rokok', qty: 1 }] })

describe('buku utang dengan cicilan', () => {
  it('cicilan mengurangi sisa dan laci hanya menghitung yang tunai', async () => {
    await addDebt(1000, 50000)
    await addDebt(2000, 20000)
    await recordPayment('pak darto', 30000, 'tunai')
    await recordPayment('pak darto', 15000, 'qris')
    const groups = groupDebts(await db.transactions.where('status').equals('utang').toArray())
    expect(groups[0].total).toBe(25000)
    expect(groups[0].paid).toBe(45000)
    const all = await db.transactions.toArray()
    const cash = expectedCash({ debtPayments: paymentsBetween(all, 0, Date.now() + 1000) })
    expect(cash.debtPaid).toBe(30000)
  })

  it('laporan bayar yang sama tidak dicatat dua kali', async () => {
    await addDebt(1000, 50000)
    await recordPayment('pak darto', 20000, 'qris', { id: 'klaim-1' })
    const again = await recordPayment('pak darto', 20000, 'qris', { id: 'klaim-1' })
    expect(again.duplicate).toBe(true)
    expect(again.remaining).toBe(30000)
  })

  it('lunasi semua memakai sisa setelah cicilan', async () => {
    await addDebt(1000, 50000)
    await recordPayment('pak darto', 20000, 'tunai')
    await settleCustomer('pak darto', 'qris')
    const [trx] = await db.transactions.toArray()
    expect(trx.status).toBe('lunas')
    expect(trx.payments.map((p) => p.amount)).toEqual([20000, 30000])
  })
})
