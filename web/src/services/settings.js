import { db, DEFAULT_SETTINGS } from '../db/database.js'

export async function loadSettings() {
  const rows = await db.settings.toArray()
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return { ...DEFAULT_SETTINGS, ...stored }
}

export function saveSetting(key, value) {
  return db.settings.put({ key, value })
}
