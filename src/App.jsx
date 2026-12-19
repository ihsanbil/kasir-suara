import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/database.js'
import { useSettings } from './hooks/useSettings.jsx'
import WelcomePage from './pages/WelcomePage.jsx'
import LainnyaPage from './pages/LainnyaPage.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import { AppShell } from './components/AppShell.jsx'
import KasirPage from './pages/KasirPage.jsx'
import ProdukPage from './pages/ProdukPage.jsx'
import LaporanPage from './pages/LaporanPage.jsx'
import UtangPage from './pages/UtangPage.jsx'
import PengaturanPage from './pages/PengaturanPage.jsx'
import AsistenPage from './pages/AsistenPage.jsx'
import StrukDigitalPage from './pages/StrukDigitalPage.jsx'
import KasPage from './pages/KasPage.jsx'
import RaporPage from './pages/RaporPage.jsx'
import PetaPage from './pages/PetaPage.jsx'
import MenuPesanPage from './pages/MenuPesanPage.jsx'
import TagihanPage from './pages/TagihanPage.jsx'
import MenuQrPage from './pages/MenuQrPage.jsx'

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const { settings, ready } = useSettings()
  const productCount = useLiveQuery(() => db.products.count(), [])
  // Struk digital dibuka oleh pembeli, jadi tampil tanpa menu kasir.
  if (location.pathname === '/struk') return <StrukDigitalPage />
  // Menu pesan sendiri dan tagihan juga dibuka oleh pembeli di HP-nya.
  if (location.pathname === '/menu') return <MenuPesanPage />
  if (location.pathname === '/tagihan') return <TagihanPage />
  if (!ready || productCount === undefined) return null
  // Pengguna baru (belum kenalan dan belum punya barang) disambut tiga langkah singkat.
  if (!settings.onboarded && productCount === 0) return <WelcomePage onDone={(to) => navigate(to, { replace: true })} />
  return (
    <AppShell>
      <ErrorBoundary key={location.pathname}>
      <Routes>
        <Route path="/" element={<KasirPage />} />
        <Route path="/asisten" element={<AsistenPage />} />
        <Route path="/produk" element={<ProdukPage />} />
        <Route path="/laporan" element={<LaporanPage />} />
        <Route path="/utang" element={<UtangPage />} />
        <Route path="/kas" element={<KasPage />} />
        <Route path="/rapor" element={<RaporPage />} />
        <Route path="/peta" element={<PetaPage />} />
        <Route path="/lainnya" element={<LainnyaPage />} />
        <Route path="/qr-menu" element={<MenuQrPage />} />
        <Route path="/pengaturan" element={<PengaturanPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </ErrorBoundary>
    </AppShell>
  )
}
