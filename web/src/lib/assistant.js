/**
 * Asisten toko: menjawab pertanyaan tentang data warung, misalnya
 * "omzet hari ini berapa", "stok kerupuk tinggal berapa", atau
 * "siapa saja yang masih utang".
 *
 * Dibuat dalam dua lapis:
 * 1. TOOLS   : fungsi murni yang membaca data dan menghasilkan jawaban.
 * 2. Router  : mengenali maksud pertanyaan lalu memilih tool yang tepat.
 *
 * Pemisahan ini sengaja dibuat supaya tool yang sama bisa dipanggil oleh
 * pengenal maksud lain di masa depan tanpa mengubah logika datanya.
 */
import { tokenize, normalizeName } from './parser/normalize.js'
import { buildIndex, findProducts } from './parser/matcher.js'
import { similarity } from './parser/fuzzy.js'
import { summarize, bestSellers, transactionsByHour } from './report.js'
import { shoppingList, daysLeftLabel, forecastProduct } from './forecast.js'
import { groupDebts } from '../services/debts.js'
import { rupiah, formatNumber, startOfDay } from './format.js'
import { terbilangRupiah } from './terbilang.js'

const DAY = 86_400_000
// Kata Jawa dan Sunda ikut dikenali: "pira", "sabaraha", "bathi", "wingi", "kamari".

/** Rentang waktu dari kata-kata di pertanyaan. */
export function detectPeriod(words, now = Date.now()) {
  const today = startOfDay(new Date(now)).getTime()
  const has = (...w) => w.some((x) => words.includes(x))
  if (has('kemarin', 'kemaren', 'wingi', 'kamari')) return { from: today - DAY, to: today, label: 'kemarin' }
  if (has('minggu', 'seminggu', 'pekan')) return { from: today - 6 * DAY, to: today + DAY, label: '7 hari terakhir' }
  if (has('bulan', 'sebulan')) return { from: today - 29 * DAY, to: today + DAY, label: '30 hari terakhir' }
  return { from: today, to: today + DAY, label: 'hari ini' }
}

const inPeriod = (transactions, period) => transactions.filter((t) => t.createdAt >= period.from && t.createdAt < period.to)

/** Setiap tool menerima data toko dan argumen, lalu mengembalikan { text, speech }. */
export const TOOLS = {
  omzet({ transactions }, { period }) {
    const s = summarize(inPeriod(transactions, period))
    if (!s.count) return say(`Belum ada penjualan ${period.label}.`)
    return {
      text: `Omzet ${period.label} ${rupiah(s.revenue)} dari ${s.count} transaksi.`,
      speech: `Omzet ${period.label} ${terbilangRupiah(s.revenue)}, dari ${s.count} transaksi.`,
    }
  },

  laba({ transactions }, { period }) {
    const s = summarize(inPeriod(transactions, period))
    if (!s.count) return say(`Belum ada penjualan ${period.label}, jadi belum ada laba.`)
    return {
      text: `Laba kotor ${period.label} ${rupiah(s.grossProfit)} dari omzet ${rupiah(s.revenue)}.`,
      speech: `Laba kotor ${period.label} ${terbilangRupiah(s.grossProfit)}.`,
    }
  },

  stok({ products, transactions }, { product }) {
    const f = forecastProduct(product, transactions)
    const left = daysLeftLabel(f.daysLeft)
    const text = `Stok ${product.name} tinggal ${formatNumber(product.stock)} ${product.unit}${left ? `, ${left}` : ''}.`
    return say(text)
  },

  stokMenipis({ products, transactions }) {
    const list = shoppingList(products, transactions)
    if (!list.length) return say('Semua stok masih aman.')
    const names = list.slice(0, 5).map((r) => `${r.product.name} sisa ${formatNumber(r.product.stock)}`)
    return say(`Stok yang perlu diperhatikan: ${names.join(', ')}.`)
  },

  belanja({ products, transactions }) {
    const list = shoppingList(products, transactions)
    if (!list.length) return say('Belum ada yang perlu dibeli. Stok masih cukup untuk beberapa hari.')
    const items = list.slice(0, 6).map((r) => `${r.product.name} ${formatNumber(r.suggestQty)} ${r.product.unit}`)
    return say(`Sebaiknya beli: ${items.join(', ')}.`)
  },

  terlaris({ transactions }, { period }) {
    const best = bestSellers(inPeriod(transactions, period), 3)
    if (!best.length) return say(`Belum ada barang terjual ${period.label}.`)
    const items = best.map((b) => `${b.name} ${formatNumber(b.qty)} ${b.unit ?? ''}`.trim())
    return say(`Paling laris ${period.label}: ${items.join(', ')}.`)
  },

  utang({ transactions }, { customer }) {
    const groups = groupDebts(transactions)
    if (!groups.length) return say('Tidak ada utang yang belum lunas.')
    if (customer) {
      const group = groups.find((g) => g.key === customer)
      if (!group) return say('Pelanggan itu tidak punya utang yang belum lunas.')
      return {
        text: `Utang ${group.name} ${rupiah(group.total)} dari ${group.transactions.length} catatan.`,
        speech: `Utang ${group.name} ${terbilangRupiah(group.total)}.`,
      }
    }
    const total = groups.reduce((s, g) => s + g.total, 0)
    const names = groups.slice(0, 4).map((g) => `${g.name} ${rupiah(g.total)}`)
    return {
      text: `Total utang ${rupiah(total)} dari ${groups.length} pelanggan: ${names.join(', ')}.`,
      speech: `Total utang ${terbilangRupiah(total)}, dari ${groups.length} pelanggan. Terbesar ${groups[0].name}.`,
    }
  },

  jamRamai({ transactions }) {
    const hours = transactionsByHour(transactions)
    const max = Math.max(...hours)
    if (!max) return say('Belum cukup data untuk melihat jam ramai.')
    const peak = hours.indexOf(max)
    return say(`Paling ramai pukul ${peak}.00 sampai ${peak + 1}.00.`)
  },
}

function say(text) {
  return { text, speech: text }
}

/** Kata yang menandakan kalimat adalah pertanyaan, bukan pesanan. */
const QUESTION_WORDS = new Set([
  'berapa', 'brp', 'apa', 'apakah', 'siapa', 'kapan', 'gimana', 'bagaimana', 'cek', 'lihat', 'info', 'tinggal', 'sisa', 'laporan',
  // Jawa dan Sunda
  'pira', 'pinten', 'sabaraha', 'sinten', 'saha', 'opo', 'naon', 'kari', 'kantun',
])

/** Topik pertanyaan beserta tool-nya, dicek berurutan. */
const TOPICS = [
  { tool: 'laba', words: ['laba', 'untung', 'keuntungan', 'cuan', 'bathi', 'bati'] },
  { tool: 'omzet', words: ['omzet', 'omset', 'pendapatan', 'pemasukan', 'penjualan', 'dapat', 'hasil', 'dodolan', 'payu'] },
  { tool: 'utang', words: ['utang', 'hutang', 'ngutang', 'kasbon', 'bon', 'utange', 'ngutang'] },
  { tool: 'terlaris', words: ['laris', 'terlaris', 'laku', 'terlaku'] },
  { tool: 'belanja', words: ['belanja', 'kulakan', 'beli', 'dibeli', 'restok'] },
  { tool: 'jamRamai', words: ['ramai', 'rame', 'sibuk'] },
  { tool: 'stok', words: ['stok', 'stock', 'sisa', 'tinggal', 'stoke', 'kari', 'kantun'] },
]

/**
 * Mengenali pertanyaan dan memilih tool.
 * @returns {{ tool: string, args: object } | null} null bila kalimat bukan pertanyaan
 */
export function routeQuestion(text, products, transactions = []) {
  const words = tokenize(text)
  // "stok masuk" dan "tambah stok" adalah perintah, bukan pertanyaan.
  if (words.includes('masuk') || (words.includes('tambah') && words.includes('stok'))) return null

  const asked = words.some((w) => QUESTION_WORDS.has(w)) || text.trim().endsWith('?')
  const topic = TOPICS.find((t) => t.words.some((w) => words.includes(w)))
  if (!topic || (!asked && topic.tool !== 'omzet' && topic.tool !== 'laba')) return null

  const period = detectPeriod(words)

  if (topic.tool === 'stok') {
    if (words.some((w) => ['menipis', 'habis', 'kurang', 'tipis'].includes(w)) && !matchProduct(words, products)) {
      return { tool: 'stokMenipis', args: {} }
    }
    const product = matchProduct(words, products)
    return product ? { tool: 'stok', args: { product } } : { tool: 'stokMenipis', args: {} }
  }

  if (topic.tool === 'utang') {
    return { tool: 'utang', args: { customer: matchCustomer(words, transactions) } }
  }

  // "beli" juga muncul di pesanan ("mau beli es teh"), jadi belanja hanya bila ditanyakan.
  if (topic.tool === 'belanja' && !asked) return null

  return { tool: topic.tool, args: { period } }
}

/** Mencari nama produk di pertanyaan, memakai pencocok ejaan yang sama dengan kasir. */
function matchProduct(words, products) {
  const ignore = new Set([...QUESTION_WORDS, 'stok', 'stock', 'masih', 'ada', 'yang', 'nya', 'menipis', 'habis'])
  const candidates = words.filter((w) => !ignore.has(w)).map((word, position) => ({ word, position }))
  if (!candidates.length) return null
  const { matches } = findProducts(buildIndex(products), candidates)
  return matches[0]?.product ?? null
}

/** Mencari nama pelanggan berutang di pertanyaan ("utang pak darto berapa"). */
function matchCustomer(words, transactions) {
  const groups = groupDebts(transactions)
  const text = words.join(' ')
  let best = null
  for (const group of groups) {
    const name = normalizeName(group.name)
    const core = name.replace(/^(pak|bu|mas|mbak|bang|kak)\s+/, '')
    const score = Math.max(
      text.includes(name) ? 1 : 0,
      ...words.map((w) => similarity(w, core)),
    )
    if (score >= 0.8 && (!best || score > best.score)) best = { key: group.key, score }
  }
  return best?.key ?? null
}

/**
 * Titik masuk: menjawab pertanyaan, atau null bila bukan pertanyaan.
 * @param {{ products: object[], transactions: object[] }} data
 */
export function answerQuestion(text, data) {
  const route = routeQuestion(text, data.products, data.transactions)
  if (!route) return null
  return { ...route, ...TOOLS[route.tool](data, route.args) }
}
