/**
 * Membaca teks nota belanja grosir (hasil baca foto) menjadi baris stok masuk.
 *
 * Nota grosir di Indonesia biasanya berbentuk "NAMA BARANG  JUMLAH  HARGA  TOTAL",
 * misalnya "INDOMIE GORENG 40 X 2.950 118.000". Di sini setiap baris dipisah
 * menjadi nama dan angka, angka ditebak artinya (jumlah, harga satuan, total)
 * dengan memeriksa apakah jumlah x harga = total, lalu nama dicocokkan dengan
 * produk di toko memakai pencocok nama yang sama dengan parser suara.
 *
 * Hasilnya selalu ditampilkan dulu ke pemilik untuk diperiksa sebelum stok berubah.
 */
import { buildIndex, rankProducts } from './parser/matcher.js'
import { normalizeName } from './parser/normalize.js'

/** Baris yang bukan barang: total, pembayaran, identitas toko, dan sejenisnya. */
const SKIP_LINE = /\b(sub\s?total|total|jumlah|grand|bayar|dibayar|kembali|kembalian|tunai|cash|debit|diskon|disc|potongan|ppn|pajak|telp|tlp|wa|hp|tgl|tanggal|jam|kasir|nota|faktur|invoice|terima\s?kasih|alamat|jl|npwp|item|qty)\b/i

const UNIT_WORDS = new Set(['dus', 'ds', 'pcs', 'pc', 'kg', 'bks', 'bungkus', 'renceng', 'renteng', 'rtg', 'pak', 'pack', 'lusin', 'lsn', 'krat', 'btl', 'botol', 'sak', 'karung', 'ikat', 'kaleng', 'klg', 'bal', 'ball', 'liter', 'ltr', 'ons', 'butir', 'tray', 'slop', 'box'])

/** Skor nama minimal supaya baris dianggap menyebut produk toko. */
const MIN_SCORE = 0.72

/** Mengubah satu kata menjadi angka bila memang angka (2.950, 118,000, 40x, @2950). */
export function readNoteNumber(word) {
  const w = word.toLowerCase().replace(/^(rp\.?|@|x)/, '').replace(/(x|,-|\.-|-)$/, '')
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(w)) return Number(w.replace(/[.,]/g, ''))
  if (/^\d+[.,]\d{1,2}$/.test(w)) return Number(w.replace(',', '.'))
  if (/^\d+$/.test(w)) return Number(w)
  return null
}

const close = (a, b) => Math.abs(a - b) <= Math.max(2, b * 0.02)

/** Menebak arti deretan angka di satu baris. */
export function interpretNumbers(nums) {
  if (nums.length >= 3) {
    const [a, b, c] = nums.slice(-3)
    if (close(a * b, c)) return { qty: a, unitCost: b, total: c }
    if (close(b * a, c)) return { qty: a, unitCost: b, total: c }
    if (a <= 999) return { qty: a, unitCost: Math.round(c / a), total: c }
  }
  if (nums.length >= 2) {
    const [a, b] = nums.slice(-2)
    if (a < 100) return { qty: a, unitCost: Math.round(b / a), total: b }
    if (b % a === 0 && b / a <= 999) return { qty: b / a, unitCost: a, total: b }
    return { qty: a, unitCost: Math.round(b / a), total: b }
  }
  if (nums.length === 1) {
    const [a] = nums
    return a >= 100 ? { qty: null, unitCost: null, total: a } : { qty: a, unitCost: null, total: null }
  }
  return null
}

/** Mencari produk terbaik untuk nama di nota, mencoba potongan 1 sampai 4 kata. */
function bestProduct(index, words) {
  let best = null
  for (let size = Math.min(4, words.length); size >= 1; size--) {
    for (let start = 0; start + size <= words.length; start++) {
      const phrase = words.slice(start, start + size)
      const [top] = rankProducts(index, phrase)
      if (!top) continue
      // Potongan yang lebih panjang diberi bonus kecil, satu kata pendek diberi potongan.
      const score = top.score + size * 0.01 - (size === 1 && phrase[0].length <= 3 ? 0.1 : 0)
      if (!best || score > best.score) best = { product: top.product, score }
    }
  }
  return best
}

/**
 * @param {string} text teks nota
 * @param {object[]} products semua produk toko, termasuk bahan baku
 * @returns {{ raw: string, label: string, unit: string, qty: number|null, unitCost: number|null, total: number|null, productId: number|null, score: number }[]}
 */
export function parseNote(text, products) {
  const index = buildIndex(products)
  const rows = []
  // Nota struk kecil sering menulis nama di satu baris dan angka di baris berikutnya
  // ("AQUA 600ML" lalu "24 X 2.600 62.400"). Baris angka saja digabung ke nama di atasnya.
  const merged = []
  let pendingName = null
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const hasWords = /\p{L}{2,}/u.test(line)
    if (!hasWords && pendingName && /\d/.test(line)) {
      merged.push(`${pendingName} ${line}`)
      pendingName = null
      continue
    }
    if (pendingName) merged.push(pendingName)
    pendingName = null
    const words = line.split(/\s+/)
    const hasPrice = words.some((w) => {
      const n = readNoteNumber(w)
      return n !== null && n >= 100
    })
    if (hasWords && !hasPrice && !SKIP_LINE.test(line)) pendingName = line
    else merged.push(line)
  }
  if (pendingName) merged.push(pendingName)

  for (const raw of merged) {
    if (!/\p{L}{2,}/u.test(raw) || SKIP_LINE.test(raw)) continue
    const nums = []
    const nameWords = []
    let unit = ''
    for (const word of raw.split(/\s+/)) {
      const n = readNoteNumber(word)
      if (n !== null) {
        nums.push(n)
        continue
      }
      const clean = normalizeName(word)
      if (!clean || clean === 'x') continue
      if (UNIT_WORDS.has(clean)) {
        unit = clean
        continue
      }
      nameWords.push(...clean.split(' '))
    }
    const numbers = interpretNumbers(nums)
    if (!numbers || nameWords.length === 0) continue
    const match = bestProduct(index, nameWords)
    const matched = match && match.score >= MIN_SCORE
    rows.push({
      raw,
      label: nameWords.join(' '),
      unit,
      ...numbers,
      productId: matched ? match.product.id : null,
      score: matched ? Math.min(1, match.score) : 0,
    })
  }
  return rows
}

/**
 * Perubahan harga modal dibanding catatan sebelumnya, untuk peringatan "modal naik".
 * @returns {{ percent: number, marginAfter: number|null } | null}
 */
export function costChange(product, unitCost) {
  if (!product || !unitCost || !product.cost) return null
  const percent = Math.round(((unitCost - product.cost) / product.cost) * 100)
  const marginAfter = product.price > 0 ? product.price - unitCost : null
  return { percent, marginAfter }
}

const UNIT_MAP = {
  dus: 'dus', ds: 'dus', box: 'dus', krat: 'dus',
  bks: 'bungkus', bungkus: 'bungkus', pak: 'bungkus', pack: 'bungkus',
  btl: 'botol', botol: 'botol',
  renceng: 'renteng', renteng: 'renteng', rtg: 'renteng',
  kg: 'kg', liter: 'liter', ltr: 'liter', ons: 'ons', butir: 'butir',
}
const DRINK = /\b(aqua|air|teh|kopi|susu|jus|sirup|sprite|fanta|coca|cola|pocari|mizone|ultra|milo|nescafe|good\s?day|kapal\s?api|le\s?minerale|cleo|floridina|yakult|minuman|soda|tebs|frestea)\b/i
const FOOD = /\b(mie|mi|indomie|sarimi|supermi|roti|biskuit|wafer|chitato|taro|kacang|beras|telur|gula|minyak|tepung|sarden|kecap|saos|sambal|snack|keripik|kerupuk|coklat|permen|bihun|sosis|nugget)\b/i

/** Tebakan kategori dari nama barang. */
export const guessCategory = (name) => (DRINK.test(name) ? 'Minuman' : FOOD.test(name) ? 'Makanan' : 'Lainnya')

export const titleCase = (text) => text.replace(/\b\p{L}/gu, (c) => c.toUpperCase())

/** Harga jual saran: modal ditambah 20%, dibulatkan ke atas ke Rp500 (Rp100 untuk barang murah). */
export function suggestPrice(cost) {
  if (!(cost > 0)) return 0
  const step = cost >= 2000 ? 500 : 100
  return Math.ceil((cost * 1.2) / step) * step
}

/** Baris nota yang belum ada di toko dan cukup jelas untuk dijadikan produk baru. */
export function looksLikeNewProduct(row) {
  const words = String(row.label ?? '').split(' ').filter((w) => /\p{L}{3,}/u.test(w))
  return words.length > 0 && row.qty > 0 && row.unitCost >= 100
}

/** Data produk baru dari satu baris nota, siap disimpan; pemilik masih bisa mengubahnya. */
export function newProductFromRow(row) {
  const name = titleCase(String(row.label ?? '').trim())
  return {
    name,
    cost: Math.round(row.unitCost || 0),
    price: suggestPrice(row.unitCost),
    stock: Number(row.qty) || 0,
    minStock: 0,
    unit: UNIT_MAP[row.unit] ?? 'pcs',
    category: guessCategory(row.label),
    aliases: [],
  }
}
