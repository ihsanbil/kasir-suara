import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Target, Wallet, Trash2, Plus, Share2, FileBadge, Calculator, CircleCheck, CircleAlert } from 'lucide-react'
import { db } from '../db/database.js'
import { summarize, bestSellers, revenueByDay } from '../lib/report.js'
import { rupiah, formatNumber, formatTime, startOfDay, dayKey } from '../lib/format.js'
import { parseExpense, profitAfterExpenses, EXPENSE_CATEGORIES } from '../lib/expense.js'
import { expectedCash, countDenominations, closingVerdict, targetProgress, suggestTarget, dailyRecap, DENOMINATIONS } from '../lib/cashbook.js'
import { addExpense, deleteExpense } from '../services/expenses.js'
import { shareText } from '../lib/share.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { useOnline } from '../hooks/useOnline.js'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js'
import { Sheet } from '../components/Sheet.jsx'
import { Field, MoneyInput, Stepper } from '../components/ui.jsx'
import { MicButton, CommandInput, Transcript } from '../components/Voice.jsx'
import { paymentsBetween } from '../lib/debtPayments.js'

const DAY = 86_400_000

/**
 * Buku kas harian: target omzet, pengeluaran lewat suara, laba bersih,
 * tutup kasir dengan hitung uang per pecahan, dan rekap ke WhatsApp.
 */
export default function KasPage() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const online = useOnline()
  const location = useLocation()
  const navigate = useNavigate()
  const start = startOfDay(new Date()).getTime()
  const end = start + DAY
  const today = dayKey(start)

  const data = useLiveQuery(async () => {
    const [sales, settled, expenses, closing, history] = await Promise.all([
      db.transactions.where('createdAt').between(start, end, true, false).toArray(),
      db.transactions.where('method').equals('utang').toArray().then((list) => paymentsBetween(list, start, end)),
      db.expenses.where('createdAt').between(start, end, true, false).reverse().sortBy('createdAt'),
      db.closings.where('createdAt').between(start, end, true, false).last(),
      db.transactions.where('createdAt').between(start - 14 * DAY, start, true, false).toArray(),
    ])
    return { sales, settled, expenses, closing, history }
  }, [start])

  const [expenseDraft, setExpenseDraft] = useState(null)
  const [closingOpen, setClosingOpen] = useState(false)
  const [targetOpen, setTargetOpen] = useState(false)

  const openExpense = (text) => {
    const parsed = parseExpense(text)
    setExpenseDraft({ ...parsed, amount: parsed.amount ?? 0, fromDrawer: true, transcript: text })
  }
  const speech = useSpeechRecognition({ onResult: (alternatives) => openExpense(alternatives[0]) })

  // Perintah pengeluaran yang diucapkan di halaman Kasir diteruskan ke sini.
  useEffect(() => {
    const text = location.state?.expense
    if (text) {
      openExpense(text)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, location.pathname, navigate])

  const book = useMemo(() => {
    if (!data) return null
    const summary = summarize(data.sales)
    const costs = profitAfterExpenses(data.expenses, summary.grossProfit)
    const opening = Number(settings[`modal-${today}`]) || 0
    const cash = expectedCash({ opening, sales: data.sales, debtPayments: data.settled, expenses: data.expenses })
    const daily = revenueByDay(data.history, 14, new Date(start - 1)).map((d) => d.revenue)
    return {
      summary,
      costs,
      cash,
      best: bestSellers(data.sales, 3),
      progress: targetProgress(summary.revenue, Number(settings.dailyTarget) || 0, summary.average),
      suggestion: suggestTarget(daily),
    }
  }, [data, settings, today, start])

  if (!data || !book) return null
  const { summary, costs, cash, progress } = book

  const sendRecap = () =>
    shareText(
      dailyRecap({
        storeName: settings.storeName,
        date: new Date(),
        revenue: summary.revenue,
        count: summary.count,
        grossProfit: summary.grossProfit,
        operational: costs.operational,
        netProfit: costs.netProfit,
        cash,
        best: book.best,
        target: Number(settings.dailyTarget) || 0,
        closing: data.closing,
      }),
      `Rekap ${settings.storeName}`,
    )

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Buku kas hari ini</h1>
          <p className="text-abu">Target, pengeluaran, laba bersih, dan tutup kasir.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/rapor" className="btn btn-quiet">
            <FileBadge size={18} aria-hidden="true" />
            Rapor usaha
          </Link>
          <button type="button" className="btn btn-primary" onClick={sendRecap}>
            <Share2 size={18} aria-hidden="true" />
            Kirim rekap
          </button>
        </div>
      </div>

      {/* Target harian */}
      <section className="panel mt-5 p-4" aria-labelledby="judul-target">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-terpal-soft text-tinta">
            <Target size={20} aria-hidden="true" />
          </span>
          <div className="min-w-[12rem] flex-1">
            <h2 id="judul-target" className="font-bold">
              Target omzet hari ini
            </h2>
            {progress ? (
              <>
                <p className="text-abu">
                  {rupiah(summary.revenue)} dari {rupiah(settings.dailyTarget)}
                </p>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-lantai ring-1 ring-garis" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.ratio * 100)} aria-label="Kemajuan target">
                  <div className={`h-full rounded-full ${progress.reached ? 'bg-rolling' : 'bg-terpal'}`} style={{ width: `${progress.ratio * 100}%` }} />
                </div>
                <p className="mt-2 text-kecil font-semibold">
                  {progress.reached
                    ? 'Target tercapai. Mantap.'
                    : `Kurang ${rupiah(progress.remaining)}${progress.salesNeeded ? `, sekitar ${progress.salesNeeded} pembeli lagi dengan belanja rata-rata ${rupiah(summary.average)}` : ''}.`}
                </p>
              </>
            ) : (
              <p className="text-abu">
                Pasang target supaya kelihatan berapa lagi yang perlu dikejar.
                {book.suggestion > 0 && ` Saran dari rata-rata 14 hari terakhir: ${rupiah(book.suggestion)}.`}
              </p>
            )}
          </div>
          <button type="button" className="btn btn-quiet ml-auto min-h-10 px-3 text-kecil" onClick={() => setTargetOpen(true)}>
            {progress ? 'Ubah' : 'Pasang target'}
          </button>
        </div>
      </section>

      {/* Angka hari ini */}
      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan hari ini">
        <Stat label="Omzet" value={rupiah(summary.revenue)} note={`${summary.count} transaksi`} />
        <Stat label="Laba kotor" value={rupiah(summary.grossProfit)} note="Omzet dikurangi modal barang" />
        <Stat label="Biaya operasional" value={rupiah(costs.operational)} note={costs.stock ? `Belanja stok ${rupiah(costs.stock)} tidak dihitung` : 'Gas, listrik, sewa, dan lainnya'} />
        <Stat label="Laba bersih" value={rupiah(costs.netProfit)} note="Yang benar-benar jadi untung" strong tone={costs.netProfit < 0 ? 'cabai' : 'rolling'} />
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* Pengeluaran */}
        <section className="panel p-4" aria-labelledby="judul-pengeluaran">
          <h2 id="judul-pengeluaran" className="font-bold">
            Pengeluaran
          </h2>
          <p className="text-kecil text-abu">Sebut seperti biasa, misalnya "keluar beli gas dua puluh dua ribu".</p>
          <div className="mt-3 flex items-center gap-3">
            <MicButton speech={speech} disabled={!online} disabledReason="Input suara butuh internet." />
            <CommandInput onSubmit={openExpense} label="Ketik pengeluaran" placeholder="token listrik 50rb" />
          </div>
          {(speech.listening || speech.error) && (
            <div className="mt-2">
              <Transcript speech={speech} idleText="" />
            </div>
          )}
          <button type="button" className="mt-3 inline-flex items-center gap-1.5 text-kecil font-semibold text-rolling hover:underline" onClick={() => setExpenseDraft({ amount: 0, category: 'lainnya', note: '', fromDrawer: true })}>
            <Plus size={16} aria-hidden="true" />
            Isi lewat formulir
          </button>

          {data.expenses.length === 0 ? (
            <p className="mt-4 rounded-xl bg-lantai p-4 text-center text-abu">Belum ada pengeluaran hari ini.</p>
          ) : (
            <ul className="mt-4 divide-y divide-garis">
              {data.expenses.map((expense) => (
                <li key={expense.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{expense.note}</p>
                    <p className="text-kecil text-abu">
                      {EXPENSE_CATEGORIES[expense.category]?.label}, {formatTime(expense.createdAt)}
                      {expense.fromDrawer === false && ', bukan dari laci'}
                    </p>
                  </div>
                  <span className="font-semibold">{rupiah(expense.amount)}</span>
                  <button type="button" className="icon-btn text-abu" onClick={() => deleteExpense(expense.id)} aria-label={`Hapus pengeluaran ${expense.note}`}>
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tutup kasir */}
        <section className="panel p-4" aria-labelledby="judul-tutup">
          <h2 id="judul-tutup" className="font-bold">
            Tutup kasir
          </h2>
          <p className="text-kecil text-abu">Cocokkan uang di laci dengan catatan sebelum pulang.</p>
          <div className="mt-3">
            <Field label="Modal di laci saat buka" hint="Uang kembalian yang disiapkan pagi tadi.">
              {(props) => <MoneyInput {...props} value={cash.opening} onChange={(value) => update(`modal-${today}`, value)} />}
            </Field>
          </div>
          <dl className="mt-4 flex flex-col gap-1.5 text-kecil">
            <Row label="Penjualan tunai" value={`+ ${rupiah(cash.cashSales)}`} />
            {cash.debtPaid > 0 && <Row label="Cicilan dan pelunasan utang tunai" value={`+ ${rupiah(cash.debtPaid)}`} />}
            <Row label="Pengeluaran dari laci" value={`- ${rupiah(cash.expensesOut)}`} />
            <Row label="QRIS (masuk rekening, bukan laci)" value={rupiah(cash.qrisSales)} muted />
            <div className="mt-1 border-t border-garis pt-2">
              <Row label="Seharusnya ada di laci" value={rupiah(cash.expected)} strong />
            </div>
          </dl>
          {cash.opening === 0 && cash.expected < 0 && (
            <p className="mt-3 text-kecil font-semibold text-cabai">Isi modal di laci dulu, supaya hitungannya tidak minus.</p>
          )}
          {data.closing && <ClosingResult closing={data.closing} />}
          <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => setClosingOpen(true)}>
            <Calculator size={18} aria-hidden="true" />
            {data.closing ? 'Hitung ulang uang di laci' : 'Hitung uang di laci'}
          </button>
        </section>
      </div>

      <ExpenseSheet
        draft={expenseDraft}
        onClose={() => setExpenseDraft(null)}
        onSave={async (expense) => {
          try {
            await addExpense(expense)
            toast(`Pengeluaran ${rupiah(expense.amount)} dicatat`)
            setExpenseDraft(null)
          } catch (error) {
            toast(error.message, { tone: 'error' })
          }
        }}
      />
      <ClosingSheet
        open={closingOpen}
        expected={cash.expected}
        onClose={() => setClosingOpen(false)}
        onSave={async (counted, counts, note) => {
          await db.closings.add({ createdAt: Date.now(), opening: cash.opening, expected: cash.expected, counted, counts, note })
          setClosingOpen(false)
          toast('Tutup kasir tersimpan')
        }}
      />
      <TargetSheet
        open={targetOpen}
        current={Number(settings.dailyTarget) || book.suggestion}
        suggestion={book.suggestion}
        onClose={() => setTargetOpen(false)}
        onSave={async (value) => {
          await update('dailyTarget', value)
          setTargetOpen(false)
          toast(value ? `Target ${rupiah(value)} per hari dipasang` : 'Target dimatikan')
        }}
      />
    </div>
  )
}

function Stat({ label, value, note, strong, tone = 'tinta' }) {
  return (
    <div className={`panel p-4 ${strong ? 'ring-2 ring-rolling/25' : ''}`}>
      <p className="text-kecil text-abu">{label}</p>
      <p className={`mt-1 text-sedang font-bold ${tone === 'cabai' ? 'text-cabai' : tone === 'rolling' ? 'text-rolling' : ''}`}>{value}</p>
      <p className="mt-0.5 text-kecil text-abu">{note}</p>
    </div>
  )
}

function Row({ label, value, strong, muted }) {
  return (
    <div className={`flex justify-between gap-3 ${muted ? 'text-abu' : ''}`}>
      <dt>{label}</dt>
      <dd className={strong ? 'text-isi font-bold' : 'font-semibold'}>{value}</dd>
    </div>
  )
}

function ClosingResult({ closing }) {
  const difference = closing.counted - closing.expected
  const verdict = closingVerdict(difference)
  const good = verdict.tone === 'pas'
  return (
    <div className={`mt-4 flex items-start gap-2 rounded-xl p-3 ${good ? 'bg-rolling-soft' : 'bg-cabai-soft text-cabai'}`}>
      {good ? <CircleCheck size={18} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" /> : <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />}
      <p className="text-kecil">
        <span className="font-semibold">{verdict.label}.</span> Dihitung {rupiah(closing.counted)}
        {difference !== 0 && `, selisih ${difference > 0 ? '+' : '-'}${rupiah(Math.abs(difference))}`}, pukul{' '}
        {formatTime(closing.createdAt)}.{closing.note && ` Catatan: ${closing.note}`}
      </p>
    </div>
  )
}

function ExpenseSheet({ draft, onClose, onSave }) {
  const [form, setForm] = useState(draft)
  useEffect(() => setForm(draft), [draft])
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  return (
    <Sheet
      open={Boolean(draft)}
      onClose={onClose}
      title="Catat pengeluaran"
      description={draft?.transcript ? `Dari "${draft.transcript}". Periksa dulu sebelum disimpan.` : undefined}
      footer={
        form && (
          <button type="button" className="btn btn-primary w-full" disabled={!form.amount} onClick={() => onSave(form)} autoFocus={Boolean(form.amount)}>
            <Wallet size={18} aria-hidden="true" />
            Simpan pengeluaran
          </button>
        )
      }
    >
      {form && (
        <div className="flex flex-col gap-4">
          <Field label="Nominal">{(props) => <MoneyInput {...props} value={form.amount} onChange={set('amount')} autoFocus={!form.amount} />}</Field>
          <Field label="Keterangan">{(props) => <input {...props} className="input" value={form.note} onChange={(e) => set('note')(e.target.value)} placeholder="Gas 3 kg" />}</Field>
          <Field label="Jenis" hint={EXPENSE_CATEGORIES[form.category]?.operational === false ? 'Belanja stok tidak mengurangi laba, karena modal barang sudah dihitung saat barang terjual.' : 'Biaya operasional mengurangi laba bersih.'}>
            {(props) => (
              <select {...props} className="input" value={form.category} onChange={(e) => set('category')(e.target.value)}>
                {Object.entries(EXPENSE_CATEGORIES).map(([key, category]) => (
                  <option key={key} value={key}>
                    {category.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 accent-rolling" checked={form.fromDrawer} onChange={(e) => set('fromDrawer')(e.target.checked)} />
            Uangnya diambil dari laci kasir
          </label>
        </div>
      )}
    </Sheet>
  )
}

function ClosingSheet({ open, expected, onClose, onSave }) {
  const [counts, setCounts] = useState({})
  const [note, setNote] = useState('')
  useEffect(() => {
    if (open) {
      setCounts({})
      setNote('')
    }
  }, [open])
  const counted = countDenominations(counts)
  const difference = counted - expected
  const verdict = closingVerdict(difference)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Hitung uang di laci"
      description={`Seharusnya ${rupiah(expected)}. Isi jumlah lembar atau keping tiap pecahan.`}
      footer={
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-abu">Terhitung</span>
            <span className="text-sedang font-bold">{rupiah(counted)}</span>
          </div>
          <p className={`text-kecil font-semibold ${verdict.tone === 'pas' ? 'text-rolling' : 'text-cabai'}`} aria-live="polite">
            {counted === 0 ? 'Belum ada uang yang dihitung.' : `${verdict.label}${difference !== 0 ? `, selisih ${difference > 0 ? '+' : '-'}${rupiah(Math.abs(difference))}` : ''}.`}
          </p>
          <button type="button" className="btn btn-primary w-full" disabled={counted === 0} onClick={() => onSave(counted, counts, note.trim())}>
            Simpan tutup kasir
          </button>
        </div>
      }
    >
      <ul className="grid gap-2 sm:grid-cols-2">
        {DENOMINATIONS.map((value) => (
          <li key={value} className="flex items-center justify-between gap-2 rounded-xl bg-kertas px-3 py-2 ring-1 ring-garis">
            <span className="font-semibold">{rupiah(value)}</span>
            <Stepper value={counts[value] || 0} label={rupiah(value)} onChange={(next) => setCounts((c) => ({ ...c, [value]: Math.round(next) }))} />
          </li>
        ))}
      </ul>
      <Field label="Catatan" className="mt-4">
        {(props) => <input {...props} className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Misalnya: kembalian kurang seribu ke Bu Sri" />}
      </Field>
      <p className="mt-3 text-kecil text-abu">{formatNumber(Object.values(counts).reduce((s, n) => s + (n || 0), 0))} lembar dan keping dihitung.</p>
    </Sheet>
  )
}

function TargetSheet({ open, current, suggestion, onClose, onSave }) {
  const [value, setValue] = useState(current)
  useEffect(() => {
    if (open) setValue(current)
  }, [open, current])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Target omzet harian"
      footer={
        <div className="flex gap-2">
          <button type="button" className="btn btn-quiet flex-1" onClick={() => onSave(0)}>
            Matikan
          </button>
          <button type="button" className="btn btn-primary flex-1" disabled={!value} onClick={() => onSave(value)}>
            Simpan target
          </button>
        </div>
      }
    >
      <Field label="Target per hari" hint={suggestion ? `Rata-rata 14 hari terakhir ditambah 10% kira-kira ${rupiah(suggestion)}.` : undefined}>
        {(props) => <MoneyInput {...props} value={value} onChange={setValue} autoFocus />}
      </Field>
    </Sheet>
  )
}
