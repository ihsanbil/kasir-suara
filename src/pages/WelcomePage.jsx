import { useState } from 'react'
import { ArrowRight, Check, PackagePlus, Sparkles, Type } from 'lucide-react'
import { BUSINESS_KINDS } from '../lib/business.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { seedSampleData } from '../services/seed.js'
import { speak } from '../hooks/speak.js'

/**
 * Kenalan di awal: tiga langkah besar dan jelas, satu hal per layar,
 * supaya pemilik warung yang jarang memakai HP pun tidak bingung.
 */
export default function WelcomePage({ onDone }) {
  const { settings, update } = useSettings()
  const [step, setStep] = useState(1)
  const [name, setName] = useState(settings.storeName === 'Warung Saya' ? '' : settings.storeName)
  const [kind, setKind] = useState(settings.businessKind ?? null)
  const [busy, setBusy] = useState(false)

  const finish = async (withSample) => {
    setBusy(true)
    const chosen = BUSINESS_KINDS[kind]
    await update('storeName', name.trim() || 'Warung Saya')
    await update('businessKind', kind)
    await update('businessType', chosen.label)
    if (withSample) await seedSampleData()
    await update('onboarded', true)
    speak(`Selamat datang di ${name.trim() || 'Kasir Suara'}. Tekan tombol mikrofon untuk mulai.`)
    onDone(withSample ? '/' : '/produk?tambah=1')
  }

  return (
    <main className="flex min-h-dvh flex-col bg-lantai px-5 py-8">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="size-12" />
          <div>
            <p className="text-sedang font-bold">Kasir Suara</p>
            <p className="text-abu">Langkah {step} dari 3</p>
          </div>
        </div>
        <div className="mt-4 flex gap-2" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <span key={n} className={`h-2 flex-1 rounded-full ${n <= step ? 'bg-rolling' : 'bg-garis'}`} />
          ))}
        </div>

        {step === 1 && (
          <form
            className="mt-10 flex flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault()
              setStep(2)
            }}
          >
            <h1 className="text-judul font-bold">Apa nama usahamu?</h1>
            <p className="mt-1 text-abu">Nama ini tercetak di struk. Bisa diganti kapan saja.</p>
            <label htmlFor="nama-usaha" className="sr-only">
              Nama usaha
            </label>
            <input
              id="nama-usaha"
              className="input mt-6 min-h-14 text-sedang"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Misalnya Warung Bu Sri"
              autoFocus
              autoComplete="organization"
            />
            <button type="submit" className="btn btn-primary mt-auto min-h-14 text-sedang sm:mt-10">
              Lanjut
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          </form>
        )}

        {step === 2 && (
          <div className="mt-10 flex flex-1 flex-col">
            <h1 className="text-judul font-bold">Usahanya seperti apa?</h1>
            <p className="mt-1 text-abu">Pilih yang paling mirip. Aplikasi menyesuaikan menunya.</p>
            <ul className="mt-6 flex flex-col gap-3">
              {Object.entries(BUSINESS_KINDS).map(([key, item]) => (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={kind === key}
                    onClick={() => setKind(key)}
                    className={`flex min-h-18 w-full items-center gap-4 rounded-2xl bg-kertas p-4 text-left ring-2 transition-colors ${
                      kind === key ? 'ring-rolling' : 'ring-garis hover:ring-tepi'
                    }`}
                  >
                    <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${kind === key ? 'bg-rolling text-white' : 'bg-rolling-soft text-rolling'}`}>
                      <item.icon size={24} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sedang font-bold">{item.label}</span>
                      <span className="block text-abu">{item.hint}</span>
                    </span>
                    {kind === key && <Check size={24} className="text-rolling" aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-auto flex gap-3 pt-6 sm:mt-4">
              <button type="button" className="btn btn-quiet min-h-14" onClick={() => setStep(1)}>
                Kembali
              </button>
              <button type="button" className="btn btn-primary min-h-14 flex-1 text-sedang" disabled={!kind} onClick={() => setStep(3)}>
                Lanjut
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-10 flex flex-1 flex-col">
            <h1 className="text-judul font-bold">Mau mulai dari mana?</h1>
            <p className="mt-1 text-abu">Kalau baru mencoba, pakai contoh dulu. Contohnya bisa dihapus nanti.</p>

            <button
              type="button"
              className="mt-6 flex min-h-18 items-center gap-4 rounded-2xl bg-kertas p-4 text-left ring-2 ring-garis"
              onClick={() => update('largeText', !settings.largeText)}
              aria-pressed={Boolean(settings.largeText)}
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-terpal-soft text-tinta">
                <Type size={24} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sedang font-bold">Huruf besar</span>
                <span className="block text-abu">{settings.largeText ? 'Menyala. Tulisan dibuat lebih besar.' : 'Ketuk kalau tulisan terasa kecil.'}</span>
              </span>
              <span className={`relative h-8 w-14 shrink-0 rounded-full ${settings.largeText ? 'bg-rolling' : 'bg-tepi'}`} aria-hidden="true">
                <span className={`absolute top-1 left-1 size-6 rounded-full bg-white transition-transform ${settings.largeText ? 'translate-x-6' : ''}`} />
              </span>
            </button>

            <div className="mt-auto flex flex-col gap-3 pt-6 sm:mt-4">
              <button type="button" className="btn btn-primary min-h-14 text-sedang" disabled={busy} onClick={() => finish(true)}>
                <Sparkles size={20} aria-hidden="true" />
                Coba dengan contoh warung
              </button>
              <button type="button" className="btn btn-quiet min-h-14 text-sedang" disabled={busy} onClick={() => finish(false)}>
                <PackagePlus size={20} aria-hidden="true" />
                Masukkan barang sendiri
              </button>
              <button type="button" className="btn btn-ghost min-h-12" onClick={() => setStep(2)}>
                Kembali
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
