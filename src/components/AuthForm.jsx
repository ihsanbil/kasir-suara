import { useState } from 'react'
import { Eye, EyeOff, LogIn, MailCheck, UserPlus } from 'lucide-react'
import { Field } from './ui.jsx'
import { signIn, signUp } from '../services/cloud.js'
import { useToast } from '../hooks/useToast.jsx'

const HEADINGS = {
  daftar: ['Bikin akun dulu, gratis', 'Pakai email yang biasa kamu buka.'],
  masuk: ['Selamat datang lagi', 'Masuk pakai email dan kata sandimu.'],
}

/** Formulir masuk dan daftar akun pemilik, dipakai di layar awal dan di Pengaturan. */
export function AuthForm({ large = false, initialMode = 'masuk' }) {
  const toast = useToast()
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('')

  const switchTo = (value) => {
    setMode(value)
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setSentTo('')
    try {
      if (mode === 'daftar') {
        const { needsConfirm } = await signUp(email.trim(), password)
        if (needsConfirm) {
          setSentTo(email.trim())
          setMode('masuk')
        } else toast('Akunmu sudah jadi. Selamat datang di Wara!')
      } else {
        await signIn(email.trim(), password)
        toast('Berhasil masuk. Selamat jualan!')
      }
      setPassword('')
    } catch (err) {
      setError(err.message)
      // Email sudah terdaftar: langsung pindahkan ke Masuk supaya tidak bingung.
      if (/sudah terdaftar/i.test(err.message)) setMode('masuk')
    } finally {
      setBusy(false)
    }
  }

  const field = large ? 'input min-h-14 text-sedang' : 'input'
  const [heading, sub] = HEADINGS[mode]
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="relative grid grid-cols-2 rounded-xl bg-lantai p-1" role="group" aria-label="Pilih masuk atau daftar">
        <span
          className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-kertas shadow-sm transition-transform duration-200 ease-out ${mode === 'daftar' ? 'translate-x-full' : ''}`}
          aria-hidden="true"
        />
        {[
          ['masuk', 'Masuk'],
          ['daftar', 'Daftar baru'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => switchTo(value)}
            className={`relative min-h-12 rounded-lg font-semibold transition-colors ${mode === value ? 'text-tinta' : 'text-abu'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {large && (
        <div key={mode} className="muncul pt-1">
          <h2 className="text-sedang font-bold">{heading}</h2>
          <p className="text-abu">{sub}</p>
        </div>
      )}

      {sentTo && (
        <div className="flex items-start gap-3 rounded-xl bg-rolling-soft p-3 muncul" role="status">
          <MailCheck size={22} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
          <p>
            <span className="block font-bold">Cek email kamu ya</span>
            Kami kirim tautan ke <strong className="break-all">{sentTo}</strong>. Tekan tautannya, lalu kembali ke sini dan masuk.
          </p>
        </div>
      )}

      <Field label="Email">
        {(props) => (
          <input
            {...props}
            className={field}
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="contoh: busri@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        )}
      </Field>
      <Field label="Kata sandi" hint={mode === 'daftar' ? 'Minimal 6 huruf atau angka. Beda dengan PIN pemilik ya.' : undefined}>
        {(props) => (
          <div className="relative">
            <input
              {...props}
              className={`${field} w-full pr-14`}
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
            <button
              type="button"
              className="icon-btn absolute top-1/2 right-1.5 size-11 -translate-y-1/2"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            </button>
          </div>
        )}
      </Field>
      {error && (
        <p role="alert" className="rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai muncul">
          {error}
        </p>
      )}
      <button type="submit" className={`btn btn-primary ${large ? 'min-h-14 text-sedang' : ''}`} disabled={busy || !email.trim() || password.length < 6}>
        {mode === 'daftar' ? <UserPlus size={20} aria-hidden="true" /> : <LogIn size={20} aria-hidden="true" />}
        {busy ? 'Sebentar ya' : mode === 'daftar' ? 'Daftar sekarang' : 'Masuk'}
      </button>
      {large && (
        <p className="text-center text-abu">
          {mode === 'daftar' ? 'Sudah punya akun? ' : 'Belum punya akun? '}
          <button type="button" className="font-semibold text-rolling underline underline-offset-4" onClick={() => switchTo(mode === 'daftar' ? 'masuk' : 'daftar')}>
            {mode === 'daftar' ? 'Masuk di sini' : 'Daftar dulu'}
          </button>
        </p>
      )}
    </form>
  )
}
