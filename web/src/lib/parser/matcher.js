/**
 * Mencari produk yang paling cocok dengan sekumpulan kata.
 */
import { normalizeName } from './normalize.js'
import { nameScore, partialScore } from './fuzzy.js'

/** Skor minimal agar frasa dianggap menyebut sebuah produk. */
export const MATCH_THRESHOLD = 0.7

/** Selisih skor yang dianggap seri, sehingga pengguna perlu memilih. */
const TIE_MARGIN = 0.04

/** Frasa paling panjang yang dicoba, dalam jumlah kata. */
const MAX_PHRASE_WORDS = 5

/**
 * Menyiapkan indeks pencarian dari daftar produk.
 * Setiap produk punya beberapa "nama": nama asli ditambah semua alias.
 */
export function buildIndex(products) {
  const entries = []
  for (const product of products) {
    const names = [product.name, ...(product.aliases ?? [])]
    for (const raw of names) {
      const text = normalizeName(raw)
      if (!text) continue
      entries.push({ product, text, words: text.split(' ') })
    }
  }
  return entries
}

/**
 * Skor terbaik setiap produk untuk satu frasa.
 * @returns {{ product: object, score: number }[]} urut dari skor tertinggi
 */
export function rankProducts(index, phraseWords) {
  const phrase = phraseWords.join(' ')
  const bestByProduct = new Map()

  for (const entry of index) {
    const score = Math.max(nameScore(phrase, entry.text), partialScore(phraseWords, entry.words))
    const previous = bestByProduct.get(entry.product.id)
    if (!previous || score > previous.score) {
      bestByProduct.set(entry.product.id, { product: entry.product, score })
    }
  }

  return [...bestByProduct.values()].sort((a, b) => b.score - a.score)
}

/**
 * Mencari produk di dalam deretan kata secara rakus (greedy) dari kiri ke kanan.
 * Di setiap posisi, frasa sepanjang 1 sampai 5 kata dicoba. Frasa yang lebih
 * panjang diberi bonus kecil supaya "es teh manis" menang atas "es teh" bila
 * keduanya sama-sama cocok.
 *
 * @param {object[]} index hasil buildIndex
 * @param {{ word: string, position: number }[]} words kata beserta posisinya di kalimat
 * @returns {{ matches: object[], leftovers: { word: string, position: number }[] }}
 */
export function findProducts(index, words) {
  const matches = []
  const leftovers = []
  let i = 0

  while (i < words.length) {
    let best = null

    for (let n = Math.min(MAX_PHRASE_WORDS, words.length - i); n >= 1; n--) {
      const phraseWords = words.slice(i, i + n).map((w) => w.word)
      const ranked = rankProducts(index, phraseWords)
      if (!ranked.length) continue

      const top = ranked[0]
      const adjusted = top.score + 0.015 * n
      if (top.score >= MATCH_THRESHOLD && (!best || adjusted > best.adjusted)) {
        // Produk lain yang skornya nyaris sama disimpan sebagai pilihan alternatif.
        const alternatives = ranked
          .slice(1)
          .filter((r) => r.score >= MATCH_THRESHOLD && top.score - r.score <= TIE_MARGIN)
          .map((r) => r.product)
        best = {
          product: top.product,
          score: top.score,
          adjusted,
          length: n,
          heard: phraseWords.join(' '),
          alternatives,
        }
      }
    }

    if (best) {
      matches.push({
        product: best.product,
        score: Math.min(1, best.score),
        heard: best.heard,
        alternatives: best.alternatives,
        start: words[i].position,
        end: words[i + best.length - 1].position,
      })
      i += best.length
    } else {
      leftovers.push(words[i])
      i += 1
    }
  }

  return { matches, leftovers }
}
