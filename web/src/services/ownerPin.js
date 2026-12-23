/**
 * PIN pemilik. Yang tersimpan hanya sidik bergaram dari PIN dan dari kode
 * cadangan, jadi angka aslinya tidak bisa dibaca dari pengaturan.
 */
import { saveSetting } from './settings.js'
import { db } from '../db/database.js'
import { hashSecret, lockoutMs, normalizeCode, randomSalt, recoveryCode, validPin } from '../lib/roles.js'

const FAIL_KEY = 'kasir-suara:pin-failures'

function readFailures() {
  try {
    return JSON.parse(localStorage.getItem(FAIL_KEY)) ?? { count: 0, until: 0 }
  } catch {
    return { count: 0, until: 0 }
  }
}
function writeFailures(value) {
  try {
    localStorage.setItem(FAIL_KEY, JSON.stringify(value))
  } catch {
    /* abaikan */
  }
}

/** Detik tersisa sebelum boleh mencoba lagi. */
export function waitSeconds(now = Date.now()) {
  const { until } = readFailures()
  return until > now ? Math.ceil((until - now) / 1000) : 0
}

const get = async (key) => (await db.settings.get(key))?.value

/** Memasang PIN baru. Mengembalikan kode cadangan yang perlu dicatat pemilik. */
export async function setOwnerPin(pin) {
  if (!validPin(pin)) throw new Error('PIN harus 4 sampai 6 angka.')
  const salt = randomSalt()
  const code = recoveryCode()
  await saveSetting('pinSalt', salt)
  await saveSetting('ownerPinHash', await hashSecret(pin, salt))
  await saveSetting('recoveryHash', await hashSecret(normalizeCode(code), salt))
  writeFailures({ count: 0, until: 0 })
  return code
}

export async function removeOwnerPin() {
  await saveSetting('ownerPinHash', '')
  await saveSetting('recoveryHash', '')
  writeFailures({ count: 0, until: 0 })
}

async function check(secret, key) {
  if (waitSeconds() > 0) return { ok: false, wait: waitSeconds() }
  const salt = await get('pinSalt')
  const stored = await get(key)
  const ok = Boolean(stored) && (await hashSecret(secret, salt)) === stored
  if (ok) {
    writeFailures({ count: 0, until: 0 })
    return { ok: true }
  }
  const count = readFailures().count + 1
  const wait = lockoutMs(count)
  writeFailures({ count, until: wait ? Date.now() + wait : 0 })
  return { ok: false, wait: Math.ceil(wait / 1000) }
}

export const verifyOwnerPin = (pin) => check(String(pin), 'ownerPinHash')

/** Lupa PIN: kode cadangan yang benar melepas PIN supaya pemilik bisa memasang yang baru. */
export async function resetWithRecovery(code) {
  const result = await check(normalizeCode(code), 'recoveryHash')
  if (result.ok) await removeOwnerPin()
  return result
}
