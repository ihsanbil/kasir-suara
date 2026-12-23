import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import QRCode from 'qrcode'
import { Link } from 'react-router-dom'
import { Printer, Eye, ScanLine, Smartphone, ShoppingBag } from 'lucide-react'
import { db } from '../db/database.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { menuProducts, menuUrl, MAX_MENU_ITEMS } from '../lib/selfOrder.js'
import { EmptyState } from '../components/ui.jsx'
import { publicOrigin } from '../lib/publicOrigin.js'

/**
 * Kode QR menu untuk ditempel di warung. Pembeli memindai, memilih pesanan di
 * HP-nya, lalu kasir memindai kode pesanan dari HP pembeli.
 */
export default function MenuQrPage() {
  const { settings } = useSettings()
  const products = useLiveQuery(() => db.products.toArray(), [])
  const [image, setImage] = useState(null)
  const url = useMemo(() => (products ? menuUrl(products, settings.storeName, publicOrigin()) : ''), [products, settings.storeName])
  const count = products ? menuProducts(products).length : 0
  const total = products ? products.filter((p) => !p.isIngredient && p.price > 0).length : 0

  useEffect(() => {
    if (!url || count === 0) return
    QRCode.toDataURL(url, { errorCorrectionLevel: 'L', margin: 2, width: 900 }).then(setImage)
  }, [url, count])

  if (!products) return null

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="print:hidden">
        <h1 className="text-judul font-bold">Menu pesan sendiri</h1>
        <p className="text-abu">
          Tempel kode QR ini di warung. Pembeli memilih pesanan di HP-nya, lalu kasir tinggal memindai kode pesanan pembeli dari halaman Kasir.
        </p>
      </div>

      {count === 0 ? (
        <div className="panel mt-5">
          <EmptyState icon={ShoppingBag} title="Belum ada barang untuk menu">
            Tambahkan barang jual di halaman Produk dulu.
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="panel mt-5 flex flex-col items-center gap-4 p-6 text-center print:mt-0 print:shadow-none print:ring-0" aria-label="Poster menu">
            <p className="text-kecil font-semibold tracking-wide text-rolling uppercase">Pesan sendiri dari HP-mu</p>
            <h2 className="text-besar font-bold">{settings.storeName}</h2>
            {image ? <img src={image} alt="Kode QR menu warung" className="w-full max-w-80" style={{ imageRendering: 'pixelated' }} /> : <span className="block aspect-square w-full max-w-80 rounded-xl bg-lantai" />}
            <ol className="grid w-full gap-3 text-left sm:grid-cols-3">
              {[
                [Smartphone, 'Pindai kode ini dengan kamera HP'],
                [ShoppingBag, 'Pilih pesanan, tidak perlu daftar'],
                [ScanLine, 'Tunjukkan kode pesanan ke kasir'],
              ].map(([Icon, text], i) => (
                <li key={text} className="flex items-center gap-3 rounded-xl bg-lantai p-3 text-kecil">
                  <Icon size={20} className="shrink-0 text-rolling" aria-hidden="true" />
                  <span>
                    <span className="font-bold">{i + 1}.</span> {text}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          {total > MAX_MENU_ITEMS && (
            <p className="mt-3 text-kecil text-abu print:hidden">Menu memuat {MAX_MENU_ITEMS} barang pertama supaya kodenya tetap mudah dipindai.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-3 print:hidden">
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              <Printer size={18} aria-hidden="true" />
              Cetak poster
            </button>
            <Link className="btn btn-quiet" to={`/menu?kembali=/qr-menu${new URL(url).hash}`}>
              <Eye size={18} aria-hidden="true" />
              Coba sebagai pembeli
            </Link>
          </div>
          <p className="mt-3 text-kecil text-abu print:hidden">Harga ikut kasir. Cetak ulang kalau barang berubah.</p>
        </>
      )}
    </div>
  )
}
