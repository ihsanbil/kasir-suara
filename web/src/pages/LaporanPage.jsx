import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { FileSpreadsheet, FileDown, Printer, TableProperties } from 'lucide-react'
import { db } from '../db/database.js'
import { buildXlsx } from '../lib/xlsx.js'
import { buildReport, periodRange, REPORTS } from '../lib/reportTables.js'
import { transactionsByHour } from '../lib/report.js'
import { rupiah, dayKey, formatDateShort } from '../lib/format.js'
import { downloadFile } from '../services/backup.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { Segmented, EmptyState } from '../components/ui.jsx'
import { BusyHours } from '../components/Charts.jsx'
import { BundleIdeas } from '../components/Bundles.jsx'

const PERIODS = [
  { value: 'hari', label: 'Hari ini' },
  { value: 'minggu', label: 'Minggu ini' },
  { value: 'bulan', label: 'Bulan ini' },
  { value: 'tahun', label: 'Tahun ini' },
  { value: 'pilih', label: 'Pilih tanggal' },
]

/**
 * Laporan: tabel rinci baris demi baris dengan total akhir, untuk dicek,
 * dicetak, atau diunduh. Ringkasan cepat ada di Beranda.
 */
export default function LaporanPage() {
  const { settings } = useSettings()
  const [kind, setKind] = useState('penjualan')
  const [period, setPeriod] = useState('hari')
  const today = dayKey(new Date())
  const [custom, setCustom] = useState({ from: today, to: today })
  const range = useMemo(() => periodRange(period, custom), [period, custom])

  const data = useLiveQuery(async () => {
    const [transactions, expenses, openDebts] = await Promise.all([
      db.transactions.where('createdAt').between(range.from, range.to, true, false).toArray(),
      db.expenses.where('createdAt').between(range.from, range.to, true, false).toArray(),
      db.transactions.where('status').equals('utang').toArray(),
    ])
    return { transactions, expenses, openDebts }
  }, [range.from, range.to])

  const report = useMemo(() => (data ? buildReport(kind, { ...data, range }) : null), [kind, data, range])
  if (!report) return null

  const periodText =
    kind === 'utang'
      ? 'Semua yang belum lunas'
      : range.to - range.from <= 86_400_000
        ? formatDateShort(range.from)
        : `${formatDateShort(range.from)} sampai ${formatDateShort(range.to - 1)}`
  const title = `Laporan ${REPORTS[kind].toLowerCase()}`
  const fileBase = `${title.toLowerCase().replace(/\s+/g, '-')}-${dayKey(range.from)}`

  const exportExcel = () => {
    const header = report.columns.map((c) => c.label)
    const rows = [[`${title}, ${settings.storeName}`], [periodText], [], header, ...report.rows, ...(report.total ? [report.total] : [])]
    downloadFile(`${fileBase}.xlsx`, buildXlsx([{ name: REPORTS[kind], rows }]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  }
  const print = () => {
    const previous = document.title
    document.title = `${title} ${settings.storeName} ${periodText}`
    window.print()
    setTimeout(() => (document.title = previous), 1000)
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="print:hidden">
        <h1 className="text-judul font-bold">Laporan</h1>
        <p className="text-abu">Pilih jenis laporan dan periodenya. Bisa dicetak atau diunduh.</p>
        <div className="mt-4 flex flex-col items-start gap-3">
          <div className="max-w-full overflow-x-auto">
            <Segmented label="Jenis laporan" value={kind} onChange={setKind} options={Object.entries(REPORTS).map(([value, label]) => ({ value, label }))} />
          </div>
          {kind !== 'utang' && (
            <div className="max-w-full overflow-x-auto">
              <Segmented label="Periode" value={period} onChange={setPeriod} options={PERIODS} />
            </div>
          )}
          {kind !== 'utang' && period === 'pilih' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                <span className="text-kecil font-semibold">Dari</span>
                <input type="date" className="input w-auto" value={custom.from} max={today} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
              </label>
              <label className="flex items-center gap-2">
                <span className="text-kecil font-semibold">Sampai</span>
                <input type="date" className="input w-auto" value={custom.to} max={today} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
              </label>
            </div>
          )}
        </div>
      </div>

      <section className="panel mt-5 overflow-hidden print:mt-0" aria-labelledby="judul-laporan">
        <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
          <div>
            <h2 id="judul-laporan" className="text-sedang font-bold">
              {title}
            </h2>
            <p className="text-kecil text-abu">
              {settings.storeName}, {periodText}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" className="btn btn-quiet min-h-11" onClick={print}>
              <Printer size={18} aria-hidden="true" />
              Cetak
            </button>
            <button type="button" className="btn btn-quiet min-h-11" onClick={print} title="Di jendela cetak, pilih Simpan sebagai PDF">
              <FileDown size={18} aria-hidden="true" />
              PDF
            </button>
            <button type="button" className="btn btn-quiet min-h-11" onClick={exportExcel} disabled={!report.rows.length}>
              <FileSpreadsheet size={18} aria-hidden="true" />
              Excel
            </button>
          </div>
        </div>

        {report.rows.length === 0 ? (
          <EmptyState icon={TableProperties} title="Belum ada data">
            Tidak ada catatan untuk periode ini. Coba pilih periode lain.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] border-t border-garis text-left">
              <thead className="bg-lantai text-kecil text-abu">
                <tr>
                  {report.columns.map((c) => (
                    <th key={c.label} scope="col" className={`px-4 py-2.5 font-semibold ${c.money || c.number ? 'text-right' : ''}`}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-garis">
                {report.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => (
                      <td key={c} className={`px-4 py-2.5 align-top ${report.columns[c].wrap ? '' : 'whitespace-nowrap'} ${report.columns[c].money || report.columns[c].number ? 'text-right tabular-nums' : ''} ${c === 0 ? 'font-semibold' : ''}`}>
                        {report.columns[c].money ? rupiah(cell) : cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {report.total && (
                <tfoot className="border-t-2 border-tinta font-bold">
                  <tr>
                    {report.total.map((cell, c) => (
                      <td key={c} className={`whitespace-nowrap px-4 py-3 ${report.columns[c].money || report.columns[c].number ? 'text-right tabular-nums' : ''}`}>
                        {report.columns[c].money ? rupiah(cell) : cell}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        {report.note && <p className="border-t border-garis px-5 py-3 text-kecil text-abu">{report.note}</p>}
      </section>

      {kind === 'penjualan' && data.transactions.length > 0 && (
        <section className="panel mt-5 p-5 print:hidden" aria-labelledby="judul-jam">
          <h2 id="judul-jam" className="mb-3 font-bold">
            Jam ramai
          </h2>
          <BusyHours hours={transactionsByHour(data.transactions.filter((t) => t.status !== 'batal'))} />
        </section>
      )}
      {kind === 'barang' && (
        <div className="print:hidden">
          <BundleIdeas />
        </div>
      )}
    </div>
  )
}
