import { CircleCheck, TriangleAlert, X } from 'lucide-react'
import { useCloud } from '../hooks/useCloud.js'
import { dismissAuthNotice } from '../services/cloud.js'

/** Hasil tautan dari email (aktif atau kedaluwarsa), tampil sekali di atas layar. */
export function AuthNotice({ className = '' }) {
  const { authNotice } = useCloud()
  if (!authNotice) return null
  const ok = authNotice.tone === 'ok'
  const Icon = ok ? CircleCheck : TriangleAlert
  return (
    <div role="status" className={`flex items-start gap-3 rounded-xl p-3 muncul ${ok ? 'bg-rolling-soft' : 'bg-cabai-soft text-cabai'} ${className}`}>
      <Icon size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 font-semibold">{authNotice.text}</p>
      <button type="button" className="icon-btn -my-1 size-9" onClick={dismissAuthNotice} aria-label="Tutup pesan">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
