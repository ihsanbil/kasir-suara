import { createContext, useContext, useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_SETTINGS } from '../db/database.js'
import { saveSetting } from '../services/settings.js'

const SettingsContext = createContext({ settings: DEFAULT_SETTINGS, update: () => {}, ready: false })

/** Pengaturan toko dibaca langsung dari database dan ikut berubah saat disimpan. */
export function SettingsProvider({ children }) {
  const rows = useLiveQuery(() => db.settings.toArray(), [])
  const settings = { ...DEFAULT_SETTINGS, ...Object.fromEntries((rows ?? []).map((r) => [r.key, r.value])) }
  // Huruf besar: semua ukuran memakai rem, jadi cukup memperbesar ukuran dasar.
  useEffect(() => {
    document.documentElement.style.fontSize = settings.largeText ? '115%' : ''
  }, [settings.largeText])
  return <SettingsContext.Provider value={{ settings, update: saveSetting, ready: rows !== undefined }}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)
