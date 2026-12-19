/**
 * Rapor Usaha: mengubah catatan kasir menjadi laporan yang bisa dibawa saat
 * mengajukan modal ke bank atau koperasi (misalnya KUR).
 *
 * Banyak warung ditolak pinjaman bukan karena usahanya jelek, tetapi karena
 * tidak punya catatan. Fungsi ini merangkum catatan itu menjadi angka yang
 * biasa ditanyakan: omzet per bulan, laba, konsistensi buka, piutang, dan
 * perkiraan kemampuan mencicil.
 *
 * Skor di sini adalah penilaian sederhana buatan aplikasi, bukan penilaian
 * resmi bank. Semua fungsi murni sehingga bisa diuji.
 */
import { dayKey, startOfDay } from './format.js'
import { EXPENSE_CATEGORIES } from './expense.js'

const DAY = 86_400_000
const counted = (list) => list.filter((t) => t.status !== 'batal')
const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)))

/** Bobot tiap komponen skor (total 100). */
export const SCORE_WEIGHTS = {
  konsistensi: 20,
  stabilitas: 20,
  margin: 15,
  pertumbuhan: 15,
  piutang: 15,
  riwayat: 15,
}

export const SCORE_LABELS = {
  konsistensi: 'Konsistensi buka',
  stabilitas: 'Kestabilan omzet',
  margin: 'Margin laba',
  pertumbuhan: 'Pertumbuhan',
  piutang: 'Kendali piutang',
  riwayat: 'Lama pencatatan',
}

/** Rata-rata dan koefisien variasi (seberapa naik turun) sebuah deret. */
function variation(values) {
  if (!values.length) return { mean: 0, cv: 0 }
  const mean = values.reduce((s, v) => s + v, 0) / values.length
  if (!mean) return { mean: 0, cv: 0 }
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length
  return { mean, cv: Math.sqrt(variance) / mean }
}

function monthKey(time) {
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * @param {object} input
 * @param {object[]} input.transactions semua transaksi
 * @param {object[]} [input.expenses] semua pengeluaran
 * @param {Date} [input.now]
 * @param {number} [input.maxDays] batas jangka laporan, bawaan 180 hari
 */
export function buildRapor({ transactions, expenses = [], now = new Date(), maxDays = 180 }) {
  const end = startOfDay(now).getTime() + DAY
  const sales = counted(transactions).filter((t) => t.createdAt < end && t.createdAt >= end - maxDays * DAY)
  if (!sales.length) return null

  const first = startOfDay(new Date(Math.min(...sales.map((t) => t.createdAt)))).getTime()
  const recordDays = Math.max(1, Math.round((end - first) / DAY))
  const costs = expenses.filter((e) => e.createdAt >= first && e.createdAt < end)

  // Omzet per hari, termasuk hari tutup (nol).
  const daily = new Map()
  for (let t = first; t < end; t += DAY) daily.set(dayKey(t), 0)
  for (const trx of sales) daily.set(dayKey(trx.createdAt), (daily.get(dayKey(trx.createdAt)) ?? 0) + trx.total)
  const dailyValues = [...daily.values()]
  const activeValues = dailyValues.filter((v) => v > 0)
  const activeDays = activeValues.length

  const revenue = sales.reduce((s, t) => s + t.total, 0)
  const cost = sales.reduce((s, t) => s + (t.cost || 0), 0)
  const grossProfit = revenue - cost
  const operational = costs.filter((e) => EXPENSE_CATEGORIES[e.category]?.operational !== false).reduce((s, e) => s + e.amount, 0)
  const netProfit = grossProfit - operational
  // Dibulatkan ke ribuan, karena ini perkiraan, bukan angka pasti.
  const perMonth = (value) => Math.round((value / recordDays) * 30 / 1000) * 1000

  // Rincian per bulan kalender.
  const months = new Map()
  const ensure = (key) => {
    if (!months.has(key)) months.set(key, { key, revenue: 0, grossProfit: 0, operational: 0, count: 0, days: new Set() })
    return months.get(key)
  }
  for (const trx of sales) {
    const month = ensure(monthKey(trx.createdAt))
    month.revenue += trx.total
    month.grossProfit += trx.total - (trx.cost || 0)
    month.count += 1
    month.days.add(dayKey(trx.createdAt))
  }
  for (const expense of costs) {
    if (EXPENSE_CATEGORIES[expense.category]?.operational === false) continue
    ensure(monthKey(expense.createdAt)).operational += expense.amount
  }
  const monthly = [...months.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ days, ...m }) => ({ ...m, activeDays: days.size, netProfit: m.grossProfit - m.operational }))

  // Pertumbuhan: 30 hari terakhir dibanding 30 hari sebelumnya (butuh minimal 45 hari catatan).
  const sumBetween = (from, to) => sales.filter((t) => t.createdAt >= from && t.createdAt < to).reduce((s, t) => s + t.total, 0)
  const last30 = sumBetween(end - 30 * DAY, end)
  const prev30 = sumBetween(end - 60 * DAY, end - 30 * DAY)
  const growth = recordDays >= 45 && prev30 > 0 ? (last30 - prev30) / prev30 : null

  // Piutang yang masih terbuka.
  const receivable = transactions.filter((t) => t.status === 'utang').reduce((s, t) => s + t.total, 0)
  const monthlyRevenue = perMonth(revenue)
  const receivableRatio = monthlyRevenue ? receivable / monthlyRevenue : 0

  // Cara bayar.
  const byMethod = { tunai: 0, qris: 0, utang: 0 }
  for (const trx of sales) byMethod[trx.method] = (byMethod[trx.method] ?? 0) + trx.total
  const payments = Object.fromEntries(Object.entries(byMethod).map(([k, v]) => [k, revenue ? v / revenue : 0]))

  // Produk penyumbang omzet terbesar.
  const products = new Map()
  for (const trx of sales) {
    for (const item of trx.items) {
      const row = products.get(item.name) ?? { name: item.name, revenue: 0, qty: 0 }
      row.revenue += item.price * item.qty
      row.qty += item.qty
      products.set(item.name, row)
    }
  }
  const topProducts = [...products.values()]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map((p) => ({ ...p, share: revenue ? p.revenue / revenue : 0 }))

  const activeRatio = activeDays / recordDays
  const { mean: activeMean, cv } = variation(activeValues)
  const grossMargin = revenue ? grossProfit / revenue : 0

  // Komponen skor 0 sampai 100.
  const parts = {
    konsistensi: clamp(activeRatio * 100),
    stabilitas: clamp(100 - Math.max(0, cv - 0.15) * 150),
    margin: clamp((grossMargin / 0.35) * 100),
    pertumbuhan: growth === null ? 50 : clamp(60 + growth * 200),
    piutang: clamp(100 - Math.max(0, receivableRatio - 0.05) * 400),
    riwayat: clamp((recordDays / 180) * 100),
  }
  const score = Math.round(Object.entries(parts).reduce((s, [key, value]) => s + (value * SCORE_WEIGHTS[key]) / 100, 0))

  const monthlyNet = perMonth(netProfit)
  return {
    period: { start: first, end: end - 1, recordDays, activeDays },
    count: sales.length,
    revenue,
    grossProfit,
    operational,
    netProfit,
    grossMargin,
    monthlyRevenue,
    monthlyNet,
    averageDaily: Math.round(activeMean),
    monthly,
    growth,
    receivable,
    receivableRatio,
    payments,
    topProducts,
    parts,
    score,
    grade: score >= 75 ? 'Kuat' : score >= 55 ? 'Cukup' : 'Perlu dibangun',
    // Kebiasaan umum: cicilan sebaiknya tidak lebih dari sekitar 30% laba bersih bulanan.
    installmentCap: monthlyNet > 0 ? Math.floor((monthlyNet * 0.3) / 10000) * 10000 : 0,
    advice: buildAdvice({ parts, recordDays, receivable, growth, grossMargin, operational }),
  }
}

/** Saran berdasarkan komponen yang paling lemah. */
function buildAdvice({ parts, recordDays, receivable, growth, grossMargin, operational }) {
  const advice = []
  if (parts.riwayat < 100) {
    const left = Math.max(0, 180 - recordDays)
    advice.push(`Teruskan mencatat setiap hari. Catatan baru ${recordDays} hari; ${left} hari lagi genap enam bulan, yang membuat laporan lebih meyakinkan.`)
  }
  if (parts.konsistensi < 80) advice.push('Usahakan buka di hari yang sama setiap minggu. Hari tanpa catatan terbaca sebagai hari tutup.')
  if (parts.piutang < 70) advice.push(`Tagih utang pelanggan yang masih terbuka (${new Intl.NumberFormat('id-ID').format(receivable)} rupiah) sebelum mengajukan pinjaman.`)
  if (parts.margin < 60) advice.push(`Margin laba kotor ${Math.round(grossMargin * 100)}%. Periksa harga jual barang yang modalnya naik.`)
  if (growth !== null && growth < 0) advice.push('Omzet 30 hari terakhir turun. Lihat saran paket barang di Laporan untuk menaikkan belanja per pembeli.')
  if (operational === 0) advice.push('Catat juga pengeluaran seperti gas, listrik, dan sewa di Buku kas, supaya laba bersih di rapor sesuai kenyataan.')
  return advice.slice(0, 4)
}
