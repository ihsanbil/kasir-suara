/**
 * Parser perintah kasir: mengubah kalimat seperti
 *   "dua es teh sama satu indomie goreng, bayar lima puluh ribu"
 * menjadi data terstruktur yang bisa langsung dipakai kasir.
 *
 * Tahapannya:
 * 1. tokenize   : rapikan teks menjadi token
 * 2. segmentasi : pecah di kata sambung dan di kata perintah
 * 3. intent     : tentukan maksud tiap segmen (jual, hapus, bayar, kosongkan, stok masuk)
 * 4. angka      : tandai token yang merupakan angka
 * 5. produk     : cari nama produk pada token sisanya
 * 6. pasangkan  : hubungkan setiap produk dengan jumlahnya
 */
import { tokenize, CONJUNCTIONS, FILLER_WORDS, UNIT_WORDS } from './normalize.js'
import { readNumber } from './numbers.js'
import { buildIndex, findProducts } from './matcher.js'

/** Kata yang memulai perintah tertentu. Frasa dua kata dicek lebih dulu. */
const INTENT_PHRASES = [
  { words: ['hapus', 'semua'], intent: 'clear' },
  { words: ['batal', 'semua'], intent: 'clear' },
  { words: ['ulang', 'dari', 'awal'], intent: 'clear' },
  { words: ['stok', 'masuk'], intent: 'restock' },
  { words: ['tambah', 'stok'], intent: 'restock' },
  { words: ['nggak', 'jadi'], intent: 'remove' },
  { words: ['gak', 'jadi'], intent: 'remove' },
  { words: ['ga', 'jadi'], intent: 'remove' },
  { words: ['tidak', 'jadi'], intent: 'remove' },
  { words: ['enggak', 'jadi'], intent: 'remove' },
  { words: ['ora', 'sido'], intent: 'remove' }, // Jawa
  { words: ['ra', 'sido'], intent: 'remove' },
  { words: ['mboten', 'sido'], intent: 'remove' },
  { words: ['teu', 'jadi'], intent: 'remove' }, // Sunda
  { words: ['henteu', 'jadi'], intent: 'remove' },
]

const INTENT_WORDS = {
  kosongkan: 'clear',
  kosongin: 'clear',
  reset: 'clear',
  bersihkan: 'clear',
  hapus: 'remove',
  hapusin: 'remove',
  batal: 'remove',
  batalkan: 'remove',
  buang: 'remove',
  cancel: 'remove',
  kurangi: 'remove',
  kurangin: 'remove',
  bayar: 'pay',
  dibayar: 'pay',
  bayarnya: 'pay',
  uang: 'pay',
  uangnya: 'pay',
  duit: 'pay',
  duitnya: 'pay',
  tunai: 'pay',
  cash: 'pay',
  restok: 'restock',
  restock: 'restock',
  // Jawa dan Sunda
  kosongke: 'clear',
  kosongkeun: 'clear',
  duite: 'pay',
  dhuwite: 'pay',
  artos: 'pay',
  artosna: 'pay',
  bayare: 'pay',
  busak: 'remove',
  bucal: 'remove',
}

/**
 * Mencocokkan frasa perintah di posisi `index`.
 * @returns {{ intent: string, length: number } | null}
 */
function matchIntentAt(tokens, index) {
  for (const { words, intent } of INTENT_PHRASES) {
    if (words.every((w, k) => tokens[index + k] === w)) {
      return { intent, length: words.length }
    }
  }
  const intent = INTENT_WORDS[tokens[index]]
  return intent ? { intent, length: 1 } : null
}

/**
 * Memecah token menjadi segmen. Segmen baru dimulai di kata sambung
 * ("dan", "sama", koma) atau di kata perintah ("bayar", "hapus").
 *
 * Segmen tanpa kata perintah mewarisi perintah hapus atau stok masuk dari
 * segmen sebelumnya, supaya "hapus es teh dan indomie" menghapus keduanya.
 * Perintah bayar dan kosongkan tidak diwariskan.
 */
export function splitSegments(tokens) {
  const segments = []
  let current = { intent: null, tokens: [] }

  const flush = () => {
    if (current.tokens.length || current.intent) segments.push(current)
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const found = matchIntentAt(tokens, i)

    if (found) {
      flush()
      current = { intent: found.intent, tokens: [] }
      i += found.length - 1
      continue
    }
    if (CONJUNCTIONS.has(token)) {
      flush()
      current = { intent: null, tokens: [] }
      continue
    }
    current.tokens.push(token)
  }
  flush()

  // Kata batal di AKHIR kalimat berlaku untuk barang sebelumnya:
  // "gorengan ora sido" atau "es teh nggak jadi" berarti hapus barang itu.
  for (let i = segments.length - 1; i > 0; i--) {
    const segment = segments[i]
    const previous = segments[i - 1]
    if (segment.intent === 'remove' && !segment.tokens.length && !previous.intent && previous.tokens.length) {
      previous.intent = 'remove'
      segments.splice(i, 1)
    }
  }

  let inherited = null
  for (const segment of segments) {
    if (segment.intent) {
      inherited = segment.intent === 'remove' || segment.intent === 'restock' ? segment.intent : null
    } else {
      segment.intent = inherited ?? 'sale'
    }
  }
  return segments
}

/**
 * Menandai angka di dalam segmen.
 * @returns {{ numbers: object[], words: object[] }}
 *   numbers: { value, start, end } posisi token awal dan akhir angka
 *   words  : { word, position } token yang bukan angka
 */
function scanNumbers(tokens) {
  const numbers = []
  const words = []
  let i = 0
  while (i < tokens.length) {
    const number = readNumber(tokens, i)
    if (number) {
      numbers.push({ value: number.value, start: i, end: i + number.length - 1, used: false })
      i += number.length
    } else {
      words.push({ word: tokens[i], position: i })
      i += 1
    }
  }
  return { numbers, words }
}

/** Memecah kata menjadi kelompok yang posisinya bersambung (tidak dipotong angka). */
function contiguousRuns(words) {
  const runs = []
  for (const word of words) {
    const last = runs[runs.length - 1]
    if (last && last[last.length - 1].position === word.position - 1) last.push(word)
    else runs.push([word])
  }
  return runs
}

/**
 * Mencari angka yang menempel di sebelah kiri atau kanan sebuah produk.
 * Satuan jual di antaranya dilewati, jadi "dua gelas es teh" dan
 * "es teh dua gelas" sama-sama terbaca dua.
 */
function findAdjacentNumber(numbers, tokens, position, direction) {
  let cursor = position + direction
  while (cursor >= 0 && cursor < tokens.length && UNIT_WORDS.has(tokens[cursor])) {
    cursor += direction
  }
  return numbers.find(
    (n) => !n.used && (direction < 0 ? n.end === cursor : n.start === cursor),
  )
}

/**
 * Memasangkan setiap produk dengan jumlahnya.
 * Biasanya angka di depan produk ("dua es teh") dipasang dulu, lalu angka di
 * belakang ("es teh dua") untuk produk yang belum punya jumlah. Bila kalimat
 * dibuka dengan pola nama lalu jumlah, urutannya dibalik. Produk tanpa angka
 * dianggap berjumlah satu.
 */
function pairQuantities(matches, numbers, tokens) {
  const quantities = new Map()
  // Pola kalimat ditentukan dari barang pertama. "kopi dua es teh tiga" memakai
  // pola nama lalu jumlah, jadi angka di belakang barang yang dipasang dulu.
  const first = [...matches].sort((a, b) => a.start - b.start)[0]
  const suffixStyle = Boolean(
    first && !findAdjacentNumber(numbers, tokens, first.start, -1) && findAdjacentNumber(numbers, tokens, first.end, 1),
  )
  const passes = suffixStyle ? [[1, 'end'], [-1, 'start']] : [[-1, 'start'], [1, 'end']]
  for (const [direction, edge] of passes) {
    for (const match of matches) {
      if (quantities.has(match)) continue
      const number = findAdjacentNumber(numbers, tokens, match[edge], direction)
      if (number) {
        number.used = true
        quantities.set(match, number.value)
      }
    }
  }
  return matches.map((match) => ({ ...match, qty: quantities.get(match) ?? null }))
}

/**
 * Nominal bayar. Orang sering bilang "bayar lima puluh" padahal maksudnya
 * lima puluh ribu, karena di warung tidak ada uang lima puluh rupiah.
 * Jadi angka di bawah 1000 dikali seribu.
 */
function toPaymentAmount(value) {
  if (value > 0 && value < 1000) return Math.round(value * 1000)
  return Math.round(value)
}

/** Menggabungkan baris yang menyebut produk yang sama. */
function mergeByProduct(rows) {
  const merged = new Map()
  for (const row of rows) {
    const existing = merged.get(row.product.id)
    if (existing) {
      existing.qty = existing.qty === null || row.qty === null ? null : existing.qty + row.qty
      existing.score = Math.min(existing.score, row.score)
      existing.heard += `, ${row.heard}`
    } else {
      merged.set(row.product.id, { ...row })
    }
  }
  return [...merged.values()]
}

/**
 * Titik masuk parser.
 *
 * @param {string} text kalimat dari mesin suara atau ketikan
 * @param {object[]} products daftar produk { id, name, aliases }
 * @returns {{
 *   items: { product, qty, score, heard, alternatives }[],
 *   removals: { product, qty, score, heard, alternatives }[],
 *   restocks: { product, qty, score, heard, alternatives }[],
 *   payment: number | null,
 *   clear: boolean,
 *   unknown: string[],
 *   isEmpty: boolean,
 * }}
 */
export function parseCommand(text, products) {
  const index = buildIndex(products)
  const result = { items: [], removals: [], restocks: [], payment: null, clear: false, unknown: [] }

  for (const segment of splitSegments(tokenize(text))) {
    if (segment.intent === 'clear') {
      result.clear = true
      continue
    }

    const { numbers, words } = scanNumbers(segment.tokens)

    if (segment.intent === 'pay') {
      if (numbers.length) result.payment = toPaymentAmount(numbers[0].value)
      else result.payment = 'exact' // "bayar" saja berarti uang pas
      continue
    }

    const matches = []
    const leftovers = []
    for (const run of contiguousRuns(words)) {
      const found = findProducts(index, run)
      matches.push(...found.matches)
      leftovers.push(...found.leftovers)
    }

    const rows = pairQuantities(matches, numbers, segment.tokens)

    for (const word of leftovers) {
      if (!FILLER_WORDS.has(word.word) && !UNIT_WORDS.has(word.word)) result.unknown.push(word.word)
    }
    // Angka yang tidak menempel ke produk apa pun dilaporkan, kecuali di
    // segmen tanpa produk sama sekali (sudah tercatat lewat kata asingnya).
    if (rows.length) {
      for (const number of numbers) {
        if (!number.used) result.unknown.push(String(number.value))
      }
    }

    if (segment.intent === 'remove') {
      result.removals.push(...rows) // qty null berarti hapus semua
    } else if (segment.intent === 'restock') {
      result.restocks.push(...rows)
    } else {
      result.items.push(...rows.map((row) => ({ ...row, qty: row.qty ?? 1 })))
    }
  }

  result.items = mergeByProduct(result.items).map(cleanRow)
  result.removals = mergeByProduct(result.removals).map(cleanRow)
  result.restocks = mergeByProduct(result.restocks).map(cleanRow)
  result.isEmpty =
    !result.items.length &&
    !result.removals.length &&
    !result.restocks.length &&
    result.payment === null &&
    !result.clear
  return result
}

/** Membuang properti posisi yang hanya dipakai di dalam parser. */
function cleanRow({ product, qty, score, heard, alternatives }) {
  return { product, qty, score, heard, alternatives }
}

/**
 * Tingkat keyakinan untuk ditampilkan ke pengguna.
 * @returns {'yakin' | 'cukup' | 'ragu'}
 */
export function confidenceLevel(row) {
  if (row.alternatives?.length) return 'ragu'
  if (row.score >= 0.9) return 'yakin'
  if (row.score >= 0.78) return 'cukup'
  return 'ragu'
}

/**
 * Mesin suara bisa memberi beberapa kemungkinan teks. Pilih yang paling
 * masuk akal: paling banyak produk dikenali, paling sedikit kata asing,
 * dan skor rata-rata tertinggi.
 */
export function pickBestTranscript(transcripts, products) {
  let best = null
  for (const transcript of transcripts) {
    const parsed = parseCommand(transcript, products)
    const rows = [...parsed.items, ...parsed.removals, ...parsed.restocks]
    const avgScore = rows.length ? rows.reduce((sum, r) => sum + r.score, 0) / rows.length : 0
    const actions = rows.length + (parsed.payment !== null ? 1 : 0) + (parsed.clear ? 1 : 0)
    const rank = actions * 10 - parsed.unknown.length * 3 + avgScore
    if (!best || rank > best.rank) best = { transcript, parsed, rank }
  }
  return best
}
