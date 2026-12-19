import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Printer, FileBadge, Info } from 'lucide-react'
import { db } from '../db/database.js'
import { buildRapor, SCORE_LABELS, SCORE_WEIGHTS } from '../lib/rapor.js'
import { rupiah, formatDateLong, formatNumber } from '../lib/format.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { Field, EmptyState } from '../components/ui.jsx'

const MONTH = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' })
const percent = (n) => `${Math.round(n * 100)}%`

/**
 * Rapor Usaha: laporan satu halaman yang dicetak atau disimpan sebagai PDF,
 * untuk dibawa saat mengajukan modal ke bank atau koperasi.
 */
export default function RaporPage() {
  const { settings, update } = useSettings()
  const data = useLiveQuery(async () => ({ transactions: await db.transactions.toArray(), expenses: await db.expenses.toArray() }), [])
  const rapor = useMemo(() => (data ? buildRapor(data) : undefined), [data])

  if (rapor === undefined) return null
  if (rapor === null) {
    return (
      <div className="panel max-w-3xl">
        <EmptyState icon={FileBadge} title="Rapor belum bisa dibuat" actions={<Link to="/" className="btn btn-primary">Buka kasir</Link>}>
          Rapor disusun dari transaksi yang dicatat di kasir. Mulai catat penjualan, dan rapor terisi sendiri.
        </EmptyState>
      </div>
    )
  }

  const profile = [
    { key: 'ownerName', label: 'Nama pemilik', placeholder: 'Sri Wahyuni' },
    { key: 'businessType', label: 'Jenis usaha', placeholder: 'Warung makan dan minuman' },
    { key: 'businessAddress', label: 'Alamat usaha', placeholder: 'Jl. Melati No. 4, RT 02/RW 05' },
    { key: 'businessSince', label: 'Berjualan sejak', placeholder: '2019' },
  ]
  const maxMonthly = Math.max(...rapor.monthly.map((m) => m.revenue), 1)

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-judul font-bold">Rapor usaha</h1>
          <p className="text-abu">Ringkasan catatan kasir untuk mengajukan modal usaha ke bank atau koperasi.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Printer size={18} aria-hidden="true" />
          Cetak atau simpan PDF
        </button>
      </div>

      <section className="panel mt-5 p-4 print:hidden" aria-labelledby="judul-profil">
        <h2 id="judul-profil" className="font-bold">
          Identitas usaha
        </h2>
        <p className="text-kecil text-abu">Diisi sekali, tersimpan di perangkat ini, dan ikut tercetak di rapor.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {profile.map((field) => (
            <Field key={field.key} label={field.label}>
              {(props) => <input {...props} className="input" value={settings[field.key] ?? ''} placeholder={field.placeholder} onChange={(e) => update(field.key, e.target.value)} />}
            </Field>
          ))}
        </div>
      </section>

      {/* Dokumen yang dicetak */}
      <article className="rapor mt-5 rounded-2xl bg-kertas p-6 ring-1 ring-garis print:mt-0 print:rounded-none print:p-0 print:ring-0">
        <header className="flex items-start justify-between gap-4 border-b-2 border-tinta pb-4">
          <div>
            <p className="text-kecil font-semibold text-rolling">Rapor Usaha</p>
            <h2 className="text-judul leading-tight font-bold">{settings.storeName}</h2>
            <p className="text-abu">{settings.businessType}</p>
          </div>
          <div className="text-right">
            <p className="text-[2.5rem] leading-none font-bold text-rolling">{rapor.score}</p>
            <p className="text-kecil font-semibold">Skor kesehatan, {rapor.grade.toLowerCase()}</p>
          </div>
        </header>

        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-kecil">
          <Pair label="Pemilik" value={settings.ownerName || '-'} />
          <Pair label="Berjualan sejak" value={settings.businessSince || '-'} />
          <Pair label="Alamat" value={settings.businessAddress || '-'} />
          <Pair label="Periode catatan" value={`${formatDateLong(rapor.period.start)} sampai ${formatDateLong(rapor.period.end)}`} />
        </dl>

        <h3 className="rapor-h">Ringkasan</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Figure label="Omzet per bulan" value={rupiah(rapor.monthlyRevenue)} note="perkiraan dari rata-rata harian" />
          <Figure label="Laba bersih per bulan" value={rupiah(rapor.monthlyNet)} note="setelah modal dan biaya" />
          <Figure label="Margin laba kotor" value={percent(rapor.grossMargin)} note={`${formatNumber(rapor.count)} transaksi`} />
          <Figure label="Hari buka" value={`${rapor.period.activeDays} dari ${rapor.period.recordDays}`} note={`rata-rata ${rupiah(rapor.averageDaily)} per hari buka`} />
        </div>

        <h3 className="rapor-h">Omzet dan laba per bulan</h3>
        <table className="w-full text-kecil">
          <thead>
            <tr className="border-b border-garis text-left text-abu">
              <th className="py-1.5 font-semibold">Bulan</th>
              <th className="py-1.5 font-semibold">Omzet</th>
              <th className="py-1.5 text-right font-semibold">Laba kotor</th>
              <th className="py-1.5 text-right font-semibold">Biaya</th>
              <th className="py-1.5 text-right font-semibold">Laba bersih</th>
            </tr>
          </thead>
          <tbody>
            {rapor.monthly.map((month) => (
              <tr key={month.key} className="border-b border-garis/70">
                <td className="py-1.5 pr-2 whitespace-nowrap">
                  {MONTH.format(new Date(`${month.key}-01T00:00:00`))}
                  <span className="block text-abu">{month.activeDays} hari buka</span>
                </td>
                <td className="w-2/5 py-1.5 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 rounded-full bg-rolling" style={{ width: `${(month.revenue / maxMonthly) * 70}%` }} aria-hidden="true" />
                    <span className="whitespace-nowrap">{rupiah(month.revenue)}</span>
                  </div>
                </td>
                <td className="py-1.5 text-right">{rupiah(month.grossProfit)}</td>
                <td className="py-1.5 text-right">{rupiah(month.operational)}</td>
                <td className="py-1.5 text-right font-semibold">{rupiah(month.netProfit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rapor.growth !== null && (
          <p className="mt-2 text-kecil">
            Omzet 30 hari terakhir {rapor.growth >= 0 ? 'naik' : 'turun'} {percent(Math.abs(rapor.growth))} dibanding 30 hari sebelumnya.
          </p>
        )}

        <div className="grid gap-x-8 sm:grid-cols-2">
          <div>
            <h3 className="rapor-h">Cara pembeli membayar</h3>
            <dl className="flex flex-col gap-1 text-kecil">
              <Pair label="Tunai" value={percent(rapor.payments.tunai)} />
              <Pair label="QRIS (tercatat di rekening)" value={percent(rapor.payments.qris)} />
              <Pair label="Utang pelanggan" value={percent(rapor.payments.utang)} />
              <Pair label="Piutang belum dibayar" value={rupiah(rapor.receivable)} />
            </dl>
          </div>
          <div>
            <h3 className="rapor-h">Barang penyumbang omzet</h3>
            <ol className="flex flex-col gap-1 text-kecil">
              {rapor.topProducts.map((product, i) => (
                <li key={product.name} className="flex justify-between gap-3">
                  <span>
                    {i + 1}. {product.name}
                  </span>
                  <span className="font-semibold">{percent(product.share)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <h3 className="rapor-h">Rincian skor kesehatan usaha</h3>
        <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {Object.entries(rapor.parts).map(([key, value]) => (
            <li key={key} className="text-kecil">
              <div className="flex justify-between">
                <span>
                  {SCORE_LABELS[key]} <span className="text-abu">(bobot {SCORE_WEIGHTS[key]})</span>
                </span>
                <span className="font-semibold">{value}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-lantai ring-1 ring-garis" aria-hidden="true">
                <div className={`h-full rounded-full ${value >= 70 ? 'bg-rolling' : value >= 45 ? 'bg-terpal' : 'bg-cabai'}`} style={{ width: `${value}%` }} />
              </div>
            </li>
          ))}
        </ul>

        <h3 className="rapor-h">Perkiraan kemampuan mencicil</h3>
        <p className="text-kecil">
          {rapor.installmentCap > 0
            ? `Dengan laba bersih sekitar ${rupiah(rapor.monthlyNet)} per bulan, cicilan yang masih aman kira-kira ${rupiah(rapor.installmentCap)} per bulan (30% dari laba bersih).`
            : 'Laba bersih belum positif, jadi belum disarankan mengambil cicilan.'}
        </p>

        {rapor.advice.length > 0 && (
          <>
            <h3 className="rapor-h">Saran sebelum mengajukan</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-kecil">
              {rapor.advice.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}

        <footer className="mt-6 flex items-end justify-between gap-6 border-t border-garis pt-4 text-kecil text-abu">
          <p className="flex max-w-md items-start gap-2">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            Disusun otomatis oleh Kasir Suara dari {formatNumber(rapor.count)} transaksi yang dicatat di aplikasi. Skor ini penilaian sederhana aplikasi, bukan penilaian resmi bank. Keputusan pinjaman tetap di bank atau koperasi.
          </p>
          <div className="w-44 shrink-0 text-center">
            <div className="h-14 border-b border-tinta" />
            <p className="mt-1">{settings.ownerName || 'Pemilik usaha'}</p>
          </div>
        </footer>
      </article>
    </div>
  )
}

function Pair({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-abu">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  )
}

function Figure({ label, value, note }) {
  return (
    <div className="rounded-xl bg-lantai p-3 print:border print:border-garis print:bg-white">
      <p className="text-kecil text-abu">{label}</p>
      <p className="mt-0.5 font-bold">{value}</p>
      <p className="text-[0.7rem] text-abu">{note}</p>
    </div>
  )
}
