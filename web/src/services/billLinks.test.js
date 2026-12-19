// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const server = vi.hoisted(() => ({ links: new Map(), claimUpdates: [] }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: {} }), onAuthStateChange: () => {}, signOut: async () => {} },
    from: (table) => ({
      select: () => ({
        eq: (_col, key) => ({
          maybeSingle: async () => {
            const row = [...server.links.values()].find((l) => l.customer_key === key)
            return { data: row ? { token: row.token } : null, error: null }
          },
        }),
      }),
      upsert: async (row) => {
        server.links.set(row.token, row)
        return { error: null }
      },
      update: (changes) => ({
        eq: async (_col, id) => {
          server.claimUpdates.push({ table, id, ...changes })
          return { error: null }
        },
      }),
    }),
  }),
}))

const { db } = await import('../db/database.js')
const cloud = await import('./cloud.js')
const { publishBill, acceptClaim } = await import('./billLinks.js')

beforeEach(async () => {
  server.links.clear()
  server.claimUpdates = []
  await cloud.wipeLocalData()
  cloud.markAuthReadyForTests({ user: { id: 'pemilik', email: 'p@contoh.id' } })
  await db.settings.put({ key: 'storeName', value: 'Warung Bu Tini' })
  await db.transactions.add({ createdAt: 1000, total: 40000, method: 'utang', status: 'utang', customer: 'Bu Sri', items: [{ name: 'Beras', qty: 2 }] })
})

describe('tagihan online', () => {
  it('memakai token yang sama untuk pelanggan yang sama', async () => {
    const first = await publishBill('bu sri')
    const again = await publishBill('bu sri')
    expect(first).toBe(again)
    expect(first.length).toBeGreaterThanOrEqual(20)
    expect(server.links.get(first).remaining).toBe(40000)
  })

  it('menerima bayaran QRIS: sisa berkurang, laporan ditandai, tagihan diperbarui', async () => {
    const token = await publishBill('bu sri')
    const claim = { id: 'k1', customer_key: 'bu sri', amount: 15000, created_at: new Date().toISOString() }
    const result = await acceptClaim(claim)
    expect(result.remaining).toBe(25000)
    expect(server.claimUpdates.at(-1)).toMatchObject({ table: 'bill_claims', id: 'k1', status: 'diterima' })
    expect(server.links.get(token).remaining).toBe(25000)
    const [trx] = await db.transactions.toArray()
    expect(trx.payments[0]).toMatchObject({ id: 'klaim-k1', amount: 15000, via: 'qris' })
    // Ditekan dua kali: tidak tercatat ulang.
    const twice = await acceptClaim(claim)
    expect(twice.duplicate).toBe(true)
  })
})
