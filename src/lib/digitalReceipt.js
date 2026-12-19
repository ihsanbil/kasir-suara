/**
 * Struk digital tanpa server.
 *
 * Isi struk dipadatkan menjadi teks pendek dan ditaruh di bagian "#" sebuah
 * tautan, misalnya https://kasir-suara.vercel.app/struk#AbC... Pembeli memindai
 * kode QR, browsernya membuka tautan itu, dan halaman /struk membongkar isinya
 * sendiri. Bagian setelah "#" tidak pernah dikirim ke server, jadi data
 * transaksi tidak disimpan di mana pun selain di HP pembeli.
 *
 * Format (versi 1) adalah array JSON agar pendek:
 * [1, toko, id, waktu (detik, basis 36), metode, dibayar, pelanggan, batal, barang[]]
 * barang: [nama, jumlah, harga]
 * Di belakangnya ada tanda cek 4 huruf untuk mengenali tautan yang rusak atau diubah.
 */

const VERSION = 1
const METHODS = ['tunai', 'qris', 'utang']
const MAX_NAME = 28

/** FNV-1a 32 bit: cek keutuhan sederhana, bukan tanda tangan keamanan. */
export function checksum(text) {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36).padStart(7, '0').slice(-4)
}

export function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(code) {
  const base64 = code.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/** Mengubah transaksi tersimpan menjadi kode pendek untuk tautan. */
export function encodeReceipt(transaction, storeName) {
  const payload = [
    VERSION,
    storeName,
    transaction.id ?? 0,
    Math.floor(transaction.createdAt / 1000).toString(36),
    Math.max(0, METHODS.indexOf(transaction.method)),
    Math.round(transaction.paid || 0),
    transaction.customer || '',
    transaction.status === 'batal' ? 1 : 0,
    transaction.items.map((item) => [item.name.slice(0, MAX_NAME), item.qty, Math.round(item.price)]),
  ]
  const json = JSON.stringify(payload)
  return `${toBase64Url(json)}.${checksum(json)}`
}

/**
 * Membongkar kode dari tautan. Mengembalikan objek yang bentuknya sama dengan
 * transaksi tersimpan, ditambah storeName dan intact (cek keutuhan lolos atau tidak).
 * Kode yang tidak bisa dibaca mengembalikan null.
 */
export function decodeReceipt(code) {
  if (!code) return null
  const [body, mark] = code.replace(/^#/, '').split('.')
  let payload
  let json
  try {
    json = fromBase64Url(body)
    payload = JSON.parse(json)
  } catch {
    return null
  }
  if (!Array.isArray(payload) || payload[0] !== VERSION || !Array.isArray(payload[8])) return null
  const [, storeName, id, time, method, paid, customer, voided, rawItems] = payload
  const items = rawItems
    .filter((row) => Array.isArray(row) && row.length === 3)
    .map(([name, qty, price]) => ({ name: String(name), qty: Number(qty) || 0, price: Number(price) || 0 }))
  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0)
  const methodName = METHODS[method] ?? 'tunai'
  return {
    storeName: String(storeName),
    id: Number(id) || 0,
    createdAt: parseInt(time, 36) * 1000,
    method: methodName,
    paid: Number(paid) || 0,
    change: methodName === 'tunai' ? Math.max(0, (Number(paid) || 0) - total) : 0,
    customer: String(customer || ''),
    status: voided ? 'batal' : methodName === 'utang' ? 'utang' : 'lunas',
    items,
    total,
    intact: mark === checksum(json),
  }
}

/** Tautan lengkap struk digital untuk asal (origin) aplikasi yang sedang berjalan. */
export function receiptUrl(transaction, storeName, origin) {
  return `${origin}/struk#${encodeReceipt(transaction, storeName)}`
}
