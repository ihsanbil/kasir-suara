/**
 * Sebagian HP Android hanya mengizinkan satu pengguna mikrofon. Kalau pengenal
 * suara gagal karena mikrofon dipakai spektrum suara, perangkat ini diingat
 * supaya berikutnya spektrum memakai mode tiruan.
 */
const STORAGE_KEY = 'kasir-suara-spektrum'

/** Ingat bahwa perangkat ini bentrok saat mikrofon dipakai dua kali. */
export function rememberMicConflict() {
  try {
    localStorage.setItem(STORAGE_KEY, 'tiruan')
  } catch {
    /* penyimpanan penuh atau dimatikan, tidak apa-apa */
  }
}
export const prefersSynthetic = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'tiruan'
  } catch {
    return false
  }
}

