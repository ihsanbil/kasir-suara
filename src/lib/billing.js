/**
 * Tagihan utang lewat tautan, tanpa server.
 *
 * Pemilik warung menekan "Tagih lewat WhatsApp". Pesan berisi tautan /tagihan#...
 * yang membawa rincian utang dan, bila QRIS toko sudah dipasang, QRIS toko itu.
 * Halaman tagihan membuat QRIS dengan nominal sisa utang, jadi pelanggan bisa
 * langsung membayar dari e-wallet atau m-banking. Uang masuk ke rekening QRIS
 * pemilik seperti biasa.
 */
import { checksum, fromBase64Url, toBase64Url } from './digitalReceipt.js'
import { formatNumber } from './format.js'
import { customerLedger, remainingOf } from './debtPayments.js'

const VERSION = 1
const MAX_ROWS = 20
const MAX_DESC = 40

/** Ringkasan barang satu transaksi, misalnya "2 Es Teh, 1 Gorengan". */
export function describeItems(items) {
  const text = items.map((i) => `${formatNumber(i.qty)} ${i.name}`).join(', ')
  return text.length > MAX_DESC ? `${text.slice(0, MAX_DESC - 1)}…` : text
}

/**
 * @param {{ storeName: string, customer: string, transactions: object[], qris?: string }} bill
 */
export function encodeBill({ storeName, customer, transactions, qris = '' }) {
  const rows = [...transactions]
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-MAX_ROWS)
    .map((t) => [Math.floor(t.createdAt / 1000).toString(36), Math.round(remainingOf(t) || t.total), describeItems(t.items)])
  const json = JSON.stringify([VERSION, storeName, customer, rows, qris || ''])
  return `${toBase64Url(json)}.${checksum(json)}`
}

export function decodeBill(code) {
  const [body, mark] = String(code ?? '').replace(/^#/, '').split('.')
  if (!body) return null
  let json
  let payload
  try {
    json = fromBase64Url(body)
    payload = JSON.parse(json)
  } catch {
    return null
  }
  if (!Array.isArray(payload) || payload[0] !== VERSION || !Array.isArray(payload[3])) return null
  const [, storeName, customer, rawRows, qris] = payload
  const rows = rawRows
    .filter((r) => Array.isArray(r) && r.length === 3)
    .map(([time, amount, desc]) => ({ createdAt: parseInt(time, 36) * 1000, amount: Number(amount) || 0, desc: String(desc) }))
  return {
    storeName: String(storeName || 'Warung'),
    customer: String(customer || ''),
    rows,
    total: rows.reduce((sum, r) => sum + r.amount, 0),
    qris: typeof qris === 'string' ? qris : '',
    intact: mark === checksum(json),
  }
}

export const billUrl = (bill, origin) => `${origin}/tagihan#${encodeBill(bill)}`

/** Pesan WhatsApp yang sopan, ditulis atas nama pemilik warung. */
export function billMessage({ storeName, customer, total, url, hasQris }) {
  const greeting = customer ? `Halo ${customer},` : 'Halo,'
  const pay = hasQris ? 'Rinciannya ada di tautan ini, dan bisa dibayar atau dicicil lewat QRIS:' : 'Rinciannya ada di tautan ini:'
  return `${greeting} ini catatan belanja di ${storeName} yang belum dibayar, sisanya Rp${formatNumber(total)}. ${pay}\n${url}\n\nTerima kasih.`
}

/**
 * Nota yang dikirim ke WhatsApp. Bila transaksinya masih utang, nota ditambah
 * tautan bayar: halaman itu menampilkan QRIS dengan nominal utangnya, karena
 * tautan WhatsApp hanya bisa membawa teks, bukan gambar.
 */
export function receiptWithPayment({ text, transaction, storeName, qris = '', origin }) {
  if (transaction?.status !== 'utang') return text
  const url = billUrl({ storeName, customer: transaction.customer, transactions: [transaction], qris }, origin)
  const how = qris
    ? 'Bayar lewat QRIS (nominal sudah terisi, simpan gambarnya lalu bayar dari e-wallet atau m-banking):'
    : 'Rincian utang:'
  return `${text}\n\n${how}\n${url}`
}

/**
 * Tagihan yang disimpan online untuk tautan /tagihan?t=...: riwayat utang dan
 * cicilan seorang pelanggan. Hanya berisi yang perlu dilihat pelanggan itu:
 * nama warung, nama panggilannya, barang, tanggal, dan jumlah. Tanpa nomor HP.
 */
export function billSnapshot({ storeName, customer, transactions, qris = '', due = null }) {
  const open = transactions.filter((t) => t.status === 'utang')
  const entries = customerLedger(open, (t) => describeItems(t.items ?? []))
    .slice(-30)
    .map((e) => ({ k: e.kind, at: e.at, amount: Math.round(e.amount), desc: e.desc || '', via: e.via || '' }))
  const remaining = open.reduce((s, t) => s + remainingOf(t), 0)
  return { data: { v: 2, store: storeName || 'Warung', customer: customer || '', entries, qris: qris || '', due }, remaining }
}

export const billLinkUrl = (token, origin) => `${origin}/tagihan?t=${encodeURIComponent(token)}`

/** Nominal cepat untuk dicicil, di bawah sisa utang. */
export function quickAmounts(remaining) {
  const steps = [10000, 20000, 50000, 100000]
  const picks = steps.filter((v) => v < remaining)
  if (remaining >= 4000) picks.unshift(Math.round(remaining / 2 / 1000) * 1000)
  return [...new Set(picks)].filter((v) => v > 0 && v < remaining).sort((a, b) => a - b).slice(0, 3)
}
