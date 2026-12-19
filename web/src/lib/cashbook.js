/**
 * Hitungan buku kas harian: target, uang yang seharusnya ada di laci, dan
 * selisih saat tutup kasir. Semua fungsi murni supaya mudah diuji.
 */

/** Pecahan rupiah yang biasa ada di laci, dari terbesar. */
export const DENOMINATIONS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100]

/** Jumlah uang dari hitungan per pecahan: { 50000: 3, 2000: 4 } -> 158000. */
export function countDenominations(counts) {
  return DENOMINATIONS.reduce((sum, value) => sum + value * (Number(counts[value]) || 0), 0)
}

/**
 * Uang yang seharusnya ada di laci.
 * @param {object} input
 * @param {number} input.opening uang modal di laci saat buka
 * @param {object[]} input.sales transaksi yang dibuat hari ini
 * @param {object[]} [input.debtPayments] cicilan dan pelunasan utang hari ini: { amount, via }
 * @param {object[]} [input.settled] cara lama: transaksi utang yang dilunasi hari ini
 * @param {object[]} input.expenses pengeluaran hari ini
 */
export function expectedCash({ opening = 0, sales = [], settled = [], debtPayments, expenses = [] }) {
  const cashSales = sales.filter((t) => t.method === 'tunai' && t.status !== 'batal').reduce((s, t) => s + t.total, 0)
  const qrisSales = sales.filter((t) => t.method === 'qris' && t.status !== 'batal').reduce((s, t) => s + t.total, 0)
  // Utang yang dilunasi lewat QRIS tidak masuk laci.
  const payments = debtPayments ?? settled.filter((t) => t.status !== 'batal').map((t) => ({ amount: t.total, via: t.settledVia }))
  const debtPaid = payments.filter((p) => p.via !== 'qris').reduce((s, p) => s + p.amount, 0)
  const expensesOut = expenses.filter((e) => e.fromDrawer !== false).reduce((s, e) => s + e.amount, 0)
  return { opening, cashSales, qrisSales, debtPaid, expensesOut, expected: opening + cashSales + debtPaid - expensesOut }
}

/** Penilaian selisih tutup kasir. Selisih kecil karena koin dianggap wajar. */
export function closingVerdict(difference, tolerance = 500) {
  if (Math.abs(difference) <= tolerance) return { tone: 'pas', label: difference === 0 ? 'Pas' : 'Hampir pas' }
  return difference > 0 ? { tone: 'lebih', label: 'Uang lebih' } : { tone: 'kurang', label: 'Uang kurang' }
}

/**
 * Kemajuan menuju target omzet harian.
 * @returns {{ ratio: number, remaining: number, reached: boolean, salesNeeded: number }}
 */
export function targetProgress(revenue, target, averageTicket = 0) {
  if (!target || target <= 0) return null
  const remaining = Math.max(0, target - revenue)
  return {
    ratio: Math.min(1, revenue / target),
    remaining,
    reached: remaining === 0,
    salesNeeded: remaining > 0 && averageTicket > 0 ? Math.ceil(remaining / averageTicket) : 0,
  }
}

/** Saran target: rata-rata omzet harian 14 hari terakhir dibulatkan ke 10 ribu, naik 10%. */
export function suggestTarget(dailyRevenues) {
  const days = dailyRevenues.filter((value) => value > 0)
  if (!days.length) return 0
  const average = days.reduce((s, v) => s + v, 0) / days.length
  return Math.ceil((average * 1.1) / 10000) * 10000
}

const idr = (n) => `Rp${new Intl.NumberFormat('id-ID').format(Math.round(n || 0))}`

/**
 * Rekap harian sebagai teks untuk WhatsApp, misalnya dikirim ke pemilik
 * warung atau ke grup keluarga yang ikut menjaga.
 */
export function dailyRecap({ storeName, date, revenue, count, grossProfit, operational, netProfit, cash, best = [], target, closing }) {
  const day = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
  const lines = [`*Rekap ${storeName}*`, day, '', `Omzet: ${idr(revenue)} dari ${count} transaksi`]
  if (target) lines.push(`Target: ${idr(target)} (${Math.round(Math.min(1, revenue / target) * 100)}% tercapai)`)
  lines.push(`Laba kotor: ${idr(grossProfit)}`, `Biaya operasional: ${idr(operational)}`, `*Laba bersih: ${idr(netProfit)}*`)
  if (cash) {
    lines.push('', `Tunai masuk: ${idr(cash.cashSales)}`, `QRIS masuk: ${idr(cash.qrisSales)}`)
    if (cash.debtPaid) lines.push(`Pelunasan utang: ${idr(cash.debtPaid)}`)
  }
  if (closing) {
    const diff = closing.counted - closing.expected
    lines.push(`Uang di laci: ${idr(closing.counted)} (${diff === 0 ? 'pas' : diff > 0 ? `lebih ${idr(diff)}` : `kurang ${idr(-diff)}`})`)
  }
  if (best.length) lines.push('', `Terlaris: ${best.map((b) => `${b.name} ${b.qty}`).join(', ')}`)
  lines.push('', 'Dikirim dari Wara')
  return lines.join('\n')
}
