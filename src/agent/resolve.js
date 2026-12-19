/**
 * Mencocokkan nama produk dari agen AI ke produk sungguhan di database,
 * memakai pencocok ejaan yang sama dengan parser kasir. Jadi walaupun model
 * menulis "indomi goreng", yang masuk tetap produk "Indomie Goreng".
 */
import { buildIndex, rankProducts, MATCH_THRESHOLD } from '../lib/parser/matcher.js'
import { normalizeName } from '../lib/parser/normalize.js'

export function resolveProduct(name, products) {
  const words = normalizeName(String(name ?? '')).split(' ').filter(Boolean)
  if (!words.length) return null
  const ranked = rankProducts(buildIndex(products), words)
  const top = ranked[0]
  if (!top || top.score < MATCH_THRESHOLD) return null
  return top.product
}
