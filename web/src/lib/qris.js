/**
 * QRIS statis menjadi QRIS bernominal, tanpa server.
 *
 * Isi kode QRIS mengikuti standar EMVCo: deretan data TLV (tag 2 digit,
 * panjang 2 digit, lalu isinya). Kode statis punya tag 01 bernilai "11" dan
 * tanpa nominal. Untuk membuatnya bernominal:
 *   1. tag 01 diubah menjadi "12" (sekali pakai, bernominal),
 *   2. tag 54 (nominal transaksi) disisipkan sesuai urutan tag,
 *   3. tanda cek CRC16 di tag 63 dihitung ulang.
 * Rekening tujuan tidak diubah sama sekali, jadi uang tetap masuk ke merchant
 * pemilik QRIS. Konfirmasi pembayaran tetap dicek di aplikasi QRIS merchant.
 */

/** CRC-16/CCITT-FALSE (poly 0x1021, awal 0xFFFF), seperti yang dipakai QRIS. */
export function crc16(text) {
  let crc = 0xffff
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** Memecah teks TLV menjadi daftar { tag, value }. Melempar Error bila rusak. */
export function parseTlv(text) {
  const fields = []
  let i = 0
  while (i < text.length) {
    const tag = text.slice(i, i + 2)
    const length = Number(text.slice(i + 2, i + 4))
    if (!/^\d{2}$/.test(tag) || !Number.isInteger(length)) throw new Error('Format kode QRIS tidak dikenali.')
    const value = text.slice(i + 4, i + 4 + length)
    if (value.length !== length) throw new Error('Kode QRIS terpotong.')
    fields.push({ tag, value })
    i += 4 + length
  }
  return fields
}

const field = (tag, value) => `${tag}${String(value.length).padStart(2, '0')}${value}`

/**
 * Memeriksa kode QRIS dan mengambil data penting.
 * @returns {{ merchant: string, city: string, dynamic: boolean }}
 */
export function readQris(payload) {
  const text = String(payload ?? '').trim()
  if (!text.startsWith('000201')) throw new Error('Ini bukan kode QRIS.')
  const fields = parseTlv(text)
  const crcField = fields[fields.length - 1]
  if (crcField?.tag !== '63') throw new Error('Kode QRIS tidak lengkap.')
  if (crc16(text.slice(0, -4)) !== crcField.value.toUpperCase()) throw new Error('Tanda cek kode QRIS tidak cocok. Coba foto ulang dengan lebih jelas.')
  if (!/ID\.CO\.QRIS/i.test(text) && !fields.some((f) => Number(f.tag) >= 26 && Number(f.tag) <= 51)) throw new Error('Kode ini tidak memuat data merchant QRIS.')
  const get = (tag) => fields.find((f) => f.tag === tag)?.value ?? ''
  return { merchant: get('59'), city: get('60'), dynamic: get('01') === '12' }
}

/**
 * Membuat kode QRIS bernominal dari kode statis.
 * @param {string} payload isi QRIS statis milik toko
 * @param {number} amount nominal dalam rupiah (bilangan bulat)
 */
export function makeDynamicQris(payload, amount) {
  readQris(payload) // pastikan kode asli sah
  const value = Math.round(Number(amount))
  if (!Number.isFinite(value) || value <= 0) throw new Error('Nominal harus lebih dari nol.')
  const fields = parseTlv(payload.trim()).filter((f) => f.tag !== '63' && f.tag !== '54')
  const updated = fields.map((f) => (f.tag === '01' ? { ...f, value: '12' } : f))
  if (!updated.some((f) => f.tag === '01')) updated.splice(1, 0, { tag: '01', value: '12' })
  // Sisipkan nominal di posisi urut tag (biasanya setelah tag 53, mata uang).
  const at = updated.findIndex((f) => Number(f.tag) > 54)
  updated.splice(at === -1 ? updated.length : at, 0, { tag: '54', value: String(value) })
  const body = updated.map((f) => field(f.tag, f.value)).join('') + '6304'
  return body + crc16(body)
}
