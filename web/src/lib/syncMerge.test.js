import { describe, expect, it } from 'vitest'
import { mergeStores, sameStore } from './syncMerge.js'

const base = () => ({
  products: [
    { id: 1, name: 'Kopi', price: 4000, stock: 50, createdAt: 100, editedAt: 100 },
    { id: 2, name: 'Es Teh', price: 3000, stock: 80, createdAt: 100, editedAt: 100 },
  ],
  transactions: [],
  stockMoves: [],
  settings: [{ key: 'storeName', value: 'Warung Bu Sri', updatedAt: 100 }],
  expenses: [],
  closings: [],
})
const clone = (x) => JSON.parse(JSON.stringify(x))
const sale = (id, createdAt, productId, qty, price = 4000) => ({
  id,
  createdAt,
  total: qty * price,
  method: 'tunai',
  status: 'lunas',
  items: [{ productId, name: 'x', qty, price }],
})
const soldMove = (id, createdAt, productId, qty, trxId) => ({ id, productId, delta: -qty, reason: `Terjual, struk #${trxId}`, createdAt })

describe('gabung data dua HP', () => {
  it('penjualan di dua HP sama-sama tersimpan dan stok dikurangi keduanya', () => {
    const hpA = clone(base())
    const hpB = clone(base())
    // HP A jual 2 kopi, HP B jual 3 kopi. Keduanya memberi id 1 untuk struknya.
    hpA.transactions.push(sale(1, 1000, 1, 2))
    hpA.stockMoves.push(soldMove(1, 1000, 1, 2, 1))
    hpA.products[0].stock = 48
    hpB.transactions.push(sale(1, 2000, 1, 3))
    hpB.stockMoves.push(soldMove(1, 2000, 1, 3, 1))
    hpB.products[0].stock = 47

    const { data, changedLocal, changedRemote } = mergeStores(hpA, hpB)
    expect(changedLocal).toBe(true)
    expect(changedRemote).toBe(true)
    expect(data.transactions).toHaveLength(2)
    expect(new Set(data.transactions.map((t) => t.id)).size).toBe(2)
    expect(data.products.find((p) => p.id === 1).stock).toBe(45)
    expect(data.stockMoves).toHaveLength(2)

    // Sisi lain menggabung hasil itu: tidak ada yang ganda.
    const again = mergeStores(hpB, data)
    expect(again.data.transactions).toHaveLength(2)
    expect(again.data.products.find((p) => p.id === 1).stock).toBe(45)
  })

  it('menggabung dua kali tidak mengubah apa-apa lagi', () => {
    const hpA = clone(base())
    hpA.transactions.push(sale(1, 1000, 1, 2))
    const first = mergeStores(hpA, base()).data
    const second = mergeStores(first, first)
    expect(second.changedLocal).toBe(false)
    expect(sameStore(second.data, first)).toBe(true)
  })

  it('pelunasan dan pembatalan di HP lain ikut masuk', () => {
    const utang = { ...sale(1, 1000, 1, 2), method: 'utang', status: 'utang', customer: 'Pak Darto' }
    const hpA = { ...clone(base()), transactions: [utang] }
    const hpB = { ...clone(base()), transactions: [{ ...utang, status: 'lunas', settledAt: 5000 }] }
    expect(mergeStores(hpA, hpB).data.transactions[0].status).toBe('lunas')
    const batal = { ...clone(base()), transactions: [{ ...utang, status: 'batal' }] }
    expect(mergeStores(hpB, batal).data.transactions[0].status).toBe('batal')
  })

  it('produk baru di dua HP dengan id sama tetap jadi dua produk', () => {
    const hpA = clone(base())
    const hpB = clone(base())
    hpA.products.push({ id: 3, name: 'Gorengan', price: 1000, stock: 20, createdAt: 3000, editedAt: 3000 })
    hpB.products.push({ id: 3, name: 'Kerupuk', price: 1000, stock: 10, createdAt: 4000, editedAt: 4000 })
    hpB.transactions.push({ ...sale(1, 5000, 3, 2, 1000) })
    const { data } = mergeStores(hpA, hpB)
    expect(data.products.map((p) => p.name).sort()).toEqual(['Es Teh', 'Gorengan', 'Kerupuk', 'Kopi'])
    const kerupuk = data.products.find((p) => p.name === 'Kerupuk')
    expect(kerupuk.id).not.toBe(3)
    expect(data.transactions[0].items[0].productId).toBe(kerupuk.id)
  })

  it('ubah harga di satu HP menang dari HP yang hanya berjualan', () => {
    const hpA = clone(base())
    const hpB = clone(base())
    hpA.products[0] = { ...hpA.products[0], price: 5000, editedAt: 900 }
    hpB.products[0] = { ...hpB.products[0], stock: 49, updatedAt: 1000 }
    hpB.stockMoves.push(soldMove(1, 1000, 1, 1, 1))
    const { data } = mergeStores(hpB, hpA)
    const kopi = data.products.find((p) => p.id === 1)
    expect(kopi.price).toBe(5000)
    expect(kopi.stock).toBe(49)
  })

  it('data yang sudah dihapus tidak muncul lagi', () => {
    const withSample = clone(base())
    withSample.transactions.push(sale(1, 1000, 1, 2))
    const cleaned = clone(base())
    cleaned.settings.push({ key: 'tombstones', value: { 't|1000|8000': 6000 }, updatedAt: 6000 })
    const { data } = mergeStores(withSample, cleaned)
    expect(data.transactions).toHaveLength(0)
  })

  it('pengaturan mengikuti yang terakhir diubah, pelanggan digabung', () => {
    const hpA = clone(base())
    const hpB = clone(base())
    hpA.settings = [
      { key: 'storeName', value: 'Warung Lama', updatedAt: 100 },
      { key: 'debtContacts', value: { 'bu sri': { phone: '6281' } }, updatedAt: 200 },
    ]
    hpB.settings = [
      { key: 'storeName', value: 'Warung Baru', updatedAt: 500 },
      { key: 'debtContacts', value: { 'pak darto': { phone: '6282' } }, updatedAt: 300 },
    ]
    const { data } = mergeStores(hpA, hpB)
    const get = (key) => data.settings.find((s) => s.key === key).value
    expect(get('storeName')).toBe('Warung Baru')
    expect(Object.keys(get('debtContacts')).sort()).toEqual(['bu sri', 'pak darto'])
  })

  it('data yang dipulihkan dari file cadangan tidak terhapus lagi oleh catatan hapus lama', () => {
    const restored = clone(base())
    restored.transactions.push(sale(1, 1000, 1, 2))
    restored.settings.push({ key: 'tombstones', value: { 't|1000|8000': -7000 }, updatedAt: 7000 })
    const other = clone(base())
    other.settings.push({ key: 'tombstones', value: { 't|1000|8000': 6000 }, updatedAt: 6000 })
    expect(mergeStores(other, restored).data.transactions).toHaveLength(1)
  })
})
