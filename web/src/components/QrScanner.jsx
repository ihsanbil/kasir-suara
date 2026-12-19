import { useEffect, useRef, useState } from 'react'
import { ImageUp, CameraOff } from 'lucide-react'
import { readQrFromImage } from '../services/qrisImage.js'

/**
 * Pemindai kode QR dari kamera belakang. Memakai BarcodeDetector bawaan Chrome
 * bila ada, dan jsQR sebagai cadangan. Bila kamera ditolak, kode tetap bisa
 * dibaca dari foto.
 */
export function QrScanner({ onResult, hint }) {
  const videoRef = useRef(null)
  const [status, setStatus] = useState('starting')
  const doneRef = useRef(false)
  const onResultRef = useRef(onResult)
  useEffect(() => {
    onResultRef.current = onResult
  }, [onResult])

  useEffect(() => {
    let stream = null
    let timer = 0
    let stopped = false
    let detector = null
    let jsQR = null
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    const finish = (text) => {
      if (doneRef.current) return
      doneRef.current = true
      onResultRef.current?.(text)
    }

    const scan = async () => {
      if (stopped || doneRef.current) return
      const video = videoRef.current
      if (video && video.readyState >= 2) {
        try {
          if (detector) {
            const [code] = await detector.detect(video)
            if (code?.rawValue) return finish(code.rawValue)
          } else if (jsQR) {
            const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight))
            canvas.width = Math.round(video.videoWidth * scale)
            canvas.height = Math.round(video.videoHeight * scale)
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
            const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
            const result = jsQR(data, width, height)
            if (result?.data) return finish(result.data)
          }
        } catch {
          // bingkai ini gagal dibaca, coba bingkai berikutnya
        }
      }
      timer = setTimeout(scan, 250)
    }

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('denied')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (stopped) return
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
        if ('BarcodeDetector' in window) {
          try {
            detector = new window.BarcodeDetector({ formats: ['qr_code'] })
          } catch {
            detector = null
          }
        }
        if (!detector) jsQR = (await import('jsqr')).default
        setStatus('scanning')
        scan()
      } catch {
        setStatus('denied')
      }
    }
    start()
    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const fromPhoto = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await readQrFromImage(file)
      if (!doneRef.current) {
        doneRef.current = true
        onResultRef.current?.(text)
      }
    } catch (error) {
      setStatus('photo-failed')
      console.warn(error)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {status === 'denied' ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-lantai px-4 py-8 text-center">
          <CameraOff size={28} className="text-abu" aria-hidden="true" />
          <p className="text-kecil">Kamera tidak bisa dibuka. Izinkan kamera di pengaturan situs, atau ambil dari foto di bawah.</p>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-tinta">
          <video ref={videoRef} className="aspect-square w-full object-cover" playsInline muted aria-label="Tampilan kamera" />
          <div className="pointer-events-none absolute inset-[15%] rounded-2xl border-4 border-terpal/90" aria-hidden="true" />
        </div>
      )}
      <p className="text-center text-kecil text-abu" aria-live="polite">
        {status === 'photo-failed' ? 'Kode QR di foto tidak terbaca. Coba foto lebih dekat dan tidak buram.' : hint}
      </p>
      <label className="btn btn-quiet cursor-pointer">
        <ImageUp size={18} aria-hidden="true" />
        Ambil dari foto
        <input type="file" accept="image/*" className="sr-only" onChange={fromPhoto} />
      </label>
    </div>
  )
}
