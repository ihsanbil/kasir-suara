/**
 * Tabel laporan: baris demi baris dengan total akhir. Fungsi murni, dipakai
 * untuk layar, cetak, dan unduhan Excel sekaligus, supaya isinya selalu sama.
 */
import { PAYMENT_METHODS } from '../db/database.js'
import { EXPENSE_CATEGORIES, profitAfterExpenses } from './expense.js'
import { dayKey, formatDateTime, formatDateShort, formatNumber, receiptNumber, startOfDay } from './format.js'
import { remainingOf } from './debtPayments.js'

const DAY = 86_400_000
const counted = (list) => list.filter((t) => t.status !== 'batal')

/** Rentang waktu dari pilihan periode. `to` tidak termasuk. */
export function periodRange(kind, { from, to } = {}, now = new Date()) {
  const today = startOfDay(now)
  const end = today.getTime() + DAY
  if (kind === 'minggu') {
    // Minggu berjalan dimulai hari Senin.
    const d = new Date(today)
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    return { from: d.getTime(), to: end }
  }
  if (kind === 'bulan') return { from: new Date(today.getFullYear(), today.getMonth(), 1).getTime(), to: end }
  if (kind === 'tahun') return { from: new Date(today.getFullYear(), 0, 1).getTime(), to: end }
  if (kind === 'pilih' && from && to) {
    const a = startOfDay(new Date(from)).getTime()
    const b = startOfDay(new Date(to)).getTime() + DAY
    return a <= b ? { from: a, to: b } : { from: b - DAY, to: a + DAY }
  }
  return { from: today.getTime(), to: end }
}

export const REPORTS = {
  penjualan: 'Penjualan',
  barang: 'Barang',
  laba: 'Laba',
  pengeluaran: 'Pengeluaran',
  utang: 'Utang',
}

/**
 * @returns {{ columns: {label: string, money?: boolean, number?: boolean}[], rows: any[][], total: any[]|null, note?: string }}
 */
export function buildReport(kind, { transactions = [], expenses = [], openDebts = [], range }) {
  const inRange = (t) => t.createdAt >= range.from && t.createdAt < range.to

  if (kind === 'barang') {
    const byProduct = new Map()
    for (const trx of counted(transactions).filter(inRange)) {
      for (const item of trx.items) {
        const key = item.productId ?? item.name
        const row = byProduct.get(key) ?? { name: item.name, unit: item.unit ?? '', qty: 0, revenue: 0, cost: 0 }
        row.qty += item.qty
        row.revenue += item.price * item.qty
        row.cost += (item.cost || 0) * item.qty
        byProduct.set(key, row)
      }
    }
    const list = [...byProduct.values()].sort((a, b) => b.revenue - a.revenue)
    const sum = (f) => list.reduce((s, r) => s + f(r), 0)
    return {
      columns: [{ label: 'Barang' }, { label: 'Terjual', number: true }, { label: 'Omzet', money: true }, { label: 'Modal', money: true }, { label: 'Laba kotor', money: true }],
      rows: list.map((r) => [r.name, `${formatNumber(r.qty)} ${r.unit}`.trim(), r.revenue, r.cost, r.revenue - r.cost]),
      total: ['Total', `${formatNumber(sum((r) => r.qty))} barang`, sum((r) => r.revenue), sum((r) => r.cost), sum((r) => r.revenue - r.cost)],
    }
  }

  if (kind === 'laba') {
    // Per hari, atau per bulan bila rentangnya lebih dari 62 hari.
    const monthly = range.to - range.from > 62 * DAY
    const keyOf = (time) => (monthly ? dayKey(time).slice(0, 7) : dayKey(time))
    const label = (time) => (monthly ? new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(time)) : formatDateShort(time))
    const groups = new Map()
    const ensure = (time) => {
      const key = keyOf(time)
      if (!groups.has(key)) groups.set(key, { time, revenue: 0, cost: 0, expenses: [] })
      return groups.get(key)
    }
    for (const trx of counted(transactions).filter(inRange)) {
      const g = ensure(trx.createdAt)
      g.revenue += trx.total
      g.cost += trx.cost || 0
    }
    for (const e of expenses.filter(inRange)) ensure(e.createdAt).expenses.push(e)
    const rows = [...groups.values()].sort((a, b) => a.time - b.time).map((g) => {
      const gross = g.revenue - g.cost
      const { operational, netProfit } = profitAfterExpenses(g.expenses, gross)
      return [label(g.time), g.revenue, g.cost, gross, operational, netProfit]
    })
    const col = (i) => rows.reduce((s, r) => s + r[i], 0)
    return {
      columns: [{ label: monthly ? 'Bulan' : 'Tanggal' }, { label: 'Omzet', money: true }, { label: 'Modal', money: true }, { label: 'Laba kotor', money: true }, { label: 'Biaya', money: true }, { label: 'Laba bersih', money: true }],
      rows,
      total: ['Total', col(1), col(2), col(3), col(4), col(5)],
      note: 'Biaya tidak termasuk belanja stok, karena modal barang sudah dihitung di kolom Modal.',
    }
  }

  if (kind === 'pengeluaran') {
    const list = expenses.filter(inRange).sort((a, b) => a.createdAt - b.createdAt)
    return {
      columns: [{ label: 'Waktu' }, { label: 'Keterangan', wrap: true }, { label: 'Jenis' }, { label: 'Nominal', money: true }],
      rows: list.map((e) => [formatDateTime(e.createdAt), e.note, EXPENSE_CATEGORIES[e.category]?.label ?? 'Lainnya', e.amount]),
      total: ['Total', `${formatNumber(list.length)} catatan`, '', list.reduce((s, e) => s + e.amount, 0)],
    }
  }

  if (kind === 'utang') {
    const byCustomer = new Map()
    for (const trx of openDebts.filter((t) => t.status === 'utang')) {
      const key = trx.customer.trim().toLowerCase()
      const row = byCustomer.get(key) ?? { name: trx.customer.trim(), count: 0, total: 0, oldest: trx.createdAt }
      row.count += 1
      row.total += remainingOf(trx)
      row.oldest = Math.min(row.oldest, trx.createdAt)
      byCustomer.set(key, row)
    }
    const list = [...byCustomer.values()].filter((r) => r.total > 0).sort((a, b) => b.total - a.total)
    return {
      columns: [{ label: 'Pelanggan' }, { label: 'Struk', number: true }, { label: 'Sejak' }, { label: 'Sisa utang', money: true }],
      rows: list.map((r) => [r.name, r.count, formatDateShort(r.oldest), r.total]),
      total: ['Total', list.reduce((s, r) => s + r.count, 0), '', list.reduce((s, r) => s + r.total, 0)],
      note: 'Semua utang yang belum lunas, tidak tergantung periode.',
    }
  }

  // Penjualan: satu baris per struk.
  const list = transactions.filter(inRange).sort((a, b) => a.createdAt - b.createdAt)
  const valid = counted(list)
  return {
    columns: [{ label: 'Struk' }, { label: 'Waktu' }, { label: 'Barang', wrap: true }, { label: 'Bayar' }, { label: 'Total', money: true }],
    rows: list.map((t) => [
      receiptNumber(t),
      formatDateTime(t.createdAt),
      t.items.map((i) => `${formatNumber(i.qty)} ${i.name}`).join(', '),
      t.status === 'batal' ? 'Dibatalkan' : `${PAYMENT_METHODS[t.method] ?? t.method}${t.status === 'utang' ? ' (belum lunas)' : ''}`,
      t.status === 'batal' ? 0 : t.total,
    ]),
    total: ['Total', `${formatNumber(valid.length)} transaksi`, '', '', valid.reduce((s, t) => s + t.total, 0)],
  }
}
