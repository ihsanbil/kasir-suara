// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const remote = vi.hoisted(() => ({ row: null, uploads: [] }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: {} }), onAuthStateChange: () => {}, signOut: async () => {} },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: remote.row, error: null }) }) }),
      upsert: async (row) => {
        remote.uploads.push(row)
        remote.row = { data: row.data, updated_at: row.updated_at, device: row.device }
        return { error: null }
      },
    }),
  }),
}))

const { db } = await import('../db/database.js')
const cloud = await import('./cloud.js')

beforeEach(async () => {
  remote.row = null
  remote.uploads = []
  localStorage.clear()
  await cloud.wipeLocalData()
})

describe('sinkron akun', () => {
  it('data milik akun lain di HP ini tidak diunggah ke akun baru', async () => {
    await db.products.add({ name: 'Kopi', price: 4000, stock: 10, createdAt: 1 })
    localStorage.setItem('wara:cloud-sync', JSON.stringify({ userId: 'akun-a' }))
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    await cloud.reconcile({ id: 'akun-b', email: 'b@contoh.id' })
    expect(await db.products.count()).toBe(0)
    const uploaded = remote.uploads.at(-1)?.data?.data?.products ?? []
    expect(uploaded).toHaveLength(0)
  })

  it('data akun sendiri digabung dengan salinan di akun, bukan ditimpa', async () => {
    remote.row = {
      updated_at: new Date().toISOString(),
      data: { app: 'kasir-suara', version: 2, data: { products: [], transactions: [{ id: 1, createdAt: 500, total: 4000, method: 'tunai', status: 'lunas', items: [] }], stockMoves: [], settings: [], expenses: [], closings: [] } },
    }
    await db.transactions.add({ createdAt: 900, total: 6000, method: 'tunai', status: 'lunas', items: [] })
    localStorage.setItem('wara:cloud-sync', JSON.stringify({ userId: 'akun-a' }))
    await cloud.reconcile({ id: 'akun-a', email: 'a@contoh.id' })
    expect(await db.transactions.count()).toBe(2)
    expect(remote.uploads.at(-1).data.data.transactions).toHaveLength(2)
  })
})
