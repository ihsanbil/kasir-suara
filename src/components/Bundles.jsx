import { useLiveQuery } from 'dexie-react-hooks'
import { Link2, Plus } from 'lucide-react'
import { db } from '../db/database.js'
import { bundleSuggestions, crossSellSuggestions } from '../lib/basket.js'
import { useBasketAnalysis } from '../hooks/useBasket.js'
import { rupiah, formatNumber } from '../lib/format.js'

/** Bagian laporan: pasangan barang yang sering dibeli bersama dan saran harga paketnya. */
export function BundleIdeas() {
  const analysis = useBasketAnalysis()
  const products = useLiveQuery(() => db.products.toArray(), [], [])
  const bundles = bundleSuggestions(analysis, products)
  if (!bundles.length) return null

  return (
    <section className="panel mt-5 p-5" aria-labelledby="judul-paket">
      <h2 id="judul-paket" className="flex items-center gap-2 font-bold">
        <Link2 size={18} aria-hidden="true" />
        Sering dibeli bersama
      </h2>
      <p className="text-kecil text-abu">Dari {formatNumber(analysis.total)} struk 30 hari terakhir. Pasangan ini cocok dijadikan paket atau ditawarkan bersama.</p>
      <ul className="mt-3 grid gap-3 md:grid-cols-3">
        {bundles.map((bundle) => (
          <li key={`${bundle.a}-${bundle.b}`} className="rounded-xl bg-lantai p-4 ring-1 ring-garis">
            <p className="font-semibold">{bundle.products.map((p) => p.name).join(' + ')}</p>
            <p className="mt-1 text-kecil text-abu">
              Dibeli bersama {formatNumber(bundle.count)} kali, {formatNumber(Math.round(bundle.lift * 10) / 10)} kali lebih sering dari kebetulan.
            </p>
            <p className="mt-3 flex items-baseline justify-between gap-2">
              <span className="text-kecil text-abu line-through">{rupiah(bundle.normalPrice)}</span>
              <span className="font-bold text-rolling">Paket {rupiah(bundle.bundlePrice)}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Petunjuk di bawah struk: barang yang biasanya ikut dibeli, satu ketukan untuk menambah. */
export function CrossSellHint({ lines, products, onAdd }) {
  const analysis = useBasketAnalysis()
  if (!lines.length) return null
  const offers = crossSellSuggestions(analysis, lines.map((l) => l.productId), products)
  if (!offers.length) return null

  return (
    <div className="rounded-xl bg-terpal-soft p-3" aria-label="Tawarkan juga">
      <p className="text-kecil font-semibold">Tawarkan juga</p>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {offers.map((offer) => (
          <li key={offer.product.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-kecil">
              <span className="font-semibold">{offer.product.name}</span>
              <span className="text-abu">
                , {Math.round(offer.confidence * 100)}% pembeli {offer.because.name} juga membelinya
              </span>
            </span>
            <button type="button" className="btn btn-quiet min-h-9 px-2.5 text-kecil" onClick={() => onAdd(offer.product)}>
              <Plus size={14} aria-hidden="true" />
              Tambah
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
