import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LockKeyhole, KeyRound, ArrowLeft } from 'lucide-react'
import { unlockOwner } from '../hooks/useRole.js'
import { resetWithRecovery, verifyOwnerPin } from '../services/ownerPin.js'
import { useToast } from '../hooks/useToast.jsx'

/** Layar kunci untuk halaman pemilik saat aplikasi dipakai dalam mode kasir. */
export function OwnerGate() {
  const toast = useToast()
  const [pin, setPin] = useState('')
  const [forgot, setForgot] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const explain = (wait) =>
    wait > 0 ? `Terlalu banyak salah. Coba lagi dalam ${wait} detik.` : forgot ? 'Kode cadangan belum cocok.' : 'PIN belum cocok. Coba lagi.'

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    if (forgot) {
      const result = await resetWithRecovery(code)
      if (result.ok) {
        unlockOwner()
        toast('PIN dilepas. Pasang PIN baru di Pengaturan.')
      } else setError(explain(result.wait))
    } else {
      const result = await verifyOwnerPin(pin)
      if (result.ok) unlockOwner()
      else setError(explain(result.wait))
      setPin('')
    }
    setBusy(false)
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center py-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-rolling-soft text-rolling">
        <LockKeyhole size={30} aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-judul font-bold">Khusus pemilik</h1>
      <p className="mt-1 text-abu">
        {forgot ? 'Ketik kode cadangan yang dicatat saat PIN dipasang.' : 'Masukkan PIN pemilik untuk membuka halaman ini.'}
      </p>
      <form className="mt-6 flex w-full flex-col gap-3" onSubmit={submit}>
        {forgot ? (
          <>
            <label htmlFor="kode-cadangan" className="sr-only">
              Kode cadangan
            </label>
            <input
              id="kode-cadangan"
              className="input min-h-14 text-center text-sedang tracking-widest uppercase"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ABCD-EFGH"
              autoComplete="off"
              autoFocus
            />
          </>
        ) : (
          <>
            <label htmlFor="pin-pemilik" className="sr-only">
              PIN pemilik
            </label>
            <input
              id="pin-pemilik"
              className="input min-h-14 text-center text-judul tracking-[0.5em]"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              autoComplete="off"
              autoFocus
            />
          </>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary min-h-14 text-sedang" disabled={busy || (forgot ? !code.trim() : pin.length < 4)}>
          <KeyRound size={20} aria-hidden="true" />
          {forgot ? 'Lepas PIN' : 'Buka'}
        </button>
        <button
          type="button"
          className="btn btn-ghost min-h-12"
          onClick={() => {
            setForgot((v) => !v)
            setError('')
          }}
        >
          {forgot ? 'Pakai PIN' : 'Lupa PIN?'}
        </button>
        <Link to="/" className="btn btn-quiet min-h-12">
          <ArrowLeft size={18} aria-hidden="true" />
          Kembali ke kasir
        </Link>
      </form>
    </div>
  )
}
