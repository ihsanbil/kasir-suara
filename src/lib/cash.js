/**
 * Saran nominal uang tunai yang mungkin diberikan pembeli.
 * Contoh: total Rp24.000 menghasilkan [24.000, 25.000, 30.000, 50.000, 100.000].
 * Caranya: bulatkan total ke atas ke pecahan uang yang umum, lalu ambil
 * beberapa yang terkecil dan unik.
 */
const NOTES = [1000, 5000, 10000, 50000, 100000]

export function suggestCash(total, limit = 4) {
  if (total <= 0) return []
  const options = new Set([total])
  for (const note of NOTES) {
    options.add(Math.ceil(total / note) * note)
  }
  return [...options]
    .filter((n) => n >= total)
    .sort((a, b) => a - b)
    .slice(0, limit + 1)
}
