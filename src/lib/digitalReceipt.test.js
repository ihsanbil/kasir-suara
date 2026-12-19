import { describe, it, expect } from 'vitest'
import { encodeReceipt, decodeReceipt, receiptUrl, checksum } from './digitalReceipt.js'

const trx = {
  id: 182,
  createdAt: new Date(2026, 11, 19, 14, 5, 0).getTime(),
  method: 'tunai',
  paid: 50000,
  change: 26500,
  customer: '',
  status: 'lunas',
  total: 23500,
  items: [
    { name: 'Es Teh Manis', qty: 2, price: 4000, cost: 1500 },
    { name: 'Indomie Goreng Telur Ceplok Spesial', qty: 1, price: 15500, cost: 9000 },
  ],
}

describe('struk digital', () => {
  it('bolak-balik tanpa kehilangan isi penting', () => {
    const decoded = decodeReceipt(encodeReceipt(trx, 'Warung Bu Sri'))
    expect(decoded.storeName).toBe('Warung Bu Sri')
    expect(decoded.id).toBe(182)
    expect(decoded.createdAt).toBe(trx.createdAt)
    expect(decoded.total).toBe(23500)
    expect(decoded.change).toBe(26500)
    expect(decoded.items).toHaveLength(2)
    expect(decoded.items[0]).toEqual({ name: 'Es Teh Manis', qty: 2, price: 4000 })
    expect(decoded.intact).toBe(true)
  })

  it('tidak membawa harga modal', () => {
    const code = encodeReceipt(trx, 'Warung')
    expect(JSON.stringify(decodeReceipt(code))).not.toContain('9000')
  })

  it('memotong nama barang yang terlalu panjang', () => {
    const decoded = decodeReceipt(encodeReceipt(trx, 'Warung'))
    expect(decoded.items[1].name.length).toBeLessThanOrEqual(28)
  })

  it('mendukung huruf di luar ASCII', () => {
    const decoded = decodeReceipt(encodeReceipt({ ...trx, method: 'utang', customer: 'Pak Dédé' }, 'Warung Café'))
    expect(decoded.storeName).toBe('Warung Café')
    expect(decoded.customer).toBe('Pak Dédé')
    expect(decoded.status).toBe('utang')
  })

  it('menandai struk batal', () => {
    expect(decodeReceipt(encodeReceipt({ ...trx, status: 'batal' }, 'W')).status).toBe('batal')
  })

  it('mengenali tautan yang diubah', () => {
    const code = encodeReceipt(trx, 'Warung')
    const [body] = code.split('.')
    expect(decodeReceipt(`${body}.zzzz`).intact).toBe(false)
  })

  it('mengembalikan null untuk kode rusak', () => {
    expect(decodeReceipt('')).toBeNull()
    expect(decodeReceipt('bukan-kode')).toBeNull()
    expect(decodeReceipt('%%%')).toBeNull()
  })

  it('cukup pendek untuk satu kode QR', () => {
    const many = { ...trx, items: Array.from({ length: 15 }, (_, i) => ({ name: `Barang nomor ${i}`, qty: 2, price: 12500 })) }
    expect(receiptUrl(many, 'Warung Sembako Berkah', 'https://kasir-suara.vercel.app').length).toBeLessThan(1200)
  })

  it('checksum stabil', () => {
    expect(checksum('abc')).toBe(checksum('abc'))
    expect(checksum('abc')).not.toBe(checksum('abd'))
  })
})
