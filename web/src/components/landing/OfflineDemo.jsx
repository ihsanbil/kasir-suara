import { useState } from 'react'
import { CloudCheck, Plus, Smartphone, Wifi, WifiOff } from 'lucide-react'
import { rupiah } from '../../lib/format.js'

const START = [
  { id: 3, total: 14000, synced: true },
  { id: 2, total: 9000, synced: true },
  { id: 1, total: 21000, synced: true },
]
const AMOUNTS = [6000, 18000, 11000, 25000, 7500]
const VISIBLE = 5

/** Pengunjung mematikan internet, mencatat jualan, lalu melihat struknya tetap aman. */
export function OfflineDemo() {
  const [online, setOnline] = useState(true)
  const [receipts, setReceipts] = useState(START)
  const waiting = receipts.filter((r) => !r.synced).length

  const toggle = () => {
    if (!online) setReceipts((list) => list.map((r) => ({ ...r, synced: true })))
    setOnline(!online)
  }
  const sell = () => {
    setReceipts((list) => {
      const id = list[0].id + 1
      return [{ id, total: AMOUNTS[id % AMOUNTS.length], synced: online }, ...list].slice(0, VISIBLE)
    })
  }

  return (
    <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2 md:items-center md:gap-16 md:px-8 md:py-28" aria-labelledby="judul-offline">
      <div>
        <h2 id="judul-offline" className="lp-judul">
          Sinyal hilang, warung tetap jalan
        </h2>
        <p className="mt-4 max-w-lg text-sedang text-abu">
          Coba matikan internetnya, lalu catat jualan. Struknya tersimpan di HP, dan masuk ke akunmu begitu sinyal kembali.
        </p>
        <p className="mt-4 max-w-lg text-abu">Tanpa internet, pesanan dimasukkan lewat tombol barang karena pengenalan suara butuh sinyal.</p>
        <p className="mt-6 max-w-lg border-l-4 border-terpal pl-4 text-sedang font-semibold">
          Gratis, tanpa langganan dan tanpa alat tambahan. Ganti HP pun datanya ikut, cukup masuk dengan akun yang sama.
        </p>
      </div>

      <div className="lp-hp" data-online={online}>
        <button type="button" role="switch" aria-checked={online} onClick={toggle} className="lp-saklar">
          {online ? <Wifi size={24} aria-hidden="true" /> : <WifiOff size={24} aria-hidden="true" />}
          <span className="flex-1 text-left text-sedang font-bold">Internet</span>
          <span className="lp-tuas" aria-hidden="true" />
        </button>
        <p className="mt-4 min-h-6 px-1 font-semibold" role="status">
          {online ? 'Semua struk sudah ada di akunmu.' : waiting ? `${waiting} struk aman di HP, menunggu sinyal.` : 'Internet mati. Silakan tetap jualan.'}
        </p>
        <ul className="mt-3 h-75 overflow-hidden">
          {receipts.map((r, i) => (
            <li key={r.id} className="lp-catatan">
              <span className="font-struk">Struk {String(r.id).padStart(3, '0')}</span>
              <span className="flex-1 text-right font-struk font-bold">{rupiah(r.total)}</span>
              <span className="lp-simpan" data-synced={r.synced} style={{ transitionDelay: `${i * 90}ms` }}>
                {r.synced ? <CloudCheck size={18} aria-hidden="true" /> : <Smartphone size={18} aria-hidden="true" />}
                {r.synced ? 'Di akun' : 'Di HP'}
              </span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={sell} className="btn btn-primary mt-3 min-h-14 w-full text-sedang">
          <Plus size={22} aria-hidden="true" />
          Catat satu jualan
        </button>
      </div>
    </section>
  )
}
