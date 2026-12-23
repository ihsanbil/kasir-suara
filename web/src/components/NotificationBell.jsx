import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, HandCoins, PackageX, NotebookPen, Target, Wallet, ShieldCheck, ChevronRight, BellOff } from 'lucide-react'
import { Sheet } from './Sheet.jsx'
import { useNotifications } from '../hooks/useNotifications.js'
import { useRole } from '../hooks/useRole.js'

// Di mode kasir, pengingat soal omzet, laci, dan cadangan hanya untuk pemilik.
const OWNER_KINDS = new Set(['target', 'kas', 'cadangan'])

const ICONS = { cicilan: HandCoins, stok: PackageX, utang: NotebookPen, target: Target, kas: Wallet, cadangan: ShieldCheck }
const TONES = { cabai: 'bg-cabai-soft text-cabai', terpal: 'bg-terpal-soft text-tinta', rolling: 'bg-rolling-soft text-rolling' }

/** Lonceng pengingat. Titik merah menunjukkan jumlah pengingat yang belum dilihat. */
export function NotificationBell({ dark = false }) {
  const all = useNotifications()
  const { isOwner } = useRole()
  const items = isOwner ? all.items : all.items.filter((n) => !OWNER_KINDS.has(n.kind))
  const unseen = isOwner ? all.unseen : items.filter((n) => !all.isSeen(n.id)).length
  const { isSeen, markAllSeen } = all
  const [open, setOpen] = useState(false)
  const close = () => {
    setOpen(false)
    markAllSeen()
  }

  return (
    <>
      <button
        type="button"
        className={`icon-btn relative ${dark ? 'text-white hover:bg-white/10' : 'text-tinta'}`}
        onClick={() => setOpen(true)}
        aria-label={unseen ? `Pengingat, ${unseen} baru` : 'Pengingat'}
      >
        <Bell size={22} aria-hidden="true" />
        {unseen > 0 && (
          <span className="absolute top-1 right-1 flex min-w-5 items-center justify-center rounded-full bg-cabai px-1 text-[0.7rem] leading-5 font-bold text-white ring-2 ring-rolling" aria-hidden="true">
            {unseen}
          </span>
        )}
      </button>
      <Sheet open={open} onClose={close} title="Pengingat" description="Disusun dari catatan tokomu sendiri.">
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-abu">
            <BellOff size={28} aria-hidden="true" />
            <p>Belum ada yang perlu diingatkan. Semua aman.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => {
              const Icon = ICONS[item.kind] ?? Bell
              return (
                <li key={item.id}>
                  <Link to={item.to} onClick={close} className="flex min-h-16 items-start gap-3 rounded-2xl bg-kertas p-3 ring-1 ring-garis hover:ring-tepi">
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONES[item.tone]}`}>
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-semibold">
                        {item.title}
                        {!isSeen(item.id) && <span className="size-2 shrink-0 rounded-full bg-cabai" aria-label="baru" />}
                      </span>
                      <span className="block text-kecil text-abu">{item.body}</span>
                    </span>
                    <ChevronRight size={18} className="mt-2 shrink-0 text-abu" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Sheet>
    </>
  )
}
