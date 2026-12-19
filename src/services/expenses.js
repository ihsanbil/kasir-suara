import { db } from '../db/database.js'
import { EXPENSE_CATEGORIES } from '../lib/expense.js'

/** Menyimpan satu pengeluaran. Nominal harus lebih dari nol. */
export async function addExpense({ amount, category, note, fromDrawer = true, createdAt = Date.now() }) {
  const value = Math.round(Number(amount))
  if (!Number.isFinite(value) || value <= 0) throw new Error('Nominal pengeluaran belum diisi.')
  const kind = EXPENSE_CATEGORIES[category] ? category : 'lainnya'
  return db.expenses.add({ amount: value, category: kind, note: (note || EXPENSE_CATEGORIES[kind].label).trim(), fromDrawer, createdAt })
}

export const deleteExpense = (id) => db.expenses.delete(id)

export const expensesBetween = (start, end) => db.expenses.where('createdAt').between(start, end, true, false).toArray()
