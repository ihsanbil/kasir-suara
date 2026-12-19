/**
 * Membaca perintah pengeluaran dari suara atau ketikan, misalnya
 * "keluar beli gas dua puluh dua ribu" atau "pengeluaran token listrik 50rb".
 *
 * Pengeluaran dibagi dua jenis:
 * - Belanja stok (kulakan): uang keluar untuk barang dagangan. Modalnya sudah
 *   dihitung lewat harga modal tiap barang yang terjual, jadi tidak dikurangkan
 *   lagi dari laba, tetapi tetap mengurangi uang di laci.
 * - Biaya operasional (gas, listrik, sewa, gaji, transport, lainnya): mengurangi laba bersih.
 */
import { tokenize } from './parser/normalize.js'
import { readNumber } from './parser/numbers.js'

export const EXPENSE_CATEGORIES = {
  stok: { label: 'Belanja stok', operational: false },
  energi: { label: 'Gas, listrik, air', operational: true },
  sewa: { label: 'Sewa tempat', operational: true },
  gaji: { label: 'Gaji dan upah', operational: true },
  transport: { label: 'Transport', operational: true },
  lainnya: { label: 'Lainnya', operational: true },
}

const CATEGORY_WORDS = {
  stok: ['kulakan', 'kulak', 'belanja', 'stok', 'grosir', 'pasar', 'barang', 'bahan', 'beras', 'minyak', 'gula', 'telur', 'telor', 'sayur', 'es', 'galon'],
  energi: ['gas', 'elpiji', 'lpg', 'listrik', 'token', 'pln', 'pulsa', 'air', 'pdam', 'arang'],
  sewa: ['sewa', 'kontrakan', 'kontrak', 'lapak', 'retribusi', 'iuran', 'keamanan', 'kebersihan', 'sampah'],
  gaji: ['gaji', 'upah', 'bayaran', 'karyawan', 'pegawai', 'honor'],
  transport: ['bensin', 'pertalite', 'solar', 'ojek', 'ojol', 'parkir', 'angkot', 'ongkos', 'transport'],
}

/** Kata pembuka yang menandai kalimat pengeluaran. */
const TRIGGERS = ['pengeluaran', 'keluar', 'keluarkan', 'biaya', 'ongkos', 'kulakan', 'kulak', 'metu', 'expense']
const DROP = new Set([...TRIGGERS, 'catat', 'uang', 'buat', 'untuk', 'beli', 'bayar', 'tadi', 'rp', 'rupiah', 'sebesar', 'senilai', 'habis', 'tuku'])

/** Apakah kalimat ini perintah pengeluaran (bukan pesanan pembeli)? */
export function isExpenseCommand(text) {
  const tokens = tokenize(text)
  if (tokens.length > 0 && TRIGGERS.includes(tokens[0])) return true
  return /^catat (pengeluaran|biaya)\b/.test(text.toLowerCase().trim())
}

/** Menebak kategori dari kata-kata keterangan. */
export function guessCategory(words) {
  for (const [category, list] of Object.entries(CATEGORY_WORDS)) {
    if (words.some((word) => list.includes(word))) return category
  }
  return 'lainnya'
}

/**
 * @returns {{ amount: number | null, category: string, note: string }}
 */
export function parseExpense(text) {
  const tokens = tokenize(text)
  let amount = null
  const words = []
  for (let i = 0; i < tokens.length; ) {
    const number = readNumber(tokens, i)
    if (number && amount === null) {
      amount = number.value
      i += number.length
      // "ribu" yang terucap terpisah sudah ikut terbaca oleh readNumber.
      continue
    }
    if (number) {
      i += number.length
      continue
    }
    words.push(tokens[i])
    i += 1
  }
  // Orang sering menyebut "gas dua puluh dua" maksudnya 22 ribu.
  if (amount !== null && amount < 1000) amount *= 1000
  const noteWords = words.filter((word) => !DROP.has(word) && word !== ',')
  const category = guessCategory(noteWords)
  const note = noteWords.join(' ')
  return {
    amount: amount && amount > 0 ? Math.round(amount) : null,
    category,
    note: note ? note[0].toUpperCase() + note.slice(1) : EXPENSE_CATEGORIES[category].label,
  }
}

/**
 * Ringkasan pengeluaran dan laba bersih.
 * @param {object[]} expenses daftar pengeluaran { amount, category }
 * @param {number} grossProfit laba kotor penjualan pada periode yang sama
 */
export function profitAfterExpenses(expenses, grossProfit) {
  let operational = 0
  let stock = 0
  const byCategory = {}
  for (const expense of expenses) {
    byCategory[expense.category] = (byCategory[expense.category] ?? 0) + expense.amount
    if (EXPENSE_CATEGORIES[expense.category]?.operational === false) stock += expense.amount
    else operational += expense.amount
  }
  return { operational, stock, total: operational + stock, netProfit: grossProfit - operational, byCategory }
}
