/**
 * Menambah produk lewat tanya jawab di Asisten, satu pertanyaan sekali jalan.
 * "tambah produk" -> nama -> harga jual -> harga modal (boleh dilewati) ->
 * stok awal -> satuan -> "ada produk lain lagi?". Setelah "tidak", semua produk
 * tampil sebagai satu usulan yang menunggu persetujuan pemilik.
 * Semua aturan ditulis di sini, tanpa layanan AI.
 */
import { readNumber, parseDigitToken } from './parser/numbers.js'
import { normalizeName } from './parser/normalize.js'
import { guessCategory, titleCase } from './purchaseNote.js'
import { rupiah, formatNumber } from './format.js'

const START = /\b(tambah(kan)?|tambahin|bikin|buat|daftar(kan)?|masukkan|input)\s+(produk|barang|menu)(\s+baru)?\b/i
export const isAddProductIntent = (text) => START.test(String(text ?? '')) && !/\bstok\b/i.test(text)

const CANCEL = /^(batal|batalkan|berhenti|stop|gak jadi|nggak jadi|tidak jadi|enggak jadi)\b/i
const SKIP = /^(lewati|lewat|skip|tidak tahu|nggak tahu|gak tahu|ga tahu|kosong|tidak ada|nggak ada|gak ada)\b/i
const YES = /^(ya|iya|yes|ada|lanjut|boleh|oke|ok|mau|masih)\b/i
const NO = /^(tidak|nggak|enggak|gak|ga|no|sudah|cukup|selesai|udah)\b/i

const UNITS = {
  pcs: 'pcs', pc: 'pcs', biji: 'pcs', buah: 'pcs', potong: 'pcs', batang: 'pcs', lembar: 'pcs',
  bungkus: 'bungkus', bks: 'bungkus', plastik: 'bungkus', pak: 'bungkus',
  gelas: 'gelas', cup: 'gelas', cangkir: 'gelas',
  botol: 'botol', kaleng: 'botol',
  porsi: 'porsi', piring: 'porsi', mangkok: 'porsi', mangkuk: 'porsi',
  butir: 'butir',
  kg: 'kg', kilo: 'kg', kilogram: 'kg',
  ons: 'ons', gram: 'gram', liter: 'liter',
  sachet: 'sachet', saset: 'sachet',
  renteng: 'renteng', renceng: 'renteng',
  dus: 'dus', kotak: 'dus', karton: 'dus',
}

/** Angka pertama dalam jawaban, misalnya "tiga ribu", "Rp 3.500", atau "5000 rupiah". */
export function readAmount(text) {
  const tokens = String(text ?? '')
    .toLowerCase()
    .replace(/rp\.?/g, ' ')
    .replace(/rupiah|harganya|harga|stoknya|stok|ada|jumlahnya/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  for (let i = 0; i < tokens.length; i += 1) {
    const result = readNumber(tokens, i)
    if (result && Number.isFinite(result.value)) return result.value
    const digit = parseDigitToken(tokens[i])
    if (digit !== null) return digit
  }
  return null
}

export function readUnit(text) {
  for (const word of String(text ?? '').toLowerCase().split(/\s+/)) {
    if (UNITS[word]) return UNITS[word]
  }
  return null
}

const QUESTIONS = {
  name: 'Apa nama produknya?',
  price: (d) => `Berapa harga jual ${d.name}?`,
  cost: (d) => `Berapa harga modal ${d.name}? Bilang "lewati" kalau tidak tahu.`,
  stock: (d) => `Berapa stok ${d.name} sekarang?`,
  unit: (d) => `Satuannya apa? Misalnya pcs, bungkus, gelas, botol, atau porsi. Bilang "lewati" untuk pcs.`,
  more: 'Ada produk lain lagi? Ya atau tidak?',
}

const ask = (step, draft) => (typeof QUESTIONS[step] === 'function' ? QUESTIONS[step](draft) : QUESTIONS[step])

export function startFlow() {
  return { state: { step: 'name', draft: {}, done: [] }, text: `Baik, kita tambah produk baru. ${QUESTIONS.name}` }
}

/** Ringkasan satu produk untuk usulan. */
export function describeDraft(d) {
  const parts = [`${d.name}: jual ${rupiah(d.price)}`]
  if (d.cost) parts.push(`modal ${rupiah(d.cost)}`)
  parts.push(`stok ${formatNumber(d.stock)} ${d.unit}`)
  parts.push(d.category)
  return parts.join(', ')
}

const finish = (done) =>
  done.length
    ? { state: null, finished: done, text: `Ini ${done.length} produk yang siap ditambahkan. Periksa dulu, lalu tekan Setujui.` }
    : { state: null, finished: [], text: 'Baik, tidak ada produk yang ditambahkan.' }

/**
 * Satu langkah tanya jawab.
 * @returns {{ state: object|null, text: string, finished?: object[] }}
 */
export function stepFlow(state, input, products = []) {
  const text = String(input ?? '').trim()
  const { step, draft, done } = state
  if (CANCEL.test(text)) {
    return done.length ? finish(done) : { state: null, text: 'Baik, tambah produk dibatalkan.' }
  }

  if (step === 'name') {
    const name = titleCase(text.replace(/^(namanya|nama produknya|produknya)\s+/i, '').trim())
    if (normalizeName(name).length < 2) return { state, text: `Belum terdengar. ${QUESTIONS.name}` }
    const key = normalizeName(name)
    const taken = [...products, ...done].some((p) => normalizeName(p.name) === key)
    if (taken) return { state, text: `${name} sudah ada di toko. Sebut nama lain, atau bilang "batal".` }
    const next = { name, category: guessCategory(name) }
    return { state: { ...state, step: 'price', draft: next }, text: ask('price', next) }
  }

  if (step === 'price') {
    const price = readAmount(text)
    if (!(price > 0)) return { state, text: `Belum terdengar angkanya. ${ask('price', draft)}` }
    const next = { ...draft, price: Math.round(price) }
    return { state: { ...state, step: 'cost', draft: next }, text: ask('cost', next) }
  }

  if (step === 'cost') {
    if (SKIP.test(text)) {
      const next = { ...draft, cost: 0 }
      return { state: { ...state, step: 'stock', draft: next }, text: ask('stock', next) }
    }
    const cost = readAmount(text)
    if (cost === null) return { state, text: `Belum terdengar angkanya. ${ask('cost', draft)}` }
    const next = { ...draft, cost: Math.round(cost) }
    const warn = next.cost > next.price ? ` Modalnya lebih mahal dari harga jual, nanti bisa diubah di Produk.` : ''
    return { state: { ...state, step: 'stock', draft: next }, text: `${warn.trim() ? `${warn.trim()} ` : ''}${ask('stock', next)}` }
  }

  if (step === 'stock') {
    const stock = SKIP.test(text) ? 0 : readAmount(text)
    if (stock === null) return { state, text: `Belum terdengar angkanya. ${ask('stock', draft)}` }
    const unit = readUnit(text)
    const next = { ...draft, stock, ...(unit ? { unit } : {}) }
    // Kalau satuan sudah disebut bersama stok ("dua puluh bungkus"), pertanyaan satuan dilewati.
    if (unit) return { state: { ...state, step: 'more', draft: {}, done: [...done, next] }, text: `${next.name} dicatat. ${QUESTIONS.more}` }
    return { state: { ...state, step: 'unit', draft: next }, text: ask('unit', next) }
  }

  if (step === 'unit') {
    const unit = SKIP.test(text) ? 'pcs' : readUnit(text)
    if (!unit) return { state, text: `Satuannya belum dikenali. ${ask('unit', draft)}` }
    const next = { ...draft, unit }
    return { state: { ...state, step: 'more', draft: {}, done: [...done, next] }, text: `${next.name} dicatat. ${QUESTIONS.more}` }
  }

  if (step === 'more') {
    if (YES.test(text)) return { state: { ...state, step: 'name', draft: {} }, text: QUESTIONS.name }
    if (NO.test(text)) return finish(done)
    return { state, text: QUESTIONS.more }
  }

  return { state: null, text: 'Maaf, ada yang terlewat. Coba bilang "tambah produk" lagi.' }
}
