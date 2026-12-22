import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Download, Upload, Sparkles, Trash2, Mic, Volume2, Zap, Store, ShieldCheck, Printer, MessageSquareText, Type, Check, RotateCcw } from 'lucide-react'
import { BUSINESS_KINDS } from '../lib/business.js'
import { QrisSettings } from '../components/QrisSettings.jsx'
import { OwnerPinSettings } from '../components/OwnerPinSettings.jsx'
import { SampleDataNotice } from '../components/SampleDataNotice.jsx'
import { CloudAccount } from '../components/CloudAccount.jsx'
import { SpeechTest } from '../components/SpeechTest.jsx'
import { isInAppBrowser } from '../hooks/micConflict.js'

// Versi aplikasi Android (jembatan Tauri) memakai fitur HP, bukan fitur browser.
const IN_APP = typeof window !== 'undefined' && Boolean(window.__WARA_APP__)
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/database.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { speak } from '../hooks/speak.js'
import { exportBackup, importBackup, clearAllData, downloadFile } from '../services/backup.js'
import { seedSampleData } from '../services/seed.js'
import { dayKey } from '../lib/format.js'
import { terbilangRupiah } from '../lib/terbilang.js'
import { Field, Segmented } from '../components/ui.jsx'
import { bluetoothSupported } from '../services/printer.js'

const speechSupported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)

const COMMANDS = [
  ['Menambah barang', 'dua es teh sama satu indomie goreng'],
  ['Pakai satuan', 'segelas kopi, tiga bungkus kerupuk'],
  ['Mengurangi', 'kurangi gorengan satu'],
  ['Menghapus', 'hapus es jeruk'],
  ['Membayar', 'bayar lima puluh ribu'],
  ['Mulai ulang', 'kosongkan'],
  ['Stok masuk', 'stok masuk aqua dua puluh empat'],
  ['Pengeluaran', 'keluar beli gas dua puluh dua ribu'],
  ['Bahasa Jawa', 'es teh loro karo gorengan telu'],
  ['Bertanya', 'laba minggu ini berapa?'],
]

export default function PengaturanPage() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const fileRef = useRef(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [storeName, setStoreName] = useState(settings.storeName)
  const productCount = useLiveQuery(() => db.products.count(), [], 0)
  const { hash } = useLocation()
  // Dari menu profil: langsung gulir ke bagian yang dipilih (#profil, #pin, #akun).
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [hash])

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-judul font-bold">Pengaturan</h1>
        <button type="button" className="btn btn-quiet" onClick={() => update('setupDone', false)}>
          <RotateCcw size={18} aria-hidden="true" />
          Ulangi pengaturan awal
        </button>
      </div>

      <section id="profil" className="panel scroll-mt-24 p-5" aria-labelledby="judul-toko">
        <h2 id="judul-toko" className="mb-3 flex items-center gap-2 font-bold">
          <Store size={18} aria-hidden="true" /> Profil usaha
        </h2>
        <form
          className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
          onSubmit={async (e) => {
            e.preventDefault()
            await update('storeName', storeName.trim() || 'Warung Saya')
            toast('Nama usaha disimpan')
          }}
        >
          <Field label="Nama usaha">
            {(props) => <input {...props} className="input" value={storeName} onChange={(e) => setStoreName(e.target.value)} aria-describedby="nama-keterangan" />}
          </Field>
          <button type="submit" className="btn btn-primary">
            Simpan nama
          </button>
          <p id="nama-keterangan" className="field-hint sm:col-span-2 sm:-mt-2">
            Tampil di kepala aplikasi, struk, dan rapor.
          </p>
        </form>

        <p className="field-label mt-5">Jenis usaha</p>
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Jenis usaha">
          {Object.entries(BUSINESS_KINDS).map(([key, item]) => {
            const active = settings.businessKind === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={async () => {
                  await update('businessKind', key)
                  await update('businessType', item.label)
                  toast(`Jenis usaha: ${item.label}`)
                }}
                className={`flex min-h-14 items-center gap-3 rounded-xl bg-kertas px-3 text-left ring-2 ${active ? 'ring-rolling' : 'ring-garis hover:ring-tepi'}`}
              >
                <item.icon size={20} className="shrink-0 text-rolling" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{item.label}</span>
                  <span className="block text-kecil text-abu">{item.hint}</span>
                </span>
                {active && <Check size={18} className="text-rolling" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        <p className="field-hint">Pedagang keliling mendapat menu Peta jualan untuk mencatat tempat dan jam paling laku.</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            { key: 'ownerName', label: 'Nama pemilik', placeholder: 'Sri Wahyuni' },
            { key: 'businessSince', label: 'Berjualan sejak', placeholder: '2019' },
            { key: 'businessAddress', label: 'Alamat usaha', placeholder: 'Jl. Melati No. 4, RT 02/RW 05', wide: true },
          ].map((field) => (
            <Field key={field.key} label={field.label} className={field.wide ? 'sm:col-span-2' : ''} hint={field.wide ? 'Dipakai di Rapor usaha. Tersimpan otomatis.' : undefined}>
              {(props) => <input {...props} className="input" value={settings[field.key] ?? ''} placeholder={field.placeholder} onChange={(e) => update(field.key, e.target.value)} />}
            </Field>
          ))}
        </div>
      </section>

      <section className="panel p-5" aria-labelledby="judul-tampilan">
        <h2 id="judul-tampilan" className="mb-1 flex items-center gap-2 font-bold">
          <Type size={18} aria-hidden="true" /> Tampilan
        </h2>
        <Toggle
          icon={Type}
          label="Huruf besar"
          description="Semua tulisan dan tombol dibuat lebih besar, supaya lebih mudah dibaca."
          checked={Boolean(settings.largeText)}
          onChange={(v) => update('largeText', v)}
        />
      </section>

      <QrisSettings />

      <CloudAccount />

      <OwnerPinSettings />

      <section className="panel p-5" aria-labelledby="judul-printer">
        <h2 id="judul-printer" className="mb-1 flex items-center gap-2 font-bold">
          <Printer size={18} aria-hidden="true" /> Printer struk
        </h2>
        <p className="mb-4 text-kecil text-abu">
          {IN_APP
            ? 'Struk dicetak lewat layanan cetak Android: printer yang terpasang di HP, atau simpan sebagai PDF.'
            : bluetoothSupported()
            ? 'Struk bisa dicetak lewat dialog cetak browser atau langsung ke printer termal Bluetooth. Nyalakan Bluetooth dan printer sebelum mencetak.'
            : 'Struk bisa dicetak lewat dialog cetak browser. Untuk printer termal Bluetooth, buka aplikasi di Chrome.'}
        </p>
        <p className="field-label">Lebar kertas</p>
        <Segmented
          label="Lebar kertas"
          value={Number(settings.paperWidth) || 58}
          onChange={(v) => update('paperWidth', v)}
          options={[
            { value: 58, label: '58 mm (paling umum)' },
            { value: 80, label: '80 mm' },
          ]}
        />
      </section>

      <section className="panel p-5" aria-labelledby="judul-suara">
        <h2 id="judul-suara" className="mb-1 flex items-center gap-2 font-bold">
          <Mic size={18} aria-hidden="true" /> Suara
        </h2>
        <p className={`mb-4 text-kecil ${speechSupported ? 'text-abu' : 'font-semibold text-cabai'}`}>
          {IN_APP
            ? 'Memakai pengenal suara Android di HP ini. Atur suara bacaan di kartu Suara Wara di atas.'
            : speechSupported
            ? 'Browser ini mendukung input suara. Pengenalan suara butuh koneksi internet.'
            : 'Browser ini belum mendukung input suara. Buka di Chrome supaya bisa bicara; tombol produk dan kolom ketik tetap bisa dipakai.'}
        </p>
        {isInAppBrowser() && (
          <p className="mb-4 rounded-xl bg-terpal-soft px-3 py-2 text-kecil font-semibold">
            Aplikasi ini sedang dibuka di dalam aplikasi lain. Di sini mikrofon sering tidak mendengar. Buka waraid.vercel.app langsung di Chrome.
          </p>
        )}
        <Toggle
          icon={Volume2}
          label="Bacakan total dan kembalian"
          description="Setelah transaksi disimpan, aplikasi menyebut total dan kembalian dengan suara."
          checked={settings.speakTotal}
          onChange={(v) => update('speakTotal', v)}
          extra={
            <button type="button" className="btn btn-ghost min-h-9 px-2 text-kecil" onClick={() => speak(`Total ${terbilangRupiah(24500)}, kembalian ${terbilangRupiah(25500)}`)}>
              Dengarkan contoh
            </button>
          }
        />
        <Toggle
          icon={MessageSquareText}
          label="Bacakan jawaban asisten"
          description="Jawaban asisten diucapkan dengan suara, supaya kamu tidak perlu melihat layar."
          checked={settings.speakAgent}
          onChange={(v) => update('speakAgent', v)}
        />
        <Toggle
          icon={Zap}
          label="Langsung masukkan bila yakin"
          description="Kalau semua barang dikenali dengan yakin, pesanan langsung masuk struk tanpa layar konfirmasi. Tetap bisa diurungkan."
          checked={settings.autoApply}
          onChange={(v) => update('autoApply', v)}
        />
        <SpeechTest />
      </section>

      <section className="panel p-5" aria-labelledby="judul-perintah">
        <h2 id="judul-perintah" className="mb-3 font-bold">
          Contoh perintah suara
        </h2>
        <dl className="divide-y divide-garis">
          {COMMANDS.map(([label, example]) => (
            <div key={label} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:gap-4">
              <dt className="w-40 shrink-0 text-kecil font-semibold">{label}</dt>
              <dd className="font-struk text-kecil text-abu">"{example}"</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-kecil text-abu">
          Angka boleh diucapkan sebagai kata, termasuk setengah, selusin, dan seribu. Nama yang mirip atau salah dengar tetap dikenali, dan kamu
          bisa menambah nama lain untuk setiap produk.
        </p>
      </section>

      <section className="panel p-5" aria-labelledby="judul-data">
        <h2 id="judul-data" className="mb-1 flex items-center gap-2 font-bold">
          <ShieldCheck size={18} aria-hidden="true" /> Data
        </h2>
        <p className="mb-4 text-kecil text-abu">
          {IN_APP
            ? 'Data tersimpan di HP ini dan, karena kamu masuk ke akun, juga disimpan online. Simpan cadangan sebelum ganti HP.'
            : 'Data tersimpan di browser perangkat ini. Tanpa akun, data tidak dikirim ke mana pun; kalau masuk ke akun, salinannya juga disimpan online. Simpan cadangan secara berkala, terutama sebelum ganti HP atau menghapus data browser.'}
        </p>
        <SampleDataNotice className="mb-4" />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-quiet"
            onClick={async () => {
              const backup = await exportBackup()
              downloadFile(`cadangan-wara-${dayKey(new Date())}.json`, JSON.stringify(backup), 'application/json')
              await update('lastBackupAt', Date.now())
              toast('File cadangan diunduh')
            }}
          >
            <Download size={18} aria-hidden="true" />
            Unduh cadangan
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => fileRef.current?.click()}>
            <Upload size={18} aria-hidden="true" />
            Pulihkan dari cadangan
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                await importBackup(JSON.parse(await file.text()))
                toast('Data dipulihkan dari cadangan')
              } catch (error) {
                toast(error instanceof SyntaxError ? 'File cadangan tidak bisa dibaca.' : error.message, { tone: 'error' })
              }
            }}
          />
          {productCount === 0 && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={async () => {
                await seedSampleData()
                toast('Data contoh warung sudah diisi')
              }}
            >
              <Sparkles size={18} aria-hidden="true" />
              Isi data contoh
            </button>
          )}
        </div>

        <div className="mt-5 border-t border-garis pt-4">
          {confirmClear ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-kecil text-cabai">Semua produk, transaksi, dan utang akan dihapus dari perangkat ini. Lanjutkan?</p>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  await clearAllData()
                  setConfirmClear(false)
                  toast('Semua data dihapus')
                }}
              >
                Ya, hapus semua data
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(false)}>
                Tidak jadi
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmClear(true)}>
              <Trash2 size={18} aria-hidden="true" />
              Hapus semua data
            </button>
          )}
        </div>
      </section>

      <p className="pb-4 text-center text-kecil text-abu">Wara dibuat untuk PADECO 2026 oleh Ihsan Bilhaq.
        <br />
        Versi {new Date(__BUILD_TIME__).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      </p>
    </div>
  )
}

/** Sakelar hidup/mati dengan role="switch" supaya terbaca benar oleh pembaca layar. */
function Toggle({ icon: Icon, label, description, checked, onChange, extra }) {
  return (
    <div className="flex items-start gap-3 border-t border-garis py-3 first-of-type:border-t-0">
      <Icon size={20} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{label}</p>
        <p className="text-kecil text-abu">{description}</p>
        {extra && <div className="-ml-2">{extra}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-rolling' : 'bg-tepi'}`}
      >
        <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  )
}
