import { useEffect } from 'react'
import { DesktopSiteHint } from './DesktopSiteHint.jsx'
import { NavLink, Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { MessageSquareText, ChartColumn, NotebookPen, Package, ReceiptText, Settings, WifiOff, Wallet, FileBadge, MapPinned, LayoutGrid, QrCode, LockKeyhole, LockKeyholeOpen, PanelLeftClose, PanelLeftOpen, LogIn } from 'lucide-react'
import { db } from '../db/database.js'
import { isLowStock } from '../services/products.js'
import { groupDebts } from '../services/debts.js'
import { useOnline } from '../hooks/useOnline.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { formatDateLong } from '../lib/format.js'
import { startTracking, stopTracking } from '../services/location.js'
import { showsSalesMap } from '../lib/business.js'
import { NotificationBell } from './NotificationBell.jsx'
import { useRole, lockOwner } from '../hooks/useRole.js'
import { useCloud } from '../hooks/useCloud.js'
import { isOwnerRoute } from '../lib/roles.js'
import { ProfileMenu } from './ProfileMenu.jsx'
import { AuthNotice } from './AuthNotice.jsx'
import { MovedNotice } from './MovedNotice.jsx'
import { greeting } from '../lib/greeting.js'
import { setGuest } from '../services/cloud.js'

/**
 * Kerangka halaman: kepala, navigasi bawah di HP, dan rel samping di layar lebar.
 * Navigasi menampilkan lencana jumlah stok menipis dan pelanggan yang berutang.
 */
export function AppShell({ children }) {
  const online = useOnline()
  const { settings, update } = useSettings()
  const { pinSet, isOwner } = useRole()
  const cloud = useCloud()
  // Menu samping di layar lebar bisa diciutkan jadi ikon saja; pilihan diingat di perangkat ini.
  const slim = Boolean(settings.sidebarCollapsed)
  const toggleSidebar = () => update('sidebarCollapsed', !slim)
  // Pedagang keliling: pantau lokasi selama aplikasi terbuka, hanya bila dinyalakan.
  useEffect(() => {
    if (!settings.trackLocation) return undefined
    startTracking()
    return stopTracking
  }, [settings.trackLocation])
  const lowStock = useLiveQuery(async () => (await db.products.toArray()).filter(isLowStock).length, [], 0)
  const debtors = useLiveQuery(
    async () => groupDebts(await db.transactions.where('status').equals('utang').toArray()).length,
    [],
    0,
  )

  const nav = [
    { to: '/', label: 'Kasir', icon: ReceiptText, end: true },
    { to: '/asisten', label: 'Asisten', icon: MessageSquareText, desktopOnly: true },
    { to: '/produk', label: 'Produk', icon: Package, badge: lowStock, badgeLabel: 'produk stoknya menipis' },
    { to: '/utang', label: 'Utang', icon: NotebookPen, badge: debtors, badgeLabel: 'pelanggan berutang' },
    { to: '/laporan', label: 'Laporan', icon: ChartColumn },
    { to: '/qr-menu', label: 'Menu pesan sendiri', icon: QrCode, desktopOnly: true },
    { to: '/kas', label: 'Buku kas', icon: Wallet, desktopOnly: true },
    { to: '/rapor', label: 'Rapor usaha', icon: FileBadge, desktopOnly: true },
    ...(showsSalesMap(settings) ? [{ to: '/peta', label: 'Peta jualan', icon: MapPinned, desktopOnly: true }] : []),
    { to: '/pengaturan', label: 'Pengaturan', icon: Settings, desktopOnly: true },
    // Di HP, menu tambahan dikumpulkan di satu halaman supaya navigasi bawah tetap lima tombol.
    { to: '/lainnya', label: 'Lainnya', icon: LayoutGrid, mobileOnly: true },
  ]
  // Mode kasir: menu pemilik disembunyikan, diganti satu tombol untuk membuka dengan PIN.
  const allowed = isOwner ? nav : [...nav.filter((item) => !isOwnerRoute(item.to) && item.to !== '/lainnya'), { to: '/pengaturan', label: 'Pemilik', icon: LockKeyhole }]
  const mobileNav = allowed.filter((item) => !item.desktopOnly || item.label === 'Pemilik')
  const desktopNav = allowed.filter((item) => !item.mobileOnly)

  return (
    <div className={`min-h-dvh lg:grid print:block ${slim ? 'lg:grid-cols-[84px_1fr]' : 'lg:grid-cols-[232px_1fr]'}`}>
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-kertas focus:px-4 focus:py-2">
        Lompat ke konten
      </a>

      {/* Rel samping, hanya di layar lebar */}
      <aside className={`sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-rolling py-6 [scrollbar-width:none] text-white lg:flex print:hidden ${slim ? 'px-3' : 'px-4'}`}>
        {slim ? (
          <img src="/icon.svg" alt={settings.storeName} className="mx-auto size-11" />
        ) : (
          <Brand storeName={settings.storeName} />
        )}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-expanded={!slim}
          aria-label={slim ? 'Tampilkan nama menu' : 'Sembunyikan nama menu'}
          title={slim ? 'Tampilkan nama menu' : 'Sembunyikan nama menu'}
          className={`mt-5 flex min-h-11 items-center gap-3 rounded-xl bg-white/10 font-semibold text-white hover:bg-white/20 ${slim ? 'justify-center' : 'px-3'}`}
        >
          {slim ? <PanelLeftOpen size={20} aria-hidden="true" /> : <PanelLeftClose size={20} aria-hidden="true" />}
          {!slim && <span className="text-kecil whitespace-nowrap">Sembunyikan menu</span>}
        </button>
        <nav className="mt-4 flex flex-col gap-1" aria-label="Menu utama">
          {desktopNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={slim ? item.label : undefined}
              aria-label={slim ? item.label : undefined}
              className={({ isActive }) =>
                `relative flex min-h-11 items-center gap-3 rounded-xl font-semibold transition-colors ${slim ? 'justify-center' : 'px-3'} ${
                  isActive ? 'bg-white text-rolling' : 'text-white/85 hover:bg-white/10'
                }`
              }
            >
              <item.icon size={20} aria-hidden="true" />
              {!slim && <span className="flex-1">{item.label}</span>}
              {slim ? (
                item.badge > 0 && (
                  <span className="absolute -top-1 -right-1">
                    <Badge count={item.badge} label={item.badgeLabel} />
                  </span>
                )
              ) : (
                <Badge count={item.badge} label={item.badgeLabel} />
              )}
            </NavLink>
          ))}
        </nav>
        {!slim && <p className="mt-auto pt-4 text-kecil text-white/70">{cloud.user ? 'Data tersimpan di akun dan di perangkat ini.' : 'Data tersimpan di perangkat ini.'}</p>}
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-3 bg-rolling px-4 py-3 text-white lg:hidden print:hidden">
          <Brand storeName={settings.storeName} compact />
          {!online && <OfflinePill />}
          {pinSet && !isOwner && <RoleButton isOwner={false} dark />}
          <NotificationBell dark />
          {cloud.guest && !cloud.user && isOwner && <LoginButton dark />}
          <ProfileMenu dark />
        </header>
        <header className="sticky top-0 z-20 hidden items-center gap-4 border-b border-garis bg-lantai/90 px-8 py-3 backdrop-blur lg:flex print:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">
              {greeting()}
              {settings.ownerName?.trim() ? `, ${settings.ownerName.trim().split(/\s+/)[0]}` : ''}
            </p>
            <p className="text-kecil text-abu">{formatDateLong(new Date())}</p>
          </div>
          {!online && <OfflinePill dark />}
          {pinSet && !isOwner && <RoleButton isOwner={false} />}
          <NotificationBell />
          {cloud.guest && !cloud.user && isOwner && <LoginButton />}
          <ProfileMenu />
        </header>

        <DesktopSiteHint />
        <AuthNotice className="mx-4 mt-3 lg:mx-8" />
        <MovedNotice className="mx-4 mt-3 lg:mx-8" />
        {cloud.conflict && isOwner && (
          <div className="mx-4 mt-3 rounded-xl bg-terpal-soft px-4 py-3 text-kecil lg:mx-8" role="alert">
            Data di akun dan di HP ini sama-sama berubah.{' '}
            <Link to="/pengaturan#akun" className="font-semibold underline">
              Pilih data yang dipakai
            </Link>
          </div>
        )}
        <main id="konten" className="min-w-0 flex-1 px-4 pt-4 pb-28 lg:px-8 lg:pb-10 print:p-0">
          {children}
        </main>

        {/* Navigasi bawah, hanya di HP */}
        <nav
          style={{ gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))` }}
          className="fixed inset-x-0 bottom-0 z-30 grid border-t border-garis bg-kertas pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
          aria-label="Menu utama"
        >
          {mobileNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.75rem] font-semibold ${
                  isActive ? 'text-rolling' : 'text-abu'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`flex h-8 w-14 items-center justify-center rounded-full ${isActive ? 'bg-rolling-soft' : ''}`}>
                    <item.icon size={20} aria-hidden="true" />
                  </span>
                  {item.label}
                  {item.badge > 0 && (
                    <span className="absolute top-1.5 left-1/2 ml-2.5">
                      <Badge count={item.badge} label={item.badgeLabel} />
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

/** Pemilik yang sedang terbuka bisa mengunci kembali ke mode kasir; kasir melihat labelnya. */
function RoleButton({ isOwner, dark = false }) {
  if (!isOwner) {
    return (
      <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-kecil font-semibold ${dark ? 'bg-white/15 text-white' : 'bg-lantai text-tinta'}`}>
        <LockKeyhole size={14} aria-hidden="true" />
        Mode kasir
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={lockOwner}
      className={`flex min-h-10 items-center gap-1.5 rounded-full px-3 text-kecil font-semibold ${dark ? 'bg-white/15 text-white' : 'bg-kertas text-tinta ring-1 ring-garis'}`}
    >
      <LockKeyholeOpen size={16} aria-hidden="true" />
      {dark ? 'Kunci' : 'Kunci ke mode kasir'}
    </button>
  )
}

/** Mode tamu: jalan pintas kembali ke layar masuk atau daftar. */
function LoginButton({ dark = false }) {
  return (
    <button
      type="button"
      onClick={() => setGuest(false)}
      className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-kecil font-semibold ${dark ? 'bg-white text-rolling' : 'bg-rolling text-white'}`}
    >
      <LogIn size={16} aria-hidden="true" />
      {dark ? 'Masuk' : 'Masuk atau daftar'}
    </button>
  )
}

function Brand({ storeName, compact = false }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 ${compact ? 'flex-1' : ''}`}>
      <img src="/icon.svg" alt="" className={compact ? 'size-9' : 'size-11'} />
      <div className="min-w-0">
        <p className="truncate font-bold leading-tight">{storeName}</p>
        <p className="text-kecil text-white/75">Wara</p>
      </div>
    </div>
  )
}

function Badge({ count, label }) {
  if (!count) return null
  return (
    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-cabai px-1.5 text-[0.7rem] leading-5 font-bold text-white">
      {count}
      <span className="sr-only"> {label}</span>
    </span>
  )
}

function OfflinePill({ dark = false }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-kecil font-semibold ${
        dark ? 'bg-tinta text-white' : 'bg-white/15 text-white'
      }`}
    >
      <WifiOff size={14} aria-hidden="true" />
      Offline
    </span>
  )
}
