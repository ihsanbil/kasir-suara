/** Format angka dan tanggal untuk tampilan. */

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const numberFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })

/** 24500 -> "Rp24.500" (spasi tak terputus dari Intl dibuang supaya rapat di struk). */
export function rupiah(amount) {
  return rupiahFormatter.format(Math.round(amount || 0)).replace(/\s/g, '')
}

/** Ringkas untuk sumbu grafik: 1.250.000 -> "1,3 jt", 45.000 -> "45 rb". */
export function rupiahShort(amount) {
  if (amount >= 1_000_000) return `${numberFormatter.format(Math.round(amount / 100_000) / 10)} jt`
  if (amount >= 1000) return `${numberFormatter.format(Math.round(amount / 1000))} rb`
  return numberFormatter.format(amount)
}

export function formatNumber(n) {
  return numberFormatter.format(n || 0)
}

const dateTime = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
const timeOnly = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' })
const dayShort = new Intl.DateTimeFormat('id-ID', { weekday: 'short' })
const dateLong = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const dateShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' })

export const formatDateTime = (d) => dateTime.format(new Date(d))
export const formatTime = (d) => timeOnly.format(new Date(d))
export const formatDayShort = (d) => dayShort.format(new Date(d))
export const formatDateLong = (d) => dateLong.format(new Date(d))
export const formatDateShort = (d) => dateShort.format(new Date(d))

/** Awal hari (00.00) dalam zona waktu perangkat. */
export function startOfDay(d = new Date()) {
  const date = new Date(d)
  date.setHours(0, 0, 0, 0)
  return date
}

/** Kunci tanggal "YYYY-MM-DD" lokal, untuk mengelompokkan transaksi per hari. */
export function dayKey(d) {
  const date = new Date(d)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Nomor struk pendek dan mudah dibaca: tanggal + urutan, misalnya "1912-007". */
export function receiptNumber(transaction) {
  const date = new Date(transaction.createdAt)
  const pad = (n, len = 2) => String(n).padStart(len, '0')
  return `${pad(date.getDate())}${pad(date.getMonth() + 1)}-${pad(transaction.id ?? 0, 3)}`
}
