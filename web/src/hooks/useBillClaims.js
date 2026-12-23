import { useEffect, useState } from 'react'
import { fetchPendingClaims } from '../services/billLinks.js'

/**
 * Cicilan QRIS dari pelanggan yang menunggu dicek pemilik. Satu pengambil data
 * dipakai bersama oleh Buku utang dan lonceng, diperbarui tiap 30 detik saat
 * aplikasi terbuka.
 */
const POLL_MS = 30_000
let claims = []
let timer = null
const listeners = new Set()

const emit = () => listeners.forEach((fn) => fn(claims))

export async function refreshClaims() {
  try {
    claims = await fetchPendingClaims()
  } catch {
    // Tanpa jaringan: pakai daftar terakhir.
  }
  emit()
  return claims
}

export function dropClaim(id) {
  claims = claims.filter((c) => c.id !== id)
  emit()
}

function start() {
  if (timer) return
  refreshClaims()
  timer = setInterval(() => {
    if (document.visibilityState === 'visible') refreshClaims()
  }, POLL_MS)
}

function stop() {
  clearInterval(timer)
  timer = null
}

export function useBillClaims() {
  const [list, setList] = useState(claims)
  useEffect(() => {
    listeners.add(setList)
    start()
    return () => {
      listeners.delete(setList)
      if (!listeners.size) stop()
    }
  }, [])
  return list
}
