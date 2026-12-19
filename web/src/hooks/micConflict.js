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
/**
 * HP dan tablet. Di Chrome Android, membuka mikrofon untuk spektrum saat
 * pengenal suara berjalan membuat pengenal hanya menerima hening tanpa galat,
 * jadi di perangkat ini spektrum selalu memakai mode tiruan.
 */
export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false
  if (navigator.userAgentData?.mobile) return true
  if (/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent ?? '')) return true
  // Tablet Android dengan "Situs desktop" mengaku sebagai komputer. Layar sentuh
  // tanpa mouse tetap dianggap HP atau tablet.
  return isTouchOnly()
}

function isTouchOnly() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return (navigator.maxTouchPoints ?? 0) > 0 && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches
}

/**
 * Chrome di tablet sering menyalakan "Situs desktop": halaman dibuat selebar
 * layar komputer lalu diperbesar, sehingga isi terpotong di kanan. Terdeteksi
 * dari layar sentuh yang lebar halamannya melebihi lebar layar.
 */
export function isDesktopSiteOnTouch() {
  if (typeof window === 'undefined' || typeof screen === 'undefined') return false
  if (!isTouchOnly()) return false
  if (/Android|Mobi/i.test(navigator.userAgent ?? '')) return false
  return document.documentElement.clientWidth > screen.width + 40
}

export const prefersSynthetic = () => {
  if (isMobileDevice()) return true
  try {
    return localStorage.getItem(STORAGE_KEY) === 'tiruan'
  } catch {
    return false
  }
}


/**
 * Browser di dalam aplikasi lain (WebView Android, misalnya saat tautan dibuka
 * dari WhatsApp atau aplikasi chat). Pengenal suara di sini sering tidak
 * menerima suara sama sekali, jadi pengguna diarahkan membuka di Chrome.
 */
export function isInAppBrowser() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent ?? ''
  return /; wv\)/.test(ua) || /(FBAN|FBAV|Instagram|Line\/|WhatsApp|GSA\/)/.test(ua)
}
