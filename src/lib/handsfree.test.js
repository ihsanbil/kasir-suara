import { describe, it, expect } from 'vitest'
import { handsfreeStep, classifyReply, initialHandsfree, simulateTotal } from './handsfree.js'

const products = [
  { id: 1, name: 'Es Teh', price: 3000, aliases: [] },
  { id: 2, name: 'Indomie Goreng', price: 7000, aliases: ['mie goreng'] },
  { id: 3, name: 'Gorengan', price: 1000, aliases: [] },
]
const empty = { products, lines: [], total: 0, payment: null }

describe('mode tanpa layar', () => {
  it('mengenali jawaban ya dan tidak, termasuk Jawa dan Sunda', () => {
    expect(classifyReply('iya betul')).toBe('yes')
    expect(classifyReply('nggih')).toBe('yes')
    expect(classifyReply('muhun')).toBe('yes')
    expect(classifyReply('ya nggak jadi')).toBe('no')
    expect(classifyReply('ora')).toBe('no')
    expect(classifyReply('dua es teh')).toBeNull()
  })

  it('meminta konfirmasi sebelum mengubah struk', () => {
    const step = handsfreeStep(initialHandsfree, ['dua es teh sama satu indomie goreng'], empty)
    expect(step.state.phase).toBe('confirmOrder')
    expect(step.actions).toEqual([])
    expect(step.say).toBe('dua Es Teh, satu Indomie Goreng. Betul?')
  })

  it('menerapkan pesanan setelah dijawab ya dan menyebut totalnya', () => {
    const asked = handsfreeStep(initialHandsfree, ['dua es teh'], empty)
    const yes = handsfreeStep(asked.state, ['ya'], empty)
    expect(yes.actions[0].type).toBe('apply')
    expect(yes.say).toBe('Masuk. Total enam ribu rupiah.')
    expect(yes.state.phase).toBe('listen')
  })

  it('membatalkan saat dijawab tidak', () => {
    const asked = handsfreeStep(initialHandsfree, ['dua es teh'], empty)
    const no = handsfreeStep(asked.state, ['tidak'], empty)
    expect(no.actions).toEqual([])
    expect(no.say).toContain('Dibatalkan')
  })

  it('menyelesaikan transaksi dengan bayar dan konfirmasi simpan', () => {
    const cart = { products, lines: [{ productId: 1, price: 3000, qty: 2 }], total: 6000, payment: null }
    const done = handsfreeStep(initialHandsfree, ['selesai bayar sepuluh ribu'], cart)
    expect(done.state.phase).toBe('confirmSave')
    expect(done.actions).toEqual([{ type: 'pay', amount: 10000 }])
    expect(done.say).toBe('Total enam ribu rupiah, bayar sepuluh ribu rupiah, kembalian empat ribu rupiah. Simpan?')
    const save = handsfreeStep(done.state, ['ya'], { ...cart, payment: 10000 })
    expect(save.actions).toEqual([{ type: 'save', method: 'tunai', paid: 10000 }])
    expect(save.say).toBe('Tersimpan. Kembalian empat ribu rupiah.')
  })

  it('menolak menyimpan bila uang kurang', () => {
    const cart = { products, lines: [{ productId: 2, price: 7000, qty: 1 }], total: 7000, payment: 5000 }
    const save = handsfreeStep({ phase: 'confirmSave', pending: null }, ['ya'], cart)
    expect(save.actions).toEqual([])
    expect(save.say).toContain('kurang dua ribu')
  })

  it('menjawab pertanyaan total dan perintah keluar', () => {
    const cart = { products, lines: [{ productId: 1, price: 3000, qty: 1 }], total: 3000, payment: null }
    expect(handsfreeStep(initialHandsfree, ['total berapa'], cart).say).toBe('Total tiga ribu rupiah.')
    expect(handsfreeStep(initialHandsfree, ['berhenti'], cart).actions).toEqual([{ type: 'exit' }])
  })

  it('menghitung ulang total untuk hapus dan kurangi', () => {
    const lines = [{ productId: 1, price: 3000, qty: 3 }, { productId: 3, price: 1000, qty: 5 }]
    const parsed = { clear: false, items: [], removals: [{ product: products[0], qty: 1 }, { product: products[2], qty: null }] }
    expect(simulateTotal(lines, parsed)).toBe(6000)
  })
})
