import { useEffect, useRef, useState } from 'react'
import { Stethoscope, Square } from 'lucide-react'
import { isDesktopSiteOnTouch, isInAppBrowser, isMobileDevice } from '../hooks/micConflict.js'

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null

/** Arti tiap kode galat pengenal suara, dalam bahasa sehari-hari. */
const ERROR_HINTS = {
  'not-allowed': 'Izin mikrofon ditolak. Buka gembok di samping alamat situs, lalu izinkan Mikrofon.',
  'service-not-allowed': 'Layanan suara Google tidak diizinkan di browser ini. Buka di aplikasi Chrome.',
  'no-speech': 'Mikrofon terbuka tapi tidak ada suara yang sampai. Cek apakah aplikasi lain sedang memakai mikrofon.',
  'audio-capture': 'Mikrofon tidak bisa dibuka atau sedang dipakai aplikasi lain.',
  network: 'Layanan suara Google tidak bisa dihubungi. Cek internet, atau perbarui aplikasi Google di Play Store.',
  'language-not-supported': 'Bahasa Indonesia belum tersedia. Perbarui aplikasi Google dan unduh bahasa Indonesia di setelan suara Google.',
  aborted: 'Tes dihentikan.',
}

const now = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/**
 * Tes suara: menjalankan pengenal suara sekali dan mencatat setiap langkahnya,
 * supaya pemilik warung (atau yang membantunya) tahu di mana suara berhenti.
 */
export function SpeechTest() {
  const [log, setLog] = useState([])
  const [running, setRunning] = useState(false)
  const recRef = useRef(null)

  useEffect(() => () => recRef.current?.abort(), [])

  const add = (text, tone = 'abu') => setLog((items) => [...items, { at: now(), text, tone }])

  const env = () => {
    const lines = []
    lines.push(`Perangkat: ${isMobileDevice() ? 'HP atau tablet' : 'komputer'}`)
    if (isInAppBrowser()) lines.push('Dibuka di dalam aplikasi lain, bukan di Chrome')
    if (isDesktopSiteOnTouch()) lines.push('Mode Situs desktop di Chrome menyala')
    if (window.matchMedia?.('(display-mode: standalone)').matches) lines.push('Dibuka sebagai aplikasi terpasang')
    if (!window.isSecureContext) lines.push('Alamat tidak aman (bukan https)')
    return lines
  }

  const start = () => {
    setLog([])
    env().forEach((line) => add(line))
    if (!Recognition) {
      add('Browser ini tidak punya pengenal suara. Buka di aplikasi Chrome.', 'cabai')
      return
    }
    const rec = new Recognition()
    rec.lang = 'id-ID'
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 1
    let heard = false
    rec.onstart = () => add('Mulai mendengar. Silakan bicara.')
    rec.onaudiostart = () => add('Mikrofon terbuka')
    rec.onsoundstart = () => add('Ada bunyi masuk')
    rec.onspeechstart = () => add('Ada suara orang')
    rec.onresult = (event) => {
      const result = event.results[event.results.length - 1]
      if (result.isFinal) {
        heard = true
        add(`Terdengar: "${result[0].transcript}"`, 'rolling')
      }
    }
    rec.onnomatch = () => add('Ada suara, tapi tidak bisa diubah jadi kata.', 'cabai')
    rec.onerror = (event) => add(`Galat "${event.error}". ${ERROR_HINTS[event.error] ?? ''}`, 'cabai')
    rec.onend = () => {
      add(heard ? 'Selesai. Pengenal suara bekerja.' : 'Selesai tanpa kata yang terdengar.', heard ? 'rolling' : 'cabai')
      setRunning(false)
      recRef.current = null
    }
    recRef.current = rec
    setRunning(true)
    try {
      rec.start()
    } catch (err) {
      add(`Tidak bisa dimulai: ${err?.message ?? err}`, 'cabai')
      setRunning(false)
      recRef.current = null
    }
  }

  return (
    <div className="mt-4 border-t border-garis pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">Tes suara</p>
          <p className="text-kecil text-abu">Kalau mikrofon tidak mendengar, tekan ini lalu ucapkan "satu es teh". Catatannya menunjukkan di mana suara berhenti.</p>
        </div>
        {running ? (
          <button type="button" className="btn btn-quiet" onClick={() => recRef.current?.stop()}>
            <Square size={16} aria-hidden="true" /> Berhenti
          </button>
        ) : (
          <button type="button" className="btn btn-quiet" onClick={start}>
            <Stethoscope size={16} aria-hidden="true" /> Mulai tes
          </button>
        )}
      </div>
      {log.length > 0 && (
        <ol className="mt-3 flex flex-col gap-1 rounded-xl bg-lantai p-3 font-struk text-kecil" aria-live="polite">
          {log.map((item, i) => (
            <li key={i} className={item.tone === 'cabai' ? 'text-cabai' : item.tone === 'rolling' ? 'font-semibold text-rolling' : 'text-tinta'}>
              <span className="text-abu">{item.at}</span> {item.text}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
