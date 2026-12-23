import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUp, Mic, Square, Volume2 } from 'lucide-react'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition.js'
import { speak } from '../../hooks/speak.js'
import { suggestCash } from '../../lib/cash.js'
import { rupiah } from '../../lib/format.js'
import { terbilangRupiah } from '../../lib/terbilang.js'
import { EMPTY, GOODS, PHRASES, addItem, applySpeech, priceOf, totalOf } from '../../lib/landingDemo.js'
import { VoiceSpectrum } from '../VoiceSpectrum.jsx'
import { GoodsArt } from './goods.jsx'
import { prefersReduced } from './motion.js'

/** Peragaan otomatis menunggu pintu rolling selesai terbuka. */
const DOOR_MS = 1700
const nameOf = (id) => GOODS.find((g) => g.id === id).name

/**
 * Warung contoh yang bisa dimainkan: bicara, ketik, atau ketuk barang, lalu
 * struknya tercetak. Saat halaman dibuka satu pesanan diperagakan sendiri;
 * begitu pengunjung menyentuh apa pun, peragaan berhenti.
 */
export function WarungDemo() {
  const [order, setOrder] = useState(() => (prefersReduced() ? applySpeech(EMPTY, [PHRASES[0].text]).order : EMPTY))
  const [text, setText] = useState(() => (prefersReduced() ? PHRASES[0].text : ''))
  const [note, setNote] = useState('')
  const [customer, setCustomer] = useState(1)
  const orderRef = useRef(order)
  const timer = useRef(0)

  const commit = useCallback((next) => {
    // Struk baru setelah pembayaran: kertasnya dicetak ulang dari awal.
    if (orderRef.current.paid !== null && next.paid === null) setCustomer((n) => n + 1)
    orderRef.current = next
    setOrder(next)
  }, [])

  const say = useCallback(
    (transcripts) => {
      const result = applySpeech(orderRef.current, transcripts)
      commit(result.order)
      setNote(result.note)
    },
    [commit],
  )

  /** Mengetikkan kalimat huruf demi huruf, lalu menjalankannya. */
  const play = useCallback(
    (sentence, speed) => {
      clearInterval(timer.current)
      setNote('')
      if (prefersReduced()) {
        setText(sentence)
        say([sentence])
        return
      }
      let n = 0
      setText('')
      timer.current = setInterval(() => {
        n += 1
        setText(sentence.slice(0, n))
        if (n < sentence.length) return
        clearInterval(timer.current)
        say([sentence])
      }, speed)
    },
    [say],
  )

  const startRef = useRef(0)
  useEffect(() => {
    if (prefersReduced()) return undefined
    startRef.current = setTimeout(() => play(PHRASES[0].text, 42), DOOR_MS)
    return () => {
      clearTimeout(startRef.current)
      clearInterval(timer.current)
    }
  }, [play])

  const takeOver = () => {
    clearTimeout(startRef.current)
    clearInterval(timer.current)
  }

  const speech = useSpeechRecognition({
    onResult: (alternatives) => {
      if (!alternatives.length) return
      setText(alternatives[0])
      say(alternatives)
    },
  })

  const reset = () => {
    commit(EMPTY)
    setCustomer((n) => n + 1)
    setNote('')
  }
  const choosePhrase = (phrase) => {
    takeOver()
    if (!phrase.keep) reset()
    // "Gorengannya nggak jadi" perlu gorengan di struk supaya terlihat hasilnya.
    else if (!orderRef.current.lines.some((l) => l.id === 'gorengan')) commit(applySpeech(EMPTY, [PHRASES[0].text]).order)
    play(phrase.text, 22)
  }
  const tapGoods = (id) => {
    takeOver()
    setText('')
    setNote('')
    commit(addItem(orderRef.current, id))
  }
  const toggleMic = () => {
    takeOver()
    if (speech.listening) return speech.stop()
    setText('')
    setNote('')
    speech.start()
  }
  const submit = (event) => {
    event.preventDefault()
    takeOver()
    if (text.trim()) say([text])
  }

  const total = totalOf(order.lines)
  const paid = order.paid !== null
  const change = paid ? order.paid - total : 0
  const readAloud = () =>
    speak(
      `Totalnya ${terbilangRupiah(total)}.${paid ? (change ? ` Kembaliannya ${terbilangRupiah(change)}.` : ' Uangnya pas.') : ''} Terima kasih.`,
    )
  const message = speech.error || note

  return (
    <section className="lp-kios" aria-label="Warung contoh, silakan dicoba">
      <div className="lp-papan">
        <span className="font-papan text-[1.375rem] leading-none md:text-[1.625rem]">Warung Bu Sri</span>
        <span className="lp-buka font-papan" aria-hidden="true">
          Buka
        </span>
      </div>

      <div className="lp-etalase">
        <ul className="grid grid-cols-4">
          {GOODS.map((g) => {
            const qty = order.lines.find((l) => l.id === g.id)?.qty ?? 0
            return (
              <li key={g.id} className="lp-rak">
                <button type="button" onClick={() => tapGoods(g.id)} className="lp-barang" aria-label={`Tambah ${g.name}, ${rupiah(g.price)}`}>
                  <span key={qty} className={`relative ${qty ? 'lp-lompat' : ''}`}>
                    <GoodsArt id={g.id} className="h-13 w-14 md:h-15 md:w-16" />
                    {qty > 0 && <span className="lp-jumlah">{qty}</span>}
                  </span>
                  <span className="lp-label">
                    <span className="block font-semibold">{g.name}</span>
                    {rupiah(g.price)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className="lp-pintu" aria-hidden="true">
          <span className="lp-gagang" />
        </div>
      </div>

      <form onSubmit={submit} className="lp-meja">
        {speech.listening ? (
          <div className="min-w-0 flex-1">
            {speech.interim ? (
              <p className="truncate font-semibold">{speech.interim}</p>
            ) : (
              <VoiceSpectrum active activity={speech.interim} />
            )}
          </div>
        ) : (
          <input
            type="text"
            value={text}
            onFocus={takeOver}
            onChange={(e) => setText(e.target.value)}
            placeholder="Contoh: kopi dua"
            aria-label="Ketik pesanan"
            enterKeyHint="done"
            autoComplete="off"
            className="lp-isian"
          />
        )}
        {(!speech.supported || (text.trim() && !speech.listening)) && (
          <button type="submit" className="icon-btn" aria-label="Masukkan ke struk">
            <ArrowUp size={22} aria-hidden="true" />
          </button>
        )}
        {speech.supported && (
          <button type="button" onClick={toggleMic} className="mic size-14!" data-listening={speech.listening} aria-label={speech.listening ? 'Berhenti mendengarkan' : 'Coba bicara'}>
            {speech.listening ? <Square size={20} aria-hidden="true" /> : <Mic size={24} aria-hidden="true" />}
          </button>
        )}
      </form>

      <div className="lp-depan">
        <p className="lp-arahan" role="status">
          {speech.listening ? 'Silakan sebut pesananmu.' : message || (speech.supported ? 'Tekan mikrofon lalu pesan, ketuk barangnya, atau coba kalimat contoh.' : 'Ketuk barangnya, ketik pesanan, atau coba kalimat contoh.')}
        </p>
        <div className="lp-contoh">
          <ul className="grid gap-2">
            {PHRASES.map((phrase) => (
              <li key={phrase.lang}>
                <button type="button" onClick={() => choosePhrase(phrase)} className="lp-ucapan">
                  <span className="block text-kecil text-terpal">{phrase.lang}</span>
                  <span className="block font-semibold">{phrase.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0">
          <div className="lp-mesin" aria-hidden="true" />
          <div className="lp-keluar">
            <div key={customer} className="lp-kertas">
              <p className="flex justify-between text-kecil text-abu">
                <span>Struk belanja</span>
                <span>No. {String(customer).padStart(3, '0')}</span>
              </p>
              <ul className="mt-2 border-t border-dashed border-garis pt-2 text-kecil">
                {order.lines.map((l) => (
                  <li key={l.id} className="lp-baris">
                    <span className="flex justify-between gap-2 overflow-hidden">
                      <span>
                        {l.qty} {nameOf(l.id)}
                      </span>
                      <span>{rupiah(l.qty * priceOf(l.id))}</span>
                    </span>
                  </li>
                ))}
                {!order.lines.length && <li className="text-abu">Menunggu pesanan</li>}
              </ul>
              <p className="mt-2 flex justify-between border-t border-dashed border-garis pt-2 font-bold">
                <span>Total</span>
                <span>{rupiah(total)}</span>
              </p>
              {paid && (
                <>
                  <p className="lp-baris text-kecil">
                    <span className="flex justify-between overflow-hidden">
                      <span>Tunai</span>
                      <span>{rupiah(order.paid)}</span>
                    </span>
                  </p>
                  <p className="lp-baris font-bold text-rolling">
                    <span className="flex justify-between overflow-hidden">
                      <span>Kembali</span>
                      <span>{rupiah(change)}</span>
                    </span>
                  </p>
                  <span className="lp-cap font-papan">Lunas</span>
                </>
              )}
            </div>
          </div>
          {/* Tingginya sudah disediakan sejak struk kosong supaya halaman tidak bergeser. */}
          {total === 0 && <div className="lp-bayar" />}
          {total > 0 && (
            <div className="lp-bayar">
              {paid ? (
                <button type="button" onClick={() => { takeOver(); setText(''); reset() }} className="lp-uang">
                  Pembeli berikutnya
                </button>
              ) : (
                suggestCash(total, 3).map((amount) => (
                  <button key={amount} type="button" onClick={() => { takeOver(); setNote(''); commit({ ...orderRef.current, paid: amount }) }} className="lp-uang">
                    {amount === total ? 'Uang pas' : `Bayar ${rupiah(amount)}`}
                  </button>
                ))
              )}
              <button type="button" onClick={() => { takeOver(); readAloud() }} className="lp-uang lp-dengar">
                <Volume2 size={18} aria-hidden="true" />
                Bacakan
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
