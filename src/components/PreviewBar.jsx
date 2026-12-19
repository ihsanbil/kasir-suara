import { useEffect } from 'react'
import { ArrowLeft, Eye } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useCloud } from '../hooks/useCloud.js'

const LABELS = { '/menu': 'menu pesan sendiri', '/tagihan': 'tagihan', '/struk': 'struk digital' }

/** Alamat kembali dari ?kembali=, hanya jalur di dalam Wara sendiri. */
export function backPath(search) {
  const target = new URLSearchParams(search).get('kembali') ?? ''
  return /^\/(?!\/)[\w\-/]*$/.test(target) ? target : '/'
}

/**
 * Halaman pembeli (menu, tagihan, struk) yang dibuka di HP pemilik: tampilkan
 * pita di atas dengan tombol kembali ke Wara, supaya tidak buntu. Pembeli
 * yang membuka tautan di HP-nya sendiri tidak melihat pita ini.
 */
export function PreviewBar() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const cloud = useCloud()
  const fromApp = new URLSearchParams(search).has('kembali')
  // Mulai dari atas halaman, dan pulihkan judul tab saat kembali ke Wara.
  useEffect(() => {
    window.scrollTo(0, 0)
    return () => {
      document.title = 'Wara'
    }
  }, [])
  if (!fromApp && !cloud.user && !cloud.guest) return null
  return (
    <div className="sticky top-0 z-50 bg-tinta text-white print:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-2">
        <Eye size={18} className="shrink-0 text-terpal" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-kecil">Ini tampilan {LABELS[pathname] ?? 'pembeli'} seperti yang dilihat pembeli.</p>
        <button type="button" className="btn min-h-10 shrink-0 bg-white px-3 text-kecil text-tinta" onClick={() => navigate(backPath(search))}>
          <ArrowLeft size={16} aria-hidden="true" />
          Kembali ke Wara
        </button>
      </div>
    </div>
  )
}
