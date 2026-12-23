/**
 * Mengenali nominal uang kertas rupiah dari warnanya, tanpa AI dan tanpa server.
 *
 * Setiap pecahan rupiah punya warna dasar yang berbeda: Rp100.000 merah,
 * Rp50.000 biru, Rp20.000 hijau, Rp10.000 ungu, Rp5.000 cokelat, dan
 * Rp2.000 abu-abu. Kamera mengambil potongan tengah gambar, warnanya diringkas
 * menjadi histogram rona (hue), lalu dibandingkan dengan profil setiap pecahan
 * (klasifikasi tetangga terdekat).
 *
 * Profil bawaan dibuat dari warna dasar tiap pecahan. Karena cahaya warung
 * berbeda-beda, pemilik bisa "mengajari kamera" dengan menunjukkan uangnya
 * sendiri satu kali; profil hasil ajaran menggantikan profil bawaan.
 *
 * Ini pengenal warna, bukan pengenal gambar, jadi tidak bisa membedakan uang palsu.
 */

export const HUE_BINS = 18
const SAT_MIN = 0.16 // piksel yang lebih pucat dari ini dianggap tidak berwarna

/** RGB (0 sampai 255) ke HSV: h 0 sampai 360, s dan v 0 sampai 1. */
export function rgbToHsv(r, g, b) {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max ? d / max : 0, v: max }
}

/**
 * Meringkas piksel (RGBA, seperti ImageData.data) menjadi ciri warna.
 * @returns {{ hist: number[], colorful: number, sat: number, val: number, texture: number }}
 */
export function extractFeatures(data) {
  const hist = new Array(HUE_BINS).fill(0)
  let colorful = 0
  let satSum = 0
  let valSum = 0
  let lumSum = 0
  let lumSq = 0
  const pixels = data.length / 4
  for (let i = 0; i < data.length; i += 4) {
    const { h, s, v } = rgbToHsv(data[i], data[i + 1], data[i + 2])
    satSum += s
    valSum += v
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    lumSum += lum
    lumSq += lum * lum
    if (s >= SAT_MIN && v >= 0.15) {
      // Piksel yang lebih jenuh memberi bobot lebih besar.
      hist[Math.floor(h / (360 / HUE_BINS)) % HUE_BINS] += s
      colorful += 1
    }
  }
  const total = hist.reduce((a, b) => a + b, 0) || 1
  const mean = lumSum / pixels
  return {
    hist: hist.map((x) => x / total),
    colorful: colorful / pixels,
    sat: satSum / pixels,
    val: valSum / pixels,
    // Simpangan baku kecerahan: uang punya gambar dan tulisan, meja polos tidak.
    texture: Math.sqrt(Math.max(0, lumSq / pixels - mean * mean)) / 255,
  }
}

/** Histogram rona tiruan berbentuk lonceng di sekitar `center` derajat, untuk profil bawaan. */
function bell(center, width = 22) {
  const hist = new Array(HUE_BINS).fill(0)
  for (let i = 0; i < HUE_BINS; i++) {
    const binCenter = (i + 0.5) * (360 / HUE_BINS)
    let diff = Math.abs(binCenter - center)
    diff = Math.min(diff, 360 - diff)
    hist[i] = Math.exp(-(diff * diff) / (2 * width * width))
  }
  const total = hist.reduce((a, b) => a + b, 0)
  return hist.map((x) => x / total)
}

/** Profil bawaan uang kertas emisi 2016 dan 2022. */
export const DEFAULT_PROFILES = {
  100000: { hist: bell(352), sat: 0.42, val: 0.72, colorful: 0.8 },
  50000: { hist: bell(205), sat: 0.4, val: 0.66, colorful: 0.75 },
  20000: { hist: bell(130, 26), sat: 0.36, val: 0.62, colorful: 0.7 },
  10000: { hist: bell(285), sat: 0.32, val: 0.6, colorful: 0.65 },
  5000: { hist: bell(32, 18), sat: 0.38, val: 0.5, colorful: 0.7 },
  2000: { hist: bell(210, 60), sat: 0.1, val: 0.62, colorful: 0.2 },
}

export const NOTE_VALUES = [100000, 50000, 20000, 10000, 5000, 2000, 1000]

/** Jarak dua ciri warna: makin kecil makin mirip. */
export function featureDistance(a, b) {
  let hist = 0
  // Jarak histogram melingkar: rona tetangga dihitung setengah supaya pergeseran cahaya tidak fatal.
  for (let i = 0; i < HUE_BINS; i++) {
    const left = (i + HUE_BINS - 1) % HUE_BINS
    const right = (i + 1) % HUE_BINS
    const smoothA = a.hist[i] * 0.5 + (a.hist[left] + a.hist[right]) * 0.25
    const smoothB = b.hist[i] * 0.5 + (b.hist[left] + b.hist[right]) * 0.25
    hist += Math.abs(smoothA - smoothB)
  }
  const colorWeight = Math.min(a.colorful, b.colorful) // histogram kurang berarti untuk uang abu-abu
  return hist * colorWeight * 1.5 + Math.abs(a.sat - b.sat) * 2 + Math.abs(a.val - b.val) * 0.8 + Math.abs(a.colorful - b.colorful) * 1.2
}

/**
 * @param {object} features hasil extractFeatures
 * @param {object} profiles { nominal: profil }
 * @returns {{ value: number, distance: number, margin: number } | null} null bila tidak ada uang
 */
export function classifyNote(features, profiles = DEFAULT_PROFILES) {
  if (features.texture < 0.035) return null // bidang polos: belum ada uang di depan kamera
  const ranked = Object.entries(profiles)
    .map(([value, profile]) => ({ value: Number(value), distance: featureDistance(features, profile) }))
    .sort((x, y) => x.distance - y.distance)
  if (!ranked.length) return null
  const [best, second] = ranked
  return { value: best.value, distance: best.distance, margin: second ? second.distance - best.distance : 1 }
}

/** Hasil dianggap yakin bila cukup dekat dan cukup jauh dari pecahan kedua. */
export const isConfident = (result) => Boolean(result) && result.distance < 1.1 && result.margin > 0.12

/** Rata-rata beberapa ciri, dipakai saat mengajari kamera. */
export function averageFeatures(list) {
  const n = list.length
  const hist = new Array(HUE_BINS).fill(0)
  for (const f of list) f.hist.forEach((x, i) => (hist[i] += x / n))
  const mean = (key) => list.reduce((s, f) => s + f[key], 0) / n
  return { hist, sat: mean('sat'), val: mean('val'), colorful: mean('colorful') }
}

/**
 * Penghitung uang: hanya menambah satu lembar setelah hasil yang sama muncul
 * beberapa kali berturut-turut, lalu menunggu uang ditarik (atau berganti)
 * sebelum menghitung lembar berikutnya. Mencegah satu lembar terhitung dua kali.
 */
export function createNoteCounter({ stableFrames = 3 } = {}) {
  let candidate = null
  let streak = 0
  let locked = null // nominal yang baru saja dihitung, sampai uangnya ditarik
  let emptyStreak = 0
  return function feed(result) {
    const value = isConfident(result) ? result.value : null
    if (value === null) {
      emptyStreak += 1
      if (emptyStreak >= 2) locked = null
      candidate = null
      streak = 0
      return null
    }
    emptyStreak = 0
    if (value === locked) return null
    if (value === candidate) streak += 1
    else {
      candidate = value
      streak = 1
    }
    if (streak >= stableFrames) {
      locked = value
      candidate = null
      streak = 0
      return value
    }
    return null
  }
}
