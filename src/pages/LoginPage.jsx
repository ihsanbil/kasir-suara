import { ArrowRight, BookOpenCheck, CloudCheck, Mic } from 'lucide-react'
import { AuthForm } from '../components/AuthForm.jsx'
import { setGuest } from '../services/cloud.js'

/** Sapaan menurut jam di HP, supaya layar pertama terasa seperti disapa orang. */
export function greeting(date = new Date()) {
  const h = date.getHours()
  if (h < 11) return 'Selamat pagi'
  if (h < 15) return 'Selamat siang'
  if (h < 18) return 'Selamat sore'
  return 'Selamat malam'
}

const POINTS = [
  [Mic, 'Cukup ngomong, jualan langsung tercatat'],
  [BookOpenCheck, 'Utang tercatat rapi, tagih lewat WhatsApp'],
  [CloudCheck, 'Data aman dan bisa dibuka di HP lain'],
]

/**
 * Layar pertama Wara: masuk atau daftar akun pemilik supaya data toko
 * tersimpan online dan bisa dibuka di HP lain. Juri atau orang yang hanya
 * ingin mencoba bisa masuk tanpa akun; datanya lalu hanya ada di HP itu.
 */
export default function LoginPage() {
  return (
    <main className="min-h-dvh bg-lantai md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="relative overflow-hidden bg-rolling px-6 pt-8 pb-10 text-white md:flex md:flex-col md:justify-center md:px-12 md:py-12">
        <span className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-terpal/25" aria-hidden="true" />
        <span className="pointer-events-none absolute -bottom-24 -left-10 size-64 rounded-full bg-white/5" aria-hidden="true" />
        <div className="relative mx-auto w-full max-w-md muncul">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-white shadow-sm">
              <img src="/icon.svg" alt="" className="size-9" />
            </span>
            <span className="text-2xl font-bold tracking-tight">Wara</span>
          </div>
          <h1 className="mt-6 text-judul leading-tight font-bold">{greeting()}!</h1>
          <p className="mt-2 text-sedang text-white/85">Wara bantu catat jualan warungmu. Tinggal ngomong, nggak perlu ketik.</p>

          <div className="mt-6 rounded-2xl bg-white p-4 text-tinta shadow-lg muncul [animation-delay:120ms]" aria-hidden="true">
            <div className="flex items-center gap-3">
              <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-terpal text-tinta">
                <span className="absolute inset-0 rounded-full bg-terpal [animation:dengar_1.6s_ease-out_infinite]" />
                <Mic size={18} className="relative" />
              </span>
              <p className="rounded-2xl rounded-tl-sm bg-lantai px-3 py-2 font-semibold">"Kopi dua, gorengan tiga"</p>
            </div>
            <div className="mt-3 space-y-1 border-t border-dashed border-garis pt-3 text-kecil">
              <p className="flex justify-between"><span>Kopi x2</span><span>Rp8.000</span></p>
              <p className="flex justify-between"><span>Gorengan x3</span><span>Rp3.000</span></p>
              <p className="flex justify-between pt-1 text-isi font-bold"><span>Total</span><span className="text-rolling">Rp11.000</span></p>
            </div>
          </div>

          <ul className="mt-6 hidden space-y-3 md:block">
            {POINTS.map(([Icon, text]) => (
              <li key={text} className="flex items-center gap-3 text-white/90">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10">
                  <Icon size={18} aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="relative -mt-5 rounded-t-3xl bg-lantai px-5 pt-6 pb-10 md:mt-0 md:flex md:flex-col md:justify-center md:rounded-none md:px-12">
        <div className="mx-auto w-full max-w-md muncul [animation-delay:200ms]">
          <div className="panel p-5">
            <AuthForm large initialMode="daftar" />
          </div>
          <button type="button" className="btn btn-quiet mt-4 min-h-14 w-full text-sedang" onClick={() => setGuest(true)}>
            Lihat-lihat dulu tanpa akun
            <ArrowRight size={20} aria-hidden="true" />
          </button>
          <p className="mt-2 text-center text-kecil text-abu">Tanpa akun, data cuma disimpan di HP ini. Akun bisa dibuat kapan saja di Pengaturan.</p>
        </div>
      </section>
    </main>
  )
}
