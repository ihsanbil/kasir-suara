/**
 * Pelaksana alat agen AI di sisi aplikasi.
 *
 * Data toko tidak pernah dikirim utuh ke server. Saat Gemini meminta alat
 * baca, aplikasi menjalankannya di HP dan hanya mengirim ringkasan yang
 * diperlukan. Alat ubah disiapkan dulu sebagai "usulan" yang bisa dibaca
 * pemilik, dan baru dijalankan setelah disetujui.
 */
import { db } from '../db/database.js'
import { resolveProduct } from './resolve.js'
import { summarize, bestSellers } from '../lib/report.js'
import { forecastProduct, shoppingList, daysLeftLabel } from '../lib/forecast.js'
import { detectPeriod } from '../lib/assistant.js'
import { similarity } from '../lib/parser/fuzzy.js'
import { normalizeName } from '../lib/parser/normalize.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { groupDebts, settleCustomer } from '../services/debts.js'
import { restockMany } from '../services/products.js'

const PERIOD_WORDS = { hari_ini: [], kemarin: ['kemarin'], '7_hari': ['minggu'], '30_hari': ['bulan'] }

/** Data yang dibutuhkan alat, dibaca dari database lokal. */
export async function loadAgentData() {
  const since = Date.now() - 31 * 86_400_000
  const [products, transactions] = await Promise.all([
    db.products.orderBy('name').toArray(),
    db.transactions.where('createdAt').aboveOrEqual(since).toArray(),
  ])
  return { products, transactions }
}

// ---------------------------------------------------------------------------
// Alat baca
// ---------------------------------------------------------------------------

const READERS = {
  lihat_produk: ({ products }) => ({
    produk: products.map((p) => ({
      nama: p.name,
      harga: p.price,
      stok: p.stock,
      satuan: p.unit,
      kategori: p.category,
      nama_lain: p.aliases ?? [],
    })),
  }),

  lihat_struk: ({ cart }) => ({
    barang: cart.lines.map((l) => ({ nama: l.name, jumlah: l.qty, harga: l.price, subtotal: l.price * l.qty })),
    total: cart.total,
    uang_dibayar: cart.payment === 'exact' ? cart.total : cart.payment,
  }),

  laporan_penjualan: ({ transactions }, { periode = 'hari_ini' }) => {
    const period = detectPeriod(PERIOD_WORDS[periode] ?? [])
    const inRange = transactions.filter((t) => t.createdAt >= period.from && t.createdAt < period.to)
    const s = summarize(inRange)
    return {
      periode: period.label,
      omzet: s.revenue,
      laba_kotor: s.grossProfit,
      jumlah_transaksi: s.count,
      rata_rata_belanja: s.average,
      belum_dibayar: s.unpaid,
      terlaris: bestSellers(inRange, 3).map((b) => ({ nama: b.name, terjual: b.qty })),
    }
  },

  cek_stok: ({ products, transactions }, { produk }) => {
    const product = resolveProduct(produk, products)
    if (!product) return { error: `Produk "${produk}" tidak ada di daftar.` }
    const f = forecastProduct(product, transactions)
    return {
      nama: product.name,
      stok: product.stock,
      satuan: product.unit,
      batas_minimum: product.minStock,
      laku_per_hari: Math.round(f.perDay * 10) / 10,
      ramalan: daysLeftLabel(f.daysLeft) ?? 'belum pernah terjual',
    }
  },

  rencana_belanja: ({ products, transactions }) => ({
    belanja: shoppingList(products, transactions).map((r) => ({
      nama: r.product.name,
      sisa: r.product.stock,
      beli: r.suggestQty,
      satuan: r.product.unit,
      perkiraan_modal: (r.product.cost || 0) * r.suggestQty,
    })),
  }),

  daftar_utang: ({ transactions }) => ({
    utang: groupDebts(transactions).map((g) => ({ pelanggan: g.name, total: g.total, jumlah_catatan: g.transactions.length })),
  }),
}

export function runReadTool(name, args, ctx) {
  const reader = READERS[name]
  if (!reader) return { error: `Alat ${name} tidak dikenal.` }
  return reader(ctx, args ?? {})
}

// ---------------------------------------------------------------------------
// Alat ubah: disiapkan sebagai usulan, dijalankan setelah disetujui
// ---------------------------------------------------------------------------

/**
 * Mengubah daftar barang dari model menjadi produk sungguhan.
 * Barang yang tidak dikenali dikembalikan terpisah supaya model bisa diberi tahu.
 */
function resolveItems(barang, products) {
  const rows = []
  const unknown = []
  for (const item of Array.isArray(barang) ? barang : []) {
    const product = resolveProduct(item?.produk, products)
    const qty = Number(item?.jumlah)
    if (!product) unknown.push(String(item?.produk ?? ''))
    else rows.push({ product, qty: Number.isFinite(qty) && qty >= 0 ? qty : 1 })
  }
  return { rows, unknown }
}

function findDebtor(name, transactions) {
  const target = normalizeName(String(name ?? '')).replace(/^(pak|bu|mas|mbak|bang|kak)\s+/, '')
  let best = null
  for (const group of groupDebts(transactions)) {
    const core = normalizeName(group.name).replace(/^(pak|bu|mas|mbak|bang|kak)\s+/, '')
    const score = similarity(target, core)
    if (score >= 0.75 && (!best || score > best.score)) best = { group, score }
  }
  return best?.group ?? null
}

const PREPARERS = {
  tambah_ke_struk({ products, cart }, { barang }) {
    const { rows, unknown } = resolveItems(barang, products)
    if (!rows.length) return { error: `Produk tidak ditemukan: ${unknown.join(', ') || 'kosong'}.` }
    return {
      title: 'Tambah ke struk',
      lines: rows.map((r) => `${formatNumber(r.qty)} ${r.product.name}, ${rupiah(r.product.price * r.qty)}`),
      warning: unknown.length ? `Tidak dikenali: ${unknown.join(', ')}` : null,
      apply: () => {
        for (const r of rows) if (r.qty > 0) cart.add(r.product, r.qty, 'suara')
        return { hasil: 'berhasil', ditambahkan: rows.map((r) => `${r.qty} ${r.product.name}`), tidak_dikenali: unknown }
      },
    }
  },

  hapus_dari_struk({ products, cart }, { barang }) {
    const { rows, unknown } = resolveItems(barang, products)
    if (!rows.length) return { error: `Produk tidak ditemukan: ${unknown.join(', ') || 'kosong'}.` }
    return {
      title: 'Hapus dari struk',
      lines: rows.map((r) => (r.qty > 0 ? `Kurangi ${formatNumber(r.qty)} ${r.product.name}` : `Hapus semua ${r.product.name}`)),
      apply: () => {
        for (const r of rows) cart.remove(r.product.id, r.qty > 0 ? r.qty : null)
        return { hasil: 'berhasil' }
      },
    }
  },

  kosongkan_struk({ cart }) {
    return {
      title: 'Kosongkan struk',
      lines: [`${cart.lines.length} jenis barang di struk yang sedang dibuat akan dihapus.`],
      apply: () => {
        cart.clear()
        return { hasil: 'berhasil' }
      },
    }
  },

  isi_uang_dibayar({ cart }, { nominal }) {
    const amount = Math.round(Number(nominal))
    if (!Number.isFinite(amount) || amount <= 0) return { error: 'Nominal uang tidak valid.' }
    return {
      title: 'Isi uang dibayar',
      lines: [`Uang diterima ${rupiah(amount)}${cart.total ? `, kembalian ${rupiah(Math.max(0, amount - cart.total))}` : ''}`],
      apply: () => {
        cart.setPayment(amount)
        return { hasil: 'berhasil', kembalian: Math.max(0, amount - cart.total) }
      },
    }
  },

  catat_stok_masuk({ products }, { barang }) {
    const { rows, unknown } = resolveItems(barang, products)
    const valid = rows.filter((r) => r.qty > 0)
    if (!valid.length) return { error: `Produk tidak ditemukan: ${unknown.join(', ') || 'kosong'}.` }
    return {
      title: 'Catat stok masuk',
      lines: valid.map((r) => `${r.product.name} +${formatNumber(r.qty)} ${r.product.unit}, jadi ${formatNumber(r.product.stock + r.qty)}`),
      warning: unknown.length ? `Tidak dikenali: ${unknown.join(', ')}` : null,
      apply: async () => {
        await restockMany(valid.map((r) => ({ productId: r.product.id, qty: r.qty })))
        return { hasil: 'berhasil' }
      },
    }
  },

  ubah_harga({ products }, { produk, harga_baru }) {
    const product = resolveProduct(produk, products)
    const price = Math.round(Number(harga_baru))
    if (!product) return { error: `Produk "${produk}" tidak ada di daftar.` }
    if (!Number.isFinite(price) || price <= 0) return { error: 'Harga baru tidak valid.' }
    return {
      title: 'Ubah harga',
      lines: [`${product.name}: ${rupiah(product.price)} menjadi ${rupiah(price)}`],
      apply: async () => {
        await db.products.update(product.id, { price, updatedAt: Date.now() })
        return { hasil: 'berhasil' }
      },
    }
  },

  tandai_utang_lunas({ transactions }, { pelanggan }) {
    const group = findDebtor(pelanggan, transactions)
    if (!group) return { error: `Tidak ada utang atas nama "${pelanggan}".` }
    return {
      title: 'Tandai utang lunas',
      lines: [`${group.name}: ${group.transactions.length} catatan, total ${rupiah(group.total)}`],
      apply: async () => {
        await settleCustomer(group.key)
        return { hasil: 'berhasil' }
      },
    }
  },
}

/**
 * Menyiapkan usulan dari permintaan alat ubah.
 * @returns {{ title, lines, warning?, apply } | { error: string }}
 */
export function prepareWriteTool(name, args, ctx) {
  const prepare = PREPARERS[name]
  if (!prepare) return { error: `Alat ${name} tidak dikenal.` }
  return prepare(ctx, args ?? {})
}

/** Nama alat dalam bahasa manusia, untuk ditampilkan saat agen bekerja. */
export const TOOL_LABELS = {
  lihat_produk: 'Melihat daftar produk',
  lihat_struk: 'Melihat isi struk',
  laporan_penjualan: 'Membaca laporan penjualan',
  cek_stok: 'Mengecek stok',
  rencana_belanja: 'Menghitung rencana belanja',
  daftar_utang: 'Membuka buku utang',
}
