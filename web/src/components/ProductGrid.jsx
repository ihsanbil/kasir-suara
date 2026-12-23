import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { rupiah, formatNumber } from '../lib/format.js'
import { isLowStock } from '../services/products.js'
import { normalizeName } from '../lib/parser/normalize.js'

/**
 * Daftar tombol produk untuk kasir manual.
 * Satu ketukan menambah satu barang ke struk. Enter di kolom cari langsung
 * menambahkan produk bila hasil pencariannya tinggal satu.
 */
export function ProductGrid({ products, cartLines, onAdd }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Semua')

  const categories = useMemo(() => ['Semua', ...new Set(products.map((p) => p.category))], [products])
  const inCart = useMemo(() => new Map(cartLines.map((l) => [l.productId, l.qty])), [cartLines])

  const visible = useMemo(() => {
    const q = normalizeName(query)
    return products.filter((p) => {
      if (category !== 'Semua' && p.category !== category) return false
      if (!q) return true
      return [p.name, ...(p.aliases ?? [])].some((name) => normalizeName(name).includes(q))
    })
  }, [products, query, category])

  return (
    <section aria-labelledby="judul-produk">
      <h2 id="judul-produk" className="sr-only">
        Pilih produk
      </h2>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-abu" aria-hidden="true" />
          <input
            type="search"
            className="input pl-10"
            placeholder="Cari produk"
            aria-label="Cari produk"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && visible.length === 1) {
                onAdd(visible[0])
                setQuery('')
              }
            }}
          />
          {query && (
            <button
              type="button"
              className="icon-btn absolute top-0 right-0"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {categories.length > 2 && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0" role="group" aria-label="Kategori">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-kecil font-semibold ring-1 transition-colors ${
                category === c ? 'bg-tinta text-white ring-tinta' : 'bg-kertas text-tinta ring-garis hover:bg-rolling-soft'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="mt-6 text-center text-abu">Tidak ada produk yang cocok dengan "{query}".</p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {visible.map((product) => {
            const qty = inCart.get(product.id)
            const low = isLowStock(product)
            const empty = product.stock <= 0
            return (
              <li key={product.id}>
                <button
                  type="button"
                  onClick={() => onAdd(product)}
                  className="group relative flex h-full min-h-24 w-full flex-col items-start rounded-[10px] bg-kertas p-3 text-left ring-1 ring-garis transition-colors hover:ring-rolling active:bg-rolling-soft"
                  aria-label={`Tambah ${product.name}, ${rupiah(product.price)}${qty ? `, sudah ${qty} di struk` : ''}`}
                >
                  <span className="line-clamp-2 pr-6 font-semibold leading-snug">{product.name}</span>
                  <span className="mt-auto pt-2 font-bold text-rolling">{rupiah(product.price)}</span>
                  <span className={`text-kecil ${empty || low ? 'font-semibold text-cabai' : 'text-abu'}`}>
                    {empty ? 'Stok habis' : `Stok ${formatNumber(product.stock)} ${product.unit}`}
                  </span>
                  {qty > 0 && (
                    <span className="absolute top-2 right-2 inline-flex min-w-7 items-center justify-center rounded-full bg-terpal px-1.5 text-kecil leading-7 font-bold text-tinta" aria-hidden="true">
                      {formatNumber(qty)}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
