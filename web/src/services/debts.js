/**
 * Buku utang (kasbon): transaksi berstatus "utang" dikelompokkan per pelanggan.
 * Utang bisa dicicil; sisa selalu dihitung dari pembayaran yang tercatat.
 */
import { db } from '../db/database.js'
import { allocatePayment, installmentsPaid, newPaymentId, paymentsOf, remainingOf } from '../lib/debtPayments.js'

export const customerKeyOf = (name) => String(name ?? '').trim().toLowerCase()

/** Mengelompokkan transaksi utang per nama pelanggan (tidak peka huruf besar). */
export function groupDebts(transactions) {
  const groups = new Map()
  for (const trx of transactions) {
    if (trx.status !== 'utang') continue
    const key = customerKeyOf(trx.customer)
    const group = groups.get(key) ?? { key, name: trx.customer.trim(), total: 0, paid: 0, transactions: [], oldest: trx.createdAt }
    group.total += remainingOf(trx)
    group.transactions.push(trx)
    group.oldest = Math.min(group.oldest, trx.createdAt)
    groups.set(key, group)
  }
  for (const g of groups.values()) g.paid = installmentsPaid(g.transactions)
  return [...groups.values()].filter((g) => g.total > 0).sort((a, b) => b.total - a.total)
}

const openOf = async (customerKey) =>
  (await db.transactions.where('status').equals('utang').toArray()).filter((t) => customerKeyOf(t.customer) === customerKey)

/**
 * Mencatat pembayaran (cicilan atau lunas) seorang pelanggan. Uang dibagi ke
 * utang yang paling lama dulu.
 * @param {'tunai'|'qris'} via hanya yang tunai masuk hitungan laci
 * @returns {Promise<{ applied: number, leftover: number, remaining: number }>}
 */
export async function recordPayment(customerKey, amount, via = 'tunai', { id = newPaymentId(), at = Date.now() } = {}) {
  return db.transaction('rw', db.transactions, async () => {
    // Pembayaran yang sama (misalnya laporan cicilan yang diterima dua kali) tidak dicatat ulang.
    const history = (await db.transactions.where('method').equals('utang').toArray()).filter((t) => customerKeyOf(t.customer) === customerKey)
    if (history.some((t) => paymentsOf(t).some((p) => p.id === id))) {
      return { applied: 0, leftover: 0, remaining: history.reduce((s, t) => s + remainingOf(t), 0), duplicate: true }
    }
    const open = await openOf(customerKey)
    const { updates, applied, leftover } = allocatePayment(open, { id, amount, via, at })
    for (const trx of updates) await db.transactions.put(trx)
    const after = await openOf(customerKey)
    return { applied, leftover, remaining: after.reduce((s, t) => s + remainingOf(t), 0) }
  })
}

/** Melunasi semua sisa utang seorang pelanggan. */
export async function settleCustomer(customerKey, via = 'tunai') {
  const open = await openOf(customerKey)
  const rest = open.reduce((s, t) => s + remainingOf(t), 0)
  if (rest > 0) await recordPayment(customerKey, rest, via)
}

/** Melunasi sisa satu transaksi utang. */
export async function settleTransaction(id, via = 'tunai') {
  return db.transaction('rw', db.transactions, async () => {
    const trx = await db.transactions.get(id)
    if (!trx || trx.status !== 'utang') return
    const { updates } = allocatePayment([trx], { id: newPaymentId(), amount: remainingOf(trx), via })
    for (const next of updates) await db.transactions.put(next)
  })
}

/** Nama-nama pelanggan yang pernah berutang, untuk saran saat mengetik. */
export async function knownCustomers() {
  const names = new Set()
  await db.transactions.where('method').equals('utang').each((trx) => names.add(trx.customer.trim()))
  return [...names].filter(Boolean).sort()
}
