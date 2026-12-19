import { useState } from 'react'
import { UserCog, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Field } from './ui.jsx'
import { useRole, lockOwner, unlockOwner } from '../hooks/useRole.js'
import { removeOwnerPin, setOwnerPin } from '../services/ownerPin.js'
import { validPin } from '../lib/roles.js'
import { useToast } from '../hooks/useToast.jsx'

/**
 * Pengaturan peran: pemilik memasang PIN, lalu aplikasi terbuka sebagai kasir.
 * Kasir bisa jualan dan mencatat utang; menu lain butuh PIN.
 */
export function OwnerPinSettings() {
  const { pinSet } = useRole()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [pin, setPin] = useState('')
  const [again, setAgain] = useState('')
  const [code, setCode] = useState('')
  const [confirmOff, setConfirmOff] = useState(false)
  const mismatch = again.length > 0 && again !== pin

  const save = async (e) => {
    e.preventDefault()
    if (!validPin(pin) || pin !== again) return
    const recovery = await setOwnerPin(pin)
    // Yang baru memasang PIN tetap terbuka sebagai pemilik, supaya kode cadangan sempat dicatat.
    unlockOwner()
    setCode(recovery)
    setPin('')
    setAgain('')
    setEditing(false)
    toast('PIN pemilik terpasang')
  }

  const digits = (setter) => (e) => setter(e.target.value.replace(/\D/g, '').slice(0, 6))

  return (
    <section id="pin" className="panel scroll-mt-24 p-5" aria-labelledby="judul-peran">
      <h2 id="judul-peran" className="mb-1 flex items-center gap-2 font-bold">
        <UserCog size={18} aria-hidden="true" /> Pemilik dan kasir
      </h2>
      <p className="mb-4 text-kecil text-abu">
        Pasang PIN pemilik kalau HP ini dipegang karyawan. Setelah dikunci, kasir hanya bisa jualan dan mencatat utang. Laporan, produk dan harga, Buku kas, Rapor, Asisten, dan Pengaturan perlu PIN.
      </p>

      {code && (
        <div className="mb-4 rounded-xl bg-terpal-soft p-4">
          <p className="font-bold">Catat kode cadangan ini</p>
          <p className="mt-1 text-kecil">Kalau lupa PIN, kode ini melepas PIN. Kode hanya ditampilkan sekali.</p>
          <p className="mt-3 text-center font-struk text-judul font-bold tracking-widest">{code}</p>
          <button type="button" className="btn btn-quiet mt-3 w-full" onClick={() => setCode('')}>
            Sudah saya catat
          </button>
        </div>
      )}

      {pinSet && !editing ? (
        <>
          <p className="flex items-start gap-3 rounded-xl bg-rolling-soft p-3">
            <ShieldCheck size={20} className="mt-0.5 shrink-0 text-rolling" aria-hidden="true" />
            <span>PIN pemilik terpasang. Saat aplikasi dibuka, HP ini masuk mode kasir.</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                lockOwner()
                toast('Mode kasir menyala')
              }}
            >
              <LockKeyhole size={18} aria-hidden="true" />
              Kunci sekarang
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}>
              Ganti PIN
            </button>
            {confirmOff ? (
              <>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={async () => {
                    await removeOwnerPin()
                    setConfirmOff(false)
                    toast('PIN dilepas. Semua menu terbuka lagi.')
                  }}
                >
                  Ya, lepas PIN
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirmOff(false)}>
                  Tidak jadi
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmOff(true)}>
                Lepas PIN
              </button>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={save}>
          {/* Dua kotak dan tombol sejajar di satu baris; keterangan di bawahnya supaya tidak menggeser baris. */}
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label={pinSet ? 'PIN baru' : 'PIN pemilik'}>
              {(props) => <input {...props} className="input tracking-widest" type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={digits(setPin)} aria-describedby="pin-keterangan" />}
            </Field>
            <Field label="Ulangi PIN">
              {(props) => <input {...props} className="input tracking-widest" type="password" inputMode="numeric" autoComplete="new-password" value={again} onChange={digits(setAgain)} aria-invalid={mismatch} aria-describedby="pin-keterangan" />}
            </Field>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary flex-1 sm:flex-none" disabled={!validPin(pin) || pin !== again}>
                Pasang PIN
              </button>
              {editing && (
                <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
                  Batal
                </button>
              )}
            </div>
          </div>
          <p id="pin-keterangan" className={`field-hint ${mismatch ? 'font-semibold text-cabai' : ''}`}>
            {mismatch ? 'Kedua PIN belum sama.' : 'PIN 4 sampai 6 angka. Ketik dua kali yang sama.'}
          </p>
        </form>
      )}
    </section>
  )
}
