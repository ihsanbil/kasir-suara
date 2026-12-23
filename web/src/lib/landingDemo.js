/**
 * Warung contoh di halaman depan. Pesanannya dibaca parser kasir yang asli,
 * jadi yang dicoba pengunjung sama dengan yang dipakai pemilik warung.
 */
import { pickBestTranscript } from './parser/parseCommand.js'
import { rupiah } from './format.js'

export const GOODS = [
  { id: 'kopi', name: 'Kopi', price: 4000, aliases: ['kopi hitam', 'kopi item'] },
  { id: 'esteh', name: 'Es teh', price: 3000, aliases: ['teh es', 'es teh manis'] },
  { id: 'gorengan', name: 'Gorengan', price: 1000, aliases: ['bakwan', 'tahu isi'] },
  { id: 'migoreng', name: 'Mi goreng', price: 8000, aliases: ['mie goreng', 'indomie goreng', 'indomie', 'mie'] },
  { id: 'telur', name: 'Telur', price: 2500, aliases: ['telor', 'endog', 'ndog'] },
  { id: 'kerupuk', name: 'Kerupuk', price: 2000, aliases: ['krupuk', 'kurupuk'] },
  { id: 'nasiuduk', name: 'Nasi uduk', price: 7000, aliases: ['nasi', 'sega uduk'] },
  { id: 'air', name: 'Air mineral', price: 4000, aliases: ['aqua', 'air putih'] },
]

/** Kalimat yang bisa langsung dicoba. `keep` berarti melanjutkan struk yang sedang jalan. */
export const PHRASES = [
  { lang: 'Indonesia', text: 'Kopi dua, gorengan tiga, es teh satu' },
  { lang: 'Jawa', text: 'Es teh loro karo gorengan telu, bayar selawe' },
  { lang: 'Sunda', text: 'Kopi hiji jeung endog dua, bayar dua puluh' },
  { lang: 'Berubah pikiran', text: 'Gorengannya nggak jadi', keep: true },
]

export const EMPTY = { lines: [], paid: null }
const MAX_QTY = 99

export const priceOf = (id) => GOODS.find((g) => g.id === id)?.price ?? 0
export const totalOf = (lines) => lines.reduce((sum, l) => sum + l.qty * priceOf(l.id), 0)

/** Struk yang sudah dibayar tidak ditambah lagi: barang berikutnya milik pembeli baru. */
const openLines = (order) => (order.paid === null ? order.lines : [])

export function addItem(order, id, qty = 1) {
  const lines = openLines(order)
  const found = lines.some((l) => l.id === id)
  const next = found
    ? lines.map((l) => (l.id === id ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l))
    : [...lines, { id, qty: Math.min(MAX_QTY, qty) }]
  return { lines: next, paid: null }
}

function removeItem(order, id, qty) {
  const lines = order.lines
    .map((l) => (l.id === id ? { ...l, qty: qty === null ? 0 : l.qty - qty } : l))
    .filter((l) => l.qty > 0)
  return { lines, paid: null }
}

/**
 * Menjalankan satu ucapan atau ketikan.
 * @param {{ lines: object[], paid: number | null }} order struk saat ini
 * @param {string[]} transcripts kemungkinan teks dari mesin suara, atau satu ketikan
 * @returns {{ order: object, note: string }} note berisi arahan bila ada yang tidak terbaca
 */
export function applySpeech(order, transcripts) {
  const best = pickBestTranscript(transcripts, GOODS)
  if (!best || best.parsed.isEmpty) {
    return { order, note: 'Barang itu tidak ada di warung contoh ini. Coba sebut kopi, es teh, atau gorengan.' }
  }
  const { parsed } = best
  let next = parsed.clear ? EMPTY : order
  for (const row of parsed.items) next = addItem(next, row.product.id, row.qty)
  for (const row of parsed.removals) next = removeItem(next, row.product.id, row.qty)

  let note = parsed.unknown.length ? `"${parsed.unknown.join(' ')}" tidak ada di warung contoh ini, jadi dilewati.` : ''
  if (parsed.payment !== null) {
    const total = totalOf(next.lines)
    const paid = parsed.payment === 'exact' ? total : parsed.payment
    if (!total) note = 'Belum ada barang di struk. Sebut pesanannya dulu, baru bayar.'
    else if (paid < total) note = `Uangnya kurang ${rupiah(total - paid)}.`
    else next = { ...next, paid }
  }
  return { order: next, note }
}
