import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, CloudCheck, CloudOff, KeyRound, LockKeyhole, LockKeyholeOpen, LogIn, LogOut, Store, UserRound } from 'lucide-react'
import { useSettings } from '../hooks/useSettings.jsx'
import { useCloud } from '../hooks/useCloud.js'
import { useRole, lockOwner } from '../hooks/useRole.js'
import { useToast } from '../hooks/useToast.jsx'
import { setGuest, signOut } from '../services/cloud.js'

/** Huruf depan untuk lingkaran profil: dari nama pemilik, lalu nama usaha. */
export function initials(name) {
  const words = String(name ?? '')
    .replace(/^(warung|toko|kedai|depot|rumah makan)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!words.length) return 'W'
  return (words[0][0] + (words[1]?.[0] ?? '')).toUpperCase()
}

/**
 * Profil di kepala aplikasi: nama usaha, pemilik, dan akun. Diketuk membuka
 * menu kecil untuk profil, akun, kunci mode kasir, dan keluar.
 */
export function ProfileMenu({ dark = false }) {
  const { settings } = useSettings()
  const cloud = useCloud()
  const { pinSet, isOwner } = useRole()
  const toast = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const go = (to) => {
    setOpen(false)
    navigate(to)
  }
  const owner = settings.ownerName?.trim()
  const roleLabel = !pinSet ? 'Pemilik' : isOwner ? 'Pemilik' : 'Mode kasir'
  const accountLine = cloud.user ? cloud.user.email : 'Belum masuk akun'

  const items = []
  if (isOwner) {
    items.push({ icon: Store, label: 'Profil usaha', onClick: () => go('/pengaturan#profil') })
    items.push({ icon: cloud.user ? CloudCheck : CloudOff, label: cloud.user ? 'Akun dan simpan online' : 'Simpan online dengan akun', onClick: () => go('/pengaturan#akun') })
    if (pinSet) items.push({ icon: LockKeyhole, label: 'Kunci ke mode kasir', onClick: () => { setOpen(false); lockOwner(); toast('Terkunci. Sekarang mode kasir.') } })
    else items.push({ icon: KeyRound, label: 'Pasang PIN pemilik', onClick: () => go('/pengaturan#pin') })
  } else {
    items.push({ icon: LockKeyholeOpen, label: 'Buka mode pemilik', onClick: () => go('/pengaturan') })
  }
  if (isOwner && cloud.user) {
    items.push({
      icon: LogOut,
      label: 'Keluar dari akun',
      danger: true,
      onClick: async () => {
        setOpen(false)
        await signOut()
        toast('Sudah keluar. Data tetap ada di HP ini.')
      },
    })
  } else if (isOwner && cloud.guest) {
    items.push({ icon: LogIn, label: 'Masuk atau daftar', onClick: () => { setOpen(false); setGuest(false) } })
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Profil ${settings.storeName}, ${roleLabel}`}
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-11 items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors ${dark ? 'hover:bg-white/10' : 'bg-kertas ring-1 ring-garis hover:ring-tepi'}`}
      >
        <span className={`grid size-9 shrink-0 place-items-center rounded-full text-kecil font-bold ${dark ? 'bg-terpal text-tinta' : 'bg-rolling text-white'}`} aria-hidden="true">
          {initials(owner || settings.storeName)}
        </span>
        <span className={`min-w-0 text-left ${dark ? 'hidden' : 'hidden sm:block'}`}>
          <span className={`block max-w-40 truncate text-kecil font-bold leading-tight ${dark ? 'text-white' : 'text-tinta'}`}>{owner || settings.storeName}</span>
          <span className={`block text-[0.75rem] leading-tight ${dark ? 'text-white/75' : 'text-abu'}`}>{roleLabel}</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''} ${dark ? 'text-white/80' : 'text-abu'}`} aria-hidden="true" />
      </button>

      {open && (
        <div id={menuId} role="menu" className="muncul absolute top-full right-0 z-40 mt-2 w-72 overflow-hidden rounded-2xl bg-kertas text-tinta shadow-xl ring-1 ring-garis">
          <div className="flex items-center gap-3 border-b border-garis p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-rolling font-bold text-white" aria-hidden="true">
              {initials(owner || settings.storeName)}
            </span>
            <div className="min-w-0">
              <p className="truncate font-bold">{settings.storeName}</p>
              {owner && <p className="truncate text-kecil">{owner}</p>}
              <p className="flex items-center gap-1 truncate text-kecil text-abu">
                <UserRound size={13} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{accountLine}</span>
              </p>
            </div>
          </div>
          <ul className="p-2">
            {items.map((item) => (
              <li key={item.label}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={item.onClick}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold hover:bg-lantai ${item.danger ? 'text-cabai' : ''}`}
                >
                  <item.icon size={19} aria-hidden="true" />
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
