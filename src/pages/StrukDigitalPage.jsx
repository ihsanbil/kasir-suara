import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, TriangleAlert, ReceiptText, Download } from 'lucide-react'
import { Struk } from '../components/Struk.jsx'
import { decodeReceipt } from '../lib/digitalReceipt.js'

/**
 * Halaman yang dibuka pembeli setelah memindai kode QR struk.
 * Tidak memakai kerangka aplikasi kasir, karena pembeli bukan pemilik warung,
 * dan tidak membaca database: seluruh isi struk ada di tautan itu sendiri.
 */
export default function StrukDigitalPage() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const receipt = useMemo(() => decodeReceipt(hash.slice(1)), [hash])
  useEffect(() => {
    document.title = receipt ? `Struk ${receipt.storeName}` : 'Struk digital'
  }, [receipt])

  return (
    <main className="min-h-dvh bg-lantai px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto flex max-w-sm flex-col gap-4">
        {!receipt ? (
          <div className="panel flex flex-col items-center gap-2 p-6 text-center">
            <ReceiptText size={32} className="text-abu" aria-hidden="true" />
            <h1 className="text-sedang font-bold">Struk tidak bisa dibaca</h1>
            <p className="text-abu">Tautannya terpotong atau rusak. Minta penjual menampilkan kode QR-nya lagi.</p>
          </div>
        ) : (
          <>
            <h1 className="sr-only">Struk digital {receipt.storeName}</h1>
            {receipt.intact ? (
              <p className="flex items-center gap-2 text-kecil text-abu">
                <ShieldCheck size={18} className="text-rolling" aria-hidden="true" />
                Isi struk utuh, sama seperti saat dibuat di kasir.
              </p>
            ) : (
              <p className="flex items-start gap-2 rounded-xl bg-cabai-soft p-3 text-kecil text-cabai" role="alert">
                <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                Isi struk ini tidak cocok dengan tanda ceknya. Mungkin tautannya diubah, jadi tanyakan ke penjual.
              </p>
            )}
            {receipt.status === 'batal' && (
              <p className="rounded-xl bg-cabai-soft p-3 text-center font-semibold text-cabai">Transaksi ini sudah dibatalkan.</p>
            )}
            <Struk
              mode="final"
              storeName={receipt.storeName}
              transaction={receipt}
              total={receipt.total}
              lines={receipt.items.map((item, i) => ({ ...item, productId: i }))}
            />
            <button type="button" className="btn btn-quiet print:hidden" onClick={() => window.print()}>
              <Download size={18} aria-hidden="true" />
              Simpan sebagai PDF
            </button>
            <p className="text-center text-kecil text-abu print:hidden">
              Struk ini tersimpan di tautannya sendiri, tidak di server mana pun. Dibuat dengan{' '}
              <Link to="/" className="font-semibold text-rolling underline">
                Kasir Suara
              </Link>
              .
            </p>
          </>
        )}
      </div>
    </main>
  )
}
