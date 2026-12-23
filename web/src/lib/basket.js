/**
 * Analisis keranjang belanja (market basket analysis).
 *
 * Mencari pasangan barang yang sering dibeli bersama dalam satu struk.
 * Tiga ukuran yang dipakai:
 *
 *   support(A,B)    = struk berisi A dan B / semua struk
 *   confidence(A→B) = struk berisi A dan B / struk berisi A
 *                     "dari pembeli A, berapa persen juga membeli B"
 *   lift(A→B)       = confidence(A→B) / support(B)
 *                     "berapa kali lebih sering dari kebetulan".
 *                     Lift 1 berarti tidak ada hubungan, di atas 1 berarti saling menarik.
 *
 * Lift penting supaya barang yang memang laris (misalnya es teh) tidak
 * dianggap "berpasangan" dengan semua barang lain.
 */

/** Pasangan harus muncul minimal sekian kali supaya tidak kebetulan. */
export const MIN_PAIR_COUNT = 3
/** Lift minimal agar pasangan dianggap menarik. */
export const MIN_LIFT = 1.2

/**
 * @param {object[]} transactions
 * @returns {{ total: number, itemCounts: Map, pairs: object[], names: Map }}
 */
export function analyzeBaskets(transactions) {
  const itemCounts = new Map()
  const pairCounts = new Map()
  const names = new Map()
  let total = 0

  for (const trx of transactions) {
    if (trx.status === 'batal') continue
    // Satu barang dihitung sekali per struk, berapa pun jumlahnya.
    const ids = [...new Set(trx.items.map((i) => i.productId).filter((id) => id != null))].sort((a, b) => a - b)
    if (!ids.length) continue
    total += 1
    for (const item of trx.items) names.set(item.productId, item.name)
    for (const id of ids) itemCounts.set(id, (itemCounts.get(id) ?? 0) + 1)
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]}|${ids[j]}`
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1)
      }
    }
  }

  const pairs = []
  for (const [key, count] of pairCounts) {
    const [a, b] = key.split('|').map(Number)
    const countA = itemCounts.get(a)
    const countB = itemCounts.get(b)
    const support = count / total
    // Lift simetris: P(A dan B) / (P(A) x P(B)).
    const lift = support / ((countA / total) * (countB / total))
    pairs.push({ a, b, count, support, confidenceAB: count / countA, confidenceBA: count / countB, lift })
  }
  pairs.sort((x, y) => y.lift * Math.log2(1 + y.count) - x.lift * Math.log2(1 + x.count))
  return { total, itemCounts, pairs, names }
}

/** Pasangan yang layak dijadikan paket, beserta saran harga paket (hemat sekitar 5%, dibulatkan ke Rp500). */
export function bundleSuggestions(analysis, products, limit = 3) {
  const byId = new Map(products.map((p) => [p.id, p]))
  return analysis.pairs
    .filter((p) => p.count >= MIN_PAIR_COUNT && p.lift >= MIN_LIFT && byId.has(p.a) && byId.has(p.b))
    .slice(0, limit)
    .map((pair) => {
      const first = byId.get(pair.a)
      const second = byId.get(pair.b)
      const normalPrice = first.price + second.price
      const bundlePrice = Math.floor((normalPrice * 0.95) / 500) * 500
      return { ...pair, products: [first, second], normalPrice, bundlePrice }
    })
}

/**
 * Saran tawaran tambahan untuk struk yang sedang dibuat: barang yang sering
 * dibeli bersama isi struk, tapi belum ada di struk.
 */
export function crossSellSuggestions(analysis, cartProductIds, products, limit = 2) {
  const inCart = new Set(cartProductIds)
  const byId = new Map(products.map((p) => [p.id, p]))
  const best = new Map()
  for (const pair of analysis.pairs) {
    if (pair.count < MIN_PAIR_COUNT || pair.lift < MIN_LIFT) continue
    const directions = [
      [pair.a, pair.b, pair.confidenceAB],
      [pair.b, pair.a, pair.confidenceBA],
    ]
    for (const [from, to, confidence] of directions) {
      if (!inCart.has(from) || inCart.has(to) || !byId.has(to) || confidence < 0.25) continue
      const previous = best.get(to)
      if (!previous || confidence > previous.confidence) {
        best.set(to, { product: byId.get(to), because: byId.get(from) ?? { name: analysis.names.get(from) }, confidence })
      }
    }
  }
  return [...best.values()].sort((x, y) => y.confidence - x.confidence).slice(0, limit)
}
