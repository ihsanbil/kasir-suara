import { describe, it, expect } from 'vitest'
import { buildReceiptLines, leftRight, center, wrap } from './receiptText.js'
import { encodeReceipt, toAscii } from './escpos.js'

const trx = {
  id: 7,
  createdAt: new Date(2026, 11, 19, 9, 5).getTime(),
  items: [
    { name: 'Es Teh', price: 3000, qty: 2 },
    { name: 'Indomie Goreng Spesial Pakai Telur Dobel', price: 12000, qty: 1 },
  ],
  total: 18000,
  paid: 20000,
  change: 2000,
  method: 'tunai',
  customer: '',
  status: 'lunas',
}

describe('struk teks', () => {
  it('menyusun kiri-kanan tepat selebar kertas', () => {
    expect(leftRight('Es Teh', '6.000', 32)).toHaveLength(32)
    expect(leftRight('x'.repeat(40), '6.000', 32)).toHaveLength(32)
  })

  it('menengahkan dan memecah teks', () => {
    expect(center('abc', 7)).toBe('  abc')
    expect(wrap('Indomie Goreng Spesial Pakai Telur Dobel', 16)).toEqual(['Indomie Goreng', 'Spesial Pakai', 'Telur Dobel'])
  })

  it('tidak ada baris yang melebihi lebar kertas 58 mm', () => {
    const lines = buildReceiptLines(trx, { storeName: 'Warung Bu Sri Barokah Jaya Abadi Makmur', paperWidth: 58 })
    for (const line of lines) expect(line.text.length).toBeLessThanOrEqual(32)
  })

  it('memuat total, tunai, dan kembalian', () => {
    const text = buildReceiptLines(trx, { storeName: 'Warung', paperWidth: 58 }).map((l) => l.text).join('\n')
    expect(text).toContain('Rp18.000')
    expect(text).toMatch(/Kembali\s+2\.000/)
    expect(text).toContain('No. 1912-007')
  })

  it('menandai struk yang dibatalkan', () => {
    const lines = buildReceiptLines({ ...trx, status: 'batal' }, { storeName: 'Warung' })
    expect(lines.some((l) => l.text.includes('DIBATALKAN'))).toBe(true)
  })
})

describe('ESC/POS', () => {
  it('diawali reset dan diakhiri potong kertas', () => {
    const bytes = encodeReceipt([{ text: 'Halo' }])
    expect([...bytes.slice(0, 2)]).toEqual([0x1b, 0x40])
    expect([...bytes.slice(-4)]).toEqual([0x1d, 0x56, 66, 0])
  })

  it('mengubah huruf beraksen menjadi ASCII', () => {
    expect(toAscii('Café ñam')).toBe('Cafe nam')
  })
})
