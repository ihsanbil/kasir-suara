import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/database.js'
import { applyPurchase, createProduct, updateProduct } from './products.js'

beforeEach(async () => {
  for (const table of db.tables) await table.clear()
})

async function setup() {
  const telur = await createProduct({ name: 'Telur', isIngredient: true, cost: 2000, stock: 30, unit: 'butir' })
  const mi = await createProduct({ name: 'Mi instan', isIngredient: true, cost: 3000, stock: 20 })
  const porsi = await createProduct({
    name: 'Indomie telur',
    price: 12000,
    cost: 5000,
    recipe: [
      { productId: telur, qty: 1 },
      { productId: mi, qty: 1 },
    ],
  })
  return { telur, mi, porsi }
}

describe('modal produk beresep', () => {
  it('ikut berubah saat harga bahan diubah lewat formulir', async () => {
    const { telur, porsi } = await setup()
    const egg = await db.products.get(telur)
    await updateProduct(telur, { ...egg, cost: 2500 })
    expect((await db.products.get(porsi)).cost).toBe(5500)
  })

  it('ikut berubah saat harga bahan berubah dari nota belanja', async () => {
    const { mi, porsi } = await setup()
    await applyPurchase([{ productId: mi, qty: 10, unitCost: 3500 }])
    expect((await db.products.get(porsi)).cost).toBe(5500)
    expect((await db.products.get(mi)).stock).toBe(30)
  })
})
