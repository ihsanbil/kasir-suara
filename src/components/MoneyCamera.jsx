import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, RotateCcw, GraduationCap, Check, CameraOff } from 'lucide-react'
import { extractFeatures, classifyNote, createNoteCounter, averageFeatures, isConfident, DEFAULT_PROFILES, NOTE_VALUES } from '../lib/moneyVision.js'
import { rupiah } from '../lib/format.js'
import { terbilangRupiah } from '../lib/terbilang.js'
import { speak } from '../hooks/speak.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { Segmented } from './ui.jsx'

const SAMPLE_W = 96
const SAMPLE_H = 48

/**
 * Kamera penghitung uang. Arahkan uang kertas ke kotak di tengah layar;
 * setiap lembar yang dikenali diucapkan, dijumlahkan, dan kembaliannya dihitung.
 * Membantu kasir tunanetra atau kasir yang sedang sibuk.
 */
export function MoneyCamera({ total, onUse }) {
  const { settings, update } = useSettings()
  const video = useRef(null)
  const canvas = useRef(null)
  const [mode, setMode] = useState('hitung')
  const [status, setStatus] = useState('starting')
  const [notes, setNotes] = useState([])
  const [live, setLive] = useState(null)
  const [teachValue, setTeachValue] = useState(50000)
  const [teaching, setTeaching] = useState(false)
  const latest = useRef(null)
  const taughtSamples = useRef([])

  const taught = useMemo(() => settings.moneyProfiles ?? {}, [settings.moneyProfiles])
  const profiles = useMemo(() => ({ ...DEFAULT_PROFILES, ...taught }), [taught])
  const sum = notes.reduce((s, n) => s + n, 0)
  const sumRef = useRef(0)
  sumRef.current = sum

  // Buka kamera belakang.
  useEffect(() => {
    let stream
    let cancelled = false
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 640 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        video.current.srcObject = s
        return video.current.play().then(() => setStatus('ready'))
      })
      .catch(() => setStatus('denied'))
    if (!navigator.mediaDevices?.getUserMedia) setStatus('denied')
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  // Baca potongan tengah gambar empat kali per detik.
  useEffect(() => {
    if (status !== 'ready') return undefined
    const counter = createNoteCounter({ stableFrames: 3 })
    const ctx = canvas.current.getContext('2d', { willReadFrequently: true })
    const timer = setInterval(() => {
      const v = video.current
      if (!v?.videoWidth) return
      // Kotak panduan: 70% lebar, rasio uang kertas sekitar 2:1.
      const w = v.videoWidth * 0.7
      const h = w / 2
      ctx.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, SAMPLE_W, SAMPLE_H)
      const features = extractFeatures(ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data)
      latest.current = features
      const result = classifyNote(features, profiles)
      setLive(isConfident(result) ? result.value : null)
      if (mode !== 'hitung') return
      const counted = counter(result)
      if (counted) {
        setNotes((list) => [...list, counted])
        const newSum = sumRef.current + counted
        const parts = [`${terbilangRupiah(counted)}`, `jumlah ${terbilangRupiah(newSum)}`]
        if (total && newSum >= total) parts.push(newSum === total ? 'uang pas' : `kembalian ${terbilangRupiah(newSum - total)}`)
        speak(parts.join(', '))
      }
    }, 250)
    return () => clearInterval(timer)
  }, [status, profiles, mode, total])

  const teach = () => {
    setTeaching(true)
    taughtSamples.current = []
    let taken = 0
    const grab = setInterval(() => {
      if (latest.current) taughtSamples.current.push(latest.current)
      taken += 1
      if (taken >= 8) {
        clearInterval(grab)
        const profile = averageFeatures(taughtSamples.current)
        update('moneyProfiles', { ...taught, [teachValue]: profile })
        setTeaching(false)
        speak(`Warna ${terbilangRupiah(teachValue)} tersimpan`)
      }
    }, 200)
  }

  if (status === 'denied') {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center text-abu">
        <CameraOff size={28} aria-hidden="true" />
        <p className="max-w-xs">{window.__WARA_APP__ ? 'Kamera tidak bisa dibuka. Nyalakan Kamera di Pengaturan, Akses aplikasi, lalu coba lagi.' : 'Kamera tidak bisa dibuka. Izinkan kamera di pengaturan situs browser, lalu coba lagi.'}</p>
      </div>
    )
  }

  const change = sum - (total || 0)
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="Mode kamera"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'hitung', label: 'Hitung uang' },
          { value: 'ajari', label: 'Ajari kamera' },
        ]}
        className="w-full"
      />
      <div className="relative overflow-hidden rounded-2xl bg-tinta">
        <video ref={video} className="aspect-[4/3] w-full object-cover" playsInline muted aria-label="Tampilan kamera" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className={`aspect-[2/1] w-[70%] rounded-xl border-4 ${live ? 'border-terpal' : 'border-white/70'}`} />
        </div>
        <p className="absolute inset-x-0 bottom-0 bg-tinta/70 px-3 py-2 text-center text-kecil font-semibold text-white" aria-live="polite">
          {status !== 'ready' ? 'Membuka kamera' : live ? `Terlihat ${rupiah(live)}` : 'Arahkan satu lembar uang ke dalam kotak'}
        </p>
      </div>
      <canvas ref={canvas} width={SAMPLE_W} height={SAMPLE_H} className="hidden" />

      {mode === 'hitung' ? (
        <>
          <div className="rounded-xl bg-kertas p-4 ring-1 ring-garis">
            <div className="flex items-baseline justify-between">
              <span className="text-abu">Uang diterima</span>
              <span className="text-sedang font-bold">{rupiah(sum)}</span>
            </div>
            {total > 0 && (
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-abu">{change < 0 ? 'Masih kurang' : 'Kembalian'}</span>
                <span className={`font-bold ${change < 0 ? 'text-cabai' : 'text-rolling'}`}>{rupiah(Math.abs(change))}</span>
              </div>
            )}
            {notes.length > 0 && (
              <p className="mt-2 text-kecil text-abu">
                {notes.length} lembar: {notes.map((n) => rupiah(n).replace('Rp', '')).join(' + ')}
              </p>
            )}
          </div>
          <p className="text-kecil text-abu">Tunjukkan satu lembar, tunggu suaranya, lalu ganti lembar.</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-quiet flex-1" onClick={() => setNotes([])} disabled={!notes.length}>
              <RotateCcw size={18} aria-hidden="true" />
              Ulangi
            </button>
            <button type="button" className="btn btn-primary flex-1" onClick={() => onUse(sum)} disabled={!sum}>
              <Check size={18} aria-hidden="true" />
              Pakai {rupiah(sum)}
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-kecil text-abu">
            Kalau kamera salah mengenali karena cahaya warung, ajari sekali: pilih nominal, letakkan uang itu memenuhi kotak, lalu tekan Simpan warna.
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Nominal yang diajarkan">
            {NOTE_VALUES.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={teachValue === value}
                onClick={() => setTeachValue(value)}
                className={`min-h-10 rounded-lg px-3 text-kecil font-semibold ring-1 ${teachValue === value ? 'bg-rolling text-white ring-rolling' : 'bg-kertas ring-garis'}`}
              >
                {rupiah(value)}
                {taught[value] && <span className="sr-only"> sudah diajarkan</span>}
                {taught[value] && <Check size={14} className="ml-1 inline" aria-hidden="true" />}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={teach} disabled={teaching || status !== 'ready'}>
            <GraduationCap size={18} aria-hidden="true" />
            {teaching ? 'Merekam warna' : `Simpan warna ${rupiah(teachValue)}`}
          </button>
          {Object.keys(taught).length > 0 && (
            <button type="button" className="text-kecil font-semibold text-cabai hover:underline" onClick={() => update('moneyProfiles', {})}>
              Lupakan semua ajaran
            </button>
          )}
        </div>
      )}
      <p className="flex items-start gap-2 text-kecil text-abu">
        <Camera size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        Kamera mengenali uang dari warnanya dan semua dihitung di HP ini. Uang palsu tidak bisa dideteksi.
      </p>
    </div>
  )
}
