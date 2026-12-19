/**
 * Peta jualan keliling: mengelompokkan transaksi menurut tempat terjadinya,
 * lalu mencari tempat dan jam yang paling menguntungkan.
 *
 * Pengelompokan memakai cara sederhana: setiap transaksi masuk ke kelompok
 * terdekat yang pusatnya kurang dari RADIUS meter; kalau tidak ada, ia
 * membuka kelompok baru. Pusat kelompok bergeser ke rata-rata anggotanya.
 */
import { dayKey } from './format.js'

export const RADIUS_METERS = 150

/** Sesi waktu jualan dalam sehari. */
export const SLOTS = [
  { key: 'pagi', label: 'Pagi', from: 5, to: 10 },
  { key: 'siang', label: 'Siang', from: 10, to: 14 },
  { key: 'sore', label: 'Sore', from: 14, to: 18 },
  { key: 'malam', label: 'Malam', from: 18, to: 24 },
]

export const slotOf = (hour) => SLOTS.find((slot) => hour >= slot.from && hour < slot.to)?.key ?? 'pagi'

/** Jarak dua titik di permukaan bumi dalam meter (rumus haversine). */
export function distanceMeters(a, b) {
  const R = 6_371_000
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Kunci untuk membedakan titik di daftar: koordinat dibulatkan sekitar 100 meter. */
export const spotKey = (center) => `${center.lat.toFixed(3)},${center.lng.toFixed(3)}`

/**
 * Nama tempat disimpan bersama koordinatnya. Pusat kelompok bisa bergeser sedikit
 * saat transaksi bertambah, jadi nama dicari dari tempat bernama terdekat dalam radius.
 * @param {{lat:number,lng:number,name:string}[]} named
 */
export function nameFor(center, named = [], radius = RADIUS_METERS) {
  let best = null
  let bestDistance = radius
  for (const place of named) {
    const distance = distanceMeters(center, place)
    if (distance <= bestDistance) {
      best = place
      bestDistance = distance
    }
  }
  return best?.name ?? null
}

/** Memberi atau mengganti nama tempat di sekitar `center`. Nama kosong menghapus. */
export function renamePlace(named = [], center, name, radius = RADIUS_METERS) {
  const rest = named.filter((place) => distanceMeters(center, place) > radius)
  return name ? [...rest, { lat: center.lat, lng: center.lng, name }] : rest
}

/**
 * @param {object[]} transactions transaksi (yang tanpa lokasi atau batal diabaikan)
 * @returns {object[]} titik jualan, diurutkan dari omzet terbesar
 */
export function clusterSales(transactions, radius = RADIUS_METERS) {
  const clusters = []
  const located = transactions
    .filter((t) => t.status !== 'batal' && t.location && Number.isFinite(t.location.lat) && Number.isFinite(t.location.lng))
    .sort((a, b) => a.createdAt - b.createdAt)

  for (const trx of located) {
    let best = null
    let bestDistance = Infinity
    for (const cluster of clusters) {
      const distance = distanceMeters(cluster.center, trx.location)
      if (distance < radius && distance < bestDistance) {
        best = cluster
        bestDistance = distance
      }
    }
    if (!best) {
      best = { center: { ...trx.location }, sumLat: 0, sumLng: 0, members: [] }
      clusters.push(best)
    }
    best.members.push(trx)
    best.sumLat += trx.location.lat
    best.sumLng += trx.location.lng
    best.center = { lat: best.sumLat / best.members.length, lng: best.sumLng / best.members.length }
  }

  return clusters
    .map(({ center, members }) => {
      const revenue = members.reduce((s, t) => s + t.total, 0)
      const hours = new Array(24).fill(0)
      const slotRevenue = Object.fromEntries(SLOTS.map((s) => [s.key, 0]))
      const slotDays = Object.fromEntries(SLOTS.map((s) => [s.key, new Set()]))
      const days = new Set()
      for (const trx of members) {
        const hour = new Date(trx.createdAt).getHours()
        hours[hour] += trx.total
        slotRevenue[slotOf(hour)] += trx.total
        slotDays[slotOf(hour)].add(dayKey(trx.createdAt))
        days.add(dayKey(trx.createdAt))
      }
      const bestHours = hours
        .map((value, hour) => ({ hour, value }))
        .filter((h) => h.value > 0)
        .sort((a, b) => b.value - a.value)
        .slice(0, 3)
        .map((h) => h.hour)
        .sort((a, b) => a - b)
      // Omzet rata-rata per hari mangkal di sesi itu: adil untuk tempat yang jarang didatangi.
      const perSlot = Object.fromEntries(SLOTS.map((s) => [s.key, slotDays[s.key].size ? Math.round(slotRevenue[s.key] / slotDays[s.key].size) : 0]))
      return {
        key: spotKey(center),
        center,
        count: members.length,
        revenue,
        average: Math.round(revenue / members.length),
        days: days.size,
        perDay: Math.round(revenue / days.size),
        bestHours,
        perSlot,
      }
    })
    .sort((a, b) => b.revenue - a.revenue)
}

/**
 * Jadwal mangkal terbaik: untuk tiap sesi, titik dengan omzet rata-rata per hari tertinggi.
 * Titik yang baru didatangi sekali tidak dijadikan saran.
 */
export function bestSchedule(spots, minDays = 2) {
  return SLOTS.map((slot) => {
    const candidates = spots.filter((spot) => spot.perSlot[slot.key] > 0 && spot.days >= minDays)
    const best = candidates.sort((a, b) => b.perSlot[slot.key] - a.perSlot[slot.key])[0]
    return { slot, spot: best ?? null, perDay: best ? best.perSlot[slot.key] : 0 }
  })
}
