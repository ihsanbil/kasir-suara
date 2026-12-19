import { useState } from 'react'
import { Download, ChevronDown, Ban } from 'lucide-react'
import { PAYMENT_METHODS } from '../db/database.js'
import { rupiah, formatNumber, formatDateTime, dayKey, receiptNumber } from '../lib/format.js'
import { transactionsToCsv, downloadFile } from '../services/backup.js'
import { PrintReceipt } from './PrintReceipt.jsx'

/** Riwayat transaksi: buka untuk melihat isi struk, cetak ulang, atau batalkan. */
export function TransactionHistory({ transactions, days, onVoid }) {
  const [openId, setOpenId] = useState(null)
  const [confirmId, setConfirmId] = useState(null)
  const sorted = [...transactions].sort((a, b) => b.createdAt - a.createdAt)

  return (
    <section className="panel mt-5 overflow-hidden" aria-labelledby="judul-riwayat-trx">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
        <h2 id="judul-riwayat-trx" className="font-bold">
          Riwayat transaksi
        </h2>
        <button
          type="button"
          className="btn btn-quiet min-h-10"
          disabled={!sorted.length}
          onClick={() => downloadFile(`transaksi-${dayKey(new Date())}-${days}hari.csv`, transactionsToCsv(sorted), 'text/csv;charset=utf-8')}
        >
          <Download size={16} aria-hidden="true" />
          Unduh CSV
        </button>
      </div>
      {sorted.length === 0 ? (
        <p className="px-5 pb-5 text-abu">Belum ada transaksi di rentang ini.</p>
      ) : (
        <ul className="divide-y divide-garis border-t border-garis">
          {sorted.slice(0, 50).map((trx) => {
            const open = openId === trx.id
            const voided = trx.status === 'batal'
            return (
              <li key={trx.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-lantai"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : trx.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block font-semibold ${voided ? 'text-abu line-through' : ''}`}>
                      {trx.items.map((i) => `${formatNumber(i.qty)} ${i.name}`).join(', ')}
                    </span>
                    <span className="text-kecil text-abu">
                      {formatDateTime(trx.createdAt)}, {PAYMENT_METHODS[trx.method]}
                      {trx.customer && ` atas nama ${trx.customer}`}
                      {trx.source === 'suara' && ', lewat suara'}
                      {voided && ', dibatalkan'}
                      {trx.status === 'utang' && ', belum lunas'}
                    </span>
                  </span>
                  <span className={`font-bold ${voided ? 'text-abu line-through' : ''}`}>{rupiah(trx.total)}</span>
                  <ChevronDown size={18} className={`shrink-0 text-abu transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {open && (
                  <div className="bg-lantai px-5 py-3 text-kecil">
                    <p className="mb-2 text-abu">Struk {receiptNumber(trx)}</p>
                    <ul className="flex flex-col gap-1 font-struk">
                      {trx.items.map((item) => (
                        <li key={item.productId ?? item.name} className="flex justify-between gap-3">
                          <span>
                            {formatNumber(item.qty)} x {item.name}
                          </span>
                          <span>{rupiah(item.qty * item.price)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3">
                      <PrintReceipt transaction={trx} compact />
                    </div>
                    {!voided &&
                      (confirmId === trx.id ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span>Batalkan struk ini dan kembalikan stoknya?</span>
                          <button type="button" className="btn btn-danger min-h-9" onClick={() => onVoid(trx)}>
                            Batalkan struk ini
                          </button>
                          <button type="button" className="btn btn-ghost min-h-9" onClick={() => setConfirmId(null)}>
                            Tidak jadi
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn btn-ghost mt-2 -ml-3 min-h-9 text-cabai" onClick={() => setConfirmId(trx.id)}>
                          <Ban size={16} aria-hidden="true" />
                          Batalkan struk
                        </button>
                      ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {sorted.length > 50 && <p className="border-t border-garis px-5 py-3 text-kecil text-abu">Menampilkan 50 transaksi terbaru. Unduh CSV untuk semuanya.</p>}
    </section>
  )
}
