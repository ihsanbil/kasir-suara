/**
 * Akun dan sinkron lewat Supabase (paket gratis).
 *
 * Wara tetap offline-first: semua data dipakai dari HP. Bila pemilik masuk ke
 * akun, salinan data toko disimpan ke tabel store_snapshots (satu baris per
 * akun, dilindungi Row Level Security) setiap ada perubahan. Di HP lain,
 * masuk dengan akun yang sama lalu data diambil dari salinan itu.
 * Bila dua HP mengubah data dalam waktu yang sama, salinan yang terakhir
 * disimpan yang dipakai; aplikasi menanyakan dulu sebelum menimpa data HP.
 */
import { createClient } from '@supabase/supabase-js'
import { db } from '../db/database.js'
import Dexie from 'dexie'
import { exportBackup, downloadFile } from './backup.js'
import { mergeStores, recordKey, SYNC_TABLES, TOMBSTONE_KEY } from '../lib/syncMerge.js'
import { publicOrigin } from '../lib/publicOrigin.js'

// Kunci publik (publishable). Aman berada di aplikasi karena setiap baris
// dilindungi Row Level Security: akun hanya bisa membaca salinannya sendiri.
const SUPABASE_URL = 'https://aqahmgthedwgwbtktboz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_cz1awnIRL1UEAGvIp2pmsw_Nqrz3Rkx'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'wara-auth' },
})

const STATE_KEY = 'wara:cloud-sync'
const DEBOUNCE_MS = 6000
const POLL_MS = 45_000

// --- status sinkron yang bisa didengar komponen ---------------------------------
const listeners = new Set()
let status = { user: null, authReady: false, state: 'idle', lastSync: null, error: '', conflict: null, authNotice: null }

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STATE_KEY)) ?? {}
  } catch {
    return {}
  }
}
function writeSaved(changes) {
  const next = { ...readSaved(), ...changes }
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(next))
  } catch {
    /* abaikan */
  }
  return next
}

function setStatus(changes) {
  status = { ...status, ...changes }
  listeners.forEach((fn) => fn())
}
export const subscribeCloud = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const getCloudStatus = () => status

// --- mode tamu: mencoba tanpa akun, data hanya di HP ini ---------------------------
const GUEST_KEY = 'wara:guest'
export const isGuest = () => {
  try {
    return localStorage.getItem(GUEST_KEY) === '1'
  } catch {
    return false
  }
}
export function setGuest(on) {
  try {
    if (on) localStorage.setItem(GUEST_KEY, '1')
    else localStorage.removeItem(GUEST_KEY)
  } catch {
    /* abaikan */
  }
  setStatus({ guest: on })
}
status.guest = isGuest()

// --- akun ------------------------------------------------------------------------
const deviceName = () => {
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'Android'
  if (/iphone|ipad/i.test(ua)) return 'iPhone atau iPad'
  if (/windows/i.test(ua)) return 'Windows'
  if (/mac/i.test(ua)) return 'Mac'
  return 'Perangkat lain'
}

const ALREADY_REGISTERED_TEXT = 'Email ini sudah terdaftar. Silakan masuk dengan kata sandinya.'

export function explainAuthError(error) {
  const message = String(error?.message ?? error ?? '')
  if (/invalid login credentials/i.test(message)) return 'Email atau kata sandinya belum cocok. Coba cek lagi ya.'
  if (/email not confirmed/i.test(message)) return 'Emailnya belum diaktifkan. Masukkan kode yang dikirim ke emailmu.'
  if (/already registered|already exists/i.test(message)) return ALREADY_REGISTERED_TEXT
  if (/token has expired|invalid token|otp_expired|token.*invalid/i.test(message)) return 'Kodenya salah atau sudah kedaluwarsa. Cek lagi, atau kirim ulang kodenya.'
  if (/not authorized/i.test(message)) return 'Email ini belum bisa menerima email konfirmasi dari Wara. Untuk sementara, coba lihat-lihat tanpa akun dulu.'
  if (/email rate limit|over_email_send_rate_limit/i.test(message)) return 'Email konfirmasi sudah terlalu sering dikirim. Tunggu sekitar satu jam, lalu coba lagi ya.'
  if (/password/i.test(message) && /6/.test(message)) return 'Kata sandinya minimal 6 huruf atau angka.'
  if (/rate limit|too many/i.test(message)) return 'Kebanyakan percobaan. Tunggu beberapa menit, lalu coba lagi ya.'
  if (/fetch|network/i.test(message)) return 'Internetnya sedang putus. Coba lagi sebentar, data di HP ini tetap aman.'
  return message || 'Ada yang belum beres. Coba lagi ya.'
}

/** Tautan di email konfirmasi kembali ke halaman utama Wara, lalu langsung masuk. */
const confirmRedirect = () => publicOrigin() + '/'

export function emailNotConfirmed(message) {
  return /belum diaktifkan/i.test(String(message ?? ''))
}

/** Kirim ulang email konfirmasi pendaftaran. */
export async function resendConfirmation(email) {
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: confirmRedirect() } })
  if (error) throw new Error(explainAuthError(error))
}

/** Aktifkan akun dengan kode dari email pendaftaran. Setelah berhasil, langsung masuk. */
export async function verifySignupCode(email, code) {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' })
  if (error) throw new Error(explainAuthError(error))
}

export const dismissAuthNotice = () => setStatus({ authNotice: null })

/**
 * Baca hasil tautan konfirmasi di alamat (#type=signup atau #error=...).
 * Dipanggil sebelum Supabase membaca sesi dari alamat.
 */
export function readAuthReturn(hash) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''))
  if (params.get('error') || params.get('error_description')) {
    return { tone: 'error', text: 'Tautan konfirmasinya sudah kedaluwarsa atau sudah dipakai. Masuk lagi, lalu kirim ulang email konfirmasi.' }
  }
  if (params.get('type') === 'signup' && params.get('access_token')) {
    return { tone: 'ok', text: 'Emailmu sudah aktif. Selamat datang di Wara!' }
  }
  return null
}

export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: confirmRedirect() } })
  if (error) throw new Error(explainAuthError(error))
  // Email yang sudah terdaftar dan aktif: Supabase menjawab tanpa kirim email, dengan
  // daftar identitas kosong. Jangan buka layar kode, karena kodenya tidak akan datang.
  if (isRepeatedSignup(data)) throw new Error(ALREADY_REGISTERED)
  return { needsConfirm: !data.session }
}

export const ALREADY_REGISTERED = ALREADY_REGISTERED_TEXT

/** Jawaban daftar untuk email yang sudah aktif: ada user, tidak ada sesi, identitasnya kosong. */
export function isRepeatedSignup(data) {
  return Boolean(data?.user && !data.session && Array.isArray(data.user.identities) && data.user.identities.length === 0)
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(explainAuthError(error))
}

export async function signOut() {
  // Simpan dulu ke akun. Kalau berhasil, data di HP ini dikosongkan supaya
  // akun lain yang masuk di HP ini tidak ikut membawa data warung ini.
  const saved = await syncNow().catch(() => false)
  await supabase.auth.signOut()
  if (saved) await wipeLocalData()
  writeSaved({ lastSync: null, dirtyAt: saved ? null : readSaved().dirtyAt, userId: saved ? null : readSaved().userId })
  setGuest(false)
  setStatus({ user: null, state: 'idle', lastSync: null, conflict: null })
}

// --- sinkron ---------------------------------------------------------------------
// Setiap HP menyimpan seluruh datanya sendiri. Saat sinkron, data HP ini dan
// salinan di akun digabung (lihat lib/syncMerge.js), lalu hasilnya disimpan di
// kedua tempat. Jadi HP pemilik dan HP kasir yang dipakai bersamaan tidak
// saling menimpa.
let timer = null
let syncing = null
let again = false
// Transaksi database milik proses sinkron, supaya pemantau perubahan tidak
// menganggapnya sebagai perubahan baru dari pengguna.
const syncTransactions = new WeakSet()

async function fetchRemote(userId) {
  const { data, error } = await supabase.from('store_snapshots').select('data, updated_at, device').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data
}

/** Mengosongkan data warung di HP ini (dipakai saat keluar akun atau ganti akun). */
export async function wipeLocalData() {
  await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
    syncTransactions.add(Dexie.currentTransaction)
    for (const name of SYNC_TABLES) await db.table(name).clear()
  })
  try {
    sessionStorage.removeItem('kasir-suara:owner-unlocked')
  } catch {
    /* abaikan */
  }
}

/**
 * Gabungkan data HP ini dengan salinan di akun, lalu simpan hasilnya di keduanya.
 * Mengembalikan true bila berhasil.
 */
export function syncNow() {
  if (syncing) {
    again = true
    return syncing
  }
  syncing = runSync().finally(() => {
    syncing = null
    if (again) {
      again = false
      scheduleUpload(1000)
    }
  })
  return syncing
}

async function runSync() {
  const user = status.user
  if (!user) return false
  clearTimeout(timer)
  setStatus({ state: 'saving', error: '' })
  try {
    const remote = await fetchRemote(user.id)
    const remoteData = remote?.data?.data
    let merged = null
    let changedRemote = !remoteData
    await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
      syncTransactions.add(Dexie.currentTransaction)
      const local = {}
      for (const name of SYNC_TABLES) local[name] = await db.table(name).toArray()
      if (!remoteData) {
        merged = local
        return
      }
      const result = mergeStores(local, remoteData)
      merged = result.data
      changedRemote = result.changedRemote
      if (result.changedLocal) {
        for (const name of SYNC_TABLES) {
          await db.table(name).clear()
          await db.table(name).bulkPut(result.data[name])
        }
      }
    })
    let updatedAt = remote?.updated_at ?? null
    if (changedRemote) {
      updatedAt = new Date().toISOString()
      const backup = { app: 'kasir-suara', version: 2, exportedAt: Date.now(), data: merged }
      const { error } = await supabase
        .from('store_snapshots')
        .upsert({ user_id: user.id, data: backup, device: deviceName(), app_version: backup.version, updated_at: updatedAt })
      if (error) throw error
    }
    writeSaved({ lastSync: updatedAt, dirtyAt: null, userId: user.id })
    setStatus({ state: 'saved', lastSync: updatedAt, conflict: null })
    return true
  } catch (error) {
    setStatus({ state: 'error', error: explainAuthError(error) })
    return false
  }
}

/** Dipertahankan untuk tombol lama di Pengaturan: keduanya kini sama-sama menggabung. */
export const uploadNow = () => syncNow()
export const pullFromCloud = () => syncNow()
export const pushToCloud = () => syncNow()

function scheduleUpload(delay = DEBOUNCE_MS) {
  writeSaved({ dirtyAt: new Date().toISOString() })
  if (!status.user) return
  setStatus({ state: 'pending' })
  clearTimeout(timer)
  timer = setTimeout(syncNow, delay)
}

const hasLocalData = async () => (await db.products.count()) > 0 || (await db.transactions.count()) > 0

/**
 * Dipanggil saat aplikasi dibuka dan setiap kali akun masuk.
 * Bila data di HP ini milik akun lain, data itu tidak diunggah ke akun ini:
 * disimpan dulu sebagai file cadangan bila belum sempat tersimpan, lalu dikosongkan.
 */
export async function reconcile(user) {
  setStatus({ user, state: 'checking', error: '' })
  try {
    const saved = readSaved()
    if (saved.userId && saved.userId !== user.id && (await hasLocalData())) {
      if (saved.dirtyAt) {
        // Data akun sebelumnya belum sempat tersimpan: simpan sebagai file supaya tidak hilang.
        const backup = await exportBackup()
        downloadFile(`wara-cadangan-akun-sebelumnya-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup), 'application/json')
        setStatus({ authNotice: { tone: 'ok', text: 'Data akun sebelumnya di HP ini disimpan sebagai file cadangan, lalu dikosongkan dari HP ini.' } })
      }
      await wipeLocalData()
      writeSaved({ lastSync: null, dirtyAt: null, userId: user.id })
    }
    await syncNow()
  } catch (error) {
    setStatus({ state: 'error', error: explainAuthError(error) })
  }
}

/** Kunci perubahan untuk dicatat sebagai "sudah dihapus", supaya tidak hidup lagi dari HP lain. */
function tombstoneKey(table, obj) {
  if (table === 'settings') return obj?.key === TOMBSTONE_KEY ? null : `s|${obj?.key}`
  return obj && recordKey[table] ? recordKey[table](obj) : null
}
let pending = {}
let tombstoneTimer = null
/** Hapus dicatat dengan waktu positif, dibuat lagi dengan waktu negatif. */
function rememberTombstone(key, value) {
  if (!key) return
  pending[key] = value
  clearTimeout(tombstoneTimer)
  tombstoneTimer = setTimeout(async () => {
    const changes = pending
    pending = {}
    const row = await db.settings.get(TOMBSTONE_KEY)
    const current = row?.value ?? {}
    const next = { ...current }
    for (const [k, v] of Object.entries(changes)) {
      // Catatan baru hanya perlu dicatat bila sebelumnya pernah dihapus.
      if (v < 0 && !(k in current)) continue
      next[k] = v
    }
    if (Object.keys(next).some((k) => next[k] !== current[k])) {
      await db.settings.put({ key: TOMBSTONE_KEY, value: next, updatedAt: Date.now() })
    }
  }, 0)
}

/** Untuk tes: anggap pemeriksaan sesi selesai dan sudah masuk, tanpa menghubungi server. */
export function markAuthReadyForTests({ user = { id: 'uji', email: 'uji@contoh.id' } } = {}) {
  setStatus({ authReady: true, user })
}

let started = false
/** Memasang pemantau perubahan dan sesi akun. Dipanggil sekali saat aplikasi mulai. */
export function startCloudSync() {
  if (started) return
  started = true
  const notice = readAuthReturn(window.location.hash)
  if (notice) {
    setStatus({ authNotice: notice })
    // Pesan kesalahan dari tautan tidak dihapus Supabase sendiri, jadi bersihkan alamatnya.
    if (notice.tone === 'error') window.history.replaceState(null, '', window.location.pathname)
  }
  for (const name of SYNC_TABLES) {
    const table = db.table(name)
    const fromSync = (tx) => syncTransactions.has(tx)
    table.hook('creating', function (key, obj, tx) {
      if (fromSync(tx)) return
      // Pengaturan diberi waktu ubah, supaya penggabungan tahu mana yang terbaru.
      if (name === 'settings' && obj && obj.updatedAt == null) obj.updatedAt = Date.now()
      rememberTombstone(tombstoneKey(name, obj), -Date.now())
      scheduleUpload()
    })
    table.hook('updating', function (mods, key, obj, tx) {
      if (fromSync(tx)) return undefined
      scheduleUpload()
      if (name === 'settings' && (!('updatedAt' in mods) || mods.updatedAt == null)) return { updatedAt: Date.now() }
      return undefined
    })
    table.hook('deleting', function (key, obj, tx) {
      if (fromSync(tx)) return
      rememberTombstone(tombstoneKey(name, obj), Date.now())
      scheduleUpload()
    })
  }
  window.addEventListener('online', () => {
    if (status.user) syncNow()
  })
  // Ambil perubahan dari HP lain secara berkala selama aplikasi terbuka.
  const poll = () => {
    if (status.user && document.visibilityState === 'visible' && navigator.onLine !== false) syncNow()
  }
  setInterval(poll, POLL_MS)
  document.addEventListener('visibilitychange', poll)
  supabase.auth
    .getSession()
    .then(({ data }) => {
      setStatus({ authReady: true })
      if (data.session?.user) reconcile(data.session.user)
    })
    .catch(() => setStatus({ authReady: true }))
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' && session?.user && session.user.id !== status.user?.id) {
      setGuest(false)
      reconcile(session.user)
    }
    if (event === 'SIGNED_OUT') setStatus({ user: null, state: 'idle' })
  })
}
