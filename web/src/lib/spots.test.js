import { describe, it, expect } from 'vitest'
import { distanceMeters, clusterSales, bestSchedule, slotOf, nameFor, renamePlace } from './spots.js'

const base = new Date(2026, 11, 10).getTime()
const at = (day, hour, lat, lng, total) => ({
  createdAt: base + day * 86_400_000 + hour * 3_600_000,
  total,
  status: 'lunas',
  location: { lat, lng },
})

describe('peta jualan', () => {
  it('menghitung jarak dalam meter', () => {
    // 0,001 derajat lintang kira-kira 111 meter
    expect(distanceMeters({ lat: -6.9, lng: 107.6 }, { lat: -6.901, lng: 107.6 })).toBeGreaterThan(105)
    expect(distanceMeters({ lat: -6.9, lng: 107.6 }, { lat: -6.901, lng: 107.6 })).toBeLessThan(117)
  })

  it('mengelompokkan transaksi yang berdekatan', () => {
    const spots = clusterSales([
      at(0, 7, -6.9147, 107.6098, 10000),
      at(0, 8, -6.9149, 107.6099, 15000),
      at(1, 7, -6.9146, 107.6097, 12000),
      at(0, 12, -6.9025, 107.6187, 50000),
      { createdAt: base, total: 9000, status: 'lunas' }, // tanpa lokasi
      { ...at(0, 7, -6.9147, 107.6098, 99000), status: 'batal' },
    ])
    expect(spots).toHaveLength(2)
    expect(spots[0].revenue).toBe(50000)
    expect(spots[1].count).toBe(3)
    expect(spots[1].days).toBe(2)
    expect(spots[1].perSlot.pagi).toBe(18500)
  })

  it('menyarankan titik terbaik untuk tiap sesi', () => {
    const spots = clusterSales([
      at(0, 7, -6.9147, 107.6098, 10000),
      at(1, 7, -6.9147, 107.6098, 10000),
      at(0, 7, -6.93, 107.63, 30000),
      at(1, 7, -6.93, 107.63, 30000),
      at(0, 12, -6.9025, 107.6187, 50000),
    ])
    const schedule = bestSchedule(spots)
    const pagi = schedule.find((s) => s.slot.key === 'pagi')
    expect(pagi.perDay).toBe(30000)
    // Titik siang baru didatangi sekali, belum dijadikan saran.
    expect(schedule.find((s) => s.slot.key === 'siang').spot).toBeNull()
  })

  it('membagi jam ke sesi', () => {
    expect(slotOf(6)).toBe('pagi')
    expect(slotOf(12)).toBe('siang')
    expect(slotOf(16)).toBe('sore')
    expect(slotOf(21)).toBe('malam')
  })
})

describe('nama tempat', () => {
  it('tetap ditemukan walau pusat titik bergeser sedikit', () => {
    let named = renamePlace([], { lat: -6.9147, lng: 107.6098 }, 'Depan SD')
    expect(nameFor({ lat: -6.9150, lng: 107.6101 }, named)).toBe('Depan SD')
    expect(nameFor({ lat: -6.93, lng: 107.63 }, named)).toBeNull()
    named = renamePlace(named, { lat: -6.9149, lng: 107.6099 }, 'Gerbang SD')
    expect(named).toHaveLength(1)
    expect(nameFor({ lat: -6.9147, lng: 107.6098 }, named)).toBe('Gerbang SD')
    expect(renamePlace(named, { lat: -6.9147, lng: 107.6098 }, '')).toHaveLength(0)
  })
})
