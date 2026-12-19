import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, Check, FileScan, PackagePlus, Sparkles, Type, PartyPopper, LogIn } from 'lucide-react'
import { Sheet } from './Sheet.jsx'
import { QrisSettings } from './QrisSettings.jsx'
import { NotaImport } from './NotaImport.jsx'
import { db } from '../db/database.js'
import { BUSINESS_KINDS } from '../lib/business.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { seedSampleData } from '../services/seed.js'
import { speak } from '../hooks/speak.js'
import { useCloud } from '../hooks/useCloud.js'
import { setGuest } from '../services/cloud.js'

const STEPS = 4

/**
 * Pengaturan awal: jendela yang muncul saat aplikasi pertama dibuka.
 * Satu hal per langkah, tombol besar, dan setiap langkah bisa dilewati,
 * supaya pemilik yang jarang memakai HP pun bisa menyelesaikannya sendiri.
 * Bisa dibuka lagi dari Pengaturan, "Ulangi pengaturan awal".
 */
export function SetupWizard({ onNavigate }) {
  const { settings, update } = useSettings()
  const toast = useToast()
  const cloud = useCloud()
  const products = useLiveQuery(() => db.products.toArray(), [])
  const [step, setStep] = useState(1)
  const [name, setName] = useState(settings.storeName === 'Warung Saya' ? '' : settings.storeName ?? '')
  const [kind, setKind] = useState(settings.businessKind ?? null)
  const [busy, setBusy] = useState(false)
  const [nota, setNota] = useState(false)
  const productCount = products?.length ?? 0

  const saveProfile = async () => {
    const chosen = BUSINESS_KINDS[kind]
    await update('storeName', name.trim() || 'Warung Saya')
    if (chosen) {
      await update('businessKind', kind)
      await update('businessType', chosen.label)
    }
  }

  const finish = async (to = '/') => {
    setBusy(true)
    await saveProfile()
    await update('onboarded', true)
    await update('setupDone', true)
    speak(`Selamat datang di ${name.trim() || 'Wara'}. Tekan tombol mikrofon untuk mulai.`)
    onNavigate?.(to)
  }

  const skipAll = async () => {
    await saveProfile()
    await update('onboarded', true)
    await update('setupDone', true)
  }

  const useSample = async () => {
    setBusy(true)
    await seedSampleData()
    toast('Contoh warung terisi: barang dan transaksi 90 hari terakhir')
    await finish('/')
  }

  const next = () => setStep((s) => Math.min(STEPS, s + 1))
  const back = () => setStep((s) => Math.max(1, s - 1))

  const titles = {
    1: 'Halo! Nama warungmu apa?',
    2: 'Jualannya seperti apa?',
    3: 'Mau terima bayar QRIS?',
    4: productCount > 0 ? 'Barangnya sudah siap' : 'Sekarang isi barang jualan',
  }

  return (
    <Sheet open closeOnBackdrop={false} onClose={skipAll} title={titles[step]} description={`Langkah ${step} dari ${STEPS}, sebentar saja kok`}>
      <div className="mb-5 flex gap-2" aria-hidden="true">
        {Array.from({ length: STEPS }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${i < step ? 'bg-rolling' : 'bg-garis'}`} />
        ))}
      </div>

      <div key={nota ? 'nota' : step} className="muncul">
      {step === 1 && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            next()
          }}
        >
          <p className="text-abu">Nama ini muncul di struk dan pesan WhatsApp. Bisa diganti kapan saja kok.</p>
          <label htmlFor="setup-nama" className="sr-only">
            Nama usaha
          </label>
          <input
            id="setup-nama"
            className="input min-h-14 text-sedang"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Misalnya Warung Bu Sri"
            autoComplete="organization"
          />
          <button
            type="button"
            className="flex min-h-16 items-center gap-4 rounded-2xl bg-kertas p-3 text-left ring-2 ring-garis"
            onClick={() => update('largeText', !settings.largeText)}
            aria-pressed={Boolean(settings.largeText)}
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-terpal-soft text-tinta">
              <Type size={22} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Huruf besar</span>
              <span className="block text-kecil text-abu">{settings.largeText ? 'Menyala. Tulisannya jadi lebih besar.' : 'Ketuk kalau tulisannya terasa kecil.'}</span>
            </span>
            <span className={`relative h-8 w-14 shrink-0 rounded-full ${settings.largeText ? 'bg-rolling' : 'bg-tepi'}`} aria-hidden="true">
              <span className={`absolute top-1 left-1 size-6 rounded-full bg-white transition-transform ${settings.largeText ? 'translate-x-6' : ''}`} />
            </span>
          </button>
          <button type="submit" className="btn btn-primary min-h-14 text-sedang">
            Lanjut
            <ArrowRight size={20} aria-hidden="true" />
          </button>
          {cloud.guest && !cloud.user && (
            <button type="button" className="btn btn-ghost min-h-12" onClick={() => setGuest(false)}>
              <ArrowLeft size={18} aria-hidden="true" />
              Kembali ke layar masuk
            </button>
          )}
        </form>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-3">
          <p className="text-abu">Pilih yang paling mirip, nanti menu dan contohnya ikut menyesuaikan.</p>
          <ul className="flex flex-col gap-2.5">
            {Object.entries(BUSINESS_KINDS).map(([key, item]) => (
              <li key={key}>
                <button
                  type="button"
                  aria-pressed={kind === key}
                  onClick={() => setKind(key)}
                  className={`flex min-h-16 w-full items-center gap-4 rounded-2xl bg-kertas p-3 text-left ring-2 transition-colors ${
                    kind === key ? 'ring-rolling' : 'ring-garis hover:ring-tepi'
                  }`}
                >
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${kind === key ? 'bg-rolling text-white' : 'bg-rolling-soft text-rolling'}`}>
                    <item.icon size={22} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{item.label}</span>
                    <span className="block text-kecil text-abu">{item.hint}</span>
                  </span>
                  {kind === key && <Check size={22} className="text-rolling" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-3">
            <button type="button" className="btn btn-quiet min-h-14" onClick={back}>
              Kembali
            </button>
            <button type="button" className="btn btn-primary min-h-14 flex-1 text-sedang" disabled={!kind} onClick={next}>
              Lanjut
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col gap-3">
          <QrisSettings bare />
          <div className="mt-2 flex gap-3">
            <button type="button" className="btn btn-quiet min-h-14" onClick={back}>
              Kembali
            </button>
            <button type="button" className={`btn min-h-14 flex-1 text-sedang ${settings.qrisPayload ? 'btn-primary' : 'btn-quiet'}`} onClick={next}>
              {settings.qrisPayload ? 'Lanjut' : 'Nanti saja'}
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {step === 4 && !nota && (
        <div className="flex flex-col gap-3">
          {productCount > 0 ? (
            <p className="flex items-start gap-3 rounded-xl bg-rolling-soft p-3">
              <PartyPopper size={20} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
              <span>Sudah ada {productCount} barang di toko. Kamu bisa langsung jualan, atau tambah barang dari nota belanja.</span>
            </p>
          ) : (
            <p className="text-abu">Paling gampang: foto nota belanja dari grosir. Nama barang, harga modal, dan stoknya langsung masuk, nggak perlu diketik.</p>
          )}
          <button type="button" className={`btn min-h-14 text-sedang ${productCount > 0 ? 'btn-quiet' : 'btn-primary'}`} disabled={busy} onClick={() => setNota(true)}>
            <FileScan size={20} aria-hidden="true" />
            Foto nota belanja
          </button>
          {productCount === 0 && (
            <>
              <button type="button" className="btn btn-quiet min-h-14 text-sedang" disabled={busy} onClick={useSample}>
                <Sparkles size={20} aria-hidden="true" />
                Coba dengan contoh warung
              </button>
              <button type="button" className="btn btn-ghost min-h-12" disabled={busy} onClick={() => finish('/produk?tambah=1')}>
                <PackagePlus size={18} aria-hidden="true" />
                Ketik barang satu per satu
              </button>
              {!cloud.user && (
                <button type="button" className="btn btn-ghost min-h-12" disabled={busy} onClick={() => finish('/pengaturan#akun')}>
                  <LogIn size={18} aria-hidden="true" />
                  Sudah punya akun? Ambil data dari akun
                </button>
              )}
            </>
          )}
          {productCount > 0 && (
            <button type="button" className="btn btn-primary min-h-14 text-sedang" disabled={busy} onClick={() => finish('/')}>
              <Check size={20} aria-hidden="true" />
              Selesai, mulai jualan
            </button>
          )}
          <button type="button" className="btn btn-ghost min-h-12" onClick={back}>
            Kembali
          </button>
        </div>
      )}

      {step === 4 && nota && (
        <NotaImport
          products={products ?? []}
          onDone={(message) => {
            toast(message)
            setNota(false)
          }}
        />
      )}
      </div>
    </Sheet>
  )
}
