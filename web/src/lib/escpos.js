/**
 * Pengubah baris struk menjadi perintah ESC/POS, bahasa yang dipahami hampir
 * semua printer kasir termal (termasuk printer Bluetooth 58 mm yang murah).
 *
 * Referensi perintah yang dipakai:
 *   ESC @        : reset printer
 *   ESC a n      : rata (0 kiri, 1 tengah)
 *   ESC E n      : tebal (1 nyala, 0 mati)
 *   GS ! n       : ukuran huruf (0x11 = dua kali lebar dan tinggi)
 *   ESC d n      : maju n baris
 *   GS V 66 0    : potong kertas (diabaikan printer tanpa pemotong)
 */
const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

/**
 * Printer termal umumnya hanya mengenal huruf ASCII. Huruf beraksen
 * dibuang tandanya ("é" menjadi "e"), sisanya diganti tanda tanya.
 */
export function toAscii(text) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?')
}

/**
 * @param {{ text: string, style?: 'title' | 'bold' }[]} lines hasil buildReceiptLines
 * @returns {Uint8Array}
 */
export function encodeReceipt(lines) {
  const bytes = [ESC, 0x40]
  for (const line of lines) {
    if (line.style === 'title') {
      // Judul toko dicetak tebal. Ukuran tetap normal supaya lebar baris tidak berubah.
      bytes.push(ESC, 0x45, 1)
      bytes.push(...Array.from(toAscii(line.text), (c) => c.charCodeAt(0)), LF)
      bytes.push(ESC, 0x45, 0)
    } else if (line.style === 'bold') {
      bytes.push(ESC, 0x45, 1)
      bytes.push(...Array.from(toAscii(line.text), (c) => c.charCodeAt(0)), LF)
      bytes.push(ESC, 0x45, 0)
    } else {
      bytes.push(...Array.from(toAscii(line.text), (c) => c.charCodeAt(0)), LF)
    }
  }
  bytes.push(ESC, 0x64, 4) // beri jarak supaya struk bisa disobek
  bytes.push(GS, 0x56, 66, 0)
  return new Uint8Array(bytes)
}
