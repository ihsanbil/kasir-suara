import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { MessageSquareText, Check, X, TriangleAlert, RotateCcw, ReceiptText } from 'lucide-react'
import { useCartContext } from '../hooks/CartContext.jsx'
import { useSettings } from '../hooks/useSettings.jsx'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js'
import { useOnline } from '../hooks/useOnline.js'
import { speak, speakAsync } from '../hooks/speak.js'
import { describeDraft, isAddProductIntent, startFlow, stepFlow } from '../lib/productFlow.js'
import { createProduct } from '../services/products.js'
import { handleRequest } from '../asisten/handleRequest.js'
import { loadStoreData } from '../asisten/actions.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { MicButton, CommandInput, Transcript } from '../components/Voice.jsx'

const SUGGESTIONS = [
  'Omzet hari ini berapa?',
  'Tambah produk',
  'Masukkan dua es teh dan satu indomie goreng',
  'Barang apa yang harus dibeli besok?',
  'Siapa saja yang masih utang?',
]

const STORAGE_KEY = 'kasir-suara-asisten'

/** Riwayat obrolan disimpan per sesi browser supaya tidak hilang saat pindah halaman. */
function loadSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY))
    // Usulan yang belum diputuskan tidak bisa dipulihkan (fungsinya tidak tersimpan), jadi dibuang.
    if (Array.isArray(saved)) return saved.filter((m) => m.type !== 'proposal' || m.decided)
  } catch {
    /* sesi baru */
  }
  return []
}

/**
 * Halaman Asisten: mengobrol dengan toko lewat suara atau ketikan.
 * Pertanyaan langsung dijawab. Perintah yang mengubah data tampil sebagai
 * kartu usulan dan baru dijalankan setelah pemilik menekan Setujui.
 */
export default function AsistenPage() {
  const cart = useCartContext()
  const cartRef = useRef(cart)
  cartRef.current = cart
  const { settings } = useSettings()
  const online = useOnline()
  const location = useLocation()
  const navigate = useNavigate()

  const [messages, setMessages] = useState(loadSession)
  const [pending, setPending] = useState(null) // usulan yang menunggu keputusan
  // Tanya jawab tambah produk yang sedang berjalan, dan apakah jawaban terakhir lewat suara.
  const flowRef = useRef(null)
  const [flowStep, setFlowStep] = useState(null)
  const byVoice = useRef(false)
  const speechRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
    listRef.current?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const addMessages = (...items) => setMessages((list) => [...list, ...items])

  const reply = (text, speech) => {
    addMessages({ type: 'assistant', text })
    if (settings.speakAgent) speak(speech ?? text)
  }

  /** Pemilik menyetujui atau menolak usulan yang sedang tampil. */
  const decide = useCallback(
    async (approved, { silent = false } = {}) => {
      const proposals = pending
      if (!proposals) return
      setPending(null)
      setMessages((list) =>
        list.map((m) => (m.type === 'proposal' && !m.decided ? { ...m, decided: approved ? 'setuju' : 'tolak' } : m)),
      )
      if (silent) return
      if (!approved) return reply('Baik, tidak jadi. Tidak ada yang diubah.')
      try {
        for (const p of proposals) await p.apply()
        reply(`Sudah dijalankan: ${proposals.map((p) => p.title.toLowerCase()).join(', ')}.`)
      } catch (error) {
        reply(`Gagal dijalankan: ${error.message}`)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pending, settings.speakAgent],
  )

  /** Pertanyaan tanya jawab diucapkan, lalu mikrofon dibuka lagi bila tadi menjawab dengan suara. */
  const askNext = async (text) => {
    addMessages({ type: 'assistant', text })
    if (!settings.speakAgent) return
    await speakAsync(text)
    if (byVoice.current && flowRef.current) speechRef.current?.start()
  }

  const runFlow = async (text) => {
    const { products } = await loadStoreData()
    const result = flowRef.current ? stepFlow(flowRef.current, text, products) : startFlow()
    flowRef.current = result.state
    setFlowStep(result.state?.step ?? null)
    if (result.finished?.length) {
      const drafts = result.finished
      const proposal = {
        title: drafts.length === 1 ? `Tambah produk ${drafts[0].name}` : `Tambah ${drafts.length} produk baru`,
        lines: drafts.map(describeDraft),
        apply: async () => {
          for (const d of drafts) await createProduct({ ...d, minStock: 0, aliases: [] })
        },
      }
      setPending([proposal])
      addMessages({ type: 'assistant', text: result.text }, toProposalMessage(proposal))
      if (settings.speakAgent) speak(result.text)
      return
    }
    await askNext(result.text)
  }

  const send = async (text, { voice = false } = {}) => {
    if (!text.trim()) return
    byVoice.current = voice
    // Pesan baru berarti usulan lama dilewati tanpa dijalankan.
    if (pending) await decide(false, { silent: true })
    addMessages({ type: 'user', text })
    if (flowRef.current || isAddProductIntent(text)) return runFlow(text)
    const result = handleRequest(text, { ...(await loadStoreData()), cart: cartRef.current })
    if (result.proposals) {
      setPending(result.proposals)
      addMessages(...result.proposals.map(toProposalMessage))
    } else {
      reply(result.text, result.speech)
    }
  }

  const speech = useSpeechRecognition({ onResult: (alternatives) => send(alternatives[0], { voice: true }) })
  speechRef.current = speech

  // Permintaan yang diteruskan dari halaman kasir dijalankan sekali saat halaman dibuka.
  const handedOff = useRef(false)
  useEffect(() => {
    const ask = location.state?.ask
    if (ask && !handedOff.current) {
      handedOff.current = true
      navigate('.', { replace: true, state: null })
      send(ask)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const reset = () => {
    setPending(null)
    flowRef.current = null
    setFlowStep(null)
    setMessages([])
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Asisten</h1>
          <p className="text-abu">
            Tanya soal toko, minta dicatatkan pesanan dan stok masuk, atau bilang "tambah produk" untuk menambah barang lewat tanya jawab. Setiap perubahan menunggu persetujuanmu, dan semuanya jalan tanpa internet.
          </p>
        </div>
        {messages.length > 0 && (
          <button type="button" className="btn btn-ghost min-h-10" onClick={reset}>
            <RotateCcw size={16} aria-hidden="true" />
            Obrolan baru
          </button>
        )}
      </div>

      <ol ref={listRef} className="mt-5 flex flex-col gap-3 pb-40 lg:pb-32" aria-live="polite" aria-label="Percakapan dengan asisten">
        {messages.length === 0 && (
          <li className="panel p-5">
            <p className="font-semibold">Coba minta salah satu ini</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="btn btn-quiet min-h-10 px-3 text-kecil" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </li>
        )}
        {messages.map((message, i) => (
          <MessageItem key={i} message={message} active={message.type === 'proposal' && !message.decided} onDecide={decide} />
        ))}
      </ol>

      <div className={`fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-garis bg-kertas/95 px-3 py-2.5 backdrop-blur lg:bottom-0 lg:px-8 lg:py-4 ${settings.sidebarCollapsed ? 'lg:left-[84px]' : 'lg:left-[232px]'}`}>
        <div className="mx-auto w-full max-w-3xl">
          {(speech.listening || speech.error) && (
            <div className="mb-2 px-1">
              <Transcript speech={speech} idleText="" />
            </div>
          )}
          {flowStep && (
            <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Jawaban cepat">
              {(flowStep === 'more' ? ['Ya', 'Tidak'] : flowStep === 'cost' || flowStep === 'unit' ? ['Lewati', 'Batal'] : ['Batal']).map((chip) => (
                <button key={chip} type="button" className="btn btn-quiet min-h-10 px-4" onClick={() => send(chip)}>
                  {chip}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2.5">
            <MicButton speech={speech} disabled={!online} disabledReason="Input suara butuh internet. Kamu tetap bisa mengetik." />
            <CommandInput onSubmit={send} label="Tulis pesan untuk asisten" placeholder="Tulis atau sebut permintaanmu" />
          </div>
          {cart.lines.length > 0 && (
            <Link to="/" className="mt-2 inline-flex items-center gap-1.5 text-kecil font-semibold text-rolling hover:underline">
              <ReceiptText size={14} aria-hidden="true" />
              Struk berisi {formatNumber(cart.count)} barang, {rupiah(cart.total)}. Buka kasir untuk menyimpan.
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

/** Usulan disimpan tanpa fungsi apply supaya bisa masuk sessionStorage. */
function toProposalMessage(proposal) {
  return { type: 'proposal', title: proposal.title, lines: proposal.lines, warning: proposal.warning ?? null }
}

function MessageItem({ message, active, onDecide }) {
  if (message.type === 'user') {
    return (
      <li className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-rolling px-4 py-2.5 text-white">
        <span className="sr-only">Kamu: </span>
        {message.text}
      </li>
    )
  }
  if (message.type === 'proposal') {
    return (
      <li className="struk-wrap max-w-[92%]">
        <div className="struk px-4" style={{ '--gerigi': '5px' }}>
          <p className="font-sans text-kecil font-semibold text-abu">Usulan asisten, menunggu persetujuanmu</p>
          <p className="mt-1 font-semibold">{message.title}</p>
          <ul className="mt-2 flex flex-col gap-1 text-kecil">
            {message.lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          {message.warning && (
            <p className="mt-2 flex items-center gap-1.5 font-sans text-kecil font-semibold text-cabai">
              <TriangleAlert size={14} aria-hidden="true" />
              {message.warning}
            </p>
          )}
          {active ? (
            <div className="mt-3 flex gap-2 font-sans">
              <button type="button" className="btn btn-primary min-h-10 flex-1" onClick={() => onDecide(true)}>
                <Check size={16} aria-hidden="true" />
                Setujui
              </button>
              <button type="button" className="btn btn-quiet min-h-10 flex-1" onClick={() => onDecide(false)}>
                <X size={16} aria-hidden="true" />
                Tolak
              </button>
            </div>
          ) : (
            message.decided && (
              <p className={`mt-3 font-sans text-kecil font-semibold ${message.decided === 'setuju' ? 'text-rolling' : 'text-abu'}`}>
                {message.decided === 'setuju' ? 'Disetujui dan dijalankan' : 'Ditolak, tidak ada yang diubah'}
              </p>
            )
          )}
        </div>
      </li>
    )
  }
  return (
    <li className="flex max-w-[85%] gap-2.5">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-rolling-soft text-rolling" aria-hidden="true">
        <MessageSquareText size={16} />
      </span>
      <p className="rounded-2xl rounded-tl-md bg-kertas px-4 py-2.5 ring-1 ring-garis">
        <span className="sr-only">Asisten: </span>
        {message.text}
      </p>
    </li>
  )
}
