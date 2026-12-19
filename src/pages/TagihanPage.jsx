import { useEffect, useMemo, useState } from 'react'
import { NotebookPen, ShieldCheck, TriangleAlert, Download, Wallet } from 'lucide-react'
import { decodeBill } from '../lib/billing.js'
import OnlineBill from './OnlineBill.jsx'
import { readQris } from '../lib/qris.js'
import { rupiah, formatDateShort } from '../lib/format.js'
import { useQrisImage } from '../components/QrisPay.jsx'

/**
 * Halaman tagihan untuk pelanggan, dibuka dari tautan WhatsApp. Isinya rincian
 * utang dan, bila warung memasang QRIS, kode QRIS dengan nominal sisa utang.
 */
function LegacyBill() {
  const [hash] = useState(() => window.location.hash)
  const bill = useMemo(() => decodeBill(hash.slice(1)), [hash])
  const qrisOk = useMemo(() => {
    if (!bill?.qris) return false
    try {
      readQris(bill.qris)
      return true
    } catch {
      return false
    }
  }, [bill])
  const { image } = useQrisImage(qrisOk ? bill.qris : null, bill?.total ?? 0)

  useEffect(() => {
    document.title = bill ? `Tagihan ${bill.storeName}` : 'Tagihan'
  }, [bill])

  if (!bill) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-lantai p-6">
        <div className="panel flex max-w-sm flex-col items-center gap-2 p-6 text-center">
          <NotebookPen size={32} className="text-abu" aria-hidden="true" />
          <h1 className="text-sedang font-bold">Tagihan tidak bisa dibuka</h1>
          <p className="text-abu">Tautannya terpotong. Minta penjual mengirim ulang tautan tagihannya.</p>
        </div>
      </main>
    )
  }

  const download = () => {
    const a = document.createElement('a')
    a.href = image
    a.download = `qris-${bill.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
    a.click()
  }

  return (
    <main className="min-h-dvh bg-lantai px-4 py-8">
      <div className="mx-auto flex max-w-sm flex-col gap-4">
        <header>
          <p className="text-kecil text-abu">Tagihan dari</p>
          <h1 className="text-judul font-bold">{bill.storeName}</h1>
          {bill.customer && <p className="text-abu">Untuk {bill.customer}</p>}
        </header>

        {bill.intact ? (
          <p className="flex items-center gap-2 text-kecil text-abu">
            <ShieldCheck size={18} className="text-rolling" aria-hidden="true" />
            Rincian ini utuh, sama seperti catatan di warung.
          </p>
        ) : (
          <p className="flex items-start gap-2 rounded-xl bg-cabai-soft p-3 text-kecil text-cabai" role="alert">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            Rincian ini tidak cocok dengan tanda ceknya. Mungkin tautannya diubah, jadi tanyakan dulu ke warung sebelum membayar.
          </p>
        )}

        <section className="panel p-4" aria-label="Rincian utang">
          <ul className="flex flex-col divide-y divide-garis">
            {bill.rows.map((row, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block text-kecil text-abu">{formatDateShort(row.createdAt)}</span>
                  <span className="block">{row.desc}</span>
                </span>
                <span className="font-semibold">{rupiah(row.amount)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-garis pt-3 text-sedang font-bold">
            <span>Total belum dibayar</span>
            <span className="text-cabai">{rupiah(bill.total)}</span>
          </p>
        </section>

        {qrisOk && image && bill.intact ? (
          <section className="panel flex flex-col items-center gap-3 p-4 text-center" aria-label="Bayar dengan QRIS">
            <h2 className="font-bold">Bayar langsung dengan QRIS</h2>
            <img src={image} alt={`QRIS ${rupiah(bill.total)}`} className="w-full max-w-64 rounded-xl bg-white p-1" style={{ imageRendering: 'pixelated' }} />
            <p className="text-sedang font-bold">{rupiah(bill.total)}</p>
            <ol className="flex flex-col gap-1 text-left text-kecil text-abu">
              <li>1. Simpan gambar QRIS ini ke galeri.</li>
              <li>2. Buka e-wallet atau m-banking, pilih Bayar atau Pindai.</li>
              <li>3. Pilih gambar dari galeri. Nominal sudah terisi.</li>
            </ol>
            <button type="button" className="btn btn-primary w-full" onClick={download}>
              <Download size={18} aria-hidden="true" />
              Simpan gambar QRIS
            </button>
            <p className="text-kecil text-abu">Setelah membayar, kabari warung lewat WhatsApp supaya utangmu dicatat lunas.</p>
          </section>
        ) : (
          <p className="flex items-start gap-2 rounded-xl bg-rolling-soft p-3 text-kecil">
            <Wallet size={18} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
            Pembayaran bisa langsung di warung.
          </p>
        )}
      </div>
    </main>
  )
}

/**
 * Tautan baru (?t=...) membuka tagihan online yang bisa dicicil. Tautan lama
 * (#...) tetap terbuka seperti dulu.
 */
export default function TagihanPage() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get('t'))
  return token ? <OnlineBill token={token} /> : <LegacyBill />
}
