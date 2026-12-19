import { ArrowRight, Truck } from 'lucide-react'

export const NEW_ORIGIN = 'https://waraid.vercel.app'
export const isOldAddress = (hostname = window.location.hostname) => hostname === 'kasir-suara.vercel.app'

/**
 * Wara pindah alamat. Data di HP terikat alamat, jadi di alamat lama tampil
 * petunjuk memindahkan data sebelum membuka alamat baru.
 */
export function MovedNotice({ className = '' }) {
  if (!isOldAddress()) return null
  return (
    <div role="status" className={`flex flex-wrap items-start gap-3 rounded-xl bg-terpal-soft p-4 ring-1 ring-terpal/50 ${className}`}>
      <Truck size={22} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-bold">Wara sudah pindah ke waraid.vercel.app</p>
        <p className="text-kecil text-abu">
          Data di HP ini belum ikut pindah. Masuk ke akun supaya data tersimpan online, atau tekan Unduh cadangan di Pengaturan, lalu Pulihkan dari cadangan di alamat baru.
        </p>
      </div>
      <a className="btn btn-primary min-h-11" href={NEW_ORIGIN}>
        Buka alamat baru
        <ArrowRight size={18} aria-hidden="true" />
      </a>
    </div>
  )
}
