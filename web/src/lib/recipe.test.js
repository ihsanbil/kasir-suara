import { describe, it, expect } from 'vitest'
import { stockDeductions, makeableCount, recipeCost, expandToStock, withComputedStock } from './recipe.js'

const products = [
  { id: 1, name: 'Mi instan', stock: 40, cost: 3000, isIngredient: true },
  { id: 2, name: 'Telur', stock: 9, cost: 2000, isIngredient: true },
  { id: 3, name: 'Indomie Telur', stock: 0, cost: 0, recipe: [{ productId: 1, qty: 1 }, { productId: 2, qty: 1 }] },
  { id: 4, name: 'Es Teh', stock: 50, cost: 1000 },
  { id: 5, name: 'Mi Dobel', stock: 0, recipe: [{ productId: 1, qty: 2 }] },
]
const byId = new Map(products.map((p) => [p.id, p]))

describe('resep dan bahan baku', () => {
  it('mengurangi bahan, bukan produk beresep', () => {
    const result = stockDeductions([{ productId: 3, qty: 2 }, { productId: 4, qty: 1 }, { productId: 5, qty: 1 }], byId)
    expect(result).toEqual([
      { productId: 1, qty: 4 },
      { productId: 2, qty: 2 },
      { productId: 4, qty: 1 },
    ])
  })

  it('menghitung porsi yang bisa dibuat dari bahan paling sedikit', () => {
    expect(makeableCount(products[2], byId)).toBe(9)
    expect(makeableCount(products[4], byId)).toBe(20)
    expect(makeableCount(products[3], byId)).toBe(50)
  })

  it('menghitung modal per porsi dari harga bahan', () => {
    expect(recipeCost(products[2].recipe, byId)).toBe(5000)
  })

  it('mengubah penjualan menjadi pemakaian bahan untuk prakiraan', () => {
    const [trx] = expandToStock([{ status: 'lunas', items: [{ productId: 3, qty: 1 }] }], byId)
    expect(trx.items).toEqual([{ productId: 1, qty: 1 }, { productId: 2, qty: 1 }])
  })

  it('stok produk beresep mengikuti bahan', () => {
    expect(withComputedStock(products).find((p) => p.id === 3).stock).toBe(9)
  })

  it('bahan yang hilang membuat porsi nol', () => {
    expect(makeableCount({ recipe: [{ productId: 99, qty: 1 }] }, byId)).toBe(0)
  })
})
