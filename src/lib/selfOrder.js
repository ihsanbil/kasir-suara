/**
 * Pesan sendiri lewat QR, tanpa server.
 *
 * 1. Warung menempel kode QR menu. Isinya tautan /menu#... yang membawa daftar
 *    barang dan harganya di bagian setelah "#".
 * 2. Pembeli memindai, memilih pesanan di HP-nya sendiri, lalu HP pembeli
 *    menampilkan kode QR pesanan.
 * 3. Kasir memindai kode pesanan itu dengan kamera, dan semua barang langsung
 *    masuk struk.
 *
 * Tidak ada data yang lewat server: menu ada di tautan, pesanan ada di kode QR.
 */
import { checksum, fromBase64Url, toBase64Url } from './digitalReceipt.js'

const MENU_VERSION = 1
const ORDER_PREFIX = 'KSP1.'
const MAX_NAME = 28
/** Batas barang supaya kode QR menu tetap mudah dipindai kamera HP murah. */
export const MAX_MENU_ITEMS = 60

function pack(payload) {
  const json = JSON.stringify(payload)
  return `${toBase64Url(json)}.${checksum(json)}`
}

function unpack(code) {
  const [body, mark] = String(code ?? '').replace(/^#/, '').split('.')
  if (!body) return null
  try {
    const json = fromBase64Url(body)
    return { payload: JSON.parse(json), intact: mark === checksum(json) }
  } catch {
    return null
  }
}

/** Kategori "Lainnya" ditaruh paling bawah di menu pembeli. */
const categoryRank = (p) => (!p.category || p.category === 'Lainnya' ? 1 : 0)

/** Barang yang pantas tampil di menu pembeli: barang jual dengan harga. */
export function menuProducts(products) {
  return products
    .filter((p) => !p.isIngredient && p.price > 0)
    .sort((a, b) => categoryRank(a) - categoryRank(b) || (a.category || '').localeCompare(b.category || '', 'id') || a.name.localeCompare(b.name, 'id'))
    .slice(0, MAX_MENU_ITEMS)
}

/** Kode menu untuk tautan /menu#... */
export function encodeMenu(products, storeName) {
  const list = menuProducts(products)
  const categories = [...new Set(list.map((p) => p.category || 'Lainnya'))]
  return pack([
    MENU_VERSION,
    storeName,
    categories,
    list.map((p) => [p.id, p.name.slice(0, MAX_NAME), Math.round(p.price), categories.indexOf(p.category || 'Lainnya')]),
  ])
}

export function decodeMenu(code) {
  const result = unpack(code)
  if (!result) return null
  const { payload, intact } = result
  if (!Array.isArray(payload) || payload[0] !== MENU_VERSION || !Array.isArray(payload[3])) return null
  const [, storeName, categories, rows] = payload
  const items = rows
    .filter((row) => Array.isArray(row) && row.length >= 3)
    .map(([id, name, price, cat]) => ({
      id: Number(id),
      name: String(name),
      price: Number(price) || 0,
      category: (Array.isArray(categories) && categories[cat]) || 'Lainnya',
    }))
    .filter((item) => item.id && item.price > 0)
  return { storeName: String(storeName || 'Warung'), items, intact }
}

export const menuUrl = (products, storeName, origin) => `${origin}/menu#${encodeMenu(products, storeName)}`

/**
 * Kode pesanan dari HP pembeli. Bukan tautan, hanya teks pendek untuk kode QR.
 * @param {{ id: number, qty: number, price: number }[]} lines
 */
export function encodeOrder(lines, customer = '') {
  const rows = lines.filter((l) => l.qty > 0).map((l) => [l.id, l.qty])
  const total = lines.reduce((sum, l) => sum + (l.price || 0) * l.qty, 0)
  return ORDER_PREFIX + pack([1, String(customer).trim().slice(0, 24), rows, Math.round(total)])
}

/** Membaca kode pesanan. Teks yang bukan pesanan Kasir Suara mengembalikan null. */
export function decodeOrder(text) {
  const value = String(text ?? '').trim()
  if (!value.startsWith(ORDER_PREFIX)) return null
  const result = unpack(value.slice(ORDER_PREFIX.length))
  if (!result) return null
  const { payload, intact } = result
  if (!Array.isArray(payload) || payload[0] !== 1 || !Array.isArray(payload[2])) return null
  const lines = payload[2]
    .filter((row) => Array.isArray(row) && row.length === 2)
    .map(([id, qty]) => ({ id: Number(id), qty: Number(qty) }))
    .filter((l) => l.id && l.qty > 0 && l.qty <= 999)
  return { customer: String(payload[1] || ''), lines, total: Number(payload[3]) || 0, intact }
}

/**
 * Mencocokkan pesanan dengan produk di kasir. Harga selalu memakai harga di
 * kasir, bukan harga dari HP pembeli, supaya pesanan tidak bisa diakali.
 */
export function matchOrder(order, products) {
  const byId = new Map(products.map((p) => [p.id, p]))
  const matched = []
  let missing = 0
  for (const line of order.lines) {
    const product = byId.get(line.id)
    if (product && !product.isIngredient) matched.push({ product, qty: line.qty })
    else missing++
  }
  return { matched, missing }
}
