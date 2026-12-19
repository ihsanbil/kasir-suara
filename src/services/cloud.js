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
import { exportBackup, importBackup } from './backup.js'

// Kunci publik (publishable). Aman berada di aplikasi karena setiap baris
// dilindungi Row Level Security: akun hanya bisa membaca salinannya sendiri.
const SUPABASE_URL = 'https://aqahmgthedwgwbtktboz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_cz1awnIRL1UEAGvIp2pmsw_Nqrz3Rkx'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'wara-auth' },
})

const STATE_KEY = 'wara:cloud-sync'
const SYNC_TABLES = ['products', 'transactions', 'stockMoves', 'settings', 'expenses', 'closings']
const DEBOUNCE_MS = 6000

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
const confirmRedirect = () => window.location.origin + '/'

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
  // Data di HP tidak dihapus; hanya akun yang dilepas dari HP ini.
  await uploadNow().catch(() => {})
  await supabase.auth.signOut()
  writeSaved({ lastSync: null, dirtyAt: null })
  setGuest(false)
  setStatus({ user: null, state: 'idle', lastSync: null, conflict: null })
}

// --- sinkron ---------------------------------------------------------------------
let timer = null
let applyingRemote = false

async function fetchRemote(userId) {
  const { data, error } = await supabase.from('store_snapshots').select('data, updated_at, device').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data
}

export async function uploadNow() {
  const user = status.user
  if (!user) return
  clearTimeout(timer)
  setStatus({ state: 'saving', error: '' })
  try {
    const backup = await exportBackup()
    const updatedAt = new Date().toISOString()
    const { error } = await supabase
      .from('store_snapshots')
      .upsert({ user_id: user.id, data: backup, device: deviceName(), app_version: backup.version, updated_at: updatedAt })
    if (error) throw error
    writeSaved({ lastSync: updatedAt, dirtyAt: null })
    setStatus({ state: 'saved', lastSync: updatedAt })
  } catch (error) {
    setStatus({ state: 'error', error: explainAuthError(error) })
  }
}

function scheduleUpload() {
  if (applyingRemote) return
  writeSaved({ dirtyAt: new Date().toISOString() })
  if (!status.user) return
  setStatus({ state: 'pending' })
  clearTimeout(timer)
  timer = setTimeout(uploadNow, DEBOUNCE_MS)
}

/** Mengganti data HP ini dengan salinan dari akun. */
export async function pullFromCloud() {
  const remote = status.user && (await fetchRemote(status.user.id))
  if (!remote) return
  applyingRemote = true
  try {
    await importBackup(remote.data)
  } finally {
    applyingRemote = false
  }
  writeSaved({ lastSync: remote.updated_at, dirtyAt: null })
  setStatus({ state: 'saved', lastSync: remote.updated_at, conflict: null })
}

/** Menimpa salinan di akun dengan data HP ini. */
export async function pushToCloud() {
  setStatus({ conflict: null })
  await uploadNow()
}

/**
 * Arah sinkron saat akun dibuka di HP ini.
 * upload: akun belum punya salinan, atau hanya HP ini yang berubah.
 * pull: hanya salinan di akun yang lebih baru, atau HP ini masih kosong.
 * conflict: keduanya berubah, jadi pemilik yang memilih.
 */
export function syncDirection({ remoteAt, lastSync, dirty, hasLocal }) {
  if (!remoteAt) return 'upload'
  const remoteNewer = !lastSync || new Date(remoteAt) > new Date(lastSync)
  if (!remoteNewer) return dirty ? 'upload' : 'none'
  if (!dirty || !hasLocal) return 'pull'
  return 'conflict'
}

const hasLocalData = async () => (await db.products.count()) > 0 || (await db.transactions.count()) > 0

/**
 * Dipanggil saat aplikasi dibuka dan setiap kali akun masuk. Memutuskan arah
 * sinkron: unggah, ambil, atau tanya pemilik bila keduanya berubah.
 */
async function reconcile(user) {
  setStatus({ user, state: 'checking', error: '' })
  try {
    const remote = await fetchRemote(user.id)
    const saved = readSaved()
    const direction = syncDirection({
      remoteAt: remote?.updated_at,
      lastSync: saved.lastSync,
      dirty: Boolean(saved.dirtyAt),
      hasLocal: await hasLocalData(),
    })
    if (direction === 'upload') return uploadNow()
    if (direction === 'pull') return pullFromCloud()
    if (direction === 'none') return setStatus({ state: 'saved', lastSync: saved.lastSync })
    // Dua-duanya berubah: jangan menimpa diam-diam.
    setStatus({ state: 'conflict', conflict: { remoteAt: remote.updated_at, device: remote.device } })
  } catch (error) {
    setStatus({ state: 'error', error: explainAuthError(error) })
  }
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
    table.hook('creating', scheduleUpload)
    table.hook('updating', scheduleUpload)
    table.hook('deleting', scheduleUpload)
  }
  window.addEventListener('online', () => {
    if (status.user && readSaved().dirtyAt) uploadNow()
  })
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
