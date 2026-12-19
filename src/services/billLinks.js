/**
 * Tautan tagihan online untuk cicilan utang.
 *
 * Pemilik menyimpan ringkasan utang pelanggan di akunnya (tabel bill_links)
 * dengan token acak yang tidak bisa ditebak. Pelanggan membuka /tagihan?t=token
 * tanpa akun, memilih mau bayar berapa, membayar lewat QRIS, lalu menekan
 * "Saya sudah bayar". Laporan itu masuk ke bill_claims dan menunggu pemilik
 * menekan Terima atau Tolak, karena web tidak bisa memastikan uang QRIS masuk.
 */
import { db, DEFAULT_SETTINGS } from '../db/database.js'
import { billSnapshot } from '../lib/billing.js'
import { getCloudStatus, supabase } from './cloud.js'
import { customerKeyOf, recordPayment } from './debts.js'

const TOKEN_BYTES = 18

export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function snapshotFor(customerKey) {
  const [settingsRows, open] = await Promise.all([
    db.settings.bulkGet(['storeName', 'qrisPayload', 'debtContacts']),
    db.transactions.where('status').equals('utang').toArray(),
  ])
  const [storeName, qris, contacts] = settingsRows.map((r, i) => r?.value ?? DEFAULT_SETTINGS[['storeName', 'qrisPayload', 'debtContacts'][i]])
  const mine = open.filter((t) => customerKeyOf(t.customer) === customerKey)
  const history = (await db.transactions.where('method').equals('utang').toArray()).filter((t) => customerKeyOf(t.customer) === customerKey)
  const name = mine[0]?.customer?.trim() || history[0]?.customer?.trim() || ''
  return billSnapshot({ storeName, customer: name, transactions: history, qris, due: contacts?.[customerKey]?.due ?? null })
}

/**
 * Menyimpan atau memperbarui tagihan online seorang pelanggan.
 * @param {{ create?: boolean }} options create=false hanya memperbarui tautan yang sudah ada
 * @returns {Promise<string|null>} token tautan, atau null bila belum masuk akun / tidak ada tautan
 */
export async function publishBill(customerKey, { create = true } = {}) {
  const user = getCloudStatus().user
  if (!user || !customerKey) return null
  const { data: existing, error: readError } = await supabase
    .from('bill_links')
    .select('token')
    .eq('customer_key', customerKey)
    .maybeSingle()
  if (readError) throw readError
  if (!existing && !create) return null
  const token = existing?.token ?? randomToken()
  const { data, remaining } = await snapshotFor(customerKey)
  const row = { token, user_id: user.id, customer_key: customerKey, data, remaining, updated_at: new Date().toISOString() }
  const { error } = await supabase.from('bill_links').upsert(row, { onConflict: 'token' })
  if (error) throw error
  return token
}

/** Memperbarui tagihan online setelah ada pembayaran. Gagal jaringan tidak mengganggu kasir. */
export function refreshBill(customerKey) {
  return publishBill(customerKey, { create: false }).catch(() => null)
}

/** Cicilan QRIS yang dilaporkan pelanggan dan belum dicek pemilik. */
export async function fetchPendingClaims() {
  if (!getCloudStatus().user) return []
  const { data, error } = await supabase
    .from('bill_claims')
    .select('id, customer_key, amount, created_at')
    .eq('status', 'menunggu')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

async function setClaimStatus(id, status) {
  const { error } = await supabase.from('bill_claims').update({ status, resolved_at: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}

/**
 * Pemilik sudah melihat uangnya masuk: dicatat sebagai cicilan QRIS (tidak
 * masuk laci). Nomor pembayaran mengikuti laporan, jadi tidak tercatat dua kali.
 */
export async function acceptClaim(claim) {
  const result = await recordPayment(claim.customer_key, claim.amount, 'qris', {
    id: `klaim-${claim.id}`,
    at: Date.parse(claim.created_at) || Date.now(),
  })
  await setClaimStatus(claim.id, 'diterima')
  await refreshBill(claim.customer_key)
  return result
}

export async function rejectClaim(claim) {
  await setClaimStatus(claim.id, 'ditolak')
  await refreshBill(claim.customer_key)
}

/** Dipakai halaman pelanggan: membaca tagihan dengan token, tanpa akun. */
export async function loadPublicBill(token) {
  const { data, error } = await supabase.rpc('get_bill', { p_token: token })
  if (error) throw error
  return data
}

/** Dipakai halaman pelanggan: melaporkan sudah membayar. */
export async function claimPayment(token, amount) {
  const { data, error } = await supabase.rpc('claim_bill_payment', { p_token: token, p_amount: Math.round(amount) })
  if (error) throw error
  return data
}
