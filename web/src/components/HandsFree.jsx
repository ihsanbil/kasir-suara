import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Ear } from 'lucide-react'
import { handsfreeStep, initialHandsfree } from '../lib/handsfree.js'
import { speakAsync } from '../hooks/speak.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { VoiceSpectrum } from './VoiceSpectrum.jsx'

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null

const PHASE_TEXT = {
  listen: 'Sebut pesanan, "bayar", atau "selesai"',
  confirmOrder: 'Jawab ya atau tidak',
  confirmSave: 'Simpan transaksi? Jawab ya atau tidak',
}

/**
 * Layar penuh berkontras tinggi untuk mode tanpa layar. Mikrofon terus
 * mendengar, aplikasi menjawab dengan suara, dan mikrofon dijeda selama
 * aplikasi bicara. Keluar dengan tombol besar atau ucapan "berhenti".
 */
export function HandsFree({ products, cart, onApply, onSave, onExit }) {
  const [state, setState] = useState(initialHandsfree)
  const [heard, setHeard] = useState('')
  const [said, setSaid] = useState('Mode tanpa layar aktif. Silakan sebut pesanan.')
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState(null)
  const active = useRef(true)
  const busy = useRef(false)
  const recognitionRef = useRef(null)
  // Nilai terbaru disimpan di ref, karena sesi pengenal suara berumur lebih panjang dari satu render.
  const latest = useRef({ state, products, cart, onApply, onSave, onExit })
  latest.current = { state, products, cart, onApply, onSave, onExit }

  const listen = useCallback(() => {
    if (!active.current || busy.current || !Recognition) return
    const recognition = new Recognition()
    recognition.lang = 'id-ID'
    recognition.interimResults = true
    recognition.continuous = false
    recognition.maxAlternatives = 4
    let gotFinal = false
    recognition.onstart = () => setListening(true)
    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1]
      setHeard(result[0].transcript)
      if (result.isFinal) {
        gotFinal = true
        handle(Array.from(result, (alt) => alt.transcript.trim()).filter(Boolean))
      }
    }
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        active.current = false
        setProblem('Izin mikrofon ditolak. Izinkan mikrofon di pengaturan situs, lalu buka mode ini lagi.')
      } else if (event.error === 'network') {
        setProblem('Pengenalan suara butuh internet. Mode ini menunggu sampai koneksi kembali.')
      }
    }
    recognition.onend = () => {
      setListening(false)
      recognitionRef.current = null
      // Hening atau salah dengar: buka lagi mikrofonnya.
      if (!gotFinal && active.current && !busy.current) setTimeout(listen, 300)
    }
    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      setTimeout(listen, 500)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handle = useCallback(
    async (transcripts) => {
      busy.current = true
      const { state: current, products: list, cart: c, onApply: apply, onSave: save, onExit: exit } = latest.current
      const step = handsfreeStep(current, transcripts, { products: list, lines: c.lines, total: c.total, payment: c.payment })
      setState(step.state)
      let say = step.say
      for (const action of step.actions) {
        if (action.type === 'apply') await apply(action.parsed)
        if (action.type === 'pay') c.setPayment(action.amount)
        if (action.type === 'save') {
          const ok = await save({ method: action.method, paid: action.paid, customer: '' })
          if (!ok) say = 'Transaksi gagal disimpan. Coba lagi.'
        }
      }
      setSaid(say)
      await speakAsync(say)
      busy.current = false
      if (step.actions.some((a) => a.type === 'exit')) {
        active.current = false
        exit()
        return
      }
      listen()
    },
    [listen],
  )

  useEffect(() => {
    active.current = true
    speakAsync('Mode tanpa layar aktif. Silakan sebut pesanan.').then(listen)
    const onKey = (e) => e.key === 'Escape' && latest.current.onExit()
    window.addEventListener('keydown', onKey)
    return () => {
      active.current = false
      recognitionRef.current?.abort()
      window.speechSynthesis?.cancel()
      window.removeEventListener('keydown', onKey)
    }
  }, [listen])

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-tinta text-white" role="dialog" aria-modal="true" aria-label="Mode kasir tanpa layar">
      <header className="flex items-center gap-3 px-5 pt-5">
        <Ear size={22} className="text-terpal" aria-hidden="true" />
        <p className="flex-1 font-semibold">Mode tanpa layar</p>
        <button type="button" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white/10 px-5 font-semibold hover:bg-white/20" onClick={onExit} autoFocus>
          <X size={20} aria-hidden="true" />
          Keluar
        </button>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <p className="text-kecil text-white/70">Total</p>
        <p className="-mt-5 text-[3.5rem] leading-none font-bold text-terpal" aria-live="polite">
          {rupiah(cart.total)}
        </p>
        <p className="text-white/80">
          {cart.lines.length ? cart.lines.map((l) => `${formatNumber(l.qty)} ${l.name}`).join(', ') : 'Struk kosong'}
        </p>
        <div className="flex h-14 w-full max-w-md items-center justify-center">{listening && <VoiceSpectrum active activity={heard} center />}</div>
        <p className="min-h-8 font-struk text-sedang">{heard ? `"${heard}"` : ''}</p>
        <p className="max-w-lg text-judul leading-snug font-bold" aria-live="assertive">
          {said}
        </p>
        {problem && <p className="max-w-md rounded-xl bg-cabai px-4 py-3 font-semibold">{problem}</p>}
      </main>

      <footer className="px-6 pb-8 text-center text-white/70">
        <p className="font-semibold text-white">{PHASE_TEXT[state.phase]}</p>
        <p className="mt-1 text-kecil">Ucapkan "total berapa" untuk mendengar total, atau "berhenti" untuk keluar.</p>
      </footer>
    </div>,
    document.body,
  )
}
