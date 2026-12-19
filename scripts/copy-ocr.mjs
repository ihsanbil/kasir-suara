// Menyalin mesin baca nota (Tesseract) dan data bahasa Indonesia ke public/tesseract,
// supaya foto nota dibaca di HP sendiri tanpa layanan luar.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const out = join(process.cwd(), 'public', 'tesseract')
mkdirSync(out, { recursive: true })

const core = dirname(require.resolve('tesseract.js-core/package.json'))
for (const name of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  copyFileSync(join(core, name), join(out, name))
}
const tess = dirname(require.resolve('tesseract.js/package.json'))
copyFileSync(join(tess, 'dist', 'worker.min.js'), join(out, 'worker.min.js'))
const lang = dirname(require.resolve('@tesseract.js-data/ind/package.json'))
copyFileSync(join(lang, '4.0.0_best_int', 'ind.traineddata.gz'), join(out, 'ind.traineddata.gz'))
console.log('Mesin baca nota disalin ke public/tesseract')
