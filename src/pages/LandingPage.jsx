import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloudCheck, Download, FileDown, Mic, Moon, PackageCheck, QrCode, ShieldCheck, Smartphone, Sun, Sunrise, Sunset, WifiOff } from 'lucide-react'

/** Satu hari di warung, urut dari pagi sampai tutup: inilah yang dikerjakan Wara. */
const DAY = [
  { time: '06.00', icon: Sunrise, title: 'Pulang kulakan', text: 'Foto nota dari grosir. Barang, harga modal, dan stoknya masuk sendiri.' },
  { time: '12.00', icon: Sun, title: 'Jam ramai', text: 'Sebut pesanan pembeli. Struk jadi, kembalian dihitung, total dibacakan.' },
  { time: '17.00', icon: Sunset, title: 'Tagih yang ngutang', text: 'Satu ketukan membuka WhatsApp pelanggan, lengkap dengan tautan bayar QRIS.' },
  { time: '21.00', icon: Moon, title: 'Tutup warung', text: 'Hitung laci, lihat untung hari ini, dan rapor usaha siap untuk pengajuan KUR.' },
]

const FACTS = [
  [WifiOff, 'Tetap jalan tanpa internet'],
  [CloudCheck, 'Data tersimpan di akunmu, bisa dibuka di HP lain'],
  [QrCode, 'Gratis, tanpa langganan dan tanpa alat tambahan'],
]

/** Baris struk yang "tercetak" satu per satu setelah ucapan selesai. */
const LINES = [
  ['Kopi', 2, 4000],
  ['Gorengan', 3, 1000],
  ['Es teh', 1, 3000],
]
/** APK disajikan dari situs ini sendiri (public/unduh), jadi bisa diunduh siapa saja. */
const APK = { href: '/unduh/Wara-0.1.12.apk', version: '0.1.12', size: '20 MB' }
const INSTALL = [
  [FileDown, 'Unduh, lalu buka file Wara dari notifikasi atau folder Unduhan.'],
  [ShieldCheck, 'Kalau diminta, izinkan browser memasang aplikasi dari sumber tidak dikenal.'],
  [PackageCheck, 'Ketuk Pasang. Kalau Play Protect bertanya, pilih tetap pasang.'],
]
// Di dalam aplikasi Android sendiri tawaran unduh tidak perlu tampil.
const IN_APP = typeof window !== 'undefined' && Boolean(window.__WARA_APP__)

const SPOKEN = '"Kopi dua, gorengan tiga, es teh satu"'
const rp = (n) => `Rp${n.toLocaleString('id-ID')}`

function useReducedMotion() {
  const [reduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  return reduced
}

/** Peragaan di bagian atas: ucapan diketik, lalu struk tercetak baris demi baris. */
function VoiceReceipt() {
  const reduced = useReducedMotion()
  const [typed, setTyped] = useState(reduced ? SPOKEN.length : 0)
  const shown = typed >= SPOKEN.length
  const [lines, setLines] = useState(reduced ? LINES.length : 0)
  useEffect(() => {
    if (reduced || shown) return undefined
    const t = setTimeout(() => setTyped((n) => n + 1), 45)
    return () => clearTimeout(t)
  }, [typed, shown, reduced])
  useEffect(() => {
    if (!shown || lines >= LINES.length) return undefined
    const t = setTimeout(() => setLines((n) => n + 1), 380)
    return () => clearTimeout(t)
  }, [shown, lines])
  const total = LINES.slice(0, lines).reduce((s, [, q, p]) => s + q * p, 0)
  const done = lines >= LINES.length

  return (
    <figure className="relative mx-auto w-full max-w-sm" aria-label="Contoh: pesanan yang diucapkan langsung jadi struk">
      <div className="flex items-start gap-3">
        <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-terpal text-tinta">
          {!shown && <span className="absolute inset-0 rounded-full bg-terpal [animation:dengar_1.4s_ease-out_infinite]" aria-hidden="true" />}
          <Mic size={22} className="relative" aria-hidden="true" />
        </span>
        <p className="min-h-12 rounded-2xl rounded-tl-sm bg-white/12 px-4 py-3 text-sedang font-semibold text-white">
          {SPOKEN.slice(0, typed)}
          {!shown && <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 animate-pulse bg-terpal" aria-hidden="true" />}
        </p>
      </div>
      <div className="struk-wrap mt-4">
      <div className="struk px-5">
        <p className="text-center font-bold">Warung Bu Sri</p>
        <p className="text-center text-kecil text-abu">Struk belanja</p>
        <div className="mt-3 border-t border-dashed border-garis pt-3 text-kecil">
          {LINES.slice(0, lines).map(([name, qty, price]) => (
            <p key={name} className="flex justify-between gap-3 [animation:struk-masuk_400ms_ease-out]">
              <span>
                {qty} x {name}
              </span>
              <span>{rp(qty * price)}</span>
            </p>
          ))}
          {lines === 0 && <p className="text-abu">Menunggu pesanan</p>}
        </div>
        <p className="mt-3 flex justify-between border-t border-dashed border-garis pt-3 font-bold">
          <span>Total</span>
          <span className={done ? 'text-rolling' : ''}>{rp(total)}</span>
        </p>
      </div>
      </div>
    </figure>
  )
}

/**
 * Halaman depan Wara untuk pengunjung yang belum masuk: apa itu Wara, apa
 * yang dikerjakannya dalam sehari di warung, lalu tombol Daftar dan Masuk.
 */
export default function LandingPage() {
  useEffect(() => {
    document.title = 'Wara, kasir suara untuk warung'
  }, [])
  return (
    <div className="min-h-dvh bg-lantai text-tinta">
      {/* Terpal: ciri warung, garis hijau putih di atas halaman. */}
      <header className="bg-rolling text-white">
        <div className="terpal" aria-hidden="true" />
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4 md:px-8">
          <span className="grid size-10 place-items-center rounded-xl bg-white">
            <img src="/icon.svg" alt="" className="size-7" />
          </span>
          <span className="flex-1 text-xl font-bold">Wara</span>
          <Link to="/masuk" className="btn min-h-11 bg-white/10 px-4 text-white hover:bg-white/20">
            Masuk
          </Link>
        </div>
        <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-6 pb-14 md:grid-cols-[1.1fr_1fr] md:items-center md:px-8 md:pt-10 md:pb-20">
          <div>
            <h1 className="text-[2.25rem] leading-[1.1] font-extrabold tracking-tight md:text-[3.25rem]">Jualan cukup diucapkan, catatannya rapi sendiri.</h1>
            <p className="mt-5 max-w-xl text-sedang text-white/85">
              Wara adalah kasir untuk warung, kedai, dan pedagang keliling. Sebut pesanan seperti biasa ke pembeli, lalu struk, stok, utang, dan untung tercatat tanpa perlu mengetik.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/daftar" className="btn min-h-14 bg-terpal px-7 text-sedang font-bold text-tinta hover:brightness-95">
                Daftar gratis
              </Link>
              <Link to="/masuk" className="btn min-h-14 bg-white/10 px-7 text-sedang text-white ring-1 ring-white/30 hover:bg-white/20">
                Sudah punya akun? Masuk
              </Link>
            </div>
            {!IN_APP && (
              <a href="#android" className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-white/85 underline-offset-4 hover:text-white hover:underline">
                <Smartphone size={18} aria-hidden="true" />
                Ada juga aplikasi Android
              </a>
            )}
          </div>
          <VoiceReceipt />
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20" aria-labelledby="judul-sehari">
          <h2 id="judul-sehari" className="text-judul font-bold">Sehari di warung bersama Wara</h2>
          <p className="mt-2 max-w-2xl text-sedang text-abu">Dari pulang kulakan sampai tutup laci, ini yang dibantu Wara.</p>
          <ol className="mt-8 grid gap-4 md:grid-cols-4">
            {DAY.map((item) => (
              <li key={item.time} className="relative rounded-2xl bg-kertas p-5 ring-1 ring-garis">
                <div className="flex items-center gap-2 text-rolling">
                  <item.icon size={20} aria-hidden="true" />
                  <span className="font-struk font-bold">{item.time}</span>
                </div>
                <h3 className="mt-3 text-sedang font-bold">{item.title}</h3>
                <p className="mt-1 text-abu">{item.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-kertas" aria-label="Kenapa Wara">
          <ul className="mx-auto grid max-w-6xl gap-5 px-5 py-10 sm:grid-cols-3 md:px-8">
            {FACTS.map(([Icon, text]) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-rolling-soft text-rolling">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span className="font-semibold">{text}</span>
              </li>
            ))}
          </ul>
        </section>

        {!IN_APP && (
          <section id="android" className="mx-auto max-w-6xl scroll-mt-6 px-5 pt-14 md:px-8 md:pt-20" aria-labelledby="judul-android">
            <div className="grid gap-8 rounded-3xl bg-rolling p-6 text-white md:grid-cols-[1fr_1.1fr] md:items-center md:p-10">
              <div>
                <span className="grid size-12 place-items-center rounded-2xl bg-white/12">
                  <Smartphone size={24} aria-hidden="true" />
                </span>
                <h2 id="judul-android" className="mt-4 text-judul font-bold">Wara untuk Android</h2>
                <p className="mt-2 max-w-md text-sedang text-white/85">QRIS masuk langsung dikonfirmasi dari notifikasi, lalu Wara mengucapkan nama dan nominalnya.</p>
                <a href={APK.href} download className="btn mt-6 min-h-14 w-full bg-terpal px-7 text-sedang font-bold text-tinta hover:brightness-95 sm:w-auto">
                  <Download size={22} aria-hidden="true" />
                  Unduh APK
                </a>
                <p className="mt-2 text-kecil text-white/70">
                  Versi {APK.version}, {APK.size}, Android 7 ke atas
                </p>
              </div>
              <ol className="grid gap-3">
                {INSTALL.map(([Icon, text], i) => (
                  <li key={text} className="flex items-start gap-3 rounded-2xl bg-white/8 p-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/12">
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-kecil font-semibold text-terpal">Langkah {i + 1}</span>
                      <span className="block text-white/90">{text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        <section className="mx-auto max-w-3xl px-5 py-16 text-center md:py-20">
          <h2 className="text-judul font-bold">Mulai catat jualan hari ini</h2>
          <p className="mx-auto mt-2 max-w-xl text-sedang text-abu">Daftar pakai email, ketik kode yang dikirim, lalu atur nama warungmu. Kurang dari lima menit.</p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/daftar" className="btn btn-primary min-h-14 px-8 text-sedang">
              Daftar gratis
            </Link>
            <Link to="/masuk" className="btn btn-quiet min-h-14 px-8 text-sedang">
              Masuk
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-garis">
        <p className="mx-auto max-w-6xl px-5 py-6 text-center text-kecil text-abu md:px-8">Wara dibuat untuk PADECO 2026 oleh Ihsan Bilhaq.</p>
      </footer>
    </div>
  )
}
