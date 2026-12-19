import { useState } from 'react'
import { LogIn, UserPlus } from 'lucide-react'
import { Field } from './ui.jsx'
import { signIn, signUp } from '../services/cloud.js'
import { useToast } from '../hooks/useToast.jsx'

/** Formulir masuk dan daftar akun pemilik, dipakai di layar awal dan di Pengaturan. */
export function AuthForm({ large = false, initialMode = 'masuk' }) {
  const toast = useToast()
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setInfo('')
    try {
      if (mode === 'daftar') {
        const { needsConfirm } = await signUp(email.trim(), password)
        if (needsConfirm) {
          setInfo(`Akun dibuat. Buka email ${email.trim()}, tekan tautan konfirmasi, lalu kembali ke sini dan masuk.`)
          setMode('masuk')
        } else toast('Akun dibuat. Selamat datang di Wara.')
      } else {
        await signIn(email.trim(), password)
        toast('Berhasil masuk')
      }
      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const field = large ? 'input min-h-14 text-sedang' : 'input'
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-lantai p-1" role="group" aria-label="Pilih masuk atau daftar">
        {[
          ['masuk', 'Masuk'],
          ['daftar', 'Daftar baru'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => {
              setMode(value)
              setError('')
            }}
            className={`min-h-12 rounded-lg font-semibold ${mode === value ? 'bg-kertas shadow-sm' : 'text-abu'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <Field label="Email">
        {(props) => <input {...props} className={field} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
      </Field>
      <Field label="Kata sandi" hint={mode === 'daftar' ? 'Minimal 6 karakter. Ini berbeda dari PIN pemilik.' : undefined}>
        {(props) => (
          <input
            {...props}
            className={field}
            type="password"
            autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        )}
      </Field>
      {error && (
        <p role="alert" className="rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai">
          {error}
        </p>
      )}
      {info && <p className="rounded-xl bg-rolling-soft p-3 text-kecil">{info}</p>}
      <button type="submit" className={`btn btn-primary ${large ? 'min-h-14 text-sedang' : ''}`} disabled={busy || !email.trim() || password.length < 6}>
        {mode === 'daftar' ? <UserPlus size={20} aria-hidden="true" /> : <LogIn size={20} aria-hidden="true" />}
        {busy ? 'Sebentar' : mode === 'daftar' ? 'Daftar' : 'Masuk'}
      </button>
    </form>
  )
}
