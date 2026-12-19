/**
 * Normalisasi teks hasil pengenalan suara sebelum diproses parser.
 *
 * Teks dari mesin suara tidak rapi: kadang ada tanda baca, "Rp50.000",
 * "50rb", atau "segelas". Di sini semuanya diubah menjadi daftar token
 * huruf kecil yang seragam.
 */

/** Satuan jual yang sering diucapkan. Tidak dianggap kata asing saat tidak dikenali. */
export const UNIT_WORDS = new Set([
  'bungkus', 'bks', 'gelas', 'botol', 'porsi', 'piring', 'biji', 'buah',
  'pcs', 'pc', 'cup', 'kaleng', 'dus', 'kotak', 'sachet', 'saset', 'renteng',
  'potong', 'batang', 'plastik', 'mangkok', 'mangkuk', 'cangkir', 'kilo',
  'kg', 'ons', 'liter', 'butir', 'lembar', 'pak', 'bal', 'karton', 'ikat',
])

/** Kata pengisi percakapan yang tidak membawa makna transaksi. */
export const FILLER_WORDS = new Set([
  'ya', 'yang', 'nya', 'mas', 'mbak', 'bu', 'bang', 'kak', 'dik', 'tolong',
  'minta', 'pesan', 'pesen', 'beli', 'mau', 'aku', 'saya', 'gue', 'deh',
  'dong', 'sih', 'juga', 'lagi', 'itu', 'ini', 'nih', 'aja', 'saja', 'kasih',
  'jadi', 'sekalian', 'oke', 'ok', 'yaa', 'eh', 'em', 'hmm', 'buat', 'untuk',
  'sama', 'dan', 'terus', 'lalu', 'plus', 'trus', 'serta', 'ditambah', 'tambah',
  'tambahin', 'rp', 'rupiah', 'perak', 'masukkan', 'masukin', 'tambahkan', 'catat', 'catatkan',
  'input', 'ke', 'di', 'struk', 'pesanan', 'tolong',
  // Jawa dan Sunda
  'tuku', 'tumbas', 'meser', 'sing', 'nggih', 'njih', 'nggeh', 'monggo', 'mangga', 'punten', 'atuh',
  'wae', 'bae', 'kang', 'teteh', 'akang', 'aa', 'karo', 'lan', 'ambi', 'jeung', 'sareng', 'kalih', 'pak', 'bapak', 'ibu',
])

/** Kata sambung yang memisahkan beberapa pesanan dalam satu kalimat. */
export const CONJUNCTIONS = new Set([
  'dan', 'sama', 'terus', 'trus', 'lalu', 'plus', 'serta', 'ditambah', ',',
  'karo', 'lan', 'ambi', 'kalih', // Jawa
  'jeung', 'sareng', // Sunda
])

/**
 * Akhiran singkat untuk nominal uang yang menempel ke angka: "50rb", "20k", "1jt".
 * Diubah menjadi dua token: angka dan kata "ribu" atau "juta".
 */
const MONEY_SUFFIX = /^(\d+(?:[.,]\d+)?)(rb|ribu|k|jt|juta)$/

/**
 * Mengubah kata berawalan "se-" yang berupa satuan menjadi "1 satuan".
 * "segelas" menjadi ["1", "gelas"]. Kata lain yang kebetulan berawalan "se",
 * seperti "sedap" atau "sepuluh", tidak disentuh karena sisanya bukan satuan.
 */
function splitSePrefix(token) {
  if (token.length > 3 && token.startsWith('se')) {
    const rest = token.slice(2)
    if (UNIT_WORDS.has(rest)) return ['1', rest]
  }
  if (token === 'sebuah' || token === 'sebiji') return ['1', token.slice(2)]
  return [token]
}

/**
 * @param {string} text teks mentah dari mesin suara atau ketikan
 * @returns {string[]} token yang sudah dinormalisasi
 */
export function tokenize(text) {
  const cleaned = text
    .toLowerCase()
    // "Rp50.000" atau "rp. 50.000" menjadi "50.000"
    .replace(/rp\.?\s*(?=\d)/g, '')
    // Koma yang bukan desimal adalah pemisah pesanan. Jadikan token sendiri.
    .replace(/,(?!\d)/g, ' , ')
    // Titik yang bukan pemisah ribuan dibuang.
    .replace(/\.(?!\d)/g, ' ')
    // "x2" atau "2x" (misalnya "es teh 2x") cukup dibaca angkanya.
    .replace(/\b(\d+)x\b/g, '$1')
    .replace(/\bx(\d+)\b/g, '$1')
    // Tanda baca lain diganti spasi. Huruf, angka, titik, dan koma disisakan.
    .replace(/[^\p{L}\p{N}\s.,]/gu, ' ')

  const tokens = []
  for (const raw of cleaned.split(/\s+/)) {
    if (!raw) continue
    const money = raw.match(MONEY_SUFFIX)
    if (money) {
      tokens.push(money[1], money[2].startsWith('j') ? 'juta' : 'ribu')
      continue
    }
    tokens.push(...splitSePrefix(raw))
  }
  return tokens
}

/** Normalisasi nama produk untuk dibandingkan: huruf kecil, tanpa tanda baca. */
export function normalizeName(name) {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
