/**
 * Pencocokan nama produk yang tahan salah dengar.
 *
 * Mesin suara sering salah eja: "indomi" untuk "Indomie", "kopi kapalapi"
 * untuk "Kopi Kapal Api", atau "teh es" untuk "Es Teh". Modul ini memberi
 * skor 0 sampai 1 seberapa mirip ucapan dengan sebuah nama produk.
 */

/**
 * Jarak Damerau-Levenshtein (versi optimal string alignment):
 * jumlah minimal sisip, hapus, ganti, atau tukar dua huruf bersebelahan
 * untuk mengubah `a` menjadi `b`. Tukar huruf dihitung satu langkah karena
 * salah ketik dan salah dengar sering berupa huruf yang tertukar.
 */
export function editDistance(a, b) {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  // Tabel (a.length + 1) x (b.length + 1). Baris pertama dan kolom pertama
  // adalah biaya mengubah dari atau ke string kosong.
  const rows = a.length + 1
  const cols = b.length + 1
  const d = Array.from({ length: rows }, (_, i) => {
    const row = new Array(cols).fill(0)
    row[0] = i
    return row
  })
  for (let j = 0; j < cols; j++) d[0][j] = j

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(
        d[i - 1][j] + 1, // hapus
        d[i][j - 1] + 1, // sisip
        d[i - 1][j - 1] + cost, // ganti
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1) // tukar
      }
    }
  }
  return d[rows - 1][cols - 1]
}

/** Kemiripan 0 sampai 1 berdasarkan jarak edit relatif terhadap panjang terpanjang. */
export function similarity(a, b) {
  const longest = Math.max(a.length, b.length)
  if (longest === 0) return 1
  return 1 - editDistance(a, b) / longest
}

/**
 * Kunci fonetik sederhana untuk bahasa Indonesia.
 * Menyamakan ejaan lama dan bunyi yang mirip, supaya "kopi djago" cocok
 * dengan "kopi jago" dan "indomi" cocok dengan "indomie".
 */
export function phoneticKey(text) {
  return text
    .toLowerCase()
    .replace(/\s+/g, '') // spasi sering salah tempat: "kapal api" vs "kapalapi"
    .replace(/dj/g, 'j')
    .replace(/tj/g, 'c')
    .replace(/sj/g, 'sy')
    .replace(/oe/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/v/g, 'f')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/ie\b/g, 'i')
    .replace(/ie/g, 'i')
    .replace(/kh/g, 'k')
    .replace(/(.)\1+/g, '$1') // huruf ganda: "kopii" menjadi "kopi"
    .replace(/h$/g, '') // "teh" sering terdengar "te"
}

/**
 * Skor kemiripan antara frasa yang terdengar dan satu nama (nama asli atau alias).
 * Mengambil skor terbaik dari tiga cara pandang:
 * 1. ejaan apa adanya,
 * 2. kunci fonetik (sedikit didiskon karena lebih longgar),
 * 3. urutan kata diabaikan, untuk kasus "teh es" dan "es teh".
 */
export function nameScore(heard, name) {
  const direct = similarity(heard, name)
  const phonetic = similarity(phoneticKey(heard), phoneticKey(name)) * 0.96
  const sortWords = (s) => s.split(' ').sort().join(' ')
  const unordered = similarity(sortWords(heard), sortWords(name)) * 0.94
  return Math.max(direct, phonetic, unordered)
}

/**
 * Skor untuk ucapan yang lebih pendek dari nama produk, misalnya "indomie"
 * untuk "Indomie Goreng". Setiap kata yang diucapkan harus mirip dengan salah
 * satu kata di nama produk. Skornya sengaja dibuat di bawah kecocokan penuh,
 * supaya kalau ada dua produk berawalan sama, pengguna diminta memilih.
 */
export function partialScore(heardWords, nameWords) {
  if (heardWords.length >= nameWords.length) return 0
  for (const heardWord of heardWords) {
    const best = Math.max(...nameWords.map((w) => similarity(heardWord, w)))
    if (best < 0.8) return 0
  }
  return 0.72 + 0.18 * (heardWords.length / nameWords.length)
}
