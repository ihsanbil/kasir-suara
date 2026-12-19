import { describe, it, expect } from 'vitest'
import { parseExpense, isExpenseCommand, profitAfterExpenses } from './expense.js'

describe('perintah pengeluaran', () => {
  it('mengenali kalimat pengeluaran', () => {
    expect(isExpenseCommand('keluar beli gas dua puluh dua ribu')).toBe(true)
    expect(isExpenseCommand('pengeluaran token listrik 50rb')).toBe(true)
    expect(isExpenseCommand('catat pengeluaran parkir dua ribu')).toBe(true)
    expect(isExpenseCommand('dua es teh sama satu indomie')).toBe(false)
  })

  it('membaca nominal, kategori, dan keterangan', () => {
    expect(parseExpense('keluar beli gas dua puluh dua ribu')).toEqual({ amount: 22000, category: 'energi', note: 'Gas' })
    expect(parseExpense('pengeluaran token listrik 50rb')).toMatchObject({ amount: 50000, category: 'energi', note: 'Token listrik' })
    expect(parseExpense('kulakan beras lima puluh ribu')).toMatchObject({ amount: 50000, category: 'stok' })
    expect(parseExpense('keluar gaji mas andi seratus ribu')).toMatchObject({ amount: 100000, category: 'gaji' })
    expect(parseExpense('keluar bensin 20 ribu')).toMatchObject({ amount: 20000, category: 'transport' })
  })

  it('menganggap angka kecil sebagai ribuan', () => {
    expect(parseExpense('keluar gas dua puluh dua').amount).toBe(22000)
  })

  it('tetap jalan tanpa nominal', () => {
    expect(parseExpense('keluar beli sapu')).toMatchObject({ amount: null, category: 'lainnya', note: 'Sapu' })
  })

  it('belanja stok tidak mengurangi laba bersih', () => {
    const result = profitAfterExpenses(
      [
        { amount: 22000, category: 'energi' },
        { amount: 150000, category: 'stok' },
        { amount: 5000, category: 'transport' },
      ],
      200000,
    )
    expect(result.operational).toBe(27000)
    expect(result.stock).toBe(150000)
    expect(result.netProfit).toBe(173000)
  })
})
