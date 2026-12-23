import { describe, it, expect } from 'vitest'
import { rgbToHsv, extractFeatures, classifyNote, createNoteCounter, averageFeatures, DEFAULT_PROFILES } from './moneyVision.js'

/** Gambar tiruan: warna dasar uang dengan bintik gelap dan terang seperti cetakan. */
function fakeNote([r, g, b], seed = 1) {
  let x = seed
  const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647)
  const data = new Uint8ClampedArray(64 * 32 * 4)
  for (let i = 0; i < data.length; i += 4) {
    const shade = 0.65 + rand() * 0.55 // cetakan membuat kecerahan naik turun
    data[i] = Math.min(255, r * shade)
    data[i + 1] = Math.min(255, g * shade)
    data[i + 2] = Math.min(255, b * shade)
    data[i + 3] = 255
  }
  return data
}

const flat = (color) => {
  const data = new Uint8ClampedArray(64 * 32 * 4)
  for (let i = 0; i < data.length; i += 4) data.set([...color, 255], i)
  return data
}

describe('pengenal warna uang', () => {
  it('mengubah RGB ke HSV', () => {
    expect(rgbToHsv(255, 0, 0)).toEqual({ h: 0, s: 1, v: 1 })
    expect(Math.round(rgbToHsv(0, 0, 255).h)).toBe(240)
    expect(rgbToHsv(128, 128, 128).s).toBe(0)
  })

  const cases = [
    [100000, [214, 110, 120]],
    [50000, [90, 140, 190]],
    [20000, [110, 165, 120]],
    [10000, [150, 110, 175]],
    [5000, [140, 105, 70]],
    [2000, [150, 152, 158]],
  ]
  it.each(cases)('mengenali Rp%i dari warnanya', (value, color) => {
    const result = classifyNote(extractFeatures(fakeNote(color, value)))
    expect(result.value).toBe(value)
  })

  it('tidak mengenali apa pun pada bidang polos', () => {
    expect(classifyNote(extractFeatures(flat([200, 190, 180])))).toBeNull()
  })

  it('profil hasil ajaran menggantikan profil bawaan', () => {
    // Di bawah lampu kuning, Rp50.000 tampak kehijauan.
    const yellowLight = [100, 160, 150]
    const taught = { ...DEFAULT_PROFILES, 50000: averageFeatures([1, 2, 3].map((s) => extractFeatures(fakeNote(yellowLight, s)))) }
    expect(classifyNote(extractFeatures(fakeNote(yellowLight, 9)), taught).value).toBe(50000)
  })

  it('menghitung satu lembar sekali saja', () => {
    const feed = createNoteCounter({ stableFrames: 3 })
    const note = { value: 50000, distance: 0.3, margin: 0.5 }
    const counted = [note, note, note, note, note, note].map(feed).filter(Boolean)
    expect(counted).toEqual([50000])
    // Uang ditarik, lalu lembar yang sama ditunjukkan lagi.
    feed(null)
    feed(null)
    expect([note, note, note].map(feed).filter(Boolean)).toEqual([50000])
  })

  it('mengabaikan hasil yang ragu', () => {
    const feed = createNoteCounter({ stableFrames: 2 })
    const unsure = { value: 20000, distance: 0.9, margin: 0.02 }
    expect([unsure, unsure, unsure].map(feed).filter(Boolean)).toEqual([])
  })
})
