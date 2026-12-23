/** Komponen kecil yang dipakai di banyak halaman. */
import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'

export function Field({ label, hint, children, className = '' }) {
  const id = useId()
  const hintId = `${id}-hint`
  // Anak pertama (input) diberi id dan aria-describedby lewat render prop.
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children({ id, 'aria-describedby': hint ? hintId : undefined })}
      {hint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  )
}

/** Pengatur jumlah: kurang, angka, tambah. */
export function Stepper({ value, onChange, label, min = 0, step = 1 }) {
  const set = (next) => onChange(Math.max(min, Math.round(next * 100) / 100))
  return (
    <div className="inline-flex items-center rounded-xl bg-lantai ring-1 ring-garis" role="group" aria-label={`Jumlah ${label}`}>
      <button type="button" className="icon-btn size-10" onClick={() => set(value - step)} aria-label={`Kurangi ${label}`}>
        <Minus size={16} aria-hidden="true" />
      </button>
      <input
        type="number"
        inputMode="decimal"
        className="w-11 bg-transparent text-center font-semibold [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
        value={value}
        min={min}
        step="any"
        onChange={(e) => set(Number(e.target.value) || 0)}
        aria-label={`Jumlah ${label}`}
      />
      <button type="button" className="icon-btn size-10" onClick={() => set(value + step)} aria-label={`Tambah ${label}`}>
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

/** Pilihan bersegmen yang bisa dipakai pembaca layar (tombol dengan aria-pressed). */
export function Segmented({ options, value, onChange, label, className = '' }) {
  return (
    <div className={`segmented ${className}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Keadaan kosong yang memberi arah, bukan sekadar "tidak ada data". */
export function EmptyState({ icon: Icon, title, children, actions }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {Icon && (
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-rolling-soft text-rolling">
          <Icon size={26} aria-hidden="true" />
        </div>
      )}
      <h3 className="text-sedang font-bold">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-abu">{children}</p>}
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}

/** Input uang: hanya angka, ditampilkan dengan pemisah ribuan. */
export function MoneyInput({ value, onChange, ...props }) {
  const display = value ? new Intl.NumberFormat('id-ID').format(value) : ''
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-abu">Rp</span>
      <input
        {...props}
        type="text"
        inputMode="numeric"
        className="input pl-10 font-semibold"
        value={display}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)}
      />
    </div>
  )
}
