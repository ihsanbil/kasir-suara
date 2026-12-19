import { Routes, Route, Navigate } from 'react-router-dom'
import { AppShell } from './components/AppShell.jsx'
import KasirPage from './pages/KasirPage.jsx'
import ProdukPage from './pages/ProdukPage.jsx'
import LaporanPage from './pages/LaporanPage.jsx'
import UtangPage from './pages/UtangPage.jsx'
import PengaturanPage from './pages/PengaturanPage.jsx'
import AsistenPage from './pages/AsistenPage.jsx'

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<KasirPage />} />
        <Route path="/asisten" element={<AsistenPage />} />
        <Route path="/produk" element={<ProdukPage />} />
        <Route path="/laporan" element={<LaporanPage />} />
        <Route path="/utang" element={<UtangPage />} />
        <Route path="/pengaturan" element={<PengaturanPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}
