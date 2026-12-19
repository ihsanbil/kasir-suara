import { useEffect, useRef, useState } from 'react'
import { Cloud, CloudOff, LogIn, LogOut, RefreshCw, UserPlus, CircleCheck, TriangleAlert } from 'lucide-react'
import { Field } from './ui.jsx'
import { useCloud } from '../hooks/useCloud.js'
import { pullFromCloud, pushToCloud, signIn, signOut, signUp, uploadNow } from '../services/cloud.js'
import { useToast } from '../hooks/useToast.jsx'
import { formatDateTime } from '../lib/format.js'

const STATE_TEXT = {
  checking: 'Memeriksa data di akun',
  pending: 'Ada perubahan, sebentar lagi disimpan ke akun',
  saving: 'Menyimpan ke akun',
  saved: 'Tersimpan di akun',
  error: 'Belum tersimpan',
}

/**
 * Akun pemilik: masuk supaya data toko tersimpan online dan bisa dibuka di
 * HP lain. Tanpa akun, aplikasi tetap jalan dan data tetap di HP ini.
 */
export function CloudAccount() {
  const cloud = useCloud()
  const toast = useToast()
  const [mode, setMode] = useState('masuk')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const ref = useRef(null)

  // Tautan "/pengaturan#akun" dari pengaturan awal atau peringatan langsung menggulir ke sini.
  useEffect(() => {
    if (window.location.hash === '#akun') ref.current?.scrollIntoView({ block: 'start' })
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setInfo('')
    try {
      if (mode === 'daftar') {
        const { needsConfirm } = await signUp(email.trim(), password)
        if (needsConfirm) setInfo(`Akun dibuat. Buka email ${email.trim()}, tekan tautan konfirmasi, lalu kembali ke sini dan tekan Masuk.`)
        else toast('Akun dibuat dan sudah masuk')
      } else {
        await signIn(email.trim(), password)
        toast('Berhasil masuk. Data toko disimpan ke akun.')
      }
      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const run = async (fn, message) => {
    setBusy(true)
    try {
      await fn()
      if (message) toast(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section ref={ref} id="akun" className="panel scroll-mt-24 p-5" aria-labelledby="judul-akun">
      <h2 id="judul-akun" className="mb-1 flex items-center gap-2 font-bold">
        <Cloud size={18} aria-hidden="true" /> Akun dan simpan online
      </h2>
      <p className="mb-4 text-kecil text-abu">
        Masuk ke akun supaya data toko tersimpan online dan bisa dibuka di HP lain. Tanpa akun pun aplikasi tetap jalan, dan data tetap di HP ini. Saat tidak ada internet, perubahan disimpan dulu di HP lalu dikirim saat internet kembali.
      </p>

      {cloud.user ? (
        <>
          <div className="flex items-start gap-3 rounded-xl bg-rolling-soft p-3">
            {cloud.state === 'error' ? (
              <CloudOff size={20} className="mt-0.5 shrink-0 text-cabai" aria-hidden="true" />
            ) : (
              <CircleCheck size={20} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{cloud.user.email}</p>
              <p className="text-kecil text-abu" aria-live="polite">
                {STATE_TEXT[cloud.state] ?? 'Terhubung'}
                {cloud.state === 'saved' && cloud.lastSync ? `, ${formatDateTime(new Date(cloud.lastSync).getTime())}` : ''}
                {cloud.state === 'error' && cloud.error ? `. ${cloud.error}` : ''}
              </p>
            </div>
          </div>

          {cloud.conflict && (
            <div className="mt-3 rounded-xl bg-terpal-soft p-3" role="alert">
              <p className="flex items-start gap-2 font-semibold">
                <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                Data di akun dan di HP ini sama-sama berubah.
              </p>
              <p className="mt-1 text-kecil">
                Salinan di akun terakhir disimpan dari {cloud.conflict.device || 'perangkat lain'} pada {formatDateTime(new Date(cloud.conflict.remoteAt).getTime())}. Pilih data yang dipakai. Yang tidak dipilih akan ditimpa.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(pullFromCloud, 'Data dari akun dipakai di HP ini')}>
                  Pakai data dari akun
                </button>
                <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => run(pushToCloud, 'Data HP ini disimpan ke akun')}>
                  Pakai data HP ini
                </button>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-quiet" disabled={busy || Boolean(cloud.conflict)} onClick={() => run(uploadNow, 'Data disimpan ke akun')}>
              <RefreshCw size={18} aria-hidden="true" />
              Simpan sekarang
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(signOut, 'Keluar dari akun. Data tetap ada di HP ini.')}>
              <LogOut size={18} aria-hidden="true" />
              Keluar dari akun
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit}>
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-lantai p-1" role="group" aria-label="Pilih masuk atau daftar">
            {[
              ['masuk', 'Sudah punya akun'],
              ['daftar', 'Buat akun baru'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => {
                  setMode(value)
                  setError('')
                  setInfo('')
                }}
                className={`min-h-11 rounded-lg font-semibold ${mode === value ? 'bg-kertas shadow-sm' : 'text-abu'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Email">
              {(props) => <input {...props} className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
            </Field>
            <Field label="Kata sandi">
              {(props) => (
                <input
                  {...props}
                  className="input"
                  type="password"
                  autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  required
                  aria-describedby="sandi-keterangan"
                />
              )}
            </Field>
            <button type="submit" className="btn btn-primary" disabled={busy || !email.trim() || password.length < 6}>
              {mode === 'daftar' ? <UserPlus size={18} aria-hidden="true" /> : <LogIn size={18} aria-hidden="true" />}
              {busy ? 'Sebentar' : mode === 'daftar' ? 'Daftar' : 'Masuk'}
            </button>
          </div>
          <p id="sandi-keterangan" className="field-hint">
            Kata sandi minimal 6 karakter. Ini berbeda dari PIN pemilik.
          </p>
          {error && (
            <p role="alert" className="mt-2 rounded-xl bg-cabai-soft p-3 text-kecil font-semibold text-cabai">
              {error}
            </p>
          )}
          {info && <p className="mt-2 rounded-xl bg-rolling-soft p-3 text-kecil">{info}</p>}
        </form>
      )}
    </section>
  )
}
