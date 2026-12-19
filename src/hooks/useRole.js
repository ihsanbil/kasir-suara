import { useSyncExternalStore } from 'react'
import { useSettings } from './useSettings.jsx'

/**
 * Peran yang sedang memakai aplikasi. Pemilik yang sudah memasukkan PIN tetap
 * terbuka sampai menekan "Kunci" atau menutup tab. Tanpa PIN terpasang,
 * semua orang dianggap pemilik, seperti sebelum fitur ini ada.
 */
const KEY = 'kasir-suara:owner-unlocked'
const listeners = new Set()
const read = () => {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
const emit = () => listeners.forEach((fn) => fn())

export function unlockOwner() {
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    /* tetap jalan walau penyimpanan sesi dimatikan */
  }
  emit()
}

export function lockOwner() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* abaikan */
  }
  emit()
}

const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useRole() {
  const { settings } = useSettings()
  const unlocked = useSyncExternalStore(subscribe, read, () => false)
  const pinSet = Boolean(settings.ownerPinHash)
  return { pinSet, isOwner: !pinSet || unlocked, role: !pinSet || unlocked ? 'pemilik' : 'kasir' }
}
