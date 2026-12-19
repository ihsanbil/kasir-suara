import { describe, it, expect } from 'vitest'
import { analyzeBaskets, bundleSuggestions, crossSellSuggestions } from './basket.js'

const trx = (...ids) => ({ status: 'lunas', items: ids.map((id) => ({ productId: id, name: `P${id}`, qty: 1 })) })
const products = [1, 2, 3, 4].map((id) => ({ id, name: `P${id}`, price: 5000 }))

// 1 (mi) hampir selalu dibeli dengan 2 (telur). 3 (es teh) laris di mana-mana.
const data = [trx(1, 2, 3), trx(1, 2), trx(1, 2), trx(1, 2, 3), trx(3), trx(3), trx(3, 4), trx(3), trx(4), trx(1, 3)]

describe('analisis keranjang', () => {
  it('menghitung support, confidence, dan lift', () => {
    const { pairs, total } = analyzeBaskets(data)
    expect(total).toBe(10)
    const miTelur = pairs.find((p) => p.a === 1 && p.b === 2)
    expect(miTelur.count).toBe(4)
    expect(miTelur.confidenceAB).toBeCloseTo(4 / 5)
    expect(miTelur.confidenceBA).toBe(1)
    expect(miTelur.lift).toBeCloseTo(0.4 / (0.5 * 0.4))
  })

  it('barang laris tidak dianggap berpasangan dengan semua barang', () => {
    const { pairs } = analyzeBaskets(data)
    const miEsTeh = pairs.find((p) => p.a === 1 && p.b === 3)
    expect(miEsTeh.lift).toBeLessThan(1.2)
  })

  it('menyarankan paket dengan harga hemat dibulatkan', () => {
    const [bundle] = bundleSuggestions(analyzeBaskets(data), products)
    expect(bundle.products.map((p) => p.id)).toEqual([1, 2])
    expect(bundle.bundlePrice).toBe(9500)
  })

  it('menyarankan tawaran tambahan untuk struk', () => {
    const [offer] = crossSellSuggestions(analyzeBaskets(data), [1], products)
    expect(offer.product.id).toBe(2)
    expect(offer.because.id).toBe(1)
    expect(crossSellSuggestions(analyzeBaskets(data), [1, 2], products)).toEqual([])
  })

  it('mengabaikan transaksi batal', () => {
    expect(analyzeBaskets([{ ...trx(1, 2), status: 'batal' }]).total).toBe(0)
  })
})
