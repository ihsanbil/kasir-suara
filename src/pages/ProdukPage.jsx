import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Search, PackagePlus, Pencil, TriangleAlert, Package, History, CookingPot, Trash2, Wheat, ScanText } from 'lucide-react'
import { db, UNITS } from '../db/database.js'
import { createProduct, updateProduct, deleteProduct, adjustStock, restockMany, isLowStock, stockHistory } from '../services/products.js'
import { rupiah, formatNumber, formatDateTime } from '../lib/format.js'
import { normalizeName } from '../lib/parser/normalize.js'
import { pickBestTranscript } from '../lib/parser/index.js'
import { forecastProduct, daysLeftLabel, HISTORY_DAYS, SOON_DAYS } from '../lib/forecast.js'
import { withComputedStock, expandToStock, recipeCost, hasRecipe } from '../lib/recipe.js'
import { useToast } from '../hooks/useToast.jsx'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js'
import { useOnline } from '../hooks/useOnline.js'
import { Sheet } from '../components/Sheet.jsx'
import { NotaImport } from '../components/NotaImport.jsx'
import { Field, MoneyInput, Segmented, EmptyState } from '../components/ui.jsx'
import { MicButton, CommandInput, Transcript } from '../components/Voice.jsx'
import { VoiceConfirm } from '../components/VoiceConfirm.jsx'

const EMPTY_FORM = { name: '', price: 0, cost: 0, stock: 0, minStock: 5, unit: 'pcs', category: '', aliases: '', isIngredient: false, recipe: [] }

export default function ProdukPage() {
  const rawProducts = useLiveQuery(() => db.products.orderBy('name').toArray(), [])
  // Stok produk beresep dihitung dari bahannya (berapa porsi yang bisa dibuat).
  const products = useMemo(() => (rawProducts ? withComputedStock(rawProducts) : undefined), [rawProducts])
  const byId = useMemo(() => new Map((rawProducts ?? []).map((p) => [p.id, p])), [rawProducts])
  const recentSales = useLiveQuery(
    () => db.transactions.where('createdAt').aboveOrEqual(Date.now() - HISTORY_DAYS * 86_400_000).toArray(),
    [],
    [],
  )
  const usage = useMemo(() => expandToStock(recentSales, byId), [recentSales, byId])
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('semua')
  const [editing, setEditing] = useState(params.get('tambah') ? 'new' : null)
  const [restocking, setRestocking] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [nota, setNota] = useState(false)
  const counter = useRef(0)
  const toast = useToast()
  const online = useOnline()

  const handleStockCommand = (transcripts) => {
    // Kata "stok masuk" ditambahkan di depan, jadi cukup sebut "indomie goreng dua puluh".
    const best = pickBestTranscript(
      transcripts.map((t) => (/^(stok masuk|tambah stok|restok)/i.test(t) ? t : `stok masuk ${t}`)),
      (products ?? []).filter((p) => !hasRecipe(p)),
    )
    if (!best?.parsed.restocks.length) {
      toast(`Tidak ada produk yang dikenali dari "${transcripts[0]}".`, { tone: 'error' })
      return
    }
    counter.current += 1
    const parsed = { ...best.parsed, items: [], removals: [], payment: null, clear: false }
    setConfirm({ id: counter.current, transcript: transcripts[0], parsed })
  }
  const speech = useSpeechRecognition({ onResult: handleStockCommand })

  const visible = useMemo(() => {
    const q = normalizeName(query)
    return (products ?? []).filter((p) => {
      if (filter === 'menipis' && !isLowStock(p)) return false
      if (filter === 'semua' && p.isIngredient) return false
      if (filter === 'bahan' && !p.isIngredient) return false
      if (!q) return true
      return [p.name, p.category, ...(p.aliases ?? [])].some((s) => normalizeName(s).includes(q))
    })
  }, [products, query, filter])

  if (products === undefined) return null
  const lowCount = products.filter(isLowStock).length

  const closeEditor = () => {
    setEditing(null)
    if (params.get('tambah')) setParams({}, { replace: true })
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Produk dan stok</h1>
          <p className="text-abu">
            {products.length} produk
            {lowCount > 0 && <span className="font-semibold text-cabai">, {lowCount} stoknya menipis</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-quiet" onClick={() => setNota(true)}>
            <ScanText size={18} aria-hidden="true" />
            Foto nota belanja
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus size={18} aria-hidden="true" />
            Tambah produk
          </button>
        </div>
      </div>
      <Sheet open={nota} onClose={() => setNota(false)} title="Foto nota belanja" description="Stok, harga modal, dan produk baru terisi dari nota grosir.">
        {nota && (
          <NotaImport
            products={rawProducts ?? []}
            onDone={(message) => {
              setNota(false)
              toast(message)
            }}
          />
        )}
      </Sheet>

      <section className="panel mt-5 p-4" aria-labelledby="judul-stok-cepat">
        <h2 id="judul-stok-cepat" className="font-bold">
          Catat stok masuk
        </h2>
        <p className="text-kecil text-abu">Sebut atau ketik nama barang dan jumlahnya, misalnya "indomie goreng dua puluh dan aqua satu dus".</p>
        <div className="mt-3 flex items-center gap-3">
          <MicButton speech={speech} disabled={!online} disabledReason="Input suara butuh internet." />
          <CommandInput onSubmit={(text) => handleStockCommand([text])} label="Ketik stok masuk" placeholder="indomie goreng 20, telur 30" />
        </div>
        {(speech.listening || speech.error) && (
          <div className="mt-2">
            <Transcript speech={speech} idleText="" />
          </div>
        )}
      </section>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-abu" aria-hidden="true" />
          <input
            type="search"
            className="input pl-10"
            placeholder="Cari nama, kategori, atau nama lain"
            aria-label="Cari produk"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Segmented
          label="Saring produk"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'semua', label: 'Semua' },
            { value: 'menipis', label: `Stok menipis (${lowCount})` },
            { value: 'bahan', label: `Bahan baku (${products.filter((p) => p.isIngredient).length})` },
          ]}
        />
      </div>

      {products.length === 0 ? (
        <div className="panel mt-4">
          <EmptyState icon={Package} title="Belum ada produk" actions={
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <Plus size={18} aria-hidden="true" /> Tambah produk
            </button>
          }>
            Masukkan barang dagangan beserta harga dan stoknya. Kasir suara akan mengenali nama-nama ini.
          </EmptyState>
        </div>
      ) : visible.length === 0 ? (
        <p className="mt-8 text-center text-abu">
          {filter === 'menipis'
            ? 'Semua stok masih aman.'
            : filter === 'bahan' && !query
              ? 'Belum ada bahan baku. Tambahkan bahan seperti telur atau mi instan, lalu pakai di resep produk.'
              : `Tidak ada produk yang cocok dengan "${query}".`}
        </p>
      ) : (
        <ul className="panel mt-4 divide-y divide-garis overflow-hidden">
          {visible.map((product) => (
            <ProductRow
              key={product.id}
              product={product}
              forecast={forecastProduct(product, product.isIngredient ? usage : recentSales)}
              onEdit={() => setEditing(product)}
              onRestock={() => setRestocking(product)}
            />
          ))}
        </ul>
      )}

      {editing && (
        <ProductForm
          product={editing === 'new' ? null : byId.get(editing.id) ?? editing}
          allProducts={rawProducts}
          defaultIngredient={filter === 'bahan'}
          categories={[...new Set(products.map((p) => p.category))]}
          onClose={closeEditor}
          onSaved={(message) => {
            toast(message)
            closeEditor()
          }}
        />
      )}

      {restocking && (
        <RestockSheet
          product={restocking}
          onClose={() => setRestocking(null)}
          onSaved={(qty) => {
            toast(`Stok ${restocking.name} ditambah ${formatNumber(qty)} ${restocking.unit}`)
            setRestocking(null)
          }}
        />
      )}

      <VoiceConfirm
        result={confirm}
        onClose={() => setConfirm(null)}
        onRetry={() => {
          setConfirm(null)
          if (online) speech.start()
        }}
        onApply={async (parsed) => {
          await restockMany(parsed.restocks.map((r) => ({ productId: r.product.id, qty: r.qty ?? 1 })))
          toast(`Stok masuk dicatat untuk ${parsed.restocks.length} produk`)
          setConfirm(null)
        }}
      />
    </div>
  )
}

function ProductRow({ product, forecast, onEdit, onRestock }) {
  const low = isLowStock(product)
  const margin = product.cost ? product.price - product.cost : null
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-semibold">
          <span className="truncate">{product.name}</span>
          {low && <TriangleAlert size={16} className="shrink-0 text-cabai" aria-label="Stok menipis" />}
          {hasRecipe(product) && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-terpal-soft px-2 py-0.5 text-[0.72rem] font-semibold">
              <CookingPot size={12} aria-hidden="true" /> Resep
            </span>
          )}
          {product.isIngredient && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rolling-soft px-2 py-0.5 text-[0.72rem] font-semibold text-rolling">
              <Wheat size={12} aria-hidden="true" /> Bahan
            </span>
          )}
        </p>
        {!product.isIngredient && <p className="text-kecil font-semibold text-rolling sm:hidden">{rupiah(product.price)}</p>}
        <p className="text-kecil text-abu">
          {product.category}
          {product.aliases?.length > 0 && <span>, dikenali juga sebagai {product.aliases.slice(0, 3).join(', ')}</span>}
        </p>
        {forecast.daysLeft !== null && (
          <p className={`text-kecil ${forecast.daysLeft <= SOON_DAYS ? 'font-semibold text-cabai' : 'text-abu'}`}>
            Laku sekitar {formatNumber(Math.round(forecast.perDay * 10) / 10)} {product.unit} per hari, {daysLeftLabel(forecast.daysLeft)}
          </p>
        )}
      </div>
      <div className="hidden text-right sm:block">
        {product.isIngredient ? (
          <p className="text-kecil text-abu">modal {rupiah(product.cost)} per {product.unit}</p>
        ) : (
          <>
            <p className="font-semibold">{rupiah(product.price)}</p>
            {margin !== null && <p className="text-kecil text-abu">untung {rupiah(margin)}</p>}
          </>
        )}
      </div>
      <div className="w-24 text-right">
        <p className={`font-bold ${low || product.stock <= 0 ? 'text-cabai' : ''}`}>{formatNumber(product.stock)}</p>
        <p className="text-kecil text-abu">{hasRecipe(product) ? `${product.unit} bisa dibuat` : product.unit}</p>
      </div>
      <div className="flex">
        {!hasRecipe(product) && (
          <button type="button" className="icon-btn text-rolling" onClick={onRestock} aria-label={`Tambah stok ${product.name}`} title="Tambah stok">
            <PackagePlus size={20} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="icon-btn" onClick={onEdit} aria-label={`Ubah ${product.name}`} title="Ubah">
          <Pencil size={18} aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}

function ProductForm({ product, categories, allProducts, defaultIngredient, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    product
      ? { ...product, aliases: (product.aliases ?? []).join(', '), recipe: product.recipe ?? [], isIngredient: Boolean(product.isIngredient) }
      : { ...EMPTY_FORM, isIngredient: defaultIngredient, unit: defaultIngredient ? 'butir' : 'pcs' },
  )
  const ingredients = allProducts.filter((p) => p.isIngredient && p.id !== product?.id)
  const byId = new Map(allProducts.map((p) => [p.id, p]))
  const usesRecipe = !form.isIngredient && form.recipe.length > 0
  const costFromRecipe = recipeCost(form.recipe.filter((r) => r.productId && r.qty > 0), byId)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const history = useLiveQuery(() => (product ? stockHistory(product.id) : []), [product?.id], [])
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  const submit = async (e) => {
    e.preventDefault()
    try {
      // Modal produk beresep dihitung dari harga bahan.
      const data = usesRecipe ? { ...form, cost: costFromRecipe } : form
      if (product) {
        await updateProduct(product.id, data)
        onSaved(`${form.name} disimpan`)
      } else {
        await createProduct(data)
        onSaved(`${form.name} ditambahkan`)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={product ? `Ubah ${product.name}` : 'Tambah produk'}
      footer={
        <div className="flex gap-2">
          {product &&
            (confirmDelete ? (
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  await deleteProduct(product.id)
                  onSaved(`${product.name} dihapus`)
                }}
              >
                Hapus produk ini
              </button>
            ) : (
              <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
                Hapus
              </button>
            ))}
          <button type="submit" form="form-produk" className="btn btn-primary flex-1">
            {product ? 'Simpan perubahan' : 'Tambah produk'}
          </button>
        </div>
      }
    >
      <form id="form-produk" onSubmit={submit} className="grid grid-cols-2 gap-4" noValidate>
        {error && (
          <p role="alert" className="col-span-2 rounded-xl bg-cabai-soft px-4 py-3 text-kecil font-semibold text-cabai">
            {error}
          </p>
        )}
        {confirmDelete && (
          <p role="alert" className="col-span-2 rounded-xl bg-cabai-soft px-4 py-3 text-kecil text-cabai">
            Produk dan riwayat stoknya akan dihapus. Transaksi lama tetap tersimpan.
          </p>
        )}
        <Field label="Nama produk" className="col-span-2">
          {(props) => (
            <input {...props} className="input" value={form.name} onChange={(e) => set('name')(e.target.value)} placeholder="Misalnya Es Teh" autoFocus={!product} required />
          )}
        </Field>
        <div className="col-span-2">
          <Segmented
            label="Jenis barang"
            value={form.isIngredient ? 'bahan' : 'jual'}
            onChange={(v) => set('isIngredient')(v === 'bahan')}
            options={[
              { value: 'jual', label: 'Dijual ke pembeli' },
              { value: 'bahan', label: 'Bahan baku' },
            ]}
            className="w-full"
          />
          <p className="field-hint">{form.isIngredient ? 'Bahan baku tidak muncul di kasir. Stoknya berkurang saat produk yang memakainya terjual.' : 'Muncul di kasir dan dikenali saat disebut.'}</p>
        </div>
        {!form.isIngredient && (
          <Field label="Harga jual">
            {(props) => <MoneyInput {...props} value={form.price} onChange={set('price')} placeholder="0" />}
          </Field>
        )}
        {usesRecipe ? (
          <div>
            <p className="field-label">Harga modal</p>
            <p className="flex min-h-12 items-center rounded-xl bg-lantai px-3.5 font-semibold ring-1 ring-garis">{rupiah(costFromRecipe)}</p>
            <p className="field-hint">Dihitung dari harga bahan di resep.</p>
          </div>
        ) : (
          <Field label={form.isIngredient ? `Harga modal per ${form.unit}` : 'Harga modal'} hint="Untuk menghitung laba. Boleh dikosongkan.">
            {(props) => <MoneyInput {...props} value={form.cost} onChange={set('cost')} placeholder="0" />}
          </Field>
        )}

        {!form.isIngredient && (
          <div className="col-span-2 rounded-2xl bg-lantai p-3 ring-1 ring-garis">
            <p className="flex items-center gap-2 font-semibold">
              <CookingPot size={18} className="text-rolling" aria-hidden="true" /> Resep
              <span className="font-normal text-abu">(boleh dilewati)</span>
            </p>
            <p className="text-kecil text-abu">Untuk makanan atau minuman racikan. Saat terjual, stok bahannya yang berkurang.</p>
            {ingredients.length === 0 ? (
              <p className="mt-2 text-kecil">Belum ada bahan baku. Tambahkan dulu lewat tombol Tambah produk dengan jenis Bahan baku.</p>
            ) : (
              <>
                <ul className="mt-3 flex flex-col gap-2">
                  {form.recipe.map((part, index) => (
                    <li key={index} className="flex items-center gap-2">
                      <select
                        className="input min-w-0 flex-1"
                        aria-label={`Bahan ke-${index + 1}`}
                        value={part.productId || ''}
                        onChange={(e) => set('recipe')(form.recipe.map((r, i) => (i === index ? { ...r, productId: Number(e.target.value) } : r)))}
                      >
                        <option value="">Pilih bahan</option>
                        {ingredients.map((ing) => (
                          <option key={ing.id} value={ing.id}>
                            {ing.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        className="input w-20"
                        aria-label={`Takaran bahan ke-${index + 1}`}
                        value={part.qty}
                        onChange={(e) => set('recipe')(form.recipe.map((r, i) => (i === index ? { ...r, qty: Number(e.target.value) } : r)))}
                      />
                      <span className="w-14 truncate text-kecil text-abu">{byId.get(part.productId)?.unit ?? ''}</span>
                      <button type="button" className="icon-btn text-abu" onClick={() => set('recipe')(form.recipe.filter((_, i) => i !== index))} aria-label={`Hapus bahan ke-${index + 1}`}>
                        <Trash2 size={17} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-kecil font-semibold text-rolling" onClick={() => set('recipe')([...form.recipe, { productId: 0, qty: 1 }])}>
                  <Plus size={16} aria-hidden="true" /> Tambah bahan
                </button>
              </>
            )}
          </div>
        )}

        {!usesRecipe && (
          <>
            <Field label="Stok sekarang">
              {(props) => (
                <input {...props} type="number" inputMode="decimal" className="input" value={form.stock} onChange={(e) => set('stock')(e.target.value)} />
              )}
            </Field>
            <Field label="Ingatkan bila stok di bawah">
              {(props) => (
                <input {...props} type="number" inputMode="numeric" min="0" className="input" value={form.minStock} onChange={(e) => set('minStock')(e.target.value)} />
              )}
            </Field>
          </>
        )}
        <Field label="Satuan">
          {(props) => (
            <select {...props} className="input" value={form.unit} onChange={(e) => set('unit')(e.target.value)}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Kategori">
          {(props) => (
            <>
              <input {...props} className="input" list="daftar-kategori" value={form.category} onChange={(e) => set('category')(e.target.value)} placeholder="Minuman" />
              <datalist id="daftar-kategori">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field
          label="Nama lain yang sering diucapkan"
          hint="Pisahkan dengan koma. Contoh untuk Es Teh: teh es, es teh manis."
          className="col-span-2"
        >
          {(props) => (
            <input {...props} className="input" value={form.aliases} onChange={(e) => set('aliases')(e.target.value)} placeholder="teh es, es teh manis" />
          )}
        </Field>
      </form>

      {product && history.length > 0 && (
        <section className="mt-6" aria-labelledby="judul-riwayat">
          <h3 id="judul-riwayat" className="mb-2 flex items-center gap-2 font-bold">
            <History size={18} aria-hidden="true" /> Riwayat stok
          </h3>
          <ul className="divide-y divide-garis rounded-xl bg-kertas ring-1 ring-garis">
            {history.map((move) => (
              <li key={move.id} className="flex items-center justify-between gap-3 px-3 py-2 text-kecil">
                <span>
                  <span className="block font-semibold">{move.reason}</span>
                  <span className="text-abu">{formatDateTime(move.createdAt)}</span>
                </span>
                <span className={`font-bold ${move.delta < 0 ? 'text-cabai' : 'text-rolling'}`}>
                  {move.delta > 0 ? '+' : ''}
                  {formatNumber(move.delta)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  )
}

function RestockSheet({ product, onClose, onSaved }) {
  const [qty, setQty] = useState('')
  const amount = Number(qty)
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Stok masuk ${product.name}`}
      description={`Stok sekarang ${formatNumber(product.stock)} ${product.unit}`}
      footer={
        <button
          type="submit"
          form="form-restok"
          className="btn btn-primary w-full"
          disabled={!amount}
        >
          Tambah stok
        </button>
      }
    >
      <form
        id="form-restok"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!amount) return
          await adjustStock(product.id, amount, 'Stok masuk')
          onSaved(amount)
        }}
      >
        <Field label={`Jumlah masuk (${product.unit})`} hint={amount ? `Stok menjadi ${formatNumber(product.stock + amount)} ${product.unit}` : undefined}>
          {(props) => (
            <input {...props} type="number" inputMode="decimal" className="input text-sedang" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus placeholder="0" />
          )}
        </Field>
        <div className="mt-3 flex flex-wrap gap-2">
          {[5, 10, 12, 24, 50].map((n) => (
            <button key={n} type="button" className="btn btn-quiet min-h-10 px-3" onClick={() => setQty(String(n))}>
              +{n}
            </button>
          ))}
        </div>
      </form>
    </Sheet>
  )
}
