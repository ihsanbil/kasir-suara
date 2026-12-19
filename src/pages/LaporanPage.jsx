import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, TriangleAlert, ChevronDown, Ban, ChartColumn, Mic } from 'lucide-react'
import { db, PAYMENT_METHODS } from '../db/database.js'
import { summarize, revenueByDay, transactionsByHour, bestSellers, percentChange } from '../lib/report.js'
import { rupiah, formatNumber, formatDateTime, startOfDay, dayKey, receiptNumber } from '../lib/format.js'
import { isLowStock } from '../services/products.js'
import { voidTransaction } from '../services/transactions.js'
import { transactionsToCsv, downloadFile } from '../services/backup.js'
import { useToast } from '../hooks/useToast.jsx'
import { Segmented, EmptyState } from '../components/ui.jsx'
import { RevenueBars, BusyHours } from '../components/Charts.jsx'
import { PrintReceipt } from '../components/PrintReceipt.jsx'

const RANGES = [
  { value: 1, label: 'Hari ini' },
  { value: 7, label: '7 hari' },
  { value: 30, label: '30 hari' },
]

export default function LaporanPage() {
  const [days, setDays] = useState(1)
  const toast = useToast()

  // Ambil dua kali rentang: periode sekarang dan periode sebelumnya untuk pembanding.
  const end = startOfDay(new Date()).getTime() + 86_400_000
  const start = end - days * 86_400_000
  const previousStart = start - days * 86_400_000
  const chartDays = Math.max(days, 7)
  const chartStart = end - chartDays * 86_400_000

  const transactions = useLiveQuery(
    () => db.transactions.where('createdAt').between(Math.min(previousStart, chartStart), end, true, false).toArray(),
    [days],
  )
  const products = useLiveQuery(() => db.products.toArray(), [], [])

  const report = useMemo(() => {
    if (!transactions) return null
    const current = transactions.filter((t) => t.createdAt >= start)
    // Pembanding dipotong sepanjang waktu yang sudah berjalan, supaya hari ini
    // (yang belum selesai) dibandingkan dengan kemarin di jam yang sama.
    const elapsed = Date.now() - start
    const previous = transactions.filter((t) => t.createdAt >= previousStart && t.createdAt < previousStart + elapsed)
    const summary = summarize(current)
    return {
      current,
      summary,
      change: percentChange(summary.revenue, summarize(previous).revenue),
      daily: revenueByDay(transactions.filter((t) => t.createdAt >= chartStart), chartDays),
      hours: transactionsByHour(current),
      best: bestSellers(current, 5),
    }
  }, [transactions, start, previousStart, chartStart, chartDays])

  if (!report) return null
  const { summary } = report
  const lowStock = products.filter(isLowStock).sort((a, b) => a.stock - b.stock)
  const periodText = days === 1 ? 'kemarin di jam yang sama' : `${days} hari sebelumnya`

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-judul font-bold">Laporan penjualan</h1>
        <Segmented label="Rentang laporan" value={days} onChange={setDays} options={RANGES} />
      </div>

      {summary.count === 0 && days === 1 && report.daily.every((d) => d.revenue === 0) ? (
        <div className="panel mt-5">
          <EmptyState
            icon={ChartColumn}
            title="Belum ada penjualan"
            actions={
              <Link to="/" className="btn btn-primary">
                Buka kasir
              </Link>
            }
          >
            Laporan terisi otomatis setiap kali transaksi disimpan di kasir.
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="panel mt-5 p-5" aria-labelledby="judul-omzet">
            <h2 id="judul-omzet" className="text-abu">
              Omzet {days === 1 ? 'hari ini' : `${days} hari terakhir`}
            </h2>
            <p className="mt-1 text-besar font-bold tracking-tight">{rupiah(summary.revenue)}</p>
            <p className="mt-1 text-kecil text-abu">
              {report.change === null ? (
                `Belum ada data ${periodText} untuk dibandingkan.`
              ) : (
                <>
                  <span className={`font-semibold ${report.change >= 0 ? 'text-rolling' : 'text-cabai'}`}>
                    {report.change >= 0 ? 'Naik' : 'Turun'} {Math.abs(Math.round(report.change * 100))}%
                  </span>{' '}
                  dibanding {periodText}.
                </>
              )}
            </p>

            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-garis pt-4 sm:grid-cols-4">
              <Figure label="Laba kotor" value={rupiah(summary.grossProfit)} />
              <Figure label="Transaksi" value={formatNumber(summary.count)} />
              <Figure label="Rata-rata belanja" value={rupiah(summary.average)} />
              <Figure label="Belum dibayar" value={rupiah(summary.unpaid)} tone={summary.unpaid ? 'warn' : undefined} />
            </dl>
            {summary.count > 0 && (
              <p className="mt-4 flex items-center gap-2 text-kecil text-abu">
                <Mic size={14} aria-hidden="true" />
                {Math.round(summary.voiceShare * 100)}% transaksi dicatat lewat suara, {formatNumber(summary.itemsSold)} barang terjual.
              </p>
            )}
          </section>

          <div className="mt-5 grid gap-5 lg:grid-cols-[3fr_2fr]">
            <section className="panel p-5" aria-labelledby="judul-grafik">
              <h2 id="judul-grafik" className="mb-4 font-bold">
                Omzet {chartDays} hari terakhir
              </h2>
              <RevenueBars days={report.daily} />
            </section>

            <section className="panel p-5" aria-labelledby="judul-terlaris">
              <h2 id="judul-terlaris" className="mb-3 font-bold">
                Paling laris
              </h2>
              {report.best.length === 0 ? (
                <p className="text-abu">Belum ada barang terjual di rentang ini.</p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {report.best.map((item, i) => (
                    <li key={item.name}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold">
                          <span className="mr-2 text-abu">{i + 1}.</span>
                          {item.name}
                        </span>
                        <span className="text-kecil text-abu">
                          {formatNumber(item.qty)} {item.unit}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-lantai">
                        <div className="h-full rounded-full bg-rolling" style={{ width: `${(item.qty / report.best[0].qty) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className="panel mt-5 p-5" aria-labelledby="judul-jam">
            <h2 id="judul-jam" className="mb-3 font-bold">
              Jam ramai
            </h2>
            <BusyHours hours={report.hours} />
          </section>
        </>
      )}

      {lowStock.length > 0 && (
        <section className="panel mt-5 p-5" aria-labelledby="judul-belanja">
          <h2 id="judul-belanja" className="flex items-center gap-2 font-bold">
            <TriangleAlert size={18} className="text-cabai" aria-hidden="true" />
            Perlu dibeli lagi
          </h2>
          <p className="text-kecil text-abu">Stok barang ini sudah di bawah batas yang kamu tentukan.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {lowStock.map((p) => (
              <li key={p.id} className="flex items-center justify-between rounded-xl bg-cabai-soft px-3 py-2">
                <span className="font-semibold">{p.name}</span>
                <span className="text-kecil font-semibold text-cabai">
                  sisa {formatNumber(p.stock)} {p.unit}
                </span>
              </li>
            ))}
          </ul>
          <Link to="/produk" className="btn btn-ghost mt-3 -ml-3">
            Catat stok masuk
          </Link>
        </section>
      )}

      <TransactionHistory
        transactions={report.current}
        days={days}
        onVoid={async (trx) => {
          await voidTransaction(trx.id)
          toast(`Struk ${receiptNumber(trx)} dibatalkan dan stoknya dikembalikan`)
        }}
      />
    </div>
  )
}

function Figure({ label, value, tone }) {
  return (
    <div>
      <dt className="text-kecil text-abu">{label}</dt>
      <dd className={`text-sedang font-bold ${tone === 'warn' ? 'text-cabai' : ''}`}>{value}</dd>
    </div>
  )
}

function TransactionHistory({ transactions, days, onVoid }) {
  const [openId, setOpenId] = useState(null)
  const [confirmId, setConfirmId] = useState(null)
  const sorted = [...transactions].sort((a, b) => b.createdAt - a.createdAt)

  return (
    <section className="panel mt-5 overflow-hidden" aria-labelledby="judul-riwayat-trx">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
        <h2 id="judul-riwayat-trx" className="font-bold">
          Riwayat transaksi
        </h2>
        <button
          type="button"
          className="btn btn-quiet min-h-10"
          disabled={!sorted.length}
          onClick={() => downloadFile(`transaksi-${dayKey(new Date())}-${days}hari.csv`, transactionsToCsv(sorted), 'text/csv;charset=utf-8')}
        >
          <Download size={16} aria-hidden="true" />
          Unduh CSV
        </button>
      </div>
      {sorted.length === 0 ? (
        <p className="px-5 pb-5 text-abu">Belum ada transaksi di rentang ini.</p>
      ) : (
        <ul className="divide-y divide-garis border-t border-garis">
          {sorted.slice(0, 50).map((trx) => {
            const open = openId === trx.id
            const voided = trx.status === 'batal'
            return (
              <li key={trx.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-lantai"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : trx.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block font-semibold ${voided ? 'text-abu line-through' : ''}`}>
                      {trx.items.map((i) => `${formatNumber(i.qty)} ${i.name}`).join(', ')}
                    </span>
                    <span className="text-kecil text-abu">
                      {formatDateTime(trx.createdAt)}, {PAYMENT_METHODS[trx.method]}
                      {trx.customer && ` atas nama ${trx.customer}`}
                      {trx.source === 'suara' && ', lewat suara'}
                      {voided && ', dibatalkan'}
                      {trx.status === 'utang' && ', belum lunas'}
                    </span>
                  </span>
                  <span className={`font-bold ${voided ? 'text-abu line-through' : ''}`}>{rupiah(trx.total)}</span>
                  <ChevronDown size={18} className={`shrink-0 text-abu transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {open && (
                  <div className="bg-lantai px-5 py-3 text-kecil">
                    <p className="mb-2 text-abu">Struk {receiptNumber(trx)}</p>
                    <ul className="flex flex-col gap-1 font-struk">
                      {trx.items.map((item) => (
                        <li key={item.productId ?? item.name} className="flex justify-between gap-3">
                          <span>
                            {formatNumber(item.qty)} x {item.name}
                          </span>
                          <span>{rupiah(item.qty * item.price)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3">
                      <PrintReceipt transaction={trx} compact />
                    </div>
                    {!voided &&
                      (confirmId === trx.id ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span>Batalkan struk ini dan kembalikan stoknya?</span>
                          <button type="button" className="btn btn-danger min-h-9" onClick={() => onVoid(trx)}>
                            Batalkan struk ini
                          </button>
                          <button type="button" className="btn btn-ghost min-h-9" onClick={() => setConfirmId(null)}>
                            Tidak jadi
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn btn-ghost mt-2 -ml-3 min-h-9 text-cabai" onClick={() => setConfirmId(trx.id)}>
                          <Ban size={16} aria-hidden="true" />
                          Batalkan struk
                        </button>
                      ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {sorted.length > 50 && <p className="border-t border-garis px-5 py-3 text-kecil text-abu">Menampilkan 50 transaksi terbaru. Unduh CSV untuk semuanya.</p>}
    </section>
  )
}
