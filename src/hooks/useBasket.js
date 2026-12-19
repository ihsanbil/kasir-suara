import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/database.js'
import { analyzeBaskets } from '../lib/basket.js'

/** Analisis keranjang dari transaksi 30 hari terakhir, dihitung ulang saat ada transaksi baru. */
export function useBasketAnalysis() {
  const since = Date.now() - 30 * 86_400_000
  const transactions = useLiveQuery(() => db.transactions.where('createdAt').aboveOrEqual(since).toArray(), [], [])
  return useMemo(() => analyzeBaskets(transactions), [transactions])
}
