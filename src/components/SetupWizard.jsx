import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, Check, KeyRound, ShieldCheck, FileScan, PackagePlus, Sparkles, Type, PartyPopper, LogIn } from 'lucide-react'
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
import { setOwnerPin } from '../services/ownerPin.js'
import { unlockOwner } from '../hooks/useRole.js'
import { validPin } from '../lib/roles.js'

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
  // Akun baru: buat PIN pemilik dulu, lalu isi profil. Kalau PIN sudah ada (misalnya
  // data diambil dari akun), langkah PIN dilewati.
  const [needsPin] = useState(() => !settings.ownerPinHash)
  const first = needsPin ? 0 : 1
  const total = STEPS + (needsPin ? 1 : 0)
  const [step, setStep] = useState(first)
  const [pin, setPin] = useState('')
  const [pinAgain, setPinAgain] = useState('')
  const [recovery, setRecovery] = useState('')
  const [name, setName] = useState(settings.storeName === 'Warung Saya' ? '' : settings.storeName ?? '')
  const [owner, setOwner] = useState(settings.ownerName ?? '')
  const [kind, setKind] = useState(settings.businessKind ?? null)
  const [busy, setBusy] = useState(false)
  const [nota, setNota] = useState(false)
  const productCount = products?.length ?? 0

  const saveProfile = async () => {
    const chosen = BUSINESS_KINDS[kind]
    await update('storeName', name.trim() || 'Warung Saya')
    await update('ownerName', owner.trim())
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
  const back = () => setStep((s) => Math.max(first, s - 1))

  const savePin = async (e) => {
    e.preventDefault()
    if (!validPin(pin) || pin !== pinAgain) return
    const code = await setOwnerPin(pin)
    // Yang baru membuat PIN tentu pemiliknya, jadi tetap terbuka sebagai pemilik.
    unlockOwner()
    setRecovery(code)
    setPin('')
    setPinAgain('')
  }
  const pinMismatch = pinAgain.length > 0 && pinAgain !== pin
  const pinDigits = (setter) => (e) => setter(e.target.value.replace(/\D/g, '').slice(0, 6))

  const titles = {
    0: recovery ? 'Catat kode cadangan ini' : 'Buat PIN pemilik',
    1: 'Isi profil warungmu',
    2: 'Jualannya seperti apa?',
    3: 'Mau terima bayar QRIS?',
    4: productCount > 0 ? 'Barangnya sudah siap' : 'Sekarang isi barang jualan',
  }

  return (
    <Sheet open closeOnBackdrop={false} onClose={skipAll} title={titles[step]} description={`Langkah ${step - first + 1} dari ${total}, sebentar saja kok`}>
      <div className="mb-5 flex gap-2" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${i <= step - first ? 'bg-rolling' : 'bg-garis'}`} />
        ))}
      </div>

      <div key={nota ? 'nota' : `${step}${recovery ? 'k' : ''}`} className="muncul">
      {step === 0 && !recovery && (
        <form className="flex flex-col gap-4" onSubmit={savePin}>
          {settings.ownerPinHash ? (
            <>
              <p className="flex items-start gap-3 rounded-xl bg-rolling-soft p-3">
                <ShieldCheck size={20} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
                <span>PIN pemilik sudah terpasang.</span>
              </p>
              <button type="button" className="btn btn-primary min-h-14 text-sedang" onClick={next}>
                Lanjut
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <p className="text-abu">PIN ini kunci untuk laporan, harga, dan pengaturan. Karyawan yang jaga kasir cukup bisa jualan, tanpa perlu tahu PIN-nya.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="setup-pin" className="field-label">PIN pemilik</label>
                  <input id="setup-pin" className="input min-h-14 text-sedang tracking-widest" type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={pinDigits(setPin)} aria-describedby="setup-pin-hint" />
                </div>
                <div>
                  <label htmlFor="setup-pin-lagi" className="field-label">Ulangi PIN</label>
                  <input id="setup-pin-lagi" className="input min-h-14 text-sedang tracking-widest" type="password" inputMode="numeric" autoComplete="new-password" value={pinAgain} onChange={pinDigits(setPinAgain)} aria-invalid={pinMismatch} aria-describedby="setup-pin-hint" />
                </div>
              </div>
              <p id="setup-pin-hint" className={`field-hint -mt-2 ${pinMismatch ? 'font-semibold text-cabai' : ''}`}>
                {pinMismatch ? 'Kedua PIN belum sama.' : '4 sampai 6 angka, ketik dua kali yang sama. Jangan pakai tanggal lahir ya.'}
              </p>
              <button type="submit" className="btn btn-primary min-h-14 text-sedang" disabled={!validPin(pin) || pin !== pinAgain}>
                <KeyRound size={20} aria-hidden="true" />
                Pasang PIN
              </button>
              {!cloud.user && (
                <button type="button" className="btn btn-ghost min-h-12" onClick={next}>
                  Nanti saja
                </button>
              )}
              {cloud.guest && !cloud.user && (
                <button type="button" className="btn btn-ghost min-h-12" onClick={() => setGuest(false)}>
                  <ArrowLeft size={18} aria-hidden="true" />
                  Kembali ke layar masuk
                </button>
              )}
            </>
          )}
        </form>
      )}

      {step === 0 && recovery && (
        <div className="flex flex-col gap-4">
          <p className="text-abu">PIN sudah terpasang. Kalau suatu hari lupa PIN, kode ini bisa melepasnya. Kode hanya ditampilkan sekali, jadi tulis di buku atau foto layarnya.</p>
          <p className="rounded-2xl bg-terpal-soft p-4 text-center font-struk text-judul font-bold tracking-widest">{recovery}</p>
          <button
            type="button"
            className="btn btn-primary min-h-14 text-sedang"
            onClick={() => {
              setRecovery('')
              next()
            }}
          >
            Sudah saya catat, lanjut
            <ArrowRight size={20} aria-hidden="true" />
          </button>
        </div>
      )}

      {step === 1 && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            next()
          }}
        >
          <p className="text-abu">Nama warung muncul di struk dan pesan WhatsApp. Bisa diganti kapan saja kok.</p>
          <label htmlFor="setup-nama" className="field-label -mb-2">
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
          <label htmlFor="setup-pemilik" className="field-label -mb-2">
            Nama pemilik
          </label>
          <input
            id="setup-pemilik"
            className="input min-h-14 text-sedang"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            placeholder="Misalnya Sri Wahyuni"
            autoComplete="name"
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
          {first === 1 && cloud.guest && !cloud.user && (
            <button type="button" className="btn btn-ghost min-h-12" onClick={() => setGuest(false)}>
              <ArrowLeft size={18} aria-hidden="true" />
              Kembali ke layar masuk
            </button>
          )}
          {first === 0 && (
            <button type="button" className="btn btn-ghost min-h-12" onClick={back}>
              Kembali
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
