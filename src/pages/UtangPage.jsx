import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { NotebookPen, ChevronDown, CircleCheck, Send } from 'lucide-react'
import { db } from '../db/database.js'
import { groupDebts, settleCustomer, settleTransaction } from '../services/debts.js'
import { rupiah, formatNumber, formatDateTime } from '../lib/format.js'
import { useToast } from '../hooks/useToast.jsx'
import { EmptyState } from '../components/ui.jsx'
import { useSettings } from '../hooks/useSettings.jsx'
import { billMessage, billUrl } from '../lib/billing.js'
import { shareText } from '../lib/share.js'

/** Berapa hari sejak tanggal tertentu, untuk menandai utang yang sudah lama. */
const daysSince = (time) => Math.floor((Date.now() - time) / 86_400_000)

export default function UtangPage() {
  const open = useLiveQuery(() => db.transactions.where('status').equals('utang').toArray(), [])
  const [expanded, setExpanded] = useState(null)
  const [confirmKey, setConfirmKey] = useState(null)
  const toast = useToast()
  const { settings } = useSettings()

  /** Mengirim tagihan lewat WhatsApp: rincian utang dan QRIS bernominal ada di tautannya. */
  const sendBill = async (group) => {
    const url = billUrl(
      { storeName: settings.storeName, customer: group.name, transactions: group.transactions, qris: settings.qrisPayload || '' },
      window.location.origin,
    )
    const text = billMessage({ storeName: settings.storeName, customer: group.name, total: group.total, url, hasQris: Boolean(settings.qrisPayload) })
    const result = await shareText(text, `Tagihan ${group.name}`)
    if (result !== 'cancelled') toast(`Tagihan untuk ${group.name} siap dikirim`)
  }

  if (open === undefined) return null
  const groups = groupDebts(open)
  const total = groups.reduce((s, g) => s + g.total, 0)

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

          <ul className="mt-4 flex flex-col gap-3">
            {groups.map((group) => {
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
                              <button
                                type="button"
                                className="btn btn-ghost min-h-9 px-2 text-kecil"
                                onClick={async () => {
                                  await settleTransaction(trx.id)
                                  toast(`Utang ${rupiah(trx.total)} dari ${group.name} ditandai lunas`)
                                }}
                              >
                                Lunas
                              </button>
                            </li>
                          ))}
                      </ul>
                      <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => sendBill(group)}>
                        <Send size={18} aria-hidden="true" />
                        Tagih lewat WhatsApp
                      </button>
                      {!settings.qrisPayload && (
                        <p className="mt-1.5 text-center text-kecil text-abu">Pasang QRIS toko di Pengaturan supaya pelanggan bisa langsung bayar dari tautan tagihan.</p>
                      )}
                      {confirmKey === group.key ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span className="text-kecil">Tandai semua utang {group.name} senilai {rupiah(group.total)} lunas?</span>
                          <button
                            type="button"
                            className="btn btn-primary min-h-10"
                            onClick={async () => {
                              await settleCustomer(group.key)
                              setConfirmKey(null)
                              toast(`Semua utang ${group.name} sudah lunas`)
                            }}
                          >
                            Tandai semua lunas
                          </button>
                          <button type="button" className="btn btn-ghost min-h-10" onClick={() => setConfirmKey(null)}>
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
