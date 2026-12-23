/**
 * Prediksi stok habis dan rekomendasi belanja.
 *
 * Penjualan harian setiap produk dihaluskan dengan exponential smoothing
 * (pemulusan eksponensial): hari terbaru diberi bobot lebih besar, tapi hari
 * lama tetap ikut dihitung. Rumusnya:
 *
 *     ramalan_baru = ALPHA x penjualan_hari_ini + (1 - ALPHA) x ramalan_lama
 *
 * Dari ramalan penjualan per hari itu, aplikasi menghitung:
 * - berapa hari lagi stok habis = stok / ramalan per hari
 * - berapa yang perlu dibeli supaya cukup untuk COVER_DAYS hari ke depan
 */
import { dayKey, startOfDay } from './format.js'
import { expandToStock, hasRecipe } from './recipe.js'

/** Bobot hari terbaru. 0,3 cukup responsif tanpa terlalu terpengaruh satu hari ramai. */
export const ALPHA = 0.3
/** Jumlah hari penjualan yang dipakai sebagai dasar ramalan. */
export const HISTORY_DAYS = 14
/** Stok yang direkomendasikan cukup untuk berapa hari. */
export const COVER_DAYS = 7
/** Batas "segera habis" untuk masuk daftar belanja. */
export const SOON_DAYS = 3

/**
 * Deret penjualan harian sebuah produk, dari yang terlama ke terbaru.
 * Hari tanpa penjualan bernilai 0, supaya produk yang jarang laku tidak
 * terlihat laris.
 */
export function dailySeries(transactions, productId, days = HISTORY_DAYS, today = new Date()) {
  const series = new Map()
  const start = startOfDay(today)
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(start)
    d.setDate(d.getDate() - i)
    series.set(dayKey(d), 0)
  }
  for (const trx of transactions) {
    if (trx.status === 'batal') continue
    const key = dayKey(trx.createdAt)
    if (!series.has(key)) continue
    for (const item of trx.items) {
      if (item.productId === productId) series.set(key, series.get(key) + item.qty)
    }
  }
  return [...series.values()]
}

/** Exponential smoothing. Nilai awal memakai rata-rata 3 hari pertama supaya tidak bias ke nol. */
export function smooth(series, alpha = ALPHA) {
  if (!series.length) return 0
  const seedLength = Math.min(3, series.length)
  let level = series.slice(0, seedLength).reduce((a, b) => a + b, 0) / seedLength
  for (let i = seedLength; i < series.length; i++) level = alpha * series[i] + (1 - alpha) * level
  return level
}

/**
 * Ramalan untuk satu produk.
 * @returns {{ perDay: number, daysLeft: number | null, suggestQty: number }}
 *   daysLeft null berarti produk belum pernah terjual, jadi belum bisa diramal.
 */
export function forecastProduct(product, transactions, today = new Date()) {
  const perDay = smooth(dailySeries(transactions, product.id, HISTORY_DAYS, today))
  if (perDay < 0.05) {
    const suggestQty = product.minStock > 0 && product.stock <= product.minStock ? Math.ceil(product.minStock * 2 - product.stock) : 0
    return { perDay: 0, daysLeft: null, suggestQty }
  }
  const daysLeft = Math.max(0, product.stock) / perDay
  // Target: cukup untuk COVER_DAYS hari ditambah cadangan sebesar batas minimum.
  const target = perDay * COVER_DAYS + (product.minStock || 0)
  const suggestQty = Math.max(0, Math.ceil(target - product.stock))
  return { perDay, daysLeft, suggestQty }
}

/**
 * Daftar belanja: produk yang stoknya di bawah minimum atau diramal habis
 * dalam SOON_DAYS hari. Diurutkan dari yang paling cepat habis.
 */
export function shoppingList(products, transactions, today = new Date()) {
  // Yang dibeli adalah barang bergudang: penjualan produk beresep diubah menjadi pemakaian bahan.
  const byId = new Map(products.map((p) => [p.id, p]))
  const usage = expandToStock(transactions, byId)
  return products
    .filter((product) => !hasRecipe(product))
    .map((product) => ({ product, ...forecastProduct(product, usage, today) }))
    .filter(
      ({ product, daysLeft, suggestQty }) =>
        suggestQty > 0 && ((daysLeft !== null && daysLeft <= SOON_DAYS) || (product.minStock > 0 && product.stock <= product.minStock)),
    )
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0))
}

/** Teks singkat sisa hari untuk ditampilkan. */
export function daysLeftLabel(daysLeft) {
  if (daysLeft === null) return null
  if (daysLeft < 1) return 'habis hari ini'
  if (daysLeft < 2) return 'habis besok'
  if (daysLeft > 60) return 'aman lebih dari 2 bulan'
  return `habis sekitar ${Math.floor(daysLeft)} hari lagi`
}
