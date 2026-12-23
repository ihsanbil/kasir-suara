import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/database.js'
import { rupiah, formatNumber, startOfDay, receiptNumber } from '../lib/format.js'
import { summarize } from '../lib/report.js'
import { voidTransaction } from '../services/transactions.js'
import { useToast } from '../hooks/useToast.jsx'
import { Segmented } from '../components/ui.jsx'
import { TransactionHistory } from '../components/TransactionHistory.jsx'

const RANGES = [
  { value: 1, label: 'Hari ini' },
  { value: 7, label: 'Seminggu' },
  { value: 30, label: 'Sebulan' },
]

/** Riwayat penjualan: buka struk lama, cetak ulang, atau batalkan. */
export default function TransaksiPage() {
  const [days, setDays] = useState(1)
  const toast = useToast()
  const end = startOfDay(new Date()).getTime() + 86_400_000
  const start = end - days * 86_400_000
  const transactions = useLiveQuery(() => db.transactions.where('createdAt').between(start, end, true, false).toArray(), [start, end])
  if (!transactions) return null
  const summary = summarize(transactions)

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Riwayat penjualan</h1>
          <p className="text-abu">
            {formatNumber(summary.count)} transaksi, total {rupiah(summary.revenue)}
          </p>
        </div>
        <Segmented label="Rentang riwayat" value={days} onChange={setDays} options={RANGES} />
      </div>
      <TransactionHistory
        transactions={transactions}
        days={days}
        onVoid={async (trx) => {
          await voidTransaction(trx.id)
          toast(`Struk ${receiptNumber(trx)} dibatalkan dan stoknya dikembalikan`)
        }}
      />
    </div>
  )
}
