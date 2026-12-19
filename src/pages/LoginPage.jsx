import { ArrowRight } from 'lucide-react'
import { AuthForm } from '../components/AuthForm.jsx'
import { setGuest } from '../services/cloud.js'

/**
 * Layar pertama Wara: masuk atau daftar akun pemilik supaya data toko
 * tersimpan online dan bisa dibuka di HP lain. Juri atau orang yang hanya
 * ingin mencoba bisa masuk tanpa akun; datanya lalu hanya ada di HP itu.
 */
export default function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-lantai px-5 py-8">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="size-14" />
          <div>
            <h1 className="text-judul font-bold leading-tight">Wara</h1>
            <p className="text-abu">Kasir suara untuk warung</p>
          </div>
        </div>
        <p className="mt-6 text-sedang">Masuk atau daftar dulu supaya data warungmu tersimpan aman dan bisa dibuka di HP lain.</p>
        <div className="panel mt-5 p-5">
          <AuthForm large initialMode="daftar" />
        </div>
        <button type="button" className="btn btn-ghost mt-4 min-h-12" onClick={() => setGuest(true)}>
          Coba dulu tanpa akun
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        <p className="mt-1 text-center text-kecil text-abu">Tanpa akun, data hanya tersimpan di HP ini. Akun bisa dibuat nanti di Pengaturan.</p>
      </div>
    </main>
  )
}
