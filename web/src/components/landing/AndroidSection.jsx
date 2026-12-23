import { useRef, useState } from 'react'
import { Download, Volume2 } from 'lucide-react'
import { speak } from '../../hooks/speak.js'
import { useSeen } from './motion.js'

/** APK disajikan dari situs ini sendiri (public/unduh), jadi bisa diunduh siapa saja. */
const APK = { href: '/unduh/Wara-0.1.12.apk', version: '0.1.12', size: '20 MB' }
const INSTALL = [
  'Unduh, lalu buka file Wara dari notifikasi atau folder Unduhan.',
  'Kalau diminta, izinkan browser memasang aplikasi dari sumber tidak dikenal.',
  'Ketuk Pasang. Kalau Play Protect bertanya, pilih tetap pasang.',
]
/** Sama dengan kalimat bawaan aplikasi Android (PaymentText.kt). */
const SPOKEN = 'Alhamdulillah, dua puluh lima ribu rupiah dari Budi sudah masuk.'

export function AndroidSection() {
  const phoneRef = useRef(null)
  const seen = useSeen(phoneRef)
  const [plays, setPlays] = useState(0)
  const listen = () => {
    setPlays((n) => n + 1)
    speak(SPOKEN)
  }
  return (
    <section id="android" className="scroll-mt-20 overflow-hidden bg-rolling-soft" aria-labelledby="judul-android">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-[1.15fr_1fr] md:items-center md:px-8 md:py-24">
        <div>
          <h2 id="judul-android" className="lp-judul">
            QRIS masuk, HP yang bilang
          </h2>
          <p className="mt-4 max-w-lg text-sedang text-abu">
            Aplikasi Wara untuk Android mengonfirmasi QRIS langsung dari notifikasi, lalu mengucapkan nama dan nominalnya. Tanganmu tetap melayani pembeli.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <a href={APK.href} download className="btn btn-primary min-h-14 px-7 text-sedang font-bold">
              <Download size={22} aria-hidden="true" />
              Unduh APK
            </a>
            <button type="button" onClick={listen} className="btn btn-quiet min-h-14 px-7 text-sedang">
              <Volume2 size={22} aria-hidden="true" />
              Dengar contohnya
            </button>
          </div>
          <p className="mt-3 text-kecil text-abu">
            Versi {APK.version}, {APK.size}, Android 7 ke atas
          </p>
          <h3 className="mt-9 text-sedang font-bold">Cara memasang</h3>
          <ol className="lp-langkah mt-4">
            {INSTALL.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ol>
        </div>

        <div ref={phoneRef} className="lp-android" aria-hidden="true">
          <p className="font-papan text-[3.25rem] leading-none">12.04</p>
          <p className="mt-1 text-white/85">Jam ramai</p>
          {seen && (
            <div key={plays} className="lp-notif">
              <img src="/icon.svg" alt="" className="size-10 rounded-xl" />
              <span className="min-w-0">
                <span className="block font-bold">QRIS masuk Rp25.000</span>
                <span className="block text-kecil text-abu">dari Budi, lewat notifikasi pembayaran</span>
              </span>
            </div>
          )}
          <div key={`suara-${plays}`} className="lp-suara" data-jalan={seen}>
            {[0.4, 0.7, 1, 0.6, 0.9, 0.5, 0.8, 0.45, 0.65].map((h, i) => (
              <span key={i} style={{ '--h': h, '--i': i }} />
            ))}
          </div>
          <p className="text-center text-sedang font-semibold">“{SPOKEN}”</p>
        </div>
      </div>
    </section>
  )
}
