/**
 * Cadangan data. Karena data hanya ada di perangkat, pengguna perlu cara
 * menyimpan salinan (misalnya sebelum ganti HP).
 */
import { db } from '../db/database.js'
import { formatDateTime } from '../lib/format.js'

const BACKUP_VERSION = 2
const TABLES = ['products', 'transactions', 'stockMoves', 'settings', 'expenses', 'closings']
// Cadangan versi 1 belum punya buku kas; tabel itu dianggap kosong.
const OPTIONAL = new Set(['expenses', 'closings'])

export async function exportBackup() {
  const data = {}
  for (const table of TABLES) data[table] = await db.table(table).toArray()
  return { app: 'kasir-suara', version: BACKUP_VERSION, exportedAt: Date.now(), data }
}

/** Mengganti seluruh data dengan isi file cadangan. Diperiksa dulu sebelum menimpa. */
export async function importBackup(json) {
  if (json?.app !== 'kasir-suara' || typeof json.data !== 'object') {
    throw new Error('File ini bukan cadangan Kasir Suara.')
  }
  for (const table of TABLES) {
    if (OPTIONAL.has(table) && json.data[table] === undefined) json.data[table] = []
    if (!Array.isArray(json.data[table])) throw new Error(`Bagian "${table}" di file cadangan rusak.`)
  }
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const table of TABLES) {
      await db.table(table).clear()
      await db.table(table).bulkAdd(json.data[table])
    }
  })
}

export async function clearAllData() {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const table of ['products', 'transactions', 'stockMoves', 'expenses', 'closings']) await db.table(table).clear()
    // Mulai dari awal lagi: langkah kenalan muncul kembali, pengaturan lain tetap.
    await db.settings.delete('onboarded')
    await db.settings.delete('setupDone')
  })
}

/** Satu sel CSV: diberi kutip bila berisi koma, kutip, atau baris baru. */
function csvCell(value) {
  const text = String(value ?? '')
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Transaksi sebagai CSV, satu baris per barang, siap dibuka di Excel atau Google Sheets. */
export function transactionsToCsv(transactions) {
  const header = ['No struk', 'Waktu', 'Status', 'Metode', 'Pelanggan', 'Barang', 'Jumlah', 'Harga', 'Subtotal', 'Total struk']
  const lines = [header.map(csvCell).join(',')]
  for (const trx of transactions) {
    for (const item of trx.items) {
      lines.push(
        [trx.id, formatDateTime(trx.createdAt), trx.status, trx.method, trx.customer, item.name, item.qty, item.price, item.price * item.qty, trx.total]
          .map(csvCell)
          .join(','),
      )
    }
  }
  return lines.join('\n')
}

/** Memicu unduhan file dari browser. */
export function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
