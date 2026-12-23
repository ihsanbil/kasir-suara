/**
 * Layanan produk: tambah, ubah, hapus, dan mutasi stok.
 * Setiap perubahan stok selalu dicatat di tabel stockMoves supaya bisa dilacak.
 */
import { db } from '../db/database.js'
import { recipeCost } from '../lib/recipe.js'

/** Membersihkan dan memvalidasi isian formulir produk. Melempar Error berisi pesan untuk pengguna. */
export function sanitizeProduct(input) {
  const name = String(input.name ?? '').trim()
  if (!name) throw new Error('Nama produk wajib diisi.')
  const isIngredient = Boolean(input.isIngredient)
  const price = Math.round(Number(input.price) || 0)
  // Bahan baku tidak dijual, jadi boleh tanpa harga jual.
  if (!isIngredient && (!Number.isFinite(price) || price <= 0)) throw new Error('Harga jual harus lebih dari nol.')
  const cost = Math.round(Number(input.cost) || 0)
  if (cost < 0) throw new Error('Harga modal tidak boleh negatif.')
  const stock = Number(input.stock) || 0
  const minStock = Math.max(0, Number(input.minStock) || 0)

  // Alias ditulis dipisah koma. Duplikat dan alias yang sama dengan nama dibuang.
  const aliasSource = Array.isArray(input.aliases) ? input.aliases : String(input.aliases ?? '').split(',')
  const aliases = [...new Set(aliasSource.map((a) => a.trim().toLowerCase()).filter(Boolean))].filter(
    (a) => a !== name.toLowerCase(),
  )

  // Resep: hanya untuk produk jual, takaran harus lebih dari nol, satu bahan sekali saja.
  const seen = new Set()
  const recipe = isIngredient
    ? []
    : (Array.isArray(input.recipe) ? input.recipe : [])
        .map((part) => ({ productId: Number(part.productId), qty: Number(part.qty) }))
        .filter((part) => part.productId && part.qty > 0 && !seen.has(part.productId) && seen.add(part.productId))

  return {
    name,
    price,
    isIngredient,
    recipe,
    cost,
    stock,
    minStock,
    unit: input.unit || 'pcs',
    category: String(input.category ?? '').trim() || 'Lainnya',
    aliases,
  }
}

export async function createProduct(input) {
  const data = sanitizeProduct(input)
  const now = Date.now()
  return db.transaction('rw', db.products, db.stockMoves, async () => {
    const id = await db.products.add({ ...data, createdAt: now, updatedAt: now, editedAt: now })
    if (data.stock) {
      await db.stockMoves.add({ productId: id, delta: data.stock, reason: 'Stok awal', createdAt: now })
    }
    return id
  })
}

/**
 * Mengubah produk. Kalau stok ikut diubah lewat formulir, selisihnya dicatat
 * sebagai koreksi supaya riwayat stok tetap utuh.
 */
export async function updateProduct(id, input) {
  const data = sanitizeProduct(input)
  return db.transaction('rw', db.products, db.stockMoves, async () => {
    const previous = await db.products.get(id)
    if (!previous) throw new Error('Produk tidak ditemukan.')
    const now = Date.now()
    const delta = data.stock - previous.stock
    // editedAt menandai suntingan pemilik (nama, harga), beda dengan stok yang berubah karena jualan.
    await db.products.update(id, { ...data, updatedAt: now, editedAt: now })
    if (delta !== 0) {
      await db.stockMoves.add({ productId: id, delta, reason: 'Koreksi stok', createdAt: now })
    }
    if (data.cost !== previous.cost) await refreshRecipeCosts([id])
  })
}

/**
 * Modal produk beresep dihitung dari harga bahan. Kalau harga bahan berubah,
 * modal setiap produk yang memakainya ikut dihitung ulang supaya laba tetap benar.
 * Dipanggil di dalam transaksi yang sudah memegang tabel products.
 */
export async function refreshRecipeCosts(changedIds) {
  const changed = new Set(changedIds)
  if (!changed.size) return 0
  const products = await db.products.toArray()
  const byId = new Map(products.map((p) => [p.id, p]))
  let updated = 0
  for (const product of products) {
    if (!product.recipe?.some((part) => changed.has(part.productId))) continue
    const cost = recipeCost(product.recipe, byId)
    if (cost === product.cost) continue
    await db.products.update(product.id, { cost, updatedAt: Date.now(), editedAt: Date.now() })
    updated += 1
  }
  return updated
}

export async function deleteProduct(id) {
  // Transaksi lama menyimpan salinan nama dan harga, jadi produk aman dihapus.
  return db.transaction('rw', db.products, db.stockMoves, async () => {
    await db.products.delete(id)
    await db.stockMoves.where('productId').equals(id).delete()
  })
}

/** Menambah atau mengurangi stok beserta alasannya. */
export async function adjustStock(productId, delta, reason = 'Stok masuk') {
  if (!delta) return
  return db.transaction('rw', db.products, db.stockMoves, async () => {
    const product = await db.products.get(productId)
    if (!product) throw new Error('Produk tidak ditemukan.')
    const now = Date.now()
    await db.products.update(productId, { stock: product.stock + delta, updatedAt: now })
    await db.stockMoves.add({ productId, delta, reason, createdAt: now })
  })
}

/** Stok masuk untuk beberapa produk sekaligus (dari perintah suara). */
export async function restockMany(rows, reason = 'Stok masuk') {
  return db.transaction('rw', db.products, db.stockMoves, async () => {
    for (const { productId, qty } of rows) await adjustStock(productId, qty, reason)
  })
}

export function stockHistory(productId, limit = 20) {
  return db.stockMoves.where('productId').equals(productId).reverse().limit(limit).toArray()
}

/** Produk dengan stok di bawah atau sama dengan batas minimum. Produk beresep mengikuti bahannya. */
export function isLowStock(product) {
  if (product.recipe?.length) return false
  return product.minStock > 0 && product.stock <= product.minStock
}

/**
 * Stok masuk dari nota belanja: menambah stok dan memperbarui harga modal
 * setiap barang dalam satu transaksi database.
 * @param {{ productId: number, qty: number, unitCost: number|null }[]} rows
 */
export async function applyPurchase(rows) {
  return db.transaction('rw', db.products, db.stockMoves, async () => {
    const now = Date.now()
    const costChanged = []
    for (const { productId, qty, unitCost, newProduct } of rows) {
      if (newProduct) {
        // Barang yang belum ada di toko langsung dibuat dari baris nota.
        const data = sanitizeProduct(newProduct)
        const id = await db.products.add({ ...data, createdAt: now, updatedAt: now, editedAt: now })
        if (data.stock) await db.stockMoves.add({ productId: id, delta: data.stock, reason: 'Nota belanja', createdAt: now })
        continue
      }
      const product = await db.products.get(productId)
      if (!product || !(qty > 0)) continue
      const changes = { stock: product.stock + qty, updatedAt: now }
      if (unitCost > 0 && Math.round(unitCost) !== product.cost) {
        Object.assign(changes, { cost: Math.round(unitCost), editedAt: now })
        costChanged.push(productId)
      }
      await db.products.update(productId, changes)
      await db.stockMoves.add({ productId, delta: qty, reason: 'Nota belanja', createdAt: now })
    }
    await refreshRecipeCosts(costChanged)
  })
}
