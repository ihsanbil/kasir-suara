/**
 * Membaca isi kode QR dari foto atau gambar QRIS yang diunggah pemilik.
 * Memakai BarcodeDetector bawaan Chrome bila ada, dan pustaka jsQR sebagai cadangan.
 */
async function loadBitmap(file) {
  if ('createImageBitmap' in window) return createImageBitmap(file)
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

export async function readQrFromImage(file) {
  const bitmap = await loadBitmap(file)
  if ('BarcodeDetector' in window) {
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      const [code] = await detector.detect(bitmap)
      if (code?.rawValue) return code.rawValue
    } catch {
      // lanjut ke jsQR
    }
  }
  const { default: jsQR } = await import('jsqr')
  // Gambar besar diperkecil supaya cepat; QR tetap terbaca.
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const result = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })
  if (!result?.data) throw new Error('Kode QR tidak terbaca. Pastikan gambar QRIS jelas, tidak terpotong, dan tidak buram.')
  return result.data
}
