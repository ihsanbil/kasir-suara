/**
 * Pembaca angka bahasa Indonesia.
 *
 * Mesin pengenal suara kadang menulis angka sebagai digit ("3", "50.000"),
 * kadang sebagai kata ("tiga", "lima puluh ribu"). Modul ini mengubah
 * keduanya menjadi bilangan.
 *
 * Fungsi utamanya, readNumber(tokens, start), membaca angka sepanjang mungkin
 * mulai dari posisi `start` dan mengembalikan { value, length }, atau null
 * jika token di posisi itu bukan angka.
 */

/** Kata satuan 1 sampai 9. */
const UNIT_WORDS = {
  nol: 0,
  kosong: 0,
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
}

/** Kata yang sudah bernilai utuh dan tidak bisa didahului satuan. */
const WHOLE_WORDS = {
  sepuluh: 10,
  sebelas: 11,
}

/** Takaran jual yang umum di warung. Dipakai sebagai pengali di akhir angka. */
const MULTIPLIER_WORDS = {
  lusin: 12,
  kodi: 20,
}

/** Bentuk "se-" dari takaran: selusin = 1 lusin. */
const SE_MULTIPLIER_WORDS = {
  selusin: 12,
  sekodi: 20,
}

/** Satu set kata yang menandakan token ini bagian dari angka. */
export const NUMBER_WORDS = new Set([
  ...Object.keys(UNIT_WORDS),
  ...Object.keys(WHOLE_WORDS),
  ...Object.keys(MULTIPLIER_WORDS),
  ...Object.keys(SE_MULTIPLIER_WORDS),
  'belas',
  'puluh',
  'ratus',
  'ribu',
  'seratus',
  'seribu',
  'juta',
  'sejuta',
  'setengah',
])

/**
 * Mengubah token digit menjadi bilangan.
 * Titik dianggap pemisah ribuan ("50.000"), koma dianggap desimal ("2,5"),
 * sesuai kebiasaan penulisan di Indonesia.
 */
export function parseDigitToken(token) {
  if (/^\d{1,3}(\.\d{3})+$/.test(token)) {
    return Number(token.replace(/\./g, ''))
  }
  if (/^\d+([.,]\d+)?$/.test(token)) {
    return Number(token.replace(',', '.'))
  }
  return null
}

/**
 * Membaca satu angka mulai dari tokens[start].
 *
 * Cara kerjanya mirip menghitung di kepala:
 * - `total` menampung bagian yang sudah "dikunci" oleh ribu atau juta.
 * - `current` menampung bagian di bawah seribu yang sedang dibangun.
 * - `lastUnit` adalah satuan terakhir yang dibaca, supaya "puluh", "belas",
 *   dan "ratus" tahu angka mana yang harus dikali.
 * - `lastType` mencegah dua angka yang berdiri sendiri digabung, misalnya
 *   "dua tiga" harus dibaca sebagai dua angka, bukan lima.
 *
 * @param {string[]} tokens
 * @param {number} start
 * @returns {{ value: number, length: number } | null}
 */
export function readNumber(tokens, start) {
  let total = 0
  let current = 0
  let lastUnit = 0
  let lastType = 'none'
  let index = start

  while (index < tokens.length) {
    const token = tokens[index]
    const digit = parseDigitToken(token)

    if (digit !== null) {
      // Digit hanya boleh berada di awal angka. "50 ribu" boleh,
      // tapi "dua 50" adalah dua angka terpisah.
      if (lastType !== 'none') break
      current = digit
      lastType = 'digit'
    } else if (token in UNIT_WORDS) {
      if (['unit', 'digit', 'whole', 'teen', 'half'].includes(lastType)) break
      lastUnit = UNIT_WORDS[token]
      current += lastUnit
      lastType = 'unit'
    } else if (token in WHOLE_WORDS) {
      if (['unit', 'digit', 'whole', 'teen', 'half'].includes(lastType)) break
      current += WHOLE_WORDS[token]
      lastType = 'whole'
    } else if (token === 'seratus') {
      // "seratus" boleh disusul satuan: "seratus dua puluh" = 120.
      if (lastType !== 'none' && lastType !== 'big') break
      current += 100
      lastType = 'hundreds'
    } else if (token === 'belas') {
      // "dua belas": satuan terakhir ditambah sepuluh.
      if (lastType !== 'unit') break
      current += 10
      lastType = 'teen'
    } else if (token === 'puluh') {
      // "dua puluh": satuan terakhir dikali sepuluh.
      if (lastType !== 'unit') break
      current += lastUnit * 9
      lastType = 'tens'
    } else if (token === 'ratus') {
      if (lastType !== 'unit') break
      current += lastUnit * 99
      lastType = 'hundreds'
    } else if (token === 'seribu' || token === 'sejuta') {
      if (lastType !== 'none' && lastType !== 'big') break
      total += token === 'seribu' ? 1000 : 1_000_000
      lastType = 'big'
    } else if (token === 'ribu' || token === 'juta') {
      const base = current
      if (base === 0) break
      total += base * (token === 'ribu' ? 1000 : 1_000_000)
      current = 0
      lastType = 'big'
    } else if (token === 'setengah') {
      // "setengah" sendirian = 0,5. "satu setengah" = 1,5.
      if (lastType === 'half' || lastType === 'big') break
      current += 0.5
      lastType = 'half'
    } else if (token in SE_MULTIPLIER_WORDS) {
      if (lastType !== 'none') break
      current = SE_MULTIPLIER_WORDS[token]
      index += 1
      lastType = 'multiplier'
      break
    } else if (token in MULTIPLIER_WORDS) {
      // "dua lusin" = 24, "setengah lusin" = 6. Takaran selalu menutup angka.
      const base = total + current
      if (base === 0) break
      total = 0
      current = base * MULTIPLIER_WORDS[token]
      index += 1
      lastType = 'multiplier'
      break
    } else {
      break
    }

    index += 1
  }

  if (lastType === 'none') return null
  return { value: total + current, length: index - start }
}

/** Mengubah seluruh teks menjadi satu angka, atau null. Dipakai di tes dan input harga. */
export function parseNumberText(text) {
  const tokens = text.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const result = readNumber(tokens, 0)
  if (!result || result.length !== tokens.length) return null
  return result.value
}
