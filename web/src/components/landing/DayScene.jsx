import { useEffect, useRef, useState } from 'react'
import { CheckCheck, Mic, QrCode } from 'lucide-react'
import { rupiah } from '../../lib/format.js'
import { prefersReduced, useCountUp } from './motion.js'

/** Satu hari di warung, urut dari pagi sampai tutup: inilah yang dikerjakan Wara. */
const DAY = [
  { minutes: 360, time: '06.00', short: 'Kulakan', title: 'Pulang kulakan', text: 'Foto nota dari grosir. Barang, harga modal, dan stoknya masuk sendiri.' },
  { minutes: 720, time: '12.00', short: 'Jam ramai', title: 'Jam ramai', text: 'Sebut pesanan pembeli. Struk jadi, kembalian dihitung, total dibacakan.' },
  { minutes: 1020, time: '17.00', short: 'Tagih utang', title: 'Tagih yang ngutang', text: 'Satu ketukan membuka WhatsApp pelanggan, lengkap dengan tautan bayar QRIS.' },
  { minutes: 1260, time: '21.00', short: 'Tutup', title: 'Tutup warung', text: 'Hitung laci, lihat untung hari ini, dan rapor usaha siap untuk pengajuan KUR.' },
]
const LAST = DAY.length - 1

/** Jam yang berjalan mengikuti guliran, dibulatkan tiap 5 menit. */
function clockAt(progress) {
  const pos = progress * LAST
  const i = Math.min(LAST - 1, Math.floor(pos))
  const raw = DAY[i].minutes + (DAY[i + 1].minutes - DAY[i].minutes) * (pos - i)
  const minutes = Math.round(raw / 5) * 5
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(Math.floor(minutes / 60))}.${pad(minutes % 60)}`
}

const NOTA = [
  ['Mi goreng', 40],
  ['Telur', 30],
  ['Kopi', 24],
]

function NotaDemo() {
  return (
    <div className="flex items-center gap-4">
      <div className="lp-nota font-struk">
        <p className="font-bold">Grosir Makmur</p>
        {NOTA.map(([name, qty]) => (
          <p key={name} className="flex justify-between">
            <span>{name}</span>
            <span>{qty}</span>
          </p>
        ))}
        <span className="lp-pindai" />
      </div>
      <div className="grid flex-1 gap-2">
        {NOTA.map(([name, qty], i) => (
          <p key={name} className="lp-stok lp-tahap" style={{ '--i': i + 2 }}>
            <span className="block text-kecil">{name}</span>
            <span className="font-bold">Stok +{qty}</span>
          </p>
        ))}
      </div>
    </div>
  )
}

function RamaiDemo({ active }) {
  const change = useCountUp(30000, active, 1300)
  return (
    <div className="lp-lembar">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-terpal text-tinta">
          <Mic size={20} />
        </span>
        <p className="font-semibold">Nasi uduk dua, es teh dua, bayar lima puluh ribu</p>
      </div>
      <p className="mt-4 flex justify-between border-t border-dashed border-tepi pt-3 font-struk">
        <span>Total</span>
        <span>{rupiah(20000)}</span>
      </p>
      <p className="mt-2 text-abu">Kembaliannya</p>
      <p className="font-papan text-[2.5rem] leading-none text-rolling">{rupiah(change)}</p>
    </div>
  )
}

function TagihDemo() {
  return (
    <div className="grid justify-items-end gap-2">
      <p className="lp-wa lp-tahap" style={{ '--i': 1 }}>
        Selamat sore Pak Joko, catatan utang di Warung Bu Sri tinggal Rp35.000. Bisa dibayar lewat tautan ini ya.
      </p>
      <div className="lp-wa lp-tahap flex items-center gap-3" style={{ '--i': 3 }}>
        <QrCode size={52} className="shrink-0 rounded-lg bg-white p-1.5" />
        <span className="flex-1">
          <span className="block font-bold">Bayar Rp35.000</span>
          QRIS, nominalnya sudah terisi
        </span>
        <CheckCheck size={18} className="self-end text-[#1d6fb8]" />
      </div>
      <p className="lp-wa lp-balas lp-tahap" style={{ '--i': 6 }}>
        Siap Bu, sudah saya bayar.
      </p>
    </div>
  )
}

const WEEK = [
  ['Sen', 52],
  ['Sel', 61],
  ['Rab', 48],
  ['Kam', 70],
  ['Jum', 84],
  ['Sab', 96],
]
function TutupDemo({ active }) {
  const profit = useCountUp(186000, active)
  return (
    <div className="lp-lembar">
      <p className="text-abu">Untung hari ini</p>
      <p className="font-papan text-[2.5rem] leading-none text-rolling">{rupiah(profit)}</p>
      <div className="mt-5 flex h-28 items-end gap-2">
        {WEEK.map(([day, h], i) => (
          <span key={day} className="flex h-full flex-1 flex-col justify-end text-center text-kecil">
            <span className="lp-batang" style={{ height: `${h * 0.8}%`, '--i': i }} data-hari-ini={i === WEEK.length - 1} />
            {day}
          </span>
        ))}
      </div>
    </div>
  )
}
const DEMOS = [NotaDemo, RamaiDemo, TagihDemo, TutupDemo]

/** Deretan rumah dan warung di bawah langit. Jendelanya menyala menjelang malam. */
function Street() {
  return (
    <svg className="lp-jalan" viewBox="0 0 1440 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g fill="currentColor" opacity=".55">
        <path d="M0 150l70-48 70 48v110H0zM230 160l90-60 90 60v100H230zM470 130h120v130H470zM1010 140l80-56 80 56v120h-160zM1230 120h110v140h-110z" />
        <path d="M172 260V96h7v164zM176 100c-34-22-52-8-62 14 22-10 42-10 62-8zM176 100c34-22 52-8 62 14-22-10-42-10-62-8zM176 100c-10-34-34-40-52-34 22 8 38 18 52 34zM176 100c10-34 34-40 52-34-22 8-38 18-52 34z" />
      </g>
      <g fill="currentColor">
        <path d="M0 214h1440v46H0z" />
        <path d="M600 104h250v130H600z" />
        <path d="M900 170l60-44 60 44v64H900zM330 178h110v56H330zM1130 176l74-50 74 50v58h-148z" />
        <path d="M1330 60h7v170h-7zM1290 72h88v5h-88zM548 84h6v150h-6zM548 84h34v5h-34z" />
      </g>
      <path d="M1290 74Q960 118 551 86M1378 74q40 14 70 18" fill="none" stroke="currentColor" strokeWidth="2.500" />
      <path d="M586 100h278l14 34H572z" fill="#f4b400" />
      <path d="M628 100h40l-6 34h-46zM708 100h40v34h-44zM788 100h40l12 34h-46z" fill="#fff" />
      <g className="lp-lampu">
        <path d="M622 146h206v52H622z" />
        <path d="M930 180h22v22h-22zM968 180h22v22h-22zM356 194h22v20h-22zM392 194h22v20h-22zM1160 186h24v20h-24zM1216 186h24v20h-24zM500 160h20v22h-20zM540 160h20v22h-20zM1256 150h20v22h-20zM1294 150h20v22h-20zM300 172h22v24h-22z" />
        <circle cx="580" cy="94" r="8" />
      </g>
      <g fill="currentColor">
        <path d="M610 196h230v40H610z" />
        <circle cx="690" cy="166" r="12" />
        <path d="M672 200c0-14 8-20 18-20s18 6 18 20z" />
        <path d="M750 176h14v22h-14zM772 170h10v28h-10zM790 180h18v18h-18z" />
      </g>
    </svg>
  )
}

/**
 * Sehari di warung: halaman menempel di layar sementara guliran memutar jam.
 * Matahari bergerak lewat variabel CSS --p tanpa render ulang React; React hanya
 * bekerja saat pindah babak. Keempat teks selalu ada di halaman untuk pembaca layar.
 */
export function DayScene() {
  const trackRef = useRef(null)
  const sceneRef = useRef(null)
  const clockRef = useRef(null)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const rect = trackRef.current.getBoundingClientRect()
      const length = rect.height - window.innerHeight
      const p = length > 0 ? Math.min(1, Math.max(0, -rect.top / length)) : 0
      sceneRef.current.style.setProperty('--p', p.toFixed(4))
      clockRef.current.textContent = clockAt(p)
      setIndex(Math.round(p * LAST))
    }
    const queue = () => {
      frame ||= requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
    }
  }, [])

  const goTo = (i) => {
    const rect = trackRef.current.getBoundingClientRect()
    const length = rect.height - window.innerHeight
    window.scrollTo({ top: window.scrollY + rect.top + (length * i) / LAST, behavior: prefersReduced() ? 'auto' : 'smooth' })
  }

  return (
    <section ref={trackRef} className="lp-hari" aria-labelledby="judul-sehari">
      <div ref={sceneRef} className="lp-langit" data-babak={index}>
        {DAY.map((d, i) => (
          <span key={d.time} className="lp-warna" data-langit={i} data-aktif={i === index} aria-hidden="true" />
        ))}
        <span className="lp-bintang" aria-hidden="true" />
        <span className="lp-matahari" aria-hidden="true" />
        <span className="lp-bulan" aria-hidden="true" />
        <Street />

        <div className="lp-isi">
          <div>
            <h2 id="judul-sehari" className="text-sedang font-bold md:text-judul">
              Sehari di warung bersama Wara
            </h2>
            <p ref={clockRef} className="lp-jam font-papan" aria-hidden="true">
              06.00
            </p>
            <ol className="grid">
              {DAY.map((d, i) => (
                <li key={d.time} className="lp-babak" data-aktif={i === index}>
                  <h3 className="font-papan text-judul md:text-[2rem]">
                    <span className="sr-only">{d.time} </span>
                    {d.title}
                  </h3>
                  <p className="mt-2 max-w-md text-isi md:text-sedang">{d.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="lp-peraga" aria-hidden="true">
            {DEMOS.map((Demo, i) => (
              <div key={DAY[i].time} className="lp-babak" data-aktif={i === index}>
                <Demo active={i === index} />
              </div>
            ))}
          </div>
        </div>

        <div className="lp-waktu" role="group" aria-label="Pilih jam">
          <span className="lp-rel" aria-hidden="true">
            <span />
          </span>
          {DAY.map((d, i) => (
            <button key={d.time} type="button" onClick={() => goTo(i)} aria-current={i === index ? 'step' : undefined}>
              <span className="lp-titik" aria-hidden="true" />
              <span className="block font-bold">{d.time}</span>
              <span className="block text-kecil">{d.short}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
