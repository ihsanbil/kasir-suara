/**
 * Menyusun struk sebagai baris teks berlebar tetap, seperti yang dicetak
 * printer kasir. Kertas 58 mm memuat 32 huruf per baris, kertas 80 mm 48 huruf.
 *
 * Fungsi ini murni (tanpa browser), jadi hasil yang sama dipakai untuk
 * pratinjau, dialog cetak, dan printer Bluetooth, serta mudah diuji.
 */
import { formatNumber, receiptNumber } from './format.js'

export const PAPER_WIDTHS = { 58: 32, 80: 48 }

/** Angka rupiah tanpa "Rp" supaya hemat tempat: 24500 -> "24.500". */
const money = (n) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(n || 0))

/** Teks di kiri dan kanan dalam satu baris, dipisah spasi. */
export function leftRight(left, right, width) {
  const space = width - left.length - right.length
  if (space >= 1) return left + ' '.repeat(space) + right
  // Kalau tidak muat, teks kiri dipotong supaya nominal di kanan tetap utuh.
  return left.slice(0, Math.max(0, width - right.length - 1)) + ' ' + right
}

/** Teks di tengah baris. */
export function center(text, width) {
  const clipped = text.slice(0, width)
  const pad = Math.floor((width - clipped.length) / 2)
  return ' '.repeat(pad) + clipped
}

/** Memecah teks panjang menjadi beberapa baris pada batas kata. */
export function wrap(text, width) {
  const lines = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    if (!word) continue
    if (!line) line = word
    else if (line.length + 1 + word.length <= width) line += ` ${word}`
    else {
      lines.push(line)
      line = word
    }
    while (line.length > width) {
      lines.push(line.slice(0, width))
      line = line.slice(width)
    }
  }
  if (line) lines.push(line)
  return lines
}

const pad2 = (n) => String(n).padStart(2, '0')
function dateLine(time) {
  const d = new Date(time)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}.${pad2(d.getMinutes())}`
}

/**
 * @param {object} transaction transaksi tersimpan
 * @param {{ storeName: string, paperWidth?: 58 | 80, footer?: string }} options
 * @returns {{ text: string, style?: 'title' | 'bold' }[]} baris struk beserta gayanya
 */
export function buildReceiptLines(transaction, { storeName, paperWidth = 58, footer = 'Terima kasih, semoga berkah.' }) {
  const width = PAPER_WIDTHS[paperWidth] ?? 32
  const rule = '-'.repeat(width)
  const lines = []
  const push = (text, style) => lines.push(style ? { text, style } : { text })

  for (const part of wrap(storeName, width)) push(center(part, width), 'title')
  push(center(`No. ${receiptNumber(transaction)}`, width))
  push(center(dateLine(transaction.createdAt), width))
  push(rule)

  for (const item of transaction.items) {
    for (const part of wrap(item.name, width)) push(part)
    push(leftRight(`  ${formatNumber(item.qty)} x ${money(item.price)}`, money(item.price * item.qty), width))
  }

  push(rule)
  push(leftRight('TOTAL', `Rp${money(transaction.total)}`, width), 'bold')
  if (transaction.method === 'tunai') {
    push(leftRight('Tunai', money(transaction.paid), width))
    push(leftRight('Kembali', money(transaction.change), width))
  } else if (transaction.method === 'qris') {
    push(leftRight('Dibayar', 'QRIS', width))
  } else if (transaction.method === 'utang') {
    push(leftRight('Utang a.n.', transaction.customer.slice(0, width - 11), width))
  }
  if (transaction.status === 'batal') push(center('*** STRUK DIBATALKAN ***', width), 'bold')
  push(rule)
  for (const part of wrap(footer, width)) push(center(part, width))
  return lines
}
