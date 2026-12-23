import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Smartphone } from 'lucide-react'
import '../landing.css'
import { WarungDemo } from '../components/landing/WarungDemo.jsx'
import { DayScene } from '../components/landing/DayScene.jsx'
import { OfflineDemo } from '../components/landing/OfflineDemo.jsx'
import { AndroidSection } from '../components/landing/AndroidSection.jsx'
import { useSeen } from '../components/landing/motion.js'

// Di dalam aplikasi Android sendiri tawaran unduh tidak perlu tampil.
const IN_APP = typeof window !== 'undefined' && Boolean(window.__WARA_APP__)

/** Penutup: pintu rolling yang tadi terbuka kini turun, ajakannya tertulis di pintu. */
function ClosingDoor() {
  const ref = useRef(null)
  const seen = useSeen(ref, 0.3)
  return (
    <section ref={ref} className="lp-tutup" data-turun={seen} aria-labelledby="judul-tutup">
      <div className="lp-pintu-tutup">
        <h2 id="judul-tutup" className="font-papan text-[2.25rem] leading-[1.05] text-balance md:text-[4rem]">
          Mulai catat jualan hari ini
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sedang text-white/90">Daftar pakai email, ketik kode yang dikirim, lalu atur nama warungmu. Kurang dari lima menit.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/daftar" className="btn btn-terpal min-h-14 px-8 text-sedang font-bold">
            Daftar gratis
          </Link>
          <Link to="/masuk" className="btn min-h-14 bg-rolling-dark px-8 text-sedang text-white ring-1 ring-white/40 hover:bg-tinta">
            Masuk
          </Link>
        </div>
        <span className="lp-gagang" aria-hidden="true" />
      </div>
    </section>
  )
}

/**
 * Halaman depan Wara untuk pengunjung yang belum masuk. Isinya sebuah warung
 * yang bisa dicoba, satu hari dari pagi sampai tutup, lalu ajakan mendaftar.
 */
export default function LandingPage() {
  useEffect(() => {
    document.title = 'Wara, kasir suara untuk warung'
  }, [])
  return (
    <div className="lp min-h-dvh bg-lantai text-tinta">
      <header className="lp-kepala bg-rolling text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-1 px-4 py-2.5 sm:gap-2 sm:px-5 md:px-8">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white">
            <img src="/icon.svg" alt="" className="size-7" />
          </span>
          <span className="ml-1 flex-1 font-papan text-[1.375rem]">Wara</span>
          <Link to="/masuk" className="btn min-h-11 px-2 whitespace-nowrap text-white hover:bg-white/15 sm:px-4">
            Masuk
          </Link>
          <Link to="/daftar" className="btn btn-terpal min-h-11 px-3 font-bold whitespace-nowrap sm:px-4">
            Daftar gratis
          </Link>
        </div>
        <div className="lp-terpal" aria-hidden="true" />
      </header>

      <main>
        <div className="bg-terpal">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-14 pb-14 md:px-8 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:pt-13 lg:pb-16">
            <div className="lg:pt-14">
              <h1 className="font-papan text-[2.5rem] leading-[1.04] text-balance text-rolling-dark sm:text-[3.25rem] lg:text-[3.75rem]">
                Jualan cukup diucapkan, catatannya rapi sendiri.
              </h1>
              <p className="mt-5 max-w-xl text-sedang">
                Wara adalah kasir untuk warung, kedai, dan pedagang keliling. Sebut pesanan seperti biasa ke pembeli, lalu struk, stok, utang, dan untung tercatat tanpa perlu mengetik.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link to="/daftar" className="btn btn-primary min-h-14 px-8 text-sedang font-bold">
                  Daftar gratis
                </Link>
                {!IN_APP && (
                  <a href="#android" className="btn min-h-14 px-4 text-sedang underline-offset-4 hover:underline">
                    <Smartphone size={20} aria-hidden="true" />
                    Aplikasi Android
                  </a>
                )}
              </div>
            </div>
            <WarungDemo />
          </div>
        </div>

        <DayScene />
        <OfflineDemo />
        {!IN_APP && <AndroidSection />}
        <ClosingDoor />
      </main>

      <footer className="bg-rolling-dark text-white/85">
        <p className="mx-auto max-w-6xl px-5 py-6 text-center text-kecil md:px-8">Wara dibuat untuk PADECO 2026 oleh Ihsan Bilhaq.</p>
      </footer>
    </div>
  )
}
