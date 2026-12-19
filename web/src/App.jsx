import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useSettings } from './hooks/useSettings.jsx'
import { OwnerGate } from './components/OwnerGate.jsx'
import { useRole } from './hooks/useRole.js'
import { isOwnerRoute } from './lib/roles.js'
import { useCloud } from './hooks/useCloud.js'
import LoginPage from './pages/LoginPage.jsx'
import LandingPage from './pages/LandingPage.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import { AppShell } from './components/AppShell.jsx'
import { PreviewBar } from './components/PreviewBar.jsx'

// Halaman dimuat saat dibuka supaya aplikasi terbuka cepat di HP murah.
const SetupWizard = lazy(() => import('./components/SetupWizard.jsx').then((m) => ({ default: m.SetupWizard })))
const BerandaPage = lazy(() => import('./pages/BerandaPage.jsx'))
const TransaksiPage = lazy(() => import('./pages/TransaksiPage.jsx'))
const StokMasukPage = lazy(() => import('./pages/StokMasukPage.jsx'))
const PelangganPage = lazy(() => import('./pages/PelangganPage.jsx'))
const SupplierPage = lazy(() => import('./pages/SupplierPage.jsx'))
const KasirPage = lazy(() => import('./pages/KasirPage.jsx'))
const ProdukPage = lazy(() => import('./pages/ProdukPage.jsx'))
const LaporanPage = lazy(() => import('./pages/LaporanPage.jsx'))
const UtangPage = lazy(() => import('./pages/UtangPage.jsx'))
const PengaturanPage = lazy(() => import('./pages/PengaturanPage.jsx'))
const StrukDigitalPage = lazy(() => import('./pages/StrukDigitalPage.jsx'))
const KasPage = lazy(() => import('./pages/KasPage.jsx'))
const RaporPage = lazy(() => import('./pages/RaporPage.jsx'))
const PetaPage = lazy(() => import('./pages/PetaPage.jsx'))
const MenuPesanPage = lazy(() => import('./pages/MenuPesanPage.jsx'))
const TagihanPage = lazy(() => import('./pages/TagihanPage.jsx'))
const MenuQrPage = lazy(() => import('./pages/MenuQrPage.jsx'))

/** Penanda singkat selagi halaman dimuat. */
function PageLoading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Memuat halaman">
      <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-garis border-t-rolling" />
    </div>
  )
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const { settings, ready } = useSettings()
  const { isOwner } = useRole()
  const cloud = useCloud()
  // Struk digital dibuka oleh pembeli, jadi tampil tanpa menu kasir.
  if (location.pathname === '/struk')
    return (
      <>
        <PreviewBar />
        <Suspense fallback={<PageLoading />}>
          <StrukDigitalPage />
        </Suspense>
      </>
    )
  // Menu pesan sendiri dan tagihan juga dibuka oleh pembeli di HP-nya.
  if (location.pathname === '/menu')
    return (
      <>
        <PreviewBar />
        <Suspense fallback={<PageLoading />}>
          <MenuPesanPage />
        </Suspense>
      </>
    )
  if (location.pathname === '/tagihan')
    return (
      <>
        <PreviewBar />
        <Suspense fallback={<PageLoading />}>
          <TagihanPage />
        </Suspense>
      </>
    )
  if (!ready || !cloud.authReady) return null
  // Belum masuk: halaman depan, lalu Masuk atau Daftar. Wara hanya dipakai dengan akun.
  if (!cloud.user) {
    if (location.pathname === '/masuk') return <LoginPage initialMode="masuk" />
    if (location.pathname === '/daftar') return <LoginPage initialMode="daftar" />
    return <LandingPage />
  }
  return (
    <AppShell>
      {/* Saat pertama dibuka, jendela pengaturan awal muncul di atas kasir. */}
      {!settings.setupDone && (
        <Suspense fallback={null}>
          <SetupWizard onNavigate={(to) => navigate(to, { replace: true })} />
        </Suspense>
      )}
      <ErrorBoundary key={location.pathname}>
      {/* Mode kasir: halaman pemilik diganti layar PIN. */}
      {!isOwner && isOwnerRoute(location.pathname) ? (
        <OwnerGate />
      ) : (
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<KasirPage />} />
        <Route path="/beranda" element={<BerandaPage />} />
        <Route path="/transaksi" element={<TransaksiPage />} />
        <Route path="/stok-masuk" element={<StokMasukPage />} />
        <Route path="/pelanggan" element={<PelangganPage />} />
        <Route path="/supplier" element={<SupplierPage />} />
        {/* Alamat lama: Asisten kini di Kasir, menu Lainnya kini di Beranda. */}
        <Route path="/asisten" element={<Navigate to="/" replace />} />
        <Route path="/produk" element={<ProdukPage />} />
        <Route path="/laporan" element={<LaporanPage />} />
        <Route path="/utang" element={<UtangPage />} />
        <Route path="/kas" element={<KasPage />} />
        <Route path="/rapor" element={<RaporPage />} />
        <Route path="/peta" element={<PetaPage />} />
        <Route path="/lainnya" element={<Navigate to="/beranda" replace />} />
        <Route path="/qr-menu" element={<MenuQrPage />} />
        <Route path="/pengaturan" element={<PengaturanPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      )}
      </ErrorBoundary>
    </AppShell>
  )
}
