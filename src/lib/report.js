/**
 * Perhitungan laporan penjualan. Semua fungsi di sini murni (tidak menyentuh
 * database atau tampilan), sehingga mudah diuji dan dipakai ulang.
 */
import { dayKey, startOfDay } from './format.js'

/** Transaksi yang dihitung dalam laporan: semua kecuali yang dibatalkan. */
const counted = (transactions) => transactions.filter((t) => t.status !== 'batal')

/**
 * Ringkasan angka utama.
 * Omzet menghitung semua penjualan termasuk yang masih utang, karena barangnya
 * sudah keluar. Bagian yang belum dibayar ditampilkan terpisah.
 */
export function summarize(transactions) {
  const list = counted(transactions)
  const revenue = list.reduce((s, t) => s + t.total, 0)
  const cost = list.reduce((s, t) => s + (t.cost || 0), 0)
  const unpaid = list.filter((t) => t.status === 'utang').reduce((s, t) => s + t.total, 0)
  const itemsSold = list.reduce((s, t) => s + t.items.reduce((n, i) => n + i.qty, 0), 0)
  const voice = list.filter((t) => t.source === 'suara').length
  return {
    revenue,
    grossProfit: revenue - cost,
    count: list.length,
    average: list.length ? Math.round(revenue / list.length) : 0,
    unpaid,
    itemsSold,
    voiceShare: list.length ? voice / list.length : 0,
  }
}

/** Omzet per hari untuk `days` hari terakhir, termasuk hari tanpa penjualan. */
export function revenueByDay(transactions, days, today = new Date()) {
  const buckets = new Map()
  const start = startOfDay(today)
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(start)
    date.setDate(date.getDate() - i)
    buckets.set(dayKey(date), { date: date.getTime(), revenue: 0, count: 0 })
  }
  for (const trx of counted(transactions)) {
    const bucket = buckets.get(dayKey(trx.createdAt))
    if (bucket) {
      bucket.revenue += trx.total
      bucket.count += 1
    }
  }
  return [...buckets.values()]
}

/** Jumlah transaksi per jam (0 sampai 23), untuk melihat jam ramai. */
export function transactionsByHour(transactions) {
  const hours = new Array(24).fill(0)
  for (const trx of counted(transactions)) hours[new Date(trx.createdAt).getHours()] += 1
  return hours
}

/** Barang terlaris berdasarkan jumlah terjual. */
export function bestSellers(transactions, limit = 5) {
  const byProduct = new Map()
  for (const trx of counted(transactions)) {
    for (const item of trx.items) {
      const key = item.productId ?? item.name
      const row = byProduct.get(key) ?? { name: item.name, qty: 0, revenue: 0, unit: item.unit }
      row.qty += item.qty
      row.revenue += item.price * item.qty
      byProduct.set(key, row)
    }
  }
  return [...byProduct.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, limit)
}

/** Persentase perubahan dibanding periode sebelumnya. null bila tidak ada pembanding. */
export function percentChange(current, previous) {
  if (!previous) return null
  return (current - previous) / previous
}
