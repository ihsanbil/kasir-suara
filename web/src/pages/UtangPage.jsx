import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { NotebookPen, ChevronDown, CircleCheck, Send, BellRing, Phone, CalendarClock, HandCoins, Check, X, Hourglass } from 'lucide-react'
import { db } from '../db/database.js'
import { groupDebts, recordPayment, settleTransaction } from '../services/debts.js'
import { paidOf, remainingOf } from '../lib/debtPayments.js'
import { acceptClaim, publishBill, refreshBill, rejectClaim } from '../services/billLinks.js'
import { dropClaim, refreshClaims, useBillClaims } from '../hooks/useBillClaims.js'
import { DebtPaymentPanel } from '../components/DebtPaymentPanel.jsx'
import { rupiah, formatNumber, formatDateTime, dayKey } from '../lib/format.js'
import { useToast } from '../hooks/useToast.jsx'
import { EmptyState } from '../components/ui.jsx'
import { useSettings } from '../hooks/useSettings.jsx'
import { billLinkUrl, billMessage, billUrl } from '../lib/billing.js'
import { shareText } from '../lib/share.js'
import { daysPastDue, displayPhone, dueDebts, dueLabel, normalizePhone, reminderMessage, whatsappTo } from '../lib/debtReminder.js'
import { clearDue, markReminded, updateDebtContact } from '../services/debtContacts.js'
import { publicOrigin } from '../lib/publicOrigin.js'

/** Berapa hari sejak tanggal tertentu, untuk menandai utang yang sudah lama. */
const daysSince = (time) => Math.floor((Date.now() - time) / 86_400_000)

export default function UtangPage() {
  const open = useLiveQuery(() => db.transactions.where('status').equals('utang').toArray(), [])
  const [expanded, setExpanded] = useState(null)
  const [payingKey, setPayingKey] = useState(null)
  const claims = useBillClaims()
  const [settlingId, setSettlingId] = useState(null)
  const toast = useToast()
  const { settings } = useSettings()

  const contacts = settings.debtContacts ?? {}
  const hashUrl = (group) =>
    billUrl({ storeName: settings.storeName, customer: group.name, transactions: group.transactions, qris: settings.qrisPayload || '' }, publicOrigin())
  /** Tautan tagihan online (bisa dicicil). Tanpa sinyal, tautan lama tetap dipakai. */
  const urlFor = async (group) => {
    try {
      const token = await publishBill(group.key)
      if (token) return billLinkUrl(token, publicOrigin())
    } catch {
      // jatuh ke tautan lama
    }
    return hashUrl(group)
  }

  const nameOf = (key) => groups.find((g) => g.key === key)?.name ?? contacts[key]?.name ?? key.replace(/\b\w/g, (c) => c.toUpperCase())

  const pay = async (group, amount, via) => {
    const { remaining } = await recordPayment(group.key, amount, via)
    if (remaining === 0) await clearDue(group.key)
    setPayingKey(null)
    refreshBill(group.key)
    toast(remaining === 0 ? `${group.name} lunas` : `${rupiah(amount)} dicatat, sisa ${rupiah(remaining)}`)
  }

  const resolve = async (claim, ok) => {
    dropClaim(claim.id)
    try {
      if (ok) {
        const { remaining, duplicate } = await acceptClaim(claim)
        if (remaining === 0) await clearDue(claim.customer_key)
        toast(duplicate ? 'Sudah dicatat sebelumnya' : remaining === 0 ? `${nameOf(claim.customer_key)} lunas` : `${rupiah(claim.amount)} diterima, sisa ${rupiah(remaining)}`)
      } else {
        await rejectClaim(claim)
        toast('Cicilan ditolak')
      }
    } catch {
      toast('Tidak ada sinyal. Coba lagi.', { tone: 'error' })
    }
    refreshClaims()
  }

  /** Mengirim tagihan lewat WhatsApp: rincian utang dan QRIS bernominal ada di tautannya. */
  const sendBill = async (group) => {
    const text = billMessage({ storeName: settings.storeName, customer: group.name, total: group.total, url: await urlFor(group), hasQris: Boolean(settings.qrisPayload) })
    const phone = contacts[group.key]?.phone
    if (phone) {
      window.open(whatsappTo(phone, text), '_blank', 'noopener')
      toast(`WhatsApp ${group.name} dibuka, tinggal tekan Kirim`)
      return
    }
    const result = await shareText(text, `Tagihan ${group.name}`)
    if (result !== 'cancelled') toast(`Tagihan untuk ${group.name} siap dikirim`)
  }

  /** Pengingat jatuh tempo sekali tap: WhatsApp terbuka ke nomor pelanggan dengan pesan terisi. */
  const remind = async (group) => {
    const phone = contacts[group.key]?.phone
    if (!phone) {
      setExpanded(group.key)
      toast(`Isi nomor WhatsApp ${group.name} dulu di bawah namanya.`, { tone: 'error' })
      return
    }
    const text = reminderMessage({
      storeName: settings.storeName,
      customer: group.name,
      total: group.total,
      url: await urlFor(group),
      hasQris: Boolean(settings.qrisPayload),
      pastDue: group.pastDue,
    })
    window.open(whatsappTo(phone, text), '_blank', 'noopener')
    await markReminded(group.key)
    toast(`WhatsApp ${group.name} dibuka, tinggal tekan Kirim`)
  }

  if (open === undefined) return null
  const groups = groupDebts(open)
  const total = groups.reduce((s, g) => s + g.total, 0)
  const due = dueDebts(groups, settings.debtContacts ?? {})

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-judul font-bold">Buku utang</h1>

      {claims.length > 0 && (
        <section className="mt-4 rounded-2xl bg-terpal-soft p-4" aria-labelledby="judul-cicilan">
          <h2 id="judul-cicilan" className="flex items-center gap-2 font-bold">
            <HandCoins size={20} aria-hidden="true" />
            Bayaran QRIS masuk
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-kecil text-abu">
            <Hourglass size={14} aria-hidden="true" />
            Cek dulu di aplikasi QRIS-mu
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {claims.map((claim) => (
              <li key={claim.id} className="flex items-center gap-3 rounded-xl bg-kertas px-3 py-2.5 ring-1 ring-garis">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{nameOf(claim.customer_key)}</span>
                  <span className="text-kecil text-abu">{formatDateTime(Date.parse(claim.created_at))}</span>
                </span>
                <span className="text-sedang font-bold">{rupiah(claim.amount)}</span>
                <button type="button" className="btn btn-ghost min-h-11 px-3" aria-label={`Tolak ${rupiah(claim.amount)} dari ${nameOf(claim.customer_key)}`} onClick={() => resolve(claim, false)}>
                  <X size={18} aria-hidden="true" />
                </button>
                <button type="button" className="btn btn-primary min-h-11 px-4" onClick={() => resolve(claim, true)}>
                  <Check size={18} aria-hidden="true" />
                  Terima
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {groups.length === 0 ? (
        <div className="panel mt-5">
          <EmptyState icon={NotebookPen} title="Tidak ada utang yang belum lunas">
            Saat pembeli mengutang, pilih metode Utang di kasir dan tulis namanya.
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="panel mt-5 flex flex-wrap items-baseline justify-between gap-2 p-5">
            <p className="text-abu">
              Total belum dibayar dari {groups.length} pelanggan
            </p>
            <p className="text-judul font-bold text-cabai">{rupiah(total)}</p>
          </div>

          {due.length > 0 && (
            <section className="mt-4 rounded-2xl bg-cabai-soft p-4" aria-labelledby="judul-jatuh-tempo">
              <h2 id="judul-jatuh-tempo" className="flex items-center gap-2 font-bold text-cabai">
                <BellRing size={18} aria-hidden="true" />
                {due.length === 1 ? '1 tagihan jatuh tempo' : `${due.length} tagihan jatuh tempo`}
              </h2>
              <ul className="mt-3 flex flex-col gap-2">
                {due.map((group) => (
                  <li key={group.key} className="flex items-center gap-3 rounded-xl bg-kertas px-3 py-2.5 ring-1 ring-garis">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{group.name}</span>
                      <span className="text-kecil text-abu">
                        {rupiah(group.total)}, {dueLabel(group.pastDue)}
                      </span>
                    </span>
                    <button type="button" className="btn btn-primary min-h-11 px-4" onClick={() => remind(group)}>
                      <Send size={16} aria-hidden="true" />
                      Ingatkan
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ul className="mt-4 flex flex-col gap-3">
            {groups.map((group) => {
              const contact = contacts[group.key] ?? {}
              const pastDue = daysPastDue(contact.due)
              const isOpen = expanded === group.key
              const age = daysSince(group.oldest)
              return (
                <li key={group.key} className="panel overflow-hidden">
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 p-4 text-left hover:bg-lantai"
                    aria-expanded={isOpen}
                    onClick={() => setExpanded(isOpen ? null : group.key)}
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-rolling-soft font-bold text-rolling" aria-hidden="true">
                      {group.name.replace(/^(pak|bu|mas|mbak|bang)\s+/i, '').charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{group.name}</span>
                      <span className={`text-kecil ${age >= 7 ? 'font-semibold text-cabai' : 'text-abu'}`}>
                        {group.transactions.length} catatan, {age === 0 ? 'sejak hari ini' : `sejak ${age} hari lalu`}
                        {contact.due && `, ${dueLabel(pastDue)}`}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-bold">{rupiah(group.total)}</span>
                      {group.paid > 0 && <span className="block text-kecil text-rolling">dicicil {rupiah(group.paid)}</span>}
                    </span>
                    <ChevronDown size={18} className={`text-abu transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>

                  {isOpen && (
                    <div className="border-t border-garis bg-lantai px-4 py-3">
                      <ul className="flex flex-col gap-2">
                        {group.transactions
                          .sort((a, b) => b.createdAt - a.createdAt)
                          .map((trx) => (
                            <li key={trx.id} className="flex items-center gap-3 rounded-xl bg-kertas px-3 py-2 ring-1 ring-garis">
                              <span className="min-w-0 flex-1 text-kecil">
                                <span className="block font-semibold">{trx.items.map((i) => `${formatNumber(i.qty)} ${i.name}`).join(', ')}</span>
                                <span className="text-abu">{formatDateTime(trx.createdAt)}</span>
                              </span>
                              <span className="text-right">
                                <span className="block font-semibold">{rupiah(remainingOf(trx))}</span>
                                {paidOf(trx) > 0 && <span className="block text-kecil text-abu line-through">{rupiah(trx.total)}</span>}
                              </span>
                              {settlingId === trx.id ? (
                                <span className="flex flex-wrap gap-1" role="group" aria-label="Dibayar dengan">
                                  {[
                                    ['tunai', 'Tunai'],
                                    ['qris', 'QRIS'],
                                  ].map(([via, label]) => (
                                    <button
                                      key={via}
                                      type="button"
                                      className="btn btn-quiet min-h-9 px-2.5 text-kecil"
                                      onClick={async () => {
                                        await settleTransaction(trx.id, via)
                                        setSettlingId(null)
                                        refreshBill(group.key)
                                        toast(`${rupiah(remainingOf(trx))} lunas lewat ${label}`)
                                      }}
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </span>
                              ) : (
                                <button type="button" className="btn btn-ghost min-h-9 px-2 text-kecil" onClick={() => setSettlingId(trx.id)}>
                                  Lunas
                                </button>
                              )}
                            </li>
                          ))}
                      </ul>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <label className="flex flex-col gap-1">
                          <span className="flex items-center gap-1.5 text-kecil font-semibold">
                            <Phone size={14} aria-hidden="true" /> Nomor WhatsApp
                          </span>
                          <input
                            key={`hp-${group.key}-${contact.phone ?? ''}`}
                            className="input"
                            type="tel"
                            inputMode="tel"
                            defaultValue={displayPhone(contact.phone)}
                            placeholder="0812 3456 7890"
                            onBlur={async (e) => {
                              const value = e.target.value
                              if (normalizePhone(value) === (contact.phone ?? '')) return
                              if (value.trim() && !normalizePhone(value)) {
                                toast('Nomor belum lengkap. Contoh: 0812 3456 7890.', { tone: 'error' })
                                return
                              }
                              await updateDebtContact(group.key, { phone: value })
                              toast(`Nomor WhatsApp ${group.name} disimpan`)
                            }}
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="flex items-center gap-1.5 text-kecil font-semibold">
                            <CalendarClock size={14} aria-hidden="true" /> Jatuh tempo
                          </span>
                          <input
                            className="input"
                            type="date"
                            min={dayKey(new Date())}
                            value={contact.due ?? ''}
                            onClick={(e) => e.currentTarget.showPicker?.()}
                            onChange={async (e) => {
                              await updateDebtContact(group.key, { due: e.target.value })
                              toast(e.target.value ? `Jatuh tempo ${group.name} diubah` : `Jatuh tempo ${group.name} dihapus`)
                            }}
                          />
                        </label>
                      </div>
                      <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => sendBill(group)}>
                        <Send size={18} aria-hidden="true" />
                        Tagih lewat WhatsApp
                      </button>
                      {!settings.qrisPayload && (
                        <p className="mt-1.5 text-center text-kecil text-abu">Pasang QRIS di Pengaturan agar bisa dibayar dari tautan</p>
                      )}
                      {payingKey === group.key ? (
                        <DebtPaymentPanel name={group.name} remaining={group.total} onPay={(amount, via) => pay(group, amount, via)} onClose={() => setPayingKey(null)} />
                      ) : (
                        <button type="button" className="btn btn-quiet mt-3 w-full" onClick={() => setPayingKey(group.key)}>
                          <HandCoins size={18} aria-hidden="true" />
                          Terima bayaran
                        </button>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
