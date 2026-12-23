/**
 * Layanan transaksi penjualan.
 */
import { db } from '../db/database.js'
import { stockDeductions } from '../lib/recipe.js'

/**
 * Menyimpan penjualan dan mengurangi stok dalam SATU transaksi database.
 * Kalau salah satu langkah gagal, semuanya dibatalkan, jadi tidak mungkin
 * ada penjualan tercatat tapi stok tidak berkurang (atau sebaliknya).
 *
 * @param {object} sale
 * @param {{ productId, name, price, cost, qty, unit }[]} sale.items
 * @param {number} sale.paid uang yang diterima (0 untuk utang)
 * @param {'tunai'|'qris'|'utang'} sale.method
 * @param {string} [sale.customer] wajib untuk utang
 * @param {'suara'|'manual'|'campuran'} sale.source asal input, untuk statistik
 * @param {{lat:number,lng:number,accuracy:number}|null} [sale.location] tempat transaksi
 * @returns {Promise<object>} transaksi yang tersimpan
 */
export async function saveSale({ items, paid, method, customer = '', source = 'manual', location = null }) {
  if (!items.length) throw new Error('Struk masih kosong.')
  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0)
  const cost = items.reduce((sum, item) => sum + (item.cost || 0) * item.qty, 0)
  const name = customer.trim()

  if (method === 'utang' && !name) throw new Error('Tulis nama pelanggan yang berutang.')
  if (method === 'tunai' && paid < total) throw new Error('Uang yang dibayar kurang dari total.')

  const now = Date.now()
  const record = {
    createdAt: now,
    items: items.map(({ productId, name, price, cost, qty, unit }) => ({
      productId,
      name,
      price,
      cost: cost || 0,
      qty,
      unit: unit || 'pcs',
    })),
    total,
    cost,
    paid: method === 'tunai' ? paid : method === 'qris' ? total : 0,
    change: method === 'tunai' ? paid - total : 0,
    method,
    customer: name,
    status: method === 'utang' ? 'utang' : 'lunas',
    source,
    // Hanya terisi bila pencatatan lokasi untuk jualan keliling dinyalakan.
    ...(location ? { location } : {}),
  }

  return db.transaction('rw', db.transactions, db.products, db.stockMoves, async () => {
    // Produk beresep mengurangi stok bahannya. Daftar pengurangan disimpan
    // supaya pembatalan mengembalikan persis barang yang sama.
    const products = await db.products.bulkGet(record.items.map((i) => i.productId))
    const byId = new Map(products.filter(Boolean).map((p) => [p.id, p]))
    for (const part of record.items) {
      const product = byId.get(part.productId)
      if (product?.recipe?.length) {
        for (const r of product.recipe) if (!byId.has(r.productId)) byId.set(r.productId, await db.products.get(r.productId))
      }
    }
    record.stockUsed = stockDeductions(record.items, byId)
    const id = await db.transactions.add(record)
    for (const used of record.stockUsed) {
      const product = await db.products.get(used.productId)
      if (!product) continue // produk sudah dihapus, transaksi tetap tersimpan
      await db.products.update(used.productId, { stock: Math.round((product.stock - used.qty) * 1000) / 1000, updatedAt: now })
      await db.stockMoves.add({
        productId: used.productId,
        delta: -used.qty,
        reason: `Terjual, struk #${id}`,
        createdAt: now,
      })
    }
    return { ...record, id }
  })
}

/**
 * Membatalkan transaksi: status menjadi "batal" dan stok dikembalikan.
 * Transaksi tidak dihapus supaya jejaknya tetap ada.
 */
export async function voidTransaction(id) {
  return db.transaction('rw', db.transactions, db.products, db.stockMoves, async () => {
    const trx = await db.transactions.get(id)
    if (!trx || trx.status === 'batal') return
    const now = Date.now()
    await db.transactions.update(id, { status: 'batal', voidedAt: now })
    // Transaksi lama (sebelum ada resep) belum punya stockUsed: kembalikan per barang.
    for (const item of trx.stockUsed ?? trx.items) {
      const product = await db.products.get(item.productId)
      if (!product) continue
      await db.products.update(item.productId, { stock: Math.round((product.stock + item.qty) * 1000) / 1000, updatedAt: now })
      await db.stockMoves.add({
        productId: item.productId,
        delta: item.qty,
        reason: `Struk #${id} dibatalkan`,
        createdAt: now,
      })
    }
  })
}

/** Transaksi dalam rentang waktu [from, to). */
export function transactionsBetween(from, to) {
  return db.transactions.where('createdAt').between(from, to, true, false).toArray()
}
