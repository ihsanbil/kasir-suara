import { describe, it, expect } from 'vitest'
import { buildNotifications, unseenCount } from './notifications.js'

const now = new Date(2026, 11, 19, 21, 0)
const DAY = 86_400_000
const base = { products: [], recentSales: [], debts: [], revenueToday: 0, salesToday: 0, target: 0, closedToday: false, lastBackupAt: null, totalSales: 0, now }

describe('pengingat toko', () => {
  it('kosong bila semua aman', () => {
    expect(buildNotifications(base)).toEqual([])
  })

  it('memberi tahu stok habis dan menipis', () => {
    const items = buildNotifications({
      ...base,
      products: [
        { id: 1, name: 'Kerupuk', stock: 0, minStock: 10 },
        { id: 2, name: 'Teh Botol', stock: 3, minStock: 8 },
        { id: 3, name: 'Es Teh', stock: 80, minStock: 10 },
        { id: 4, name: 'Indomie Telur', stock: 0, recipe: [{ productId: 2, qty: 1 }] },
      ],
    })
    expect(items.map((n) => n.title)).toEqual(['Stok Kerupuk habis', 'Teh Botol hampir habis'])
  })

  it('memberi tahu utang lebih dari seminggu', () => {
    const items = buildNotifications({ ...base, debts: [{ name: 'Pak Darto', total: 25000, oldest: now.getTime() - 9 * DAY }, { name: 'Bu Sri', total: 5000, oldest: now.getTime() - DAY }] })
    expect(items[0].title).toBe('Utang Pak Darto sudah lebih dari seminggu')
    expect(items[0].body).toBe('Totalnya Rp25.000.')
  })

  it('memberi tahu target tercapai dan belum tutup kasir', () => {
    const items = buildNotifications({ ...base, target: 300000, revenueToday: 320000, salesToday: 25 })
    expect(items.map((n) => n.kind)).toEqual(['target', 'kas'])
  })

  it('tidak mengingatkan tutup kasir sebelum jam delapan malam', () => {
    const items = buildNotifications({ ...base, salesToday: 5, now: new Date(2026, 11, 19, 15, 0) })
    expect(items).toEqual([])
  })

  it('mengingatkan cadangan bila sudah banyak transaksi', () => {
    expect(buildNotifications({ ...base, totalSales: 30 })[0].kind).toBe('cadangan')
    expect(buildNotifications({ ...base, totalSales: 30, lastBackupAt: now.getTime() - DAY })).toEqual([])
  })

  it('menghitung yang belum dilihat', () => {
    expect(unseenCount([{ id: 'a' }, { id: 'b' }], ['a'])).toBe(1)
  })
})
