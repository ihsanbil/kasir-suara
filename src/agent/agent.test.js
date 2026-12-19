import { describe, it, expect, vi } from 'vitest'

// Layanan yang menyentuh IndexedDB diganti tiruan, karena tes berjalan di Node.
vi.mock('../db/database.js', () => ({ db: {} }))
vi.mock('../services/products.js', () => ({ restockMany: vi.fn(async () => {}) }))
vi.mock('../services/debts.js', async () => {
  const actual = await vi.importActual('../services/debts.js')
  return { ...actual, settleCustomer: vi.fn(async () => {}) }
})

const { continueAgent, resolveApproval } = await import('./runAgent.js')
const { runLocalAgent } = await import('./localAgent.js')
const { validateContents } = await import('../../api/agent.js')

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

/** Model palsu yang menjawab sesuai urutan skenario. */
function scriptedModel(replies) {
  const calls = []
  const fn = async (contents) => {
    calls.push(contents)
    return replies.shift()
  }
  fn.calls = calls
  return fn
}

describe('agent loop', () => {
  it('menjalankan alat baca tanpa persetujuan lalu menjawab', async () => {
    const cart = makeCart()
    const model = scriptedModel([
      [{ functionCall: { name: 'cek_stok', args: { produk: 'es teh' } } }],
      [{ text: 'Stok Es Teh tinggal 20 gelas.' }],
    ])
    const result = await continueAgent([{ role: 'user', parts: [{ text: 'stok es teh?' }] }], {
      callModel: model,
      getContext: async () => ({ products, transactions: [], cart }),
    })
    expect(result.status).toBe('done')
    expect(result.text).toContain('20 gelas')
    // Hasil alat dikirim balik ke model sebagai functionResponse.
    const sent = model.calls[1].at(-1).parts[0].functionResponse
    expect(sent.name).toBe('cek_stok')
    expect(sent.response.stok).toBe(20)
  })

  it('berhenti dan meminta persetujuan untuk alat ubah', async () => {
    const cart = makeCart()
    const deps = {
      callModel: scriptedModel([
        [{ functionCall: { name: 'tambah_ke_struk', args: { barang: [{ produk: 'indomi goreng', jumlah: 2 }] } } }],
        [{ text: 'Sudah saya masukkan.' }],
      ]),
      getContext: async () => ({ products, transactions: [], cart }),
    }
    const state = await continueAgent([{ role: 'user', parts: [{ text: 'dua indomie goreng' }] }], deps)
    expect(state.status).toBe('needs_approval')
    expect(state.pending.proposals[0].lines[0]).toContain('Indomie Goreng')
    expect(cart.add).not.toHaveBeenCalled()

    const done = await resolveApproval(state, true, deps)
    expect(cart.add).toHaveBeenCalledWith(products[1], 2, 'suara')
    expect(done.text).toBe('Sudah saya masukkan.')
  })

  it('tidak menjalankan apa pun bila pemilik menolak', async () => {
    const cart = makeCart()
    const model = scriptedModel([
      [{ functionCall: { name: 'kosongkan_struk', args: {} } }],
      [{ text: 'Baik, struk tidak dikosongkan.' }],
    ])
    const deps = { callModel: model, getContext: async () => ({ products, transactions: [], cart }) }
    const state = await continueAgent([{ role: 'user', parts: [{ text: 'kosongkan' }] }], deps)
    await resolveApproval(state, false, deps)
    expect(cart.clear).not.toHaveBeenCalled()
    expect(model.calls[1].at(-1).parts[0].functionResponse.response.hasil).toBe('ditolak')
  })

  it('melaporkan produk yang tidak ada tanpa meminta persetujuan', async () => {
    const cart = makeCart()
    const model = scriptedModel([
      [{ functionCall: { name: 'tambah_ke_struk', args: { barang: [{ produk: 'martabak', jumlah: 1 }] } } }],
      [{ text: 'Martabak tidak ada di daftar.' }],
    ])
    const result = await continueAgent([{ role: 'user', parts: [{ text: 'martabak satu' }] }], {
      callModel: model,
      getContext: async () => ({ products, transactions: [], cart }),
    })
    expect(result.status).toBe('done')
    expect(model.calls[1].at(-1).parts[0].functionResponse.response.hasil).toBe('gagal')
  })
})

describe('agen cadangan offline', () => {
  it('mengubah pesanan menjadi usulan', () => {
    const result = runLocalAgent('dua es teh bayar dua puluh ribu', { products, transactions: [], cart: makeCart() })
    expect(result.proposals.map((p) => p.title)).toEqual(['Tambah ke struk', 'Isi uang dibayar'])
  })

  it('menjawab pertanyaan secara lokal', () => {
    const result = runLocalAgent('stok es teh berapa', { products, transactions: [], cart: makeCart() })
    expect(result.text).toContain('Es Teh tinggal 20')
  })
})

describe('validasi server', () => {
  it('menolak percakapan yang rusak', () => {
    expect(validateContents([])).toBeTruthy()
    expect(validateContents([{ role: 'system', parts: [{ text: 'x' }] }])).toBeTruthy()
    expect(validateContents([{ role: 'user', parts: [{ text: 'halo' }] }])).toBeNull()
  })
})
