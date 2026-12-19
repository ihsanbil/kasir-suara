/**
 * Nomor WhatsApp dan jatuh tempo utang per pelanggan, disimpan di pengaturan
 * dengan kunci nama pelanggan (huruf kecil), sama seperti Buku utang mengelompokkan.
 */
import { db } from '../db/database.js'
import { mergeContact, normalizePhone } from '../lib/debtReminder.js'
import { dayKey } from '../lib/format.js'

const KEY = 'debtContacts'
const keyOf = (name) => String(name ?? '').trim().toLowerCase()

async function load() {
  const row = await db.settings.get(KEY)
  return row?.value && typeof row.value === 'object' ? row.value : {}
}
const save = (value) => db.settings.put({ key: KEY, value })

/** Dipanggil saat transaksi utang disimpan. */
export async function recordDebtContact(name, { phone, due, days }) {
  const key = keyOf(name)
  if (!key) return
  const all = await load()
  // Jatuh tempo lama hanya dipakai bila pelanggan masih punya utang yang belum lunas.
  const open = await db.transactions.where('status').equals('utang').toArray()
  const stillOwes = open.some((trx) => keyOf(trx.customer) === key)
  const existing = all[key] ?? {}
  const base = stillOwes ? existing : { phone: existing.phone }
  await save({ ...all, [key]: mergeContact(base, { phone, due, days }) })
}

/** Mengubah nomor atau tanggal jatuh tempo dari Buku utang. */
export async function updateDebtContact(key, changes) {
  const all = await load()
  const next = { ...(all[key] ?? {}) }
  if ('phone' in changes) next.phone = normalizePhone(changes.phone)
  if ('name' in changes) next.name = String(changes.name ?? '').trim()
  if ('note' in changes) next.note = String(changes.note ?? '').trim()
  if ('due' in changes) {
    next.due = changes.due || null
    next.remindedOn = null
  }
  await save({ ...all, [key]: next })
}

/** Menandai sudah diingatkan hari ini, supaya pengingat tidak muncul dua kali. */
export async function markReminded(key) {
  const all = await load()
  await save({ ...all, [key]: { ...(all[key] ?? {}), remindedOn: dayKey(new Date()) } })
}

/** Utang lunas: jatuh tempo dihapus, nomor disimpan untuk lain kali. */
export async function clearDue(key) {
  const all = await load()
  if (!all[key]) return
  await save({ ...all, [key]: { ...all[key], due: null, remindedOn: null } })
}

export { keyOf as contactKey }

/** Menghapus data pelanggan (nomor, catatan). Riwayat transaksinya tidak ikut terhapus. */
export async function removeContact(key) {
  const all = await load()
  if (!all[key]) return
  const next = { ...all }
  delete next[key]
  await save(next)
}
