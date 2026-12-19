import { Link } from 'react-router-dom'
import { House, MessageSquareText, Wallet, FileBadge, MapPinned, Settings, ChevronRight, QrCode } from 'lucide-react'
import { useSettings } from '../hooks/useSettings.jsx'
import { showsSalesMap } from '../lib/business.js'

/** Menu tambahan dengan kotak besar, supaya navigasi bawah tetap lima tombol. */
export default function LainnyaPage() {
  const { settings } = useSettings()
  const items = [
    { to: '/beranda', icon: House, label: 'Beranda', hint: 'Ringkasan warung hari ini: omzet, target, utang, stok' },
    { to: '/asisten', icon: MessageSquareText, label: 'Tanya asisten', hint: 'Tanya omzet, stok, atau utang dengan suara' },
    { to: '/qr-menu', icon: QrCode, label: 'Menu pesan sendiri', hint: 'Kode QR supaya pembeli memesan dari HP-nya' },
    { to: '/kas', icon: Wallet, label: 'Buku kas', hint: 'Pengeluaran, laba bersih, target, tutup kasir' },
    { to: '/rapor', icon: FileBadge, label: 'Rapor usaha', hint: 'Laporan untuk pinjam modal ke bank atau koperasi' },
    ...(showsSalesMap(settings) ? [{ to: '/peta', icon: MapPinned, label: 'Peta jualan', hint: 'Tempat dan jam paling laku' }] : []),
    { to: '/pengaturan', icon: Settings, label: 'Pengaturan', hint: 'Profil usaha, huruf besar, printer, cadangan data' },
  ]
  return (
    <div className="mx-auto w-full max-w-2xl">
      <h1 className="text-judul font-bold">Menu lainnya</h1>
      <ul className="mt-5 flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.to}>
            <Link to={item.to} className="panel flex min-h-18 items-center gap-4 p-4 hover:ring-tepi">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-rolling-soft text-rolling">
                <item.icon size={24} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sedang font-bold">{item.label}</span>
                <span className="block text-abu">{item.hint}</span>
              </span>
              <ChevronRight size={22} className="text-abu" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
