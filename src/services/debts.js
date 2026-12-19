/**
 * Buku utang (kasbon): transaksi berstatus "utang" dikelompokkan per pelanggan.
 */
import { db } from '../db/database.js'

/** Mengelompokkan transaksi utang per nama pelanggan (tidak peka huruf besar). */
export function groupDebts(transactions) {
  const groups = new Map()
  for (const trx of transactions) {
    if (trx.status !== 'utang') continue
    const key = trx.customer.trim().toLowerCase()
    const group = groups.get(key) ?? { key, name: trx.customer.trim(), total: 0, transactions: [], oldest: trx.createdAt }
    group.total += trx.total
    group.transactions.push(trx)
    group.oldest = Math.min(group.oldest, trx.createdAt)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total)
}

/**
 * Melunasi semua utang seorang pelanggan.
 * @param {'tunai'|'qris'} via cara bayar; hanya yang tunai masuk hitungan laci.
 */
export async function settleCustomer(customerKey, via = 'tunai') {
  const now = Date.now()
  return db.transaction('rw', db.transactions, async () => {
    const open = await db.transactions.where('status').equals('utang').toArray()
    for (const trx of open) {
      if (trx.customer.trim().toLowerCase() === customerKey) {
        await db.transactions.update(trx.id, { status: 'lunas', paid: trx.total, settledAt: now, settledVia: via })
      }
    }
  })
}

/** Melunasi satu transaksi utang. */
export function settleTransaction(id, via = 'tunai') {
  return db.transactions
    .where('id')
    .equals(id)
    .modify((trx) => {
      trx.status = 'lunas'
      trx.paid = trx.total
      trx.settledAt = Date.now()
      trx.settledVia = via
    })
}

/** Nama-nama pelanggan yang pernah berutang, untuk saran saat mengetik. */
export async function knownCustomers() {
  const names = new Set()
  await db.transactions.where('method').equals('utang').each((trx) => names.add(trx.customer.trim()))
  return [...names].filter(Boolean).sort()
}
