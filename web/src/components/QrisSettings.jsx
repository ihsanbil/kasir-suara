import { useEffect, useRef, useState } from 'react'
import { QrCode, ImageUp, Trash2, CircleCheck } from 'lucide-react'
import { readQris } from '../lib/qris.js'
import { readQrFromImage } from '../services/qrisImage.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'

/**
 * Pemasangan QRIS toko: pemilik mengunggah atau memotret QRIS statisnya sekali.
 * Setelah itu kasir menampilkan QRIS dengan nominal yang sudah terisi.
 */
export function QrisSettings({ bare = false }) {
  const { settings, update } = useSettings()
  const toast = useToast()
  const fileRef = useRef(null)
  const sectionRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  let info = null
  try {
    info = settings.qrisPayload ? readQris(settings.qrisPayload) : null
  } catch {
    info = null
  }

  // Tautan "Pasang QRIS toko" dari kasir langsung menggulir ke bagian ini.
  useEffect(() => {
    if (window.location.hash === '#qris') sectionRef.current?.scrollIntoView({ block: 'start' })
  }, [])

  const onFile = async (file) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const payload = (await readQrFromImage(file)).trim()
      const read = readQris(payload)
      if (read.dynamic) throw new Error('Ini QRIS bernominal sekali pakai. Unggah QRIS statis toko yang biasa ditempel di meja.')
      await update('qrisPayload', payload)
      toast(`QRIS ${read.merchant || 'toko'} terpasang`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section ref={sectionRef} id={bare ? undefined : 'qris'} className={bare ? '' : 'panel scroll-mt-24 p-5'} aria-labelledby={bare ? undefined : 'judul-qris'}>
      {!bare && (
        <h2 id="judul-qris" className="mb-1 flex items-center gap-2 font-bold">
          <QrCode size={18} aria-hidden="true" /> QRIS toko
        </h2>
      )}
      <p className="mb-4 text-kecil text-abu">
        Unggah foto QRIS statis tokomu sekali saja. Saat pembeli bayar QRIS, kasir menampilkan kode dengan nominal yang sudah terisi, jadi pembeli tidak perlu mengetik jumlahnya. Uang tetap masuk ke rekening QRIS-mu seperti biasa.
      </p>
      {info ? (
        <div className="flex items-start gap-3 rounded-xl bg-rolling-soft p-3">
          <CircleCheck size={20} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{info.merchant || 'QRIS toko'}</p>
            <p className="text-kecil text-abu">{info.city ? `${info.city}. ` : ''}Siap dipakai di kasir.</p>
          </div>
        </div>
      ) : (
        <p className="rounded-xl bg-lantai p-3 text-kecil text-abu">Belum ada QRIS yang dipasang.</p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai">
          {error}
        </p>
      )}
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={busy}>
          <ImageUp size={18} aria-hidden="true" />
          {busy ? 'Membaca gambar' : info ? 'Ganti gambar QRIS' : 'Unggah gambar QRIS'}
        </button>
        {info && (
          <button type="button" className="btn btn-quiet" onClick={() => update('qrisPayload', '')}>
            <Trash2 size={18} aria-hidden="true" />
            Lepas
          </button>
        )}
      </div>
      <p className="mt-3 text-kecil text-abu">Aplikasi tidak bisa memastikan uang sudah masuk. Tetap cek notifikasi di aplikasi QRIS-mu sebelum menyimpan transaksi.</p>
    </section>
  )
}
