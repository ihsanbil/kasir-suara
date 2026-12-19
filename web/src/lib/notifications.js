/**
 * Pengingat dari data toko sendiri (tanpa server dan tanpa internet).
 * Setiap pengingat punya id yang stabil, jadi lonceng hanya menghitung yang
 * belum pernah dilihat. Id yang memuat tanggal muncul lagi keesokan harinya.
 */
import { forecastProduct, SOON_DAYS } from './forecast.js'
import { expandToStock, hasRecipe } from './recipe.js'
import { dayKey } from './format.js'

const DAY = 86_400_000
const idr = (n) => `Rp${new Intl.NumberFormat('id-ID').format(Math.round(n || 0))}`
const list = (names) => (names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')}, dan ${names.length - 3} lainnya`)

/**
 * @param {object} input
 * @param {object[]} input.products produk dengan stok terhitung (produk beresep memakai porsi)
 * @param {object[]} input.recentSales transaksi 14 hari terakhir
 * @param {{name:string,total:number,oldest:number}[]} input.debts utang terbuka per pelanggan
 * @param {number} input.revenueToday
 * @param {number} input.salesToday jumlah transaksi hari ini
 * @param {number} input.target target omzet harian (0 bila tidak dipasang)
 * @param {boolean} input.closedToday sudah tutup kasir hari ini
 * @param {number|null} input.lastBackupAt
 * @param {number} input.totalSales jumlah seluruh transaksi
 * @param {{name:string,total:number,pastDue:number}[]} [input.debtsDue] utang yang jatuh tempo dan belum diingatkan hari ini
 * @param {{customer_key:string,amount:number}[]} [input.claims] cicilan QRIS dari pelanggan yang menunggu dicek
 * @param {Date} [input.now]
 */
export function buildNotifications({ products, recentSales, debts, debtsDue = [], claims = [], revenueToday, salesToday, target, closedToday, lastBackupAt, totalSales, now = new Date() }) {
  const today = dayKey(now)
  const items = []
  const stocked = products.filter((p) => !hasRecipe(p))
  const usage = expandToStock(recentSales, new Map(products.map((p) => [p.id, p])))

  if (claims.length) {
    const total = claims.reduce((s, c) => s + c.amount, 0)
    items.push({
      id: `cicilan-${claims.map((c) => c.id).join('.')}`,
      tone: 'rolling',
      kind: 'cicilan',
      title: claims.length === 1 ? 'Ada cicilan QRIS yang perlu dicek' : `${claims.length} cicilan QRIS perlu dicek`,
      body: `Totalnya ${idr(total)}. Cek uangnya di aplikasi QRIS-mu, lalu tekan Terima.`,
      to: '/utang',
    })
  }

  if (debtsDue.length) {
    const total = debtsDue.reduce((s, d) => s + d.total, 0)
    items.push({
      id: `jatuhtempo-${today}-${debtsDue.map((d) => d.key ?? d.name).join('.')}`,
      tone: 'cabai',
      kind: 'utang',
      title: debtsDue.length === 1 ? `Utang ${debtsDue[0].name} jatuh tempo` : `${debtsDue.length} tagihan jatuh tempo hari ini`,
      body: `Totalnya ${idr(total)}. Tekan untuk mengirim pengingat lewat WhatsApp.`,
      to: '/utang',
    })
  }

  const empty = stocked.filter((p) => p.stock <= 0)
  if (empty.length) {
    items.push({
      id: `habis-${today}-${empty.map((p) => p.id).join('.')}`,
      tone: 'cabai',
      kind: 'stok',
      title: empty.length === 1 ? `Stok ${empty[0].name} habis` : `${empty.length} barang habis`,
      body: empty.length === 1 ? 'Pembeli yang memesan barang ini belum bisa dilayani.' : list(empty.map((p) => p.name)),
      to: '/produk',
    })
  }

  const soon = stocked.filter((p) => {
    if (p.stock <= 0) return false
    if (p.minStock > 0 && p.stock <= p.minStock) return true
    const { daysLeft } = forecastProduct(p, usage, now)
    return daysLeft !== null && daysLeft <= SOON_DAYS
  })
  if (soon.length) {
    items.push({
      id: `menipis-${today}-${soon.map((p) => p.id).join('.')}`,
      tone: 'terpal',
      kind: 'stok',
      title: soon.length === 1 ? `${soon[0].name} hampir habis` : `${soon.length} barang hampir habis`,
      body: `${list(soon.map((p) => p.name))}. Daftar belanjanya ada di Laporan.`,
      to: '/laporan',
    })
  }

  const oldDebts = debts.filter((d) => now.getTime() - d.oldest >= 7 * DAY)
  if (oldDebts.length) {
    const total = oldDebts.reduce((s, d) => s + d.total, 0)
    const first = oldDebts[0]
    items.push({
      id: `utang-${today}-${oldDebts.length}-${total}`,
      tone: 'terpal',
      kind: 'utang',
      title: oldDebts.length === 1 ? `Utang ${first.name} sudah lebih dari seminggu` : `${oldDebts.length} pelanggan berutang lebih dari seminggu`,
      body: oldDebts.length === 1 ? `Totalnya ${idr(first.total)}.` : `Totalnya ${idr(total)}, antara lain ${list(oldDebts.map((d) => d.name))}.`,
      to: '/utang',
    })
  }

  if (target > 0 && revenueToday >= target) {
    items.push({
      id: `target-${today}`,
      tone: 'rolling',
      kind: 'target',
      title: 'Target hari ini tercapai',
      body: `Omzet sudah ${idr(revenueToday)} dari target ${idr(target)}.`,
      to: '/kas',
    })
  }

  if (now.getHours() >= 20 && salesToday > 0 && !closedToday) {
    items.push({
      id: `tutup-${today}`,
      tone: 'terpal',
      kind: 'kas',
      title: 'Belum tutup kasir hari ini',
      body: 'Cocokkan uang di laci dengan catatan sebelum pulang.',
      to: '/kas',
    })
  }

  if (totalSales >= 20 && (!lastBackupAt || now.getTime() - lastBackupAt > 7 * DAY)) {
    items.push({
      id: `cadangan-${today}`,
      tone: 'rolling',
      kind: 'cadangan',
      title: lastBackupAt ? 'Sudah seminggu belum menyimpan cadangan' : 'Simpan cadangan data',
      body: 'Data hanya ada di HP ini. Simpan cadangan supaya aman kalau HP hilang atau rusak.',
      to: '/pengaturan',
    })
  }

  return items
}

/** Jumlah pengingat yang belum dilihat. */
export const unseenCount = (items, seen = []) => items.filter((n) => !seen.includes(n.id)).length
