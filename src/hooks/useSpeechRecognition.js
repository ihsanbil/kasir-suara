/**
 * Hook pengenalan suara memakai Web Speech API bawaan browser.
 * Gratis dan tanpa API key. Didukung Chrome, Edge, dan Safari; tidak didukung Firefox.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { rememberMicConflict } from './micConflict.js'

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null

/** Pesan galat yang bisa ditindaklanjuti pengguna. */
const ERROR_MESSAGES = {
  'not-allowed': 'Izin mikrofon ditolak. Izinkan mikrofon di pengaturan situs browser, lalu coba lagi.',
  'service-not-allowed': 'Browser ini tidak mengizinkan pengenalan suara. Coba buka di Chrome.',
  'no-speech': 'Tidak ada suara yang terdengar. Tekan tombol mikrofon lalu langsung bicara.',
  'audio-capture': 'Mikrofon sedang dipakai atau tidak ditemukan. Tekan mikrofon sekali lagi.',
  network: 'Pengenalan suara butuh koneksi internet. Pakai tombol produk atau ketik perintah.',
  aborted: null, // dibatalkan sendiri oleh pengguna, tidak perlu pesan
}

export function useSpeechRecognition({ onResult, lang = 'id-ID' } = {}) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState(null)
  const recognitionRef = useRef(null)
  // Callback disimpan di ref supaya sesi yang sedang berjalan selalu memakai versi terbaru.
  const onResultRef = useRef(onResult)
  useEffect(() => {
    onResultRef.current = onResult
  }, [onResult])

  const stop = useCallback(() => recognitionRef.current?.stop(), [])

  const start = useCallback(() => {
    if (!Recognition || recognitionRef.current) return
    const recognition = new Recognition()
    recognition.lang = lang
    recognition.interimResults = true
    recognition.continuous = false
    // Minta beberapa kemungkinan teks; parser akan memilih yang paling masuk akal.
    recognition.maxAlternatives = 4

    recognition.onstart = () => {
      setListening(true)
      setError(null)
      setInterim('')
    }
    recognition.onresult = (event) => {
      let text = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) {
          const alternatives = Array.from(result, (alt) => alt.transcript.trim()).filter(Boolean)
          setInterim(alternatives[0] ?? '')
          onResultRef.current?.(alternatives)
        } else {
          text += result[0].transcript
        }
      }
      if (text) setInterim(text)
    }
    recognition.onerror = (event) => {
      // Mikrofon direbut spektrum suara di sebagian HP: pakai spektrum tiruan mulai sekarang.
      if (event.error === 'audio-capture') rememberMicConflict()
      const message = ERROR_MESSAGES[event.error]
      if (message !== null) setError(message ?? 'Pengenalan suara berhenti. Coba lagi.')
    }
    recognition.onend = () => {
      setListening(false)
      recognitionRef.current = null
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setError('Pengenalan suara tidak bisa dimulai. Coba lagi.')
    }
  }, [lang])

  useEffect(() => () => recognitionRef.current?.abort(), [])

  return { supported: Boolean(Recognition), listening, interim, error, start, stop, clearError: () => setError(null) }
}
