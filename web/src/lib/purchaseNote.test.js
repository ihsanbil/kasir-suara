import { describe, expect, it } from 'vitest'
import { costChange, interpretNumbers, looksLikeNewProduct, newProductFromRow, parseNote, readNoteNumber, suggestPrice } from './purchaseNote.js'

const products = [
  { id: 1, name: 'Indomie Goreng', aliases: ['indomi'], price: 7000, cost: 2800 },
  { id: 2, name: 'Aqua 600ml', aliases: ['aqua'], price: 4000, cost: 2500 },
  { id: 3, name: 'Teh Botol Sosro', price: 5000, cost: 3500 },
  { id: 4, name: 'Telur', isIngredient: true, price: 0, cost: 2000 },
  { id: 5, name: 'Kopi Kapal Api', price: 4000, cost: 1500 },
]

const NOTA = `TOKO GROSIR MAKMUR JAYA
Jl. Pasar Baru No. 12  Telp 0812
Tgl 19-12-2026   Kasir: Rina
INDOMIE GORENG 85G   40 X 2.950   118.000
AQUA 600ML 24 PCS    2.600    62.400
TEH BOTOL SOSRO 12 4.000 48.000
TELUR AYAM 30 BUTIR 2.100 63.000
KOPI KAPAL API 10 RTG 1.450 14.500
GULA PASIR 1 KG 17.500
TOTAL                306.400
TUNAI                310.000
KEMBALI                3.600`

describe('membaca nota belanja grosir', () => {
  it('angka nota dikenali, termasuk pemisah ribuan dan tanda x', () => {
    expect(readNoteNumber('2.950')).toBe(2950)
    expect(readNoteNumber('118,000')).toBe(118000)
    expect(readNoteNumber('40x')).toBe(40)
    expect(readNoteNumber('@2950')).toBe(2950)
    expect(readNoteNumber('600ML')).toBeNull()
  })

  it('jumlah, harga satuan, dan total ditebak dari kecocokan perkalian', () => {
    expect(interpretNumbers([40, 2950, 118000])).toEqual({ qty: 40, unitCost: 2950, total: 118000 })
    expect(interpretNumbers([2600, 62400])).toEqual({ qty: 24, unitCost: 2600, total: 62400 })
    expect(interpretNumbers([12, 48000])).toEqual({ qty: 12, unitCost: 4000, total: 48000 })
  })

  it('baris barang dicocokkan dengan produk toko, baris total dan identitas toko dilewati', () => {
    const rows = parseNote(NOTA, products)
    const byProduct = Object.fromEntries(rows.filter((r) => r.productId).map((r) => [r.productId, r]))
    expect(byProduct[1]).toMatchObject({ qty: 40, unitCost: 2950 })
    expect(byProduct[2]).toMatchObject({ qty: 24, unitCost: 2600 })
    expect(byProduct[3]).toMatchObject({ qty: 12, unitCost: 4000 })
    expect(byProduct[4]).toMatchObject({ qty: 30, unitCost: 2100 })
    expect(byProduct[5]).toMatchObject({ qty: 10, unitCost: 1450 })
    // Gula tidak dijual di toko ini: tetap tampil supaya pemilik bisa memilih atau melewatinya.
    expect(rows.find((r) => r.label.includes('gula'))).toMatchObject({ productId: null })
    expect(rows.some((r) => /total|tunai|kembali|telp/i.test(r.raw))).toBe(false)
  })

  it('nota struk kecil dengan nama dan angka di dua baris tetap terbaca', () => {
    const rows = parseNote('AQUA 600ML\n   24 X 2.600   62.400\nKERUPUK\n 20 X 600   12.000\nTOTAL  74.400', [...products, { id: 6, name: 'Kerupuk', price: 1000, cost: 500 }])
    expect(rows.map((r) => [r.productId, r.qty, r.unitCost])).toEqual([[2, 24, 2600], [6, 20, 600]])
  })

  it('kenaikan harga modal dihitung untuk peringatan', () => {
    expect(costChange(products[2], 4000)).toEqual({ percent: 14, marginAfter: 1000 })
    expect(costChange({ cost: 0 }, 1000)).toBeNull()
  })
})

describe('produk baru dari nota', () => {
  it('harga jual saran dibulatkan ke atas', () => {
    expect(suggestPrice(2950)).toBe(4000)
    expect(suggestPrice(800)).toBe(1000)
    expect(suggestPrice(0)).toBe(0)
  })
  it('baris yang tidak dikenal jadi produk baru dengan modal, stok, dan kategori', () => {
    const [row] = parseNote('SUSU BENDERA 12 X 9.500 114.000', [])
    expect(row.productId).toBeNull()
    expect(looksLikeNewProduct(row)).toBe(true)
    expect(newProductFromRow(row)).toMatchObject({ name: 'Susu Bendera', cost: 9500, price: 11500, stock: 12, category: 'Minuman' })
  })
  it('baris tanpa harga atau tanpa kata tidak dijadikan produk', () => {
    expect(looksLikeNewProduct({ label: 'ab', qty: 2, unitCost: 1000 })).toBe(false)
    expect(looksLikeNewProduct({ label: 'gula pasir', qty: 2, unitCost: 0 })).toBe(false)
  })
})
