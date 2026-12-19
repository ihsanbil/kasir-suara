/**
 * Peran pemilik dan kasir di satu HP, tanpa server.
 *
 * Pemilik memasang PIN. Sejak itu aplikasi terbuka sebagai kasir: bisa jualan
 * dan mencatat utang, tapi laporan, harga, stok, Buku kas, dan pengaturan
 * dikunci PIN. PIN disimpan sebagai sidik SHA-256 bergaram, bukan angka aslinya.
 * Ini kunci untuk karyawan di warung, bukan pengaman data: siapa pun yang
 * memegang HP dan paham browser tetap bisa membuka penyimpanan browser.
 */

/** Halaman yang bisa dibuka kasir. Selain ini hanya untuk pemilik. */
export const KASIR_ROUTES = ['/', '/utang', '/asisten', '/lainnya']

export const isOwnerRoute = (path) => !KASIR_ROUTES.includes(path)

/** PIN 4 sampai 6 angka. */
export const validPin = (pin) => /^\d{4,6}$/.test(String(pin ?? ''))

export function randomSalt(bytes = 8) {
  const data = crypto.getRandomValues(new Uint8Array(bytes))
  return Array.from(data, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Kode cadangan untuk menghapus PIN bila pemilik lupa, misalnya "K7QM-4RZD". */
export function recoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const data = crypto.getRandomValues(new Uint8Array(8))
  const chars = Array.from(data, (b) => alphabet[b % alphabet.length]).join('')
  return `${chars.slice(0, 4)}-${chars.slice(4)}`
}

export const normalizeCode = (code) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

export async function hashSecret(secret, salt) {
  const data = new TextEncoder().encode(`${salt}:${secret}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Jeda setelah salah berkali-kali: 5 kali salah, tunggu 30 detik, lalu makin lama. */
export function lockoutMs(failures) {
  if (failures < 5) return 0
  return Math.min(5 * 60_000, 30_000 * 2 ** Math.floor((failures - 5) / 5))
}
