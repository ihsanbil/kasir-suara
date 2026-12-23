import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy } from 'lucide-react'
import { receiptUrl } from '../lib/digitalReceipt.js'
import { useToast } from '../hooks/useToast.jsx'
import { publicOrigin } from '../lib/publicOrigin.js'

/**
 * Kode QR struk digital. Pembeli memindainya dengan kamera HP dan langsung
 * mendapat struk di browsernya, tanpa kertas, tanpa nomor WhatsApp, tanpa server.
 */
export function ReceiptQr({ transaction, storeName }) {
  const toast = useToast()
  const [image, setImage] = useState(null)
  const url = receiptUrl(transaction, storeName, publicOrigin())

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: 560,
      color: { dark: '#17211e', light: '#ffffff' },
    })
      .then((data) => alive && setImage(data))
      .catch(() => alive && setImage(false))
    return () => {
      alive = false
    }
  }, [url])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast('Tautan struk disalin')
    } catch {
      toast('Tautan tidak bisa disalin di browser ini', { tone: 'error' })
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="grid aspect-square w-full max-w-72 place-items-center rounded-2xl border border-garis bg-kertas p-3">
        {image ? (
          <img src={image} alt="Kode QR struk digital" className="size-full" style={{ imageRendering: 'pixelated' }} />
        ) : image === false ? (
          <p className="text-kecil text-cabai">Struk terlalu panjang untuk satu kode QR. Kirim lewat WhatsApp saja.</p>
        ) : (
          <p className="text-kecil text-abu">Membuat kode QR</p>
        )}
      </div>
      <p className="max-w-72 text-abu">Pembeli pindai dengan kamera HP, struk terbuka tanpa aplikasi.</p>
      <button type="button" className="btn btn-quiet min-h-10 px-3 text-kecil" onClick={copy}>
        <Copy size={16} aria-hidden="true" />
        Salin tautan
      </button>
    </div>
  )
}
