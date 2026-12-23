/**
 * Aksi asisten: setiap perubahan data (isi struk, stok masuk, ubah harga,
 * lunasi utang) disiapkan dulu sebagai "usulan" yang bisa dibaca pemilik,
 * lalu baru dijalankan setelah pemilik menekan Setujui.
 *
 * Usulan = { title, lines, warning?, apply }. Fungsi apply belum dipanggil
 * sampai pemilik setuju, jadi tidak ada data yang berubah tanpa izin.
 */
import { db } from '../db/database.js'
import { resolveProduct } from './resolve.js'
import { similarity } from '../lib/parser/fuzzy.js'
import { normalizeName } from '../lib/parser/normalize.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { groupDebts, settleCustomer } from '../services/debts.js'
import { restockMany } from '../services/products.js'
import { withComputedStock } from '../lib/recipe.js'

/** Data toko yang dibutuhkan asisten, dibaca dari database lokal (31 hari terakhir). */
export async function loadStoreData() {
  const since = Date.now() - 31 * 86_400_000
  const [products, transactions] = await Promise.all([
    db.products.orderBy('name').toArray().then(withComputedStock),
    db.transactions.where('createdAt').aboveOrEqual(since).toArray(),
  ])
  return { products, transactions }
}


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
 * Menyiapkan usulan untuk satu aksi.
 * @returns {{ title, lines, warning?, apply } | { error: string }}
 */
export function prepareAction(name, args, ctx) {
  const prepare = PREPARERS[name]
  if (!prepare) return { error: `Aksi ${name} tidak dikenal.` }
  return prepare(ctx, args ?? {})
}
