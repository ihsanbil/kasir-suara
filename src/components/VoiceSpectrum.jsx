import { useEffect, useRef } from 'react'
import { prefersSynthetic } from '../hooks/micConflict.js'

/**
 * Spektrum suara yang bergerak selama kasir mendengarkan.
 *
 * Mode utama membaca mikrofon asli lewat Web Audio (AnalyserNode), jadi
 * batangnya naik turun mengikuti suara pembeli. Sebagian HP Android tidak
 * mengizinkan dua pengguna mikrofon sekaligus (pengenal suara dan spektrum).
 * Kalau itu terjadi, aplikasi ingat dan memakai mode tiruan: batang digerakkan
 * oleh teks yang sedang dikenali, sehingga pengenalan suara tidak terganggu.
 */

const BARS = 28
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Menyebar 32 kanal frekuensi menjadi batang simetris dari tengah,
 * dengan frekuensi rendah (suara manusia) di tengah.
 */
function mirror(levels) {
  const half = BARS / 2
  const out = new Array(BARS)
  for (let i = 0; i < half; i++) {
    const value = levels[i] ?? 0
    out[half - 1 - i] = value
    out[half + i] = value
  }
  return out
}

export function VoiceSpectrum({ active, activity = '', center = false }) {
  const canvasRef = useRef(null)
  const activityRef = useRef({ text: activity, energy: 0 })

  // Setiap kali teks yang didengar bertambah, mode tiruan mendapat "tenaga".
  useEffect(() => {
    const state = activityRef.current
    if (activity !== state.text) {
      state.text = activity
      state.energy = 1
    }
  }, [activity])

  useEffect(() => {
    if (!active) return undefined
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const ratio = window.devicePixelRatio || 1
    let frame = 0
    let stopped = false
    let stream = null
    let audio = null
    let analyser = null
    let data = null
    const smooth = new Array(BARS).fill(0.08)
    const accent = getComputedStyle(canvas).getPropertyValue('--color-terpal').trim() || '#f4b400'
    const base = getComputedStyle(canvas).getPropertyValue('--color-rolling').trim() || '#0e5a4a'

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
    }
    resize()

    const draw = (levels) => {
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)
      const gap = 3 * ratio
      const barWidth = (w - gap * (BARS - 1)) / BARS
      for (let i = 0; i < BARS; i++) {
        smooth[i] += (levels[i] - smooth[i]) * 0.35
        const barHeight = Math.max(barWidth, smooth[i] * h)
        const x = i * (barWidth + gap)
        const y = (h - barHeight) / 2
        ctx.fillStyle = smooth[i] > 0.55 ? accent : base
        ctx.globalAlpha = 0.45 + smooth[i] * 0.55
        ctx.beginPath()
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const synthetic = (time) => {
      const state = activityRef.current
      state.energy = Math.max(0.12, state.energy * 0.96)
      const half = []
      for (let i = 0; i < BARS / 2; i++) {
        const wave = Math.sin(time / 180 + i * 0.7) * 0.5 + 0.5
        const falloff = 1 - i / (BARS / 2)
        half.push(Math.min(1, 0.1 + wave * falloff * state.energy * 0.9))
      }
      return mirror(half)
    }

    const fromMic = () => {
      analyser.getByteFrequencyData(data)
      // Ambil kanal 1 sampai 16 (sekitar 90 Hz sampai 3 kHz pada 48 kHz), rentang suara bicara.
      const half = []
      for (let i = 0; i < BARS / 2; i++) half.push(Math.min(1, (data[i + 1] / 255) * 1.25))
      return mirror(half)
    }

    const loop = (time) => {
      if (stopped) return
      draw(analyser ? fromMic() : synthetic(time))
      frame = requestAnimationFrame(loop)
    }

    if (reducedMotion()) {
      draw(mirror(Array.from({ length: BARS / 2 }, (_, i) => 0.5 - i * 0.025)))
      return undefined
    }

    const startMic = async () => {
      if (prefersSynthetic() || !navigator.mediaDevices?.getUserMedia) return
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        if (stopped) return
        const Context = window.AudioContext || window.webkitAudioContext
        audio = new Context()
        analyser = audio.createAnalyser()
        analyser.fftSize = 64
        analyser.smoothingTimeConstant = 0.6
        data = new Uint8Array(analyser.frequencyBinCount)
        audio.createMediaStreamSource(stream).connect(analyser)
      } catch {
        // Izin ditolak atau mikrofon sedang dipakai: tetap jalan dengan mode tiruan.
        analyser = null
      }
    }

    startMic()
    frame = requestAnimationFrame(loop)

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((track) => track.stop())
      audio?.close().catch(() => {})
    }
  }, [active])

  return <canvas ref={canvasRef} className={`block h-12 w-full max-w-80 ${center ? 'mx-auto' : ''}`} aria-hidden="true" />
}
