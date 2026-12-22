import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { MapPinned, LocateFixed, Pencil, Clock, WifiOff } from 'lucide-react'
import { db } from '../db/database.js'
import { clusterSales, bestSchedule, nameFor, renamePlace } from '../lib/spots.js'
import { rupiah, formatNumber } from '../lib/format.js'
import { requestOnce, locationSupported } from '../services/location.js'
import { useSettings } from '../hooks/useSettings.jsx'
import { useToast } from '../hooks/useToast.jsx'
import { useOnline } from '../hooks/useOnline.js'
import { EmptyState } from '../components/ui.jsx'

// Leaflet cukup besar, jadi baru dimuat saat halaman peta dibuka.
const SalesMap = lazy(() => import('../components/SalesMap.jsx').then((m) => ({ default: m.SalesMap })))

const DAY = 86_400_000
const hourRange = (hours) => hours.map((h) => `${String(h).padStart(2, '0')}.00`).join(', ')

/**
 * Peta jualan untuk pedagang keliling (gerobak, motor, lapak pindah-pindah):
 * di mana dan jam berapa dagangan paling laku.
 */
export default function PetaPage() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const online = useOnline()
  const [selected, setSelected] = useState(null)
  const transactions = useLiveQuery(() => db.transactions.where('createdAt').aboveOrEqual(Date.now() - 60 * DAY).toArray(), [])
  const named = useMemo(() => (Array.isArray(settings.spotNames) ? settings.spotNames : []), [settings.spotNames])

  const spots = useMemo(() => (transactions ? clusterSales(transactions) : []), [transactions])
  const schedule = useMemo(() => bestSchedule(spots), [spots])
  const select = useCallback((key) => setSelected(key), [])
  const names = useMemo(() => Object.fromEntries(spots.map((spot, i) => [spot.key, nameFor(spot.center, named) || `Titik ${i + 1}`])), [spots, named])
  const label = (spot) => names[spot.key]

  const toggleTracking = async () => {
    if (settings.trackLocation) {
      await update('trackLocation', false)
      toast('Lokasi jualan tidak dicatat lagi')
      return
    }
    try {
      await requestOnce()
      await update('trackLocation', true)
      toast('Lokasi jualan mulai dicatat di setiap transaksi')
    } catch {
      toast(window.__WARA_APP__ ? 'Izin lokasi ditolak. Nyalakan Lokasi di Pengaturan, Akses aplikasi, lalu coba lagi.' : 'Izin lokasi ditolak. Izinkan lokasi di pengaturan situs browser, lalu coba lagi.', { tone: 'error', duration: 6000 })
    }
  }

  const rename = (spot) => {
    const next = window.prompt('Nama tempat ini', label(spot))
    if (next === null) return
    update('spotNames', renamePlace(named, spot.center, next.trim()))
  }

  if (transactions === undefined) return null

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-judul font-bold">Peta jualan</h1>
          <p className="text-abu">Tempat dan jam paling laku, 60 hari terakhir.</p>
        </div>
        {locationSupported() && (
          <button type="button" className={`btn ${settings.trackLocation ? 'btn-quiet' : 'btn-primary'}`} onClick={toggleTracking} aria-pressed={Boolean(settings.trackLocation)}>
            <LocateFixed size={18} aria-hidden="true" />
            {settings.trackLocation ? 'Berhenti catat lokasi' : 'Catat lokasi jualan'}
          </button>
        )}
      </div>
      <p className="mt-2 text-kecil text-abu">
        {settings.trackLocation
          ? 'Lokasi sedang dicatat di setiap transaksi. Lokasi hanya tersimpan di perangkat ini.'
          : 'Saat dinyalakan, setiap transaksi menyimpan lokasi HP. Lokasi hanya tersimpan di perangkat ini.'}
      </p>

      {spots.length === 0 ? (
        <div className="panel mt-5">
          <EmptyState icon={MapPinned} title="Belum ada transaksi berlokasi">
            Nyalakan "Catat lokasi jualan", lalu berjualan seperti biasa. Setelah beberapa hari, peta menunjukkan tempat dan jam terbaik.
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="mt-5" aria-labelledby="judul-jadwal">
            <h2 id="judul-jadwal" className="font-bold">
              Jadwal mangkal terbaik
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {schedule.map(({ slot, spot, perDay }) => (
                <li key={slot.key} className="panel p-4">
                  <p className="flex items-center gap-1.5 text-kecil text-abu">
                    <Clock size={15} aria-hidden="true" />
                    {slot.label}, {slot.from}.00 sampai {slot.to}.00
                  </p>
                  {spot ? (
                    <>
                      <button type="button" className="mt-1 text-left font-bold text-rolling hover:underline" onClick={() => setSelected(spot.key)}>
                        {label(spot)}
                      </button>
                      <p className="text-kecil">rata-rata {rupiah(perDay)} per hari</p>
                    </>
                  ) : (
                    <p className="mt-1 text-kecil text-abu">Belum cukup data</p>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <section aria-label="Peta">
              {online ? (
                <Suspense fallback={<div className="h-80 rounded-2xl bg-lantai ring-1 ring-garis lg:h-96" />}>
                  <SalesMap spots={spots} names={names} selected={selected} onSelect={select} />
                </Suspense>
              ) : (
                <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-2xl bg-lantai text-center text-abu ring-1 ring-garis">
                  <WifiOff size={22} aria-hidden="true" />
                  <p className="max-w-xs text-kecil">Gambar peta butuh internet. Daftar tempat di samping tetap bisa dibaca.</p>
                </div>
              )}
            </section>

            <section aria-labelledby="judul-titik">
              <h2 id="judul-titik" className="font-bold">
                Tempat jualan
              </h2>
              <ol className="mt-3 flex flex-col gap-2">
                {spots.slice(0, 8).map((spot, index) => (
                  <li key={spot.key}>
                    <div
                      className={`panel flex items-start gap-3 p-3 ${spot.key === selected ? 'ring-2 ring-tinta' : ''}`}
                      onClick={() => setSelected(spot.key)}
                    >
                      <span className={`flex size-8 shrink-0 items-center justify-center rounded-full font-bold ${index === 0 ? 'bg-terpal text-tinta' : 'bg-rolling text-white'}`}>
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <button type="button" className="text-left font-semibold hover:underline" onClick={() => setSelected(spot.key)}>
                          {label(spot)}
                        </button>
                        <p className="text-kecil text-abu">
                          {rupiah(spot.revenue)} dari {formatNumber(spot.count)} transaksi, {spot.days} hari
                        </p>
                        <p className="text-kecil">Paling laku jam {hourRange(spot.bestHours)}</p>
                      </div>
                      <button type="button" className="icon-btn text-abu" onClick={(e) => { e.stopPropagation(); rename(spot) }} aria-label={`Ganti nama ${label(spot)}`}>
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
