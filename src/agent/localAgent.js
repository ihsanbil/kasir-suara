/**
 * Agen cadangan tanpa internet.
 *
 * Kalau Gemini tidak bisa dihubungi (offline, kuota habis, atau belum diatur),
 * permintaan tetap dilayani oleh parser dan asisten buatan sendiri. Hasilnya
 * diubah ke bentuk usulan yang sama, jadi pemilik tetap menyetujui dulu
 * sebelum ada data yang berubah.
 */
import { parseCommand } from '../lib/parser/index.js'
import { answerQuestion } from '../lib/assistant.js'
import { prepareWriteTool } from './tools.js'

/** @returns {{ text?: string, proposals?: object[] }} */
export function runLocalAgent(text, ctx) {
  const answer = answerQuestion(text, ctx)
  if (answer) return { text: answer.text, speech: answer.speech }

  const parsed = parseCommand(text, ctx.products)
  if (parsed.isEmpty) {
    return { text: 'Maaf, saya belum paham. Coba sebut nama barang dan jumlahnya, atau tanya soal omzet, stok, dan utang.' }
  }

  const toItems = (rows) => rows.map((r) => ({ produk: r.product.name, jumlah: r.qty ?? 0 }))
  const calls = []
  if (parsed.clear) calls.push(['kosongkan_struk', {}])
  if (parsed.items.length) calls.push(['tambah_ke_struk', { barang: toItems(parsed.items) }])
  if (parsed.removals.length) calls.push(['hapus_dari_struk', { barang: toItems(parsed.removals) }])
  if (parsed.restocks.length) calls.push(['catat_stok_masuk', { barang: toItems(parsed.restocks).map((i) => ({ ...i, jumlah: i.jumlah || 1 })) }])
  if (typeof parsed.payment === 'number') calls.push(['isi_uang_dibayar', { nominal: parsed.payment }])

  const proposals = calls.map(([name, args]) => prepareWriteTool(name, args, ctx)).filter((p) => !p.error)
  if (parsed.unknown.length && proposals[0]) proposals[0].warning = `Tidak dikenali: ${parsed.unknown.join(', ')}`
  return proposals.length ? { proposals } : { text: 'Maaf, barang itu tidak ada di daftar produk.' }
}
