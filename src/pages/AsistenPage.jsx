import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { Bot, Check, X, Eye, TriangleAlert, RotateCcw, ReceiptText, WifiOff } from 'lucide-react'
import { useCartContext } from '../hooks/CartContext.jsx'
import { useSettings } from '../hooks/useSettings.jsx'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js'
import { useOnline } from '../hooks/useOnline.js'
import { speak } from '../hooks/speak.js'
import { continueAgent, resolveApproval, createServerModel, AgentUnavailableError } from '../agent/runAgent.js'
import { runLocalAgent } from '../agent/localAgent.js'
import { loadAgentData, TOOL_LABELS } from '../agent/tools.js'
import { formatDateLong, rupiah, formatNumber } from '../lib/format.js'
import { MicButton, CommandInput, Transcript } from '../components/Voice.jsx'

const SUGGESTIONS = [
  'Omzet hari ini berapa?',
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
    if (saved) return { ...saved, messages: saved.messages.filter((m) => m.type !== 'proposal' || m.decided) }
  } catch {
    /* sesi baru */
  }
  return { messages: [], contents: [], localOnly: false }
}

export default function AsistenPage() {
  const cart = useCartContext()
  const cartRef = useRef(cart)
  cartRef.current = cart
  const { settings } = useSettings()
  const online = useOnline()
  const location = useLocation()
  const navigate = useNavigate()

  const [session, setSession] = useState(loadSession)
  const [pending, setPending] = useState(null) // state agen yang menunggu persetujuan
  const [busy, setBusy] = useState(false)
  const listRef = useRef(null)
  // Riwayat untuk Gemini juga disimpan di ref, supaya langkah berurutan dalam satu
  // aksi (misalnya menolak usulan lama lalu mengirim pesan baru) membaca versi terbaru.
  const contentsRef = useRef(session.contents)

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    listRef.current?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [session])

  const addMessages = (...items) => setSession((s) => ({ ...s, messages: [...s.messages, ...items] }))
  const setContents = (contents) => {
    contentsRef.current = contents
    setSession((s) => ({ ...s, contents }))
  }

  const getContext = useCallback(async () => ({ ...(await loadAgentData()), cart: cartRef.current }), [])

  const deps = useCallback(
    () => ({
      callModel: createServerModel({ storeName: settings.storeName, today: formatDateLong(new Date()) }),
      getContext,
      onActivity: (tool) => addMessages({ type: 'activity', text: TOOL_LABELS[tool] ?? tool }),
    }),
    [settings.storeName, getContext],
  )

  /** Menampilkan hasil satu putaran agen: jawaban atau usulan yang perlu disetujui. */
  const handleResult = (result) => {
    setContents(result.contents)
    if (result.status === 'needs_approval') {
      setPending(result)
      addMessages(...result.pending.proposals.map((p) => toProposalMessage(p)))
    } else {
      setPending(null)
      addMessages({ type: 'assistant', text: result.text })
      if (settings.speakAgent) speak(result.text)
    }
  }

  /** Jalur cadangan tanpa Gemini. */
  const runLocal = async (text, reason) => {
    const ctx = await getContext()
    const local = runLocalAgent(text, ctx)
    if (reason) addMessages({ type: 'note', text: reason })
    if (local.proposals) {
      setPending({ local: true, proposals: local.proposals })
      addMessages(...local.proposals.map((p) => toProposalMessage(p)))
    } else {
      addMessages({ type: 'assistant', text: local.text, local: true })
      if (settings.speakAgent) speak(local.speech ?? local.text)
    }
  }

  const send = async (text) => {
    if (!text.trim() || busy) return
    if (pending) await decide(false, { silent: true }) // pesan baru berarti usulan lama dilewati
    addMessages({ type: 'user', text })
    setBusy(true)
    try {
      if (session.localOnly || !online) {
        await runLocal(text, !online ? 'Sedang offline, jadi saya jawab dengan mode lokal.' : null)
        return
      }
      const contents = [...contentsRef.current, { role: 'user', parts: [{ text }] }]
      handleResult(await continueAgent(contents, deps()))
    } catch (error) {
      if (error instanceof AgentUnavailableError) {
        if (error.code === 'not_configured') setSession((s) => ({ ...s, localOnly: true }))
        await runLocal(text, `${error.message} Saya jawab dengan mode lokal.`)
      } else {
        addMessages({ type: 'note', text: 'Terjadi kesalahan. Coba ulangi permintaanmu.' })
      }
    } finally {
      setBusy(false)
    }
  }

  /** Pemilik menyetujui atau menolak usulan agen. */
  const decide = async (approved, { silent = false } = {}) => {
    const state = pending
    if (!state) return
    setPending(null)
    setSession((s) => ({
      ...s,
      messages: s.messages.map((m) => (m.type === 'proposal' && !m.decided ? { ...m, decided: approved ? 'setuju' : 'tolak' } : m)),
    }))

    if (state.local) {
      if (approved) {
        for (const p of state.proposals) await p.apply()
        if (!silent) addMessages({ type: 'assistant', text: `Sudah dijalankan: ${state.proposals.map((p) => p.title.toLowerCase()).join(', ')}.`, local: true })
      } else if (!silent) addMessages({ type: 'assistant', text: 'Baik, tidak jadi.', local: true })
      return
    }
    if (silent && !approved) {
      // Tetap beri tahu model bahwa usulan dilewati, supaya riwayat percakapan valid.
      setBusy(true)
      try {
        const result = await resolveApproval(state, false, { ...deps(), callModel: async () => [{ text: 'Baik, usulan tadi saya batalkan.' }] })
        setContents(result.contents)
      } finally {
        setBusy(false)
      }
      return
    }
    setBusy(true)
    try {
      handleResult(await resolveApproval(state, approved, deps()))
    } catch (error) {
      addMessages({ type: 'note', text: error.message || 'Asisten berhenti. Coba ulangi permintaanmu.' })
    } finally {
      setBusy(false)
    }
  }

  const speech = useSpeechRecognition({ onResult: (alternatives) => send(alternatives[0]) })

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
    contentsRef.current = []
    setSession({ messages: [], contents: [], localOnly: false })
  }

  const { messages } = session
  return (
    <div className="flex max-w-3xl flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Asisten</h1>
          <p className="text-abu">
            Minta dicatatkan pesanan, stok masuk, atau tanya soal toko. Setiap perubahan menunggu persetujuanmu.
          </p>
        </div>
        {messages.length > 0 && (
          <button type="button" className="btn btn-ghost min-h-10" onClick={reset}>
            <RotateCcw size={16} aria-hidden="true" />
            Obrolan baru
          </button>
        )}
      </div>

      {(session.localOnly || !online) && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-terpal-soft px-3 py-2 text-kecil">
          <WifiOff size={16} aria-hidden="true" />
          Mode lokal: jawaban memakai aturan bawaan aplikasi tanpa Gemini.
        </p>
      )}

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
          <MessageItem key={i} message={message} active={message.type === 'proposal' && !message.decided} busy={busy} onDecide={decide} />
        ))}
        {busy && (
          <li className="flex items-center gap-2 text-kecil text-abu">
            <Bot size={16} className="animate-pulse" aria-hidden="true" />
            Asisten sedang berpikir
          </li>
        )}
      </ol>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-garis bg-kertas/95 px-3 py-2.5 backdrop-blur lg:bottom-0 lg:left-[232px] lg:px-8 lg:py-4">
        <div className="max-w-3xl">
          {(speech.listening || speech.error) && (
            <div className="mb-2 px-1">
              <Transcript speech={speech} idleText="" />
            </div>
          )}
          <div className="flex items-center gap-2.5">
            <MicButton speech={speech} disabled={!online || busy} disabledReason={busy ? 'Tunggu asisten selesai' : 'Input suara butuh internet'} />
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

function MessageItem({ message, active, busy, onDecide }) {
  if (message.type === 'user') {
    return (
      <li className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-rolling px-4 py-2.5 text-white">
        <span className="sr-only">Kamu: </span>
        {message.text}
      </li>
    )
  }
  if (message.type === 'activity') {
    return (
      <li className="flex items-center gap-2 pl-1 text-kecil text-abu">
        <Eye size={14} aria-hidden="true" />
        {message.text}
      </li>
    )
  }
  if (message.type === 'note') {
    return <li className="rounded-xl bg-terpal-soft px-3 py-2 text-kecil">{message.text}</li>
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
              <button type="button" className="btn btn-primary min-h-10 flex-1" onClick={() => onDecide(true)} disabled={busy}>
                <Check size={16} aria-hidden="true" />
                Setujui
              </button>
              <button type="button" className="btn btn-quiet min-h-10 flex-1" onClick={() => onDecide(false)} disabled={busy}>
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
        <Bot size={16} />
      </span>
      <p className="rounded-2xl rounded-tl-md bg-kertas px-4 py-2.5 ring-1 ring-garis">
        <span className="sr-only">Asisten: </span>
        {message.text}
      </p>
    </li>
  )
}
