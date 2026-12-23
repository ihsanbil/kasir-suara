import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { CircleCheck, CircleAlert, X } from 'lucide-react'

const ToastContext = createContext(() => {})

/**
 * Notifikasi singkat di bawah layar. Bisa membawa satu tombol aksi,
 * misalnya "Urungkan" setelah barang dari suara langsung masuk struk.
 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null)
  const timer = useRef(null)

  const show = useCallback((message, { tone = 'success', action, duration = 3500 } = {}) => {
    clearTimeout(timer.current)
    setToast({ message, tone, action, key: Date.now() })
    timer.current = setTimeout(() => setToast(null), duration)
  }, [])

  const dismiss = () => setToast(null)
  const Icon = toast?.tone === 'error' ? CircleAlert : CircleCheck

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.key} className={`toast toast-${toast.tone}`}>
            <Icon size={18} aria-hidden="true" />
            <span className="flex-1">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  toast.action.onClick()
                  dismiss()
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button type="button" className="toast-close" onClick={dismiss} aria-label="Tutup notifikasi">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
