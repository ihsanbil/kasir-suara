import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { Minus, Plus, ShoppingBag, ScanLine, TriangleAlert, Pencil } from 'lucide-react'
import { decodeMenu, encodeOrder } from '../lib/selfOrder.js'
import { rupiah } from '../lib/format.js'

/**
 * Halaman menu untuk pembeli. Dibuka dari kode QR yang ditempel di warung.
 * Pembeli memilih pesanan di HP-nya sendiri, lalu menunjukkan kode QR pesanan
 * ke kasir. Tidak perlu memasang aplikasi atau mendaftar.
 */
export default function MenuPesanPage() {
  const [hash] = useState(() => window.location.hash)
  const menu = useMemo(() => decodeMenu(hash.slice(1)), [hash])
  const [qty, setQty] = useState({})
  const [name, setName] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [image, setImage] = useState(null)

  useEffect(() => {
    document.title = menu ? `Menu ${menu.storeName}` : 'Menu warung'
  }, [menu])

  const lines = useMemo(
    () => (menu ? menu.items.filter((i) => qty[i.id] > 0).map((i) => ({ id: i.id, qty: qty[i.id], price: i.price, name: i.name })) : []),
    [menu, qty],
  )
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0)
  const count = lines.reduce((s, l) => s + l.qty, 0)

  useEffect(() => {
    if (!showCode || lines.length === 0) return
    QRCode.toDataURL(encodeOrder(lines, name), { errorCorrectionLevel: 'M', margin: 2, width: 640 }).then(setImage)
  }, [showCode, lines, name])

  if (!menu) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-lantai p-6">
        <div className="panel flex max-w-sm flex-col items-center gap-2 p-6 text-center">
          <ShoppingBag size={32} className="text-abu" aria-hidden="true" />
          <h1 className="text-sedang font-bold">Menu tidak bisa dibuka</h1>
          <p className="text-abu">Kode QR-nya terpotong atau sudah lama. Minta penjual menunjukkan kode QR menu yang baru.</p>
        </div>
      </main>
    )
  }

  const change = (id, delta) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(99, (q[id] || 0) + delta)) }))
  const groups = [...new Set(menu.items.map((i) => i.category))].map((cat) => ({ cat, items: menu.items.filter((i) => i.category === cat) }))

  if (showCode && lines.length > 0) {
    return (
      <main className="min-h-dvh bg-rolling px-5 py-8 text-white">
        <div className="mx-auto flex max-w-sm flex-col items-center gap-4 text-center">
          <ScanLine size={28} aria-hidden="true" />
          <h1 className="text-judul font-bold">Tunjukkan ke kasir</h1>
          <p className="text-white/85">Kasir memindai kode ini, lalu pesananmu langsung masuk struk.</p>
          <div className="rounded-3xl bg-white p-3">
            {image ? <img src={image} alt="Kode QR pesanan" className="size-72" style={{ imageRendering: 'pixelated' }} /> : <span className="block size-72" />}
          </div>
          <div className="w-full rounded-2xl bg-white/10 p-4 text-left">
            {name && <p className="mb-2 font-semibold">Atas nama {name}</p>}
            <ul className="flex flex-col gap-1 text-kecil">
              {lines.map((l) => (
                <li key={l.id} className="flex justify-between gap-3">
                  <span>
                    {l.qty} x {l.name}
                  </span>
                  <span>{rupiah(l.price * l.qty)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t border-white/20 pt-2 font-bold">
              <span>Perkiraan total</span>
              <span>{rupiah(total)}</span>
            </p>
          </div>
          <p className="text-kecil text-white/75">Harga akhir mengikuti kasir. Bayar di kasir seperti biasa.</p>
          <button type="button" className="btn btn-quiet w-full" onClick={() => setShowCode(false)}>
            <Pencil size={18} aria-hidden="true" />
            Ubah pesanan
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-dvh bg-lantai pb-36">
      <header className="bg-rolling px-5 pt-8 pb-6 text-white">
        <div className="mx-auto max-w-lg">
          <p className="text-kecil text-white/75">Pesan sendiri di</p>
          <h1 className="text-judul font-bold">{menu.storeName}</h1>
          <p className="mt-1 text-white/85">Pilih pesanan, lalu tunjukkan kodenya ke kasir. Tidak perlu daftar atau pasang aplikasi.</p>
        </div>
      </header>
      <div className="mx-auto flex max-w-lg flex-col gap-5 px-4 pt-5">
        {!menu.intact && (
          <p className="flex items-start gap-2 rounded-xl bg-cabai-soft p-3 text-kecil text-cabai" role="alert">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            Menu ini tidak cocok dengan tanda ceknya, mungkin tautannya diubah. Harga akhir tetap mengikuti kasir.
          </p>
        )}
        {groups.map((group) => (
          <section key={group.cat} aria-label={group.cat}>
            <h2 className="mb-2 text-kecil font-bold tracking-wide text-abu uppercase">{group.cat}</h2>
            <ul className="panel divide-y divide-garis">
              {group.items.map((item) => {
                const n = qty[item.id] || 0
                return (
                  <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{item.name}</span>
                      <span className="text-rolling">{rupiah(item.price)}</span>
                    </span>
                    {n > 0 ? (
                      <span className="flex items-center gap-1">
                        <button type="button" className="icon-btn bg-lantai" onClick={() => change(item.id, -1)} aria-label={`Kurangi ${item.name}`}>
                          <Minus size={18} aria-hidden="true" />
                        </button>
                        <span className="w-8 text-center text-sedang font-bold" aria-live="polite">
                          {n}
                        </span>
                        <button type="button" className="icon-btn bg-rolling text-white" onClick={() => change(item.id, 1)} aria-label={`Tambah ${item.name}`}>
                          <Plus size={18} aria-hidden="true" />
                        </button>
                      </span>
                    ) : (
                      <button type="button" className="btn btn-quiet min-h-11 px-4" onClick={() => change(item.id, 1)} aria-label={`Pesan ${item.name}`}>
                        <Plus size={18} aria-hidden="true" />
                        Pesan
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Nama kamu (boleh dikosongkan)</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Supaya kasir bisa memanggil" maxLength={24} />
        </label>
      </div>

      <div className="fixed inset-x-0 bottom-0 border-t border-garis bg-kertas/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <span className="min-w-0 flex-1">
            <span className="block text-kecil text-abu">{count > 0 ? `${count} barang` : 'Belum ada pesanan'}</span>
            <span className="block text-sedang font-bold">{rupiah(total)}</span>
          </span>
          <button type="button" className="btn btn-primary" disabled={count === 0} onClick={() => setShowCode(true)}>
            <ScanLine size={18} aria-hidden="true" />
            Selesai pesan
          </button>
        </div>
      </div>
    </main>
  )
}
