import { useMemo, useRef, useState } from 'react'
import { Camera, ImageUp, FileText, TrendingUp, TrendingDown, PackageCheck, PackagePlus, Keyboard } from 'lucide-react'
import { parseNote, costChange, looksLikeNewProduct, newProductFromRow } from '../lib/purchaseNote.js'
import { readNoteImage } from '../services/ocr.js'
import { applyPurchase } from '../services/products.js'
import { addExpense } from '../services/expenses.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { MoneyInput } from './ui.jsx'

/**
 * Foto nota belanja grosir menjadi stok masuk dan harga modal baru.
 * Tulisan dibaca di HP sendiri, lalu pemilik memeriksa setiap baris sebelum
 * stok berubah: aplikasi menebak, manusia memutuskan.
 */
/** Skor nama yang dianggap yakin. Di bawahnya baris tampil tanpa centang untuk diperiksa. */
const SURE_SCORE = 0.85

export function NotaImport({ products, onDone }) {
  const [stage, setStage] = useState('pick') // pick | typing | reading | review
  const [progress, setProgress] = useState({ stage: '', percent: 0 })
  const [preview, setPreview] = useState(null)
  const [rows, setRows] = useState([])
  const [typed, setTyped] = useState('')
  const [asExpense, setAsExpense] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)

  // Produk beresep stoknya dihitung dari bahan, jadi tidak diisi dari nota.
  const stockable = useMemo(() => products.filter((p) => !(p.recipe?.length > 0)), [products])
  const byId = useMemo(() => new Map(stockable.map((p) => [p.id, p])), [stockable])

  const startReview = (text) => {
    const parsed = parseNote(text, stockable).map((row, i) => {
      const change = row.productId && row.unitCost ? costChange(byId.get(row.productId), row.unitCost) : null
      // Hanya tebakan yang yakin dan harganya masuk akal yang langsung dicentang.
      const sure = row.score >= SURE_SCORE && !(change && Math.abs(change.percent) > 100)
      // Barang yang belum ada di toko langsung disiapkan sebagai produk baru.
      if (!row.productId && looksLikeNewProduct(row)) {
        return { ...row, key: i, sure: true, isNew: true, draft: newProductFromRow(row), include: true }
      }
      return { ...row, key: i, sure, include: Boolean(row.productId && row.qty && sure) }
    })
    if (parsed.length === 0) {
      setError('Tidak ada baris barang yang terbaca. Coba foto lebih dekat, lurus, dan terang, atau ketik isi notanya.')
      setStage('pick')
      return
    }
    setRows(parsed)
    setStage('review')
  }

  const readImage = async (file) => {
    setError(null)
    setPreview(URL.createObjectURL(file))
    setStage('reading')
    try {
      const text = await readNoteImage(file, setProgress)
      startReview(text)
    } catch (err) {
      console.warn(err)
      const detail = String(err?.message ?? err ?? '').slice(0, 120)
      setError(`Nota belum bisa dibaca. Pastikan ada internet untuk unduhan pertama, lalu coba lagi.${detail ? ` (${detail})` : ''}`)
      setStage('pick')
    }
  }

  const onFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) readImage(file)
  }

  const useSample = async () => {
    const blob = await fetch('/contoh-nota.jpg').then((r) => r.blob())
    readImage(blob)
  }

  const update = (key, changes) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...changes } : r)))
  const chosen = rows.filter((r) => r.include && (r.productId || (r.isNew && r.draft?.name.trim() && r.draft.price > 0)) && r.qty > 0)
  const total = chosen.reduce((s, r) => s + (r.unitCost || 0) * r.qty, 0)
  const newCount = chosen.filter((r) => r.isNew).length
  const updateDraft = (key, changes) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, draft: { ...r.draft, ...changes } } : r)))

  const save = async () => {
    setSaving(true)
    try {
      await applyPurchase(
        chosen.map((r) =>
          r.isNew
            ? { newProduct: { ...r.draft, stock: Number(r.qty), cost: Math.round(r.unitCost || 0) } }
            : { productId: r.productId, qty: Number(r.qty), unitCost: r.unitCost },
        ),
      )
      if (asExpense && total > 0) await addExpense({ amount: total, category: 'stok', note: 'Belanja dari nota' })
      const restocked = chosen.length - newCount
      const parts = [restocked > 0 && `stok ${restocked} barang bertambah`, newCount > 0 && `${newCount} produk baru ditambahkan`].filter(Boolean)
      const summary = parts.join(' dan ')
      onDone?.(`${summary.charAt(0).toUpperCase()}${summary.slice(1)}${asExpense && total > 0 ? `. Belanja ${rupiah(total)} tercatat di Buku kas` : ''}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (stage === 'reading') {
    return (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        {preview && <img src={preview} alt="Foto nota" className="max-h-56 rounded-xl object-contain ring-1 ring-garis" />}
        <div className="w-full max-w-xs">
          <div className="h-2 overflow-hidden rounded-full bg-lantai" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Kemajuan membaca nota">
            <div className="h-full rounded-full bg-rolling transition-all" style={{ width: `${progress.percent}%` }} />
          </div>
          <p className="mt-2 text-kecil text-abu" aria-live="polite">
            {progress.stage || 'Membaca nota'}… {progress.percent}%
          </p>
        </div>
        <p className="text-kecil text-abu">Nota dibaca di HP ini, tidak dikirim ke mana pun.</p>
      </div>
    )
  }

  if (stage === 'review') {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-kecil text-abu">Barang yang sudah ada stoknya bertambah, barang yang belum ada langsung jadi produk baru. Kalau semuanya benar, cukup tekan tombol simpan di bawah. Hilangkan centang baris yang salah.</p>
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const product = byId.get(row.productId)
            const change = product && row.unitCost ? costChange(product, row.unitCost) : null
            return (
              <li key={row.key} className={`rounded-2xl p-3 ring-1 ${row.include ? 'bg-kertas ring-garis' : 'bg-lantai ring-transparent opacity-75'}`}>
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1 size-5 accent-rolling" checked={row.include} onChange={(e) => update(row.key, { include: e.target.checked })} />
                  <span className="min-w-0 flex-1 font-struk text-kecil text-abu">{row.raw}</span>
                </label>
                {row.productId && !row.sure && (
                  <p className="mt-1.5 rounded-lg bg-terpal-soft px-2 py-1 text-kecil font-semibold">Ini tebakan. Periksa barangnya, lalu centang kalau sudah benar.</p>
                )}
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_6rem_9rem]">
                  <select
                    className="input col-span-2 sm:col-span-1"
                    value={row.isNew ? 'baru' : (row.productId ?? '')}
                    aria-label="Barang di toko"
                    onChange={(e) => {
                      const value = e.target.value
                      if (value === 'baru') {
                        update(row.key, { isNew: true, productId: null, include: true, draft: row.draft ?? newProductFromRow(row) })
                      } else {
                        update(row.key, { isNew: false, productId: Number(value) || null, include: Boolean(value) })
                      }
                    }}
                  >
                    <option value="">Bukan barang toko, lewati</option>
                    <option value="baru">Tambah sebagai produk baru</option>
                    {stockable.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={row.qty ?? ''}
                    aria-label="Jumlah"
                    placeholder="Jumlah"
                    onChange={(e) => update(row.key, { qty: Number(e.target.value) || null })}
                  />
                  <MoneyInput value={row.unitCost || 0} onChange={(v) => update(row.key, { unitCost: v || null })} aria-label="Harga beli satuan" />
                </div>
                {row.isNew && row.draft && (
                  <div className="mt-2 rounded-xl bg-rolling-soft p-2.5">
                    <p className="flex items-center gap-1.5 text-kecil font-semibold text-rolling">
                      <PackagePlus size={16} aria-hidden="true" />
                      Produk baru, belum ada di toko
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem]">
                      <input
                        className="input col-span-2 sm:col-span-1"
                        value={row.draft.name}
                        aria-label="Nama produk baru"
                        onChange={(e) => updateDraft(row.key, { name: e.target.value })}
                      />
                      <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
                        <span className="text-kecil text-abu">Harga jual</span>
                        <MoneyInput value={row.draft.price || 0} onChange={(v) => updateDraft(row.key, { price: v || 0 })} aria-label="Harga jual produk baru" />
                      </label>
                    </div>
                    <p className="mt-1.5 text-kecil text-abu">
                      Harga jual disarankan dari modal ditambah sekitar 20%. Masuk kategori {row.draft.category}, stok {formatNumber(Number(row.qty) || 0)} {row.draft.unit}.
                    </p>
                  </div>
                )}
                {product && row.include && (
                  <p className="mt-1.5 text-kecil text-abu">
                    Stok {formatNumber(product.stock)} jadi {formatNumber(product.stock + (Number(row.qty) || 0))} {product.unit}
                  </p>
                )}
                {change && Math.abs(change.percent) > 100 && (
                  <p className="mt-1.5 text-kecil font-semibold text-cabai">Harga beli beda jauh dari catatan ({rupiah(product.cost)}). Mungkin barangnya salah pilih.</p>
                )}
                {change && Math.abs(change.percent) >= 5 && Math.abs(change.percent) <= 100 && row.include && (
                  <p className={`mt-1.5 flex items-start gap-1.5 text-kecil font-semibold ${change.percent > 0 ? 'text-cabai' : 'text-rolling'}`}>
                    {change.percent > 0 ? <TrendingUp size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> : <TrendingDown size={16} className="mt-0.5 shrink-0" aria-hidden="true" />}
                    {change.percent > 0
                      ? `Modal naik ${change.percent}% dari ${rupiah(product.cost)}.${change.marginAfter !== null ? ` Dengan harga jual ${rupiah(product.price)}, laba per barang tinggal ${rupiah(change.marginAfter)}.` : ''}`
                      : `Modal turun ${-change.percent}% dari ${rupiah(product.cost)}.`}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
        <label className="flex items-center gap-3 rounded-xl bg-lantai px-3 py-2.5">
          <input type="checkbox" className="size-5 accent-rolling" checked={asExpense} onChange={(e) => setAsExpense(e.target.checked)} />
          <span className="text-kecil">Catat juga sebagai pengeluaran belanja {rupiah(total)} di Buku kas</span>
        </label>
        {error && <p className="text-kecil font-semibold text-cabai">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary flex-1" disabled={chosen.length === 0 || saving} onClick={save}>
            <PackageCheck size={18} aria-hidden="true" />
            {newCount > 0 ? `Simpan ${chosen.length} barang (${newCount} baru)` : `Masukkan ${chosen.length} barang ke stok`}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setStage('pick')}>
            Ulangi
          </button>
        </div>
      </div>
    )
  }

  if (stage === 'typing') {
    return (
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Isi nota</span>
          <textarea
            className="input min-h-40 font-struk"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={'Indomie goreng 40 x 2.950 118.000\nAqua 600ml 24 x 2.600 62.400'}
          />
        </label>
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary flex-1" disabled={!typed.trim()} onClick={() => startReview(typed)}>
            Baca isi nota
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setStage('pick')}>
            Kembali
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-abu">Foto nota belanja dari grosir. Aplikasi membaca barang, jumlah, dan harga belinya. Barang yang belum ada di toko langsung jadi produk baru.</p>
      {error && <p className="rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai">{error}</p>}
      <button type="button" className="btn btn-primary" onClick={() => cameraRef.current?.click()}>
        <Camera size={18} aria-hidden="true" />
        Foto nota sekarang
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => galleryRef.current?.click()}>
        <ImageUp size={18} aria-hidden="true" />
        Pilih foto dari galeri
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" onClick={useSample}>
          <FileText size={18} aria-hidden="true" />
          Coba contoh nota
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setStage('typing')}>
          <Keyboard size={18} aria-hidden="true" />
          Ketik isi nota
        </button>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} tabIndex={-1} aria-hidden="true" />
      <input ref={galleryRef} type="file" accept="image/*" className="sr-only" onChange={onFile} tabIndex={-1} aria-hidden="true" />
      <p className="text-kecil text-abu">Pertama kali dipakai, pembaca nota diunduh sekali (sekitar 5 MB). Setelah itu bisa tanpa internet.</p>
    </div>
  )
}
