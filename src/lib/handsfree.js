/**
 * Mode kasir tanpa layar: seluruh transaksi lewat percakapan suara.
 *
 * Kasir bicara, aplikasi menjawab dengan suara, dan setiap perubahan struk
 * dikonfirmasi dengan "ya" atau "tidak" sebelum dijalankan. Cocok untuk kasir
 * yang tangannya sibuk (menggoreng, membungkus) atau kasir tunanetra.
 *
 * Fungsi di sini murni: menerima teks yang terdengar beserta keadaan struk,
 * lalu mengembalikan keadaan baru, aksi yang harus dijalankan, dan kalimat
 * yang diucapkan. Tampilan dan mesin suara diatur oleh komponennya.
 */
import { pickBestTranscript } from './parser/index.js'
import { tokenize } from './parser/normalize.js'
import { terbilang, terbilangRupiah } from './terbilang.js'

const YES = new Set(['ya', 'iya', 'iyah', 'yah', 'betul', 'benar', 'bener', 'oke', 'ok', 'okay', 'boleh', 'lanjut', 'simpan', 'setuju', 'siap', 'sip', 'nggih', 'inggih', 'enggeh', 'leres', 'muhun', 'yoi'])
const NO = new Set(['tidak', 'enggak', 'nggak', 'ngga', 'gak', 'ga', 'jangan', 'batal', 'bukan', 'salah', 'ora', 'mboten', 'henteu', 'teu', 'ulang', 'ulangi'])
const DONE = ['selesai', 'sudah', 'udah', 'itu aja', 'itu saja', 'cukup', 'simpan', 'wis', 'wes', 'geus', 'rampung']
const EXIT = ['keluar mode', 'matikan mode', 'berhenti', 'tutup mode', 'udahan', 'stop']
const TOTAL = ['total berapa', 'berapa total', 'totalnya', 'jumlahnya berapa', 'berapa semua', 'pinten', 'sabaraha']

export const initialHandsfree = { phase: 'listen', pending: null }

/** "ya", "tidak", atau null bila bukan jawaban. "tidak" didahulukan ("ya tidak jadi"). */
export function classifyReply(text) {
  const words = tokenize(text)
  if (words.some((w) => NO.has(w))) return 'no'
  if (words.some((w) => YES.has(w))) return 'yes'
  return null
}

const hasPhrase = (text, phrases) => {
  const clean = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()} `
  return phrases.some((p) => clean.includes(` ${p} `))
}

const qtyWords = (qty) => (Number.isInteger(qty) ? terbilang(qty) : String(qty).replace('.', ' koma '))

/** Menjumlah ulang struk seandainya perintah diterapkan, supaya total yang diucapkan tepat. */
export function simulateTotal(lines, parsed) {
  const map = new Map(parsed.clear ? [] : lines.map((l) => [l.productId, { price: l.price, qty: l.qty }]))
  for (const row of parsed.items) {
    const line = map.get(row.product.id) ?? { price: row.product.price, qty: 0 }
    map.set(row.product.id, { ...line, qty: line.qty + row.qty })
  }
  for (const row of parsed.removals) {
    const line = map.get(row.product.id)
    if (!line) continue
    const qty = row.qty == null ? 0 : Math.max(0, line.qty - row.qty)
    map.set(row.product.id, { ...line, qty })
  }
  return [...map.values()].reduce((s, l) => s + Math.round(l.price * l.qty), 0)
}

/** Kalimat ringkas tentang perintah yang menunggu konfirmasi. */
export function describeParsed(parsed) {
  const parts = []
  if (parsed.clear) parts.push('kosongkan struk')
  for (const row of parsed.items) parts.push(`${qtyWords(row.qty)} ${row.product.name}`)
  for (const row of parsed.removals) parts.push(row.qty == null ? `hapus ${row.product.name}` : `kurangi ${row.product.name} ${qtyWords(row.qty)}`)
  let sentence = parts.join(', ')
  if (parsed.payment !== null) sentence += `${sentence ? ', ' : ''}bayar ${parsed.payment === 'exact' ? 'uang pas' : terbilangRupiah(parsed.payment)}`
  if (parsed.unknown.length) sentence += `. Kata ${parsed.unknown.join(', ')} tidak dikenali`
  return sentence
}

function paymentSummary(total, payment) {
  const paid = payment === 'exact' || payment == null ? total : payment
  const change = paid - total
  return { paid, change }
}

/**
 * @param {{phase:string,pending:object|null}} state
 * @param {string[]} transcripts kemungkinan teks dari pengenal suara
 * @param {{ products: object[], lines: object[], total: number, payment: number|'exact'|null }} ctx
 * @returns {{ state, actions: object[], say: string }}
 */
export function handsfreeStep(state, transcripts, ctx) {
  const text = transcripts[0] ?? ''
  const listen = { phase: 'listen', pending: null }

  if (hasPhrase(text, EXIT)) return { state: listen, actions: [{ type: 'exit' }], say: 'Mode tanpa layar dimatikan.' }

  if (state.phase === 'confirmOrder') {
    const reply = classifyReply(text)
    if (reply === 'yes') {
      const newTotal = simulateTotal(ctx.lines, state.pending)
      return { state: listen, actions: [{ type: 'apply', parsed: state.pending }], say: `Masuk. Total ${terbilangRupiah(newTotal)}.` }
    }
    if (reply === 'no') return { state: listen, actions: [], say: 'Dibatalkan. Silakan sebut lagi.' }
    // Bukan jawaban: mungkin kasir langsung meralat pesanan.
  }

  if (state.phase === 'confirmSave') {
    const reply = classifyReply(text)
    if (reply === 'yes') {
      const { paid, change } = paymentSummary(ctx.total, ctx.payment)
      if (change < 0) return { state: listen, actions: [], say: `Uangnya kurang ${terbilangRupiah(-change)}. Sebut bayar berapa.` }
      return {
        state: listen,
        actions: [{ type: 'save', method: 'tunai', paid }],
        say: change > 0 ? `Tersimpan. Kembalian ${terbilangRupiah(change)}.` : 'Tersimpan. Uang pas.',
      }
    }
    if (reply === 'no') return { state: listen, actions: [], say: 'Baik, lanjut.' }
  }

  if (hasPhrase(text, TOTAL)) {
    return { state, actions: [], say: ctx.lines.length ? `Total ${terbilangRupiah(ctx.total)}.` : 'Struk masih kosong.' }
  }

  const best = pickBestTranscript(transcripts, ctx.products)
  const parsed = best?.parsed
  const changesCart = parsed && (parsed.items.length || parsed.removals.length || parsed.clear)

  if (!changesCart && hasPhrase(text, DONE)) {
    if (!ctx.lines.length) return { state: listen, actions: [], say: 'Struk masih kosong. Sebut pesanannya dulu.' }
    const payment = parsed?.payment ?? ctx.payment
    const { paid, change } = paymentSummary(ctx.total, payment)
    const actions = parsed?.payment != null ? [{ type: 'pay', amount: parsed.payment }] : []
    let say = `Total ${terbilangRupiah(ctx.total)}`
    if (payment != null && payment !== 'exact') say += change >= 0 ? `, bayar ${terbilangRupiah(paid)}, kembalian ${terbilangRupiah(change)}` : `, uangnya kurang ${terbilangRupiah(-change)}`
    else say += ', uang pas'
    return { state: { phase: 'confirmSave', pending: null }, actions, say: `${say}. Simpan?` }
  }

  if (changesCart) {
    return { state: { phase: 'confirmOrder', pending: parsed }, actions: [], say: `${describeParsed(parsed)}. Betul?` }
  }

  if (parsed && parsed.payment !== null) {
    const { change } = paymentSummary(ctx.total, parsed.payment)
    const say = parsed.payment === 'exact' ? 'Uang pas.' : change >= 0 ? `Bayar ${terbilangRupiah(parsed.payment)}, kembalian ${terbilangRupiah(change)}.` : `Bayar ${terbilangRupiah(parsed.payment)}, masih kurang ${terbilangRupiah(-change)}.`
    return { state: listen, actions: [{ type: 'pay', amount: parsed.payment }], say }
  }

  if (state.phase !== 'listen') return { state, actions: [], say: 'Jawab ya atau tidak.' }
  return { state: listen, actions: [], say: 'Belum paham. Sebut pesanan, atau bilang selesai.' }
}
