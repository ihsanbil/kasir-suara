import { useState } from 'react'
import { Trash2, Mic, CircleHelp, PackagePlus, Eraser, Wallet } from 'lucide-react'
import { Sheet } from './Sheet.jsx'
import { Stepper } from './ui.jsx'
import { rupiah, formatNumber } from '../lib/format.js'
import { confidenceLevel } from '../lib/parser/index.js'

const CONFIDENCE = {
  yakin: { label: 'Yakin', className: 'bg-rolling-soft text-rolling' },
  cukup: { label: 'Cek lagi', className: 'bg-terpal-soft text-tinta' },
  ragu: { label: 'Pilih yang benar', className: 'bg-cabai-soft text-cabai' },
}

/**
 * Layar konfirmasi hasil suara. Semua yang dipahami parser ditampilkan dan
 * bisa diperbaiki sebelum masuk struk: jumlah, produk (kalau ada yang mirip),
 * atau baris yang salah dengar.
 */
export function VoiceConfirm({ result, onApply, onRetry, onClose }) {
  if (!result) return null
  // key membuat state draft dibuat ulang setiap ada hasil suara baru.
  return <ConfirmSheet key={result.id} result={result} onApply={onApply} onRetry={onRetry} onClose={onClose} />
}

function ConfirmSheet({ result, onApply, onRetry, onClose }) {
  const parsed = result.parsed
  const [items, setItems] = useState(parsed.items)
  const [removals, setRemovals] = useState(parsed.removals)
  const [restocks, setRestocks] = useState(parsed.restocks.map((row) => ({ ...row, qty: row.qty ?? 1 })))

  const updateRow = (list, setList, index, patch) => setList(list.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  const dropRow = (list, setList, index) => setList(list.filter((_, i) => i !== index))
  // Memilih produk dari daftar mirip berarti pengguna sudah memastikan, jadi skornya penuh.
  const choose = (list, setList, index) => (product) => updateRow(list, setList, index, { product, alternatives: [], score: 1 })
  const subtotal = items.reduce((s, row) => s + row.product.price * row.qty, 0)
  const nothingLeft = !items.length && !removals.length && !restocks.length && parsed.payment === null && !parsed.clear

  return (
    <Sheet
      open
      onClose={onClose}
      title="Periksa pesanan"
      description={`Terdengar: "${result.transcript}"`}
      footer={
        <div className="flex gap-2">
          <button type="button" className="btn btn-quiet flex-1" onClick={onRetry}>
            <Mic size={18} aria-hidden="true" />
            Ulangi bicara
          </button>
          <button
            type="button"
            className="btn btn-primary flex-[1.4]"
            disabled={nothingLeft}
            autoFocus
            onClick={() => onApply({ ...parsed, items, removals, restocks })}
          >
            Masukkan ke struk
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {parsed.clear && (
          <Notice icon={Eraser} title="Struk dikosongkan dulu">
            Barang yang sudah ada di struk akan dihapus sebelum pesanan ini masuk.
          </Notice>
        )}

        {items.length > 0 && (
          <section aria-labelledby="judul-tambah">
            <h3 id="judul-tambah" className="mb-2 font-bold">
              Masuk struk
            </h3>
            <ul className="flex flex-col gap-2">
              {items.map((row, index) => (
                <RowCard
                  key={`${row.product.id}-${index}`}
                  row={row}
                  onQty={(qty) => updateRow(items, setItems, index, { qty })}
                  onProduct={choose(items, setItems, index)}
                  onDrop={() => dropRow(items, setItems, index)}
                  showPrice
                />
              ))}
            </ul>
            <p className="mt-2 text-right text-abu">
              Subtotal <span className="font-bold text-tinta">{rupiah(subtotal)}</span>
            </p>
          </section>
        )}

        {removals.length > 0 && (
          <section aria-labelledby="judul-hapus">
            <h3 id="judul-hapus" className="mb-2 font-bold">
              Dihapus dari struk
            </h3>
            <ul className="flex flex-col gap-2">
              {removals.map((row, index) => (
                <RowCard
                  key={`${row.product.id}-${index}`}
                  row={row}
                  allLabel="Hapus semua"
                  onQty={(qty) => updateRow(removals, setRemovals, index, { qty })}
                  onProduct={choose(removals, setRemovals, index)}
                  onDrop={() => dropRow(removals, setRemovals, index)}
                />
              ))}
            </ul>
          </section>
        )}

        {restocks.length > 0 && (
          <section aria-labelledby="judul-stok">
            <h3 id="judul-stok" className="mb-2 flex items-center gap-2 font-bold">
              <PackagePlus size={18} aria-hidden="true" /> Stok masuk
            </h3>
            <ul className="flex flex-col gap-2">
              {restocks.map((row, index) => (
                <RowCard
                  key={`${row.product.id}-${index}`}
                  row={row}
                  onQty={(qty) => updateRow(restocks, setRestocks, index, { qty })}
                  onProduct={choose(restocks, setRestocks, index)}
                  onDrop={() => dropRow(restocks, setRestocks, index)}
                />
              ))}
            </ul>
          </section>
        )}

        {parsed.payment !== null && (
          <Notice icon={Wallet} title={parsed.payment === 'exact' ? 'Dibayar uang pas' : `Dibayar ${rupiah(parsed.payment)}`}>
            Nominal ini diisikan ke kolom uang dibayar.
          </Notice>
        )}

        {parsed.unknown.length > 0 && (
          <Notice icon={CircleHelp} title="Ada kata yang tidak dikenali" tone="warning">
            <span className="font-struk">{parsed.unknown.join(', ')}</span>. Kalau itu nama barang, tambahkan sebagai
            produk atau nama lain di halaman Produk supaya lain kali dikenali.
          </Notice>
        )}

        {nothingLeft && <p className="text-center text-abu">Semua baris sudah dibuang. Tekan Ulangi bicara untuk mencoba lagi.</p>}
      </div>
    </Sheet>
  )
}

/** Satu baris hasil parser: produk, keyakinan, pilihan produk mirip, dan jumlah. */
function RowCard({ row, onQty, onProduct, onDrop, showPrice = false, allLabel }) {
  const level = confidenceLevel(row)
  const badge = CONFIDENCE[level]
  const choices = [row.product, ...(row.alternatives ?? [])]

  return (
    <li className="rounded-xl bg-kertas p-3 ring-1 ring-garis">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {choices.length > 1 ? (
            <select
              className="input min-h-10 font-semibold"
              value={row.product.id}
              onChange={(e) => onProduct(choices.find((p) => p.id === Number(e.target.value)))}
              aria-label={`Pilih produk untuk "${row.heard}"`}
            >
              {choices.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="font-semibold">{row.product.name}</p>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-2 text-kecil text-abu">
            <span className={`rounded-md px-1.5 py-0.5 font-semibold ${badge.className}`}>{badge.label}</span>
            <span className="font-struk">"{row.heard}"</span>
            {showPrice && <span>{rupiah(row.product.price)}</span>}
          </p>
        </div>
        <button type="button" className="icon-btn -mt-1 -mr-1 text-abu" onClick={onDrop} aria-label={`Buang baris ${row.product.name}`}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        {row.qty === null ? (
          <button type="button" className="btn btn-quiet min-h-10 px-3 text-kecil" onClick={() => onQty(1)}>
            {allLabel}: ganti jadi jumlah tertentu
          </button>
        ) : (
          <Stepper value={row.qty} onChange={onQty} label={row.product.name} min={0.5} />
        )}
        {showPrice && row.qty !== null && (
          <span className="font-bold">{rupiah(row.product.price * row.qty)}</span>
        )}
        {!showPrice && row.qty !== null && (
          <span className="text-kecil text-abu">
            {formatNumber(row.qty)} {row.product.unit}
          </span>
        )}
      </div>
    </li>
  )
}

function Notice({ icon: Icon, title, children, tone = 'info' }) {
  return (
    <div className={`flex gap-3 rounded-xl p-3 ${tone === 'warning' ? 'bg-terpal-soft' : 'bg-rolling-soft'}`}>
      <Icon size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-kecil text-abu">{children}</p>
      </div>
    </div>
  )
}
