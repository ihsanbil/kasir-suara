import { useEffect, useState } from 'react'
import { MonitorSmartphone, X } from 'lucide-react'
import { isDesktopSiteOnTouch } from '../hooks/micConflict.js'

const KEY = 'kasir-suara-situs-desktop-ditutup'

/**
 * Pemberitahuan untuk tablet yang membuka aplikasi dengan "Situs desktop":
 * tampilan jadi terlalu lebar dan terpotong. Langkahnya ditulis sesuai menu Chrome.
 */
export function DesktopSiteHint() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const check = () => {
      let dismissed = false
      try {
        dismissed = sessionStorage.getItem(KEY) === '1'
      } catch {
        /* tidak apa-apa */
      }
      setShow(!dismissed && isDesktopSiteOnTouch())
    }
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  if (!show) return null
  const close = () => {
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* tidak apa-apa */
    }
    setShow(false)
  }
  return (
    <div className="mx-4 mt-4 flex items-start gap-3 rounded-2xl bg-terpal-soft px-4 py-3 lg:hidden print:hidden" role="status">
      <MonitorSmartphone size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-kecil">
        <strong>Tampilan terpotong?</strong> Chrome sedang memakai mode Situs desktop. Tekan titik tiga di pojok kanan atas Chrome, lalu matikan <strong>Situs desktop</strong>.
      </p>
      <button type="button" className="icon-btn -mt-1 -mr-2" aria-label="Tutup pemberitahuan" onClick={close}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
