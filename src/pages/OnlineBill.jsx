import { useEffect, useMemo, useState } from 'react'
import {
  Store, ShoppingBag, CircleCheck, Hourglass, Download, ScanLine, HandCoins, Wallet, NotebookPen, Pencil, RefreshCw, CalendarClock,
} from 'lucide-react'
import { quickAmounts } from '../lib/billing.js'
import { readQris } from '../lib/qris.js'
import { rupiah, formatDateShort, formatNumber } from '../lib/format.js'
import { useQrisImage } from '../components/QrisPay.jsx'
import { claimPayment, loadPublicBill } from '../services/billLinks.js'

const REASONS = {
  nominal: 'Nominalnya lebih dari sisa utang.',
  terlalu_banyak: 'Masih ada pembayaran yang belum dicek warung.',
  tidak_ada: 'Tagihan ini sudah tidak berlaku.',
}

function Shell({ children }) {
  return (
    <main className="min-h-dvh bg-lantai px-4 py-6">
      <div className="mx-auto flex max-w-sm flex-col gap-4">{children}</div>
    </main>
  )
}

function Notice({ icon: Icon, title, children }) {
  return (
    <Shell>
      <div className="panel mt-10 flex flex-col items-center gap-2 p-6 text-center">
        <Icon size={36} className="text-abu" aria-hidden="true" />
        <h1 className="text-sedang font-bold">{title}</h1>
        {children && <p className="text-abu">{children}</p>}
      </div>
    </Shell>
  )
}

/**
 * Tagihan online untuk pelanggan: sisa utang, riwayat belanja dan cicilan, dan
 * bayar sebagian atau semua lewat QRIS. Setelah membayar, pelanggan menekan
 * "Sudah bayar" dan warung mengeceknya.
 */
export default function OnlineBill({ token }) {
  const [bill, setBill] = useState(undefined)
  const [amount, setAmount] = useState(0)
  const [custom, setCustom] = useState('')
  const [typing, setTyping] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(0)
  const [error, setError] = useState('')

  const load = () =>
    loadPublicBill(token)
      .then((data) => setBill(data ?? null))
      .catch(() => setBill((b) => (b === undefined ? 'offline' : b)))

  useEffect(() => {
    load()
  }, [token])

  const info = bill && typeof bill === 'object' ? bill.data : null
  const pending = bill?.claims?.filter((c) => c.status === 'menunggu').reduce((s, c) => s + c.amount, 0) ?? 0
  const remaining = bill?.remaining ?? 0
  const payable = Math.max(0, remaining - pending)
  const qrisOk = useMemo(() => {
    if (!info?.qris) return false
    try {
      readQris(info.qris)
      return true
    } catch {
      return false
    }
  }, [info])
  const { image } = useQrisImage(qrisOk && amount > 0 ? info.qris : null, amount)

  useEffect(() => {
    document.title = info ? `Tagihan ${info.store}` : 'Tagihan'
  }, [info])

  if (bill === undefined) return <Notice icon={RefreshCw} title="Membuka tagihan" />
  if (bill === 'offline') return <Notice icon={Wallet} title="Tidak ada sinyal">Coba buka lagi tautannya sebentar lagi.</Notice>
  if (!info) return <Notice icon={NotebookPen} title="Tagihan tidak ditemukan">Minta warung mengirim ulang tautannya.</Notice>

  const choices = quickAmounts(payable)
  const pick = (value) => {
    setAmount(value)
    setTyping(false)
    setError('')
  }
  const download = () => {
    const a = document.createElement('a')
    a.href = image
    a.download = `qris-${info.store.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${amount}.png`
    a.click()
  }
  const confirm = async () => {
    setSending(true)
    setError('')
    try {
      const result = await claimPayment(token, amount)
      if (result?.ok) {
        setSent(amount)
        setAmount(0)
        setBill((b) => ({ ...b, claims: [{ amount, status: 'menunggu', at: new Date().toISOString() }, ...(b.claims ?? [])] }))
        setTimeout(load, 1500)
      } else {
        setError(REASONS[result?.reason] ?? 'Belum bisa dikirim. Coba lagi.')
      }
    } catch {
      setError('Tidak ada sinyal. Coba lagi.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Shell>
      <header className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-rolling text-kertas" aria-hidden="true">
          <Store size={22} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sedang font-bold">{info.store}</span>
          {info.customer && <span className="block text-kecil text-abu">Untuk {info.customer}</span>}
        </span>
      </header>

      {/* Angka utama */}
      <section className="panel p-5 text-center" aria-label="Sisa utang">
        {remaining === 0 ? (
          <div className="flex flex-col items-center gap-1">
            <CircleCheck size={44} className="text-rolling" aria-hidden="true" />
            <p className="text-judul font-bold text-rolling">Lunas</p>
            <p className="text-abu">Terima kasih</p>
          </div>
        ) : (
          <>
            <p className="text-kecil text-abu">Sisa utang</p>
            <p className="text-[2.25rem] font-bold leading-tight text-cabai">{rupiah(remaining)}</p>
            {info.due && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-kecil text-abu">
                <CalendarClock size={15} aria-hidden="true" />
                Jatuh tempo {formatDateShort(info.due)}
              </p>
            )}
          </>
        )}
        {pending > 0 && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-terpal-soft px-3 py-1 text-kecil font-semibold">
            <Hourglass size={15} aria-hidden="true" />
            {rupiah(pending)} sedang dicek warung
          </p>
        )}
      </section>

      {sent > 0 && (
        <p className="flex items-center gap-2 rounded-xl bg-rolling-soft p-3 font-semibold text-rolling" role="status">
          <CircleCheck size={20} aria-hidden="true" />
          {rupiah(sent)} terkirim, tunggu dicek warung
        </p>
      )}

      {/* Bayar */}
      {payable > 0 && qrisOk && (
        <section className="panel flex flex-col gap-3 p-4" aria-label="Bayar">
          <h2 className="flex items-center gap-2 font-bold">
            <HandCoins size={20} className="text-rolling" aria-hidden="true" />
            Bayar berapa?
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={amount === payable && !typing}
              className={`btn col-span-2 min-h-12 ${amount === payable && !typing ? 'btn-primary' : 'btn-quiet'}`}
              onClick={() => pick(payable)}
            >
              <CircleCheck size={18} aria-hidden="true" />
              Semua {rupiah(payable)}
            </button>
            {choices.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={amount === value && !typing}
                className={`btn min-h-12 ${amount === value && !typing ? 'btn-primary' : 'btn-quiet'}`}
                onClick={() => pick(value)}
              >
                {rupiah(value)}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={typing}
              className={`btn min-h-12 ${choices.length % 2 === 0 ? 'col-span-2' : ''} ${typing ? 'btn-primary' : 'btn-quiet'}`}
              onClick={() => {
                setTyping(true)
                setAmount(Math.min(Number(custom) || 0, payable))
              }}
            >
              <Pencil size={18} aria-hidden="true" />
              Ketik
            </button>
          </div>
          {typing && (
            <label className="flex items-center gap-2 rounded-xl bg-lantai px-3 ring-1 ring-garis focus-within:ring-2 focus-within:ring-rolling">
              <span className="font-semibold text-abu">Rp</span>
              <input
                inputMode="numeric"
                autoFocus
                aria-label="Nominal bayar"
                className="min-h-12 w-full bg-transparent text-sedang font-bold outline-none"
                value={custom ? formatNumber(Number(custom)) : ''}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 9)
                  setCustom(digits)
                  setAmount(Math.min(Number(digits) || 0, payable))
                }}
                placeholder="0"
              />
            </label>
          )}

          {amount > 0 && image && (
            <div className="flex flex-col items-center gap-3 border-t border-garis pt-3">
              <img src={image} alt={`QRIS ${rupiah(amount)}`} className="w-full max-w-60 rounded-xl bg-white p-1" style={{ imageRendering: 'pixelated' }} />
              <p className="text-sedang font-bold">{rupiah(amount)}</p>
              <ol className="grid w-full grid-cols-3 gap-2 text-center text-kecil text-abu">
                {[
                  [Download, 'Simpan'],
                  [ScanLine, 'Pindai'],
                  [CircleCheck, 'Sudah bayar'],
                ].map(([Icon, label], i) => (
                  <li key={label} className="flex flex-col items-center gap-1 rounded-xl bg-lantai p-2">
                    <Icon size={20} className="text-rolling" aria-hidden="true" />
                    <span>{label}</span>
                  </li>
                ))}
              </ol>
              <button type="button" className="btn btn-quiet w-full" onClick={download}>
                <Download size={18} aria-hidden="true" />
                Simpan QRIS
              </button>
              <button type="button" className="btn btn-primary w-full min-h-12" disabled={sending} onClick={confirm}>
                <CircleCheck size={18} aria-hidden="true" />
                {sending ? 'Mengirim…' : `Sudah bayar ${rupiah(amount)}`}
              </button>
            </div>
          )}
          {error && (
            <p className="text-kecil font-semibold text-cabai" role="alert">
              {error}
            </p>
          )}
        </section>
      )}

      {payable > 0 && !qrisOk && (
        <p className="flex items-center gap-2 rounded-xl bg-rolling-soft p-3 font-semibold">
          <Wallet size={20} className="text-rolling" aria-hidden="true" />
          Bayar langsung di warung
        </p>
      )}

      {/* Riwayat */}
      {info.entries?.length > 0 && (
        <section className="panel p-4" aria-label="Riwayat">
          <ul className="flex flex-col divide-y divide-garis">
            {[...info.entries].reverse().map((e, i) => {
              const paid = e.k === 'bayar'
              const Icon = paid ? CircleCheck : ShoppingBag
              return (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${paid ? 'bg-rolling-soft text-rolling' : 'bg-lantai text-abu'}`} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{paid ? `Bayar${e.via === 'qris' ? ' QRIS' : ''}` : e.desc || 'Belanja'}</span>
                    <span className="block text-kecil text-abu">{formatDateShort(e.at)}</span>
                  </span>
                  <span className={`font-semibold ${paid ? 'text-rolling' : ''}`}>
                    {paid ? '−' : ''}
                    {rupiah(e.amount)}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </Shell>
  )
}
