import { useCallback, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Keyboard, ChevronUp, PackagePlus, Sparkles, Plus, X, Mic, Ear, ScanLine } from 'lucide-react'
import { db } from '../db/database.js'
import { useCartContext } from '../hooks/CartContext.jsx'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js'
import { useOnline } from '../hooks/useOnline.js'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { speak } from '../hooks/speak.js'
import { pickBestTranscript, confidenceLevel } from '../lib/parser/index.js'
import { routeQuestion } from '../lib/assistant.js'
import { useKasirAssistant } from '../hooks/useKasirAssistant.js'
import { AssistantCard } from '../components/AssistantCard.jsx'
import { withComputedStock } from '../lib/recipe.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { terbilangRupiah } from '../lib/terbilang.js'
import { saveSale } from '../services/transactions.js'
import { startTracking, stopTracking, currentLocation } from '../services/location.js'
import { restockMany } from '../services/products.js'
import { seedSampleData } from '../services/seed.js'
import { ProductGrid } from '../components/ProductGrid.jsx'
import { Struk } from '../components/Struk.jsx'
import { Checkout } from '../components/Checkout.jsx'
import { MicButton, CommandInput, Transcript } from '../components/Voice.jsx'
import { VoiceConfirm } from '../components/VoiceConfirm.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { CrossSellHint } from '../components/Bundles.jsx'
import { PrintReceipt } from '../components/PrintReceipt.jsx'
import { EmptyState } from '../components/ui.jsx'
import { HandsFree } from '../components/HandsFree.jsx'
import { QrScanner } from '../components/QrScanner.jsx'
import { decodeOrder, matchOrder } from '../lib/selfOrder.js'
import { useRole } from '../hooks/useRole.js'
import { SampleDataNotice } from '../components/SampleDataNotice.jsx'

const EXAMPLES = ['dua es teh sama satu indomie goreng', 'tiga gorengan, bayar dua puluh ribu', 'hapus kopi', 'omzet hari ini berapa?']

export default function KasirPage() {
  // Bahan baku tidak dijual di kasir; stok produk beresep dihitung dari bahannya.
  const products = useLiveQuery(async () => withComputedStock(await db.products.orderBy('name').toArray()).filter((p) => !p.isIngredient), [])
  const cart = useCartContext()
  const online = useOnline()
  // Struk dan pembayaran hanya dirender di satu tempat: kolom kanan atau lembar bawah.
  const wide = useMediaQuery('(min-width: 1024px)')
  const { settings } = useSettings()
  const { isOwner } = useRole()
  const toast = useToast()

  const [confirm, setConfirm] = useState(null)
  const [strukOpen, setStrukOpen] = useState(false)
  const [typing, setTyping] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lastSale, setLastSale] = useState(null)
  const [newestId, setNewestId] = useState(null)
  const [checkoutKey, setCheckoutKey] = useState(0)
  const [handsFree, setHandsFree] = useState(false)
  const [scanning, setScanning] = useState(false)
  const confirmCounter = useRef(0)

  const stockById = useMemo(() => new Map((products ?? []).map((p) => [p.id, p.stock])), [products])

  /** Menerapkan hasil parser ke struk (dan ke stok, untuk perintah stok masuk). */
  const applyParsed = useCallback(
    async (parsed) => {
      if (parsed.clear) cart.clear()
      for (const row of parsed.items) cart.add(row.product, row.qty, 'suara')
      for (const row of parsed.removals) cart.remove(row.product.id, row.qty)
      if (parsed.payment !== null) cart.setPayment(parsed.payment)
      if (parsed.items.length) setNewestId(parsed.items[parsed.items.length - 1].product.id)
      if (parsed.restocks.length) {
        await restockMany(parsed.restocks.map((r) => ({ productId: r.product.id, qty: r.qty ?? 1 })))
        toast(`Stok ditambah untuk ${parsed.restocks.map((r) => r.product.name).join(', ')}`)
      }
      setConfirm(null)
    },
    [cart, toast],
  )

  /**
   * Menerima teks dari suara atau ketikan. Kalau semuanya yakin dan pengaturan
   * "langsung masukkan" aktif, hasil langsung masuk struk dengan tombol Urungkan.
   * Selain itu, layar konfirmasi dibuka dulu.
   */
  const speechRef = useRef(null)
  const assistant = useKasirAssistant({ speakReplies: settings.speakAgent !== false, listen: () => speechRef.current?.start(), isOwner })

  const handleTranscripts = useCallback(
    (transcripts, { voice = false } = {}) => {
      const text = transcripts[0]
      // Tambah produk lewat tanya jawab dan catat pengeluaran dijawab di sini juga.
      if (assistant.wants(text)) {
        assistant.ask(text, { voice })
        return
      }
      if (!products?.length) {
        toast('Tambahkan produk dulu supaya perintah bisa dikenali.', { tone: 'error' })
        return
      }
      // Pertanyaan ("omzet hari ini berapa?") dijawab langsung di layar Kasir, tanpa pindah halaman.
      if (routeQuestion(text, products)) {
        assistant.ask(text, { voice, fallback: true })
        return
      }
      const best = pickBestTranscript(transcripts, products)
      if (!best || best.parsed.isEmpty) {
        // Bukan pesanan yang dikenali: biar asisten mencoba menjawab dari data toko.
        assistant.ask(text, { voice, fallback: true })
        return
      }
      assistant.dismiss()
      const { parsed, transcript } = best
      const rows = [...parsed.items, ...parsed.removals, ...parsed.restocks]
      const allSure = rows.every((r) => confidenceLevel(r) === 'yakin') && !parsed.unknown.length && !parsed.restocks.length

      if (settings.autoApply && allSure && !parsed.clear) {
        applyParsed(parsed)
        const names = parsed.items.map((r) => `${formatNumber(r.qty)} ${r.product.name}`).join(', ')
        toast(names ? `Masuk struk: ${names}` : 'Perintah dijalankan', {
          action: {
            label: 'Urungkan',
            onClick: () => {
              for (const row of parsed.items) cart.remove(row.product.id, row.qty)
            },
          },
        })
        return
      }
      confirmCounter.current += 1
      setConfirm({ id: confirmCounter.current, transcript, parsed })
    },
    [products, settings.autoApply, applyParsed, toast, cart, assistant],
  )

  const speech = useSpeechRecognition({ onResult: (alternatives) => handleTranscripts(alternatives, { voice: true }) })
  speechRef.current = speech
  const assistantCard = (
    <AssistantCard turn={assistant.turn} onDecide={assistant.decide} onDismiss={assistant.dismiss} onQuick={(chip) => assistant.ask(chip)} />
  )

  const addManual = (product) => {
    cart.add(product, 1, 'manual')
    setNewestId(product.id)
  }

  /** Pesanan dari HP pembeli (pesan sendiri lewat QR) langsung masuk struk. */
  const handleOrderCode = (text) => {
    setScanning(false)
    const order = decodeOrder(text)
    if (!order) {
      toast('Ini bukan kode pesanan Wara. Minta pembeli menekan Selesai pesan dulu.', { tone: 'error' })
      return
    }
    const { matched, missing } = matchOrder(order, products)
    if (matched.length === 0) {
      toast('Barang di pesanan ini tidak ada di kasir. Mungkin menu yang dipakai pembeli sudah lama.', { tone: 'error' })
      return
    }
    matched.forEach(({ product, qty }) => cart.add(product, qty, 'manual'))
    setNewestId(matched[matched.length - 1].product.id)
    const who = order.customer ? ` atas nama ${order.customer}` : ''
    const note = missing > 0 ? ` ${missing} barang tidak ada di kasir dan dilewati.` : ''
    toast(`Pesanan${who} masuk struk: ${matched.map((m) => `${formatNumber(m.qty)} ${m.product.name}`).join(', ')}.${note}`)
    if (!wide) setStrukOpen(true)
  }

  /** Menyimpan transaksi. quiet: tanpa ucapan, karena mode tanpa layar bicara sendiri. */
  const handleSave = async ({ method, paid, customer }, { quiet = false } = {}) => {
    setSaving(true)
    try {
      const sale = await saveSale({
        items: cart.lines,
        paid,
        method,
        customer,
        source: cart.source,
        location: settings.trackLocation ? currentLocation() : null,
      })
      setLastSale(sale)
      setStrukOpen(false)
      cart.clear()
      setCheckoutKey((k) => k + 1)
      if (settings.speakTotal && !quiet) {
        const parts = [`Total ${terbilangRupiah(sale.total)}`]
        if (sale.method === 'tunai' && sale.change > 0) parts.push(`kembalian ${terbilangRupiah(sale.change)}`)
        if (sale.method === 'utang') parts.push(`dicatat sebagai utang ${sale.customer}`)
        speak(parts.join(', '))
      }
      return true
    } catch (error) {
      toast(error.message, { tone: 'error' })
      return false
    } finally {
      setSaving(false)
    }
  }

  if (products === undefined) return null

  if (products.length === 0) {
    return (
      <div className="panel mx-auto mt-6 max-w-lg">
        <EmptyState
          icon={PackagePlus}
          title="Belum ada produk"
          actions={
            <>
              <Link to="/produk?tambah=1" className="btn btn-primary">
                <Plus size={18} aria-hidden="true" />
                Tambah produk
              </Link>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={async () => {
                  await seedSampleData()
                  toast('Data contoh warung sudah diisi. Silakan coba sebut pesanan.')
                }}
              >
                <Sparkles size={18} aria-hidden="true" />
                Isi data contoh
              </button>
            </>
          }
        >
          Kasir mengenali pesanan dari daftar produkmu. Tambah produk sendiri, atau isi data contoh warung untuk langsung mencoba.
        </EmptyState>
      </div>
    )
  }

  const micDisabled = !online
  const micReason = 'Input suara butuh internet. Pakai tombol produk atau ketik perintah.'

  const strukPanel = (
    <div className="flex flex-col gap-4">
      <Struk
        storeName={settings.storeName}
        lines={cart.lines}
        total={cart.total}
        stockById={stockById}
        newestId={newestId}
        onQty={cart.setQty}
        onRemove={cart.clear}
      />
      <CrossSellHint lines={cart.lines} products={products} onAdd={addManual} />
      <Checkout
        key={checkoutKey}
        total={cart.total}
        payment={cart.payment}
        onPaymentChange={cart.setPayment}
        onSave={handleSave}
        saving={saving}
      />
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-7xl pb-24 lg:grid lg:pb-0 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <SampleDataNotice />
        {/* Panel suara untuk layar lebar */}
        <section className="panel hidden p-5 lg:block" aria-labelledby="judul-suara">
          <div className="flex items-center gap-5">
            <MicButton speech={speech} disabled={micDisabled} disabledReason={micReason} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 id="judul-suara" className="text-judul font-bold">
                  Sebut pesanan
                </h1>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-quiet min-h-10 px-3 text-kecil" onClick={() => setScanning(true)}>
                    <ScanLine size={16} aria-hidden="true" />
                    Pindai pesanan pembeli
                  </button>
                  <button type="button" className="btn btn-quiet min-h-10 px-3 text-kecil" onClick={() => setHandsFree(true)} disabled={micDisabled}>
                    <Ear size={16} aria-hidden="true" />
                    Mode tanpa layar
                  </button>
                </div>
              </div>
              <div className="mt-1 min-h-6">
                <Transcript speech={speech} idleText={micDisabled ? micReason : 'Tekan mikrofon, lalu bicara seperti biasa ke pembeli.'} />
              </div>
            </div>
          </div>
          <div className="mt-4">
            <CommandInput onSubmit={(text) => handleTranscripts([text])} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(isOwner ? EXAMPLES : EXAMPLES.slice(0, 3)).map((example) => (
              <button
                key={example}
                type="button"
                className="rounded-lg bg-lantai px-2.5 py-1.5 font-struk text-kecil text-abu ring-1 ring-garis hover:text-tinta"
                onClick={() => handleTranscripts([example])}
                title="Coba contoh perintah ini"
              >
                {example}
              </button>
            ))}
          </div>
        </section>

        {assistantCard}

        <div className="flex items-start gap-3 rounded-2xl bg-rolling-soft px-4 py-3 lg:hidden">
          <Mic size={18} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h1 className="text-kecil">
              <span className="font-semibold">Tekan mikrofon di bawah dan sebut pesanan</span>, misalnya{' '}
              <span className="font-struk">"dua es teh sama satu indomie goreng"</span>.
            </h1>
            <button type="button" className="mt-1.5 flex min-h-9 items-center gap-1.5 text-kecil font-semibold text-rolling" onClick={() => setHandsFree(true)} disabled={micDisabled}>
              <Ear size={16} aria-hidden="true" />
              Mode tanpa layar, untuk tangan yang sibuk
            </button>
            <button type="button" className="flex min-h-9 items-center gap-1.5 text-kecil font-semibold text-rolling" onClick={() => setScanning(true)}>
              <ScanLine size={16} aria-hidden="true" />
              Pindai pesanan dari HP pembeli
            </button>
          </div>
        </div>
        <ProductGrid products={products} cartLines={cart.lines} onAdd={addManual} />
      </div>

      {/* Struk di kolom kanan, layar lebar */}
      {wide && (
        <aside className="sticky top-6 self-start" aria-label="Struk">
          {strukPanel}
        </aside>
      )}

      {handsFree && (
        <HandsFree
          products={products}
          cart={cart}
          onApply={applyParsed}
          onSave={(payment) => handleSave(payment, { quiet: true })}
          onExit={() => setHandsFree(false)}
        />
      )}

      {/* Dok suara dan ringkasan struk di HP */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-garis bg-kertas/95 px-3 py-2.5 backdrop-blur lg:hidden">
        {(speech.listening || speech.error || speech.interim) && !typing && (
          <div className="mb-2 px-1">
            <Transcript speech={speech} idleText="" />
          </div>
        )}
        <div className="flex items-center gap-2.5">
          <MicButton speech={speech} disabled={micDisabled} disabledReason={micReason} />
          {typing ? (
            <>
              <CommandInput
                autoFocus
                placeholder="2 es teh 1 indomie"
                onSubmit={(text) => {
                  handleTranscripts([text])
                  setTyping(false)
                }}
              />
              <button type="button" className="icon-btn" onClick={() => setTyping(false)} aria-label="Tutup kolom ketik">
                <X size={20} aria-hidden="true" />
              </button>
            </>
          ) : (
            <button
              type="button"
              className="icon-btn ring-1 ring-garis"
              onClick={() => setTyping(true)}
              aria-label="Ketik perintah"
            >
              <Keyboard size={20} aria-hidden="true" />
            </button>
          )}
          {!typing && (
            <button
              type="button"
              className="flex min-h-14 flex-1 items-center justify-between gap-2 rounded-2xl bg-tinta px-4 text-left text-white"
              onClick={() => setStrukOpen(true)}
              aria-label={`Lihat struk, ${formatNumber(cart.count)} barang, total ${rupiah(cart.total)}`}
            >
              <span>
                <span className="block text-kecil text-white/70">{formatNumber(cart.count)} barang</span>
                <span className="block font-bold">{rupiah(cart.total)}</span>
              </span>
              <span className="flex items-center gap-1 text-kecil font-semibold text-terpal">
                Struk <ChevronUp size={16} aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      </div>

      <Sheet open={scanning} onClose={() => setScanning(false)} title="Pindai pesanan pembeli" description="Arahkan kamera ke kode QR pesanan di HP pembeli.">
        {scanning && <QrScanner onResult={handleOrderCode} hint="Kode pesanan muncul di HP pembeli setelah ia menekan Selesai pesan." />}
      </Sheet>

      <Sheet open={strukOpen && !wide} onClose={() => setStrukOpen(false)} title="Struk dan pembayaran">
        {strukPanel}
      </Sheet>

      <VoiceConfirm
        result={confirm}
        onApply={applyParsed}
        onClose={() => setConfirm(null)}
        onRetry={() => {
          setConfirm(null)
          if (!micDisabled) speech.start()
        }}
      />

      <Sheet
        open={Boolean(lastSale)}
        onClose={() => setLastSale(null)}
        title="Transaksi tersimpan"
        description={lastSale?.method === 'utang' ? 'Dicatat di buku utang.' : 'Stok sudah dikurangi otomatis.'}
        footer={
          <div className="flex flex-col gap-2">
            {lastSale && <PrintReceipt transaction={lastSale} />}
            <button type="button" className="btn btn-primary w-full" onClick={() => setLastSale(null)}>
              Transaksi baru
            </button>
          </div>
        }
      >
        {lastSale && (
          <Struk storeName={settings.storeName} lines={lastSale.items} total={lastSale.total} transaction={lastSale} mode="final" />
        )}
      </Sheet>
    </div>
  )
}
