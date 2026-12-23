import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useSettings } from '../hooks/useSettings.jsx'
import { showsSalesMap } from '../lib/business.js'

/**
 * Lima menu utama mengikuti siklus data: Beranda, Kasir, Transaksi, Data master,
 * Laporan. Halaman di dalam Transaksi, Data master, dan Laporan tampil sebagai
 * tab. Alamat lamanya tetap sama.
 */
export function sectionTabs(settings) {
  return {
    transaksi: [
      { to: '/transaksi', label: 'Penjualan' },
      { to: '/utang', label: 'Utang' },
      { to: '/stok-masuk', label: 'Stok masuk' },
      { to: '/kas', label: 'Buku kas' },
    ],
    master: [
      { to: '/produk', label: 'Produk' },
      { to: '/pelanggan', label: 'Pelanggan' },
      { to: '/supplier', label: 'Supplier' },
      { to: '/qr-menu', label: 'Menu pesan sendiri' },
    ],
    laporan: [
      { to: '/laporan', label: 'Laporan' },
      { to: '/rapor', label: 'Rapor usaha' },
      ...(showsSalesMap(settings) ? [{ to: '/peta', label: 'Peta jualan' }] : []),
    ],
  }
}

const SECTION_OF = {
  '/transaksi': 'transaksi',
  '/utang': 'transaksi',
  '/stok-masuk': 'transaksi',
  '/kas': 'transaksi',
  '/produk': 'master',
  '/pelanggan': 'master',
  '/supplier': 'master',
  '/qr-menu': 'master',
  '/laporan': 'laporan',
  '/rapor': 'laporan',
  '/peta': 'laporan',
}

/** Bagian menu utama untuk sebuah alamat, misalnya /kas termasuk Beranda. */
export const sectionOf = (path) => SECTION_OF[path] ?? null

export function SectionTabs() {
  const { pathname } = useLocation()
  const { settings } = useSettings()
  const section = sectionOf(pathname)
  const navRef = useRef(null)
  // Di HP tab yang aktif bisa berada di luar layar: geser supaya terlihat.
  useEffect(() => {
    const active = navRef.current?.querySelector('[aria-current="page"]')
    active?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [pathname])
  if (!section) return null
  const tabs = sectionTabs(settings)[section]
  return (
    <nav ref={navRef} aria-label="Bagian" className="mx-auto mb-5 w-full max-w-7xl overflow-x-auto [scrollbar-width:none] print:hidden">
      <div className="flex w-max gap-1 rounded-2xl bg-kertas p-1 ring-1 ring-garis">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end
            className={({ isActive }) =>
              `flex min-h-11 items-center rounded-xl px-4 font-semibold whitespace-nowrap transition-colors ${isActive ? 'bg-rolling text-white' : 'text-abu hover:bg-lantai hover:text-tinta'}`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
