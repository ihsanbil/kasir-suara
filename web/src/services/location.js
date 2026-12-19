/**
 * Lokasi jualan untuk pedagang keliling. Hanya aktif bila pemilik menyalakan
 * "Catat lokasi jualan" di halaman Peta jualan.
 *
 * Posisi dipantau di latar dengan akurasi rendah (hemat baterai) dan disimpan
 * di memori. Saat transaksi disimpan, posisi terakhir ikut dicatat, jadi kasir
 * tidak perlu menunggu GPS. Lokasi hanya tersimpan di perangkat ini.
 */
let watchId = null
let last = null

const FRESH_MS = 10 * 60 * 1000

export const locationSupported = () => typeof navigator !== 'undefined' && 'geolocation' in navigator

export function startTracking(onError) {
  if (!locationSupported() || watchId !== null) return
  watchId = navigator.geolocation.watchPosition(
    (position) => {
      last = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: Math.round(position.coords.accuracy),
        at: position.timestamp,
      }
    },
    (error) => onError?.(error),
    { enableHighAccuracy: false, maximumAge: 60_000, timeout: 20_000 },
  )
}

export function stopTracking() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId)
  watchId = null
  last = null
}

/** Posisi terakhir bila masih baru (10 menit) dan cukup akurat (di bawah 500 meter). */
export function currentLocation() {
  if (!last || Date.now() - last.at > FRESH_MS || last.accuracy > 500) return null
  const { lat, lng, accuracy } = last
  return { lat, lng, accuracy }
}

/** Minta posisi sekali, dipakai saat pemilik baru menyalakan fitur (sekaligus memunculkan izin). */
export function requestOnce() {
  return new Promise((resolve, reject) => {
    if (!locationSupported()) return reject(new Error('Browser ini tidak bisa membaca lokasi.'))
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 })
  })
}
