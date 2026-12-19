/**
 * Pengingat utang jatuh tempo, sekali tap.
 *
 * Aplikasi web tidak boleh mengirim WhatsApp sendiri di latar belakang, dan
 * jalur yang otomatis penuh (WhatsApp Business API) berbayar. Jadi aplikasi
 * menyiapkan semuanya: di hari jatuh tempo pengingat muncul, satu tekan
 * membuka WhatsApp ke nomor pelanggan dengan pesan dan tautan tagihan (berisi
 * QRIS bernominal) yang sudah terisi. Pemilik tinggal menekan Kirim.
 */
import { dayKey } from './format.js'

const DAY = 86_400_000

/** Bila tanggal belum dipilih, utang jatuh tempo seminggu lagi. */
export const DEFAULT_DUE_DAYS = 7

/**
 * Menyeragamkan nomor HP Indonesia ke format internasional tanpa tanda plus,
 * misalnya "0812-3456-7890" menjadi "6281234567890". Nomor yang tidak masuk
 * akal mengembalikan string kosong.
 */
export function normalizePhone(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '')
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`
  else if (digits.startsWith('8')) digits = `62${digits}`
  if (!/^62\d{8,13}$/.test(digits)) return ''
  return digits
}

/** Nomor tersimpan ditampilkan seperti yang biasa ditulis orang: 0812 3456 7890. */
export function displayPhone(stored) {
  const digits = String(stored ?? '')
  if (!digits.startsWith('62')) return digits
  const local = `0${digits.slice(2)}`
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, '$1 $2 $3')
}

/** Tanggal jatuh tempo (YYYY-MM-DD) beberapa hari dari sekarang. */
export const dueInDays = (days, now = new Date()) => dayKey(new Date(now.getTime() + days * DAY))

/** Selisih hari antara tanggal jatuh tempo dan hari ini (positif berarti sudah lewat). */
export function daysPastDue(due, now = new Date()) {
  if (!due) return null
  const [y, m, d] = due.split('-').map(Number)
  const dueStart = new Date(y, m - 1, d).getTime()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.round((todayStart - dueStart) / DAY)
}

/**
 * Data kontak terbaru setelah pelanggan berutang lagi. Tanggal yang dipilih
 * kasir di kalender dipakai. Tanpa tanggal, jatuh tempo yang sudah ada
 * dipertahankan sampai utang dilunasi, supaya tagihan lama tidak tersembunyi.
 */
export function mergeContact(existing = {}, { phone, due, days = DEFAULT_DUE_DAYS }, now = new Date()) {
  const current = existing.due || null
  const next = due || current || dueInDays(days, now)
  return {
    phone: normalizePhone(phone) || existing.phone || '',
    due: next,
    remindedOn: next === current ? existing.remindedOn ?? null : null,
  }
}

/**
 * Pelanggan yang tagihannya jatuh tempo hari ini atau sudah lewat, dan belum
 * diingatkan hari ini. Urut dari yang paling lama lewat.
 */
export function dueDebts(groups, contacts = {}, now = new Date()) {
  const today = dayKey(now)
  return groups
    .map((group) => {
      const contact = contacts[group.key] ?? {}
      return { ...group, contact, pastDue: daysPastDue(contact.due, now) }
    })
    .filter((g) => g.pastDue !== null && g.pastDue >= 0 && g.contact.remindedOn !== today)
    .sort((a, b) => b.pastDue - a.pastDue)
}

/** Kalimat pendek tentang jatuh tempo, untuk layar dan pesan. */
export function dueLabel(pastDue) {
  if (pastDue === null || pastDue === undefined) return ''
  if (pastDue < -1) return `jatuh tempo ${-pastDue} hari lagi`
  if (pastDue === -1) return 'jatuh tempo besok'
  if (pastDue === 0) return 'jatuh tempo hari ini'
  return `lewat ${pastDue} hari dari jatuh tempo`
}

/** Pesan pengingat yang sopan, ditulis atas nama pemilik warung. */
export function reminderMessage({ storeName, customer, total, url, hasQris, pastDue }) {
  const greeting = customer ? `Halo ${customer},` : 'Halo,'
  const when = pastDue > 0 ? `sudah lewat ${pastDue} hari dari jatuh tempo` : 'jatuh tempo hari ini'
  const amount = `Rp${new Intl.NumberFormat('id-ID').format(Math.round(total))}`
  const pay = hasQris ? 'Rinciannya ada di tautan ini, dan bisa dibayar atau dicicil lewat QRIS:' : 'Rinciannya ada di tautan ini:'
  return `${greeting} ini pengingat dari ${storeName}. Sisa belanja sebesar ${amount} ${when}. ${pay}\n${url}\n\nTerima kasih.`
}

/** Tautan yang membuka WhatsApp ke nomor tertentu dengan pesan terisi. */
export function whatsappTo(phone, text) {
  const number = normalizePhone(phone)
  const base = number ? `https://wa.me/${number}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(text)}`
}
