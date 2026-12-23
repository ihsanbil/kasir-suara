/**
 * Cicilan utang.
 *
 * Setiap transaksi utang menyimpan daftar pembayarannya sendiri:
 * payments: [{ id, at, amount, via }]. Pembayaran pelanggan dibagi ke
 * utang yang paling lama dulu. Kalau sisa satu transaksi habis, transaksi itu
 * menjadi lunas. Sisa utang selalu dihitung dari total dikurangi pembayaran.
 *
 * Transaksi lama yang dilunasi sebelum ada cicilan belum punya daftar ini.
 * paymentsOf() menganggapnya satu pembayaran penuh pada saat dilunasi.
 */

/** Daftar pembayaran sebuah transaksi utang, termasuk data lama. */
export function paymentsOf(trx) {
  if (!trx) return []
  if (Array.isArray(trx.payments) && trx.payments.length) return trx.payments
  if (trx.method === 'utang' && trx.status === 'lunas' && trx.settledAt) {
    return [{ id: `lunas-${trx.createdAt}`, at: trx.settledAt, amount: trx.total, via: trx.settledVia || 'tunai' }]
  }
  return []
}

const sum = (list) => list.reduce((s, p) => s + (Number(p.amount) || 0), 0)

/** Jumlah yang sudah dibayar untuk satu transaksi. */
export const paidOf = (trx) => Math.min(trx?.total ?? 0, sum(paymentsOf(trx)))

/** Sisa utang satu transaksi. Transaksi batal atau bukan utang tidak punya sisa. */
export function remainingOf(trx) {
  if (!trx || trx.status !== 'utang') return 0
  return Math.max(0, Math.round(trx.total - sum(paymentsOf(trx))))
}

/** Sisa utang dari sekumpulan transaksi. */
export const remainingTotal = (transactions) => transactions.reduce((s, t) => s + remainingOf(t), 0)

/** Menghitung ulang status dan jumlah dibayar dari daftar pembayaran. */
export function withPayments(trx, payments) {
  const paid = sum(payments)
  const next = { ...trx, payments, paid: Math.min(trx.total, paid) }
  if (trx.status === 'batal') return next
  if (paid >= trx.total) {
    const last = payments.reduce((a, b) => (b.at > a.at ? b : a), payments[0])
    return { ...next, status: 'lunas', settledAt: last.at, settledVia: last.via }
  }
  const { settledAt, settledVia, ...open } = next
  return { ...open, status: 'utang' }
}

/** Menggabungkan pembayaran dari dua HP; pembayaran yang sama (id sama) dihitung sekali. */
export function mergePayments(a = [], b = []) {
  const byId = new Map()
  for (const p of [...a, ...b]) if (p && !byId.has(p.id)) byId.set(p.id, p)
  return [...byId.values()].sort((x, y) => x.at - y.at)
}

/**
 * Membagi satu pembayaran ke utang yang paling lama dulu.
 * @param {object[]} open transaksi utang seorang pelanggan
 * @param {{ id: string, amount: number, via: 'tunai'|'qris', at?: number }} payment
 * @returns {{ updates: object[], applied: number, leftover: number }}
 */
export function allocatePayment(open, { id, amount, via, at = Date.now() }) {
  let left = Math.round(Number(amount) || 0)
  const updates = []
  const sorted = [...open].filter((t) => t.status === 'utang').sort((a, b) => a.createdAt - b.createdAt)
  for (const trx of sorted) {
    if (left <= 0) break
    const rest = remainingOf(trx)
    if (rest <= 0) continue
    // Pembayaran yang sama tidak dicatat dua kali.
    if (paymentsOf(trx).some((p) => p.id === id)) continue
    const part = Math.min(rest, left)
    left -= part
    // full = besar pembayaran seluruhnya, supaya riwayat bisa menampilkannya utuh.
    updates.push(withPayments(trx, [...paymentsOf(trx), { id, at, amount: part, via, full: Math.round(Number(amount) || 0) }]))
  }
  return { updates, applied: Math.round(Number(amount) || 0) - left, leftover: left }
}

/**
 * Riwayat utang seorang pelanggan untuk ditampilkan: setiap belanja utang dan
 * setiap cicilan (bagian dari satu pembayaran digabung lagi), urut waktu.
 */
export function customerLedger(transactions, describe = () => '') {
  const entries = []
  const paymentsById = new Map()
  for (const trx of transactions) {
    if (trx.method !== 'utang' || trx.status === 'batal') continue
    entries.push({ kind: 'utang', at: trx.createdAt, amount: trx.total, desc: describe(trx) })
    for (const p of paymentsOf(trx)) {
      const row = paymentsById.get(p.id) ?? { kind: 'bayar', id: p.id, at: p.at, amount: 0, via: p.via }
      row.amount += p.amount
      row.at = Math.min(row.at, p.at)
      paymentsById.set(p.id, row)
    }
  }
  return [...entries, ...paymentsById.values()].sort((a, b) => a.at - b.at)
}

/**
 * Utang terbuka seorang pelanggan beserta utang lunas yang ikut terbayar oleh
 * pembayaran yang sama, supaya riwayat cicilan terbaca utuh: total belanja
 * dikurangi pembayaran sama dengan sisa.
 */
export function openWithLinked(transactions) {
  const open = transactions.filter((t) => t.status === 'utang')
  const ids = new Set(open.flatMap((t) => paymentsOf(t).map((p) => p.id)))
  const linked = transactions.filter((t) => t.status === 'lunas' && t.method === 'utang' && paymentsOf(t).some((p) => ids.has(p.id)))
  return [...linked, ...open]
}

/** Jumlah uang yang sudah dicicil untuk utang yang masih terbuka (pembayaran dihitung utuh). */
export function installmentsPaid(open) {
  const byId = new Map()
  for (const t of open) for (const p of paymentsOf(t)) byId.set(p.id, Math.max(byId.get(p.id) ?? 0, p.full ?? p.amount))
  return [...byId.values()].reduce((s, v) => s + v, 0)
}

/** Pembayaran utang yang masuk dalam rentang waktu, untuk buku kas. */
export function paymentsBetween(transactions, start, end) {
  const out = []
  for (const trx of transactions) {
    if (trx.status === 'batal') continue
    for (const p of paymentsOf(trx)) if (p.at >= start && p.at < end) out.push(p)
  }
  return out
}

/** Nomor pembayaran baru. */
export const newPaymentId = () => `bayar-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
