import { describe, expect, it } from 'vitest'
import { decodeMenu, decodeOrder, encodeMenu, encodeOrder, matchOrder } from './selfOrder.js'

const products = [
  { id: 1, name: 'Es Teh', price: 3000, category: 'Minuman' },
  { id: 2, name: 'Indomie Goreng', price: 7000, category: 'Makanan' },
  { id: 3, name: 'Telur', price: 0, isIngredient: true, category: 'Bahan' },
]

describe('pesan sendiri lewat QR', () => {
  it('menu dikodekan tanpa bahan baku dan bisa dibaca utuh', () => {
    const menu = decodeMenu(encodeMenu(products, 'Warung Bu Sri'))
    expect(menu.storeName).toBe('Warung Bu Sri')
    expect(menu.intact).toBe(true)
    expect(menu.items.map((i) => i.name)).toEqual(['Indomie Goreng', 'Es Teh'])
    expect(menu.items.find((i) => i.id === 1)).toMatchObject({ price: 3000, category: 'Minuman' })
  })

  it('tautan menu yang diubah ketahuan', () => {
    const code = encodeMenu(products, 'Warung')
    const [body] = code.split('.')
    expect(decodeMenu(`${body}.zzzz`).intact).toBe(false)
    expect(decodeMenu('bukan-kode')).toBeNull()
  })

  it('pesanan pembeli dibaca kasir dengan harga kasir, bukan harga dari HP pembeli', () => {
    const text = encodeOrder([{ id: 1, qty: 2, price: 1 }, { id: 2, qty: 1, price: 1 }, { id: 9, qty: 1, price: 1 }], 'Budi')
    const order = decodeOrder(text)
    expect(order).toMatchObject({ customer: 'Budi', intact: true })
    const { matched, missing } = matchOrder(order, products)
    expect(matched.map((m) => [m.product.price, m.qty])).toEqual([[3000, 2], [7000, 1]])
    expect(missing).toBe(1)
  })

  it('kode QR lain (misalnya QRIS) tidak dianggap pesanan', () => {
    expect(decodeOrder('00020101021126...')).toBeNull()
    expect(decodeOrder('https://contoh.id')).toBeNull()
  })
})
