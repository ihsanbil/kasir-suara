import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import { Maximize2, QrCode } from 'lucide-react'
import { makeDynamicQris, readQris } from '../lib/qris.js'
import { rupiah } from '../lib/format.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { Sheet } from './Sheet.jsx'

/** Gambar QRIS bernominal untuk total belanja. */
export function useQrisImage(payload, amount) {
  const [state, setState] = useState({ image: null, error: null })
  useEffect(() => {
    let alive = true
    if (!payload || !amount) return setState({ image: null, error: null })
    try {
      const code = makeDynamicQris(payload, amount)
      QRCode.toDataURL(code, { errorCorrectionLevel: 'M', margin: 2, width: 640, color: { dark: '#000000', light: '#ffffff' } })
        .then((image) => alive && setState({ image, error: null }))
        .catch(() => alive && setState({ image: null, error: 'Kode QRIS gagal dibuat.' }))
    } catch (error) {
      setState({ image: null, error: error.message })
    }
    return () => {
      alive = false
    }
  }, [payload, amount])
  return state
}

/**
 * Bagian pembayaran QRIS di kasir. Kalau QRIS toko sudah dipasang, tampil
 * kode QRIS dengan nominal terisi otomatis; pembeli tinggal memindai.
 */
export function QrisPay({ total }) {
  const { settings } = useSettings()
  const payload = settings.qrisPayload
  const { image, error } = useQrisImage(payload, total)
  const [big, setBig] = useState(false)
  let merchant = ''
  try {
    merchant = payload ? readQris(payload).merchant : ''
  } catch {
    merchant = ''
  }

  if (!payload) {
    return (
      <div className="rounded-xl bg-rolling-soft px-4 py-3 text-kecil">
        <p>Pastikan pembayaran {rupiah(total)} sudah masuk di aplikasi QRIS sebelum menyimpan.</p>
        <Link to="/pengaturan#qris" className="mt-1 inline-flex min-h-9 items-center gap-1.5 font-semibold text-rolling">
          <QrCode size={16} aria-hidden="true" />
          Pasang QRIS toko supaya nominal terisi sendiri
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-2 rounded-xl bg-kertas p-3 text-center ring-1 ring-garis">
      {error ? (
        <p className="text-kecil font-semibold text-cabai">{error} Periksa QRIS toko di Pengaturan.</p>
      ) : total <= 0 ? (
        <p className="text-kecil text-abu">Kode QRIS muncul setelah ada barang di struk.</p>
      ) : (
        <>
          <button type="button" onClick={() => setBig(true)} className="relative" aria-label="Perbesar kode QRIS untuk pembeli">
            {image ? <img src={image} alt={`Kode QRIS ${rupiah(total)}`} className="size-48" style={{ imageRendering: 'pixelated' }} /> : <span className="block size-48 rounded-lg bg-lantai" />}
            <span className="absolute right-1 bottom-1 rounded-full bg-tinta/80 p-1.5 text-white">
              <Maximize2 size={14} aria-hidden="true" />
            </span>
          </button>
          <p className="font-bold">{rupiah(total)}</p>
          <p className="text-kecil text-abu">
            {merchant && `${merchant}. `}Nominal sudah terisi. Simpan transaksi setelah notifikasi masuk di aplikasi QRIS.
          </p>
        </>
      )}
      <Sheet open={big} onClose={() => setBig(false)} title={`Bayar ${rupiah(total)}`} description={merchant ? `QRIS ${merchant}` : undefined}>
        {image && (
          <div className="flex flex-col items-center gap-3 text-center">
            <img src={image} alt={`Kode QRIS ${rupiah(total)}`} className="w-full max-w-sm rounded-2xl bg-white p-2" style={{ imageRendering: 'pixelated' }} />
            <p className="text-judul font-bold">{rupiah(total)}</p>
            <p className="text-abu">Pindai dengan aplikasi bank atau dompet digital apa pun. Nominal sudah terisi.</p>
          </div>
        )}
      </Sheet>
    </div>
  )
}
