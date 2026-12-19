import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useSettings } from './hooks/useSettings.jsx'
import { SetupWizard } from './components/SetupWizard.jsx'
import { OwnerGate } from './components/OwnerGate.jsx'
import { useRole } from './hooks/useRole.js'
import { isOwnerRoute } from './lib/roles.js'
import { useCloud } from './hooks/useCloud.js'
import LoginPage from './pages/LoginPage.jsx'
import LandingPage from './pages/LandingPage.jsx'
import BerandaPage from './pages/BerandaPage.jsx'
import TransaksiPage from './pages/TransaksiPage.jsx'
import StokMasukPage from './pages/StokMasukPage.jsx'
import PelangganPage from './pages/PelangganPage.jsx'
import SupplierPage from './pages/SupplierPage.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import { AppShell } from './components/AppShell.jsx'
import KasirPage from './pages/KasirPage.jsx'
import ProdukPage from './pages/ProdukPage.jsx'
import LaporanPage from './pages/LaporanPage.jsx'
import UtangPage from './pages/UtangPage.jsx'
import PengaturanPage from './pages/PengaturanPage.jsx'
import StrukDigitalPage from './pages/StrukDigitalPage.jsx'
import KasPage from './pages/KasPage.jsx'
import RaporPage from './pages/RaporPage.jsx'
import PetaPage from './pages/PetaPage.jsx'
import MenuPesanPage from './pages/MenuPesanPage.jsx'
import TagihanPage from './pages/TagihanPage.jsx'
import MenuQrPage from './pages/MenuQrPage.jsx'
import { PreviewBar } from './components/PreviewBar.jsx'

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
        <StrukDigitalPage />
      </>
    )
  // Menu pesan sendiri dan tagihan juga dibuka oleh pembeli di HP-nya.
  if (location.pathname === '/menu')
    return (
      <>
        <PreviewBar />
        <MenuPesanPage />
      </>
    )
  if (location.pathname === '/tagihan')
    return (
      <>
        <PreviewBar />
        <TagihanPage />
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
      {!settings.setupDone && <SetupWizard onNavigate={(to) => navigate(to, { replace: true })} />}
      <ErrorBoundary key={location.pathname}>
      {/* Mode kasir: halaman pemilik diganti layar PIN. */}
      {!isOwner && isOwnerRoute(location.pathname) ? (
        <OwnerGate />
      ) : (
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
      )}
      </ErrorBoundary>
    </AppShell>
  )
}
