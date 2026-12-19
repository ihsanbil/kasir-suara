import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ScanLine, CalendarDays } from 'lucide-react'
import { Sheet } from './Sheet.jsx'
import { MoneyCamera } from './MoneyCamera.jsx'
import { QrisPay } from './QrisPay.jsx'
import { Segmented, MoneyInput, Field } from './ui.jsx'
import { rupiah, dayKey, formatDateLong } from '../lib/format.js'
import { suggestCash } from '../lib/cash.js'
import { knownCustomers } from '../services/debts.js'
import { PAYMENT_METHODS } from '../db/database.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { displayPhone, normalizePhone } from '../lib/debtReminder.js'
import { recordDebtContact, contactKey } from '../services/debtContacts.js'

/**
 * Bagian pembayaran di bawah struk: metode, uang diterima, kembalian,
 * dan nama pelanggan bila dicatat sebagai utang.
 */
export function Checkout({ total, payment, onPaymentChange, onSave, saving }) {
  const [method, setMethod] = useState('tunai')
  const [customer, setCustomer] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const customers = useLiveQuery(knownCustomers, [], [])
  const { settings } = useSettings()
  const [phone, setPhone] = useState('')
  const [due, setDue] = useState('')
  const today = dayKey(new Date())
  // Pelanggan lama: nomor WA yang pernah dicatat terisi sendiri.
  const known = settings.debtContacts?.[contactKey(customer)]
  const phoneOk = Boolean(normalizePhone(phone) || (!phone.trim() && known?.phone))
  // Pelanggan yang masih punya jatuh tempo: tanggalnya terisi, bisa diganti.
  const knownDue = known?.due && known.due >= today ? known.due : ''
  useEffect(() => {
    setDue(knownDue)
  }, [knownDue])
  const dueOk = Boolean(due) && due >= today

  // Nominal dari perintah suara ("bayar lima puluh ribu") ikut mengisi kolom ini.
  const paid = payment === 'exact' ? total : payment ?? 0
  const change = paid - total
  const short = method === 'tunai' && paid > 0 && change < 0

  useEffect(() => {
    if (payment !== null && payment !== undefined) setMethod('tunai')
  }, [payment])

  const canSave =
    total > 0 && !saving && (method === 'qris' || (method === 'tunai' && paid >= total) || (method === 'utang' && customer.trim() && phoneOk && dueOk))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!canSave) return
        if (method === 'utang') await recordDebtContact(customer, { phone: phone || known?.phone, due })
        onSave({ method, paid, customer })
      }}
    >
      <Segmented
        label="Metode bayar"
        value={method}
        onChange={setMethod}
        options={Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label }))}
        className="w-full"
      />

      {method === 'tunai' && (
        <div>
          <Field label="Uang diterima">
            {(props) => <MoneyInput {...props} value={paid} onChange={onPaymentChange} placeholder="0" />}
          </Field>
          {total > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Nominal cepat">
              {suggestCash(total).map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => onPaymentChange(amount)}
                  aria-pressed={paid === amount}
                  className={`min-h-10 rounded-lg px-3 text-kecil font-semibold ring-1 transition-colors ${
                    paid === amount ? 'bg-rolling text-white ring-rolling' : 'bg-kertas ring-garis hover:bg-rolling-soft'
                  }`}
                >
                  {amount === total ? 'Uang pas' : rupiah(amount)}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-kecil font-semibold text-rolling hover:underline" onClick={() => setCameraOpen(true)}>
            <ScanLine size={16} aria-hidden="true" />
            Hitung uang dengan kamera
          </button>
          <div className="mt-2 flex items-baseline justify-between rounded-xl bg-rolling-soft px-4 py-3" aria-live="polite">
            <span className="font-semibold">{short ? 'Uang kurang' : 'Kembalian'}</span>
            <span className={`text-sedang font-bold ${short ? 'text-cabai' : 'text-rolling'}`}>
              {paid > 0 ? rupiah(Math.abs(change)) : rupiah(0)}
            </span>
          </div>
        </div>
      )}

      {method === 'qris' && <QrisPay total={total} />}

      {method === 'utang' && (
        <Field label="Nama pelanggan" hint="Utang tercatat di menu Utang dan bisa ditandai lunas nanti.">
          {(props) => (
            <>
              <input
                {...props}
                className="input"
                list="daftar-pelanggan"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Misalnya Pak Darto"
                autoComplete="off"
              />
              <datalist id="daftar-pelanggan">
                {customers.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </>
          )}
        </Field>
      )}

      {method === 'utang' && (
        <>
          <Field
            label="Nomor WhatsApp pelanggan"
            hint={
              known?.phone && !phone.trim()
                ? `Memakai nomor yang dulu dicatat, berakhiran ${known.phone.slice(-4)}. Ketik nomor baru kalau sudah ganti.`
                : 'Wajib, supaya pengingat jatuh tempo langsung terbuka ke WhatsApp pelanggan.'
            }
          >
            {(props) => (
              <input
                {...props}
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={known?.phone ? displayPhone(known.phone) : '0812 3456 7890'}
                aria-invalid={phone.trim() !== '' && !normalizePhone(phone)}
              />
            )}
          </Field>
          {phone.trim() !== '' && !normalizePhone(phone) && <p className="-mt-2 text-kecil font-semibold text-cabai">Nomor belum lengkap. Contoh: 0812 3456 7890.</p>}
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center gap-2 font-semibold">
              <CalendarDays size={18} className="text-rolling" aria-hidden="true" />
              Bayar paling lambat
            </span>
            <input
              className="input min-h-13 text-sedang font-semibold"
              type="date"
              required
              min={today}
              value={due}
              aria-invalid={Boolean(due) && !dueOk}
              onChange={(e) => setDue(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
            />
            {dueOk ? (
              <span className="text-kecil text-abu">{formatDateLong(`${due}T12:00:00`)}</span>
            ) : (
              <span className="text-kecil font-semibold text-cabai">{due ? 'Pilih hari ini atau sesudahnya' : 'Ketuk untuk pilih tanggal'}</span>
            )}
          </label>
        </>
      )}

      <Sheet open={cameraOpen} onClose={() => setCameraOpen(false)} title="Hitung uang dengan kamera" description={total ? `Total belanja ${rupiah(total)}` : undefined}>
        {cameraOpen && (
          <MoneyCamera
            total={total}
            onUse={(amount) => {
              onPaymentChange(amount)
              setCameraOpen(false)
            }}
          />
        )}
      </Sheet>

      <button type="submit" className="btn btn-primary min-h-13 text-sedang" disabled={!canSave}>
        <Check size={20} aria-hidden="true" />
        Simpan transaksi
      </button>
    </form>
  )
}
