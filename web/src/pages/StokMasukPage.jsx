import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ScanText, PackagePlus, Truck } from 'lucide-react'
import { db } from '../db/database.js'
import { restockMany } from '../services/products.js'
import { formatNumber, formatDateTime } from '../lib/format.js'
import { pickBestTranscript } from '../lib/parser/index.js'
import { withComputedStock, hasRecipe } from '../lib/recipe.js'
import { useToast } from '../hooks/useToast.jsx'
import { useSettings } from '../hooks/useSettings.jsx'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js'
import { useOnline } from '../hooks/useOnline.js'
import { Sheet } from '../components/Sheet.jsx'
import { NotaImport } from '../components/NotaImport.jsx'
import { EmptyState } from '../components/ui.jsx'
import { MicButton, CommandInput, Transcript } from '../components/Voice.jsx'
import { VoiceConfirm } from '../components/VoiceConfirm.jsx'
import { ShoppingPlan } from '../components/ShoppingPlan.jsx'

const DAY = 86_400_000
// Catatan stok yang bukan barang datang (penjualan, pembatalan, stok awal, koreksi) tidak ditampilkan di sini.
const isIncoming = (move) => move.delta > 0 && /^(Stok masuk|Nota belanja)/.test(move.reason)

/** Barang datang: dari supplier, dari foto nota grosir, atau disebut lewat suara. */
export default function StokMasukPage() {
  const rawProducts = useLiveQuery(() => db.products.orderBy('name').toArray(), [])
  const products = useMemo(() => (rawProducts ? withComputedStock(rawProducts) : undefined), [rawProducts])
  const byId = useMemo(() => new Map((rawProducts ?? []).map((p) => [p.id, p])), [rawProducts])
  const moves = useLiveQuery(
    async () => (await db.stockMoves.where('createdAt').aboveOrEqual(Date.now() - 30 * DAY).reverse().sortBy('createdAt')).filter(isIncoming),
    [],
  )
  const { settings } = useSettings()
  const suppliers = Array.isArray(settings.suppliers) ? settings.suppliers : []
  const [supplier, setSupplier] = useState('')
  const [nota, setNota] = useState(false)
  const [confirm, setConfirm] = useState(null)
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
    setConfirm({ id: counter.current, transcript: transcripts[0], parsed: { ...best.parsed, items: [], removals: [], payment: null, clear: false } })
  }
  const speech = useSpeechRecognition({ onResult: handleStockCommand })

  if (products === undefined) return null

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Stok masuk</h1>
          <p className="text-abu">Catat barang yang datang dari supplier atau dari belanja di grosir.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setNota(true)}>
          <ScanText size={18} aria-hidden="true" />
          Foto nota belanja
        </button>
      </div>

      <section className="panel mt-5 p-4" aria-labelledby="judul-stok-cepat">
        <h2 id="judul-stok-cepat" className="font-bold">
          Catat lewat suara atau ketik
        </h2>
        <p className="text-kecil text-abu">Sebut nama barang dan jumlahnya, misalnya "indomie goreng dua puluh dan aqua satu dus".</p>
        {suppliers.length > 0 && (
          <label className="mt-3 flex flex-wrap items-center gap-2 text-kecil">
            <Truck size={16} className="text-rolling" aria-hidden="true" />
            <span className="font-semibold">Dari supplier</span>
            <select className="input min-h-10 w-auto py-1" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
              <option value="">Tidak dicatat</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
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

      <section className="panel mt-5 overflow-hidden" aria-labelledby="judul-riwayat-masuk">
        <h2 id="judul-riwayat-masuk" className="p-5 pb-3 font-bold">
          Barang datang 30 hari terakhir
        </h2>
        {!moves?.length ? (
          <EmptyState icon={PackagePlus} title="Belum ada stok masuk">
            Foto nota belanja atau sebut barang yang datang, stoknya langsung bertambah.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-garis border-t border-garis">
            {moves.slice(0, 60).map((move) => {
              const product = byId.get(move.productId)
              return (
                <li key={move.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{product?.name ?? 'Produk terhapus'}</span>
                    <span className="text-kecil text-abu">
                      {formatDateTime(move.createdAt)}, {move.reason}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold text-rolling">
                    +{formatNumber(move.delta)} {product?.unit ?? ''}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <ShoppingPlan />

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

      <VoiceConfirm
        result={confirm}
        onClose={() => setConfirm(null)}
        onRetry={() => {
          setConfirm(null)
          if (online) speech.start()
        }}
        onApply={async (parsed) => {
          await restockMany(
            parsed.restocks.map((r) => ({ productId: r.product.id, qty: r.qty ?? 1 })),
            supplier ? `Stok masuk dari ${supplier}` : 'Stok masuk',
          )
          toast(`Stok masuk dicatat untuk ${parsed.restocks.length} produk`)
          setConfirm(null)
        }}
      />
    </div>
  )
}
