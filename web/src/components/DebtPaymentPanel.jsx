import { useState } from 'react'
import { Banknote, QrCode, CircleCheck, Pencil, X } from 'lucide-react'
import { rupiah, formatNumber } from '../lib/format.js'
import { quickAmounts } from '../lib/billing.js'

/**
 * Pemilik mencatat uang dari pelanggan yang berutang: semua atau sebagian
 * (cicilan), tunai atau QRIS. Dua langkah: berapa, lalu lewat apa.
 */
export function DebtPaymentPanel({ name, remaining, onPay, onClose }) {
  const [amount, setAmount] = useState(remaining)
  const [typing, setTyping] = useState(false)
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const choices = quickAmounts(remaining)

  const option = (value, label, icon, wide = false) => {
    const active = !typing && amount === value
    return (
      <button
        key={label}
        type="button"
        aria-pressed={active}
        className={`btn min-h-11 ${wide ? 'col-span-2' : ''} ${active ? 'btn-primary' : 'btn-quiet'}`}
        onClick={() => {
          setTyping(false)
          setAmount(value)
        }}
      >
        {icon}
        {label}
      </button>
    )
  }

  const pay = async (via) => {
    if (!(amount > 0)) return
    setBusy(true)
    try {
      await onPay(amount, via)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 rounded-xl bg-kertas p-3 ring-1 ring-garis">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-bold">Bayaran {name}</p>
        <button type="button" className="btn btn-ghost min-h-9 px-2" aria-label="Tutup" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {option(remaining, `Semua ${rupiah(remaining)}`, <CircleCheck size={18} aria-hidden="true" />, true)}
        {choices.map((value) => option(value, rupiah(value)))}
        <button
          type="button"
          aria-pressed={typing}
          className={`btn min-h-11 ${choices.length % 2 === 0 ? 'col-span-2' : ''} ${typing ? 'btn-primary' : 'btn-quiet'}`}
          onClick={() => {
            setTyping(true)
            setAmount(Math.min(Number(custom) || 0, remaining))
          }}
        >
          <Pencil size={18} aria-hidden="true" />
          Ketik
        </button>
      </div>
      {typing && (
        <label className="mt-2 flex items-center gap-2 rounded-xl bg-lantai px-3 ring-1 ring-garis focus-within:ring-2 focus-within:ring-rolling">
          <span className="font-semibold text-abu">Rp</span>
          <input
            inputMode="numeric"
            autoFocus
            aria-label="Nominal yang dibayar"
            className="min-h-11 w-full bg-transparent font-bold outline-none"
            value={custom ? formatNumber(Number(custom)) : ''}
            placeholder="0"
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 9)
              setCustom(digits)
              setAmount(Math.min(Number(digits) || 0, remaining))
            }}
          />
        </label>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary min-h-12" disabled={busy || !(amount > 0)} onClick={() => pay('tunai')}>
          <Banknote size={18} aria-hidden="true" />
          Tunai
        </button>
        <button type="button" className="btn btn-quiet min-h-12" disabled={busy || !(amount > 0)} onClick={() => pay('qris')}>
          <QrCode size={18} aria-hidden="true" />
          QRIS
        </button>
      </div>
    </div>
  )
}
