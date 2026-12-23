/**
 * Membaca tulisan di foto nota memakai Tesseract (sumber terbuka), langsung di
 * HP. Tidak ada foto yang dikirim ke server. Mesin dan data bahasa Indonesia
 * diambil dari /tesseract di aplikasi ini sendiri dan disimpan setelah unduhan pertama.
 */

/** Foto besar diperkecil dan dibuat abu-abu supaya cepat dan lebih mudah dibaca. */
async function prepare(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.filter = 'grayscale(1) contrast(1.25)'
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas
}

/**
 * @param {File|Blob} file foto nota
 * @param {(progress: { stage: string, percent: number }) => void} onProgress
 * @returns {Promise<string>} teks nota
 */
export async function readNoteImage(file, onProgress = () => {}) {
  onProgress({ stage: 'Menyiapkan pembaca nota', percent: 5 })
  const [{ createWorker }, image] = await Promise.all([import('tesseract.js'), prepare(file)])
  const worker = await createWorker('ind', 1, {
    workerPath: '/tesseract/worker.min.js',
    corePath: '/tesseract/',
    langPath: '/tesseract',
    gzip: true,
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress({ stage: 'Membaca tulisan', percent: 30 + Math.round(m.progress * 70) })
      else if (m.status?.includes('loading')) onProgress({ stage: 'Mengunduh pembaca nota (sekali saja)', percent: 5 + Math.round((m.progress || 0) * 25) })
    },
  })
  try {
    await worker.setParameters({ preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(image)
    return data.text ?? ''
  } finally {
    await worker.terminate()
  }
}
