import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Mic, NotebookPen, PackagePlus, Wallet, PackageX, ChevronRight, CircleCheck, Target, Store, Trophy } from 'lucide-react'
import { db } from '../db/database.js'
import { summarize, bestSellers, revenueByDay } from '../lib/report.js'
import { RevenueBars } from '../components/Charts.jsx'
import { rupiah, formatNumber, formatDateLong, startOfDay } from '../lib/format.js'
import { targetProgress } from '../lib/cashbook.js'
import { dueDebts, dueLabel } from '../lib/debtReminder.js'
import { withComputedStock } from '../lib/recipe.js'
import { kindOf } from '../lib/business.js'
import { isLowStock } from '../services/products.js'
import { groupDebts } from '../services/debts.js'
import { useSettings } from '../hooks/useSettings.jsx'

/**
 * Beranda: satu layar untuk melihat keadaan warung hari ini, lalu langsung jualan.
 * Isinya disusun dari catatan sendiri: omzet, target, utang jatuh tempo, stok menipis.
 */
export default function BerandaPage() {
  const { settings } = useSettings()
  const start = startOfDay(new Date()).getTime()
  const data = useLiveQuery(async () => {
    const [week, openDebts, products] = await Promise.all([
      db.transactions.where('createdAt').aboveOrEqual(start - 6 * 86_400_000).toArray(),
      db.transactions.where('status').equals('utang').toArray(),
      db.products.toArray(),
    ])
    return { week, sales: week.filter((t) => t.createdAt >= start), openDebts, products: withComputedStock(products) }
  }, [start])

  const kind = kindOf(settings)
  const KindIcon = kind?.icon ?? Store
  const today = summarize(data?.sales ?? [])
  const debts = groupDebts(data?.openDebts ?? [])
  const due = dueDebts(debts, settings.debtContacts ?? {})
  const debtTotal = debts.reduce((s, d) => s + d.total, 0)
  const low = (data?.products ?? []).filter(isLowStock)
  const top = bestSellers(data?.sales ?? [], 3)
  const target = Number(settings.dailyTarget) || 0
  const progress = targetProgress(today.revenue, target, today.average)
  const daily = revenueByDay(data?.week ?? [], 7)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <section className="flex flex-wrap items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-rolling text-white">
          <KindIcon size={28} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-judul font-bold leading-tight break-words">{settings.storeName}</h1>
          <p className="text-abu">
            {kind ? `${kind.label} · ` : ''}
            {formatDateLong(new Date())}
          </p>
        </div>
        <Link to="/" className="btn btn-primary min-h-14 w-full px-6 text-sedang sm:w-auto">
          <Mic size={22} aria-hidden="true" />
          Mulai jualan
        </Link>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_1fr]">
        <section className="panel flex min-w-0 flex-col gap-4 p-5" aria-labelledby="hari-ini">
          <div>
            <h2 id="hari-ini" className="text-kecil font-semibold tracking-wide text-abu uppercase">
              Jualan hari ini
            </h2>
            <p className="mt-1 font-mono text-[2.5rem] leading-none font-bold text-rolling tabular-nums">{rupiah(today.revenue)}</p>
            <p className="mt-2 text-abu">
              {today.count ? `${formatNumber(today.count)} transaksi, rata-rata ${rupiah(today.average)}` : 'Belum ada penjualan. Penjualan pertama tinggal diucapkan.'}
            </p>
          </div>

          {progress ? (
            <div>
              <div className="flex items-baseline justify-between gap-3 text-kecil">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Target size={16} aria-hidden="true" />
                  Target {rupiah(target)}
                </span>
                <span className="text-abu">{progress.reached ? 'Tercapai' : `Kurang ${rupiah(progress.remaining)}`}</span>
              </div>
              <div
                className="mt-2 h-3 overflow-hidden rounded-full bg-lantai"
                role="progressbar"
                aria-label="Kemajuan target harian"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress.ratio * 100)}
              >
                <div className={`h-full rounded-full ${progress.reached ? 'bg-rolling' : 'bg-terpal'}`} style={{ width: `${Math.max(3, progress.ratio * 100)}%` }} />
              </div>
            </div>
          ) : (
            <Link to="/kas" className="flex items-center gap-2 text-kecil font-semibold text-rolling underline-offset-4 hover:underline">
              <Target size={16} aria-hidden="true" />
              Pasang target harian di Buku kas
            </Link>
          )}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-dashed border-garis pt-4 sm:grid-cols-3">
            <div>
              <dt className="text-kecil text-abu">Laba kotor</dt>
              <dd className="font-bold tabular-nums">{rupiah(today.grossProfit)}</dd>
            </div>
            <div>
              <dt className="text-kecil text-abu">Utang belum lunas</dt>
              <dd className="font-bold tabular-nums">{rupiah(debtTotal)}</dd>
              <dd className="text-kecil text-abu">{debts.length ? `${debts.length} pelanggan` : 'Tidak ada'}</dd>
            </div>
            <div>
              <dt className="text-kecil text-abu">Paling laku</dt>
              {top.length ? (
                <dd className="flex items-center gap-1.5 font-bold">
                  <Trophy size={16} className="shrink-0 text-terpal" aria-hidden="true" />
                  <span className="truncate">{top[0].name}</span>
                </dd>
              ) : (
                <dd className="font-bold">Belum ada</dd>
              )}
              {top.length > 0 && <dd className="text-kecil text-abu">{formatNumber(top[0].qty)} {top[0].unit || 'terjual'}</dd>}
            </div>
          </dl>
        </section>

        <section className="panel flex min-w-0 flex-col p-5" aria-labelledby="perhatian">
          <h2 id="perhatian" className="text-sedang font-bold">
            Perlu perhatian
          </h2>
          {due.length === 0 && low.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-abu">
              <CircleCheck size={32} className="text-rolling" aria-hidden="true" />
              <p>Semua aman hari ini. Tidak ada tagihan jatuh tempo atau stok menipis.</p>
            </div>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {due.slice(0, 3).map((d) => (
                <AttentionRow key={`u-${d.key}`} to="/utang" icon={NotebookPen} tone="bg-cabai-soft text-cabai" title={`Tagih ${d.name}`} body={`${rupiah(d.total)}, ${dueLabel(d.pastDue)}`} />
              ))}
              {low.slice(0, 3).map((p) => (
                <AttentionRow key={`s-${p.id}`} to="/produk" icon={PackageX} tone="bg-terpal-soft text-tinta" title={`Stok ${p.name} menipis`} body={`Sisa ${formatNumber(p.stock)} ${p.unit || ''}`.trim()} />
              ))}
              {due.length + low.length > 6 && <li className="px-1 text-kecil text-abu">Masih ada {due.length + low.length - 6} lagi di Utang dan Produk.</li>}
            </ul>
          )}
        </section>
      </div>

      <section className="panel p-5" aria-labelledby="grafik-minggu">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 id="grafik-minggu" className="text-sedang font-bold">
            Penjualan 7 hari terakhir
          </h2>
          <Link to="/laporan" className="text-kecil font-semibold text-rolling hover:underline">
            Lihat laporan lengkap
          </Link>
        </div>
        <RevenueBars days={daily} />
      </section>

      <section aria-labelledby="pintas">
        <h2 id="pintas" className="sr-only">
          Pintasan
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Shortcut to="/" icon={Mic} label="Jualan pakai suara" />
          <Shortcut to="/utang" icon={NotebookPen} label="Buku utang" />
          <Shortcut to="/stok-masuk" icon={PackagePlus} label="Catat stok masuk" />
          <Shortcut to="/kas" icon={Wallet} label="Catat pengeluaran" />
        </div>
      </section>
    </div>
  )
}

function AttentionRow({ to, icon: Icon, tone, title, body }) {
  return (
    <li>
      <Link to={to} className="flex min-h-14 items-center gap-3 rounded-2xl bg-lantai p-3 hover:ring-1 hover:ring-tepi">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block text-kecil text-abu">{body}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-abu" aria-hidden="true" />
      </Link>
    </li>
  )
}

function Shortcut({ to, icon: Icon, label }) {
  return (
    <Link to={to} className="panel flex min-h-20 min-w-0 flex-col items-start gap-2 p-4 font-semibold hover:ring-tepi sm:flex-row sm:items-center sm:gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-rolling-soft text-rolling">
        <Icon size={22} aria-hidden="true" />
      </span>
      {label}
    </Link>
  )
}
