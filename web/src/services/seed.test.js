import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/database.js'
import { findSampleData, removeSampleData, seedSampleData } from './seed.js'

beforeEach(async () => {
  for (const table of db.tables) await table.clear()
})

describe('data contoh', () => {
  it('hapus data contoh tanpa menyentuh catatan sendiri', async () => {
    await seedSampleData()
    const own = await db.products.add({ name: 'Bakso Urat', price: 15000, cost: 9000, stock: 10, createdAt: Date.now() + 1000 })
    await db.transactions.add({ createdAt: Date.now() + 2000, items: [], total: 15000, status: 'lunas', method: 'tunai' })
    await db.expenses.add({ createdAt: Date.now() + 2000, amount: 5000, category: 'lain', note: 'Plastik' })
    const before = await findSampleData()
    expect(before.any).toBe(true)
    expect(before.products.length).toBe(14)

    const removed = await removeSampleData()
    expect(removed.products).toBe(14)
    expect(removed.transactions).toBeGreaterThan(500)
    expect((await db.products.toArray()).map((p) => p.id)).toEqual([own])
    expect(await db.transactions.count()).toBe(1)
    expect(await db.expenses.count()).toBe(1)
    expect((await db.settings.get('debtContacts')).value).toEqual({})
    expect((await findSampleData()).any).toBe(false)
  })

  it('mengenali data contoh lama yang belum bertanda', async () => {
    await seedSampleData()
    // Tiru data contoh dari versi sebelumnya: tanpa tanda sample dan tanpa catatan waktu.
    await db.products.toCollection().modify((p) => delete p.sample)
    await db.transactions.toCollection().modify((t) => delete t.sample)
    await db.expenses.toCollection().modify((e) => delete e.sample)
    await db.settings.delete('sampleSeededAt')
    await db.transactions.add({ createdAt: Date.now() + 5000, items: [], total: 3000, status: 'lunas', method: 'tunai' })

    await removeSampleData()
    expect(await db.products.count()).toBe(0)
    expect(await db.transactions.count()).toBe(1)
  })

  it('toko tanpa data contoh tidak berubah', async () => {
    await db.products.add({ name: 'Es Teh', price: 3000, createdAt: 1 })
    await db.transactions.add({ createdAt: 2, items: [], total: 3000, status: 'lunas' })
    expect((await findSampleData()).any).toBe(false)
    await removeSampleData()
    expect(await db.products.count()).toBe(1)
    expect(await db.transactions.count()).toBe(1)
  })
})
