import { Minus, Plus, Trash2, ReceiptText } from 'lucide-react'
import { rupiah, formatNumber, formatDateTime, receiptNumber } from '../lib/format.js'

/**
 * Tampilan struk kertas termal. Dipakai dua kali:
 * - mode "draft": struk yang sedang dibuat, setiap baris bisa diubah
 * - mode "final": struk transaksi yang sudah tersimpan
 */
export function Struk({ storeName, lines, total, transaction, stockById, onQty, onRemove, newestId, mode = 'draft' }) {
  const editable = mode === 'draft'
  const date = transaction ? transaction.createdAt : Date.now()

  return (
    <div className="struk-wrap">
      <div className="struk px-5">
        <div className="text-center">
          <p className="font-semibold">{storeName}</p>
          <p className="text-kecil text-abu">
            {transaction ? `No. ${receiptNumber(transaction)}, ` : ''}
            {formatDateTime(date)}
          </p>
        </div>
        <hr className="struk-rule" />

        {lines.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center text-abu">
            <ReceiptText size={28} aria-hidden="true" />
            <p className="mt-2 font-sans">Struk masih kosong.</p>
            <p className="font-sans text-kecil">Sebut pesanan atau ketuk produk.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5" aria-label="Isi struk">
            {lines.map((line) => {
              const stock = stockById?.get(line.productId)
              const short = editable && stock !== undefined && line.qty > stock
              return (
                <li key={line.productId} className={`rounded-md ${line.productId === newestId ? 'struk-line-enter' : ''}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold">{line.name}</span>
                    <span className="shrink-0 font-semibold">{rupiah(line.price * line.qty)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-kecil text-abu">
                    <span>
                      {formatNumber(line.qty)} x {rupiah(line.price)}
                      {short && <span className="ml-2 font-semibold text-cabai">stok tinggal {formatNumber(stock)}</span>}
                    </span>
                    {editable && (
                      <span className="flex items-center font-sans">
                        <button
                          type="button"
                          className="icon-btn size-9"
                          onClick={() => onQty(line.productId, line.qty - 1)}
                          aria-label={`Kurangi ${line.name}`}
                        >
                          {line.qty <= 1 ? <Trash2 size={15} aria-hidden="true" /> : <Minus size={15} aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          className="icon-btn size-9"
                          onClick={() => onQty(line.productId, line.qty + 1)}
                          aria-label={`Tambah ${line.name}`}
                        >
                          <Plus size={15} aria-hidden="true" />
                        </button>
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <hr className="struk-rule" />
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">Total</span>
          <span className="text-judul font-semibold" aria-live="polite">
            {rupiah(total)}
          </span>
        </div>

        {transaction && (
          <div className="mt-2 flex flex-col gap-0.5 text-kecil">
            {transaction.method === 'tunai' && (
              <>
                <Row label="Tunai" value={rupiah(transaction.paid)} />
                <Row label="Kembali" value={rupiah(transaction.change)} strong />
              </>
            )}
            {transaction.method === 'qris' && <Row label="Dibayar" value="QRIS" />}
            {transaction.method === 'utang' && <Row label="Utang atas nama" value={transaction.customer} strong />}
            <p className="mt-3 text-center text-abu">Terima kasih, semoga berkah.</p>
          </div>
        )}

        {editable && lines.length > 0 && onRemove && (
          <button type="button" className="mt-3 font-sans text-kecil font-semibold text-cabai hover:underline" onClick={onRemove}>
            Kosongkan struk
          </button>
        )}
      </div>
    </div>
  )
}

function Row({ label, value, strong }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span className={strong ? 'font-semibold' : ''}>{value}</span>
    </div>
  )
}
