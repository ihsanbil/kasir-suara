/**
 * Resep dan bahan baku.
 *
 * Warung makan tidak menjual "telur" dan "mi" satu per satu, tetapi seporsi
 * Indomie telur. Produk jual boleh punya resep: daftar bahan baku dan takarannya
 * per porsi. Saat produk itu terjual, yang berkurang adalah stok bahannya.
 * Stok produk jual lalu dihitung dari bahan: "bisa dibuat 12 porsi lagi".
 */

const hasRecipe = (product) => Array.isArray(product?.recipe) && product.recipe.length > 0
export { hasRecipe }

/**
 * Berapa banyak tiap barang di gudang yang berkurang bila `items` terjual.
 * @param {{productId:number, qty:number}[]} items
 * @param {Map<number, object>} productsById
 * @returns {{productId:number, qty:number}[]}
 */
export function stockDeductions(items, productsById) {
  const totals = new Map()
  const add = (id, qty) => totals.set(id, Math.round(((totals.get(id) ?? 0) + qty) * 1000) / 1000)
  for (const item of items) {
    const product = productsById.get(item.productId)
    if (hasRecipe(product)) {
      for (const part of product.recipe) add(part.productId, part.qty * item.qty)
    } else {
      add(item.productId, item.qty)
    }
  }
  return [...totals].map(([productId, qty]) => ({ productId, qty }))
}

/** Berapa porsi yang masih bisa dibuat dari stok bahan. */
export function makeableCount(product, productsById) {
  if (!hasRecipe(product)) return product.stock
  let count = Infinity
  for (const part of product.recipe) {
    const ingredient = productsById.get(part.productId)
    if (!ingredient || part.qty <= 0) return 0
    count = Math.min(count, Math.floor(Math.max(0, ingredient.stock) / part.qty))
  }
  return Number.isFinite(count) ? count : 0
}

/** Modal per porsi dari harga bahan. */
export function recipeCost(recipe, productsById) {
  return Math.round(recipe.reduce((sum, part) => sum + (productsById.get(part.productId)?.cost || 0) * part.qty, 0))
}

/**
 * Mengubah penjualan produk beresep menjadi pemakaian bahan, supaya prakiraan
 * stok dan daftar belanja bekerja pada bahan baku yang memang dibeli.
 */
export function expandToStock(transactions, productsById) {
  return transactions.map((trx) => ({ ...trx, items: stockDeductions(trx.items, productsById) }))
}

/** Produk dengan stok terhitung: produk beresep memakai jumlah porsi yang bisa dibuat. */
export function withComputedStock(products) {
  const byId = new Map(products.map((p) => [p.id, p]))
  return products.map((p) => (hasRecipe(p) ? { ...p, stock: makeableCount(p, byId) } : p))
}
