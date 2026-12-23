import { describe, it, expect, vi } from 'vitest'

// Layanan yang menyentuh IndexedDB diganti tiruan, karena tes berjalan di Node.
vi.mock('../db/database.js', () => ({ db: {} }))
vi.mock('../services/products.js', () => ({ restockMany: vi.fn(async () => {}) }))
vi.mock('../services/debts.js', async () => {
  const actual = await vi.importActual('../services/debts.js')
  return { ...actual, settleCustomer: vi.fn(async () => {}) }
})

const { handleRequest } = await import('./handleRequest.js')
const { prepareAction } = await import('./actions.js')

const products = [
  { id: 1, name: 'Es Teh', aliases: [], price: 3000, cost: 1000, stock: 20, minStock: 5, unit: 'gelas' },
  { id: 2, name: 'Indomie Goreng', aliases: [], price: 7000, cost: 3500, stock: 10, minStock: 3, unit: 'porsi' },
]

function makeCart() {
  const cart = { lines: [], total: 0, payment: null }
  cart.add = vi.fn((product, qty) => cart.lines.push({ productId: product.id, name: product.name, price: product.price, qty }))
  cart.remove = vi.fn()
  cart.clear = vi.fn()
  cart.setPayment = vi.fn()
  return cart
}

describe('aksi asisten', () => {
  it('menyiapkan usulan tanpa langsung menjalankannya', () => {
    const cart = makeCart()
    const proposal = prepareAction('tambah_ke_struk', { barang: [{ produk: 'indomi goreng', jumlah: 2 }] }, { products, transactions: [], cart })
    expect(proposal.lines[0]).toContain('Indomie Goreng')
    expect(cart.add).not.toHaveBeenCalled()
    proposal.apply()
    expect(cart.add).toHaveBeenCalledWith(products[1], 2, 'suara')
  })

  it('menolak produk yang tidak ada', () => {
    const proposal = prepareAction('tambah_ke_struk', { barang: [{ produk: 'martabak', jumlah: 1 }] }, { products, transactions: [], cart: makeCart() })
    expect(proposal.error).toContain('martabak')
  })
})

describe('permintaan ke asisten', () => {
  it('mengubah pesanan menjadi usulan', () => {
    const result = handleRequest('dua es teh bayar dua puluh ribu', { products, transactions: [], cart: makeCart() })
    expect(result.proposals.map((p) => p.title)).toEqual(['Tambah ke struk', 'Isi uang dibayar'])
  })

  it('menjawab pertanyaan secara lokal', () => {
    const result = handleRequest('stok es teh berapa', { products, transactions: [], cart: makeCart() })
    expect(result.text).toContain('Es Teh tinggal 20')
  })
})
