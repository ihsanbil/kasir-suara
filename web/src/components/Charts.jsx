import { rupiah, rupiahShort, formatDayShort, formatDateShort } from '../lib/format.js'

/**
 * Grafik batang omzet harian, digambar sendiri dengan SVG (tanpa pustaka grafik).
 * Setiap batang diberi label teks supaya tetap terbaca tanpa warna dan oleh pembaca layar.
 */
export function RevenueBars({ days }) {
  const max = Math.max(...days.map((d) => d.revenue), 1)
  const height = 160
  const barGap = 6
  const width = 100 / days.length
  const showEvery = days.length > 14 ? 5 : 1
  const todayIndex = days.length - 1

  return (
    <figure>
      <div className="relative" style={{ height }}>
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2="100" y1={height * f} y2={height * f} stroke="var(--color-garis)" strokeWidth="0.4" vectorEffect="non-scaling-stroke" strokeDasharray="3 3" />
          ))}
          {days.map((day, i) => {
            const h = (day.revenue / max) * (height - 8)
            return (
              <rect
                key={day.date}
                x={i * width + (width * barGap) / 100}
                y={height - h}
                width={width - (width * barGap * 2) / 100}
                height={Math.max(h, day.revenue ? 2 : 0)}
                rx="1.2"
                fill={i === todayIndex ? 'var(--color-terpal)' : 'var(--color-rolling)'}
              />
            )
          })}
        </svg>
        <span className="absolute top-0 right-0 rounded bg-kertas/80 px-1 text-[0.7rem] text-abu">{rupiahShort(max)}</span>
      </div>
      <div className="mt-1.5 flex text-[0.7rem] text-abu" aria-hidden="true">
        {days.map((day, i) => (
          <span key={day.date} className="flex-1 text-center">
            {i % showEvery === 0 || i === todayIndex ? (days.length > 7 ? formatDateShort(day.date).split(' ')[0] : formatDayShort(day.date)) : ''}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        Omzet harian: {days.map((d) => `${formatDateShort(d.date)} ${rupiah(d.revenue)}`).join('; ')}
      </figcaption>
    </figure>
  )
}

/**
 * Jam ramai: 24 kotak kecil per jam, makin gelap makin banyak transaksi.
 * Jam tutup (tanpa transaksi sama sekali di awal dan akhir hari) dipangkas.
 */
export function BusyHours({ hours }) {
  const first = hours.findIndex((n) => n > 0)
  if (first === -1) return <p className="text-abu">Belum ada transaksi di rentang ini.</p>
  const lastWithData = 23 - [...hours].reverse().findIndex((n) => n > 0)
  // Selalu tampilkan setidaknya jam buka warung (06.00 sampai 21.00) supaya polanya terbaca.
  const from = Math.min(first, 6)
  const last = Math.max(lastWithData, 21)
  const max = Math.max(...hours)
  const peak = hours.indexOf(max)
  const range = hours.slice(from, last + 1)

  return (
    <div>
      <div className="flex gap-1" role="img" aria-label={`Paling ramai pukul ${peak}.00 sampai ${peak + 1}.00 dengan ${max} transaksi`}>
        {range.map((count, i) => {
          const hour = from + i
          const level = count / max
          return (
            <div key={hour} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="h-10 w-full rounded-md ring-1 ring-garis"
                style={{ background: count ? `color-mix(in srgb, var(--color-rolling) ${Math.round(15 + level * 85)}%, white)` : 'var(--color-lantai)' }}
                title={`${hour}.00: ${count} transaksi`}
              />
              <span className="text-[0.65rem] text-abu">{hour % 3 === 0 ? hour : ''}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-kecil text-abu">
        Paling ramai pukul <span className="font-semibold text-tinta">{peak}.00 sampai {peak + 1}.00</span>, cocok untuk menyiapkan stok sebelum jam itu.
      </p>
    </div>
  )
}
