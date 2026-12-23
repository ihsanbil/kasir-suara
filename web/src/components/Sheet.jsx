import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'

/**
 * Lembar dialog. Di HP muncul dari bawah, di layar lebar di tengah.
 * Memakai elemen <dialog> bawaan, sehingga fokus keyboard terkunci di dalam
 * dan tombol Esc otomatis menutup.
 */
export function Sheet({ open, onClose, title, description, children, footer, closeOnBackdrop = true }) {
  const ref = useRef(null)
  // Id unik, karena lembar bisa bertumpuk (misalnya Struk QR di atas Transaksi tersimpan).
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // Klik di area gelap di luar lembar menutup dialog.
        if (closeOnBackdrop && e.target === ref.current) onClose()
      }}
      aria-labelledby={titleId}
    >
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <header className="flex items-start gap-3 border-b border-garis bg-kertas px-5 pt-5 pb-4">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-sedang font-bold">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-kecil text-abu">{description}</p>}
            </div>
            <button type="button" className="icon-btn -mt-2 -mr-2" onClick={onClose} aria-label="Tutup">
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <footer className="border-t border-garis bg-kertas px-5 py-3">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}
