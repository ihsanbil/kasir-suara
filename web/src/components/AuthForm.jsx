import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, LogIn, MailCheck, RotateCw, ShieldCheck, UserPlus } from 'lucide-react'
import { Field } from './ui.jsx'
import { emailNotConfirmed, resendConfirmation, signIn, signUp, verifySignupCode } from '../services/cloud.js'
import { useToast } from '../hooks/useToast.jsx'

const HEADINGS = {
  daftar: ['Bikin akun dulu, gratis', 'Pakai email yang biasa kamu buka. Kami kirim kode untuk mengaktifkannya.'],
  masuk: ['Selamat datang lagi', 'Masuk pakai email dan kata sandimu.'],
}

/**
 * Formulir masuk dan daftar akun pemilik, dipakai di layar awal dan di Pengaturan.
 * Daftar wajib mengaktifkan email: setelah daftar, kode dari email diketik di sini.
 */
export function AuthForm({ large = false, initialMode = 'masuk' }) {
  const toast = useToast()
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Pemberitahuan ramah (bukan galat), misalnya email yang ternyata sudah terdaftar.
  const [notice, setNotice] = useState('')
  // Email yang menunggu diaktifkan dengan kode.
  const [pending, setPending] = useState('')
  const [code, setCode] = useState('')
  const [resent, setResent] = useState(false)

  const switchTo = (value) => {
    setMode(value)
    setError('')
    setNotice('')
  }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (mode === 'daftar') {
        const { needsConfirm } = await signUp(email.trim(), password)
        if (needsConfirm) setPending(email.trim())
        else toast('Akunmu sudah jadi. Selamat datang di Wara!')
      } else {
        await signIn(email.trim(), password)
        toast('Berhasil masuk. Selamat jualan!')
      }
      setPassword('')
    } catch (err) {
      // Email sudah terdaftar: beri tahu dengan tenang dan pindahkan ke Masuk,
      // emailnya tetap terisi supaya tinggal ketik kata sandi.
      if (/sudah terdaftar/i.test(err.message)) {
        setMode('masuk')
        setPassword('')
        setNotice(email.trim())
      } else {
        setError(err.message)
      }
      // Belum diaktifkan: buka langkah kode.
      if (emailNotConfirmed(err.message)) setPending(email.trim())
    } finally {
      setBusy(false)
    }
  }

  const verify = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await verifySignupCode(pending, code.trim())
      toast('Emailmu sudah aktif. Selamat datang di Wara!')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setBusy(true)
    setError('')
    try {
      await resendConfirmation(pending)
      setResent(true)
      toast('Kode baru sudah dikirim')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const field = large ? 'input min-h-14 text-sedang' : 'input'
  const noticeBox = notice && (
    <div role="status" className="flex gap-3 rounded-xl bg-rolling-soft p-3 text-kecil muncul">
      <MailCheck size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p>
        <span className="block font-bold">Email ini sudah terdaftar</span>
        <span className="break-all">{notice}</span> sudah punya akun Wara. Silakan masuk dengan kata sandinya.
      </p>
    </div>
  )
  const errorBox = error && (
    <p role="alert" className="rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai muncul">
      {error}
    </p>
  )

  if (pending) {
    return (
      <form onSubmit={verify} className="flex flex-col gap-3 muncul">
        <span className="grid size-14 place-items-center rounded-2xl bg-rolling-soft text-rolling">
          <MailCheck size={28} aria-hidden="true" />
        </span>
        <div>
          <h2 className={`${large ? 'text-sedang' : ''} font-bold`}>Cek emailmu ya</h2>
          <p className="text-abu">
            Kami kirim kode aktivasi ke <strong className="break-all text-tinta">{pending}</strong>. Ketik kodenya di bawah. Kalau tidak ada, cek folder Spam atau Promosi.
          </p>
        </div>
        <Field label="Kode dari email">
          {(props) => (
            <input
              {...props}
              className={`${field} text-center font-struk text-judul tracking-[0.4em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
              autoFocus
            />
          )}
        </Field>
        {errorBox}
        <button type="submit" className={`btn btn-primary ${large ? 'min-h-14 text-sedang' : ''}`} disabled={busy || code.length < 6}>
          <ShieldCheck size={20} aria-hidden="true" />
          {busy ? 'Sebentar ya' : 'Aktifkan akun'}
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={resend}>
          <RotateCw size={18} aria-hidden="true" />
          {resent ? 'Kirim ulang lagi' : 'Kirim ulang kode'}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy}
          onClick={() => {
            setPending('')
            setCode('')
            setError('')
            setResent(false)
          }}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          Ganti email
        </button>
      </form>
    )
  }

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
      {noticeBox}
      {errorBox}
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
