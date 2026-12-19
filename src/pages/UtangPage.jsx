import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { NotebookPen, ChevronDown, CircleCheck, Send, BellRing, Phone, CalendarClock, Banknote, QrCode } from 'lucide-react'
import { db } from '../db/database.js'
import { groupDebts, settleCustomer, settleTransaction } from '../services/debts.js'
import { rupiah, formatNumber, formatDateTime } from '../lib/format.js'
import { useToast } from '../hooks/useToast.jsx'
import { EmptyState } from '../components/ui.jsx'
import { useSettings } from '../hooks/useSettings.jsx'
import { billMessage, billUrl } from '../lib/billing.js'
import { shareText } from '../lib/share.js'
import { daysPastDue, displayPhone, dueDebts, dueLabel, normalizePhone, reminderMessage, whatsappTo } from '../lib/debtReminder.js'
import { clearDue, markReminded, updateDebtContact } from '../services/debtContacts.js'

/** Berapa hari sejak tanggal tertentu, untuk menandai utang yang sudah lama. */
const daysSince = (time) => Math.floor((Date.now() - time) / 86_400_000)

export default function UtangPage() {
  const open = useLiveQuery(() => db.transactions.where('status').equals('utang').toArray(), [])
  const [expanded, setExpanded] = useState(null)
  const [confirmKey, setConfirmKey] = useState(null)
  const [settlingId, setSettlingId] = useState(null)
  const toast = useToast()
  const { settings } = useSettings()

  const contacts = settings.debtContacts ?? {}
  const urlFor = (group) =>
    billUrl({ storeName: settings.storeName, customer: group.name, transactions: group.transactions, qris: settings.qrisPayload || '' }, window.location.origin)

  /** Mengirim tagihan lewat WhatsApp: rincian utang dan QRIS bernominal ada di tautannya. */
  const sendBill = async (group) => {
    const text = billMessage({ storeName: settings.storeName, customer: group.name, total: group.total, url: urlFor(group), hasQris: Boolean(settings.qrisPayload) })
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
      url: urlFor(group),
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
      <p className="text-abu">Pembelian yang dicatat sebagai utang di kasir muncul di sini sampai ditandai lunas.</p>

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
              <p className="text-kecil">Tekan Ingatkan, WhatsApp pelanggan terbuka dengan pesan dan tautan bayar yang sudah terisi. Kamu tinggal menekan Kirim.</p>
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
                    <span className="font-bold">{rupiah(group.total)}</span>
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
                              <span className="font-semibold">{rupiah(trx.total)}</span>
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
                                        toast(`Utang ${rupiah(trx.total)} dari ${group.name} lunas lewat ${label}`)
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
                            value={contact.due ?? ''}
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
                        <p className="mt-1.5 text-center text-kecil text-abu">Pasang QRIS toko di Pengaturan supaya pelanggan bisa langsung bayar dari tautan tagihan.</p>
                      )}
                      {confirmKey === group.key ? (
                        <div className="mt-3 rounded-xl bg-lantai p-3">
                          <p className="mb-2 text-kecil font-semibold">Utang {group.name} senilai {rupiah(group.total)} dibayar dengan apa?</p>
                          <div className="grid grid-cols-2 gap-2">
                          {[
                            ['tunai', 'Tunai'],
                            ['qris', 'QRIS'],
                          ].map(([via, label], i) => (
                            <button
                              key={via}
                              type="button"
                              className={`btn min-h-10 ${i === 0 ? 'btn-primary' : 'btn-quiet'}`}
                              onClick={async () => {
                                await settleCustomer(group.key, via)
                                await clearDue(group.key)
                                setConfirmKey(null)
                                toast(`Semua utang ${group.name} lunas, dibayar ${label}`)
                              }}
                            >
                              {via === 'tunai' ? <Banknote size={18} aria-hidden="true" /> : <QrCode size={18} aria-hidden="true" />}
                              {label}
                            </button>
                          ))}
                          </div>
                          <button type="button" className="btn btn-ghost mt-1 min-h-10 w-full" onClick={() => setConfirmKey(null)}>
                            Tidak jadi
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn btn-quiet mt-3 w-full" onClick={() => setConfirmKey(group.key)}>
                          <CircleCheck size={18} aria-hidden="true" />
                          Lunasi semua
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
