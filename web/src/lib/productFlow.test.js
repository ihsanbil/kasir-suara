import { describe, expect, it } from 'vitest'
import { isAddProductIntent, readAmount, readUnit, startFlow, stepFlow } from './productFlow.js'

const run = (answers, products = []) => {
  let { state, text } = startFlow()
  const said = [text]
  let result
  for (const answer of answers) {
    result = stepFlow(state, answer, products)
    said.push(result.text)
    state = result.state
  }
  return { result, said, state }
}

describe('tambah produk lewat tanya jawab', () => {
  it('mengenali permintaan tambah produk, bukan tambah stok', () => {
    expect(isAddProductIntent('tambah produk')).toBe(true)
    expect(isAddProductIntent('Tambahkan barang baru')).toBe(true)
    expect(isAddProductIntent('tambah stok aqua dua puluh')).toBe(false)
    expect(isAddProductIntent('omzet hari ini')).toBe(false)
  })

  it('membaca angka dan satuan dari jawaban lisan', () => {
    expect(readAmount('tiga ribu lima ratus')).toBe(3500)
    expect(readAmount('Rp 12.000')).toBe(12000)
    expect(readAmount('harganya 5000 rupiah')).toBe(5000)
    expect(readAmount('dua puluh bungkus')).toBe(20)
    expect(readUnit('dua puluh bungkus')).toBe('bungkus')
    expect(readUnit('kilo')).toBe('kg')
  })

  it('dua produk berturut-turut lalu selesai', () => {
    const { result, said } = run([
      'kopi susu',
      'lima ribu',
      'lewati',
      'tiga puluh',
      'gelas',
      'ya',
      'roti bakar',
      '12000',
      '8000',
      '10 porsi',
      'tidak',
    ])
    expect(said[1]).toBe('Berapa harga jual Kopi Susu?')
    expect(said[5]).toBe('Kopi Susu dicatat. Ada produk lain lagi? Ya atau tidak?')
    expect(result.state).toBeNull()
    expect(result.finished).toEqual([
      { name: 'Kopi Susu', category: 'Minuman', price: 5000, cost: 0, stock: 30, unit: 'gelas' },
      { name: 'Roti Bakar', category: 'Makanan', price: 12000, cost: 8000, stock: 10, unit: 'porsi' },
    ])
  })

  it('menolak nama yang sudah ada dan mengulang pertanyaan yang tidak terjawab', () => {
    const { said, state } = run(['es teh', 'kopi tubruk', 'mahal'], [{ name: 'Es Teh' }])
    expect(said[1]).toContain('sudah ada di toko')
    expect(said[3]).toContain('Belum terdengar angkanya')
    expect(state.step).toBe('price')
  })

  it('batal di tengah jalan', () => {
    const { result } = run(['kopi tubruk', 'batal'])
    expect(result.state).toBeNull()
    expect(result.finished).toBeUndefined()
    expect(result.text).toContain('dibatalkan')
  })
})
