import { useState } from 'react'
import { Mic, MicOff, Square, CornerDownLeft } from 'lucide-react'
import { VoiceSpectrum } from './VoiceSpectrum.jsx'

/**
 * Tombol mikrofon. Satu ketukan mulai mendengar, ketukan kedua berhenti.
 * Saat mendengar, tombol berubah kuning dengan cincin berdenyut, sebagai
 * jawaban langsung atas aksi pengguna.
 */
export function MicButton({ speech, disabled, disabledReason, size = 'md' }) {
  const { listening, start, stop, supported } = speech
  const unavailable = !supported || disabled
  const label = !supported
    ? 'Input suara tidak didukung browser ini'
    : disabled
      ? disabledReason
      : listening
        ? 'Berhenti mendengarkan'
        : 'Mulai bicara'

  return (
    <button
      type="button"
      className={`mic ${size === 'lg' ? 'size-20' : ''}`}
      data-listening={listening}
      onClick={listening ? stop : start}
      disabled={unavailable}
      aria-label={label}
      title={label}
    >
      {unavailable ? (
        <MicOff size={size === 'lg' ? 30 : 26} aria-hidden="true" />
      ) : listening ? (
        <Square size={size === 'lg' ? 24 : 20} fill="currentColor" aria-hidden="true" />
      ) : (
        <Mic size={size === 'lg' ? 32 : 28} aria-hidden="true" />
      )}
    </button>
  )
}

/** Kolom ketik perintah. Memakai parser yang sama dengan input suara. */
export function CommandInput({
  onSubmit,
  autoFocus = false,
  label = 'Ketik perintah kasir',
  placeholder = 'Ketik perintah, misalnya 2 es teh 1 indomie goreng',
}) {
  const [text, setText] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onSubmit(text.trim())
    setText('')
  }
  return (
    <form onSubmit={submit} className="relative flex-1">
      <input
        className="input pr-12"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoFocus={autoFocus}
        enterKeyHint="send"
      />
      <button type="submit" className="icon-btn absolute top-0 right-0 text-rolling" aria-label="Proses perintah" disabled={!text.trim()}>
        <CornerDownLeft size={18} aria-hidden="true" />
      </button>
    </form>
  )
}

/** Teks yang sedang didengar, atau petunjuk bila belum mendengar apa pun. */
export function Transcript({ speech, idleText }) {
  if (speech.error) return <p className="text-kecil font-semibold text-cabai">{speech.error}</p>
  if (speech.listening) {
    return (
      <div className="flex flex-col gap-1.5">
        <VoiceSpectrum active activity={speech.interim} />
        <p className="font-struk text-isi" aria-live="polite">
          {speech.interim ? `"${speech.interim}"` : 'Mendengarkan, silakan bicara'}
        </p>
      </div>
    )
  }
  if (speech.interim) return <p className="font-struk text-isi text-abu">"{speech.interim}"</p>
  return <p className="text-abu">{idleText}</p>
}
