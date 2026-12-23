/**
 * Mengubah bilangan bulat menjadi kata dalam bahasa Indonesia.
 * Dipakai untuk membacakan total dan kembalian dengan suara, karena mesin
 * suara browser sering membaca "Rp24.000" dengan aneh.
 *
 * Contoh: terbilang(24500) -> "dua puluh empat ribu lima ratus"
 */
const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']

/** Bilangan 0 sampai 999. */
function belowThousand(n) {
  if (n < 12) return SATUAN[n]
  if (n < 20) return `${SATUAN[n - 10]} belas`
  if (n < 100) {
    const rest = n % 10
    return `${SATUAN[Math.floor(n / 10)]} puluh${rest ? ` ${SATUAN[rest]}` : ''}`
  }
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const head = hundreds === 1 ? 'seratus' : `${SATUAN[hundreds]} ratus`
  return rest ? `${head} ${belowThousand(rest)}` : head
}

const SCALES = [
  { value: 1_000_000_000_000, word: 'triliun' },
  { value: 1_000_000_000, word: 'miliar' },
  { value: 1_000_000, word: 'juta' },
  { value: 1000, word: 'ribu' },
]

export function terbilang(input) {
  let n = Math.floor(Math.abs(Number(input) || 0))
  if (n === 0) return 'nol'

  const parts = []
  for (const { value, word } of SCALES) {
    if (n >= value) {
      const count = Math.floor(n / value)
      n %= value
      // Bahasa Indonesia memakai "seribu", bukan "satu ribu".
      parts.push(count === 1 && word === 'ribu' ? 'seribu' : `${belowThousand(count)} ${word}`)
    }
  }
  if (n > 0) parts.push(belowThousand(n))
  return parts.join(' ')
}

/** Kalimat rupiah lengkap untuk dibacakan. */
export function terbilangRupiah(amount) {
  return `${terbilang(amount)} rupiah`
}
