import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { ShoppingBasket, Share2 } from 'lucide-react'
import { db } from '../db/database.js'
import { shoppingList, daysLeftLabel, HISTORY_DAYS, COVER_DAYS } from '../lib/forecast.js'
import { rupiah, formatNumber, formatDateLong } from '../lib/format.js'
import { shareText } from '../lib/share.js'
import { useSettings } from '../hooks/useSettings.jsx'

/**
 * Rencana belanja: barang yang diramal segera habis beserta jumlah yang
 * disarankan untuk dibeli dan perkiraan modalnya.
 */
export function ShoppingPlan() {
  const { settings } = useSettings()
  const since = Date.now() - HISTORY_DAYS * 86_400_000
  const data = useLiveQuery(async () => {
    const [products, transactions] = await Promise.all([
      db.products.toArray(),
      db.transactions.where('createdAt').aboveOrEqual(since).toArray(),
    ])
    return shoppingList(products, transactions)
  }, [])

  if (!data || data.length === 0) return null
  const totalCost = data.reduce((s, row) => s + (row.product.cost || 0) * row.suggestQty, 0)

  const message = [
    `Daftar belanja ${settings.storeName}`,
    formatDateLong(new Date()),
    '',
    ...data.map((row) => `- ${row.product.name}: ${formatNumber(row.suggestQty)} ${row.product.unit}`),
    '',
    totalCost ? `Perkiraan modal ${rupiah(totalCost)}` : '',
  ]
    .filter((line, i, all) => line || all[i - 1])
    .join('\n')

  return (
    <section className="panel mt-5 p-5" aria-labelledby="judul-belanja">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="judul-belanja" className="flex items-center gap-2 font-bold">
            <ShoppingBasket size={18} className="text-cabai" aria-hidden="true" />
            Rencana belanja
          </h2>
          <p className="text-kecil text-abu">
            Diramal dari penjualan {HISTORY_DAYS} hari terakhir, supaya stok cukup untuk {COVER_DAYS} hari ke depan.
          </p>
        </div>
        <button type="button" className="btn btn-quiet min-h-10" onClick={() => shareText(message, 'Daftar belanja')}>
          <Share2 size={16} aria-hidden="true" />
          Kirim daftar
        </button>
      </div>

      <ul className="mt-3 divide-y divide-garis">
        {data.map(({ product, suggestQty, daysLeft }) => (
          <li key={product.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block font-semibold">{product.name}</span>
              <span className="text-kecil text-cabai">
                sisa {formatNumber(product.stock)} {product.unit}
                {daysLeftLabel(daysLeft) && `, ${daysLeftLabel(daysLeft)}`}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-bold">
                beli {formatNumber(suggestQty)} {product.unit}
              </span>
              {product.cost > 0 && <span className="text-kecil text-abu">{rupiah(product.cost * suggestQty)}</span>}
            </span>
          </li>
        ))}
      </ul>
      {totalCost > 0 && (
        <p className="mt-2 flex justify-between border-t border-garis pt-3 font-semibold">
          <span>Perkiraan modal belanja</span>
          <span>{rupiah(totalCost)}</span>
        </p>
      )}
      <Link to="/produk" className="btn btn-ghost mt-2 -ml-3">
        Catat stok masuk
      </Link>
    </section>
  )
}
