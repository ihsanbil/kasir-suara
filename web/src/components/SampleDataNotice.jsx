import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sparkles, Trash2 } from 'lucide-react'
import { findSampleData, removeSampleData } from '../services/seed.js'
import { useRole } from '../hooks/useRole.js'
import { useToast } from '../hooks/useToast.jsx'
import { formatNumber } from '../lib/format.js'

/**
 * Pemberitahuan bahwa toko masih berisi data contoh, dengan tombol untuk
 * menghapus hanya data contoh itu. Hanya pemilik yang melihatnya.
 */
export function SampleDataNotice({ className = '' }) {
  const { role } = useRole()
  const toast = useToast()
  const found = useLiveQuery(() => findSampleData().then((f) => ({ any: f.any, products: f.products.length, transactions: f.transactions.length })), [])
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!found?.any || role === 'kasir') return null

  const remove = async () => {
    setBusy(true)
    try {
      const removed = await removeSampleData()
      toast(`Data contoh dihapus: ${formatNumber(removed.products)} barang dan ${formatNumber(removed.transactions)} transaksi. Data catatanmu sendiri tetap ada.`)
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <section className={`rounded-2xl bg-terpal-soft p-4 ring-1 ring-terpal/50 ${className}`} aria-label="Data contoh">
      <div className="flex items-start gap-3">
        <Sparkles size={22} className="mt-0.5 shrink-0 text-tinta" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Ini masih data contoh warung</p>
          <p className="text-kecil text-abu">
            Ada {formatNumber(found.products)} barang dan {formatNumber(found.transactions)} transaksi contoh. Hapus kalau mau mulai pakai data warungmu sendiri.
          </p>
          {confirm ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="w-full text-kecil font-semibold">Yakin? Barang, transaksi, dan utang contoh akan hilang. Yang kamu catat sendiri tetap aman.</p>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>
                <Trash2 size={18} aria-hidden="true" />
                {busy ? 'Sebentar ya' : 'Ya, hapus data contoh'}
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirm(false)}>
                Batal
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-quiet mt-3" onClick={() => setConfirm(true)}>
              <Trash2 size={18} aria-hidden="true" />
              Hapus data contoh
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
