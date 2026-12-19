import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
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

export default function App() {
  const location = useLocation()
  // Struk digital dibuka oleh pembeli, jadi tampil tanpa menu kasir.
  if (location.pathname === '/struk') return <StrukDigitalPage />
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<KasirPage />} />
        <Route path="/asisten" element={<AsistenPage />} />
        <Route path="/produk" element={<ProdukPage />} />
        <Route path="/laporan" element={<LaporanPage />} />
        <Route path="/utang" element={<UtangPage />} />
        <Route path="/kas" element={<KasPage />} />
        <Route path="/rapor" element={<RaporPage />} />
        <Route path="/peta" element={<PetaPage />} />
        <Route path="/pengaturan" element={<PengaturanPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}
